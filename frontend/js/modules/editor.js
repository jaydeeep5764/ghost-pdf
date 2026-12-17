/**
 * Ghost PDF - Interactive PDF Editor Workspace
 * Supports PDF.js text-layer selection, canvas region selection, visual replacement preview,
 * typography formatting (font, size, bold, italic, color, alignment, scaling, baseline),
 * Handwriting Mode, Simulated OCR, and full Undo/Redo history.
 */

import { AppState } from '../state.js';
import { createPdfViewer } from './pdfViewer.js';
import { renderHandwritingPanel } from './handwriting.js';
import { renderOcrPanel } from './ocr.js';
import { drawEditorOverlays } from '../utils/canvasUtils.js';
import { escapeHtml, generateId } from '../utils/fileUtils.js';
import {
  canRedo,
  canUndo,
  clearHistoryChanges,
  pushHistory,
  redoEdit,
  undoEdit,
} from '../utils/history.js';
import { applyPDFEdits } from '../services/editorService.js';
import { downloadPDF } from '../services/documentService.js';
import { showToast } from '../notifications.js';

let viewerInstance = null;

export function renderEditorWorkspace(container) {
  container.innerHTML = `
    <div class="studio-workspace">
      <div class="studio-viewer-pane" id="ed-viewer-pane"></div>
      <aside class="studio-inspector-pane" aria-label="PDF Editor Properties">
        <div class="editor-tabs" role="tablist" aria-label="Editor tools">
          <button type="button" class="editor-tab-btn ${AppState.editor.activeTab === 'text' ? 'active' : ''}" data-ed-tab="text" role="tab">
            <i data-lucide="type" aria-hidden="true"></i>
            <span>Text</span>
          </button>
          <button type="button" class="editor-tab-btn ${AppState.editor.activeTab === 'handwriting' ? 'active' : ''}" data-ed-tab="handwriting" role="tab">
            <i data-lucide="pen-tool" aria-hidden="true"></i>
            <span>Handwriting</span>
          </button>
          <button type="button" class="editor-tab-btn ${AppState.editor.activeTab === 'ocr' ? 'active' : ''}" data-ed-tab="ocr" role="tab">
            <i data-lucide="scan-text" aria-hidden="true"></i>
            <span>OCR</span>
          </button>
        </div>

        <div class="inspector-scroll" id="ed-inspector-body"></div>
        <div class="inspector-footer" id="ed-inspector-footer"></div>
      </aside>
    </div>
  `;

  const viewerPane = container.querySelector('#ed-viewer-pane');

  viewerInstance = createPdfViewer(viewerPane, {
    mode: 'editor',
    isOverlayInteractive: () =>
      AppState.editor.activeTab === 'handwriting' ||
      (AppState.editor.activeTab === 'text' && AppState.editor.selectionMode === 'region'),

    onTextSelect: (item) => {
      AppState.editor.activeTab = 'text';
      AppState.editor.handwriting.enabled = false;
      AppState.editor.selectedText = {
        id: item.id,
        page: item.page,
        text: item.str,
        normRect: item.normRect,
        fontName: item.fontName,
      };
      AppState.editor.replacementText = item.str;
      if (item.fontSize && item.fontSize >= 8 && item.fontSize <= 48) {
        AppState.editor.fontSize = item.fontSize;
      }
      syncTabsUI(container);
      viewerInstance?.redrawOverlay();
      renderInspector(container);
    },

    onRegionDrawn: ({ page, normRect }) => {
      // Collect any PDF.js text items intersecting the drawn rectangle
      const items = AppState.document.textCache[page] || [];
      const matched = items.filter((item) => rectsIntersect(item.normRect, normRect));
      const combinedText = matched.map((m) => m.str).join(' ').trim();

      AppState.editor.selectedText = {
        id: generateId('sel_reg'),
        page,
        text: combinedText || '(Custom selected PDF region)',
        normRect,
        fontName: matched[0]?.fontName || 'Arial',
      };
      AppState.editor.replacementText = combinedText || '';
      AppState.editor.selectionMode = 'text';
      viewerInstance?.syncOverlayInteractivity();
      viewerInstance?.redrawOverlay();
      renderInspector(container);
      showToast(
        matched.length > 0
          ? `Selected ${matched.length} text item(s) in region.`
          : 'Custom region selected for replacement preview.',
        'info'
      );
    },

    onCanvasClick: ({ x, y, page }) => {
      if (AppState.editor.activeTab === 'handwriting') {
        AppState.editor.handwriting.posX = Math.max(0.02, Math.min(0.88, Number(x.toFixed(2))));
        AppState.editor.handwriting.posY = Math.max(0.02, Math.min(0.92, Number(y.toFixed(2))));
        AppState.document.currentPage = page;
        viewerInstance?.redrawOverlay();
        renderInspector(container);
      }
    },

    onRenderOverlay: (ctx, width, height, activeDrag) => {
      const page = AppState.document.currentPage;
      const ed = AppState.editor;
      const pageEdits = ed.appliedEdits.filter((e) => e.page === page);
      const selectedOnPage =
        ed.selectedText && ed.selectedText.page === page ? ed.selectedText : null;
      const ocrBlocks =
        ed.activeTab === 'ocr' ? ed.ocr.scannedPages[page]?.blocks || [] : [];

      drawEditorOverlays(ctx, width, height, {
        selectedText: selectedOnPage,
        appliedEdits: pageEdits,
        ocrBlocks,
        selectedOcrId: ed.ocr.selectedBlockId,
        handwritingPreview: ed.activeTab === 'handwriting' ? ed.handwriting : null,
        activeDrag,
        zoom: AppState.document.zoom || 1,
      });
    },
  });

  container.querySelectorAll('[data-ed-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      AppState.editor.activeTab = btn.dataset.edTab;
      AppState.editor.handwriting.enabled = AppState.editor.activeTab === 'handwriting';
      syncTabsUI(container);
      viewerInstance?.syncOverlayInteractivity();
      viewerInstance?.redrawOverlay();
      renderInspector(container);
    });
  });

  renderInspector(container);
}

