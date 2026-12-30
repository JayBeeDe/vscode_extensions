import { edgeFromElement, nodeIdFromElement } from './elements';
import { diagramFamily } from '../diagram/code';
import { deleteEdge } from '../diagram/edges';
import { describeTopic } from '../diagram/mindmap';
import { deleteNode } from '../diagram/nodes';
import { describeParticipant } from '../diagram/sequence';
import { describeTransition } from '../diagram/states';
import { canvasWrap, statusEl } from '../editor/dom';
import { $t } from '../i18n';
import { modalBackdrop } from '../items/modal';

// Keyboard delete: Backspace / Delete removes the currently-hovered node or
// edge from the canvas (no double-click → modal round trip needed).
let _vsxHoverTarget = null;
canvasWrap.addEventListener('mousemove', (e) => { _vsxHoverTarget = e.target; });
canvasWrap.addEventListener('mouseleave', () => { _vsxHoverTarget = null; });

export function _vsxFlashStatus(text) {
  if (!statusEl) return;
  statusEl.textContent = text;
  setTimeout(() => {
    if (statusEl.textContent === text) statusEl.textContent = '';
  }, 1500);
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Delete' && e.key !== 'Backspace') return;
  // Don't fight typing in the textarea, modal inputs, or contentEditable areas.
  if (!modalBackdrop.hidden) return;
  const a = document.activeElement as HTMLElement;
  if (a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT' ||
            a.tagName === 'SELECT' || a.isContentEditable)) return;
  const target = _vsxHoverTarget;
  if (!target) return;

  // Edges first so relation clicks in class/ER aren't misclaimed as nodes.
  const edge = (typeof edgeFromElement === 'function') ? edgeFromElement(target) : null;
  if (edge) {
    e.preventDefault();
    if (diagramFamily() === 'state') {
      describeTransition(edge).remove();
      return;
    }
    const ok = deleteEdge(edge.source, edge.target);
    _vsxFlashStatus(ok ? $t('status.removed', { name: `${edge.source}→${edge.target}` })
                       : $t('status.edgeNotDeleted'));
    return;
  }
  const node = (typeof nodeIdFromElement === 'function') ? nodeIdFromElement(target) : null;
  if (node) {
    e.preventDefault();
    if (diagramFamily() === 'mindmap') {
      const { remove } = describeTopic(node);
      if (remove) remove();
      else _vsxFlashStatus($t('status.rootNotDeleted'));
      return;
    }
    if (diagramFamily() === 'sequence') {
      describeParticipant(node).remove();
      return;
    }
    deleteNode(node.id);
    _vsxFlashStatus($t('status.removed', { name: node.id }));
  }
});
