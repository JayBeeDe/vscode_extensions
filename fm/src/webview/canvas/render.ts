import { describeSyntaxError } from '../../common/syntaxErrors';
import { attachEdgeDragging } from './edgeDragging';
import { isGraphDiagram } from './elements';
import { attachPlusButtons, closeNodeTypePicker } from './shapePicker';
import { applyZoom, fit, fitAtOnce } from './viewport';
import { canvasWrap, codeEl, outputEl, statusEl } from '../editor/dom';
import { $t } from '../i18n';
import { attachItemEditing } from '../items/itemMenu';
import { refreshSelection } from '../items/selection';
import { snapshotSoon } from '../toolbar/history';

// VS Code's color theme (its class on <body>), which can differ from the system's; else the system's.
const vscodeTheme = document.body.classList;
const isDark = [...vscodeTheme].some((name) => name.startsWith('vscode-'))
  ? !vscodeTheme.contains('vscode-light') && !vscodeTheme.contains('vscode-high-contrast-light')
  : window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
mermaid.initialize({
  startOnLoad: false,
  theme: isDark ? 'dark' : 'default',
  securityLevel: 'loose',
  flowchart: { curve: 'basis', useMaxWidth: false }
});

// Rendering
let renderCount = 0;
let inFlight = false;
let pending = false;

export let syntaxProblem = null;
export let renderedCode = null;   // the last code drawn, or refused by Mermaid

// Read by the host bridge, which lists it in VS Code's Problems tab.
function reportSyntax(problem) {
  document.getElementById('syntax-error').hidden = !problem;
  document.getElementById('syntax-error-link').title = problem ? problem.detail : '';
  syntaxProblem = problem;
  window.dispatchEvent(new Event('vsx-syntax'));
}

export async function render() {
  if (inFlight) { pending = true; return; }
  inFlight = true;
  statusEl.textContent = $t('canvas.rendering');
  // Tear down any open plus-button picker — the SVG (and the handle it
  // anchored to) is about to be replaced.
  if (typeof closeNodeTypePicker === 'function') closeNodeTypePicker();
  const code = codeEl.value;
  // Read with the code: a refit requested for this code must not be used up
  // by a render of older code that is still in flight.
  const shouldFit = !fit.hasFittedOnce || fit.refitRequested;
  fit.refitRequested = false;
  const id = 'm' + (++renderCount);
  try {
    const { svg } = await mermaid.render(id, code);
    renderedCode = code;
    reportSyntax(null);
    outputEl.innerHTML = svg;
    // Mermaid emits width="100%" + inline max-width for several families
    // (sequence/class/state/er). With outputEl being position:absolute, that
    // makes the SVG shrink to canvas width instead of viewBox width, breaking
    // fit/center math. Pin the intrinsic size from viewBox so outputEl matches
    // what we measure.
    (function pinSvgSize() {
      const s = outputEl.querySelector('svg');
      if (!s) return;
      const vb = s.viewBox && s.viewBox.baseVal;
      if (!vb || !vb.width || !vb.height) return;
      s.setAttribute('width', vb.width);
      s.setAttribute('height', vb.height);
      s.style.maxWidth = 'none';
    })();
    // Toggle interactive-graph affordances based on what actually rendered
    // (flowchart / state / class / ER all expose g.node + edge paths).
    canvasWrap.classList.toggle('graph-mode', isGraphDiagram());
    attachEdgeDragging();
    attachItemEditing();
    attachPlusButtons();
    if (code === codeEl.value) refreshSelection();   // else another render follows
    if (shouldFit) {
      // First render, or new code loaded from outside: frame the whole
      // diagram, centered. A hidden canvas has no size yet: fit once it does.
      requestAnimationFrame(() => {
        fit.hasFittedOnce = true;
        if (canvasWrap.clientWidth && canvasWrap.clientHeight) fitAtOnce();
        else fit.fitOwed = true;
      });
    } else {
      applyZoom(); // keep the user's current zoom/pan across edits
    }
    statusEl.textContent = '';
  } catch (err) {
    // On a syntax error Mermaid leaves its own error drawing in the page.
    const leftover = document.getElementById('d' + id);
    if (leftover) leftover.remove();
    outputEl.innerHTML = '';
    renderedCode = code;
    reportSyntax(describeSyntaxError(err, code));
    statusEl.textContent = '';
  } finally {
    inFlight = false;
    if (pending) { pending = false; render(); }
  }
}

let debounceTimer;
export function renderSoon() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(render, 250);
}

// After a change of the code made by the page itself, which history.ts records.
export function scheduleRender() {
  renderSoon();
  snapshotSoon();
}
