/**
 * Ghost PDF - Isolated PDF.js Loader
 * Keeps PDF.js engine loading isolated so CDN or local static asset paths can be swapped easily.
 */

const PDFJS_LOCAL_URL = '/assets/vendor/pdfjs/pdf.min.mjs';
const PDFJS_WORKER_LOCAL_URL = '/assets/vendor/pdfjs/pdf.worker.min.mjs';

let pdfjsLibPromise = null;

export async function loadPdfJs() {
  if (pdfjsLibPromise) return pdfjsLibPromise;

  pdfjsLibPromise = (async () => {
    try {
      const pdfjsLib = await import(/* @vite-ignore */ PDFJS_LOCAL_URL);
      if (pdfjsLib?.GlobalWorkerOptions) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_LOCAL_URL;
      }
      return pdfjsLib;
    } catch (localErr) {
      console.warn('Local PDF.js load failed, trying CDN fallback:', localErr);
      const cdnLib = await import(
        /* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs'
      );
      if (cdnLib?.GlobalWorkerOptions) {
        cdnLib.GlobalWorkerOptions.workerSrc =
          'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
      }
      return cdnLib;
    }
  })();

  return pdfjsLibPromise;
}
