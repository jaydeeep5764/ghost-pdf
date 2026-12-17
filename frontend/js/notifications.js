/**
 * Ghost PDF - Toast Notifications & Accessible Modals
 */

import { escapeHtml } from './utils/fileUtils.js';

let toastContainer = null;

function ensureToastContainer() {
  if (!toastContainer) {
    toastContainer = document.getElementById('toast-container');
  }
  return toastContainer;
}

const ICONS = {
  success: 'check-circle-2',
  error: 'alert-circle',
  warning: 'alert-triangle',
  info: 'info',
};

export function showToast(message, type = 'info', duration = 3600) {
  const container = ensureToastContainer();
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');

  const iconName = ICONS[type] || 'info';
  toast.innerHTML = `
    <span class="toast-icon" aria-hidden="true"><i data-lucide="${iconName}"></i></span>
    <span class="toast-message">${escapeHtml(message)}</span>
    <button type="button" class="toast-close" aria-label="Dismiss notification">
      <i data-lucide="x"></i>
    </button>
  `;

  container.appendChild(toast);
  if (window.lucide) {
    window.lucide.createIcons({ attrs: { width: 16, height: 16 }, nameAttr: 'data-lucide' });
  }

  requestAnimationFrame(() => {
    toast.classList.add('toast-visible');
  });

  const dismiss = () => {
    toast.classList.remove('toast-visible');
    toast.addEventListener(
      'transitionend',
      () => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      },
      { once: true }
    );
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 300);
  };

  toast.querySelector('.toast-close')?.addEventListener('click', dismiss);

  if (duration > 0) {
    setTimeout(dismiss, duration);
  }
}

export function openModal({ title, bodyHtml, confirmLabel = 'Confirm', cancelLabel = 'Close', onConfirm = null, tone = 'primary' }) {
  const backdrop = document.getElementById('modal-backdrop');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  const footerEl = document.getElementById('modal-footer');
  if (!backdrop || !titleEl || !bodyEl || !footerEl) return;

  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;

  footerEl.innerHTML = '';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn-secondary';
  cancelBtn.textContent = cancelLabel;
  cancelBtn.addEventListener('click', closeModal);
  footerEl.appendChild(cancelBtn);

  if (onConfirm) {
    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = `btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`;
    confirmBtn.textContent = confirmLabel;
    confirmBtn.addEventListener('click', () => {
      onConfirm();
      closeModal();
    });
    footerEl.appendChild(confirmBtn);
  }

  backdrop.hidden = false;
  requestAnimationFrame(() => {
    backdrop.classList.add('modal-open');
    const focusTarget = backdrop.querySelector('.modal-dialog button, .modal-dialog input');
    if (focusTarget) focusTarget.focus();
  });

  if (window.lucide) {
    window.lucide.createIcons();
  }
}

export function closeModal() {
  const backdrop = document.getElementById('modal-backdrop');
  if (!backdrop) return;
  backdrop.classList.remove('modal-open');
  setTimeout(() => {
    backdrop.hidden = true;
  }, 180);
}
