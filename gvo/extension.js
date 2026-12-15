const nunjucks = require("nunjucks");
const vscode = require("vscode");
const { GVO, URL_TEMPLATES, LINK_TEMPLATES } = require("./extension.constants");
const { msg, plural } = require("./i18n");
const { basename, dirname, relativePath } = require("./paths");
const { getRepoInfo } = require("./repoInfo");
// Links are plain text (raw, markdown, jira): nothing is HTML-escaped, except by the html link template
const env = nunjucks.configure({ autoescape: false });
// URL-encodes each segment of a path, keeping its slashes
env.addFilter("urlencodepath", (path) => String(path).split("/").map(encodeURIComponent).join("/"));

function activate(context) {
    // Command to open the url in the browser
    const openCommand = vscode.commands.registerCommand(`${GVO}.openUrl`, (uri) =>
        handleCommand(uri, async (data) => {
            await vscode.env.openExternal(vscode.Uri.parse(data.url));
        })
    );

    // Command to copy the url to the clipboard
    const copyCommand = vscode.commands.registerCommand(`${GVO}.copyUrl`, (uri) =>
        handleCommand(uri, async (data) => {
            await vscode.env.clipboard.writeText(data.link);
            const message = msg("copied", { type: vscode.workspace.getConfiguration().get(`${GVO}.copyLinkType`) });
            if (!vscode.workspace.getConfiguration().get(`${GVO}.copyLinkNotify`)) {
                console.log(message);
                return;
            }
            const openUrl = msg("openUrl");
            vscode.window.showInformationMessage(message, openUrl).then((selection) => {
                if (selection === openUrl) {
                    vscode.env.openExternal(vscode.Uri.parse(data.url));
                }
            });
        })
    );

    context.subscriptions.push(openCommand, copyCommand);
}

// Builds the link data of the file (explorer context menu) or of the active editor, runs the action on it,
// and returns it
async function handleCommand(uri, action) {
    try {
        const editor = vscode.window.activeTextEditor;
        const target = uri instanceof vscode.Uri ? uri : editor && editor.document.uri;
        if (!target) {
            vscode.window.showErrorMessage(msg("noFile"));
            return undefined;
        }
        const lines = editor && editor.document.uri.toString() === target.toString() ? getSelectedLines(editor) : [];
        console.log(`Processing ${target.toString()}...`);

        const info = await getRepoInfo(target);
        if (!info) {
            throw new Error(msg("notGitRepo", { file: basename(target.path) }));
        }
        console.log(`Git information read from ${info.source}`);
        const filePath = relativePath(info.rootUri, target);
        if (filePath === null) {
            throw new Error(msg("outsideRepo", { file: basename(target.path), root: info.rootUri.toString() }));
        }
        const remote = pickRemote(info);
        if (!remote) {
            throw new Error(msg("noRemote", { repo: basename(info.rootUri.path) }));
        }
        warnIfNotPushed(info);

        const data = buildData(info, remote.url, filePath, lines);
        await action(data);
        return data;
    } catch (error) {
        console.error("Git View Online:", error);
        vscode.window.showErrorMessage(error.message);
        return undefined;
    }
}

function getSelectedLines(editor) {
    if (editor.selection.isEmpty && !vscode.workspace.getConfiguration().get(`${GVO}.strictLineSelection`)) {
        // editor.selections is in the order the cursors were added, not in line order
        const lines = editor.selections.map((selection) => selection.active.line + 1);
        if (lines.length === 0) {
            return [];
        }
        // GitHub doesn't support discontinuous intervals: the range goes from the first line to the last one
        const first = Math.min(...lines);
        const last = Math.max(...lines);
        return first === last ? [first] : [first, last];
    } else if (!editor.selection.isEmpty) {
        const { start, end } = editor.selection;
        // A selection of whole lines ends at column 0 of the next line, which isn't selected
        const endLine = end.character === 0 && end.line > start.line ? end.line - 1 : end.line;
        if (start.line === endLine) {
            return [start.line + 1];
        }
        return [start.line + 1, endLine + 1];
    }
    return [];
}

