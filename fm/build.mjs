// Builds the extension into out/, from src/:
//   out/extension.js            the extension host, on the desktop and in VS Code for the web
//   out/webview/                its two pages, with their scripts and styles, and Mermaid
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import less from 'less';

const root = dirname(fileURLToPath(import.meta.url));
const source = join(root, 'src/webview');
const pages = join(root, 'out/webview');

rmSync(join(root, 'out'), { recursive: true, force: true });
mkdirSync(pages, { recursive: true });

await build({
  absWorkingDir: root,
  entryPoints: ['src/extension.ts'],
  outfile: 'out/extension.js',
  bundle: true,
  minify: true,
  format: 'cjs',
  platform: 'browser', // no Node.js module: it also runs in a web worker
  target: 'es2021',
  external: ['vscode'],
});

await build({
  absWorkingDir: root,
  entryPoints: { editor: 'src/webview/editor/index.ts', sidebar: 'src/webview/sidebar/index.ts' },
  outdir: 'out/webview',
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2021',
});

const styles = join(source, 'styles/index.less');
const { css } = await less.render(readFileSync(styles, 'utf8'), { filename: styles });
writeFileSync(join(pages, 'index.css'), css);

copyFileSync(join(source, 'editor/editor.html'), join(pages, 'editor.html'));
copyFileSync(join(source, 'sidebar/sidebar.html'), join(pages, 'sidebar.html'));
copyFileSync(join(root, 'node_modules/mermaid/dist/mermaid.min.js'), join(pages, 'mermaid.min.js'));
