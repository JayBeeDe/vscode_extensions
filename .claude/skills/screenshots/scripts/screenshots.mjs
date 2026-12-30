// Takes an extension's README screenshots (<extension>/images/), as listed in the extension's
// skills/screenshots.json: each sample file opened in a VS Code of its own (a throwaway profile per
// theme, the extension loaded from its folder), the viewer waited for, the steps played, then
// captured with VS Code's side bar: the viewer (the extension's webview) at the configured size
// (1280x760 by default), the side bar (300 px wide by default) on its left. The side bar shows the
// Explorer's file tree, the file alone in its folder (its other files excluded), then under it the
// extension's sections the job asks for, sharing the rest of the height, in the Explorer's order.
// Every other section is hidden, VS Code's own Outline and Timeline always.
//
// Run from the extension's folder, or from anywhere with --root <the extension's folder>:
//
//   node <this script> [<name|name-profile>…] [--update] [--threshold <percent>] [--root <folder>]
//   node <this script> --show <name-profile> [--root <folder>]
//
// Without --update, the new images only go to <extension>/sandbox/screenshots/out/, each one
// compared with the one in <extension>/images/. With --update, those differing from it (identical
// pixels below the threshold, 99.95% by default, out of the areas the job ignores, such as a clock)
// replace it. With --show, nothing is captured: the window is left as the screenshot would show it,
// for a look before taking it, and the script ends when it is closed.
//
// screenshots.json is documented in this skill's SKILL.md ("The configuration file").
//
// Needs Linux with an X server or XWayland, `code`, `xdotool`, `python3`, and `puppeteer-core`
// (the extension's, else one installed in this folder, else another extension's of the repository). The VS Code windows open on the desktop while
// it runs: leave the mouse and keyboard alone.
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// ---- arguments
const argv = process.argv.slice(2);
const update = argv.includes('--update');
const show = argv.includes('--show');
const thresholdAt = argv.indexOf('--threshold');
const threshold = thresholdAt >= 0 ? Number(argv[thresholdAt + 1]) : 99.95;
const rootAt = argv.indexOf('--root');
const ROOT = path.resolve(rootAt >= 0 ? argv[rootAt + 1] : process.cwd());
const wanted = argv.filter((a, i) => !a.startsWith('--') && !(thresholdAt >= 0 && i === thresholdAt + 1) && !(rootAt >= 0 && i === rootAt + 1));

// ---- configuration: the extension's skills/screenshots.json
const configFile = path.join(ROOT, 'skills', 'screenshots.json');
if (!fs.existsSync(configFile)) {
    console.error(`no ${configFile}: run from an extension's folder that has one, or pass --root`);
    process.exit(1);
}
const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
// puppeteer-core: the extension's own, else one installed next to this script, else another
// extension's of the repository (the folders next to it)
const resolvePuppeteer = () => {
    const siblings = fs.readdirSync(path.dirname(ROOT), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(path.dirname(ROOT), d.name, 'package.json'));
    for (const from of [path.join(ROOT, 'package.json'), path.join(HERE, 'package.json'), ...siblings]) {
        try { return createRequire(from).resolve('puppeteer-core'); } catch { /* not there */ }
    }
    console.error(`puppeteer-core not found: install it in the extension, or with \`npm install --no-save puppeteer-core\` in ${HERE}`);
    process.exit(1);
};
const puppeteer = (await import(pathToFileURL(resolvePuppeteer()).href)).default;

const IMAGES = path.join(ROOT, 'images');
const WORK = path.join(ROOT, 'sandbox', 'screenshots');
const OUT = path.join(WORK, 'out');
const PORT = 9333;
const WIDTH = config.viewer?.width ?? 1280;
const HEIGHT = config.viewer?.height ?? 760;
const SIDEBAR_WIDTH = config.sidebarWidth ?? 300;
// the extension's side bar sections, in the Explorer's order: { key: { title, id } }
const SECTIONS = config.sections ?? {};
// the side bar sections that can be hidden, by view id (hidden by id, never by title): VS Code's
// own, and the extension's that have an `id` (one without is only shown while its `when` holds)
const VIEWS = {
    builtinOutline: 'outline',
    timeline: 'timeline',
    ...Object.fromEntries(Object.entries(SECTIONS).filter(([, section]) => section.id).map(([key, section]) => [key, section.id])),
};
if (Object.keys(VIEWS).length > 12) throw new Error('at most 10 sections with an id in screenshots.json');
// a key per section, bound in the profile to `<view id>.removeView` (hides it, by id)
const HIDE_KEYS = Object.fromEntries(Object.keys(VIEWS).map((name, i) => [name, `F${i + 1}`]));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// VERBOSE=1: each stage printed
const trace = (message) => { if (process.env.VERBOSE) console.error(`  ${message}`); };

// what every profile shares: VS Code reduced to the editor, nothing popping up over it
const BASE_SETTINGS = {
    'workbench.startupEditor': 'none',
    'security.workspace.trust.enabled': false,
    'update.mode': 'none',
    'extensions.autoUpdate': false,
    'extensions.autoCheckUpdates': false,
    'telemetry.telemetryLevel': 'off',
    'workbench.tips.enabled': false,
    'workbench.enableExperiments': false,
    'workbench.activityBar.location': 'hidden',
    'workbench.statusBar.visible': false,
    'workbench.editor.showTabs': 'none',
    'breadcrumbs.enabled': false,
    'window.menuBarVisibility': 'hidden',
    'window.commandCenter': false,
    'workbench.layoutControl.enabled': false,
    'window.titleBarStyle': 'custom',
    'workbench.sideBar.location': 'left',
    'explorer.openEditors.visible': 0,
    'chat.commandCenter.enabled': false,
    'chat.disableAIFeatures': true,
    'workbench.secondarySideBar.defaultVisibility': 'hidden',
    'notifications.doNotDisturbMode': true,
    'git.enabled': false,
    'editor.minimap.enabled': false,
    'window.autoDetectHighContrast': false,
    'window.autoDetectColorScheme': false,
    // the editors are never saved: a stray key press doesn't outlive the run
    'files.hotExit': 'off',
};


