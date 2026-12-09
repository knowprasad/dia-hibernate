'use strict';

function notifyIfVisible() {
  if (document.visibilityState === 'visible') {
    try {
      chrome.runtime.sendMessage({ type: 'TAB_VISIBLE' }, () => {
        void chrome.runtime.lastError;
      });
    } catch (_) {
      // Ignore invalidated extension context after reload
    }
  }
}

document.addEventListener('visibilitychange', notifyIfVisible, { passive: true });
window.addEventListener('focus', notifyIfVisible, { passive: true });
