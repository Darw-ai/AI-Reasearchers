/**
 * LinkedIn Acquaintances Tracker - Content Script
 * Handles UI injection and interaction on LinkedIn pages
 */

(function() {
  'use strict';

  // Debounce utility
  function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

  // Extract profile ID from URL or element
  function extractProfileId(url) {
    if (!url) return null;
    const match = url.match(/\/in\/([^/?]+)/);
    return match ? match[1] : null;
  }

  // Extract company ID from URL
  function extractCompanyId(url) {
    if (!url) return null;
    const match = url.match(/\/company\/([^/?]+)/);
    return match ? match[1] : null;
  }

  // Get current page type
  function getPageType() {
    const path = window.location.pathname;
    if (path.includes('/mynetwork/invite-connect/connections')) {
      return 'connections-list';
    } else if (path.match(/\/in\/[^/]+/)) {
      return 'profile';
    } else if (path.match(/\/company\/[^/]+/)) {
      return 'company';
    } else if (path.includes('/search/results/people')) {
      return 'search-people';
    }
    return 'other';
  }

  /**
   * ConnectionsList Handler
   * Adds acquaintance indicators to the connections list page
   */
  const ConnectionsListHandler = {
    processedCards: new Set(),

    async init() {
      await this.processConnectionCards();
      this.observeNewCards();
    },

    async processConnectionCards() {
      // LinkedIn connections list uses different selectors depending on the view
      const cards = document.querySelectorAll([
        '.mn-connection-card',
        '[data-view-name="connections-list-item"]',
        '.scaffold-finite-scroll__content > li',
        '.reusable-search__result-container'
      ].join(', '));

      for (const card of cards) {
        await this.processCard(card);
      }
    },

    async processCard(card) {
      // Skip if already processed
      if (card.dataset.acquaintanceProcessed) return;
      card.dataset.acquaintanceProcessed = 'true';

      // Find profile link
      const profileLink = card.querySelector('a[href*="/in/"]');
      if (!profileLink) return;

      const profileId = extractProfileId(profileLink.href);
      if (!profileId) return;

      // Get name
      const nameElement = card.querySelector([
        '.mn-connection-card__name',
        '.entity-result__title-text a span[aria-hidden="true"]',
        '.entity-result__title-text',
        'span.t-bold'
      ].join(', '));
      const name = nameElement ? nameElement.textContent.trim() : '';

      // Check if acquaintance
      const isAcquaintance = await AcquaintanceStorage.isAcquaintance(profileId);

      // Add indicator and toggle button
      this.addIndicator(card, profileId, name, isAcquaintance);
    },

    addIndicator(card, profileId, name, isAcquaintance) {
      // Remove existing indicator if any
      const existing = card.querySelector('.lat-acquaintance-indicator');
      if (existing) existing.remove();

      // Create indicator container
      const indicator = document.createElement('div');
      indicator.className = 'lat-acquaintance-indicator';
      indicator.dataset.profileId = profileId;

      // Create badge
      const badge = document.createElement('span');
      badge.className = `lat-badge ${isAcquaintance ? 'lat-badge--acquaintance' : 'lat-badge--unknown'}`;
      badge.textContent = isAcquaintance ? 'Know in Person' : '';
      badge.title = isAcquaintance ? 'You know this person' : 'Unknown connection';

      // Create toggle button
      const toggleBtn = document.createElement('button');
      toggleBtn.className = 'lat-toggle-btn';
      toggleBtn.textContent = isAcquaintance ? 'Remove' : 'Mark Known';
      toggleBtn.title = isAcquaintance ? 'Remove from acquaintances' : 'Mark as someone you know in person';
      toggleBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const newStatus = await AcquaintanceStorage.toggle(profileId, { name });
        this.updateIndicator(card, newStatus);
      });

      indicator.appendChild(badge);
      indicator.appendChild(toggleBtn);

      // Insert indicator
      const insertTarget = card.querySelector([
        '.mn-connection-card__details',
        '.entity-result__primary-subtitle',
        '.linked-area'
      ].join(', '));

      if (insertTarget) {
        insertTarget.parentNode.insertBefore(indicator, insertTarget.nextSibling);
      } else {
        card.appendChild(indicator);
      }
    },

    updateIndicator(card, isAcquaintance) {
      const badge = card.querySelector('.lat-badge');
      const toggleBtn = card.querySelector('.lat-toggle-btn');

      if (badge) {
        badge.className = `lat-badge ${isAcquaintance ? 'lat-badge--acquaintance' : 'lat-badge--unknown'}`;
        badge.textContent = isAcquaintance ? 'Know in Person' : '';
        badge.title = isAcquaintance ? 'You know this person' : 'Unknown connection';
      }

      if (toggleBtn) {
        toggleBtn.textContent = isAcquaintance ? 'Remove' : 'Mark Known';
        toggleBtn.title = isAcquaintance ? 'Remove from acquaintances' : 'Mark as someone you know in person';
      }
    },

    observeNewCards() {
      const observer = new MutationObserver(debounce(() => {
        this.processConnectionCards();
      }, 300));

      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
    }
  };

  /**
   * ProfilePage Handler
   * Shows acquaintance indicator and finds mutual acquaintances
   */
  const ProfilePageHandler = {
    async init() {
      await this.addProfileIndicator();
      await this.findMutualAcquaintances();
      this.observeProfileChanges();
    },

    async addProfileIndicator() {
      const profileId = extractProfileId(window.location.pathname);
      if (!profileId) return;

      // Remove existing indicator
      const existing = document.querySelector('.lat-profile-indicator');
      if (existing) existing.remove();

      const isAcquaintance = await AcquaintanceStorage.isAcquaintance(profileId);
      const acquaintanceData = await AcquaintanceStorage.get(profileId);

      // Find name
      const nameElement = document.querySelector([
        '.text-heading-xlarge',
        'h1.inline.t-24',
        '.pv-top-card--list li:first-child'
      ].join(', '));
      const name = nameElement ? nameElement.textContent.trim() : '';

      // Create indicator
      const indicator = document.createElement('div');
      indicator.className = 'lat-profile-indicator';

      const badge = document.createElement('span');
      badge.className = `lat-badge lat-badge--large ${isAcquaintance ? 'lat-badge--acquaintance' : 'lat-badge--unknown'}`;
      badge.innerHTML = isAcquaintance
        ? '<span class="lat-icon">&#10004;</span> You know this person'
        : '<span class="lat-icon">&#9675;</span> Unknown connection';

      const toggleBtn = document.createElement('button');
      toggleBtn.className = 'lat-toggle-btn lat-toggle-btn--large';
      toggleBtn.textContent = isAcquaintance ? 'Remove from Known' : 'Mark as Known';
      toggleBtn.addEventListener('click', async () => {
        const newStatus = await AcquaintanceStorage.toggle(profileId, { name });
        this.updateProfileIndicator(newStatus);
      });

      // Add note input if acquaintance
      const noteContainer = document.createElement('div');
      noteContainer.className = 'lat-note-container';

      if (isAcquaintance) {
        const noteInput = document.createElement('input');
        noteInput.type = 'text';
        noteInput.className = 'lat-note-input';
        noteInput.placeholder = 'Add a note (e.g., how you met)...';
        noteInput.value = acquaintanceData?.note || '';
        noteInput.addEventListener('change', async (e) => {
          await AcquaintanceStorage.update(profileId, { note: e.target.value });
        });
        noteContainer.appendChild(noteInput);
      }

      indicator.appendChild(badge);
      indicator.appendChild(toggleBtn);
      indicator.appendChild(noteContainer);

      // Insert after the name/title section
      const insertTarget = document.querySelector([
        '.pv-top-card',
        '.scaffold-layout__main'
      ].join(', '));

      if (insertTarget) {
        insertTarget.insertBefore(indicator, insertTarget.firstChild);
      }
    },

    updateProfileIndicator(isAcquaintance) {
      const indicator = document.querySelector('.lat-profile-indicator');
      if (!indicator) return;

      const badge = indicator.querySelector('.lat-badge');
      const toggleBtn = indicator.querySelector('.lat-toggle-btn');

      if (badge) {
        badge.className = `lat-badge lat-badge--large ${isAcquaintance ? 'lat-badge--acquaintance' : 'lat-badge--unknown'}`;
        badge.innerHTML = isAcquaintance
          ? '<span class="lat-icon">&#10004;</span> You know this person'
          : '<span class="lat-icon">&#9675;</span> Unknown connection';
      }

      if (toggleBtn) {
        toggleBtn.textContent = isAcquaintance ? 'Remove from Known' : 'Mark as Known';
      }

      // Refresh the note container
      this.addProfileIndicator();
    },

    async findMutualAcquaintances() {
      // Remove existing panel
      const existingPanel = document.querySelector('.lat-mutual-panel');
      if (existingPanel) existingPanel.remove();

      const profileId = extractProfileId(window.location.pathname);
      if (!profileId) return;

      // Get all acquaintances
      const acquaintances = await AcquaintanceStorage.getAll();
      const acquaintanceIds = Object.keys(acquaintances);

      if (acquaintanceIds.length === 0) return;

      // Find mutual connections section
      const mutualSection = document.querySelector([
        '.pv-top-card--list-bullet',
        '[href*="shared-connections"]',
        '.pv-top-card__links-container'
      ].join(', '));

      // Create mutual acquaintances panel
      const panel = document.createElement('div');
      panel.className = 'lat-mutual-panel';

      const title = document.createElement('h3');
      title.className = 'lat-mutual-title';
      title.innerHTML = '<span class="lat-icon">&#128101;</span> Acquaintances Connected to This Person';

      const list = document.createElement('div');
      list.className = 'lat-mutual-list';
      list.innerHTML = '<p class="lat-loading">Checking mutual connections...</p>';

      panel.appendChild(title);
      panel.appendChild(list);

      // Insert panel
      const insertTarget = document.querySelector('.pv-top-card');
      if (insertTarget) {
        insertTarget.parentNode.insertBefore(panel, insertTarget.nextSibling);
      }

      // Try to find mutual connections from the page
      await this.scanForMutualAcquaintances(list, acquaintances);
    },

    async scanForMutualAcquaintances(listElement, acquaintances) {
      // Look for mutual connections link/section
      const mutualLinks = document.querySelectorAll('a[href*="shared-connections"], a[href*="mutual"]');
      const foundAcquaintances = [];

      // Scan visible mutual connection names if any are shown
      const mutualNames = document.querySelectorAll([
        '.pv-common-entity__name',
        '.pv-browsemap-section__member-name'
      ].join(', '));

      for (const nameEl of mutualNames) {
        const link = nameEl.closest('a');
        if (link) {
          const mutualProfileId = extractProfileId(link.href);
          if (mutualProfileId && acquaintances[mutualProfileId]) {
            foundAcquaintances.push({
              profileId: mutualProfileId,
              name: acquaintances[mutualProfileId].name || nameEl.textContent.trim(),
              profileUrl: link.href
            });
          }
        }
      }

      // Also check if any acquaintances appear in the highlighted connections
      const highlightedConnections = document.querySelectorAll('.pv-top-card__link-text');
      for (const conn of highlightedConnections) {
        const name = conn.textContent.trim();
        for (const [id, data] of Object.entries(acquaintances)) {
          if (data.name && data.name.toLowerCase() === name.toLowerCase()) {
            if (!foundAcquaintances.find(a => a.profileId === id)) {
              foundAcquaintances.push({
                profileId: id,
                name: data.name,
                profileUrl: `https://www.linkedin.com/in/${id}`
              });
            }
          }
        }
      }

      // Update the list
      if (foundAcquaintances.length > 0) {
        listElement.innerHTML = foundAcquaintances.map(a => `
          <a href="${a.profileUrl}" class="lat-mutual-item" target="_blank">
            <span class="lat-mutual-name">${a.name}</span>
            <span class="lat-badge lat-badge--acquaintance lat-badge--small">Know in Person</span>
          </a>
        `).join('');
      } else {
        listElement.innerHTML = `
          <p class="lat-no-mutual">
            No acquaintances found among visible mutual connections.
            <br><small>Visit the "mutual connections" page to scan more connections.</small>
          </p>
        `;
      }

      // Add count of total acquaintances for reference
      const count = Object.keys(acquaintances).length;
      const countInfo = document.createElement('p');
      countInfo.className = 'lat-acquaintance-count';
      countInfo.textContent = `You have ${count} people marked as acquaintances`;
      listElement.appendChild(countInfo);
    },

    observeProfileChanges() {
      // Re-run when navigating between profiles (SPA)
      let lastPath = window.location.pathname;

      const observer = new MutationObserver(debounce(() => {
        if (window.location.pathname !== lastPath) {
          lastPath = window.location.pathname;
          if (getPageType() === 'profile') {
            this.addProfileIndicator();
            this.findMutualAcquaintances();
          }
        }
      }, 500));

      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
    }
  };

  /**
   * CompanyPage Handler
   * Finds acquaintances who work at or are connected to a company
   */
  const CompanyPageHandler = {
    async init() {
      await this.findAcquaintancesAtCompany();
      this.observeChanges();
    },

    async findAcquaintancesAtCompany() {
      // Remove existing panel
      const existingPanel = document.querySelector('.lat-company-panel');
      if (existingPanel) existingPanel.remove();

      const companyId = extractCompanyId(window.location.pathname);
      if (!companyId) return;

      // Get company name
      const companyNameEl = document.querySelector([
        '.org-top-card-summary__title',
        '.organization-outlet h1'
      ].join(', '));
      const companyName = companyNameEl ? companyNameEl.textContent.trim() : '';

      const acquaintances = await AcquaintanceStorage.getAll();
      if (Object.keys(acquaintances).length === 0) return;

      // Create panel
      const panel = document.createElement('div');
      panel.className = 'lat-company-panel';

      const title = document.createElement('h3');
      title.className = 'lat-mutual-title';
      title.innerHTML = `<span class="lat-icon">&#128101;</span> Your Acquaintances at ${companyName || 'this company'}`;

      const list = document.createElement('div');
      list.className = 'lat-mutual-list';
      list.innerHTML = '<p class="lat-loading">Scanning for acquaintances...</p>';

      panel.appendChild(title);
      panel.appendChild(list);

      // Insert panel
      const insertTarget = document.querySelector('.org-top-card');
      if (insertTarget) {
        insertTarget.parentNode.insertBefore(panel, insertTarget.nextSibling);
      }

      // Scan for acquaintances (this would ideally query LinkedIn's API)
      await this.scanCompanyConnections(list, acquaintances, companyName);
    },

    async scanCompanyConnections(listElement, acquaintances, companyName) {
      // Look for people links on the company page
      const peopleLinks = document.querySelectorAll('a[href*="/in/"]');
      const foundAcquaintances = [];

      for (const link of peopleLinks) {
        const profileId = extractProfileId(link.href);
        if (profileId && acquaintances[profileId]) {
          if (!foundAcquaintances.find(a => a.profileId === profileId)) {
            foundAcquaintances.push({
              profileId,
              name: acquaintances[profileId].name || profileId,
              profileUrl: link.href
            });
          }
        }
      }

      if (foundAcquaintances.length > 0) {
        listElement.innerHTML = foundAcquaintances.map(a => `
          <a href="${a.profileUrl}" class="lat-mutual-item" target="_blank">
            <span class="lat-mutual-name">${a.name}</span>
            <span class="lat-badge lat-badge--acquaintance lat-badge--small">Know in Person</span>
          </a>
        `).join('');
      } else {
        listElement.innerHTML = `
          <p class="lat-no-mutual">
            No acquaintances found on this page.
            <br><small>Browse the company's "People" section to find more connections.</small>
          </p>
        `;
      }
    },

    observeChanges() {
      let lastPath = window.location.pathname;

      const observer = new MutationObserver(debounce(() => {
        if (window.location.pathname !== lastPath) {
          lastPath = window.location.pathname;
          if (getPageType() === 'company') {
            this.findAcquaintancesAtCompany();
          }
        }
      }, 500));

      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
    }
  };

  /**
   * SearchResults Handler
   * Adds indicators to search results
   */
  const SearchResultsHandler = {
    async init() {
      await this.processSearchResults();
      this.observeResults();
    },

    async processSearchResults() {
      const results = document.querySelectorAll('.reusable-search__result-container');

      for (const result of results) {
        if (result.dataset.acquaintanceProcessed) continue;
        result.dataset.acquaintanceProcessed = 'true';

        const link = result.querySelector('a[href*="/in/"]');
        if (!link) continue;

        const profileId = extractProfileId(link.href);
        if (!profileId) continue;

        const nameEl = result.querySelector('.entity-result__title-text span[aria-hidden="true"]');
        const name = nameEl ? nameEl.textContent.trim() : '';

        const isAcquaintance = await AcquaintanceStorage.isAcquaintance(profileId);

        if (isAcquaintance) {
          const badge = document.createElement('span');
          badge.className = 'lat-badge lat-badge--acquaintance lat-badge--inline';
          badge.textContent = 'Know in Person';

          const titleContainer = result.querySelector('.entity-result__title-text');
          if (titleContainer) {
            titleContainer.appendChild(badge);
          }
        }
      }
    },

    observeResults() {
      const observer = new MutationObserver(debounce(() => {
        this.processSearchResults();
      }, 300));

      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
    }
  };

  /**
   * Main initialization
   */
  async function init() {
    // Wait for page to be ready
    if (document.readyState !== 'complete') {
      window.addEventListener('load', init);
      return;
    }

    // Small delay to ensure LinkedIn's SPA has loaded
    await new Promise(resolve => setTimeout(resolve, 1000));

    const pageType = getPageType();
    console.log('[LinkedIn Acquaintances Tracker] Page type:', pageType);

    switch (pageType) {
      case 'connections-list':
        await ConnectionsListHandler.init();
        break;
      case 'profile':
        await ProfilePageHandler.init();
        break;
      case 'company':
        await CompanyPageHandler.init();
        break;
      case 'search-people':
        await SearchResultsHandler.init();
        break;
      default:
        // Still watch for profile links on other pages
        SearchResultsHandler.init();
    }

    // Listen for navigation (SPA)
    window.addEventListener('popstate', () => {
      setTimeout(init, 500);
    });
  }

  // Start
  init();
})();
