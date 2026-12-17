/**
 * Ghost PDF - Reusable PDF.js Viewer + Interactive Canvas Overlay + Text Layer
 */

import { AppState, notify } from '../state.js';
import { getPDFPage } from '../services/documentService.js';
import { normalizeRect } from '../utils/canvasUtils.js';
import { bindDropzone, loadSampleDocument, triggerFileBrowse } from './upload.js';
import { escapeHtml, formatFileSize } from '../utils/fileUtils.js';

export function createPdfViewer(container, options = {}) {
  const {
    mode = 'editor', // 'editor' | 'watermark'
    onTextSelect = null,
    onRegionDrawn = null,
    onCanvasClick = null,
    onRenderOverlay = null,
    isOverlayInteractive = () => false,
  } = options;

  let currentRenderTask = null;
  let activeDrag = null;
  let dragStart = null;
  let lastViewport = null;

  function renderShell() {
    const doc = AppState.document;

    if (!doc.file || !doc.pdfDoc) {
      container.innerHTML = `
        <div class="pdf-stage-scroll" style="justify-content:center;">
          <div style="width:100%; max-width:520px;">
            <div id="viewer-empty-dropzone" class="dropzone" role="button" tabindex="0">
              <div class="dropzone-icon" aria-hidden="true"><i data-lucide="file-up"></i></div>
              <div class="dropzone-title">No PDF loaded in ${mode === 'watermark' ? 'Watermark Remover' : 'PDF Editor'}</div>
              <p class="dropzone-desc">
                Select a PDF from your computer, drag and drop one here, or load a built-in sample document to begin.
              </p>
              <div class="dropzone-actions">
                <button type="button" id="viewer-browse-btn" class="btn btn-primary btn-sm">
                  <i data-lucide="folder-open" aria-hidden="true"></i>
                  <span>Select PDF</span>
                </button>
                <button type="button" id="viewer-sample-btn" class="btn btn-secondary btn-sm">
                  <i data-lucide="file-text" aria-hidden="true"></i>
                  <span>Load Sample Report</span>
                </button>
                <button type="button" id="viewer-scan-sample-btn" class="btn btn-secondary btn-sm">
                  <i data-lucide="scan-text" aria-hidden="true"></i>
                  <span>Load Scanned Demo</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      `;

      bindDropzone(container.querySelector('#viewer-empty-dropzone'), mode);
      container.querySelector('#viewer-browse-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerFileBrowse(mode);
      });
      container.querySelector('#viewer-sample-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        loadSampleDocument('contract', mode);
      });
      container.querySelector('#viewer-scan-sample-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        loadSampleDocument('scanned', mode);
      });
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    const showThumbs = AppState.preferences.showThumbnails !== false;

    container.innerHTML = `
      <div class="viewer-toolbar">
        <div class="viewer-toolbar-group">
          <button type="button" class="icon-btn" id="pv-toggle-thumbs" title="Toggle page thumbnails" aria-label="Toggle page thumbnails">
            <i data-lucide="panel-left"></i>
          </button>
          <button type="button" class="icon-btn" id="pv-prev-page" title="Previous page" aria-label="Previous page" ${doc.currentPage <= 1 ? 'disabled' : ''}>
            <i data-lucide="chevron-left"></i>
          </button>
          <span class="viewer-page-indicator">
            <span>Page</span>
            <input type="number" id="pv-page-input" class="page-jump-input" min="1" max="${doc.pageCount}" value="${doc.currentPage}" aria-label="Current page number" />
            <span>of ${doc.pageCount}</span>
          </span>
          <button type="button" class="icon-btn" id="pv-next-page" title="Next page" aria-label="Next page" ${doc.currentPage >= doc.pageCount ? 'disabled' : ''}>
            <i data-lucide="chevron-right"></i>
          </button>
        </div>

        <div class="viewer-toolbar-group">
          <span class="meta-inline" style="font-size:12px;">
            <span>${escapeHtml(doc.name)}</span>
            <span class="meta-sep" aria-hidden="true">·</span>
            <span class="mono">${formatFileSize(doc.size)}</span>
          </span>
        </div>

        <div class="viewer-toolbar-group">
          <button type="button" class="icon-btn" id="pv-zoom-out" title="Zoom out" aria-label="Zoom out">
            <i data-lucide="zoom-out"></i>
          </button>
          <select id="pv-zoom-select" class="select" style="width:86px; padding:4px 6px; height:30px; font-size:12px;" aria-label="Zoom percentage">
            <option value="0.5">50%</option>
            <option value="0.75">75%</option>
            <option value="1">100%</option>
            <option value="1.25">125%</option>
            <option value="1.5">150%</option>
            <option value="2">200%</option>
          </select>
          <button type="button" class="icon-btn" id="pv-zoom-in" title="Zoom in" aria-label="Zoom in">
            <i data-lucide="zoom-in"></i>
          </button>
          <button type="button" class="btn btn-ghost btn-xs" id="pv-fit-width" title="Fit page width">
            Fit Width
          </button>
          <button type="button" class="btn btn-ghost btn-xs" id="pv-fit-page" title="Fit whole page">
            Fit Page
          </button>
        </div>
      </div>

      <div class="viewer-body">
        <aside class="thumbnails-rail ${showThumbs ? '' : 'hidden'}" id="pv-thumbs-rail" aria-label="Page thumbnails"></aside>
        <div class="pdf-stage-scroll" id="pv-stage-scroll">
          <div class="pdf-page-frame" id="pv-page-frame">
            <canvas class="pdf-render-canvas" id="pv-render-canvas"></canvas>
            <div class="pdf-text-layer" id="pv-text-layer"></div>
            <canvas class="pdf-overlay-canvas" id="pv-overlay-canvas"></canvas>
          </div>
        </div>
      </div>
    `;

    bindToolbarEvents();
    renderThumbnails();
    renderCurrentPage();
    if (window.lucide) window.lucide.createIcons();
  }

  function bindToolbarEvents() {
    const doc = AppState.document;
    const zoomSelect = container.querySelector('#pv-zoom-select');
    if (zoomSelect) {
      const closest = [0.5, 0.75, 1, 1.25, 1.5, 2].reduce((prev, curr) =>
        Math.abs(curr - doc.zoom) < Math.abs(prev - doc.zoom) ? curr : prev
      );
      zoomSelect.value = String(closest);
    }

    container.querySelector('#pv-toggle-thumbs')?.addEventListener('click', () => {
      const rail = container.querySelector('#pv-thumbs-rail');
      rail?.classList.toggle('hidden');
    });

    container.querySelector('#pv-prev-page')?.addEventListener('click', () => {
      goToPage(AppState.document.currentPage - 1);
    });

    container.querySelector('#pv-next-page')?.addEventListener('click', () => {
      goToPage(AppState.document.currentPage + 1);
    });

    container.querySelector('#pv-page-input')?.addEventListener('change', (e) => {
      const val = parseInt(e.target.value, 10);
      if (Number.isFinite(val)) {
        goToPage(val);
      } else {
        e.target.value = String(AppState.document.currentPage);
      }
    });

    container.querySelector('#pv-zoom-out')?.addEventListener('click', () => {
      setZoom(Math.max(0.4, Number((AppState.document.zoom - 0.15).toFixed(2))));
    });

    container.querySelector('#pv-zoom-in')?.addEventListener('click', () => {
      setZoom(Math.min(2.5, Number((AppState.document.zoom + 0.15).toFixed(2))));
    });

    zoomSelect?.addEventListener('change', (e) => {
      setZoom(parseFloat(e.target.value) || 1);
    });

    container.querySelector('#pv-fit-width')?.addEventListener('click', () => {
      fitToContainer('width');
    });

    container.querySelector('#pv-fit-page')?.addEventListener('click', () => {
      fitToContainer('page');
    });

    bindOverlayEvents();
  }

  function bindOverlayEvents() {
    const overlayCanvas = container.querySelector('#pv-overlay-canvas');
    if (!overlayCanvas) return;

    const getLocalPoint = (evt) => {
      const rect = overlayCanvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(rect.width, evt.clientX - rect.left)),
        y: Math.max(0, Math.min(rect.height, evt.clientY - rect.top)),
        width: rect.width,
        height: rect.height,
      };
    };

    overlayCanvas.addEventListener('pointerdown', (evt) => {
      if (!isOverlayInteractive()) return;
      const pt = getLocalPoint(evt);

      if (onCanvasClick && mode === 'editor' && AppState.editor.activeTab === 'handwriting') {
        onCanvasClick({
          x: pt.width > 0 ? pt.x / pt.width : 0,
          y: pt.height > 0 ? pt.y / pt.height : 0,
          page: AppState.document.currentPage,
        });
        return;
      }

      dragStart = pt;
      activeDrag = { x: pt.x, y: pt.y, width: 0, height: 0 };
      overlayCanvas.setPointerCapture(evt.pointerId);
      redrawOverlay();
    });

    overlayCanvas.addEventListener('pointermove', (evt) => {
      if (!dragStart) return;
      const pt = getLocalPoint(evt);
      activeDrag = {
        x: Math.min(dragStart.x, pt.x),
        y: Math.min(dragStart.y, pt.y),
        width: Math.abs(pt.x - dragStart.x),
        height: Math.abs(pt.y - dragStart.y),
      };
      redrawOverlay();
    });

    overlayCanvas.addEventListener('pointerup', (evt) => {
      if (!dragStart) return;
      const pt = getLocalPoint(evt);
      const norm = normalizeRect(dragStart.x, dragStart.y, pt.x, pt.y, pt.width, pt.height);
      const hadSize = activeDrag && activeDrag.width > 10 && activeDrag.height > 8;
      dragStart = null;
      activeDrag = null;
      try {
        overlayCanvas.releasePointerCapture(evt.pointerId);
      } catch {
        // ignore
      }
      if (hadSize && onRegionDrawn) {
        onRegionDrawn({
          page: AppState.document.currentPage,
          normRect: norm,
        });
      }
      redrawOverlay();
    });
  }

  async function fitToContainer(fitType) {
    const stage = container.querySelector('#pv-stage-scroll');
    if (!stage || !AppState.document.pdfDoc) return;

    const page = await getPDFPage(AppState.sessionId, AppState.document.currentPage);
    const unscaled = page.getViewport({ scale: 1 });
    const availW = Math.max(280, stage.clientWidth - 56);
    const availH = Math.max(280, stage.clientHeight - 56);

    let nextZoom = 1;
    if (fitType === 'width') {
      nextZoom = availW / unscaled.width;
    } else {
      nextZoom = Math.min(availW / unscaled.width, availH / unscaled.height);
    }

    AppState.document.fitMode = fitType;
    setZoom(Math.max(0.4, Math.min(2.4, Number(nextZoom.toFixed(2)))));
  }

  function setZoom(nextZoom) {
    AppState.document.zoom = nextZoom;
    const zoomSelect = container.querySelector('#pv-zoom-select');
    if (zoomSelect) {
      const match = Array.from(zoomSelect.options).find(
        (opt) => Math.abs(parseFloat(opt.value) - nextZoom) < 0.04
      );
      if (match) zoomSelect.value = match.value;
    }
    renderCurrentPage();
    notify('viewer-zoom');
  }

  function goToPage(pageNum) {
    const clamped = Math.max(1, Math.min(pageNum, AppState.document.pageCount));
    if (clamped === AppState.document.currentPage) return;
    AppState.document.currentPage = clamped;

    const input = container.querySelector('#pv-page-input');
    if (input) input.value = String(clamped);

    const prevBtn = container.querySelector('#pv-prev-page');
    const nextBtn = container.querySelector('#pv-next-page');
    if (prevBtn) prevBtn.disabled = clamped <= 1;
    if (nextBtn) nextBtn.disabled = clamped >= AppState.document.pageCount;

    container.querySelectorAll('.thumb-item').forEach((el) => {
      el.classList.toggle('active', Number(el.dataset.page) === clamped);
    });

    renderCurrentPage();
    notify('viewer-page');
  }

  async function renderThumbnails() {
    const rail = container.querySelector('#pv-thumbs-rail');
    if (!rail || !AppState.document.pdfDoc) return;

    rail.innerHTML = '';
    const count = AppState.document.pageCount;

    for (let p = 1; p <= count; p++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `thumb-item ${p === AppState.document.currentPage ? 'active' : ''}`;
      btn.dataset.page = String(p);
      btn.setAttribute('aria-label', `Go to page ${p}`);

      const canvas = document.createElement('canvas');
      canvas.className = 'thumb-canvas';
      const label = document.createElement('span');
      label.className = 'thumb-label';
      label.textContent = String(p);

      btn.appendChild(canvas);
      btn.appendChild(label);
      btn.addEventListener('click', () => goToPage(p));
      rail.appendChild(btn);

      // Render thumbnail asynchronously
      getPDFPage(AppState.sessionId, p)
        .then((page) => {
          const vp = page.getViewport({ scale: 0.22 });
          canvas.width = Math.ceil(vp.width);
          canvas.height = Math.ceil(vp.height);
          const ctx = canvas.getContext('2d');
          return page.render({ canvasContext: ctx, viewport: vp }).promise;
        })
        .catch(() => {
          // ignore thumbnail error
        });
    }
  }

  async function renderCurrentPage() {
    const doc = AppState.document;
    if (!doc.pdfDoc) return;

    const canvas = container.querySelector('#pv-render-canvas');
    const overlayCanvas = container.querySelector('#pv-overlay-canvas');
    const textLayer = container.querySelector('#pv-text-layer');
    const pageFrame = container.querySelector('#pv-page-frame');
    if (!canvas || !overlayCanvas || !textLayer || !pageFrame) return;

    if (currentRenderTask) {
      try {
        currentRenderTask.cancel();
      } catch {
        // ignore
      }
      currentRenderTask = null;
    }

    try {
      const page = await getPDFPage(AppState.sessionId, doc.currentPage);
      const viewport = page.getViewport({ scale: doc.zoom || 1 });
      lastViewport = viewport;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.floor(viewport.width);
      const cssH = Math.floor(viewport.height);

      pageFrame.style.width = `${cssW}px`;
      pageFrame.style.height = `${cssH}px`;

      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;

      overlayCanvas.width = cssW;
      overlayCanvas.height = cssH;
      overlayCanvas.style.width = `${cssW}px`;
      overlayCanvas.style.height = `${cssH}px`;

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      currentRenderTask = page.render({ canvasContext: ctx, viewport });
      await currentRenderTask.promise;
      currentRenderTask = null;

      await buildTextLayer(page, viewport, textLayer, cssW, cssH);
      syncOverlayInteractivity();
      redrawOverlay();
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException') {
        console.error('PDF page render error:', err);
      }
    }
  }

  async function buildTextLayer(page, viewport, textLayerEl, cssW, cssH) {
    textLayerEl.innerHTML = '';
    textLayerEl.style.width = `${cssW}px`;
    textLayerEl.style.height = `${cssH}px`;

    // Watermark mode disables text-layer hover when drawing custom regions
    textLayerEl.style.pointerEvents = mode === 'editor' && !isOverlayInteractive() ? 'auto' : 'none';

    const content = await page.getTextContent();
    const cachedItems = [];

    for (let i = 0; i < content.items.length; i++) {
      const item = content.items[i];
      if (!item.str || !item.str.trim()) continue;

      const tx = window.pdfjsLibTransform
        ? window.pdfjsLibTransform(viewport.transform, item.transform)
        : multiplyTransform(viewport.transform, item.transform);

      const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(item.height * viewport.scale) || 12;
      const itemWidth = Math.max(8, (item.width || item.str.length * 5) * viewport.scale);
      const left = tx[4];
      const top = tx[5] - fontHeight * 0.85;

      const normRect = {
        x: Math.max(0, left / cssW),
        y: Math.max(0, top / cssH),
        width: Math.min(1, itemWidth / cssW),
        height: Math.min(1, (fontHeight * 1.18) / cssH),
      };

      const record = {
        id: `txt_${AppState.document.currentPage}_${i}`,
        page: AppState.document.currentPage,
        str: item.str,
        fontName: item.fontName || 'Arial',
        fontSize: Math.round(fontHeight / (AppState.document.zoom || 1)),
        normRect,
      };
      cachedItems.push(record);

      if (mode === 'editor') {
        const span = document.createElement('span');
        span.className = 'pdf-text-item';
        span.textContent = item.str;
        span.style.left = `${left}px`;
        span.style.top = `${top}px`;
        span.style.width = `${itemWidth}px`;
        span.style.height = `${fontHeight * 1.15}px`;
        span.style.fontSize = `${fontHeight}px`;

        if (
          AppState.editor.selectedText &&
          AppState.editor.selectedText.id === record.id
        ) {
          span.classList.add('is-selected');
        }

        span.addEventListener('click', (evt) => {
          evt.stopPropagation();
          textLayerEl.querySelectorAll('.pdf-text-item.is-selected').forEach((el) => {
            el.classList.remove('is-selected');
          });
          span.classList.add('is-selected');
          if (onTextSelect) {
            onTextSelect(record);
          }
        });

        textLayerEl.appendChild(span);
      }
    }

    AppState.document.textCache[AppState.document.currentPage] = cachedItems;
  }

  function syncOverlayInteractivity() {
    const overlayCanvas = container.querySelector('#pv-overlay-canvas');
    const textLayer = container.querySelector('#pv-text-layer');
    const interactive = isOverlayInteractive();
    if (overlayCanvas) {
      overlayCanvas.classList.toggle('is-interactive', interactive);
    }
    if (textLayer) {
      textLayer.style.pointerEvents = mode === 'editor' && !interactive ? 'auto' : 'none';
    }
  }

  function redrawOverlay() {
    const overlayCanvas = container.querySelector('#pv-overlay-canvas');
    if (!overlayCanvas) return;
    const ctx = overlayCanvas.getContext('2d');
    if (onRenderOverlay) {
      onRenderOverlay(ctx, overlayCanvas.width, overlayCanvas.height, activeDrag, lastViewport);
    } else {
      ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    }
  }

  renderShell();

  return {
    refresh: renderShell,
    redrawOverlay,
    syncOverlayInteractivity,
    goToPage,
    setZoom,
  };
}

function multiplyTransform(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}
