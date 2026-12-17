/**
 * Ghost PDF - HTML Canvas Selection & Preview Overlay Utilities
 */

export function normalizeRect(startX, startY, endX, endY, width, height) {
  const x1 = Math.max(0, Math.min(startX, endX));
  const y1 = Math.max(0, Math.min(startY, endY));
  const x2 = Math.min(width, Math.max(startX, endX));
  const y2 = Math.min(height, Math.max(startY, endY));
  return {
    x: width > 0 ? x1 / width : 0,
    y: height > 0 ? y1 / height : 0,
    width: width > 0 ? (x2 - x1) / width : 0,
    height: height > 0 ? (y2 - y1) / height : 0,
  };
}

export function denormalizeRect(normRect, canvasWidth, canvasHeight) {
  return {
    x: Math.round(normRect.x * canvasWidth),
    y: Math.round(normRect.y * canvasHeight),
    width: Math.round(normRect.width * canvasWidth),
    height: Math.round(normRect.height * canvasHeight),
  };
}

export function drawWatermarkOverlays(ctx, width, height, { regions = [], activeDrag = null, cleanedDemo = false, showDemoOverlay = true }) {
  ctx.clearRect(0, 0, width, height);

  if (cleanedDemo && showDemoOverlay) {
    // Visual simulation: soft translucent mask over selected regions + subtle demo watermark notice
    ctx.save();
    for (const region of regions) {
      const r = denormalizeRect(region, width, height);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.fillRect(r.x, r.y, r.width, r.height);
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(r.x, r.y, r.width, r.height);
    }

    // Center translucent badge explaining this is a frontend simulation preview
    ctx.setLineDash([]);
    const bannerW = Math.min(width - 32, 320);
    const bannerH = 34;
    const bx = (width - bannerW) / 2;
    const by = 14;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bannerW, bannerH, 6);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 11px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DEMO CLEANING PREVIEW — ORIGINAL FILE UNCHANGED', width / 2, by + bannerH / 2);
    ctx.restore();
  } else {
    // Standard selection regions
    ctx.save();
    regions.forEach((region, idx) => {
      const r = denormalizeRect(region, width, height);
      ctx.fillStyle = 'rgba(79, 70, 229, 0.14)';
      ctx.fillRect(r.x, r.y, r.width, r.height);
      ctx.strokeStyle = '#4f46e5';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(r.x, r.y, r.width, r.height);

      // Region tag
      ctx.setLineDash([]);
      ctx.fillStyle = '#4f46e5';
      ctx.fillRect(r.x, Math.max(0, r.y - 18), 72, 18);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`REGION ${idx + 1}`, r.x + 6, Math.max(0, r.y - 18) + 9);
    });
    ctx.restore();
  }

  if (activeDrag) {
    ctx.save();
    ctx.fillStyle = 'rgba(79, 70, 229, 0.16)';
    ctx.fillRect(activeDrag.x, activeDrag.y, activeDrag.width, activeDrag.height);
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 1.75;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(activeDrag.x, activeDrag.y, activeDrag.width, activeDrag.height);
    ctx.restore();
  }
}

