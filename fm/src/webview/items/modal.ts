import { closeColorPopup } from '../fields/colorPopup';
import { buildItemFields } from '../fields/fields';
import { $t } from '../i18n';
import { describeItem } from './items';
import { followItem } from './selection';

// Modal dialog
export const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle    = document.getElementById('modal-title');
const modalBody     = document.getElementById('modal-body');
const modalApply    = document.getElementById('modal-apply');
const modalCancel   = document.getElementById('modal-cancel');
const modalDelete   = document.getElementById('modal-delete');
let modalOnApply = null;
let modalOnDelete = null;

function closeModal() {
  closeColorPopup();
  modalBackdrop.hidden = true;
  modalBody.innerHTML = '';
  modalOnApply = null;
  modalOnDelete = null;
  modalDelete.hidden = true;
  modalDelete.textContent = $t('window.delete');
}
modalCancel.addEventListener('click', closeModal);
modalBackdrop.addEventListener('mousedown', (e) => {
  if (e.target === modalBackdrop) closeModal();
});
document.addEventListener('keydown', (e) => {
  if (!modalBackdrop.hidden && e.key === 'Escape') closeModal();
});
modalApply.addEventListener('click', () => {
  if (modalOnApply) modalOnApply();
  closeModal();
});
modalBody.addEventListener('item-submit', () => modalApply.click());
modalDelete.addEventListener('click', () => {
  if (modalOnDelete) modalOnDelete();
  closeModal();
});

export function openModal(key) {
  const item = describeItem(key);
  modalTitle.textContent = item.title;
  const form = buildItemFields(modalBody, item.fields);
  modalOnApply = () => followItem(key, item.apply(form.get()));
  modalOnDelete = item.remove || null;
  modalDelete.textContent = item.deleteLabel || $t('window.delete');
  modalDelete.hidden = !item.remove;
  modalBackdrop.hidden = false;
  modalBody.scrollTop = 0;
  setTimeout(form.focus, 30);
}
