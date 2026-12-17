/**
 * Ghost PDF - Handwriting Mode Module
 */

import { AppState } from '../state.js';
import { escapeHtml, generateId } from '../utils/fileUtils.js';
import { pushHistory } from '../utils/history.js';
import { showToast } from '../notifications.js';

const PRESETS = [
  { id: 'hand-script', label: 'Hand Script', cls: 'font-hand-script', sample: 'Signed cleanly' },
  { id: 'hand-ink', label: 'Hand Ink', cls: 'font-hand-ink', sample: 'Reviewed & noted' },
  { id: 'hand-print', label: 'Hand Print', cls: 'font-hand-print', sample: 'Approved copy' },
];

const INK_SWATCHES = ['#1e3a8a', '#0f172a', '#047857', '#991b1b', '#4f46e5'];

export function renderHandwritingPanel(panelEl, { onPreviewChange, onComplete }) {
  const hw = AppState.editor.handwriting;
  hw.enabled = true;
  if (onPreviewChange) onPreviewChange();

  const activePreset = PRESETS.find((p) => p.id === hw.preset) || PRESETS[0];

  panelEl.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:14px;">
      <div class="wm-demo-notice">
        Click anywhere on the PDF page to position the handwriting preview, or adjust coordinates below.
      </div>

      <div class="field-group">
        <span class="field-label">Handwriting Preset</span>
        <div class="hw-preset-list">
          ${PRESETS.map(
            (p) => `
              <button type="button" class="hw-preset-card ${hw.preset === p.id ? 'active' : ''}" data-hw-preset="${p.id}">
                <span class="hw-preset-sample ${p.cls}" style="color:${escapeHtml(hw.inkColor)};">${escapeHtml(p.sample)}</span>
                <span class="hw-preset-label">${escapeHtml(p.label)}</span>
              </button>
            `
          ).join('')}
        </div>
      </div>

      <div class="field-group">
        <label class="field-label" for="hw-text-input">Handwriting Text</label>
        <input type="text" id="hw-text-input" class="input" value="${escapeHtml(hw.text)}" placeholder="Type signature or note..." />
      </div>

      <div class="field-group">
        <span class="field-label">Ink Color</span>
        <div class="ink-swatch-row">
          ${INK_SWATCHES.map(
            (color) => `
              <button
                type="button"
                class="ink-swatch ${hw.inkColor.toLowerCase() === color ? 'active' : ''}"
                style="background:${color};"
                data-hw-color="${color}"
                aria-label="Select ink color ${color}"
              ></button>
            `
          ).join('')}
          <input type="color" id="hw-custom-color" value="${escapeHtml(hw.inkColor)}" aria-label="Custom ink color" style="width:32px; height:28px; border:none; background:transparent; cursor:pointer;" />
        </div>
      </div>

      <div class="field-group">
        <label class="field-label" for="hw-size-range">
          <span>Font Size</span>
          <span class="mono" id="hw-size-val">${hw.fontSize}px</span>
        </label>
        <input type="range" id="hw-size-range" class="range-slider" min="12" max="48" step="1" value="${hw.fontSize}" />
      </div>

      <div class="prop-grid-2">
        <div class="field-group">
          <label class="field-label" for="hw-posx-range">
            <span>Position X</span>
            <span class="mono" id="hw-posx-val">${Math.round(hw.posX * 100)}%</span>
          </label>
          <input type="range" id="hw-posx-range" class="range-slider" min="5" max="85" value="${Math.round(hw.posX * 100)}" />
        </div>
        <div class="field-group">
          <label class="field-label" for="hw-posy-range">
            <span>Position Y</span>
            <span class="mono" id="hw-posy-val">${Math.round(hw.posY * 100)}%</span>
          </label>
          <input type="range" id="hw-posy-range" class="range-slider" min="5" max="90" value="${Math.round(hw.posY * 100)}" />
        </div>
      </div>

      <div class="field-group">
        <span class="field-label">Live Handwriting Preview</span>
        <div class="replacement-preview-box">
          <span
            id="hw-live-preview"
            class="${activePreset.cls}"
            style="font-size:${hw.fontSize}px; color:${escapeHtml(hw.inkColor)}; line-height:1.2;"
          >${escapeHtml(hw.text || 'Preview text')}</span>
        </div>
      </div>

      <div style="display:flex; gap:8px;">
        <button type="button" id="hw-apply-btn" class="btn btn-primary btn-sm" style="flex:1;">
          <i data-lucide="check" aria-hidden="true"></i>
          <span>Apply Handwriting</span>
        </button>
        <button type="button" id="hw-cancel-btn" class="btn btn-secondary btn-sm">
          Cancel
        </button>
      </div>
    </div>
  `;

  const syncLivePreview = () => {
    const previewEl = panelEl.querySelector('#hw-live-preview');
    const presetObj = PRESETS.find((p) => p.id === hw.preset) || PRESETS[0];
    if (previewEl) {
      previewEl.className = presetObj.cls;
      previewEl.style.fontSize = `${hw.fontSize}px`;
      previewEl.style.color = hw.inkColor;
      previewEl.textContent = hw.text || 'Preview text';
    }
    if (onPreviewChange) onPreviewChange();
  };

  panelEl.querySelectorAll('[data-hw-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      hw.preset = btn.dataset.hwPreset;
      panelEl.querySelectorAll('[data-hw-preset]').forEach((b) => b.classList.toggle('active', b === btn));
      syncLivePreview();
    });
  });

  panelEl.querySelector('#hw-text-input')?.addEventListener('input', (e) => {
    hw.text = e.target.value;
    syncLivePreview();
  });

  panelEl.querySelectorAll('[data-hw-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      hw.inkColor = btn.dataset.hwColor;
      const picker = panelEl.querySelector('#hw-custom-color');
      if (picker) picker.value = hw.inkColor;
      panelEl.querySelectorAll('[data-hw-color]').forEach((b) => b.classList.toggle('active', b === btn));
      panelEl.querySelectorAll('.hw-preset-sample').forEach((s) => (s.style.color = hw.inkColor));
      syncLivePreview();
    });
  });

  panelEl.querySelector('#hw-custom-color')?.addEventListener('input', (e) => {
    hw.inkColor = e.target.value;
    panelEl.querySelectorAll('[data-hw-color]').forEach((b) => b.classList.remove('active'));
    panelEl.querySelectorAll('.hw-preset-sample').forEach((s) => (s.style.color = hw.inkColor));
    syncLivePreview();
  });

  panelEl.querySelector('#hw-size-range')?.addEventListener('input', (e) => {
    hw.fontSize = Number(e.target.value);
    const valEl = panelEl.querySelector('#hw-size-val');
    if (valEl) valEl.textContent = `${hw.fontSize}px`;
    syncLivePreview();
  });

  panelEl.querySelector('#hw-posx-range')?.addEventListener('input', (e) => {
    hw.posX = Number(e.target.value) / 100;
    const valEl = panelEl.querySelector('#hw-posx-val');
    if (valEl) valEl.textContent = `${e.target.value}%`;
    syncLivePreview();
  });

  panelEl.querySelector('#hw-posy-range')?.addEventListener('input', (e) => {
    hw.posY = Number(e.target.value) / 100;
    const valEl = panelEl.querySelector('#hw-posy-val');
    if (valEl) valEl.textContent = `${e.target.value}%`;
    syncLivePreview();
  });

  panelEl.querySelector('#hw-apply-btn')?.addEventListener('click', () => {
    if (!hw.text.trim()) {
      showToast('Enter handwriting text before applying.', 'warning');
      return;
    }
    const nextEdits = [
      ...AppState.editor.appliedEdits,
      {
        id: generateId('hw'),
        page: AppState.document.currentPage,
        type: 'handwriting',
        preset: hw.preset,
        inkColor: hw.inkColor,
        fontSize: hw.fontSize,
        text: hw.text,
        posX: hw.posX,
        posY: hw.posY,
        createdAt: Date.now(),
      },
    ];
    pushHistory(`Add handwriting overlay ("${hw.text.slice(0, 18)}")`, nextEdits);
    showToast(`Handwriting preview placed on page ${AppState.document.currentPage}.`, 'success');
    if (onComplete) onComplete();
  });

  panelEl.querySelector('#hw-cancel-btn')?.addEventListener('click', () => {
    hw.enabled = false;
    AppState.editor.activeTab = 'text';
    if (onComplete) onComplete();
  });

  if (window.lucide) window.lucide.createIcons();
}
