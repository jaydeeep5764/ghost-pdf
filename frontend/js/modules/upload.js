/**
 * Ghost PDF - Upload & Drag-and-Drop Handler
 */

import { AppState } from '../state.js';
import { uploadPDF } from '../services/documentService.js';
import { showToast } from '../notifications.js';
import { navigateTo } from '../router.js';
import { createSamplePdfFile } from '../utils/samplePdf.js';

export async function handleFileSelection(file, targetRoute = null) {
  if (!file) return false;
  try {
    const res = await uploadPDF(file, { targetRoute: targetRoute || AppState.currentPage });
    showToast(`Loaded "${res.name}" (${res.pageCount} pages) in browser memory.`, 'success');
    if (targetRoute && AppState.currentPage !== targetRoute) {
      navigateTo(targetRoute);
    }
    return true;
  } catch (err) {
    showToast(err.message || 'Failed to load PDF.', 'error', 5000);
    return false;
  }
}

export async function loadSampleDocument(sampleType = 'contract', targetRoute = null) {
  const file = createSamplePdfFile(sampleType);
  try {
    const res = await uploadPDF(file, {
      isSample: true,
      sampleType,
      targetRoute: targetRoute || AppState.currentPage,
    });
    showToast(`Sample PDF "${res.name}" ready (${res.pageCount} pages).`, 'info');
    if (targetRoute && AppState.currentPage !== targetRoute) {
      navigateTo(targetRoute);
    }
    return true;
  } catch (err) {
    showToast(err.message || 'Unable to generate sample PDF.', 'error');
    return false;
  }
}

export function triggerFileBrowse(targetRoute = null) {
  const input = document.getElementById('global-pdf-input');
  if (!input) return;
  input.dataset.targetRoute = targetRoute || '';
  input.value = '';
  input.click();
}

export function bindDropzone(dropzoneEl, targetRoute = null) {
  if (!dropzoneEl) return;

  const setDrag = (active) => {
    dropzoneEl.classList.toggle('drag-over', active);
  };

  dropzoneEl.addEventListener('dragenter', (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDrag(true);
  });

  dropzoneEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDrag(true);
  });

  dropzoneEl.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!dropzoneEl.contains(e.relatedTarget)) {
      setDrag(false);
    }
  });

  dropzoneEl.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDrag(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      handleFileSelection(files[0], targetRoute);
    }
  });

  dropzoneEl.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    triggerFileBrowse(targetRoute);
  });

  dropzoneEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerFileBrowse(targetRoute);
    }
  });
}
