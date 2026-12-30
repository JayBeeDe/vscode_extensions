import { renderedCode } from '../canvas/render';
import { vscode } from '../vscodeApi';
import { codeEl } from './dom';

// Hides the loading screen once the page's code is drawn, or its syntax error shown. To be
// called when that code is the file's: the page starts on its example.
export function hideLoadingWhenDrawn() {
  const check = () => {
    if (renderedCode !== codeEl.value) return;
    window.removeEventListener('vsx-syntax', check);
    document.getElementById('loading').classList.add('loading-done');
    if (vscode) vscode.postMessage({ type: 'loaded' });
  };
  window.addEventListener('vsx-syntax', check);
  check();
}
