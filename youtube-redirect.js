let redirectEnabled = false;
let pausedTill = 0;

function updateRedirectConfig(config) {
  const youtubeConfig = Array.isArray(config)
    ? config.find((site) => site.domain === "youtube.com")
    : null;
  const redirectConfig = youtubeConfig?.selectors?.find(
    (selector) => selector.name === "redirect home to subscriptions"
  );
  redirectEnabled = redirectConfig?.selected === true;
}

function shouldRedirect() {
  return redirectEnabled && pausedTill <= Date.now();
}

function handleUrlChange() {
  if (!shouldRedirect()) return;

  if (location.pathname === "/" || location.pathname === "") {
    window.location.href = "https://www.youtube.com/feed/subscriptions";
  }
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

function handleHomeButtonClicks(event) {
  if (!shouldRedirect()) return;

  const clickedElement = event.target?.closest?.('a[href="/"]');
  if (!clickedElement) return;

  event.preventDefault();
  event.stopPropagation();
  window.location.href = "https://www.youtube.com/feed/subscriptions";
}

function initializeHomeClickHandler() {
  document.body?.addEventListener("click", handleHomeButtonClicks, true);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeHomeClickHandler, { once: true });
} else {
  initializeHomeClickHandler();
}
