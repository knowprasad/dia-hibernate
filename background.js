'use strict';

const ALARM_NAME = 'dia-hibernate-tick';
const PARKED_PAGE = chrome.runtime.getURL('parked.html');

const DEFAULT_SETTINGS = {
  enabled: true,
  timerMinutes: 5,
  hibernateOnMinimize: true,
  minimizeDelaySeconds: 30,
  pauseExtensionsInInactiveProfile: true,
  parkActiveTabInHiddenProfile: true,
  autoReloadParkedTabOnSwitch: true,
  dimSleepingTabs: true,
  dismissedProfileTip: false,
  protectAudibleTabs: true,
  sleepPinnedTabs: false,
  whitelistedDomains: [],
  excludedExtensionIds: []
};

let opQueue = Promise.resolve();
function enqueue(fn) {
  opQueue = opQueue.then(fn).catch((err) => {
    console.error('[DiaHibernate] Error:', err);
  });
  return opQueue;
}

async function getSettings() {
  const data = await chrome.storage.local.get('settings');
  return Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
}

async function saveSettings(partial) {
  const current = await getSettings();
  const next = Object.assign({}, current, partial);
  await chrome.storage.local.set({ settings: next });
  return next;
}

async function getPersistentState() {
  const data = await chrome.storage.local.get([
    'isProfileHibernated',
    'pausedExtensionIds',
    'hibernatedAt',
    'lastHibernateReason'
  ]);
  return {
    isProfileHibernated: Boolean(data.isProfileHibernated),
    pausedExtensionIds: Array.isArray(data.pausedExtensionIds) ? data.pausedExtensionIds : [],
    hibernatedAt: data.hibernatedAt || null,
    lastHibernateReason: data.lastHibernateReason || null
  };
}

async function getRuntimeTimers() {
  const store = chrome.storage.session || chrome.storage.local;
  const data = await store.get(['tabLastSeen', 'profileLastVisibleAt', 'minimizedSince']);
  const now = Date.now();
  return {
    tabLastSeen: data.tabLastSeen || {},
    profileLastVisibleAt: data.profileLastVisibleAt || now,
    minimizedSince: data.minimizedSince || null
  };
}

async function saveRuntimeTimers(timers) {
  const store = chrome.storage.session || chrome.storage.local;
  await store.set(timers);
}

function isParkedUrl(url) {
  return Boolean(url && url.startsWith(PARKED_PAGE));
}

function isInternalOrUnsupportedUrl(url) {
  if (!url || isParkedUrl(url)) return true;
  return !(url.startsWith('http://') || url.startsWith('https://'));
}

function getHostname(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch (_) {
    return '';
  }
}

function isWhitelisted(url, whitelistedDomains) {
  const host = getHostname(url);
  if (!host) return false;
  return (whitelistedDomains || []).some((d) => {
    const clean = String(d).trim().toLowerCase();
    return clean && (host === clean || host.endsWith('.' + clean));
  });
}

async function checkTabDomVisibility(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => document.visibilityState === 'visible'
    });
    return Boolean(results && results[0] && results[0].result === true);
  } catch (_) {
    return false;
  }
}

/**
 * Probes whether THIS Chromium profile's Space is currently visible inside Dia's single window.
 * When you press Alt+1 / Alt+2 / Alt+3 in Dia, inactive Spaces keep a `tab.active === true` tab,
 * so we inspect actual WebContents DOM visibility (`document.visibilityState === 'visible'`).
 */
async function probeProfileVisibility() {
  const windows = await chrome.windows.getAll({ populate: true });
  if (!windows || windows.length === 0) {
    return { allMinimized: false, visibleTabIds: [] };
  }

  const allMinimized = windows.every((w) => w.state === 'minimized');
  if (allMinimized) {
    return { allMinimized: true, visibleTabIds: [] };
  }

  const visibleTabIds = [];
  for (const win of windows) {
    if (win.state === 'minimized') continue;
    for (const tab of win.tabs || []) {
      if (!tab.active || tab.discarded || isParkedUrl(tab.url)) continue;
      if (!isInternalOrUnsupportedUrl(tab.url)) {
        const isVis = await checkTabDomVisibility(tab.id);
        if (isVis) visibleTabIds.push(tab.id);
      }
    }
  }

  return { allMinimized: false, visibleTabIds };
}

