/**
 * LinkedIn Acquaintances Tracker - Popup Script
 */

const STORAGE_KEY = 'linkedin_acquaintances';

// DOM Elements
const countEl = document.getElementById('count');
const filterInput = document.getElementById('filter-input');
const acquaintanceList = document.getElementById('acquaintance-list');
const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');
const searchResults = document.getElementById('search-results');
const exportBtn = document.getElementById('export-btn');
const importBtn = document.getElementById('import-btn');
const importFile = document.getElementById('import-file');
const mergeImport = document.getElementById('merge-import');
const clearBtn = document.getElementById('clear-btn');
const tabs = document.querySelectorAll('.tab');
const tabContents = document.querySelectorAll('.tab-content');

// State
let acquaintances = {};

// Initialize
document.addEventListener('DOMContentLoaded', init);

async function init() {
  await loadAcquaintances();
  setupEventListeners();
  renderList();
}

async function loadAcquaintances() {
  return new Promise((resolve) => {
    chrome.storage.sync.get([STORAGE_KEY], (result) => {
      acquaintances = result[STORAGE_KEY] || {};
      updateCount();
      resolve();
    });
  });
}

function setupEventListeners() {
  // Tab switching
  tabs.forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  // Filter input
  filterInput.addEventListener('input', () => {
    renderList(filterInput.value);
  });

  // Search
  searchBtn.addEventListener('click', performSearch);
  searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') performSearch();
  });

  // Export
  exportBtn.addEventListener('click', exportData);

  // Import
  importBtn.addEventListener('click', () => importFile.click());
  importFile.addEventListener('change', importData);

  // Clear
  clearBtn.addEventListener('click', clearData);

  // Listen for storage changes
  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'sync' && changes[STORAGE_KEY]) {
      acquaintances = changes[STORAGE_KEY].newValue || {};
      updateCount();
      renderList(filterInput.value);
    }
  });
}

function switchTab(tabId) {
  tabs.forEach(t => t.classList.remove('active'));
  tabContents.forEach(c => c.classList.remove('active'));

  document.querySelector(`[data-tab="${tabId}"]`).classList.add('active');
  document.getElementById(`tab-${tabId}`).classList.add('active');
}

function updateCount() {
  const count = Object.keys(acquaintances).length;
  countEl.textContent = count;
}

function renderList(filter = '') {
  const items = Object.values(acquaintances);

  if (items.length === 0) {
    acquaintanceList.innerHTML = '<p class="empty-state">No acquaintances yet. Visit LinkedIn and mark connections you know in person.</p>';
    return;
  }

  // Filter items
  const filteredItems = filter
    ? items.filter(a => a.name && a.name.toLowerCase().includes(filter.toLowerCase()))
    : items;

  if (filteredItems.length === 0) {
    acquaintanceList.innerHTML = '<p class="empty-state">No acquaintances match your filter.</p>';
    return;
  }

  // Sort by name
  filteredItems.sort((a, b) => {
    const nameA = (a.name || a.profileId).toLowerCase();
    const nameB = (b.name || b.profileId).toLowerCase();
    return nameA.localeCompare(nameB);
  });

  acquaintanceList.innerHTML = filteredItems.map(a => `
    <div class="acquaintance-item" data-id="${a.profileId}">
      <div class="acquaintance-info">
        <a href="https://www.linkedin.com/in/${a.profileId}" target="_blank" class="acquaintance-name">
          ${escapeHtml(a.name || a.profileId)}
        </a>
        ${a.note ? `<div class="acquaintance-note">${escapeHtml(a.note)}</div>` : ''}
        <div class="acquaintance-date">Added ${formatDate(a.addedAt)}</div>
      </div>
      <div class="acquaintance-actions">
        <button class="action-btn view" title="View on LinkedIn" data-action="view" data-id="${a.profileId}">
          &#128279;
        </button>
        <button class="action-btn delete" title="Remove" data-action="delete" data-id="${a.profileId}">
          &#10005;
        </button>
      </div>
    </div>
  `).join('');

  // Add event listeners
  acquaintanceList.querySelectorAll('.action-btn').forEach(btn => {
    btn.addEventListener('click', handleAction);
  });
}

