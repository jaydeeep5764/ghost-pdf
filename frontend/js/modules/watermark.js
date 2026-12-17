/**
 * Ghost PDF - Watermark Remover Dynamic Workflow Module
 * 5-Step Flow: 1. Upload -> 2. Analyze -> 3. Select -> 4. Clean (Demo Preview) -> 5. Download (Unprocessed Demo)
 */

import { AppState } from '../state.js';
import { createPdfViewer } from './pdfViewer.js';
import { analyzeWatermarks, cleanWatermarks } from '../services/watermarkService.js';
import { downloadPDF } from '../services/documentService.js';
import { drawWatermarkOverlays } from '../utils/canvasUtils.js';
import { escapeHtml, formatFileSize, generateId } from '../utils/fileUtils.js';
import { showToast } from '../notifications.js';
import { loadSampleDocument, triggerFileBrowse } from './upload.js';

let viewerInstance = null;

export function renderWatermarkWorkspace(container) {
  container.innerHTML = `
    <div class="studio-workspace">
      <div class="studio-viewer-pane" id="wm-viewer-pane"></div>
      <aside class="studio-inspector-pane" aria-label="Watermark Remover Controls">
        <div class="workflow-stepper" id="wm-stepper"></div>
        <div class="inspector-scroll" id="wm-inspector-body"></div>
        <div class="inspector-footer" id="wm-inspector-footer"></div>
      </aside>
    </div>
  `;

  const viewerPane = container.querySelector('#wm-viewer-pane');

  viewerInstance = createPdfViewer(viewerPane, {
    mode: 'watermark',
    isOverlayInteractive: () => Boolean(AppState.watermark.regionSelectMode),
    onRegionDrawn: ({ page, normRect }) => {
      AppState.watermark.customRegions.push({
        id: generateId('reg'),
        page,
        ...normRect,
      });
      AppState.watermark.regionSelectMode = false;
      if (AppState.watermark.step < 3) {
        AppState.watermark.step = 3;
      }
      viewerInstance?.syncOverlayInteractivity();
      viewerInstance?.redrawOverlay();
      renderInspector(container);
      showToast(`Custom region added on page ${page}.`, 'success');
    },
    onRenderOverlay: (ctx, width, height, activeDrag) => {
      const wm = AppState.watermark;
      const currentPage = AppState.document.currentPage;

      // Collect regions from selected detection items + custom regions on current page
      const selectedRegions = [];
      for (const cat of wm.detections) {
        for (const item of cat.items) {
          if (wm.selectedItems.includes(item.id) && item.normRegion) {
            selectedRegions.push(item.normRegion);
          }
        }
      }
      for (const reg of wm.customRegions) {
        if (reg.page === currentPage) {
          selectedRegions.push(reg);
        }
      }

      drawWatermarkOverlays(ctx, width, height, {
        regions: selectedRegions,
        activeDrag,
        cleanedDemo: wm.cleanedDemoReady,
        showDemoOverlay: wm.showDemoOverlay,
      });
    },
  });

  renderInspector(container);
}

function computeCurrentStep() {
  const wm = AppState.watermark;
  if (!AppState.document.file) return 1;
  if (wm.cleanedDemoReady) return 5;
  if (wm.processing) return 4;
  if (wm.analyzed && (wm.selectedItems.length > 0 || wm.customRegions.length > 0)) return 3;
  if (wm.analyzed) return 2;
  return 1;
}

function renderStepper(stepperEl) {
  const step = computeCurrentStep();
  const labels = ['Upload', 'Analyze', 'Select', 'Clean', 'Download'];

  stepperEl.innerHTML = labels
    .map((label, idx) => {
      const num = idx + 1;
      const cls = num < step ? 'is-done' : num === step ? 'is-active' : '';
      return `
        <div class="step-item ${cls}">
          <span class="step-num">${num < step ? '✓' : num}</span>
          <span>${label}</span>
        </div>
      `;
    })
    .join('');
}

