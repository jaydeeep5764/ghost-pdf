/**
 * Ghost PDF - OCR Service
 */

import { ApiConfig, apiRequest } from './api.js';
import { mockRunOCR } from './mockService.js';

export async function runOCR(sessionId, page, onProgress) {
  if (!ApiConfig.USE_MOCK_API) {
    return apiRequest(`/api/ocr/${encodeURIComponent(sessionId)}/pages/${page}`, {
      method: 'POST',
    });
  }
  return mockRunOCR(page, onProgress);
}
