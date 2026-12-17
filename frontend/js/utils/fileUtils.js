/**
 * Ghost PDF - File Validation, Formatting & Safe DOM Helpers
 */

const MAX_PDF_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB client guard

export function validatePdfFile(file) {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }

  const name = file.name || '';
  const lower = name.toLowerCase();
  const isPdfMime = file.type === 'application/pdf' || file.type === 'application/x-pdf';
  const hasPdfExt = lower.endsWith('.pdf');

  if (!isPdfMime && !hasPdfExt) {
    return {
      valid: false,
      error: `"${name}" is not a PDF file. Please select a valid .pdf document.`,
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: `"${name}" appears to be empty (0 bytes).`,
    };
  }

  if (file.size > MAX_PDF_SIZE_BYTES) {
    return {
      valid: false,
      error: `"${name}" exceeds the 100 MB browser memory limit.`,
    };
  }

  return { valid: true, error: null };
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  return `${val >= 10 || exp === 0 ? Math.round(val) : val.toFixed(1)} ${units[exp]}`;
}

export function formatRelativeTime(timestamp) {
  if (!timestamp) return 'Just now';
  const diffMs = Date.now() - timestamp;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createManagedObjectUrl(blob, previousUrl = null) {
  if (previousUrl) {
    try {
      URL.revokeObjectURL(previousUrl);
    } catch {
      // ignore
    }
  }
  return URL.createObjectURL(blob);
}

export function revokeManagedObjectUrl(url) {
  if (!url) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    // ignore
  }
}

export function generateId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