// ---- the jobs: one per screenshot and profile
// (an entry with `stack`: one layer per profile, the last one stacking them all into its `image`;
// with `files` too, one layer per file, stacked into one image per profile)
const layerJobs = (shot, profile) => {
    const layers = shot.files.map((_, i) => `layer-${shot.name}-${profile}-${i + 1}.png`);
    return shot.files.map((file, i) => ({
        ...shot, file, profile, image: layers[i], layers,
        stackImage: `screenshot-${shot.name}-${profile}.png`, stackLabel: `${shot.name}-${profile}`, lastLayer: i === layers.length - 1,
    }));
};
for (const shot of config.screenshots) if (shot.files && !shot.stack) throw new Error(`${shot.name}: \`files\` goes with \`stack\``);
let jobs = config.screenshots.flatMap((shot) => shot.profiles.flatMap((profile, i) => shot.files ? layerJobs(shot, profile) : ({
    ...shot,
    profile,
    image: shot.stack ? `layer-${shot.name}-${profile}.png` : shot.image ?? `screenshot-${shot.name}-${profile}.png`,
    ...(shot.stack ? { layers: shot.profiles.map((p) => `layer-${shot.name}-${p}.png`), stackImage: shot.image ?? `screenshot-${shot.name}.png`, lastLayer: i === shot.profiles.length - 1 } : {}),
}))).filter((job) => !wanted.length || wanted.includes(job.name) || wanted.includes(`${job.name}-${job.profile}`));
// a stack of files shown by its front layer
if (show && jobs.every((job) => job.files && job.stackLabel === jobs[0].stackLabel)) jobs = jobs.slice(-1);
if (show && jobs.length !== 1) {
    console.error(`--show takes one screenshot, as name-profile: ${jobs.length} match`);
    process.exit(1);
}
// the layers taken in this run: a stack is made only of those
const takenLayers = new Set();
if (!jobs.length) {
    console.error(`nothing matches ${wanted.join(' ')}: names are ${config.screenshots.map((s) => s.name).join(', ')} (or name-profile, e.g. ${config.screenshots[0]?.name}-${config.screenshots[0]?.profiles[0]})`);
    process.exit(1);
}

// ---- VS Code instances of this script
const running = () => { try { execSync(`pgrep -f "[u]ser-data-dir=${WORK}/profiles/"`); return true; } catch { return false; } };
/** every VS Code of this script stopped (a development one can start again when killed: until none is left for 3 s) */
const killAll = () => {
    for (let quiet = 0, i = 0; quiet < 6 && i < 60; i++) {
        if (running()) {
            quiet = 0;
            try { execSync(`pkill -f "[u]ser-data-dir=${WORK}/profiles/"`); } catch { /* gone meanwhile */ }
        } else {
            quiet += 1;
        }
        execSync('sleep 0.5');
    }
};
const portTaken = () => { try { return execSync('ss -ltn').toString().includes(`:${PORT} `); } catch { return false; } };
/** the --user-data-dir of the process listening on the debugging port */
const portOwner = () => {
    try {
        const line = execSync('ss -ltnp').toString().split('\n').find((l) => l.includes(`:${PORT} `));
        const pid = /pid=(\d+)/.exec(line)[1];
        return /--user-data-dir=(\S+)/.exec(fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' '))[1];
    } catch { return null; }
};

// ---- profiles
/**
 * every file pattern of the extension's custom editors bound to its editor (package.json): in a
 * new profile, a file can otherwise open in the text editor, before the extension is ready
 */
const editorAssociations = () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const associations = {};
    for (const editor of pkg.contributes?.customEditors ?? []) {
        for (const { filenamePattern } of editor.selector ?? []) {
            if (filenamePattern && !(filenamePattern in associations)) associations[filenamePattern] = editor.viewType;
        }
    }
    return associations;
};

const profileSettings = (name) => {
    const profile = config.profiles[name];
    if (!profile) throw new Error(`unknown profile ${name}`);
    const parent = profile.extends ? profileSettings(profile.extends) : { settings: { ...BASE_SETTINGS, 'workbench.editorAssociations': editorAssociations() }, extensions: [] };
    return { settings: { ...parent.settings, ...profile.settings }, extensions: profile.extensions ?? parent.extensions };
};

/**
 * A profile's folder, made anew for every screenshot: nothing remembered from an earlier run (a
 * viewer's last position, a toggled setting) changes what it shows
 */
const prepareProfile = (name, extraSettings = {}) => {
    const dir = path.join(WORK, 'profiles', name);
    const { settings: own, extensions } = profileSettings(name);
    const settings = { ...own, ...extraSettings };
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(path.join(dir, 'User'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'User', 'settings.json'), JSON.stringify(settings, null, 2));
    fs.writeFileSync(path.join(dir, 'User', 'keybindings.json'), JSON.stringify(Object.entries(HIDE_KEYS).map(([view, key]) => ({
        key: `ctrl+alt+shift+${key.toLowerCase()}`, command: `${VIEWS[view]}.removeView`,
    })), null, 2));
    return { dir, settings, extensions };
};

/** the sample's folder showing the sample alone: every other file and folder in it excluded */
const aloneInFolder = (file) => Object.fromEntries(fs.readdirSync(path.dirname(file))
    .filter((name) => name !== path.basename(file))
    // a name taken as a glob pattern: its special characters escaped
    .map((name) => [name.replace(/[[\]{}*?]/g, '[$&]'), true]));

// ---- window size, remembered between runs (the window's borders depend on the desktop)
const sizeFile = path.join(WORK, 'window.json');
const readSize = (width, height) => { try { return JSON.parse(fs.readFileSync(sizeFile, 'utf8')); } catch { return { width: width + 10, height: height + 36 }; } };

