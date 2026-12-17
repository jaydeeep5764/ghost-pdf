/**
 * Ghost PDF - PDF Editor Service
 */

import { ApiConfig, apiRequest } from './api.js';
import { mockApplyPDFEdits } from './mockService.js';

export async function applyPDFEdits(sessionId, edits) {
  if (!ApiConfig.USE_MOCK_API) {
    return apiRequest(`/api/editor/${encodeURIComponent(sessionId)}/apply`, {
      method: 'POST',
      body: JSON.stringify({ edits }),
    });
  }
  return mockApplyPDFEdits(edits);
}
