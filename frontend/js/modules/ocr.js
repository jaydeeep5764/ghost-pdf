/**
 * Ghost PDF - Simulated OCR Workflow Module
 */

import { AppState } from '../state.js';
import { runOCR } from '../services/ocrService.js';
import { escapeHtml, generateId } from '../utils/fileUtils.js';
import { pushHistory } from '../utils/history.js';
import { showToast } from '../notifications.js';

export function renderOcrPanel(panelEl, { onOcrUpdate, onEditApplied }) {
  const pageNum = AppState.document.currentPage;
  const ocr = AppState.editor.ocr;
  const pageResult = ocr.scannedPages[pageNum];
  const blocks = pageResult?.blocks || [];
  const selectedBlock = blocks.find((b) => b.id === ocr.selectedBlockId) || null;

  panelEl.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:14px;">
      <div class="wm-demo-notice">
        <strong>Simulated OCR Interface (Page ${pageNum})</strong>
        <p style="margin-top:4px;">
          Extracts simulated text blocks for scanned pages so you can test selection and replacement previews. Real optical character recognition requires the future Python backend.
        </p>
      </div>

      ${
        ocr.running
          ? `
            <div class="panel" style="padding:12px; display:flex; flex-direction:column; gap:8px;">
              <div style="display:flex; align-items:center; justify-content:space-between; font-size:12.5px; font-weight:600;">
                <span>Simulating OCR scan on page ${pageNum}...</span>
                <span class="mono">${ocr.progress}%</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${ocr.progress}%"></div>
              </div>
            </div>
          `
          : ''
      }

      <button type="button" id="ocr-run-btn" class="btn btn-primary btn-sm" ${ocr.running ? 'disabled' : ''}>
        <i data-lucide="${ocr.running ? 'loader-2' : 'scan-text'}" class="${ocr.running ? 'spin' : ''}" aria-hidden="true"></i>
        <span>${ocr.running ? 'Running Simulated OCR...' : pageResult ? `Re-Run Simulated OCR (Page ${pageNum})` : `Run Simulated OCR (Page ${pageNum})`}</span>
      </button>

      ${
        blocks.length > 0
          ? `
            <div style="display:flex; flex-direction:column; gap:8px;">
              <span class="field-label">Simulated Extracted Blocks (${blocks.length})</span>
              <div class="ocr-block-list">
                ${blocks
                  .map(
                    (b) => `
                      <button type="button" class="ocr-block-item ${b.id === ocr.selectedBlockId ? 'active' : ''}" data-ocr-block="${escapeHtml(b.id)}">
                        <span class="ocr-block-text">${escapeHtml(b.text)}</span>
                        <span class="ocr-block-meta">${escapeHtml(b.confidence)}</span>
                      </button>
                    `
                  )
                  .join('')}
              </div>
            </div>
          `
          : `<p class="setting-help">No simulated OCR blocks extracted for page ${pageNum} yet.</p>`
      }

      ${
        selectedBlock
          ? `
            <div class="panel" style="padding:12px; display:flex; flex-direction:column; gap:10px;">
              <span class="field-label">Preview Replacement for Selected OCR Block</span>
              <textarea id="ocr-replace-input" class="textarea" rows="2">${escapeHtml(selectedBlock.text)}</textarea>
              <button type="button" id="ocr-apply-preview-btn" class="btn btn-primary btn-sm">
                Apply OCR Replacement Preview
              </button>
            </div>
          `
          : ''
      }
    </div>
  `;

  panelEl.querySelector('#ocr-run-btn')?.addEventListener('click', async () => {
    ocr.running = true;
    ocr.progress = 10;
    renderOcrPanel(panelEl, { onOcrUpdate, onEditApplied });

    try {
      const result = await runOCR(AppState.sessionId, pageNum, (pct) => {
        ocr.progress = pct;
        const fill = panelEl.querySelector('.progress-fill');
        if (fill) fill.style.width = `${pct}%`;
      });
      ocr.running = false;
      ocr.scannedPages[pageNum] = result;
      ocr.selectedBlockId = result.blocks[0]?.id || null;
      if (onOcrUpdate) onOcrUpdate();
      renderOcrPanel(panelEl, { onOcrUpdate, onEditApplied });
      showToast(`Simulated OCR extracted ${result.blocks.length} blocks on page ${pageNum}.`, 'success');
    } catch (err) {
      ocr.running = false;
      renderOcrPanel(panelEl, { onOcrUpdate, onEditApplied });
      showToast(err.message || 'Simulated OCR failed.', 'error');
    }
  });

  panelEl.querySelectorAll('[data-ocr-block]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ocr.selectedBlockId = btn.dataset.ocrBlock;
      if (onOcrUpdate) onOcrUpdate();
      renderOcrPanel(panelEl, { onOcrUpdate, onEditApplied });
    });
  });

  panelEl.querySelector('#ocr-apply-preview-btn')?.addEventListener('click', () => {
    if (!selectedBlock) return;
    const replacementText = panelEl.querySelector('#ocr-replace-input')?.value || '';
    const nextEdits = [
      ...AppState.editor.appliedEdits,
      {
        id: generateId('ocr_edit'),
        page: pageNum,
        type: 'ocr-text',
        originalText: selectedBlock.text,
        replacementText,
        normRect: selectedBlock.normRect,
        style: {
          fontFamily: 'Arial',
          fontSize: 12,
          bold: false,
          italic: false,
          textColor: '#0f172a',
          alignment: 'left',
          horizontalScale: 100,
          baselineOffset: 0,
        },
        createdAt: Date.now(),
      },
    ];
    pushHistory(`Preview OCR replacement on page ${pageNum}`, nextEdits);
    showToast('OCR replacement preview added to page overlay.', 'success');
    if (onEditApplied) onEditApplied();
  });

  if (window.lucide) window.lucide.createIcons();
}
