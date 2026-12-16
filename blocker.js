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

function updateBlockerStyle(config, pausedTill) {
  const hostname = document.location.hostname;
  const website = Array.isArray(config)
    ? config.find((item) => matchesDomain(hostname, item.domain))
    : null;
  const isPaused = (Number(pausedTill) || 0) > Date.now();
  const selectors = !isPaused && website
    ? website.selectors
      .filter((selector) => selector.selected && typeof selector.selector === "string")
      .map((selector) => selector.selector)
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

function updateBlocking() {
  chrome.storage.local.get(["config", "pausedTill"], ({ config, pausedTill }) => {
    updateBlockerStyle(config, pausedTill);
  });
}

updateBlocking();

// Apply initialization, setting changes, pause/start, and alarm-driven pause
// expiry to every open tab without requiring a reload.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && (changes.config || changes.pausedTill)) {
    updateBlocking();
  }
});
