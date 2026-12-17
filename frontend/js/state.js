/**
 * Ghost PDF - Centralized Application State
 * Keeps UI, document state, watermark workflow, editor properties, and preferences synchronized.
 * Note: Binary PDF data remains strictly in browser memory (never persisted to localStorage).
 */

const PREFS_KEY = 'ghost_pdf_preferences_v1';
const SESSION_KEY = 'ghost_pdf_session_v1';
const RECENT_META_KEY = 'ghost_pdf_recent_meta_v1';

const defaultPreferences = {
  theme: 'light', // 'light' | 'dark'
  sidebarCollapsed: false,
  defaultZoom: 1,
  preferredTool: 'editor', // 'editor' | 'watermark'
  showThumbnails: true,
  apiBaseUrl: '',
  useMockApi: true,
};

function loadPreferences() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...defaultPreferences };
    return { ...defaultPreferences, ...JSON.parse(raw) };
  } catch {
    return { ...defaultPreferences };
  }
}

function loadSessionState() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function loadRecentMetadata() {
  try {
    const raw = localStorage.getItem(RECENT_META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const initialPrefs = loadPreferences();
const initialSession = loadSessionState();

export const AppState = {
  currentPage: initialSession.currentPage || 'dashboard',
  theme: initialPrefs.theme,
  sidebarCollapsed: initialPrefs.sidebarCollapsed,

  preferences: {
    defaultZoom: initialPrefs.defaultZoom,
    preferredTool: initialPrefs.preferredTool,
    showThumbnails: initialPrefs.showThumbnails,
    apiBaseUrl: initialPrefs.apiBaseUrl,
    useMockApi: initialPrefs.useMockApi,
  },

  sessionId: initialSession.sessionId || null,

  document: {
    id: null,
    file: null,
    arrayBuffer: null,
    objectUrl: null,
    pdfDoc: null,
    name: '',
    size: 0,
    pageCount: 0,
    currentPage: 1,
    zoom: initialPrefs.defaultZoom || 1,
    fitMode: 'custom', // 'custom' | 'width' | 'page'
    loading: false,
    error: null,
    isSample: false,
    sampleType: null,
    textCache: {}, // { [pageNum]: TextItem[] }
  },

  watermark: {
    step: 1, // 1 Upload, 2 Analyze, 3 Select, 4 Clean, 5 Download
    analyzing: false,
    analyzeProgress: 0,
    analyzed: false,
    detections: [],
    expandedCategories: {
      vector: true,
      image: true,
      formXObject: false,
      transparency: false,
      ocg: false,
      metadata: false,
    },
    selectedItems: [],
    customRegions: [], // { id, page, x, y, width, height } in normalized [0..1] PDF coords
    regionSelectMode: false,
    processing: false,
    cleanProgress: 0,
    cleanedDemoReady: false,
    showDemoOverlay: true,
  },

  editor: {
    activeTab: 'text', // 'text' | 'handwriting' | 'ocr'
    selectionMode: 'text', // 'text' | 'region'
    selectedText: null, // { id, page, text, normRect, rawItems, fontName }
    replacementText: '',
    fontFamily: 'Arial',
    fontSize: 14,
    bold: false,
    italic: false,
    textColor: '#0f172a',
    alignment: 'left',
    horizontalScale: 100,
    baselineOffset: 0,
    appliedEdits: [], // { id, page, type, originalText, replacementText, normRect, style, createdAt }
    handwriting: {
      enabled: false,
      preset: 'hand-script', // 'hand-script' | 'hand-ink' | 'hand-print'
      inkColor: '#1e3a8a',
      fontSize: 22,
      text: 'Approved for review',
      posX: 0.16,
      posY: 0.72,
    },
    ocr: {
      running: false,
      progress: 0,
      scannedPages: {}, // { [pageNum]: { blocks: [], completedAt } }
      selectedBlockId: null,
    },
    history: [],
    historyIndex: -1,
  },

  recentFiles: loadRecentMetadata(), // Metadata list; active session entries also link to in-memory File cache
  inMemoryFiles: new Map(), // { [docId]: File }
};

const listeners = new Set();

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notify(topic = '*') {
  for (const listener of listeners) {
    try {
      listener(AppState, topic);
    } catch (err) {
      console.error('State subscriber error:', err);
    }
  }
}

export function persistPreferences() {
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        theme: AppState.theme,
        sidebarCollapsed: AppState.sidebarCollapsed,
        defaultZoom: AppState.preferences.defaultZoom,
        preferredTool: AppState.preferences.preferredTool,
        showThumbnails: AppState.preferences.showThumbnails,
        apiBaseUrl: AppState.preferences.apiBaseUrl,
        useMockApi: AppState.preferences.useMockApi,
      })
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function persistSession() {
  try {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        currentPage: AppState.currentPage,
        sessionId: AppState.sessionId,
      })
    );
  } catch {
    // Ignore sessionStorage errors
  }
}

export function persistRecentFiles() {
  try {
    // Never store raw PDF binary data in localStorage, only lightweight metadata
    const sanitized = AppState.recentFiles.slice(0, 20).map((item) => ({
      id: item.id,
      name: item.name,
      size: item.size,
      pageCount: item.pageCount,
      addedAt: item.addedAt,
      lastOpenedAt: item.lastOpenedAt,
      lastTool: item.lastTool,
      isSample: Boolean(item.isSample),
      sampleType: item.sampleType || null,
      status: item.status || 'Loaded locally',
    }));
    localStorage.setItem(RECENT_META_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota issues
  }
}

export function setTheme(theme) {
  AppState.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.classList.toggle('dark', AppState.theme === 'dark');
  document.documentElement.setAttribute('data-theme', AppState.theme);
  persistPreferences();
  notify('theme');
}

export function setRoute(page) {
  AppState.currentPage = page;
  persistSession();
  notify('route');
}

export function resetDocumentWorkflowState() {
  AppState.watermark = {
    ...AppState.watermark,
    step: AppState.document.file ? 1 : 1,
    analyzing: false,
    analyzeProgress: 0,
    analyzed: false,
    detections: [],
    selectedItems: [],
    customRegions: [],
    regionSelectMode: false,
    processing: false,
    cleanProgress: 0,
    cleanedDemoReady: false,
    showDemoOverlay: true,
  };

  AppState.editor = {
    ...AppState.editor,
    selectedText: null,
    replacementText: '',
    appliedEdits: [],
    ocr: {
      running: false,
      progress: 0,
      scannedPages: {},
      selectedBlockId: null,
    },
    history: [],
    historyIndex: -1,
  };
}
