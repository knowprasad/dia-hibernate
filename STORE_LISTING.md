# Chrome Web Store Submission Reference

Use these copy-paste fields when submitting **Dia Hibernate** on the Chrome Web Store Developer Dashboard.

## Privacy Policy URL
`https://github.com/knowprasad/dia-hibernate/blob/main/PRIVACY.md`

## Single Purpose Description
Automatically puts inactive browser tabs and hidden background profiles (such as Dia Browser's single-window `Alt+1`/`2`/`3` Spaces) to sleep to save mobile data and RAM without closing tabs.

## Permission Justifications

- **`tabs`**: Required to inspect tab state (`active`, `audible`, `pinned`, `discarded`, `url`, `title`) and put inactive tabs to sleep via `chrome.tabs.discard()`, or park a hidden profile's active tab on the local offline `parked.html` page.
- **`storage`**: Required to persist user preferences (sleep timer, minimize delay, whitelisted domains, excluded extensions) and the exact list of paused extension IDs across service worker restarts so extensions are reliably restored.
- **`alarms`**: Required to schedule a lightweight 30-second Manifest V3 check to evaluate tab and hidden-profile inactivity timers without keeping a persistent background page open.
- **`management`**: Required for the optional "Pause extensions in hidden profiles" feature, which calls `chrome.management.setEnabled(id, false)` while a profile Space is hidden and restores them (`setEnabled(id, true)`) as soon as the user switches back.
- **`scripting` & host permission `<all_urls>`**: Required for two local-only actions on open tabs: (1) checking `document.visibilityState` to accurately distinguish the visible profile Space from hidden Spaces in single-window multi-profile browsers like Dia, and (2) optionally dimming a tab's cached icon/title (`☾`) right before discarding it. No page content is read, stored, or transmitted.
- **Remote Code**: No remote code is used. All HTML, CSS, and JavaScript are bundled locally inside the extension package.