// The remote of the upstream branch, else origin, else the first one
function pickRemote(info) {
    const byName = (name) => info.remotes.find((remote) => remote.name === name);
    return (info.upstream && byName(info.upstream.remote)) || byName("origin") || info.remotes[0] || null;
}

function warnIfNotPushed(info) {
    if (!info.branch) {
        return; // detached HEAD: whether the commit is pushed is not known
    }
    let message = null;
    if (!info.upstream) {
        message = msg("noUpstream", { branch: info.branch });
    } else if (info.ahead > 0) {
        message = plural("ahead", { branch: info.branch, count: info.ahead });
    }
    if (message) {
        console.warn(message);
        vscode.window.showWarningMessage(message);
    }
}

function buildData(info, remoteUrl, filePath, lines) {
    const [baseUrl, repoPath, repoType] = transformUrlFromProviders(remoteUrl);
    console.log(`${remoteUrl} has been transformed to baseUrl=${baseUrl}, repoPath=${repoPath}, repoType=${repoType}`);

    // the branch name on the remote, which may differ from the local one
    const branch = info.upstream ? info.upstream.branch : info.branch;
    let branchOrCommit = branch || "HEAD";
    if (info.commit && (!branch || vscode.workspace.getConfiguration().get(`${GVO}.forceCommitHash`))) {
        branchOrCommit = info.commit;
        console.log("Fallback override to commit");
    }
    console.log(`${lines.length} line(s) involved`);

    const data = {
        filePath: filePath, // gvo/src/extension.js
        dirName: dirname(filePath), // gvo/src
        fileName: basename(filePath), // extension.js
        repoPath: repoPath, // JayBeeDe/vscode_extensions
        repoDir: dirname(repoPath), // JayBeeDe
        repoName: basename(repoPath), // vscode_extensions (from remote url, not local dirname)
        repoType: repoType, // GitHub
        branchOrCommit: branchOrCommit, // depends on settings
        hashLong: info.commit || undefined, // cc2c997f3910a86b8f0cadd604df2f5c37dd9916
        hashShort: info.commit ? info.commit.slice(0, 7) : undefined, // cc2c997
        branch: branch || undefined, // main, undefined when HEAD is detached
        line: lines.length > 0 ? lines[0] : null, // 144
        lines: lines.length, // 17
        lineStart: lines.length > 0 ? lines[0] : null, // 132
        lineStop: lines.length > 1 ? lines[lines.length - 1] : null, // 148
        baseUrl: baseUrl, // https://github.com
        title: null, // title that will not be send to jinja
        url: null, // final url
        link: null, // url and title formatted according copyLinkType setting
    };

    data.url = nunjucks.renderString(URL_TEMPLATES[data.repoType], data);
    console.log(`URL is ${data.url}`);
    data.title = nunjucks.renderString(vscode.workspace.getConfiguration().get(`${GVO}.copyLinkTitleFormat`), data);
    console.log(`Title is ${data.title}`);
    data.link = nunjucks.renderString(LINK_TEMPLATES[vscode.workspace.getConfiguration().get(`${GVO}.copyLinkType`)], data);
    console.log(`Link is ${data.link}`);
    return data;
}

function transformUrlFromProviders(url) {
    // the default providers come after the user's, so that the user doesn't need to repeat them
    const config = vscode.workspace.getConfiguration(GVO);
    const inspected = config.inspect("providers");
    const providers = [...config.get("providers", []), ...((inspected && inspected.defaultValue) || [])];
    for (const item of providers) {
        const searchRegex = new RegExp(item.remoteUrl);
        if (searchRegex.test(url)) {
            return [url.replace(searchRegex, item.baseUrl), url.replace(searchRegex, item.repoPath), item.repoType];
        }
    }
    throw new Error(msg("noProvider", { url }));
}

function deactivate() {}

module.exports = {
    activate,
    deactivate,
};