// ---- images, compared and boxed in the workbench page (no image library needed)
const toDataUrl = (file) => `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
/** share of identical pixels (each channel within 8) out of the `ignore` areas ([x, y, width, height]), or null when the sizes differ */
const similarity = (page, a, b, ignore = []) => page.evaluate(async (urlA, urlB, areas) => {
    const load = (url) => new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = url; });
    const [ia, ib] = await Promise.all([load(urlA), load(urlB)]);
    if (ia.width !== ib.width || ia.height !== ib.height) return null;
    const pixels = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const [pa, pb] = [pixels(ia), pixels(ib)];
    let same = 0;
    let counted = 0;
    for (let i = 0; i < pa.length; i += 4) {
        const x = (i / 4) % ia.width;
        const y = Math.floor(i / 4 / ia.width);
        if (areas.some(([ax, ay, aw, ah]) => x >= ax && x < ax + aw && y >= ay && y < ay + ah)) continue;
        counted++;
        if (Math.abs(pa[i] - pb[i]) <= 8 && Math.abs(pa[i + 1] - pb[i + 1]) <= 8 && Math.abs(pa[i + 2] - pb[i + 2]) <= 8) same++;
    }
    return (100 * same) / counted;
}, toDataUrl(a), toDataUrl(b), ignore);
/** a yellow box (4 px, #ffff00) drawn on a PNG, returned as a PNG */
const drawBox = async (page, png, box) => Buffer.from(await page.evaluate(async (url, [x1, y1, x2, y2]) => {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    g.strokeStyle = '#ffff00'; g.lineWidth = 4; g.strokeRect(x1 + 2, y1 + 2, x2 - x1 - 4, y2 - y1 - 4);
    return c.toDataURL('image/png').split(',')[1];
}, `data:image/png;base64,${png.toString('base64')}`, box), 'base64');

/** PNGs stacked, the first at the back, each next one moved by [dx, dy], on a transparent background */
const stack = async (page, files, [dx, dy]) => Buffer.from(await page.evaluate(async (urls, dx, dy) => {
    const images = await Promise.all(urls.map((url) => new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; })));
    const c = document.createElement('canvas');
    c.width = Math.max(...images.map((img, i) => img.width + i * dx));
    c.height = Math.max(...images.map((img, i) => img.height + i * dy));
    const g = c.getContext('2d');
    images.forEach((img, i) => g.drawImage(img, i * dx, i * dy));
    return c.toDataURL('image/png').split(',')[1];
}, files.map(toDataUrl), dx, dy), 'base64');

// ---- one screenshot
async function capture(job) {
    trace('stopping earlier instances');
    killAll();
    for (let i = 0; i < 20 && portTaken(); i++) await sleep(500);
    if (portTaken()) throw new Error(`port ${PORT} taken by another program`);

    const file = path.join(ROOT, job.file);
    const withSidebar = !job.keepLayout && !job.clip && !job.window;
    // the folder opened: the job's `workspace`, else the file's folder (the folder itself with `folder`)
    const workspace = job.workspace ? path.resolve(ROOT, job.workspace) : job.folder ? file : path.dirname(file);
    // the sections shown under the file tree, filled by the viewer, in the Explorer's order
    for (const key of job.sections ?? []) if (!SECTIONS[key]) throw new Error(`unknown section ${key}: not in the sections of screenshots.json`);
    const shownSections = Object.keys(SECTIONS).filter((key) => job.sections?.includes(key)).map((key) => SECTIONS[key].title);
    // a section that is a webview (`content`) is alone under the file tree, sized once the steps are played
    const webviewSection = (job.sections ?? []).map((key) => SECTIONS[key]).find((section) => section.content);
    if (webviewSection && shownSections.length > 1) throw new Error(`${webviewSection.title}: a section with \`content\` is shown alone under the file tree`);
    const hasSections = shownSections.length > 0 && !webviewSection;
    const profile = prepareProfile(job.profile, { ...(withSidebar && !job.folder ? { 'files.exclude': aloneInFolder(file) } : {}), ...job.settings });
    const extensionsDir = path.join(WORK, 'extensions');
    fs.mkdirSync(extensionsDir, { recursive: true });
    // the extension, and the profile's other extensions (such as a theme), from their folders
    const devPaths = [ROOT, ...profile.extensions.map((p) => path.resolve(ROOT, p))];

    const codeArgs = [
        `--user-data-dir=${profile.dir}`, `--extensions-dir=${extensionsDir}`,
        ...devPaths.map((p) => `--extensionDevelopmentPath=${p}`),
        `--remote-debugging-port=${PORT}`,
        // an X11 window, through XWayland on Wayland: one the script can size
        '--ozone-platform=x11',
        '--disable-workspace-trust',
    ];
    spawn('code', [
        ...codeArgs, '--new-window',
        // the folder opened (by default the file's: breadcrumbs showing the file name only); the file
        // itself is opened once the window is up (see openFile)
        workspace,
    ], { detached: true, stdio: 'ignore' }).unref();

    trace('VS Code started');
    let browser;
    for (let i = 0; i < 60 && !browser; i++) {
        await sleep(1000);
        try { browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${PORT}`, defaultViewport: null }); } catch { /* not up yet */ }
    }
    if (!browser) throw new Error('VS Code did not start');
    if (portOwner() !== profile.dir) throw new Error(`the VS Code on port ${PORT} is not this script's ${job.profile} one: ${portOwner()}`);
    let page;
    try {
        for (let i = 0; i < 60 && !page; i++) {
            page = (await browser.pages()).find((p) => p.url().includes('workbench'));
            if (!page) await sleep(500);
        }
        if (!page) throw new Error('no workbench page');
        trace('workbench found');
        // the window kept focused for VS Code whatever the desktop does: a window losing the focus
        // closes its menus and dims its title bar
        const focusSession = await page.createCDPSession();
        await focusSession.send('Emulation.setFocusEmulationEnabled', { enabled: true });
        // a new profile's welcome dialog (signing in), closed
        const dismissWelcome = async () => {
            const clicked = await page.evaluate(() => {
                const button = [...document.querySelectorAll('.monaco-button, button, a')].find((b) => /continue without signing in|skip/i.test(b.textContent || ''));
                if (!button) return false;
                button.click();
                return true;
            }).catch(() => false);
            if (clicked) { trace('welcome dialog closed'); await sleep(1000); }
        };
        for (let i = 0; i < 6; i++) { await dismissWelcome(); await sleep(500); }
        /** a command run from the Command Palette, by its title */
        const runCommand = async (title) => {
            // (the focus in the viewer can keep F1: then the title bar is clicked first, for VS Code)
            for (let i = 0; ; i++) {
                if (i) {
                    const bar = await page.evaluate(() => { const b = document.querySelector('.part.titlebar').getBoundingClientRect(); return { x: b.x + b.width * 0.3, y: b.y + b.height / 2 }; });
                    await page.mouse.click(bar.x, bar.y);
                    await sleep(300);
                }
                await page.keyboard.press('F1');
                const opened = await page.waitForSelector('.quick-input-widget input', { visible: true, timeout: 4000 }).then(() => true, () => false);
                if (opened) break;
                if (i === 2) throw new Error('the command palette did not open');
            }
            await page.keyboard.type(title);
            await sleep(800);
            await page.keyboard.press('Enter');
            await sleep(2000);
        };
        /**
         * the file opened from Quick Open, in the window: opened from the command line instead, it
         * comes up in the text editor (VS Code opens it before it knows the extension's editors,
         * and keeps that editor for it)
         */
        const openFile = async () => {
            if (job.folder) return;
            for (let i = 0; ; i++) {
                await page.keyboard.down('Control'); await page.keyboard.press('p'); await page.keyboard.up('Control');
                const opened = await page.waitForSelector('.quick-input-widget input', { visible: true, timeout: 4000 }).then(() => true, () => false);
                if (opened) break;
                if (i === 2) throw new Error('Quick Open did not open');
                // the focus elsewhere (a dialog): the title bar clicked, for VS Code
                const bar = await page.evaluate(() => { const b = document.querySelector('.part.titlebar').getBoundingClientRect(); return { x: b.x + b.width * 0.3, y: b.y + b.height / 2 }; });
                await page.mouse.click(bar.x, bar.y);
                await sleep(300);
            }
            await page.keyboard.type(path.relative(workspace, file));
            await sleep(1500);
            await page.keyboard.press('Enter');
            await sleep(2000);
        };
        // the job's commands, run from the Command Palette once the file is open (e.g. one opening
        // the viewer on the folder)
        const runCommands = async () => { for (const title of job.commands ?? []) await runCommand(title); };
        await openFile();
        await runCommands();
        // the viewer; in a new profile, the file can open before the extension is ready (in the text
        // editor): then it's closed and opened again in the same window
        // (a side bar section can be a webview too: the viewer's is the one over the editors)
        const viewerShown = () => page.waitForFunction(() => {
            const editors = document.querySelector('.part.editor')?.getBoundingClientRect();
            return editors && [...document.querySelectorAll('iframe.webview')].some((f) => f.getBoundingClientRect().x >= editors.x - 1);
        }, { timeout: 20000, polling: 200 }).then(() => true, () => false);
        for (let i = 0; !job.window && !(await viewerShown()); i++) {
            if (i === 2) throw new Error('the file never opened in its viewer');
            trace('no viewer: opening the file again');
            await page.evaluate(() => document.querySelector('.part.editor')?.focus());
            await page.keyboard.down('Control'); await page.keyboard.press('w'); await page.keyboard.up('Control');
            await sleep(1000);
            await openFile();
            await runCommands();
        }
        trace('viewer found, waiting for it to load');

        // the frames of a webview on screen (a closed editor's can linger): the viewer's, over the
        // editors, or a side bar section's
        const viewerFrames = async (part = '.part.editor') => {
            const over = await page.evaluate((sel) => { const b = document.querySelector(sel)?.getBoundingClientRect(); return b && { left: b.left - 1, right: b.right + 1 }; }, part);
            for (const handle of over ? await page.$$('iframe.webview') : []) {
                const box = await handle.boundingBox();
                if (!box || box.width === 0 || box.x < over.left || box.x + box.width > over.right) continue;
                const outer = await handle.contentFrame();
                if (!outer) return [];
                const all = [outer];
                for (let i = 0; i < all.length; i++) all.push(...all[i].childFrames());
                return all;
            }
            return [];
        };
        // the viewer loaded: its loading screen, if screenshots.json names one (`loading`), done in
        // every frame that has it, and the job's ready selector, if any, found in it (some viewers
        // paint after their loading screen)
        const waitLoaded = async () => {
            let loaded = false;
            for (let i = 0; i < 240 && !loaded; i++) {
                const states = [];
                let ready = !job.ready;
                for (const frame of await viewerFrames()) {
                    try {
                        const state = await frame.evaluate((sel, loading) => {
                            const overlay = loading && document.querySelector(loading.selector);
                            return { done: overlay ? overlay.matches(loading.done) : null, ready: !!sel && !!document.querySelector(sel) };
                        }, job.ready ?? null, config.loading ?? null);
                        if (state.done !== null) states.push(state.done);
                        ready ||= state.ready;
                    } catch { /* a frame going away */ }
                }
                loaded = (config.loading ? states.length > 0 && states.every(Boolean) : (await viewerFrames()).length > 0) && ready;
                if (!loaded) await sleep(500);
            }
            if (!loaded) throw new Error(`the viewer never finished loading${job.ready ? ` (ready: ${job.ready})` : ''}`);
            await sleep(3000);
        };
        if (job.window) {
            // the whole window: the job's ready selector in the workbench, by default a text editor
            const ready = job.ready ?? '.part.editor .monaco-editor .view-lines';
            const found = await page.waitForSelector(ready, { visible: true, timeout: 30000 }).then(() => true, () => false);
            if (!found) throw new Error(`not found in the window: ${ready}`);
            await sleep(3000);
        } else {
            await waitLoaded();
        }
        trace('loaded');

        const partBox = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e || !e.offsetWidth || !e.offsetHeight) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }, sel);
        /**
         * an element of the viewer (of a side bar section with `part`), by { selector, text }: its box
         * in the window, or null. With `text`, the element holding that exact text
         */
        const viewerBox = async ({ selector, text }, part) => {
            for (const frame of await viewerFrames(part)) {
                try {
                    const found = await frame.evaluate((selector, text) => {
                        const e = [...document.querySelectorAll(selector)].find((el) => el.getBoundingClientRect().width && (text === undefined || el.textContent.trim() === text));
                        if (!e) return null;
                        const b = e.getBoundingClientRect();
                        return { x: b.x, y: b.y, width: b.width, height: b.height };
                    }, selector, text);
                    if (!found) continue;
                    const editors = await partBox(part ?? '.part.editor');
                    const webview = await page.evaluate((left, right) => [...document.querySelectorAll('iframe.webview')].map((f) => f.getBoundingClientRect())
                        .filter((b) => b.width && b.x >= left - 1 && b.right <= right + 1).map((b) => ({ x: b.x, y: b.y }))[0], editors.x, editors.x + editors.width);
                    return { ...found, x: found.x + webview.x, y: found.y + webview.y };
                } catch { /* a frame going away */ }
            }
            return null;
        };
        /** a drag with the mouse, from one point to the other (a sash) */
        const drag = async (from, to) => {
            await page.mouse.move(from.x, from.y);
            await page.mouse.down();
            await page.mouse.move(to.x, to.y, { steps: 10 });
            await page.mouse.up();
            await sleep(500);
        };
        /** the side bar SIDEBAR_WIDTH wide: the sash on its right edge dragged, again by what it missed */
        const sizeSidebar = async () => {
            for (let i = 0; i < 4; i++) {
                const sidebar = await partBox('.part.sidebar');
                const missing = SIDEBAR_WIDTH - Math.round(sidebar.width);
                if (!missing) return;
                const sash = await page.evaluate((right) => {
                    const found = [...document.querySelectorAll('.monaco-sash.vertical')].map((s) => s.getBoundingClientRect())
                        .find((b) => b.height > 100 && Math.abs(b.x + b.width / 2 - right) < 6);
                    return found && { x: found.x + found.width / 2, y: found.y + found.height / 2 };
                }, sidebar.x + sidebar.width);
                if (!sash) throw new Error('the side bar\'s sash was not found');
                await drag(sash, { x: sash.x + missing, y: sash.y });
            }
        };
        if (!job.keepLayout) {
            // the panel closed, focused first so that the shortcut goes to VS Code, not to the viewer
            const panel = await partBox('.part.panel');
            if (panel) {
                await page.mouse.click(panel.x + panel.width / 2, panel.y + panel.height - 5);
                await page.keyboard.down('Control'); await page.keyboard.press('j'); await page.keyboard.up('Control');
                await sleep(500);
            }
        }
        if (withSidebar) {
            if (!await partBox('.part.sidebar')) throw new Error('no side bar');
            // the sections other than the file tree and the job's own hidden (by id, with the
            // profile's keybindings), from a section's header: the keys go to VS Code. Not those
            // without an id: such a section only exists while its `when` holds (hiding it
            // otherwise fails with "command not found")
            const hidden = Object.keys(VIEWS).filter((view) => !job.sections?.includes(view));
            await page.evaluate(() => document.querySelector('.part.sidebar .pane-header')?.focus());
            for (const view of hidden) {
                await page.keyboard.down('Control'); await page.keyboard.down('Alt'); await page.keyboard.down('Shift');
                await page.keyboard.press(HIDE_KEYS[view]);
                await page.keyboard.up('Shift'); await page.keyboard.up('Alt'); await page.keyboard.up('Control');
                await sleep(400);
            }
            const sections = await page.evaluate(() => [...document.querySelectorAll('.part.sidebar .pane-header .title')].map((t) => t.textContent.trim()));
            if (sections.length !== shownSections.length + 1
                || shownSections.some((title, i) => sections[i + 1].toLowerCase() !== title.toLowerCase())) {
                throw new Error(`the side bar shows ${sections.join(', ')}`);
            }
            await sizeSidebar();
            // every section expanded
            await page.evaluate(() => document.querySelectorAll('.part.sidebar .pane-header[aria-expanded="false"]').forEach((h) => h.click()));
            await sleep(500);
        }

        // the window sized so that the viewer (with `window`, the whole workbench) has its size
        // (unmaximized first)
        const [targetWidth, targetHeight] = job.window ? [job.window.width, job.window.height] : [WIDTH, HEIGHT];
        const viewerRect = () => page.evaluate((whole) => {
            if (whole) return { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
            const editors = document.querySelector('.part.editor').getBoundingClientRect();
            const r = [...document.querySelectorAll('iframe.webview')].map((f) => f.getBoundingClientRect()).find((b) => b.width > 0 && b.height > 0 && b.x >= editors.x - 1);
            return r && { x: r.x, y: r.y, width: r.width, height: r.height };
        }, !!job.window);
        trace('sizing the window');
        // (the size remembered is the viewer's; a whole window starts from its own)
        const size = job.window ? { width: targetWidth, height: targetHeight } : readSize(WIDTH, HEIGHT);
        let rect;
        for (let i = 0; i < 4; i++) {
            const ids = execSync('xdotool search --name "Extension Development Host" || true').toString().trim().split('\n').filter(Boolean);
            if (!ids.length) throw new Error('the VS Code window was not found (xdotool)');
            for (const id of ids) execSync(`python3 "${path.join(HERE, 'xunmax.py')}" ${id} ${size.width} ${size.height}`);
            await sleep(1500);
            if (withSidebar) await sizeSidebar();
            rect = await viewerRect();
            const dw = targetWidth - Math.round(rect.width);
            const dh = targetHeight - Math.round(rect.height);
            if (job.clip || (!dw && !dh)) break;
            size.width += dw;
            size.height += dh;
        }
        if (!job.clip && (Math.round(rect.width) !== targetWidth || Math.round(rect.height) !== targetHeight)) {
            throw new Error(`the ${job.window ? 'window' : 'viewer'} is ${Math.round(rect.width)}x${Math.round(rect.height)}, not ${targetWidth}x${targetHeight}`);
        }
        if (!job.clip && !job.window) fs.writeFileSync(sizeFile, JSON.stringify(size));

        if (withSidebar) {
            const width = Math.round((await partBox('.part.sidebar')).width);
            if (width !== SIDEBAR_WIDTH) throw new Error(`the side bar is ${width} px wide, not ${SIDEBAR_WIDTH}`);
        }
        if (withSidebar && hasSections) {
            // the file tree as small as its rows allow without a scrollbar, the sections under it
            // taking the rest: the sash between them dragged up
            const target = await page.evaluate(() => {
                const pane = document.querySelector('.part.sidebar .pane');
                const header = pane.querySelector('.pane-header').getBoundingClientRect();
                const rows = pane.querySelectorAll('.monaco-list-row');
                const last = rows.length ? rows[rows.length - 1].getBoundingClientRect().bottom : header.bottom;
                const sash = [...document.querySelectorAll('.part.sidebar .monaco-sash.horizontal')].map((s) => s.getBoundingClientRect())
                    .filter((b) => b.width > 0 && b.y > header.bottom).sort((a, b) => a.y - b.y)[0];
                return sash && { from: { x: sash.x + sash.width / 2, y: sash.y + sash.height / 2 }, toY: last + 2 };
            });
            if (!target) throw new Error('the sash between the side bar\'s sections was not found');
            await drag(target.from, { x: target.from.x, y: target.toY });
            const scrolls = await page.evaluate(() => {
                const list = document.querySelector('.part.sidebar .pane .monaco-list');
                const scrollable = list?.querySelector('.monaco-scrollable-element');
                return !!scrollable && scrollable.scrollHeight > scrollable.clientHeight + 1;
            });
            if (scrolls) throw new Error('the file tree has a scrollbar');
        }

        // the viewer loaded again at that size (Developer: Reload Webviews): some fit their content
        // to the size they open at (a zoom)
        if (!job.window) {
            trace('reloading the viewer');
            await runCommand('Developer: Reload Webviews');
            await waitLoaded();
            trace('loaded again');
        }
        if (withSidebar && hasSections) {
            // each section filled by the viewer: the sample must give it rows (an outline, headings)
            const countRows = () => page.evaluate((count) => {
                const panes = [...document.querySelectorAll('.part.sidebar .pane')];
                return panes.length === count + 1 ? panes.slice(1).map((p) => p.querySelectorAll('.monaco-list-row').length) : [];
            }, shownSections.length);
            let rows = [];
            for (let i = 0; i < 40 && !(rows.length && rows.every(Boolean)); i++) {
                rows = await countRows();
                if (!(rows.length && rows.every(Boolean))) await sleep(500);
            }
            shownSections.forEach((title, i) => {
                if (!rows[i]) throw new Error(`the ${title} section is empty: the sample must fill it`);
                trace(`${title}: ${rows[i]} rows shown`);
            });
            // each section but the last as small as its rows allow, when they don't fill its share
            // of the height: the last one gets the rest
            for (let i = 1; i < shownSections.length; i++) {
                const target = await page.evaluate((index) => {
                    const pane = document.querySelectorAll('.part.sidebar .pane')[index];
                    const body = pane.querySelector('.pane-body')?.getBoundingClientRect();
                    const content = pane.querySelector('.monaco-list-rows')?.getBoundingClientRect();
                    if (!body || !content || content.height + 4 >= body.height) return null;
                    const sash = [...document.querySelectorAll('.part.sidebar .monaco-sash.horizontal')].map((b) => b.getBoundingClientRect())
                        .filter((b) => b.width > 0).sort((a, b) => Math.abs(a.y - body.bottom) - Math.abs(b.y - body.bottom))[0];
                    return sash && Math.abs(sash.y - body.bottom) < 10
                        ? { from: { x: sash.x + sash.width / 2, y: sash.y + sash.height / 2 }, toY: sash.y + sash.height / 2 - (body.height - content.height) + 2 }
                        : null;
                }, i);
                if (target) await drag(target.from, { x: target.from.x, y: target.toY });
            }
            // a sash dragged too far collapses the section above it: opened again, or no screenshot
            await page.evaluate(() => document.querySelectorAll('.part.sidebar .pane-header[aria-expanded="false"]').forEach((h) => h.click()));
            await sleep(500);
            const collapsed = await page.evaluate(() => [...document.querySelectorAll('.part.sidebar .pane-header[aria-expanded="false"] .title')].map((t) => t.textContent.trim()));
            if (collapsed.length) throw new Error(`side bar sections collapsed: ${collapsed.join(', ')}`);
        }
        const dpr = await page.evaluate(() => window.devicePixelRatio);
        if (dpr !== 1) throw new Error(`devicePixelRatio ${dpr}: the screenshots are taken at 1`);
        await sleep(1000);

        trace(`viewer ${Math.round(rect.width)}x${Math.round(rect.height)}, steps`);
        // the steps: clicks at [x, y] from the viewer's top left corner (the window's, with `window`),
        // or on a workbench element by selector, with the left button or the one in `button`
        // ("right": a context menu); keys, alone or combined ("Control+F"); text typed; commands run
        // from the Command Palette
        for (const step of job.steps ?? []) {
            if (step.command) await runCommand(step.command);
            const button = { button: step.button ?? 'left', count: step.count ?? 1 };
            if (step.click?.selector) {
                const target = await viewerBox(step.click);
                if (!target) throw new Error(`step: not found in the viewer: ${JSON.stringify(step.click)}`);
                await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2, button);
            } else if (typeof step.click === 'string') {
                const target = await partBox(step.click);
                if (!target) throw new Error(`step: not found in the workbench: ${step.click}`);
                await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2, button);
            } else if (step.click) {
                await page.mouse.click(rect.x + step.click[0], rect.y + step.click[1], button);
            }
            if (step.key) {
                // pressed `repeat` times (once by default)
                const keys = step.key.split('+');
                for (const key of keys.slice(0, -1)) await page.keyboard.down(key);
                for (let i = 0; i < (step.repeat ?? 1); i++) await page.keyboard.press(keys.at(-1));
                for (const key of keys.slice(0, -1).reverse()) await page.keyboard.up(key);
            }
            if (step.type) await page.keyboard.type(step.type);
            await sleep(step.wait ?? 400);
        }
        await sleep(1500);
        if (webviewSection) {
            // the section exactly as tall as its content, without a scrollbar, the file tree taking the rest
            const paneBody = () => page.evaluate(() => {
                const body = [...document.querySelectorAll('.part.sidebar .pane')].at(-1).querySelector('.pane-body').getBoundingClientRect();
                const top = body.top - 22;
                const sash = [...document.querySelectorAll('.part.sidebar .monaco-sash.horizontal')].map((b) => b.getBoundingClientRect())
                    .filter((b) => b.width > 0).sort((a, b) => Math.abs(a.y - top) - Math.abs(b.y - top))[0];
                return { height: body.height, sash: sash && { x: sash.x + sash.width / 2, y: sash.y + sash.height / 2 } };
            });
            let missing;
            for (let i = 0; i < 4; i++) {
                const content = await viewerBox({ selector: webviewSection.content }, '.part.sidebar');
                if (!content) throw new Error(`the ${webviewSection.title} section is empty: the steps must fill it`);
                const { height, sash } = await paneBody();
                missing = Math.ceil(content.height) - Math.round(height);
                if (!missing) break;
                if (!sash) throw new Error('the sash above the section was not found');
                await drag(sash, { x: sash.x, y: sash.y - missing });
            }
            trace(`${webviewSection.title}: ${missing ? `${-missing} px more than its content` : 'as tall as its content'}`);
            for (const frame of await viewerFrames('.part.sidebar')) {
                const scrolls = await frame.evaluate((sel) => !!document.querySelector(sel) && document.documentElement.scrollHeight > window.innerHeight, webviewSection.content).catch(() => false);
                if (scrolls) throw new Error(`the ${webviewSection.title} section has a scrollbar`);
            }
        }
        // no blinking text caret, in VS Code or the viewer: it would differ from one run to the next
        // (not in the documents the viewer shows in frames of their own: a viewer can lay its
        // pages out again on any change of theirs)
        for (const frame of [page.mainFrame(), ...(await viewerFrames()), ...(await viewerFrames('.part.sidebar'))].filter((f) => f === page.mainFrame() || f.url().startsWith('vscode-webview:'))) {
            try {
                await frame.evaluate(() => {
                    const style = document.createElement('style');
                    style.textContent = '*, *::before, *::after { caret-color: transparent !important; }';
                    document.head.appendChild(style);
                });
            } catch { /* a frame going away */ }
        }
        // nothing focused in the side bar (the keys that hid its sections left it on a header: a
        // focus ring and its actions shown)
        await page.evaluate(() => { if (document.activeElement?.closest('.part.sidebar')) document.activeElement.blur(); });
        // the mouse out of the way (no hover state)
        await page.mouse.move(rect.x + rect.width + 50, rect.y + rect.height + 50);
        await sleep(500);

        if (show) {
            // the window as the screenshot would show it, until it is closed
            console.log(`${job.name}-${job.profile}: shown as the screenshot would be; close the window when done`);
            // closed: VS Code gone, its workbench page closed, or its window gone (VS Code can outlive it)
            const windowOpen = () => !!execSync('xdotool search --name "Extension Development Host" || true').toString().trim();
            let timer;
            await new Promise((resolve) => {
                if (!browser.connected) return resolve();
                browser.once('disconnected', resolve);
                page.once('close', resolve);
                timer = setInterval(() => { if (!windowOpen()) resolve(); }, 1000);
            });
            clearInterval(timer);
            return { shown: true };
        }
        const output = path.join(OUT, job.image);
        let shift = { x: 0, y: 0 };
        fs.mkdirSync(OUT, { recursive: true });
        // the title bar without the "[Extension Development Host] " it shows (the extension being
        // loaded from its folder)
        await page.evaluate(() => {
            const titlebar = document.querySelector('.part.titlebar');
            if (!titlebar) return;
            const walker = document.createTreeWalker(titlebar, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node; node = walker.nextNode()) node.textContent = node.textContent.replace('[Extension Development Host] ', '');
        });
        await sleep(300);
        /** a part of the window as a PNG, through DevTools: page.screenshot brings the window to the front, which closes an open menu or quick input */
        const shoot = async (clip) => {
            const client = await page.createCDPSession();
            const { data } = await client.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
            await client.detach();
            return Buffer.from(data, 'base64');
        };
        /**
         * a yellow box around each of the job's `boxes`, elements of the workbench (looked for in its
         * shadow roots too: VS Code draws its context menus in one), 4 px around them, the capture's
         * top left corner at `origin`
         */
        const drawBoxes = async (png, origin) => {
            if (!job.boxes) return png;
            const found = await page.evaluate((selectors) => {
                // a selector, or { selector, text }: the element matching it that holds that exact text
                // (itself or one of its elements: a menu item's label)
                const holds = (e, text) => [e, ...e.querySelectorAll('*')].some((el) => el.textContent.trim() === text);
                const find = (root, want) => {
                    const { selector, text } = typeof want === 'string' ? { selector: want } : want;
                    const hit = [...root.querySelectorAll(selector)].find((e) => e.offsetWidth && e.offsetHeight && (text === undefined || holds(e, text)));
                    if (hit) return hit;
                    for (const host of root.querySelectorAll('*')) {
                        const inner = host.shadowRoot && find(host.shadowRoot, want);
                        if (inner) return inner;
                    }
                    return null;
                };
                // the items of a menu shown, to say what a selector missed
                const items = [];
                const collect = (root) => {
                    for (const e of root.querySelectorAll('.action-menu-item')) items.push(e.textContent.trim());
                    for (const host of root.querySelectorAll('*')) if (host.shadowRoot) collect(host.shadowRoot);
                };
                collect(document);
                return { boxes: selectors.map((sel) => { const b = find(document, sel)?.getBoundingClientRect(); return b ? [b.left, b.top, b.right, b.bottom] : JSON.stringify(sel); }), items };
            }, job.boxes);
            const missing = found.boxes.filter((b) => typeof b === 'string');
            if (missing.length) {
                trace(`menu items shown: ${found.items.length ? `\n    ${found.items.join('\n    ')}` : 'none'}`);
                throw new Error(`not shown in the workbench: ${missing.join(', ')}`);
            }
            for (const [left, top, right, bottom] of found.boxes) {
                png = await drawBox(page, png, [left - origin.x - 4, top - origin.y - 4, right - origin.x + 4, bottom - origin.y + 4].map(Math.round));
            }
            return png;
        };
        if (job.clip) {
            // a part of the workbench, from its top left corner (by default its whole box)
            const origin = await page.evaluate((sel) => {
                const e = [...document.querySelectorAll(sel)].find((el) => el.offsetWidth && el.offsetHeight);
                const b = e?.getBoundingClientRect();
                return b && { x: b.x, y: b.y, width: b.width, height: b.height };
            }, job.clip.part);
            if (!origin) throw new Error(`not shown in the workbench: ${job.clip.part}`);
            let png = await shoot({ x: origin.x, y: origin.y, width: job.clip.width ?? Math.round(origin.width), height: job.clip.height ?? Math.round(origin.height) });
            if (job.box) {
                // the elements of the viewer to box, 8 px around them
                let found = null;
                for (const frame of await viewerFrames()) {
                    try {
                        found = found ?? await frame.evaluate((selectors) => {
                            const rects = selectors.map((s) => document.querySelector(s)?.getBoundingClientRect()).filter(Boolean);
                            return rects.length === selectors.length ? { left: Math.min(...rects.map((b) => b.left)), top: Math.min(...rects.map((b) => b.top)), right: Math.max(...rects.map((b) => b.right)), bottom: Math.max(...rects.map((b) => b.bottom)) } : null;
                        }, job.box);
                    } catch { /* gone */ }
                }
                if (!found) throw new Error(`not found in the viewer: ${job.box.join(', ')}`);
                const box = [found.left + rect.x - origin.x - 8, found.top + rect.y - origin.y - 8, found.right + rect.x - origin.x + 8, found.bottom + rect.y - origin.y + 8].map(Math.round);
                png = await drawBox(page, png, box);
            }
            fs.writeFileSync(output, await drawBoxes(png, origin));
        } else if (job.window) {
            // the whole window
            fs.writeFileSync(output, await drawBoxes(await shoot({ x: 0, y: 0, width: rect.width, height: rect.height }), { x: 0, y: 0 }));
        } else {
            // the side bar and the viewer, side by side
            const sidebar = withSidebar ? await partBox('.part.sidebar') : null;
            const left = sidebar ? sidebar.x : rect.x;
            const top = sidebar ? Math.min(sidebar.y, rect.y) : rect.y;
            const bottom = sidebar ? Math.max(sidebar.y + sidebar.height, rect.y + rect.height) : rect.y + rect.height;
            shift = { x: rect.x - left, y: rect.y - top };
            fs.writeFileSync(output, await shoot({ x: left, y: top, width: rect.x + rect.width - left, height: bottom - top }));
        }

        if (job.layers) {
            // a layer of a stack: the stack made, over the others taken in this run, once the last
            // one is taken
            takenLayers.add(job.image);
            if (!job.lastLayer) return { layer: true };
            const missing = job.layers.filter((layer) => !takenLayers.has(layer));
            if (missing.length) {
                console.log(`${job.stackLabel ?? job.name}: not stacked, layers not taken in this run: ${missing.join(', ')}`);
                return { layer: true };
            }
            const stacked = path.join(OUT, job.stackImage);
            fs.writeFileSync(stacked, await stack(page, job.layers.map((layer) => path.join(OUT, layer)), job.stack));
            const current = path.join(IMAGES, job.stackImage);
            const same = fs.existsSync(current) ? await similarity(page, current, stacked) : null;
            return { output: stacked, current, same, label: job.stackLabel ?? job.name };
        }
        const current = path.join(IMAGES, job.image);
        // the ignored areas are the viewer's: moved by the side bar on its left
        const ignore = (job.ignore ?? []).map(([x, y, w, h]) => [x + shift.x, y + shift.y, w, h]);
        const same = fs.existsSync(current) ? await similarity(page, current, output, ignore) : null;
        return { output, current, same };
    } catch (e) {
        // what the window showed, for the failure's cause
        if (page) {
            fs.mkdirSync(OUT, { recursive: true });
            const shot = path.join(OUT, `failed-${job.name}-${job.profile}.png`);
            try { await page.screenshot({ path: shot }); e.message += ` (the window: ${path.relative(process.cwd(), shot)})`; } catch { /* window gone */ }
        }
        throw e;
    } finally {
        browser.disconnect();
        killAll();
    }
}

