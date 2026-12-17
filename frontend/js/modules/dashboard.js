/**
 * Ghost PDF - Dashboard Module
 */

import { AppState, persistRecentFiles, notify } from '../state.js';
import { escapeHtml, formatFileSize, formatRelativeTime } from '../utils/fileUtils.js';
import { bindDropzone, loadSampleDocument, triggerFileBrowse, handleFileSelection } from './upload.js';
import { navigateTo } from '../router.js';
import { downloadPDF } from '../services/documentService.js';
import { showToast } from '../notifications.js';

let dashboardSearch = '';
let dashboardFilter = 'all'; // 'all' | 'session' | 'samples'

export function renderDashboard(container) {
  const doc = AppState.document;
  const hasDoc = Boolean(doc.file && doc.pdfDoc);

  container.innerHTML = `
    <div class="page-container">
      <div class="page-header-row">
        <div>
          <h2 class="page-heading">Local PDF Workspace</h2>
          <p class="page-subtitle">
            Inspect PDF documents, simulate watermark detection, and preview text, handwriting, or OCR edits locally in browser memory.
          </p>
        </div>
      </div>

      <div class="dashboard-hero-grid">
        <div
          id="dashboard-dropzone"
          class="dropzone"
          role="button"
          tabindex="0"
          aria-label="Upload PDF file by clicking or dragging and dropping"
        >
          <div class="dropzone-icon" aria-hidden="true">
            <i data-lucide="file-up"></i>
          </div>
          <div class="dropzone-title">Drop a PDF document here</div>
          <p class="dropzone-desc">
            Files are read directly through the browser File API and rendered with PDF.js. Nothing is uploaded to external servers.
          </p>
          <div class="dropzone-actions">
            <button type="button" id="dash-browse-btn" class="btn btn-primary">
              <i data-lucide="folder-open" aria-hidden="true"></i>
              <span>Select PDF from Computer</span>
            </button>
            <button type="button" id="dash-sample-contract-btn" class="btn btn-secondary">
              <i data-lucide="file-text" aria-hidden="true"></i>
              <span>Load Sample Report</span>
            </button>
            <button type="button" id="dash-sample-scan-btn" class="btn btn-secondary">
              <i data-lucide="scan-text" aria-hidden="true"></i>
              <span>Load Scanned Demo</span>
            </button>
          </div>
          <span class="dropzone-constraints">Supports .pdf up to 100 MB · Kept in active session memory only</span>
        </div>

        <section class="panel session-card" aria-label="Active session status">
          <div class="session-card-head">
            <span class="session-card-kicker">Active document session</span>
            ${
              hasDoc
                ? `
                  <h3 class="session-card-title">${escapeHtml(doc.name)}</h3>
                  <div class="meta-inline tabular-nums">
                    <span>${formatFileSize(doc.size)}</span>
                    <span class="meta-sep" aria-hidden="true">·</span>
                    <span>${doc.pageCount} ${doc.pageCount === 1 ? 'page' : 'pages'}</span>
                    <span class="meta-sep" aria-hidden="true">·</span>
                    <span>${doc.isSample ? 'In-memory sample' : 'Local upload'}</span>
                  </div>
                `
                : `
                  <h3 class="session-card-title">No PDF loaded yet</h3>
                  <p class="tool-card-desc">
                    Select a PDF from your device or load one of the built-in sample documents to launch the Watermark Remover or PDF Editor.
                  </p>
                `
            }
          </div>

          <div class="session-card-actions">
            <button type="button" id="dash-open-editor-btn" class="btn btn-primary btn-sm" ${hasDoc ? '' : 'disabled'}>
              <i data-lucide="file-pen-line" aria-hidden="true"></i>
              <span>Open in PDF Editor</span>
            </button>
            <button type="button" id="dash-open-watermark-btn" class="btn btn-secondary btn-sm" ${hasDoc ? '' : 'disabled'}>
              <i data-lucide="eraser" aria-hidden="true"></i>
              <span>Watermark Remover</span>
            </button>
            ${
              hasDoc
                ? `
                  <button type="button" id="dash-export-demo-btn" class="btn btn-ghost btn-sm">
                    <i data-lucide="download" aria-hidden="true"></i>
                    <span>Export Unprocessed Demo</span>
                  </button>
                `
                : ''
            }
          </div>

          <div class="sample-strip">
            <span class="sample-strip-label">Session persistence notice</span>
            <p class="setting-help">
              Active PDF bytes stay in browser memory. Refreshing or closing this tab clears the active document while keeping your UI preferences.
            </p>
          </div>
        </section>
      </div>

      <section class="tool-cards-grid" aria-label="Workspace tools">
        <article class="panel tool-card">
          <div class="tool-card-top">
            <div class="tool-card-title-row">
              <div class="tool-card-icon" aria-hidden="true"><i data-lucide="eraser"></i></div>
              <h3 class="tool-card-title">Watermark Remover</h3>
            </div>
            <p class="tool-card-desc">
              Run a 5-step interactive workflow: inspect simulated vector, image, XObject, SMask, OCG, and metadata detections, draw custom canvas regions, and preview demo cleaning.
            </p>
          </div>
          <div>
            <button type="button" class="btn btn-secondary btn-sm" data-launch-tool="watermark">
              <span>Launch Workflow</span>
              <i data-lucide="arrow-right" aria-hidden="true"></i>
            </button>
          </div>
        </article>

        <article class="panel tool-card">
          <div class="tool-card-top">
            <div class="tool-card-title-row">
              <div class="tool-card-icon" aria-hidden="true"><i data-lucide="type"></i></div>
              <h3 class="tool-card-title">PDF Text &amp; Handwriting</h3>
            </div>
            <p class="tool-card-desc">
              Select real PDF.js text layers, customize replacement typography, horizontal scaling, and baseline alignment, or add live handwriting overlays with Undo/Redo.
            </p>
          </div>
          <div>
            <button type="button" class="btn btn-secondary btn-sm" data-launch-tool="editor">
              <span>Open PDF Editor</span>
              <i data-lucide="arrow-right" aria-hidden="true"></i>
            </button>
          </div>
        </article>

        <article class="panel tool-card">
          <div class="tool-card-top">
            <div class="tool-card-title-row">
              <div class="tool-card-icon" aria-hidden="true"><i data-lucide="scan-text"></i></div>
              <h3 class="tool-card-title">Simulated OCR Review</h3>
            </div>
            <p class="tool-card-desc">
              Test scanned-document extraction flows with simulated OCR bounding boxes, selectable text blocks, and replacement previews ready for backend OCR hooks.
            </p>
          </div>
          <div>
            <button type="button" class="btn btn-secondary btn-sm" data-launch-tool="ocr">
              <span>Open OCR Workspace</span>
              <i data-lucide="arrow-right" aria-hidden="true"></i>
            </button>
          </div>
        </article>
      </section>

      <section class="panel" aria-label="Recent session files">
        <div class="panel-header">
          <h3 class="panel-title">Recent Files</h3>
          <div class="table-toolbar">
            <div class="search-input-wrap">
              <i data-lucide="search" aria-hidden="true"></i>
              <input
                type="search"
                id="dash-recent-search"
                class="input"
                placeholder="Search filenames..."
                value="${escapeHtml(dashboardSearch)}"
                aria-label="Search recent files"
              />
            </div>
            <div class="segmented-filter" role="tablist" aria-label="Filter recent files">
              <button type="button" class="segmented-btn ${dashboardFilter === 'all' ? 'active' : ''}" data-dash-filter="all">All</button>
              <button type="button" class="segmented-btn ${dashboardFilter === 'session' ? 'active' : ''}" data-dash-filter="session">In Memory</button>
              <button type="button" class="segmented-btn ${dashboardFilter === 'samples' ? 'active' : ''}" data-dash-filter="samples">Samples</button>
            </div>
          </div>
        </div>
        <div id="dash-recent-body"></div>
      </section>
    </div>
  `;

  bindDashboardEvents(container);
  renderRecentSnippet(container.querySelector('#dash-recent-body'));
}

