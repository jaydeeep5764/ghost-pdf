/**
 * Ghost PDF - Watermark Service
 */

import { ApiConfig, apiRequest } from './api.js';
import { mockAnalyzeWatermarks, mockCleanWatermarks } from './mockService.js';

export async function analyzeWatermarks(sessionId, onProgress) {
  if (!ApiConfig.USE_MOCK_API) {
    return apiRequest(`/api/watermark/${encodeURIComponent(sessionId)}/analyze`, {
      method: 'POST',
    });
  }
  return mockAnalyzeWatermarks(onProgress);
}

export async function cleanWatermarks(sessionId, options, onProgress) {
  if (!ApiConfig.USE_MOCK_API) {
    return apiRequest(`/api/watermark/${encodeURIComponent(sessionId)}/clean`, {
      method: 'POST',
      body: JSON.stringify(options),
    });
  }
  return mockCleanWatermarks(options, onProgress);
}