function isTabEligibleForSleep(tab, settings) {
  if (!tab || tab.discarded) return false;
  if (isParkedUrl(tab.url) || isInternalOrUnsupportedUrl(tab.url)) return false;
  if (settings.protectAudibleTabs && tab.audible) return false;
  if (!settings.sleepPinnedTabs && tab.pinned) return false;
  if (isWhitelisted(tab.url, settings.whitelistedDomains)) return false;
  return true;
}

async function applyDimmedAppearanceBeforeDiscard(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const PREFIX = '\u263E ';
        if (!document.title.startsWith(PREFIX)) {
          window.__diaOrigTitle = document.title;
          document.title = PREFIX + document.title;
        }

        // 0-byte dimmed crescent SVG fallback so we never make extra network requests on mobile data
        const fallbackDimIcon =
          'data:image/svg+xml;charset=utf-8,' +
          encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
              '<path fill="#64748b" fill-opacity="0.55" d="M21.5 19.8A9.5 9.5 0 0 1 12.2 10.5a9.4 9.4 0 0 1 1.4-5A10.5 10.5 0 1 0 26.5 18.4a9.4 9.4 0 0 1-5 1.4z"/>' +
            '</svg>'
          );

        const setIcon = (href) => {
          document.querySelectorAll('link[rel*="icon"]').forEach((el) => el.remove());
          const link = document.createElement('link');
          link.rel = 'icon';
          link.href = href;
          (document.head || document.documentElement).appendChild(link);
        };

        const existingLink = document.querySelector('link[rel*="icon"]');
        const srcHref = existingLink ? existingLink.href : `${location.origin}/favicon.ico`;

        // Only attempt canvas grayscale dimming on same-origin or data: icons (already cached, zero extra data)
        let canCanvas = false;
        try {
          canCanvas = srcHref.startsWith('data:') || new URL(srcHref, location.href).origin === location.origin;
        } catch (_) {
          canCanvas = false;
        }

        if (!canCanvas) {
          setIcon(fallbackDimIcon);
          return;
        }

        return new Promise((resolve) => {
          let settled = false;
          const finish = (href) => {
            if (settled) return;
            settled = true;
            setIcon(href);
            resolve();
          };
          const timer = setTimeout(() => finish(fallbackDimIcon), 180);
          const img = new Image();
          img.onload = () => {
            clearTimeout(timer);
            try {
              const c = document.createElement('canvas');
              c.width = 32;
              c.height = 32;
              const ctx = c.getContext('2d');
              ctx.filter = 'grayscale(100%) opacity(38%)';
              ctx.drawImage(img, 0, 0, 32, 32);
              finish(c.toDataURL('image/png'));
            } catch (_) {
              finish(fallbackDimIcon);
            }
          };
          img.onerror = () => {
            clearTimeout(timer);
            finish(fallbackDimIcon);
          };
          img.src = srcHref;
        });
      }
    });
    // Brief yield so Chromium commits the dimmed title/icon into the tab strip before discarding
    await new Promise((r) => setTimeout(r, 60));
  } catch (_) {
    // Non-scriptable tab or already unloading; safe to proceed with discard
  }
}

