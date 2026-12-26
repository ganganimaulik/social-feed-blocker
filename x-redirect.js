let redirectEnabled = false;
let pausedTill = 0;
let redirectInterval = null;
let attempts = 0;
const maxAttempts = 100;

function updateRedirectConfig(config) {
  const twitterConfig = Array.isArray(config)
    ? config.find((site) => site.domain === "x.com")
    : null;
  redirectEnabled = isFollowingRedirectEnabled(twitterConfig);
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

function findHomeTabs() {
  const tabList = document.querySelector('[role="tablist"]');
  if (!tabList) return null;

  const tabs = Array.from(tabList.querySelectorAll('[role="tab"]'));
  if (tabs.length < 2) return null;

  const namedTab = (name) => tabs.find((tab) => tab.textContent.trim().toLowerCase() === name);
  const following = namedTab("following") || tabs[1];
  const forYou = namedTab("for you") || tabs.find((tab) => tab !== following);
  return { following, forYou };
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

  const tabs = findHomeTabs();
  if (!tabs) return;

  clearRedirectInterval();
  tabs.forYou.setAttribute("data-sfb-for-you", "");
  if (tabs.following.getAttribute("aria-selected") === "true") return;

  // Hide the For You timeline during the transition to prevent flicker.
  const styleEl = document.createElement("style");
  styleEl.id = "x-following-redirect-transition";
  styleEl.textContent = 'div[aria-label="Timeline: Your Home Timeline"] { opacity: 0 !important; }';
  document.documentElement.appendChild(styleEl);

  tabs.following.click();

  setTimeout(() => styleEl.remove(), 500);
}

function handleUrlChange() {
  if (!shouldRedirect() || !isHomePage()) {
    clearRedirectInterval();
    document.getElementById("x-following-redirect-transition")?.remove();
    return;
  }

  attempts = 0;
  if (redirectInterval === null) {
    redirectInterval = setInterval(tryClickFollowingTab, 100);
  }
  tryClickFollowingTab();
}

onBlockingChange((config, deadline) => {
  pausedTill = Number(deadline) || 0;
  updateRedirectConfig(config);
  handleUrlChange();
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "social-feed-blocker:navigation") {
    handleUrlChange();
  }
});

window.addEventListener("popstate", handleUrlChange);
