/**
 * Ghost PDF - Recent Files Module
 */

import { AppState, persistRecentFiles } from '../state.js';
import { escapeHtml, formatFileSize, formatRelativeTime } from '../utils/fileUtils.js';
import { navigateTo } from '../router.js';
import { handleFileSelection, loadSampleDocument, triggerFileBrowse } from './upload.js';
import { openModal, showToast } from '../notifications.js';

let recentSearch = '';
let recentFilter = 'all'; // 'all' | 'memory' | 'uploads' | 'samples'
let recentSort = 'newest'; // 'newest' | 'name' | 'size'

export function renderRecentFiles(container) {
  container.innerHTML = `
    <div class="page-container">
      <div class="page-header-row">
        <div>
          <h2 class="page-heading">Recent Files</h2>
          <p class="page-subtitle">
            File metadata is stored locally for convenience. Active PDF binary bytes stay in browser memory only during this session.
          </p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" id="recent-upload-btn" class="btn btn-primary btn-sm">
            <i data-lucide="upload" aria-hidden="true"></i>
            <span>Open Local PDF</span>
          </button>
          <button type="button" id="recent-clear-all-btn" class="btn btn-secondary btn-sm">
            <i data-lucide="trash-2" aria-hidden="true"></i>
            <span>Clear History</span>
          </button>
        </div>
      </div>

      <section class="panel">
        <div class="panel-header">
          <div class="table-toolbar" style="width:100%;">
            <div class="search-input-wrap">
              <i data-lucide="search" aria-hidden="true"></i>
              <input
                type="search"
                id="recent-search-input"
                class="input"
                placeholder="Filter by filename..."
                value="${escapeHtml(recentSearch)}"
                aria-label="Filter recent files by filename"
              />
            </div>

            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
              <div class="segmented-filter" role="tablist" aria-label="Filter source">
                <button type="button" class="segmented-btn ${recentFilter === 'all' ? 'active' : ''}" data-recent-filter="all">All</button>
                <button type="button" class="segmented-btn ${recentFilter === 'memory' ? 'active' : ''}" data-recent-filter="memory">In Memory</button>
                <button type="button" class="segmented-btn ${recentFilter === 'uploads' ? 'active' : ''}" data-recent-filter="uploads">Uploads</button>
                <button type="button" class="segmented-btn ${recentFilter === 'samples' ? 'active' : ''}" data-recent-filter="samples">Samples</button>
              </div>

              <select id="recent-sort-select" class="select" style="width:auto; min-width:140px;" aria-label="Sort recent files">
                <option value="newest" ${recentSort === 'newest' ? 'selected' : ''}>Newest first</option>
                <option value="name" ${recentSort === 'name' ? 'selected' : ''}>Name A–Z</option>
                <option value="size" ${recentSort === 'size' ? 'selected' : ''}>Largest size</option>
              </select>
            </div>
          </div>
        </div>
        <div id="recent-table-container"></div>
      </section>
    </div>
  `;

  container.querySelector('#recent-upload-btn')?.addEventListener('click', () => {
    triggerFileBrowse('editor');
  });

  container.querySelector('#recent-clear-all-btn')?.addEventListener('click', () => {
    if (AppState.recentFiles.length === 0) {
      showToast('Recent files list is already empty.', 'info');
      return;
    }
    openModal({
      title: 'Clear Recent Files History',
      bodyHtml:
        '<p>This removes all saved recent file metadata entries from localStorage. Any currently open PDF in the editor remains active until you close or refresh the tab.</p>',
      confirmLabel: 'Clear History',
      tone: 'danger',
      onConfirm: () => {
        AppState.recentFiles = [];
        persistRecentFiles();
        renderRecentTable(container.querySelector('#recent-table-container'));
        showToast('Recent files history cleared.', 'success');
      },
    });
  });

  container.querySelector('#recent-search-input')?.addEventListener('input', (e) => {
    recentSearch = e.target.value;
    renderRecentTable(container.querySelector('#recent-table-container'));
  });

  container.querySelectorAll('[data-recent-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      recentFilter = btn.dataset.recentFilter;
      container.querySelectorAll('[data-recent-filter]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderRecentTable(container.querySelector('#recent-table-container'));
    });
  });

  container.querySelector('#recent-sort-select')?.addEventListener('change', (e) => {
    recentSort = e.target.value;
    renderRecentTable(container.querySelector('#recent-table-container'));
  });

  renderRecentTable(container.querySelector('#recent-table-container'));
}