function renderInspector(container) {
  const stepperEl = container.querySelector('#wm-stepper');
  const bodyEl = container.querySelector('#wm-inspector-body');
  const footerEl = container.querySelector('#wm-inspector-footer');
  if (!stepperEl || !bodyEl || !footerEl) return;

  renderStepper(stepperEl);

  const doc = AppState.document;
  const wm = AppState.watermark;
  const hasDoc = Boolean(doc.file && doc.pdfDoc);

  if (!hasDoc) {
    bodyEl.innerHTML = `
      <div class="wm-demo-notice">
        <strong>Step 1: Upload a PDF</strong>
        <p style="margin-top:6px;">
          Load any local PDF or use a built-in sample document to begin watermark inspection simulation.
        </p>
      </div>
      <div style="display:flex; flex-direction:column; gap:8px;">
        <button type="button" id="wm-upload-btn" class="btn btn-primary btn-sm">
          <i data-lucide="upload" aria-hidden="true"></i>
          <span>Select PDF from Computer</span>
        </button>
        <button type="button" id="wm-sample-btn" class="btn btn-secondary btn-sm">
          <i data-lucide="file-text" aria-hidden="true"></i>
          <span>Load Sample Report (with Draft Stamp)</span>
        </button>
      </div>
    `;
    footerEl.innerHTML = '';

    bodyEl.querySelector('#wm-upload-btn')?.addEventListener('click', () => triggerFileBrowse('watermark'));
    bodyEl.querySelector('#wm-sample-btn')?.addEventListener('click', () => loadSampleDocument('contract', 'watermark'));
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  const allItems = wm.detections.flatMap((c) => c.items);
  const selectedCount = wm.selectedItems.length;
  const customCount = wm.customRegions.length;

  bodyEl.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:4px;">
      <span class="setting-help">Loaded document</span>
      <strong style="font-size:13.5px; word-break:break-word;">${escapeHtml(doc.name)}</strong>
      <div class="meta-inline tabular-nums">
        <span>${formatFileSize(doc.size)}</span>
        <span class="meta-sep" aria-hidden="true">·</span>
        <span>${doc.pageCount} ${doc.pageCount === 1 ? 'page' : 'pages'}</span>
      </div>
    </div>

    ${
      wm.analyzing
        ? `
          <div class="panel" style="padding:12px; display:flex; flex-direction:column; gap:8px;">
            <div style="display:flex; align-items:center; justify-content:space-between; font-size:12.5px; font-weight:600;">
              <span>Simulating watermark scan...</span>
              <span class="mono">${wm.analyzeProgress}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${wm.analyzeProgress}%"></div>
            </div>
          </div>
        `
        : ''
    }

    ${
      wm.processing
        ? `
          <div class="panel" style="padding:12px; display:flex; flex-direction:column; gap:8px;">
            <div style="display:flex; align-items:center; justify-content:space-between; font-size:12.5px; font-weight:600;">
              <span>Generating demo preview...</span>
              <span class="mono">${wm.cleanProgress}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${wm.cleanProgress}%"></div>
            </div>
          </div>
        `
        : ''
    }

    ${
      wm.cleanedDemoReady
        ? `
          <div class="wm-demo-notice">
            <strong>Demo Cleaning Preview Ready</strong>
            <p style="margin-top:4px;">
              This frontend preview simulates masking ${selectedCount} detected element(s) and ${customCount} custom region(s). The original PDF bytes in memory are unchanged; real stream removal requires the Python backend.
            </p>
            <label style="display:flex; align-items:center; gap:8px; margin-top:8px; cursor:pointer; font-weight:500;">
              <input type="checkbox" id="wm-toggle-demo-overlay" ${wm.showDemoOverlay ? 'checked' : ''} />
              <span>Show Demo Preview Overlay</span>
            </label>
          </div>
        `
        : ''
    }

    <div style="display:flex; flex-direction:column; gap:8px;">
      <div class="wm-toolbar-row">
        <span style="font-size:13px; font-weight:600;">Custom Canvas Regions</span>
        <div style="display:flex; gap:6px;">
          <button type="button" id="wm-draw-region-btn" class="btn btn-secondary btn-xs ${wm.regionSelectMode ? 'is-active' : ''}">
            <i data-lucide="square-dashed-mouse-pointer" aria-hidden="true"></i>
            <span>${wm.regionSelectMode ? 'Drag on PDF...' : 'Select Region'}</span>
          </button>
          ${
            customCount > 0
              ? `<button type="button" id="wm-clear-regions-btn" class="btn btn-ghost btn-xs">Clear</button>`
              : ''
          }
        </div>
      </div>

      ${
        customCount > 0
          ? `
            <div class="wm-region-list">
              ${wm.customRegions
                .map(
                  (reg, idx) => `
                  <div class="wm-region-row">
                    <span class="mono">Region ${idx + 1} · Pg ${reg.page}</span>
                    <button type="button" class="btn btn-ghost btn-xs" data-del-region="${escapeHtml(reg.id)}">Remove</button>
                  </div>
                `
                )
                .join('')}
            </div>
          `
          : `<p class="setting-help">Use "Select Region" to drag a custom rectangle over a watermark on the PDF page.</p>`
      }
    </div>

    ${
      wm.analyzed
        ? `
          <div style="display:flex; flex-direction:column; gap:10px;">
            <div class="wm-toolbar-row">
              <span style="font-size:13px; font-weight:600;">Mock Detection Results</span>
              <div style="display:flex; gap:6px;">
                <button type="button" id="wm-select-all-btn" class="btn btn-ghost btn-xs">Select All</button>
                <button type="button" id="wm-deselect-all-btn" class="btn btn-ghost btn-xs">Deselect All</button>
              </div>
            </div>

            <div class="wm-demo-notice" style="padding:8px 10px;">
              Simulated inspection categories below are mock frontend detections demonstrating the backend analysis contract.
            </div>

            <div class="wm-category-list">
              ${wm.detections
                .map((cat) => {
                  const expanded = Boolean(wm.expandedCategories[cat.categoryKey]);
                  const catSelectedCount = cat.items.filter((i) =>
                    wm.selectedItems.includes(i.id)
                  ).length;

                  return `
                    <div class="wm-category-card">
                      <button type="button" class="wm-category-header" data-toggle-cat="${escapeHtml(cat.categoryKey)}" aria-expanded="${expanded}">
                        <span class="wm-category-title-wrap">
                          <i data-lucide="${expanded ? 'chevron-down' : 'chevron-right'}" aria-hidden="true"></i>
                          <span class="wm-category-name">${escapeHtml(cat.categoryName)}</span>
                        </span>
                        <span class="wm-category-count">${catSelectedCount}/${cat.items.length}</span>
                      </button>
                      ${
                        expanded
                          ? `
                            <div class="wm-category-body">
                              <p class="wm-category-desc">${escapeHtml(cat.description)}</p>
                              ${cat.items
                                .map((item) => {
                                  const checked = wm.selectedItems.includes(item.id);
                                  return `
                                    <label class="wm-detection-item ${checked ? 'selected' : ''}">
                                      <input type="checkbox" data-wm-item="${escapeHtml(item.id)}" ${checked ? 'checked' : ''} />
                                      <span class="wm-detection-info">
                                        <span class="wm-detection-label">${escapeHtml(item.label)}</span>
                                        <span class="wm-detection-meta">${escapeHtml(item.location)} · ${escapeHtml(item.confidence)}</span>
                                      </span>
                                    </label>
                                  `;
                                })
                                .join('')}
                            </div>
                          `
                          : ''
                      }
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        `
        : `
          <div class="wm-demo-notice">
            <strong>Step 2: Analyze Document</strong>
            <p style="margin-top:4px;">
              Click "Analyze Document" below to simulate inspection across Vector, Image, Form XObjects, Transparency/SMask, OCG, and Metadata layers.
            </p>
          </div>
        `
    }
  `;

  footerEl.innerHTML = `
    <div class="meta-inline tabular-nums" style="justify-content:space-between;">
      <span>Selected: ${selectedCount} of ${allItems.length} detections</span>
      <span>${customCount} custom ${customCount === 1 ? 'region' : 'regions'}</span>
    </div>

    <div style="display:flex; flex-direction:column; gap:8px;">
      <button type="button" id="wm-analyze-btn" class="btn ${wm.analyzed ? 'btn-secondary' : 'btn-primary'} btn-sm" ${wm.analyzing || wm.processing ? 'disabled' : ''}>
        <i data-lucide="${wm.analyzing ? 'loader-2' : 'scan-search'}" class="${wm.analyzing ? 'spin' : ''}" aria-hidden="true"></i>
        <span>${wm.analyzing ? 'Analyzing...' : wm.analyzed ? 'Re-Analyze Document' : 'Analyze Document'}</span>
      </button>

      <button type="button" id="wm-clean-btn" class="btn btn-primary btn-sm" ${!wm.analyzed && customCount === 0 ? 'disabled' : ''} ${wm.processing || wm.analyzing ? 'disabled' : ''}>
        <i data-lucide="${wm.processing ? 'loader-2' : 'sparkles'}" class="${wm.processing ? 'spin' : ''}" aria-hidden="true"></i>
        <span>${wm.processing ? 'Simulating Clean...' : 'Clean Selected Elements (Demo)'}</span>
      </button>

      ${
        wm.cleanedDemoReady
          ? `
            <button type="button" id="wm-download-btn" class="btn btn-secondary btn-sm">
              <i data-lucide="download" aria-hidden="true"></i>
              <span>Download Unprocessed Demo PDF</span>
            </button>
          `
          : ''
      }
    </div>
  `;

  bindInspectorEvents(container);
  if (window.lucide) window.lucide.createIcons();
}

function bindInspectorEvents(container) {
  const wm = AppState.watermark;

  container.querySelector('#wm-toggle-demo-overlay')?.addEventListener('change', (e) => {
    wm.showDemoOverlay = Boolean(e.target.checked);
    viewerInstance?.redrawOverlay();
  });

  container.querySelector('#wm-draw-region-btn')?.addEventListener('click', () => {
    wm.regionSelectMode = !wm.regionSelectMode;
    viewerInstance?.syncOverlayInteractivity();
    renderInspector(container);
    if (wm.regionSelectMode) {
      showToast('Drag a rectangle on the PDF canvas to mark a custom watermark region.', 'info');
    }
  });

  container.querySelector('#wm-clear-regions-btn')?.addEventListener('click', () => {
    wm.customRegions = [];
    wm.cleanedDemoReady = false;
    viewerInstance?.redrawOverlay();
    renderInspector(container);
    showToast('Cleared custom watermark regions.', 'info');
  });

  container.querySelectorAll('[data-del-region]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delRegion;
      wm.customRegions = wm.customRegions.filter((r) => r.id !== id);
      viewerInstance?.redrawOverlay();
      renderInspector(container);
    });
  });

  container.querySelectorAll('[data-toggle-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.toggleCat;
      wm.expandedCategories[key] = !wm.expandedCategories[key];
      renderInspector(container);
    });
  });

  container.querySelectorAll('[data-wm-item]').forEach((chk) => {
    chk.addEventListener('change', (e) => {
      const id = chk.dataset.wmItem;
      if (e.target.checked) {
        if (!wm.selectedItems.includes(id)) wm.selectedItems.push(id);
      } else {
        wm.selectedItems = wm.selectedItems.filter((item) => item !== id);
      }
      wm.cleanedDemoReady = false;
      viewerInstance?.redrawOverlay();
      renderInspector(container);
    });
  });

  container.querySelector('#wm-select-all-btn')?.addEventListener('click', () => {
    wm.selectedItems = wm.detections.flatMap((c) => c.items.map((i) => i.id));
    wm.cleanedDemoReady = false;
    viewerInstance?.redrawOverlay();
    renderInspector(container);
  });

  container.querySelector('#wm-deselect-all-btn')?.addEventListener('click', () => {
    wm.selectedItems = [];
    wm.cleanedDemoReady = false;
    viewerInstance?.redrawOverlay();
    renderInspector(container);
  });

  container.querySelector('#wm-analyze-btn')?.addEventListener('click', async () => {
    wm.analyzing = true;
    wm.analyzeProgress = 8;
    wm.cleanedDemoReady = false;
    renderInspector(container);

    try {
      const detections = await analyzeWatermarks(AppState.sessionId, (pct) => {
        wm.analyzeProgress = pct;
        const fill = container.querySelector('.progress-fill');
        if (fill) fill.style.width = `${pct}%`;
      });
      wm.detections = detections;
      wm.analyzed = true;
      wm.analyzing = false;
      wm.step = 2;
      // Pre-select the primary simulated vector watermark so users immediately see an active highlight
      wm.selectedItems = detections[0]?.items?.[0]?.id ? [detections[0].items[0].id] : [];
      viewerInstance?.redrawOverlay();
      renderInspector(container);
      showToast('Simulated watermark analysis complete.', 'success');
    } catch (err) {
      wm.analyzing = false;
      renderInspector(container);
      showToast(err.message || 'Analysis simulation failed.', 'error');
    }
  });

  container.querySelector('#wm-clean-btn')?.addEventListener('click', async () => {
    if (wm.selectedItems.length === 0 && wm.customRegions.length === 0) {
      showToast('Select at least one detected category or draw a custom region first.', 'warning');
      return;
    }

    wm.processing = true;
    wm.cleanProgress = 10;
    renderInspector(container);

    try {
      const res = await cleanWatermarks(
        AppState.sessionId,
        {
          selectedIds: wm.selectedItems,
          customRegions: wm.customRegions,
        },
        (pct) => {
          wm.cleanProgress = pct;
          const fill = container.querySelector('.progress-fill');
          if (fill) fill.style.width = `${pct}%`;
        }
      );

      wm.processing = false;
      wm.cleanedDemoReady = true;
      wm.showDemoOverlay = true;
      wm.step = 5;
      viewerInstance?.redrawOverlay();
      renderInspector(container);
      showToast(res.message, 'success', 4500);
    } catch (err) {
      wm.processing = false;
      renderInspector(container);
      showToast(err.message || 'Cleaning simulation failed.', 'error');
    }
  });

  container.querySelector('#wm-download-btn')?.addEventListener('click', async () => {
    try {
      const res = await downloadPDF(AppState.sessionId, { suffix: '_unprocessed_demo' });
      showToast(
        `Exported "${res.filename}" (unprocessed original PDF demo export).`,
        'info',
        4500
      );
    } catch (err) {
      showToast(err.message || 'Export failed.', 'error');
    }
  });
}
