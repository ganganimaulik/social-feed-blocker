const blockerStyleId = "feed-blocker";
let styleRetryTimer = null;

function matchesDomain(hostname, domain) {
  const normalizedHostname = hostname.toLowerCase().replace(/\.$/, "");
  const normalizedDomain = domain.toLowerCase().replace(/\.$/, "");

  return normalizedHostname === normalizedDomain ||
    normalizedHostname.endsWith(`.${normalizedDomain}`);
}

function scheduleStyleRetry() {
  if (styleRetryTimer !== null) return;

  styleRetryTimer = setTimeout(() => {
    styleRetryTimer = null;
    updateBlocking();
  }, 10);
}

function isFollowingRedirectEnabled(website) {
  return website?.selectors?.some(
    (rule) => rule.name === "redirect home to following" && rule.selected === true
  );
}

function getBlockingSelector(website, rule) {
  if (website.name !== "twitter" || rule.name !== "home page feed") {
    return rule.selector;
  }

  if (!isFollowingRedirectEnabled(website)) return null;

  // Both tabs share one timeline. Only hide it while For you is selected.
  // x-redirect.js marks that tab so Following and pinned lists stay visible.
  return `:root:has([data-sfb-for-you][aria-selected="true"]) :is(${rule.selector})`;
}

function updateBlockerStyle(config, pausedTill) {
  const hostname = document.location.hostname;
  const website = Array.isArray(config)
    ? config.find((item) => matchesDomain(hostname, item.domain))
    : null;
  const isPaused = (Number(pausedTill) || 0) > Date.now();
  const selectors = !isPaused && website
    ? website.selectors
      .filter((selector) => selector.selected && typeof selector.selector === "string")
      .map((selector) => getBlockingSelector(website, selector))
      .filter(Boolean)
    : [];
  let styleEl = document.querySelector(`style#${blockerStyleId}`);

  if (selectors.length === 0) {
    styleEl?.remove();
    return;
  }

  if (!styleEl) {
    const parent = document.head || document.documentElement;
    if (!parent) {
      // At document_start the root can briefly be unavailable. Retry quickly
      // instead of waiting for body and flashing the feed on every page load.
      scheduleStyleRetry();
      return;
    }

    styleEl = document.createElement("style");
    styleEl.id = blockerStyleId;
    parent.appendChild(styleEl);
  }

  const property = ["linkedin", "twitter", "facebook"].includes(website.name)
    ? "visibility: hidden"
    : "display: none";
  // Separate rules prevent one stale/invalid selector from disabling every
  // other rule for the site.
  styleEl.textContent = selectors
    .map((selector) => `${selector} { ${property} !important; }`)
    .join("\n");
}

// CSS and the optional redirect script share one deadline per tab.
const blockingListeners = [updateBlockerStyle];
let blockingState;
let pauseExpiryTimer = null;
let readVersion = 0;

function onBlockingChange(listener) {
  blockingListeners.push(listener);
  if (blockingState) listener(blockingState.config, blockingState.pausedTill);
}

function updateBlocking() {
  const version = ++readVersion;
  chrome.storage.local.get(["config", "pausedTill"], ({ config, pausedTill }) => {
    if (version !== readVersion) return;

    // Re-read both settings at expiry in case the pause was extended or the
    // selection changed. The worker alarm can arrive later than the deadline.
    clearTimeout(pauseExpiryTimer);
    const remaining = Number(pausedTill) - Date.now();
    pauseExpiryTimer = remaining > 0 ? setTimeout(updateBlocking, remaining) : null;
    blockingState = { config, pausedTill };
    for (const listener of blockingListeners) listener(config, pausedTill);
  });
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && (changes.config || changes.pausedTill)) {
    updateBlocking();
  }
});

// A frozen tab may have missed both the timeout and storage notifications.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && pauseExpiryTimer !== null) updateBlocking();
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) updateBlocking();
});

updateBlocking();
