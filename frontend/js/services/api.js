/**
 * Ghost PDF - API Configuration & HTTP Client Layer
 * Designed so the frontend can switch to a Python backend without rewriting UI modules.
 */

import { AppState, persistPreferences } from '../state.js';

export const ApiConfig = {
  get API_BASE_URL() {
    return AppState.preferences.apiBaseUrl || '';
  },
  get USE_MOCK_API() {
    return AppState.preferences.useMockApi !== false;
  },
};

export function updateApiConfig({ apiBaseUrl, useMockApi }) {
  if (typeof apiBaseUrl === 'string') {
    AppState.preferences.apiBaseUrl = apiBaseUrl.trim().replace(/\/+$/, '');
  }
  if (typeof useMockApi === 'boolean') {
    AppState.preferences.useMockApi = useMockApi;
  }
  persistPreferences();
}

/**
 * Standard request wrapper for future Python FastAPI / Flask integration.
 * When USE_MOCK_API is true, callers route to mockService instead of calling unavailable endpoints.
 */
export async function apiRequest(endpoint, options = {}) {
  if (ApiConfig.USE_MOCK_API) {
    throw new Error(
      `Direct API request to "${endpoint}" blocked because USE_MOCK_API is enabled.`
    );
  }

  const base = ApiConfig.API_BASE_URL;
  const url = `${base}${endpoint}`;
  const response = await fetch(url, {
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    let message = `Backend request failed (${response.status})`;
    try {
      const errData = await response.json();
      if (errData?.detail) message = errData.detail;
      else if (errData?.message) message = errData.message;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/pdf') || contentType.includes('application/octet-stream')) {
    return response.blob();
  }
  return response.json();
}