function syncTabsUI(container) {
  container.querySelectorAll('[data-ed-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.edTab === AppState.editor.activeTab);
  });
}

function renderInspector(container) {
  const bodyEl = container.querySelector('#ed-inspector-body');
  const footerEl = container.querySelector('#ed-inspector-footer');
  if (!bodyEl || !footerEl) return;

  const hasDoc = Boolean(AppState.document.file && AppState.document.pdfDoc);
  const ed = AppState.editor;

  if (!hasDoc) {
    bodyEl.innerHTML = `
      <div class="wm-demo-notice">
        <strong>PDF Editor Ready</strong>
        <p style="margin-top:4px;">
          Load a PDF from your device or open a built-in sample document in the viewer to select text, test font previews, place handwriting, or simulate OCR.
        </p>
      </div>
    `;
    footerEl.innerHTML = '';
    return;
  }

  if (ed.activeTab === 'handwriting') {
    renderHandwritingPanel(bodyEl, {
      onPreviewChange: () => viewerInstance?.redrawOverlay(),
      onComplete: () => {
        syncTabsUI(container);
        viewerInstance?.syncOverlayInteractivity();
        viewerInstance?.redrawOverlay();
        renderInspector(container);
      },
    });
    renderInspectorFooter(footerEl, container);
    return;
  }

  if (ed.activeTab === 'ocr') {
    renderOcrPanel(bodyEl, {
      onOcrUpdate: () => viewerInstance?.redrawOverlay(),
      onEditApplied: () => {
        viewerInstance?.redrawOverlay();
        renderInspector(container);
      },
    });
    renderInspectorFooter(footerEl, container);
    return;
  }

  // Default: Text Editing Panel
  const sel = ed.selectedText;
  const pageEdits = ed.appliedEdits;

  bodyEl.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
      <span style="font-size:13px; font-weight:600;">Selection Mode</span>
      <div class="segmented-filter">
        <button type="button" class="segmented-btn ${ed.selectionMode === 'text' ? 'active' : ''}" data-sel-mode="text">Click Text</button>
        <button type="button" class="segmented-btn ${ed.selectionMode === 'region' ? 'active' : ''}" data-sel-mode="region">Drag Region</button>
      </div>
    </div>

    ${
      sel
        ? `
          <div class="field-group">
            <span class="field-label">
              <span>Original Text</span>
              <span class="mono">Page ${sel.page}</span>
            </span>
            <div class="input" style="background:var(--bg-surface-muted); color:var(--text-secondary); min-height:42px;">
              ${escapeHtml(sel.text)}
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="ed-replacement-text">Replacement Text</label>
            <textarea id="ed-replacement-text" class="textarea" rows="2" placeholder="Enter replacement preview text...">${escapeHtml(ed.replacementText)}</textarea>
          </div>

          <div class="prop-grid-2">
            <div class="field-group">
              <label class="field-label" for="ed-font-family">Font Family</label>
              <select id="ed-font-family" class="select">
                ${['Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Courier New', 'DM Sans']
                  .map(
                    (f) =>
                      `<option value="${f}" ${ed.fontFamily === f ? 'selected' : ''}>${f}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="field-group">
              <label class="field-label" for="ed-font-size">
                <span>Font Size</span>
                <span class="mono" id="ed-size-readout">${ed.fontSize}pt</span>
              </label>
              <input type="number" id="ed-font-size" class="input mono" min="6" max="72" value="${ed.fontSize}" />
            </div>
          </div>

          <div class="prop-grid-2">
            <div class="field-group">
              <span class="field-label">Style &amp; Color</span>
              <div class="style-toggle-row">
                <button type="button" id="ed-bold-btn" class="style-toggle-btn ${ed.bold ? 'active' : ''}" aria-label="Toggle bold" title="Bold">
                  <i data-lucide="bold"></i>
                </button>
                <button type="button" id="ed-italic-btn" class="style-toggle-btn ${ed.italic ? 'active' : ''}" aria-label="Toggle italic" title="Italic">
                  <i data-lucide="italic"></i>
                </button>
                <input type="color" id="ed-text-color" value="${escapeHtml(ed.textColor)}" aria-label="Text color" style="width:36px; height:34px; border:1px solid var(--border-strong); border-radius:6px; background:var(--bg-surface); padding:2px; cursor:pointer;" />
              </div>
            </div>

            <div class="field-group">
              <span class="field-label">Alignment</span>
              <div class="style-toggle-row">
                <button type="button" class="style-toggle-btn ${ed.alignment === 'left' ? 'active' : ''}" data-ed-align="left" aria-label="Align left">
                  <i data-lucide="align-left"></i>
                </button>
                <button type="button" class="style-toggle-btn ${ed.alignment === 'center' ? 'active' : ''}" data-ed-align="center" aria-label="Align center">
                  <i data-lucide="align-center"></i>
                </button>
                <button type="button" class="style-toggle-btn ${ed.alignment === 'right' ? 'active' : ''}" data-ed-align="right" aria-label="Align right">
                  <i data-lucide="align-right"></i>
                </button>
              </div>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="ed-hscale-range">
              <span>Horizontal Scaling</span>
              <span class="mono" id="ed-hscale-val">${ed.horizontalScale}%</span>
            </label>
            <input type="range" id="ed-hscale-range" class="range-slider" min="60" max="150" value="${ed.horizontalScale}" />
          </div>

          <div class="field-group">
            <label class="field-label" for="ed-baseline-range">
              <span>Baseline Adjustment</span>
              <span class="mono" id="ed-baseline-val">${ed.baselineOffset > 0 ? `+${ed.baselineOffset}` : ed.baselineOffset}pt</span>
            </label>
            <input type="range" id="ed-baseline-range" class="range-slider" min="-12" max="12" value="${ed.baselineOffset}" />
          </div>

          <div class="field-group">
            <span class="field-label">Visual Replacement Preview</span>
            <div class="replacement-preview-box" id="ed-live-preview-box">
              <span id="ed-live-preview-span"></span>
            </div>
          </div>

          <div style="display:flex; gap:8px;">
            <button type="button" id="ed-apply-preview-btn" class="btn btn-primary btn-sm" style="flex:1;">
              <i data-lucide="layers" aria-hidden="true"></i>
              <span>Apply Preview Overlay</span>
            </button>
            <button type="button" id="ed-deselect-btn" class="btn btn-secondary btn-sm">
              Clear
            </button>
          </div>
        `
        : `
          <div class="wm-demo-notice">
            <strong>Select text on the PDF</strong>
            <p style="margin-top:4px;">
              Click any text line in the PDF viewer or switch to <strong>Drag Region</strong> above to highlight a custom area and preview formatting edits.
            </p>
          </div>
        `
    }

    <div style="display:flex; flex-direction:column; gap:8px; padding-top:8px; border-top:1px solid var(--border-subtle);">
      <div style="display:flex; align-items:center; justify-content:space-between;">
        <span style="font-size:12.5px; font-weight:600;">Preview Layer Changes (${pageEdits.length})</span>
        ${
          pageEdits.length > 0
            ? `<button type="button" id="ed-clear-all-btn" class="btn btn-ghost btn-xs">Clear All</button>`
            : ''
        }
      </div>

      ${
        pageEdits.length > 0
          ? `
            <div class="edits-queue-list">
              ${pageEdits
                .map(
                  (edit) => `
                    <div class="edits-queue-item">
                      <span class="edits-queue-text">
                        <span class="mono" style="color:var(--text-muted);">Pg ${edit.page}</span> · ${escapeHtml(edit.type === 'handwriting' ? `Handwriting: ${edit.text}` : edit.replacementText || '(blank)')}
                      </span>
                      <button type="button" class="btn btn-ghost btn-xs" data-del-edit="${escapeHtml(edit.id)}">Remove</button>
                    </div>
                  `
                )
                .join('')}
            </div>
          `
          : `<p class="setting-help">No preview edits placed yet. Visual previews do not mutate original PDF bytes.</p>`
      }
    </div>
  `;

  bindTextInspectorEvents(bodyEl, container);
  updateLivePreviewBox(bodyEl);
  renderInspectorFooter(footerEl, container);
  if (window.lucide) window.lucide.createIcons();
}

function bindTextInspectorEvents(bodyEl, container) {
  const ed = AppState.editor;

  bodyEl.querySelectorAll('[data-sel-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ed.selectionMode = btn.dataset.selMode;
      viewerInstance?.syncOverlayInteractivity();
      bodyEl.querySelectorAll('[data-sel-mode]').forEach((b) => b.classList.toggle('active', b === btn));
      if (ed.selectionMode === 'region') {
        showToast('Drag a rectangle over the PDF to select a custom text region.', 'info');
      }
    });
  });

  bodyEl.querySelector('#ed-replacement-text')?.addEventListener('input', (e) => {
    ed.replacementText = e.target.value;
    updateLivePreviewBox(bodyEl);
  });

  bodyEl.querySelector('#ed-font-family')?.addEventListener('change', (e) => {
    ed.fontFamily = e.target.value;
    updateLivePreviewBox(bodyEl);
  });

  bodyEl.querySelector('#ed-font-size')?.addEventListener('input', (e) => {
    const val = Math.max(6, Math.min(72, parseInt(e.target.value, 10) || 12));
    ed.fontSize = val;
    const readout = bodyEl.querySelector('#ed-size-readout');
    if (readout) readout.textContent = `${val}pt`;
    updateLivePreviewBox(bodyEl);
  });

  bodyEl.querySelector('#ed-bold-btn')?.addEventListener('click', (e) => {
    ed.bold = !ed.bold;
    e.currentTarget.classList.toggle('active', ed.bold);
    updateLivePreviewBox(bodyEl);
  });

  bodyEl.querySelector('#ed-italic-btn')?.addEventListener('click', (e) => {
    ed.italic = !ed.italic;
    e.currentTarget.classList.toggle('active', ed.italic);
    updateLivePreviewBox(bodyEl);
  });

  bodyEl.querySelector('#ed-text-color')?.addEventListener('input', (e) => {
    ed.textColor = e.target.value;
    updateLivePreviewBox(bodyEl);
  });

  bodyEl.querySelectorAll('[data-ed-align]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ed.alignment = btn.dataset.edAlign;
      bodyEl.querySelectorAll('[data-ed-align]').forEach((b) => b.classList.toggle('active', b === btn));
      updateLivePreviewBox(bodyEl);
    });
  });

  bodyEl.querySelector('#ed-hscale-range')?.addEventListener('input', (e) => {
    ed.horizontalScale = Number(e.target.value);
    const valEl = bodyEl.querySelector('#ed-hscale-val');
    if (valEl) valEl.textContent = `${ed.horizontalScale}%`;
    updateLivePreviewBox(bodyEl);
  });

  bodyEl.querySelector('#ed-baseline-range')?.addEventListener('input', (e) => {
    ed.baselineOffset = Number(e.target.value);
    const valEl = bodyEl.querySelector('#ed-baseline-val');
    if (valEl) valEl.textContent = `${ed.baselineOffset > 0 ? `+${ed.baselineOffset}` : ed.baselineOffset}pt`;
    updateLivePreviewBox(bodyEl);
  });

  bodyEl.querySelector('#ed-apply-preview-btn')?.addEventListener('click', () => {
    if (!ed.selectedText) return;
    const nextEdits = [
      ...ed.appliedEdits.filter((item) => item.targetId !== ed.selectedText.id),
      {
        id: generateId('edit'),
        targetId: ed.selectedText.id,
        page: ed.selectedText.page,
        type: 'text',
        originalText: ed.selectedText.text,
        replacementText: ed.replacementText,
        normRect: ed.selectedText.normRect,
        style: {
          fontFamily: ed.fontFamily,
          fontSize: ed.fontSize,
          bold: ed.bold,
          italic: ed.italic,
          textColor: ed.textColor,
          alignment: ed.alignment,
          horizontalScale: ed.horizontalScale,
          baselineOffset: ed.baselineOffset,
        },
        createdAt: Date.now(),
      },
    ];
    pushHistory(`Replace text on page ${ed.selectedText.page}`, nextEdits);
    viewerInstance?.redrawOverlay();
    renderInspector(container);
    showToast('Visual replacement preview applied to overlay layer.', 'success');
  });

  bodyEl.querySelector('#ed-deselect-btn')?.addEventListener('click', () => {
    ed.selectedText = null;
    viewerInstance?.redrawOverlay();
    renderInspector(container);
  });

  bodyEl.querySelector('#ed-clear-all-btn')?.addEventListener('click', () => {
    if (clearHistoryChanges()) {
      viewerInstance?.redrawOverlay();
      renderInspector(container);
      showToast('Cleared all visual preview overlays.', 'info');
    }
  });

  bodyEl.querySelectorAll('[data-del-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delEdit;
      const next = ed.appliedEdits.filter((e) => e.id !== id);
      pushHistory('Remove preview edit', next);
      viewerInstance?.redrawOverlay();
      renderInspector(container);
    });
  });
}

