const configRefreshAlarm = "config-refresh";
const pauseExpiryAlarm = "pause-expiry";
const configLockName = "social-feed-blocker-config";
const pauseLockName = "social-feed-blocker-pause";
const configRefreshIntervalMinutes = 24 * 60;
const devLocalConfigTxt = false; // set to true for local config.txt file
let configInitialized = false;

function storageGet(keys) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(keys, (result) => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
      } else {
        resolve(result);
      }
    });
  });
}

function storageSet(values) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set(values, () => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
      } else {
        resolve();
      }
    });
  });
}

// The popup and service worker use the same origin-wide lock so their whole-config
// read/modify/write operations cannot overwrite each other's recent changes.
function withConfigLock(callback) {
  return navigator.locks.request(configLockName, callback);
}

function withPauseLock(callback) {
  return navigator.locks.request(pauseLockName, callback);
}

async function fetchConfig(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Config request failed with status ${response.status}`);
  }

  const config = await response.json();
  if (!Array.isArray(config)) {
    throw new Error("Config response must be an array");
  }
  return config;
}

function mergeConfig(latestConfig, storedConfig) {
  const savedConfig = Array.isArray(storedConfig) ? storedConfig : [];

  return latestConfig.map((latestSite) => {
    const savedSite = savedConfig.find((site) => site.name === latestSite.name);
    const savedSelectors = Array.isArray(savedSite?.selectors)
      ? savedSite.selectors
      : [];
    const siteWasDisabled = Boolean(savedSite) && (
      savedSelectors.length > 0
        ? !savedSelectors.some((selector) => selector.selected)
        : savedSite.selected === false
    );
    const latestSelectors = Array.isArray(latestSite.selectors)
      ? latestSite.selectors
      : [];

    const selectors = latestSelectors.map((latestSelector) => {
      const savedSelector = savedSelectors.find(
        (selector) => selector.name === latestSelector.name
      );

      return {
        ...latestSelector,
        selected:
          typeof savedSelector?.selected === "boolean"
            ? savedSelector.selected
            : siteWasDisabled
              ? false
              : latestSelector.default !== false,
      };
    });

    return {
      ...latestSite,
      // Keep the parent state consistent with its children, including when
      // repairing state saved by older versions of the popup.
      selected: selectors.some((selector) => selector.selected),
      selectors,
    };
  });
}

async function ensureBundledConfig() {
  await withConfigLock(async () => {
    const { config } = await storageGet("config");
    if (Array.isArray(config) && config.length > 0) return;

    // config.txt is packaged with the extension, so a fresh install also works
    // when GitHub is slow or unavailable.
    const bundledConfig = await fetchConfig("./config.txt");
    await storageSet({ config: mergeConfig(bundledConfig) });
  });
}

async function refreshConfig() {
  const latestConfig = await fetchConfig(
    devLocalConfigTxt
      ? "./config.txt"
      : "https://raw.githubusercontent.com/ganganimaulik/social-feed-blocker/master/config.txt"
  );

  // Do not hold the lock during the network request. Read the latest stored
  // values only after fetching, then merge and write atomically under the lock.
  await withConfigLock(async () => {
    const { config: storedConfig } = await storageGet("config");
    await storageSet({ config: mergeConfig(latestConfig, storedConfig) });
  });
}

async function initializeConfig() {
  try {
    await ensureBundledConfig();
  } catch (error) {
    console.error("Failed to initialize bundled config:", error);
  }

  try {
    await refreshConfig();
  } catch (error) {
    console.error("Failed to refresh config:", error);
  }

  configInitialized = true;
}

function syncPauseAlarm() {
  // Popup pause writes and all alarm reconciliation share this lock. Otherwise
  // an old startup/alarm snapshot could clear a newly extended pause.
  return withPauseLock(async () => {
    const { pausedTill } = await storageGet("pausedTill");
    const pausedTillTimestamp = Number(pausedTill) || 0;

    if (pausedTillTimestamp > Date.now()) {
      chrome.alarms.create(pauseExpiryAlarm, { when: pausedTillTimestamp });
    } else {
      chrome.alarms.clear(pauseExpiryAlarm);
      if (pausedTillTimestamp > 0) {
        // Notify every open content script that an expired pause has ended.
        await storageSet({ pausedTill: 0 });
      }
    }
  });
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !changes.pausedTill) return;

  // Read the current value under the lock instead of acting on a potentially
  // stale event value when multiple pause/start changes arrive together.
  syncPauseAlarm().catch((error) => {
    console.error("Failed to synchronize pause alarm:", error);
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === configRefreshAlarm) {
    // A worker started by this alarm already refreshes during initialization.
    if (configInitialized) {
      refreshConfig().catch((error) => {
        console.error("Failed to refresh config:", error);
      });
    }
    return;
  }

  if (alarm.name === pauseExpiryAlarm) {
    syncPauseAlarm().catch((error) => {
      console.error("Failed to resume after pause:", error);
    });
  }
});

function matchesHostname(hostname, domain) {
  const normalizedHostname = hostname.toLowerCase().replace(/\.$/, "");
  const normalizedDomain = domain.toLowerCase().replace(/\.$/, "");
  return normalizedHostname === normalizedDomain ||
    normalizedHostname.endsWith(`.${normalizedDomain}`);
}

// Keep this list in sync with youtube-redirect.js. Music and Studio have their own homepages.
const youtubeHomeHosts = ["youtube.com", "www.youtube.com", "m.youtube.com"];

function redirectYouTubeHome(details) {
  if (details.frameId !== 0) return;

  const url = new URL(details.url);
  if (url.pathname !== "/" || !youtubeHomeHosts.includes(url.hostname)) return;

  chrome.storage.local.get(["config", "pausedTill"], ({ config, pausedTill }) => {
    const pausedTillTimestamp = Number(pausedTill) || 0;
    if (pausedTillTimestamp > Date.now() || !Array.isArray(config)) return;

    const youtubeConfig = config.find((site) => site.domain === "youtube.com");
    const redirectConfig = youtubeConfig?.selectors?.find(
      (selector) => selector.name === "redirect home to subscriptions"
    );

    if (redirectConfig?.selected) {
      chrome.tabs.update(details.tabId, {
        url: "https://www.youtube.com/feed/subscriptions",
      }, () => {
        // The tab may have closed while storage was being read.
        void chrome.runtime.lastError;
      });
    }
  });
}

chrome.webNavigation.onCompleted.addListener(redirectYouTubeHome, {
  url: youtubeHomeHosts.map((hostEquals) => ({ hostEquals, pathEquals: "/" })),
});

// Content scripts run in isolated worlds, so patching the page's History API
// there does not observe SPA navigation. Forward the browser's reliable event.
chrome.webNavigation.onHistoryStateUpdated.addListener((details) => {
  if (details.frameId !== 0) return;

  const hostname = new URL(details.url).hostname;
  const isSupportedSite =
    matchesHostname(hostname, "youtube.com") ||
    matchesHostname(hostname, "x.com") ||
    matchesHostname(hostname, "twitter.com");
  if (!isSupportedSite) return;

  chrome.tabs.sendMessage(
    details.tabId,
    { type: "social-feed-blocker:navigation", url: details.url },
    () => {
      // A tab can navigate before its content script is ready.
      void chrome.runtime.lastError;
    }
  );
}, {
  url: [
    { hostSuffix: "youtube.com" },
    { hostSuffix: "x.com" },
    { hostSuffix: "twitter.com" },
  ],
});

chrome.alarms.get(configRefreshAlarm, (alarm) => {
  if (!alarm) {
    chrome.alarms.create(configRefreshAlarm, {
      periodInMinutes: configRefreshIntervalMinutes,
    });
  }
});

initializeConfig();
syncPauseAlarm().catch((error) => {
  console.error("Failed to synchronize pause alarm:", error);
});
