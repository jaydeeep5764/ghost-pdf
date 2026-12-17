/**
 * Ghost PDF - Global Event Wiring (Sidebar, Topbar, Modals, File Input, State Sync)
 */

import { AppState, persistPreferences, setTheme, subscribe } from './state.js';
import { navigateTo, renderActiveRoute } from './router.js';
import { handleFileSelection, triggerFileBrowse } from './modules/upload.js';
import { closeModal, openModal, showToast } from './notifications.js';
import { formatFileSize } from './utils/fileUtils.js';

export function initGlobalEvents() {
  const shell = document.getElementById('app-shell');
  const sidebarToggleBtn = document.getElementById('sidebar-toggle-btn');
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const themeBtn = document.getElementById('theme-toggle-btn');
  const uploadBtn = document.getElementById('topbar-upload-btn');
  const fileInput = document.getElementById('global-pdf-input');
  const sessionInfoBtn = document.getElementById('session-info-btn');
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalCloseX = document.getElementById('modal-close-x');

  // Apply saved sidebar collapse state
  if (AppState.sidebarCollapsed && shell) {
    shell.classList.add('sidebar-collapsed');
  }

  // Sidebar collapse button
  sidebarToggleBtn?.addEventListener('click', () => {
    AppState.sidebarCollapsed = !AppState.sidebarCollapsed;
    shell?.classList.toggle('sidebar-collapsed', AppState.sidebarCollapsed);
    persistPreferences();
  });

  // Mobile menu toggle
  const closeMobileMenu = () => {
    shell?.classList.remove('mobile-sidebar-open');
    if (sidebarBackdrop) sidebarBackdrop.hidden = true;
  };

  mobileMenuBtn?.addEventListener('click', () => {
    const isOpen = shell?.classList.toggle('mobile-sidebar-open');
    if (sidebarBackdrop) sidebarBackdrop.hidden = !isOpen;
  });

  sidebarBackdrop?.addEventListener('click', closeMobileMenu);

  // Navigation links
  document.querySelectorAll('.nav-item[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigateTo(btn.dataset.route);
    });
  });

  document.querySelector('.brand-link[data-nav]')?.addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo('dashboard');
  });

  // Theme toggle
  themeBtn?.addEventListener('click', () => {
    const next = AppState.theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    syncThemeIcon();
    showToast(`Switched to ${next} mode.`, 'info', 2200);
  });

  // Topbar upload trigger
  uploadBtn?.addEventListener('click', () => {
    const target =
      AppState.currentPage === 'watermark' || AppState.currentPage === 'editor'
        ? AppState.currentPage
        : AppState.preferences.preferredTool || 'editor';
    triggerFileBrowse(target);
  });

  // Global hidden file input change
  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    const targetRoute = fileInput.dataset.targetRoute || null;
    if (file) {
      await handleFileSelection(file, targetRoute);
    }
  });

  // Local session privacy modal
  sessionInfoBtn?.addEventListener('click', () => {
    openModal({
      title: 'Local Browser Session & Privacy',
      bodyHtml: `
        <p>
          <strong>Client-side execution:</strong> Uploaded PDFs are read directly via the browser File API and rendered locally with PDF.js. No files are transmitted to external servers in this stage.
        </p>
        <p>
          <strong>Session memory boundaries:</strong> Your PDF binary bytes remain strictly in browser memory and are never stored in <code>localStorage</code>. Refreshing or closing the browser discards the active document session.
        </p>
        <p>
          <strong>Demo simulations:</strong> Watermark detection/cleaning, visual text replacement previews, and OCR extraction are frontend simulations until you connect your Python backend in <strong>Settings</strong>.
        </p>
      `,
      cancelLabel: 'Got it',
    });
  });

  // Modal close handlers
  modalCloseX?.addEventListener('click', closeModal);
  modalBackdrop?.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalBackdrop && !modalBackdrop.hidden) {
      closeModal();
    }
  });

  // React to document load/unload events across the header and active route
  subscribe((_, topic) => {
    if (
      topic === 'document-loaded' ||
      topic === 'document-unloaded' ||
      topic === 'preferences'
    ) {
      syncHeaderSummary();
      renderActiveRoute();
    } else if (topic === 'theme') {
      syncThemeIcon();
    }
  });

  syncThemeIcon();
  syncHeaderSummary();
}

function syncThemeIcon() {
  const icon = document.getElementById('theme-toggle-icon');
  if (icon) {
    icon.setAttribute('data-lucide', AppState.theme === 'dark' ? 'sun' : 'moon');
    if (window.lucide) window.lucide.createIcons();
  }
}

function syncHeaderSummary() {
  const doc = AppState.document;
  const topStatus = document.getElementById('topbar-doc-status');
  const sideName = document.getElementById('sidebar-doc-name');
  const sideMeta = document.getElementById('sidebar-doc-meta');

  if (doc.file && doc.pdfDoc) {
    const summary = `${doc.name} · ${formatFileSize(doc.size)} · ${doc.pageCount} pg`;
    if (topStatus) topStatus.textContent = summary;
    if (sideName) sideName.textContent = doc.name;
    if (sideMeta) sideMeta.textContent = `${formatFileSize(doc.size)} · ${doc.pageCount} pages`;
  } else {
    if (topStatus) topStatus.textContent = 'No PDF loaded';
    if (sideName) sideName.textContent = 'No document loaded';
    if (sideMeta) sideMeta.textContent = 'Browser memory only';
  }
}