function bindDashboardEvents(container) {
  const dropzone = container.querySelector('#dashboard-dropzone');
  bindDropzone(dropzone, AppState.preferences.preferredTool || 'editor');

  container.querySelector('#dash-browse-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerFileBrowse(AppState.preferences.preferredTool || 'editor');
  });

  container.querySelector('#dash-sample-contract-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    loadSampleDocument('contract');
  });

  container.querySelector('#dash-sample-scan-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    loadSampleDocument('scanned');
  });

  container.querySelector('#dash-open-editor-btn')?.addEventListener('click', () => {
    AppState.editor.activeTab = 'text';
    navigateTo('editor');
  });

  container.querySelector('#dash-open-watermark-btn')?.addEventListener('click', () => {
    navigateTo('watermark');
  });

  container.querySelector('#dash-export-demo-btn')?.addEventListener('click', async () => {
    try {
      const res = await downloadPDF(AppState.sessionId);
      showToast(`Exported unprocessed demo "${res.filename}".`, 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  container.querySelectorAll('[data-launch-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.launchTool;
      if (target === 'ocr') {
        AppState.editor.activeTab = 'ocr';
        navigateTo('editor');
      } else {
        navigateTo(target);
      }
    });
  });

  const searchInput = container.querySelector('#dash-recent-search');
  searchInput?.addEventListener('input', (e) => {
    dashboardSearch = e.target.value;
    renderRecentSnippet(container.querySelector('#dash-recent-body'));
  });

  container.querySelectorAll('[data-dash-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dashboardFilter = btn.dataset.dashFilter;
      container.querySelectorAll('[data-dash-filter]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderRecentSnippet(container.querySelector('#dash-recent-body'));
    });
  });
}

