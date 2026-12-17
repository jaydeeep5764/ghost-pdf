/**
 * Ghost PDF - Document Service
 * Handles local PDF loading via File API + PDF.js in mock mode,
 * and exposes clean async interfaces ready for future Python backend endpoints.
 */

import { ApiConfig, apiRequest } from './api.js';
import {
  AppState,
  notify,
  persistRecentFiles,
  persistSession,
  resetDocumentWorkflowState,
} from '../state.js';
import { loadPdfJs } from '../utils/pdfLoader.js';
import {
  createManagedObjectUrl,
  generateId,
  validatePdfFile,
} from '../utils/fileUtils.js';

export async function uploadPDF(file, options = {}) {
  const validation = validatePdfFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  if (!ApiConfig.USE_MOCK_API) {
    const formData = new FormData();
    formData.append('file', file);
    return apiRequest('/api/documents/upload', {
      method: 'POST',
      body: formData,
    });
  }

  // Local browser-only PDF reading (no server upload)
  AppState.document.loading = true;
  AppState.document.error = null;
  notify('document-loading');

  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdfjsLib = await loadPdfJs();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer.slice(0) });
    const pdfDoc = await loadingTask.promise;

    const docId = options.docId || generateId('doc');
    const sessionId = generateId('sess');
    const objectUrl = createManagedObjectUrl(file, AppState.document.objectUrl);

    AppState.sessionId = sessionId;
    AppState.document.id = docId;
    AppState.document.file = file;
    AppState.document.arrayBuffer = arrayBuffer;
    AppState.document.objectUrl = objectUrl;
    AppState.document.pdfDoc = pdfDoc;
    AppState.document.name = file.name;
    AppState.document.size = file.size;
    AppState.document.pageCount = pdfDoc.numPages;
    AppState.document.currentPage = 1;
    AppState.document.zoom = AppState.preferences.defaultZoom || 1;
    AppState.document.fitMode = 'custom';
    AppState.document.loading = false;
    AppState.document.error = null;
    AppState.document.isSample = Boolean(options.isSample);
    AppState.document.sampleType = options.sampleType || null;
    AppState.document.textCache = {};

    AppState.inMemoryFiles.set(docId, file);

    // Update Recent Files metadata list
    const existingIdx = AppState.recentFiles.findIndex(
      (item) => item.name === file.name && item.size === file.size
    );
    const entry = {
      id: docId,
      name: file.name,
      size: file.size,
      pageCount: pdfDoc.numPages,
      addedAt: existingIdx >= 0 ? AppState.recentFiles[existingIdx].addedAt : Date.now(),
      lastOpenedAt: Date.now(),
      lastTool: options.targetRoute || AppState.currentPage || 'editor',
      isSample: Boolean(options.isSample),
      sampleType: options.sampleType || null,
      status: 'Active in session',
    };

    if (existingIdx >= 0) {
      AppState.recentFiles.splice(existingIdx, 1);
    }
    AppState.recentFiles.unshift(entry);

    resetDocumentWorkflowState();
    persistRecentFiles();
    persistSession();
    notify('document-loaded');

    return {
      sessionId,
      docId,
      name: file.name,
      size: file.size,
      pageCount: pdfDoc.numPages,
    };
  } catch (err) {
    AppState.document.loading = false;
    AppState.document.error =
      err?.message || 'Unable to parse PDF document in browser.';
    notify('document-error');
    throw new Error(AppState.document.error);
  }
}

export async function getPDFPage(sessionId, pageNumber) {
  if (!ApiConfig.USE_MOCK_API) {
    return apiRequest(`/api/documents/${encodeURIComponent(sessionId)}/pages/${pageNumber}`);
  }

  if (!AppState.document.pdfDoc) {
    throw new Error('No PDF document is currently loaded.');
  }
  const safePage = Math.max(1, Math.min(pageNumber, AppState.document.pageCount));
  return AppState.document.pdfDoc.getPage(safePage);
}

export async function downloadPDF(sessionId, options = {}) {
  if (!ApiConfig.USE_MOCK_API) {
    return apiRequest(`/api/documents/${encodeURIComponent(sessionId)}/download`);
  }

  if (!AppState.document.file) {
    throw new Error('No active PDF document available to export.');
  }

  const originalName = AppState.document.name || 'document.pdf';
  const baseName = originalName.replace(/\.pdf$/i, '');
  const suffix = options.suffix || '_unprocessed_demo';
  const exportName = `${baseName}${suffix}.pdf`;

  const url = URL.createObjectURL(AppState.document.file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = exportName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }, 1500);

  return {
    demo: true,
    filename: exportName,
    unchangedOriginal: true,
  };
}
