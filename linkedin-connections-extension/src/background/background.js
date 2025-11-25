/**
 * LinkedIn Acquaintances Tracker - Background Service Worker
 * Handles extension lifecycle and messaging between components
 */

const STORAGE_KEY = 'linkedin_acquaintances';

// Initialize extension on install
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('[LinkedIn Acquaintances Tracker] Extension installed');

    // Initialize storage with empty acquaintances object
    chrome.storage.sync.get([STORAGE_KEY], (result) => {
      if (!result[STORAGE_KEY]) {
        chrome.storage.sync.set({ [STORAGE_KEY]: {} });
      }
    });
  }
});

// Handle messages from content scripts and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'GET_ACQUAINTANCES':
      chrome.storage.sync.get([STORAGE_KEY], (result) => {
        sendResponse({ acquaintances: result[STORAGE_KEY] || {} });
      });
      return true; // Will respond asynchronously

    case 'GET_COUNT':
      chrome.storage.sync.get([STORAGE_KEY], (result) => {
        const count = Object.keys(result[STORAGE_KEY] || {}).length;
        sendResponse({ count });
      });
      return true;

    case 'TOGGLE_ACQUAINTANCE':
      handleToggle(message.profileId, message.data).then(sendResponse);
      return true;

    case 'EXPORT_DATA':
      chrome.storage.sync.get([STORAGE_KEY], (result) => {
        sendResponse({ data: JSON.stringify(result[STORAGE_KEY] || {}, null, 2) });
      });
      return true;

    case 'IMPORT_DATA':
      handleImport(message.data, message.merge).then(sendResponse);
      return true;

    default:
      console.log('[LinkedIn Acquaintances Tracker] Unknown message type:', message.type);
  }
});

async function handleToggle(profileId, data = {}) {
  return new Promise((resolve) => {
    chrome.storage.sync.get([STORAGE_KEY], (result) => {
      const acquaintances = result[STORAGE_KEY] || {};

      if (acquaintances[profileId]) {
        // Remove
        delete acquaintances[profileId];
        chrome.storage.sync.set({ [STORAGE_KEY]: acquaintances }, () => {
          resolve({ success: true, isAcquaintance: false });
        });
      } else {
        // Add
        acquaintances[profileId] = {
          profileId,
          addedAt: new Date().toISOString(),
          ...data
        };
        chrome.storage.sync.set({ [STORAGE_KEY]: acquaintances }, () => {
          resolve({ success: true, isAcquaintance: true });
        });
      }
    });
  });
}

async function handleImport(jsonData, merge = true) {
  return new Promise((resolve) => {
    try {
      const importedData = JSON.parse(jsonData);

      if (merge) {
        chrome.storage.sync.get([STORAGE_KEY], (result) => {
          const existing = result[STORAGE_KEY] || {};
          const merged = { ...existing, ...importedData };
          chrome.storage.sync.set({ [STORAGE_KEY]: merged }, () => {
            resolve({ success: true, count: Object.keys(merged).length });
          });
        });
      } else {
        chrome.storage.sync.set({ [STORAGE_KEY]: importedData }, () => {
          resolve({ success: true, count: Object.keys(importedData).length });
        });
      }
    } catch (error) {
      resolve({ success: false, error: error.message });
    }
  });
}

// Update badge with count
function updateBadge() {
  chrome.storage.sync.get([STORAGE_KEY], (result) => {
    const count = Object.keys(result[STORAGE_KEY] || {}).length;
    if (count > 0) {
      chrome.action.setBadgeText({ text: count.toString() });
      chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
    } else {
      chrome.action.setBadgeText({ text: '' });
    }
  });
}

// Listen for storage changes to update badge
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'sync' && changes[STORAGE_KEY]) {
    updateBadge();
  }
});

// Initial badge update
updateBadge();
