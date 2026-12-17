/**
 * Ghost PDF - Settings & Backend Integration Configuration Module
 */

import {
  AppState,
  notify,
  persistPreferences,
  resetDocumentWorkflowState,
  setTheme,
} from '../state.js';
import { ApiConfig, updateApiConfig } from '../services/api.js';
import { escapeHtml, revokeManagedObjectUrl } from '../utils/fileUtils.js';
import { openModal, showToast } from '../notifications.js';

export function renderSettings(container) {
  container.innerHTML = `
    <div class="page-container">
      <div class="page-header-row">
        <div>
          <h2 class="page-heading">Settings</h2>
          <p class="page-subtitle">
            Manage workspace appearance, viewer defaults, local session data, and future Python backend connection parameters.
          </p>
        </div>
      </div>

      <div class="settings-grid">
        <section class="panel">
          <div class="panel-header">
            <h3 class="panel-title">Appearance &amp; Viewer Defaults</h3>
          </div>
          <div class="panel-body">
            <div class="setting-row">
              <div class="setting-info">
                <span class="setting-name">Color Theme</span>
                <span class="setting-help">Saved in localStorage across browser visits.</span>
              </div>
              <div class="segmented-filter" role="group" aria-label="Theme selection">
                <button type="button" class="segmented-btn ${AppState.theme === 'light' ? 'active' : ''}" data-set-theme="light">Light</button>
                <button type="button" class="segmented-btn ${AppState.theme === 'dark' ? 'active' : ''}" data-set-theme="dark">Dark</button>
              </div>
            </div>

            <div class="setting-row">
              <div class="setting-info">
                <span class="setting-name">Default Zoom Level</span>
                <span class="setting-help">Applied when opening a new PDF document.</span>
              </div>
              <select id="setting-default-zoom" class="select" style="width:130px;">
                <option value="0.75" ${AppState.preferences.defaultZoom === 0.75 ? 'selected' : ''}>75%</option>
                <option value="1" ${AppState.preferences.defaultZoom === 1 ? 'selected' : ''}>100%</option>
                <option value="1.25" ${AppState.preferences.defaultZoom === 1.25 ? 'selected' : ''}>125%</option>
                <option value="1.5" ${AppState.preferences.defaultZoom === 1.5 ? 'selected' : ''}>150%</option>
              </select>
            </div>

            <div class="setting-row">
              <div class="setting-info">
                <span class="setting-name">Default Tool After Upload</span>
                <span class="setting-help">Where newly uploaded PDFs open from the Dashboard.</span>
              </div>
              <select id="setting-preferred-tool" class="select" style="width:180px;">
                <option value="editor" ${AppState.preferences.preferredTool === 'editor' ? 'selected' : ''}>PDF Editor</option>
                <option value="watermark" ${AppState.preferences.preferredTool === 'watermark' ? 'selected' : ''}>Watermark Remover</option>
              </select>
            </div>

            <div class="setting-row">
              <div class="setting-info">
                <span class="setting-name">Show Page Thumbnails Rail</span>
                <span class="setting-help">Display side thumbnail strip inside PDF viewers.</span>
              </div>
              <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
                <input type="checkbox" id="setting-show-thumbs" ${AppState.preferences.showThumbnails ? 'checked' : ''} />
                <span>Enabled</span>
              </label>
            </div>
          </div>
        </section>

        <section class="panel">
          <div class="panel-header">
            <h3 class="panel-title">Future Python Backend Integration</h3>
          </div>
          <div class="panel-body" style="display:flex; flex-direction:column; gap:14px;">
            <div class="field-group">
              <label class="field-label" for="setting-api-mode">Service Execution Mode</label>
              <select id="setting-api-mode" class="select">
                <option value="mock" ${ApiConfig.USE_MOCK_API ? 'selected' : ''}>Frontend Mock Simulation (USE_MOCK_API = true)</option>
                <option value="backend" ${!ApiConfig.USE_MOCK_API ? 'selected' : ''}>Live Python Backend API (USE_MOCK_API = false)</option>
              </select>
            </div>

            <div class="field-group">
              <label class="field-label" for="setting-api-url">
                <span>API Base URL</span>
                <span class="mono">API_BASE_URL</span>
              </label>
              <input
                type="url"
                id="setting-api-url"
                class="input mono"
                placeholder="e.g. http://localhost:8000"
                value="${escapeHtml(ApiConfig.API_BASE_URL)}"
              />
            </div>

            <div style="display:flex; gap:8px; align-items:center;">
              <button type="button" id="setting-save-api-btn" class="btn btn-primary btn-sm">
                Save API Configuration
              </button>
              <span class="setting-help" id="setting-api-status">
                ${ApiConfig.USE_MOCK_API ? 'Using isolated client-side mock services.' : 'Live backend requests active.'}
              </span>
            </div>

            <div class="wm-demo-notice">
              <strong>Connected service endpoints:</strong>
              <div class="mono" style="margin-top:6px; font-size:11.5px; line-height:1.6;">
                POST /api/documents/upload<br />
                POST /api/watermark/{sessionId}/analyze<br />
                POST /api/watermark/{sessionId}/clean<br />
                POST /api/editor/{sessionId}/apply<br />
                POST /api/ocr/{sessionId}/pages/{page}<br />
                GET  /api/documents/{sessionId}/download
              </div>
            </div>
          </div>
        </section>
      </div>

      <section class="panel">
        <div class="panel-header">
          <h3 class="panel-title">Session &amp; Storage Privacy Controls</h3>
        </div>
        <div class="panel-body" style="display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap;">
          <div class="setting-info">
            <span class="setting-name">Clear Active Document Memory</span>
            <span class="setting-help">
              Discards the currently loaded PDF bytes, revokes object URLs, and resets editing history.
            </span>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" id="setting-clear-doc-btn" class="btn btn-secondary btn-sm" ${AppState.document.file ? '' : 'disabled'}>
              Unload Active PDF
            </button>
            <button type="button" id="setting-reset-prefs-btn" class="btn btn-danger btn-sm">
              Reset Preferences
            </button>
          </div>
        </div>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setTheme(btn.dataset.setTheme);
      container.querySelectorAll('[data-set-theme]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      showToast(`Switched to ${AppState.theme} theme.`, 'info');
    });
  });

  container.querySelector('#setting-default-zoom')?.addEventListener('change', (e) => {
    AppState.preferences.defaultZoom = Number(e.target.value) || 1;
    persistPreferences();
    showToast(`Default zoom updated to ${Math.round(AppState.preferences.defaultZoom * 100)}%.`, 'success');
  });

  container.querySelector('#setting-preferred-tool')?.addEventListener('change', (e) => {
    AppState.preferences.preferredTool = e.target.value;
    persistPreferences();
    showToast('Default upload destination saved.', 'success');
  });

  container.querySelector('#setting-show-thumbs')?.addEventListener('change', (e) => {
    AppState.preferences.showThumbnails = Boolean(e.target.checked);
    persistPreferences();
    notify('preferences');
    showToast(`Thumbnail rail ${AppState.preferences.showThumbnails ? 'enabled' : 'hidden'}.`, 'info');
  });

  container.querySelector('#setting-save-api-btn')?.addEventListener('click', () => {
    const mode = container.querySelector('#setting-api-mode')?.value;
    const baseUrl = container.querySelector('#setting-api-url')?.value || '';
    const useMock = mode !== 'backend';

    if (!useMock && !baseUrl.trim()) {
      showToast('Enter an API_BASE_URL before switching off mock mode, or keep Mock Mode active.', 'warning');
      return;
    }

    updateApiConfig({ apiBaseUrl: baseUrl, useMockApi: useMock });
    const statusEl = container.querySelector('#setting-api-status');
    if (statusEl) {
      statusEl.textContent = useMock
        ? 'Using isolated client-side mock services.'
        : `Live backend target: ${ApiConfig.API_BASE_URL}`;
    }
    showToast('API configuration saved.', 'success');
  });

  container.querySelector('#setting-clear-doc-btn')?.addEventListener('click', () => {
    if (AppState.document.objectUrl) {
      revokeManagedObjectUrl(AppState.document.objectUrl);
    }
    AppState.sessionId = null;
    AppState.document = {
      id: null,
      file: null,
      arrayBuffer: null,
      objectUrl: null,
      pdfDoc: null,
      name: '',
      size: 0,
      pageCount: 0,
      currentPage: 1,
      zoom: AppState.preferences.defaultZoom || 1,
      fitMode: 'custom',
      loading: false,
      error: null,
      isSample: false,
      sampleType: null,
      textCache: {},
    };
    resetDocumentWorkflowState();
    notify('document-unloaded');
    renderSettings(container);
    showToast('Active PDF unloaded from browser memory.', 'info');
  });

  container.querySelector('#setting-reset-prefs-btn')?.addEventListener('click', () => {
    openModal({
      title: 'Reset Workspace Preferences',
      bodyHtml: '<p>Restore default light theme, 100% zoom, thumbnail rail, and mock API mode?</p>',
      confirmLabel: 'Reset Preferences',
      tone: 'danger',
      onConfirm: () => {
        AppState.preferences = {
          defaultZoom: 1,
          preferredTool: 'editor',
          showThumbnails: true,
          apiBaseUrl: '',
          useMockApi: true,
        };
        setTheme('light');
        persistPreferences();
        renderSettings(container);
        showToast('Preferences restored to defaults.', 'success');
      },
    });
  });
}