async function sleepSingleTab(tab, settings, allowParkActiveFallback) {
  if (!isTabEligibleForSleep(tab, settings)) return false;

  if (!tab.active) {
    if (settings.dimSleepingTabs) {
      await applyDimmedAppearanceBeforeDiscard(tab.id);
    }
    try {
      const discarded = await chrome.tabs.discard(tab.id);
      if (discarded && discarded.discarded) return true;
    } catch (_) {
      // Fall through
    }
  } else {
    try {
      const discarded = await chrome.tabs.discard(tab.id);
      if (discarded && discarded.discarded) return true;
    } catch (_) {
      // Chromium rejects discarding the active tab slot of a Space's TabStripModel; park locally below.
    }

    if (allowParkActiveFallback && settings.parkActiveTabInHiddenProfile) {
      const params = new URLSearchParams({
        url: tab.url,
        title: tab.title || tab.url,
        fav: tab.favIconUrl || ''
      });
      try {
        await chrome.tabs.update(tab.id, { url: `${PARKED_PAGE}?${params.toString()}` });
        return true;
      } catch (_) {
        return false;
      }
    }
  }

  return false;
}

async function pauseOtherExtensions(settings) {
  if (!settings.pauseExtensionsInInactiveProfile) return [];
  const pState = await getPersistentState();
  const excluded = new Set([chrome.runtime.id, ...(settings.excludedExtensionIds || [])]);

  const all = await chrome.management.getAll();
  const toPause = all.filter(
    (item) =>
      item.type === 'extension' &&
      item.enabled &&
      item.mayDisable !== false &&
      !excluded.has(item.id)
  );

  if (toPause.length === 0) return pState.pausedExtensionIds;

  const mergedIds = Array.from(new Set([...pState.pausedExtensionIds, ...toPause.map((e) => e.id)]));
  await chrome.storage.local.set({ pausedExtensionIds: mergedIds });

  await Promise.all(
    toPause.map((ext) =>
      chrome.management.setEnabled(ext.id, false).catch((err) => {
        console.warn('[DiaHibernate] Could not pause extension', ext.name, err);
      })
    )
  );

  return mergedIds;
}

async function restorePausedExtensions() {
  const pState = await getPersistentState();
  const ids = pState.pausedExtensionIds;
  if (ids.length > 0) {
    await Promise.all(
      ids.map((id) =>
        chrome.management.setEnabled(id, true).catch((err) => {
          console.warn('[DiaHibernate] Could not re-enable extension', id, err);
        })
      )
    );
  }
  await chrome.storage.local.set({
    isProfileHibernated: false,
    pausedExtensionIds: [],
    hibernatedAt: null,
    lastHibernateReason: null
  });
  return ids.length;
}

async function hibernateWholeProfile(reason) {
  const settings = await getSettings();
  const tabs = await chrome.tabs.query({});
  let sleptCount = 0;

  for (const tab of tabs) {
    const ok = await sleepSingleTab(tab, settings, true);
    if (ok) sleptCount++;
  }

  const pausedIds = await pauseOtherExtensions(settings);
  await chrome.storage.local.set({
    isProfileHibernated: true,
    hibernatedAt: Date.now(),
    lastHibernateReason: reason || 'timer'
  });

  await updateBadge();
  return { sleptCount, pausedExtensionsCount: pausedIds.length };
}

async function sleepInactiveTabsNow(includeActive) {
  const settings = await getSettings();
  const tabs = await chrome.tabs.query({});
  let sleptCount = 0;

  for (const tab of tabs) {
    if (!includeActive && tab.active) continue;
    const ok = await sleepSingleTab(tab, settings, Boolean(includeActive));
    if (ok) sleptCount++;
  }

  await updateBadge();
  return sleptCount;
}

async function wakeProfile(activeTabId) {
  const now = Date.now();
  const timers = await getRuntimeTimers();
  timers.profileLastVisibleAt = now;
  timers.minimizedSince = null;
  if (activeTabId) {
    timers.tabLastSeen[String(activeTabId)] = now;
  }
  await saveRuntimeTimers(timers);

  const pState = await getPersistentState();
  let restoredCount = 0;
  if (pState.isProfileHibernated || pState.pausedExtensionIds.length > 0) {
    restoredCount = await restorePausedExtensions();
  }

  await updateBadge();
  return restoredCount;
}

