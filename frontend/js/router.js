/**
 * Ghost PDF - Client-Side Router
 */

import { AppState, setRoute } from './state.js';
import { renderDashboard } from './modules/dashboard.js';
import { renderWatermarkWorkspace } from './modules/watermark.js';
import { renderEditorWorkspace } from './modules/editor.js';
import { renderRecentFiles } from './modules/recentFiles.js';
import { renderSettings } from './modules/settings.js';

const ROUTES = {
  dashboard: { title: 'Dashboard', render: renderDashboard },
  watermark: { title: 'Watermark Remover', render: renderWatermarkWorkspace },
  editor: { title: 'PDF Editor', render: renderEditorWorkspace },
  recent: { title: 'Recent Files', render: renderRecentFiles },
  settings: { title: 'Settings', render: renderSettings },
};

export function navigateTo(route, updateHash = true) {
  const safeRoute = ROUTES[route] ? route : 'dashboard';
  setRoute(safeRoute);

  if (updateHash && window.location.hash !== `#${safeRoute}`) {
    window.location.hash = `#${safeRoute}`;
  }

  // Update sidebar active state
  document.querySelectorAll('.nav-item[data-route]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === safeRoute);
  });

  // Update top bar title
  const titleEl = document.getElementById('topbar-page-title');
  if (titleEl) {
    titleEl.textContent = ROUTES[safeRoute].title;
  }

  // Close mobile drawer if open
  const shell = document.getElementById('app-shell');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (shell?.classList.contains('mobile-sidebar-open')) {
    shell.classList.remove('mobile-sidebar-open');
    if (backdrop) backdrop.hidden = true;
  }

  const viewport = document.getElementById('main-viewport');
  if (viewport) {
    ROUTES[safeRoute].render(viewport);
  }

  if (window.lucide) {
    window.lucide.createIcons();
  }
}

export function renderActiveRoute() {
  navigateTo(AppState.currentPage, false);
}

export function initRouter() {
  const handleHash = () => {
    const hash = (window.location.hash || '').replace(/^#/, '');
    if (ROUTES[hash]) {
      navigateTo(hash, false);
    } else {
      navigateTo(AppState.currentPage || 'dashboard', true);
    }
  };

  window.addEventListener('hashchange', handleHash);
  handleHash();
}