export function drawEditorOverlays(
  ctx,
  width,
  height,
  {
    selectedText = null,
    appliedEdits = [],
    ocrBlocks = [],
    selectedOcrId = null,
    handwritingPreview = null,
    activeDrag = null,
    zoom = 1,
  }
) {
  ctx.clearRect(0, 0, width, height);

  // 1. OCR detected regions (when OCR results exist for page)
  if (ocrBlocks.length > 0) {
    ctx.save();
    for (const block of ocrBlocks) {
      const r = denormalizeRect(block.normRect, width, height);
      const isSelected = block.id === selectedOcrId;
      ctx.fillStyle = isSelected ? 'rgba(79, 70, 229, 0.18)' : 'rgba(14, 165, 233, 0.10)';
      ctx.fillRect(r.x, r.y, r.width, r.height);
      ctx.strokeStyle = isSelected ? '#4f46e5' : '#0284c7';
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.setLineDash(isSelected ? [] : [3, 3]);
      ctx.strokeRect(r.x, r.y, r.width, r.height);
    }
    ctx.restore();
  }

  // 2. Applied frontend replacement preview layers
  for (const edit of appliedEdits) {
    ctx.save();
    if (edit.type === 'handwriting') {
      const px = edit.posX * width;
      const py = edit.posY * height;
      const fontSize = Math.max(10, Math.round(edit.fontSize * zoom));
      ctx.font = `${fontSize}px ${getHandwritingFontStack(edit.preset)}`;
      ctx.fillStyle = edit.inkColor || '#1e3a8a';
      ctx.textBaseline = 'top';
      ctx.fillText(edit.text, px, py);

      const metrics = ctx.measureText(edit.text);
      ctx.strokeStyle = 'rgba(79, 70, 229, 0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(px - 4, py - 2, metrics.width + 8, fontSize + 6);
    } else if (edit.normRect) {
      const r = denormalizeRect(edit.normRect, width, height);
      // Cover original region visually with a clean paper patch (clearly a preview overlay)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.fillRect(r.x - 2, r.y - 2, r.width + 4, r.height + 4);
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([3, 2]);
      ctx.strokeRect(r.x - 2, r.y - 2, r.width + 4, r.height + 4);

      const style = edit.style || {};
      const pxSize = Math.max(8, Math.round((style.fontSize || 14) * zoom));
      const weight = style.bold ? '700' : '400';
      const slant = style.italic ? 'italic' : 'normal';
      ctx.font = `${slant} ${weight} ${pxSize}px "${style.fontFamily || 'Arial'}", sans-serif`;
      ctx.fillStyle = style.textColor || '#0f172a';
      ctx.textBaseline = 'alphabetic';

      const scaleX = Math.max(0.5, Math.min(2, (style.horizontalScale || 100) / 100));
      const baselineShift = (style.baselineOffset || 0) * zoom;

      ctx.save();
      let anchorX = r.x;
      if (style.alignment === 'center') {
        ctx.textAlign = 'center';
        anchorX = r.x + r.width / 2;
      } else if (style.alignment === 'right') {
        ctx.textAlign = 'right';
        anchorX = r.x + r.width;
      } else {
        ctx.textAlign = 'left';
      }

      ctx.translate(anchorX, r.y + r.height * 0.78 - baselineShift);
      ctx.scale(scaleX, 1);
      ctx.fillText(edit.replacementText || '', 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  // 3. Active selected text highlight
  if (selectedText && selectedText.normRect) {
    ctx.save();
    const r = denormalizeRect(selectedText.normRect, width, height);
    ctx.fillStyle = 'rgba(79, 70, 229, 0.16)';
    ctx.fillRect(r.x - 2, r.y - 2, r.width + 4, r.height + 4);
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x - 2, r.y - 2, r.width + 4, r.height + 4);
    ctx.restore();
  }

  // 4. Live handwriting preview (while composing in Handwriting Mode)
  if (handwritingPreview && handwritingPreview.enabled && handwritingPreview.text) {
    ctx.save();
    const px = handwritingPreview.posX * width;
    const py = handwritingPreview.posY * height;
    const fontSize = Math.max(10, Math.round(handwritingPreview.fontSize * zoom));
    ctx.font = `${fontSize}px ${getHandwritingFontStack(handwritingPreview.preset)}`;
    ctx.fillStyle = handwritingPreview.inkColor || '#1e3a8a';
    ctx.textBaseline = 'top';
    ctx.fillText(handwritingPreview.text, px, py);

    const metrics = ctx.measureText(handwritingPreview.text);
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(px - 5, py - 3, metrics.width + 10, fontSize + 8);
    ctx.restore();
  }

  // 5. Active drag box
  if (activeDrag) {
    ctx.save();
    ctx.fillStyle = 'rgba(79, 70, 229, 0.14)';
    ctx.fillRect(activeDrag.x, activeDrag.y, activeDrag.width, activeDrag.height);
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(activeDrag.x, activeDrag.y, activeDrag.width, activeDrag.height);
    ctx.restore();
  }
}

export function getHandwritingFontStack(preset) {
  switch (preset) {
    case 'hand-ink':
      return '"Kalam", "Segoe Print", cursive';
    case 'hand-print':
      return '"Patrick Hand", "Comic Sans MS", cursive';
    case 'hand-script':
    default:
      return '"Caveat", "Brush Script MT", cursive';
  }
}
