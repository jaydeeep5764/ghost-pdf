/**
 * Ghost PDF - Undo / Redo History Stack Manager
 */

import { AppState, notify } from '../state.js';

function cloneEdits(edits) {
  return JSON.parse(JSON.stringify(edits || []));
}

export function pushHistory(label, nextEdits) {
  const stack = AppState.editor.history.slice(0, AppState.editor.historyIndex + 1);
  stack.push({
    label,
    timestamp: Date.now(),
    edits: cloneEdits(nextEdits),
  });
  AppState.editor.history = stack;
  AppState.editor.historyIndex = stack.length - 1;
  AppState.editor.appliedEdits = cloneEdits(nextEdits);
  notify('editor-history');
}

export function canUndo() {
  return AppState.editor.historyIndex >= 0;
}

export function canRedo() {
  return AppState.editor.historyIndex < AppState.editor.history.length - 1;
}

export function undoEdit() {
  if (!canUndo()) return false;
  AppState.editor.historyIndex -= 1;
  if (AppState.editor.historyIndex < 0) {
    AppState.editor.appliedEdits = [];
  } else {
    AppState.editor.appliedEdits = cloneEdits(
      AppState.editor.history[AppState.editor.historyIndex].edits
    );
  }
  notify('editor-history');
  return true;
}

export function redoEdit() {
  if (!canRedo()) return false;
  AppState.editor.historyIndex += 1;
  AppState.editor.appliedEdits = cloneEdits(
    AppState.editor.history[AppState.editor.historyIndex].edits
  );
  notify('editor-history');
  return true;
}

export function clearHistoryChanges() {
  if (AppState.editor.appliedEdits.length === 0) return false;
  pushHistory('Clear all preview changes', []);
  return true;
}