async function updateBadge() {
  try {
    const settings = await getSettings();
    if (!settings.enabled) {
      await chrome.action.setBadgeText({ text: 'OFF' });
      await chrome.action.setBadgeBackgroundColor({ color: '#475569' });
      return;
    }

    const pState = await getPersistentState();
    if (pState.isProfileHibernated) {
      await chrome.action.setBadgeText({ text: 'ZZZ' });
      await chrome.action.setBadgeBackgroundColor({ color: '#3B7DDD' });
      return;
    }

    const tabs = await chrome.tabs.query({});
    const sleepingCount = tabs.filter((t) => t.discarded || isParkedUrl(t.url)).length;
    await chrome.action.setBadgeText({ text: sleepingCount > 0 ? String(sleepingCount) : '' });
    await chrome.action.setBadgeBackgroundColor({ color: '#243047' });
  } catch (_) {
    // Ignore badge errors during browser exit
  }
}

async function runPeriodicCheck() {
  const settings = await getSettings();
  if (!settings.enabled) {
    await updateBadge();
    return;
  }

  const now = Date.now();
  const thresholdMs = Math.max(1, Number(settings.timerMinutes) || 5) * 60 * 1000;
  const timers = await getRuntimeTimers();
  const pState = await getPersistentState();

  const probe = await probeProfileVisibility();

  // 1. Browser window minimized trigger
  if (probe.allMinimized) {
    if (!timers.minimizedSince) {
      timers.minimizedSince = now;
      await saveRuntimeTimers(timers);
    }
    if (settings.hibernateOnMinimize && !pState.isProfileHibernated) {
      const minDelayMs = Math.max(5, Number(settings.minimizeDelaySeconds) || 30) * 1000;
      if (now - timers.minimizedSince >= minDelayMs) {
        await hibernateWholeProfile('window-minimized');
        return;
      }
    }
  } else {
    timers.minimizedSince = null;
  }

  // 2. Active visible profile Space
  if (probe.visibleTabIds.length > 0) {
    timers.profileLastVisibleAt = now;
    for (const id of probe.visibleTabIds) {
      timers.tabLastSeen[String(id)] = now;
    }

    if (pState.isProfileHibernated || pState.pausedExtensionIds.length > 0) {
      await restorePausedExtensions();
    }

    const allTabs = await chrome.tabs.query({});
    const liveIds = new Set(allTabs.map((t) => String(t.id)));
    for (const key of Object.keys(timers.tabLastSeen)) {
      if (!liveIds.has(key)) delete timers.tabLastSeen[key];
    }

    for (const tab of allTabs) {
      const key = String(tab.id);
      if (tab.active || probe.visibleTabIds.includes(tab.id)) {
        timers.tabLastSeen[key] = now;
        continue;
      }
      if (!timers.tabLastSeen[key]) {
        timers.tabLastSeen[key] = now;
        continue;
      }
      if (now - timers.tabLastSeen[key] >= thresholdMs) {
        const slept = await sleepSingleTab(tab, settings, false);
        if (slept) timers.tabLastSeen[key] = now;
      }
    }

    await saveRuntimeTimers(timers);
    await updateBadge();
    return;
  }

  // 3. Profile Space is hidden (user switched to another Space via Alt+1/2/3 or window covered/minimized)
  await saveRuntimeTimers(timers);

  if (!pState.isProfileHibernated && now - timers.profileLastVisibleAt >= thresholdMs) {
    await hibernateWholeProfile('inactive-profile-timer');
    return;
  }

  if (pState.isProfileHibernated) {
    const allTabs = await chrome.tabs.query({});
    for (const tab of allTabs) {
      await sleepSingleTab(tab, settings, true);
    }
  }

  await updateBadge();
}

