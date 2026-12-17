/**
 * Ghost PDF - Client-Side Mock Service Implementations
 * Simulates backend analysis, cleaning, edit application, and OCR responses
 * while clearly labeling all simulated results as frontend-only demos.
 */

import { AppState } from '../state.js';
import { generateId } from '../utils/fileUtils.js';

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function mockAnalyzeWatermarks(onProgress) {
  const steps = [18, 42, 67, 86, 100];
  for (const pct of steps) {
    await wait(210);
    if (onProgress) onProgress(pct);
  }

  const pageCount = Math.max(1, AppState.document.pageCount || 1);
  const pagesLabel = pageCount === 1 ? 'Page 1' : `Pages 1-${pageCount}`;

  return [
    {
      categoryKey: 'vector',
      categoryName: 'Vector watermark',
      description: 'Simulated detection: diagonal text paths and repeating vector strokes.',
      items: [
        {
          id: 'wm_vec_1',
          categoryKey: 'vector',
          label: 'Diagonal Draft Stamp ("CONFIDENTIAL DRAFT")',
          location: pagesLabel,
          confidence: 'Simulated match',
          detail: 'Rotated Type1/Vector path overlay centered across page canvas',
          normRegion: { x: 0.17, y: 0.44, width: 0.66, height: 0.14 },
        },
        {
          id: 'wm_vec_2',
          categoryKey: 'vector',
          label: 'Repeating Footer Hairline Rule',
          location: pagesLabel,
          confidence: 'Simulated match',
          detail: 'Thin vector stroke at y=60pt',
          normRegion: { x: 0.09, y: 0.89, width: 0.82, height: 0.05 },
        },
      ],
    },
    {
      categoryKey: 'image',
      categoryName: 'Image watermark',
      description: 'Simulated detection: embedded raster stamps or semi-transparent logos.',
      items: [
        {
          id: 'wm_img_1',
          categoryKey: 'image',
          label: 'Corner Background Emblem (Simulated XObject)',
          location: 'Page 1',
          confidence: 'Simulated match',
          detail: 'Low-opacity raster image layer behind body text',
          normRegion: { x: 0.68, y: 0.08, width: 0.22, height: 0.12 },
        },
      ],
    },
    {
      categoryKey: 'formXObject',
      categoryName: 'Form XObjects',
      description: 'Simulated detection: reusable /Form XObject streams shared across pages.',
      items: [
        {
          id: 'wm_xobj_1',
          categoryKey: 'formXObject',
          label: 'Shared /Fm0 Watermark Container',
          location: pagesLabel,
          confidence: 'Simulated match',
          detail: 'Mock shared Form XObject reference in page /Resources',
          normRegion: { x: 0.14, y: 0.36, width: 0.72, height: 0.26 },
        },
      ],
    },
    {
      categoryKey: 'transparency',
      categoryName: 'Transparency / SMask',
      description: 'Simulated detection: ExtGState alpha blend (/ca 0.22) and soft masks.',
      items: [
        {
          id: 'wm_smask_1',
          categoryKey: 'transparency',
          label: 'GS1 Alpha Opacity Group (ca=0.22)',
          location: pagesLabel,
          confidence: 'Simulated match',
          detail: 'Simulated graphics state transparency mask',
          normRegion: { x: 0.16, y: 0.42, width: 0.68, height: 0.18 },
        },
      ],
    },
    {
      categoryKey: 'ocg',
      categoryName: 'Optional Content Groups',
      description: 'Simulated detection: PDF /OCProperties layers tagged as Watermark/Background.',
      items: [
        {
          id: 'wm_ocg_1',
          categoryKey: 'ocg',
          label: 'Layer: "Background Stamp" (Visible)',
          location: pagesLabel,
          confidence: 'Simulated match',
          detail: 'Mock OCG layer configuration entry',
          normRegion: { x: 0.12, y: 0.3, width: 0.76, height: 0.34 },
        },
      ],
    },
    {
      categoryKey: 'metadata',
      categoryName: 'Metadata',
      description: 'Simulated detection: XMP producer tags, creator stamps, and info dictionary.',
      items: [
        {
          id: 'wm_meta_1',
          categoryKey: 'metadata',
          label: 'XMP /Info Creator & Watermark Marker',
          location: 'Document Catalog',
          confidence: 'Simulated match',
          detail: 'Producer metadata string & document ID properties',
          normRegion: null,
        },
      ],
    },
  ];
}

export async function mockCleanWatermarks(options, onProgress) {
  const steps = [15, 38, 62, 84, 100];
  for (const pct of steps) {
    await wait(240);
    if (onProgress) onProgress(pct);
  }

  return {
    demo: true,
    sessionId: AppState.sessionId,
    cleanedCategoriesCount: options.selectedIds?.length || 0,
    cleanedRegionsCount: options.customRegions?.length || 0,
    message:
      'Demo simulation complete. Visual preview overlay updated; original PDF bytes remain unchanged in browser memory.',
    completedAt: Date.now(),
  };
}

export async function mockApplyPDFEdits(edits) {
  await wait(260);
  return {
    demo: true,
    sessionId: AppState.sessionId,
    previewCount: edits.length,
    message:
      'Frontend preview edits queued. Actual PDF content-stream rewriting requires the Python backend.',
  };
}

export async function mockRunOCR(pageNum, onProgress) {
  const steps = [20, 48, 76, 100];
  for (const pct of steps) {
    await wait(220);
    if (onProgress) onProgress(pct);
  }

  // Pull any PDF.js extracted text on that page if available, otherwise generate realistic simulated OCR blocks
  const cached = AppState.document.textCache[pageNum] || [];
  let blocks = [];

  if (cached.length > 0) {
    const sampleLines = cached.filter((item) => item.str && item.str.trim().length > 2).slice(0, 6);
    blocks = sampleLines.map((item, idx) => ({
      id: generateId('ocr'),
      page: pageNum,
      text: item.str.trim(),
      confidence: `${94 - idx * 2}% (Simulated OCR)`,
      normRect: item.normRect || {
        x: 0.1,
        y: 0.14 + idx * 0.08,
        width: 0.72,
        height: 0.04,
      },
    }));
  }

  if (blocks.length === 0) {
    blocks = [
      {
        id: generateId('ocr'),
        page: pageNum,
        text: 'ARCHIVAL FIELD INSPECTION RECORD (Simulated OCR)',
        confidence: '96% (Simulated)',
        normRect: { x: 0.11, y: 0.1, width: 0.72, height: 0.045 },
      },
      {
        id: generateId('ocr'),
        page: pageNum,
        text: 'Document Reference: ARCH-2026-0842',
        confidence: '94% (Simulated)',
        normRect: { x: 0.11, y: 0.16, width: 0.54, height: 0.036 },
      },
      {
        id: generateId('ocr'),
        page: pageNum,
        text: 'Inspector Notes: Structural seal intact across North Wing.',
        confidence: '91% (Simulated)',
        normRect: { x: 0.11, y: 0.27, width: 0.76, height: 0.038 },
      },
      {
        id: generateId('ocr'),
        page: pageNum,
        text: 'Verification Code: VER-9918-NORTH',
        confidence: '93% (Simulated)',
        normRect: { x: 0.11, y: 0.34, width: 0.48, height: 0.036 },
      },
    ];
  }

  return {
    demo: true,
    page: pageNum,
    blocks,
    completedAt: Date.now(),
  };
}