function updateLivePreviewBox(bodyEl) {
  const span = bodyEl.querySelector('#ed-live-preview-span');
  const box = bodyEl.querySelector('#ed-live-preview-box');
  if (!span || !box) return;

  const ed = AppState.editor;
  span.textContent = ed.replacementText || '(empty replacement)';
  span.style.fontFamily = `"${ed.fontFamily}", sans-serif`;
  span.style.fontSize = `${Math.min(28, ed.fontSize)}px`;
  span.style.fontWeight = ed.bold ? '700' : '400';
  span.style.fontStyle = ed.italic ? 'italic' : 'normal';
  span.style.color = ed.textColor;
  span.style.display = 'inline-block';
  span.style.width = '100%';
  span.style.textAlign = ed.alignment;
  span.style.transform = `scaleX(${ed.horizontalScale / 100}) translateY(${-ed.baselineOffset}px)`;
  span.style.transformOrigin =
    ed.alignment === 'center' ? 'center' : ed.alignment === 'right' ? 'right' : 'left';
}

function renderInspectorFooter(footerEl, container) {
  const ed = AppState.editor;
  footerEl.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
      <div style="display:flex; gap:6px;">
        <button type="button" id="ed-undo-btn" class="btn btn-secondary btn-xs" ${canUndo() ? '' : 'disabled'} title="Undo preview change">
          <i data-lucide="undo-2" aria-hidden="true"></i>
          <span>Undo</span>
        </button>
        <button type="button" id="ed-redo-btn" class="btn btn-secondary btn-xs" ${canRedo() ? '' : 'disabled'} title="Redo preview change">
          <i data-lucide="redo-2" aria-hidden="true"></i>
          <span>Redo</span>
        </button>
      </div>
      <span class="mono" style="font-size:11.5px; color:var(--text-muted);">${ed.appliedEdits.length} queued</span>
    </div>

    <div style="display:flex; gap:8px;">
      <button type="button" id="ed-queue-backend-btn" class="btn btn-primary btn-sm" style="flex:1;" ${ed.appliedEdits.length === 0 ? 'disabled' : ''}>
        <i data-lucide="send" aria-hidden="true"></i>
        <span>Simulate Apply Edits</span>
      </button>
      <button type="button" id="ed-export-btn" class="btn btn-secondary btn-sm" title="Download unprocessed original demo PDF">
        <i data-lucide="download" aria-hidden="true"></i>
      </button>
    </div>
  `;

  footerEl.querySelector('#ed-undo-btn')?.addEventListener('click', () => {
    if (undoEdit()) {
      viewerInstance?.redrawOverlay();
      renderInspector(container);
      showToast('Undid last preview change.', 'info');
    }
  });

  footerEl.querySelector('#ed-redo-btn')?.addEventListener('click', () => {
    if (redoEdit()) {
      viewerInstance?.redrawOverlay();
      renderInspector(container);
      showToast('Redid preview change.', 'info');
    }
  });

  footerEl.querySelector('#ed-queue-backend-btn')?.addEventListener('click', async () => {
    try {
      const res = await applyPDFEdits(AppState.sessionId, ed.appliedEdits);
      showToast(res.message, 'info', 4800);
    } catch (err) {
      showToast(err.message || 'Unable to queue edits.', 'error');
    }
  });

  footerEl.querySelector('#ed-export-btn')?.addEventListener('click', async () => {
    try {
      const res = await downloadPDF(AppState.sessionId, { suffix: '_unprocessed_demo' });
      showToast(`Exported "${res.filename}" (original PDF unchanged).`, 'info', 4500);
    } catch (err) {
      showToast(err.message || 'Export failed.', 'error');
    }
  });

  if (window.lucide) window.lucide.createIcons();
}

function rectsIntersect(a, b) {
  if (!a || !b) return false;
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}