function ensureAlarm() {
  chrome.alarms.get(ALARM_NAME, (existing) => {
    if (!existing) {
      chrome.alarms.create(ALARM_NAME, { periodInMinutes: 0.5 });
    }
  });
}

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarm();
  enqueue(async () => {
    const data = await chrome.storage.local.get('settings');
    if (!data.settings) {
      await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
    }
    await updateBadge();
  });
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarm();
  enqueue(async () => {
    await updateBadge();
  });
});

ensureAlarm();

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    enqueue(runPeriodicCheck);
  }
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  enqueue(async () => {
    await wakeProfile(activeInfo.tabId);
  });
});

chrome.tabs.onCreated.addListener((tab) => {
  enqueue(async () => {
    const timers = await getRuntimeTimers();
    timers.tabLastSeen[String(tab.id)] = Date.now();
    await saveRuntimeTimers(timers);
    if (tab.active) {
      await wakeProfile(tab.id);
    } else {
      await updateBadge();
    }
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  enqueue(async () => {
    const timers = await getRuntimeTimers();
    delete timers.tabLastSeen[String(tabId)];
    await saveRuntimeTimers(timers);
    await updateBadge();
  });
});

chrome.windows.onFocusChanged.addListener(() => {
  enqueue(runPeriodicCheck);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return false;

  if (msg.type === 'TAB_VISIBLE') {
    const tabId = sender && sender.tab ? sender.tab.id : null;
    enqueue(async () => {
      await wakeProfile(tabId);
      const settings = await getSettings();
      sendResponse({ ok: true, autoReloadParkedTabOnSwitch: settings.autoReloadParkedTabOnSwitch });
    });
    return true;
  }

  if (msg.type === 'WAKE_PROFILE') {
    const tabId = sender && sender.tab ? sender.tab.id : null;
    enqueue(async () => {
      const restored = await wakeProfile(tabId);
      const settings = await getSettings();
      sendResponse({
        ok: true,
        restoredExtensions: restored,
        autoReloadParkedTabOnSwitch: settings.autoReloadParkedTabOnSwitch
      });
    });
    return true;
  }

  if (msg.type === 'GET_STATUS') {
    enqueue(async () => {
      const settings = await getSettings();
      const pState = await getPersistentState();
      const timers = await getRuntimeTimers();
      const tabs = await chrome.tabs.query({});
      const allExts = await chrome.management.getAll();
      const sleepingTabs = tabs.filter((t) => t.discarded || isParkedUrl(t.url)).length;
      const otherExts = allExts
        .filter((e) => e.type === 'extension' && e.id !== chrome.runtime.id)
        .map((e) => ({ id: e.id, name: e.name, enabled: e.enabled, mayDisable: e.mayDisable !== false }));

      sendResponse({
        ok: true,
        settings,
        state: {
          isProfileHibernated: pState.isProfileHibernated,
          pausedExtensionIds: pState.pausedExtensionIds,
          hibernatedAt: pState.hibernatedAt,
          lastHibernateReason: pState.lastHibernateReason,
          profileLastVisibleAt: timers.profileLastVisibleAt,
          totalTabs: tabs.length,
          sleepingTabs,
          awakeTabs: tabs.length - sleepingTabs,
          extensions: otherExts
        }
      });
    });
    return true;
  }

  if (msg.type === 'SAVE_SETTINGS') {
    enqueue(async () => {
      const updated = await saveSettings(msg.settings || {});
      await updateBadge();
      sendResponse({ ok: true, settings: updated });
    });
    return true;
  }

  if (msg.type === 'SLEEP_INACTIVE_TABS_NOW') {
    enqueue(async () => {
      const count = await sleepInactiveTabsNow(false);
      sendResponse({ ok: true, sleptCount: count });
    });
    return true;
  }

  if (msg.type === 'HIBERNATE_PROFILE_NOW') {
    enqueue(async () => {
      const res = await hibernateWholeProfile('manual-button');
      sendResponse({ ok: true, ...res });
    });
    return true;
  }

  return false;
});
