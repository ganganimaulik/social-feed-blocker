let redirectEnabled = false;
let pausedTill = 0;
let redirectInterval = null;
let attempts = 0;
const maxAttempts = 100;

function updateRedirectConfig(config) {
  const twitterConfig = Array.isArray(config)
    ? config.find((site) => site.domain === "x.com")
    : null;
  const redirectConfig = twitterConfig?.selectors?.find(
    (selector) => selector.name === "redirect home to following"
  );
  redirectEnabled = redirectConfig?.selected === true;
}

function shouldRedirect() {
  return redirectEnabled && pausedTill <= Date.now();
}

function isHomePage() {
  const path = window.location.pathname;
  return path === "/" || path === "/home" || path === "";
}

function clearRedirectInterval() {
  if (redirectInterval !== null) {
    clearInterval(redirectInterval);
    redirectInterval = null;
  }
}

function findFollowingTab() {
  const tabList = document.querySelector('[role="tablist"]');
  if (!tabList) return null;

  const tabs = tabList.querySelectorAll('[role="tab"]');
  if (tabs.length < 2) return null;

  for (const tab of tabs) {
    if (tab.textContent?.trim().toLowerCase() === "following") {
      return tab;
    }
  }

  return tabs[1];
}

function tryClickFollowingTab() {
  if (!shouldRedirect() || !isHomePage()) {
    clearRedirectInterval();
    return;
  }

  attempts++;
  if (attempts > maxAttempts) {
    clearRedirectInterval();
    return;
  }

  const tab = findFollowingTab();
  if (!tab) return;

  clearRedirectInterval();
  if (tab.getAttribute("aria-selected") === "true") return;

  // Hide the For You timeline during the transition to prevent flicker.
  const styleEl = document.createElement("style");
  styleEl.id = "x-following-redirect-transition";
  styleEl.textContent = 'div[aria-label="Timeline: Your Home Timeline"] { opacity: 0 !important; }';
  document.documentElement.appendChild(styleEl);

  tab.click();

  setTimeout(() => styleEl.remove(), 500);
}

function handleUrlChange() {
  if (!shouldRedirect() || !isHomePage()) {
    clearRedirectInterval();
    return;
  }

  attempts = 0;
  if (redirectInterval === null) {
    redirectInterval = setInterval(tryClickFollowingTab, 100);
  }
  tryClickFollowingTab();
}

chrome.storage.local.get(["config", "pausedTill"], (store) => {
  pausedTill = Number(store.pausedTill) || 0;
  updateRedirectConfig(store.config);
  handleUrlChange();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;

  let shouldUpdate = false;
  if (changes.config) {
    updateRedirectConfig(changes.config.newValue);
    shouldUpdate = true;
  }
  if (changes.pausedTill) {
    pausedTill = Number(changes.pausedTill.newValue) || 0;
    shouldUpdate = true;
  }

  if (shouldUpdate) handleUrlChange();
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "social-feed-blocker:navigation") {
    handleUrlChange();
  }
});

window.addEventListener("popstate", handleUrlChange);
