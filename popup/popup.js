const configLockName = "social-feed-blocker-config";
const pauseLockName = "social-feed-blocker-pause";
const configContainer = document.getElementById("config");
let displayedPausedTill = 0;

function getStoredConfig() {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get("config", (result = {}) => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
      } else {
        resolve(result.config);
      }
    });
  });
}

function setStoredConfig(config) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set({ config }, () => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
      } else {
        resolve();
      }
    });
  });
}

function updateStoredConfig(update) {
  // Use the same origin-wide lock as background.js. Besides serializing rapid
  // popup changes, this prevents a remote refresh from overwriting them.
  return navigator.locks.request(configLockName, async () => {
    const config = await getStoredConfig();
    if (!Array.isArray(config) || config.length === 0) {
      throw new Error("Config is not loaded yet");
    }

    update(config);
    await setStoredConfig(config);
  });
}

async function restoreConfigUI() {
  try {
    renderConfig(await getStoredConfig());
  } catch (error) {
    console.error("Failed to restore settings UI:", error);
    renderConfig();
  }
}

async function handleConfigChange(event) {
  const checkbox = event.currentTarget;
  const configName = checkbox.value;
  const selected = checkbox.checked;

  try {
    await updateStoredConfig((config) => {
      const site = config.find((item) => item.name === configName);
      if (!site) throw new Error(`Unknown site: ${configName}`);

      site.selected = selected;
      site.selectors.forEach((selector) => {
        selector.selected = selected;
      });
    });
  } catch (error) {
    console.error("Failed to save site setting:", error);
    await restoreConfigUI();
  }
}

async function handleSelectorChange(event) {
  const checkbox = event.currentTarget;
  const value = checkbox.value;
  const selected = checkbox.checked;
  const separatorIndex = value.lastIndexOf("_");
  const socialNetworkName = value.slice(0, separatorIndex);
  const selectorIndex = Number(value.slice(separatorIndex + 1));

  try {
    await updateStoredConfig((config) => {
      const site = config.find((item) => item.name === socialNetworkName);
      const selector = site?.selectors?.[selectorIndex];
      if (!selector) throw new Error(`Unknown selector: ${value}`);

      selector.selected = selected;
      // Include index 0 and always derive the parent from all its children.
      site.selected = site.selectors.some((item) => item.selected);
    });
  } catch (error) {
    console.error("Failed to save selector setting:", error);
    await restoreConfigUI();
  }
}

// Keep the config names stable so existing preferences survive refreshes.
function selectorLabelText(site, selector) {
  if (site.name === "twitter") {
    if (selector.name === "home page feed") return "Hide For you when redirect is on";
    if (selector.name === "redirect home to following") return "Redirect Home to Following";
  }
  return selector.name;
}

function renderConfig(config) {
  configContainer.replaceChildren();

  if (!Array.isArray(config) || config.length === 0) {
    const loadingItem = document.createElement("li");
    loadingItem.textContent = "Loading settings…";
    configContainer.appendChild(loadingItem);
    return;
  }

  config.forEach((item) => {
    const configItem = document.createElement("li");
    const selectors = Array.isArray(item.selectors) ? item.selectors : [];

    const configCheckbox = document.createElement("input");
    configCheckbox.type = "checkbox";
    configCheckbox.value = item.name;
    configCheckbox.checked = selectors.some((selector) => selector.selected);
    configCheckbox.id = `config-checkbox-${item.name}`;
    configCheckbox.addEventListener("change", handleConfigChange);

    const configLabel = document.createElement("label");
    configLabel.textContent = item.name;
    configLabel.setAttribute("for", configCheckbox.id);

    configItem.appendChild(configCheckbox);
    configItem.appendChild(configLabel);

    const selectorList = document.createElement("ul");
    selectors.forEach((selector, index) => {
      const selectorItem = document.createElement("li");
      const value = `${item.name}_${index}`;
      const selectorCheckbox = document.createElement("input");
      selectorCheckbox.type = "checkbox";
      selectorCheckbox.value = value;
      selectorCheckbox.checked = selector.selected === true;
      selectorCheckbox.id = `selector-checkbox-${value}`;
      selectorCheckbox.addEventListener("change", handleSelectorChange);

      const selectorLabel = document.createElement("label");
      selectorLabel.textContent = selectorLabelText(item, selector);
      selectorLabel.setAttribute("for", selectorCheckbox.id);

      selectorItem.appendChild(selectorCheckbox);
      selectorItem.appendChild(selectorLabel);
      selectorList.appendChild(selectorItem);
    });

    configItem.appendChild(selectorList);
    configContainer.appendChild(configItem);
    configContainer.appendChild(document.createElement("hr"));
  });
}

getStoredConfig()
  .then(renderConfig)
  .catch((error) => {
    console.error("Failed to load settings:", error);
    renderConfig();
  });

// Refresh the UI when initialization, another popup, or a remote config update
// changes storage. Content scripts separately apply these changes to every tab.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;

  if (changes.config) renderConfig(changes.config.newValue);
  if (changes.pausedTill) {
    updateDisplayedPause(changes.pausedTill.newValue);
  }
});

function setPausedTill(pausedTill) {
  // Serialize with background alarm reconciliation so an old alarm/startup
  // snapshot cannot clear or overwrite this newer pause.
  return navigator.locks.request(pauseLockName, () => new Promise((resolve, reject) => {
    chrome.storage.local.set({ pausedTill }, () => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
      } else {
        resolve();
      }
    });
  }));
}

function getPausedTill() {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get("pausedTill", (result = {}) => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
      } else {
        resolve(Number(result.pausedTill) || 0);
      }
    });
  });
}

async function handlePauseClick(pauseTime) {
  const pausedTill = Date.now() + pauseTime * 60 * 1000;

  try {
    await setPausedTill(pausedTill);
    updateDisplayedPause(pausedTill);
  } catch (error) {
    console.error("Failed to pause:", error);
    await syncDisplayedPause();
  }
}

async function handleUnpauseClick() {
  try {
    await setPausedTill(0);
    updateDisplayedPause(0);
  } catch (error) {
    console.error("Failed to resume:", error);
    await syncDisplayedPause();
  }
}

const timeRemainingSection = document.getElementById("time-remaining-section");

function displayTimeRemaining(pausedTill) {
  const remainingTime = pausedTill - Date.now();
  const minutes = Math.floor(remainingTime / 60000);
  const seconds = Math.floor((remainingTime % 60000) / 1000);
  const timeRemainingElement = document.getElementById("time-remaining");

  if (remainingTime > 0) {
    timeRemainingSection.style.removeProperty("display");
    timeRemainingElement.textContent = `${minutes}m ${seconds}s remaining`;
  } else {
    timeRemainingSection.style.display = "none";
  }
}

function updateDisplayedPause(pausedTill) {
  displayedPausedTill = Number(pausedTill) || 0;
  displayTimeRemaining(displayedPausedTill);
}

async function syncDisplayedPause() {
  try {
    updateDisplayedPause(await getPausedTill());
  } catch (error) {
    console.error("Failed to load pause state:", error);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const pauseButtons = document.querySelectorAll(".pause-buttons button");
  pauseButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const pauseTime = parseInt(button.id.split("-")[1]);
      handlePauseClick(pauseTime);
    });
  });

  const unpauseBtn = document.getElementById("unpause-btn");
  unpauseBtn?.addEventListener("click", handleUnpauseClick);
  syncDisplayedPause();
});

// Update only the visible countdown; pause state itself arrives through the
// initial read and storage.onChanged rather than polling storage every second.
setInterval(() => displayTimeRemaining(displayedPausedTill), 1000);
