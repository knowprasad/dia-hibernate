# Privacy Policy — Dia Hibernate

**Last updated:** December 2026

**Dia Hibernate** is built to run **100% locally** inside your browser.

## Data Collection
- **We do not collect, transmit, sell, or share any personal data.**
- **Zero analytics, zero telemetry, zero tracking, and zero external network requests.**
- All settings (sleep timer, minimize trigger, domain whitelist, extension exclusions, and paused extension IDs) are stored locally in your browser via `chrome.storage.local` and `chrome.storage.session` and never leave your device.

## Permissions Used & Why
- **`tabs`**: Reads tab URLs/titles/audible/pinned/discarded states locally to put inactive tabs to sleep (`chrome.tabs.discard`) and park hidden Spaces' active tabs without closing them.
- **`storage`**: Saves your timer, preferences, whitelisted domains, and the exact list of paused extensions locally so extensions are always restored reliably.
- **`alarms`**: Runs a lightweight periodic timer in the Manifest V3 service worker to check idle tab durations.
- **`management`**: Temporarily pauses other extensions inside hidden background profiles (when enabled by you) and re-enables them automatically when you switch back.
- **`scripting` & `<all_urls>`**: Checks actual `document.visibilityState` to detect which single-window Dia Space (`Alt+1`/`2`/`3`) is visible, and optionally dims sleeping tab icons/titles locally using an offscreen canvas with zero network requests.

## Contact
If you have questions or want to inspect the source code, visit the public repository:  
https://github.com/knowprasad/dia-hibernate
