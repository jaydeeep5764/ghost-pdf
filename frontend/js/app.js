/**
 * Ghost PDF - Application Entry Point
 */

import { AppState, setTheme } from './state.js';
import { initGlobalEvents } from './events.js';
import { initRouter } from './router.js';

function bootstrap() {
  // Apply persisted theme before initial paint
  setTheme(AppState.theme || 'light');

  // Wire global UI handlers
  initGlobalEvents();

  // Initialize hash router and mount initial page
  initRouter();

  // Hydrate Lucide icons
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