function handleAction(e) {
  const action = e.currentTarget.dataset.action;
  const profileId = e.currentTarget.dataset.id;

  switch (action) {
    case 'view':
      chrome.tabs.create({ url: `https://www.linkedin.com/in/${profileId}` });
      break;
    case 'delete':
      removeAcquaintance(profileId);
      break;
  }
}

async function removeAcquaintance(profileId) {
  delete acquaintances[profileId];
  await new Promise(resolve => {
    chrome.storage.sync.set({ [STORAGE_KEY]: acquaintances }, resolve);
  });
  showToast('Acquaintance removed');
}

function performSearch() {
  const query = searchInput.value.trim().toLowerCase();

  if (!query) {
    searchResults.innerHTML = '<p class="helper-text">Enter a name to search</p>';
    return;
  }

  const results = Object.values(acquaintances).filter(a =>
    a.name && a.name.toLowerCase().includes(query)
  );

  if (results.length === 0) {
    searchResults.innerHTML = '<p class="helper-text">No acquaintances found matching your search</p>';
    return;
  }

  searchResults.innerHTML = results.map(a => `
    <div class="acquaintance-item">
      <div class="acquaintance-info">
        <a href="https://www.linkedin.com/in/${a.profileId}" target="_blank" class="acquaintance-name">
          ${escapeHtml(a.name || a.profileId)}
        </a>
        ${a.note ? `<div class="acquaintance-note">${escapeHtml(a.note)}</div>` : ''}
      </div>
      <button class="action-btn view" onclick="chrome.tabs.create({ url: 'https://www.linkedin.com/in/${a.profileId}' })">
        &#128279;
      </button>
    </div>
  `).join('');
}

async function exportData() {
  const data = JSON.stringify(acquaintances, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `linkedin-acquaintances-${new Date().toISOString().split('T')[0]}.json`;
  a.click();

  URL.revokeObjectURL(url);
  showToast('Data exported successfully', 'success');
}

async function importData(e) {
  const file = e.target.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    const data = JSON.parse(text);

    // Validate data structure
    if (typeof data !== 'object') {
      throw new Error('Invalid data format');
    }

    if (mergeImport.checked) {
      acquaintances = { ...acquaintances, ...data };
    } else {
      acquaintances = data;
    }

    await new Promise(resolve => {
      chrome.storage.sync.set({ [STORAGE_KEY]: acquaintances }, resolve);
    });

    showToast(`Imported ${Object.keys(data).length} acquaintances`, 'success');
    renderList();
  } catch (error) {
    showToast('Failed to import: ' + error.message, 'error');
  }

  // Reset file input
  e.target.value = '';
}

async function clearData() {
  if (!confirm('Are you sure you want to delete all acquaintance data? This cannot be undone.')) {
    return;
  }

  acquaintances = {};
  await new Promise(resolve => {
    chrome.storage.sync.set({ [STORAGE_KEY]: acquaintances }, resolve);
  });

  showToast('All data cleared', 'success');
  renderList();
}

// Utilities
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatDate(dateString) {
  if (!dateString) return 'unknown';
  const date = new Date(dateString);
  const now = new Date();
  const diff = now - date;

  // Less than a day
  if (diff < 86400000) {
    return 'today';
  }

  // Less than a week
  if (diff < 604800000) {
    const days = Math.floor(diff / 86400000);
    return `${days} day${days > 1 ? 's' : ''} ago`;
  }

  // Format as date
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
  });
}

function showToast(message, type = '') {
  // Remove existing toast
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  // Show toast
  setTimeout(() => toast.classList.add('show'), 10);

  // Hide and remove
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 2000);
}