function renderRecentSnippet(targetEl) {
  if (!targetEl) return;
  const query = dashboardSearch.trim().toLowerCase();

  const items = AppState.recentFiles.filter((item) => {
    if (query && !item.name.toLowerCase().includes(query)) return false;
    if (dashboardFilter === 'session' && !AppState.inMemoryFiles.has(item.id)) return false;
    if (dashboardFilter === 'samples' && !item.isSample) return false;
    return true;
  });

  if (items.length === 0) {
    targetEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true"><i data-lucide="files"></i></div>
        <div class="empty-state-title">${AppState.recentFiles.length === 0 ? 'No recent PDF files' : 'No matching documents'}</div>
        <p class="empty-state-desc">
          ${
            AppState.recentFiles.length === 0
              ? 'Upload a local PDF or load a sample document above to see it tracked during this browser session.'
              : 'Try clearing your search query or switching the active filter.'
          }
        </p>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  targetEl.innerHTML = `
    <div class="data-table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Document</th>
            <th>Size</th>
            <th>Pages</th>
            <th>Availability</th>
            <th>Last Opened</th>
            <th class="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .slice(0, 6)
            .map((item) => {
              const inMemory = AppState.inMemoryFiles.has(item.id) || item.isSample;
              const isActive = AppState.document.id === item.id;
              return `
                <tr>
                  <td>
                    <div style="font-weight: 600;">${escapeHtml(item.name)}</div>
                    <div class="meta-inline">
                      <span>${item.isSample ? 'Sample PDF' : 'Local PDF'}</span>
                      ${isActive ? '<span class="meta-sep" aria-hidden="true">·</span><span>Active</span>' : ''}
                    </div>
                  </td>
                  <td class="mono">${formatFileSize(item.size)}</td>
                  <td class="mono">${item.pageCount || '—'}</td>
                  <td>${inMemory ? 'Ready in memory' : 'Metadata only (re-select file)'}</td>
                  <td class="tabular-nums">${formatRelativeTime(item.lastOpenedAt)}</td>
                  <td>
                    <div class="table-actions-cell">
                      <button type="button" class="btn btn-secondary btn-xs" data-open-doc="${escapeHtml(item.id)}" data-open-route="editor">
                        Editor
                      </button>
                      <button type="button" class="btn btn-secondary btn-xs" data-open-doc="${escapeHtml(item.id)}" data-open-route="watermark">
                        Watermark
                      </button>
                      <button type="button" class="icon-btn" data-remove-doc="${escapeHtml(item.id)}" aria-label="Remove from recent list" title="Remove">
                        <i data-lucide="trash-2"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;

  targetEl.querySelectorAll('[data-open-doc]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.openDoc;
      const route = btn.dataset.openRoute || 'editor';
      const entry = AppState.recentFiles.find((f) => f.id === id);
      if (!entry) return;

      if (AppState.document.id === id && AppState.document.pdfDoc) {
        navigateTo(route);
        return;
      }

      const memFile = AppState.inMemoryFiles.get(id);
      if (memFile) {
        await handleFileSelection(memFile, route);
        return;
      }

      if (entry.isSample) {
        await loadSampleDocument(entry.sampleType || 'contract', route);
        return;
      }

      showToast(
        `"${entry.name}" was from a previous browser session. Please re-select the PDF from your computer.`,
        'warning',
        4500
      );
      triggerFileBrowse(route);
    });
  });

  targetEl.querySelectorAll('[data-remove-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.removeDoc;
      AppState.recentFiles = AppState.recentFiles.filter((f) => f.id !== id);
      AppState.inMemoryFiles.delete(id);
      persistRecentFiles();
      notify('recent-files');
      renderRecentSnippet(targetEl);
      showToast('Removed entry from recent files list.', 'info');
    });
  });

  if (window.lucide) window.lucide.createIcons();
}