function renderRecentTable(targetEl) {
  if (!targetEl) return;

  const query = recentSearch.trim().toLowerCase();
  const filtered = AppState.recentFiles
    .filter((item) => {
      if (query && !item.name.toLowerCase().includes(query)) return false;
      const inMemory = AppState.inMemoryFiles.has(item.id) || item.isSample;
      if (recentFilter === 'memory' && !inMemory) return false;
      if (recentFilter === 'uploads' && item.isSample) return false;
      if (recentFilter === 'samples' && !item.isSample) return false;
      return true;
    })
    .sort((a, b) => {
      if (recentSort === 'name') return a.name.localeCompare(b.name);
      if (recentSort === 'size') return (b.size || 0) - (a.size || 0);
      return (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0);
    });

  if (filtered.length === 0) {
    targetEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon" aria-hidden="true"><i data-lucide="folder-search"></i></div>
        <div class="empty-state-title">No documents match your filter</div>
        <p class="empty-state-desc">
          Upload a local PDF document or load a built-in sample to populate your session history.
        </p>
        <div style="display:flex; gap:8px; margin-top:6px;">
          <button type="button" id="recent-empty-sample" class="btn btn-secondary btn-sm">Load Sample Report</button>
          <button type="button" id="recent-empty-upload" class="btn btn-primary btn-sm">Upload PDF</button>
        </div>
      </div>
    `;
    targetEl.querySelector('#recent-empty-sample')?.addEventListener('click', () => {
      loadSampleDocument('contract', 'editor');
    });
    targetEl.querySelector('#recent-empty-upload')?.addEventListener('click', () => {
      triggerFileBrowse('editor');
    });
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  targetEl.innerHTML = `
    <div class="data-table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Filename</th>
            <th>Source</th>
            <th>Size</th>
            <th>Pages</th>
            <th>Session Availability</th>
            <th>Last Opened</th>
            <th class="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((item) => {
              const inMemory = AppState.inMemoryFiles.has(item.id) || item.isSample;
              const isActive = AppState.document.id === item.id;
              return `
                <tr>
                  <td>
                    <div style="font-weight:600;">${escapeHtml(item.name)}</div>
                    ${isActive ? '<span class="setting-help">Currently active</span>' : ''}
                  </td>
                  <td>${item.isSample ? 'Built-in sample' : 'Local computer'}</td>
                  <td class="mono">${formatFileSize(item.size)}</td>
                  <td class="mono">${item.pageCount || '—'}</td>
                  <td>${inMemory ? 'Loaded in memory' : 'Needs re-selection'}</td>
                  <td class="tabular-nums">${formatRelativeTime(item.lastOpenedAt)}</td>
                  <td>
                    <div class="table-actions-cell">
                      <button type="button" class="btn btn-secondary btn-xs" data-recent-open="${escapeHtml(item.id)}" data-route="editor">
                        Open Editor
                      </button>
                      <button type="button" class="btn btn-secondary btn-xs" data-recent-open="${escapeHtml(item.id)}" data-route="watermark">
                        Watermark
                      </button>
                      <button type="button" class="icon-btn" data-recent-del="${escapeHtml(item.id)}" aria-label="Delete entry" title="Remove entry">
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

  targetEl.querySelectorAll('[data-recent-open]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.recentOpen;
      const route = btn.dataset.route || 'editor';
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
        `"${entry.name}" is not in browser memory anymore. Select the file again to inspect it.`,
        'warning',
        4500
      );
      triggerFileBrowse(route);
    });
  });

  targetEl.querySelectorAll('[data-recent-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.recentDel;
      AppState.recentFiles = AppState.recentFiles.filter((f) => f.id !== id);
      AppState.inMemoryFiles.delete(id);
      persistRecentFiles();
      renderRecentTable(targetEl);
      showToast('Removed entry from recent files.', 'info');
    });
  });

  if (window.lucide) window.lucide.createIcons();
}