// ---- all of them
const results = [];
for (const job of jobs) {
    const label = `${job.name}-${job.profile}`;
    try {
        // a second try when the first fails (a profile's very first start can miss opening the file)
        const { output, current, same, shown, layer, label: stackLabel } = await capture(job).catch((e) => {
            console.log(`${label.padEnd(22)} failed once (${e.message}), trying again`);
            return capture(job);
        });
        if (shown) continue;
        if (layer) { console.log(`${label.padEnd(22)} layer taken`); continue; }
        const shownLabel = stackLabel ?? label;
        let action = 'kept';
        if (same === null || same < threshold) {
            action = update ? 'replaced' : 'differs';
            if (update) fs.copyFileSync(output, current);
        }
        const note = same === null ? 'new or of another size' : `${same.toFixed(3)}% identical`;
        results.push(`${shownLabel.padEnd(22)} ${note.padEnd(24)} ${action}`);
        console.log(results.at(-1));
    } catch (e) {
        results.push(`${label.padEnd(22)} FAILED: ${e.message}`);
        console.log(results.at(-1));
        killAll();
    }
}
if (show) process.exit(results.length ? 1 : 0);
console.log(`\n${results.join('\n')}\n\nNew images in ${path.relative(process.cwd(), OUT) || '.'}${update ? '; those differing copied to images/' : '; --update copies those differing to images/'}`);
process.exit(results.some((r) => r.includes('FAILED')) ? 1 : 0);
