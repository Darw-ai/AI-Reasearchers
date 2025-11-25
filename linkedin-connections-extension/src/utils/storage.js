/**
 * Storage utility for managing acquaintance data
 * Stores data in Chrome's sync storage for cross-device access
 */

const AcquaintanceStorage = {
  STORAGE_KEY: 'linkedin_acquaintances',

  /**
   * Get all acquaintances from storage
   * @returns {Promise<Object>} Map of profileId -> acquaintance data
   */
  async getAll() {
    return new Promise((resolve) => {
      chrome.storage.sync.get([this.STORAGE_KEY], (result) => {
        resolve(result[this.STORAGE_KEY] || {});
      });
    });
  },

  /**
   * Check if a profile is marked as acquaintance
   * @param {string} profileId - LinkedIn profile ID or URL slug
   * @returns {Promise<boolean>}
   */
  async isAcquaintance(profileId) {
    const acquaintances = await this.getAll();
    return !!acquaintances[profileId];
  },

  /**
   * Get acquaintance data for a specific profile
   * @param {string} profileId - LinkedIn profile ID or URL slug
   * @returns {Promise<Object|null>}
   */
  async get(profileId) {
    const acquaintances = await this.getAll();
    return acquaintances[profileId] || null;
  },

  /**
   * Mark a profile as acquaintance
   * @param {string} profileId - LinkedIn profile ID or URL slug
   * @param {Object} data - Additional data (name, note, etc.)
   * @returns {Promise<void>}
   */
  async add(profileId, data = {}) {
    const acquaintances = await this.getAll();
    acquaintances[profileId] = {
      profileId,
      addedAt: new Date().toISOString(),
      ...data
    };
    return new Promise((resolve) => {
      chrome.storage.sync.set({ [this.STORAGE_KEY]: acquaintances }, resolve);
    });
  },

  /**
   * Remove acquaintance status from a profile
   * @param {string} profileId - LinkedIn profile ID or URL slug
   * @returns {Promise<void>}
   */
  async remove(profileId) {
    const acquaintances = await this.getAll();
    delete acquaintances[profileId];
    return new Promise((resolve) => {
      chrome.storage.sync.set({ [this.STORAGE_KEY]: acquaintances }, resolve);
    });
  },

  /**
   * Toggle acquaintance status for a profile
   * @param {string} profileId - LinkedIn profile ID or URL slug
   * @param {Object} data - Additional data if adding
   * @returns {Promise<boolean>} New status (true if now acquaintance)
   */
  async toggle(profileId, data = {}) {
    const isCurrentlyAcquaintance = await this.isAcquaintance(profileId);
    if (isCurrentlyAcquaintance) {
      await this.remove(profileId);
      return false;
    } else {
      await this.add(profileId, data);
      return true;
    }
  },

  /**
   * Update acquaintance data
   * @param {string} profileId - LinkedIn profile ID or URL slug
   * @param {Object} data - Data to update
   * @returns {Promise<void>}
   */
  async update(profileId, data) {
    const acquaintances = await this.getAll();
    if (acquaintances[profileId]) {
      acquaintances[profileId] = {
        ...acquaintances[profileId],
        ...data,
        updatedAt: new Date().toISOString()
      };
      return new Promise((resolve) => {
        chrome.storage.sync.set({ [this.STORAGE_KEY]: acquaintances }, resolve);
      });
    }
  },

  /**
   * Get count of acquaintances
   * @returns {Promise<number>}
   */
  async count() {
    const acquaintances = await this.getAll();
    return Object.keys(acquaintances).length;
  },

  /**
   * Search acquaintances by name
   * @param {string} query - Search query
   * @returns {Promise<Array>}
   */
  async search(query) {
    const acquaintances = await this.getAll();
    const lowerQuery = query.toLowerCase();
    return Object.values(acquaintances).filter(a =>
      a.name && a.name.toLowerCase().includes(lowerQuery)
    );
  },

  /**
   * Export all acquaintances data
   * @returns {Promise<string>} JSON string
   */
  async export() {
    const acquaintances = await this.getAll();
    return JSON.stringify(acquaintances, null, 2);
  },

  /**
   * Import acquaintances data
   * @param {string} jsonData - JSON string to import
   * @param {boolean} merge - Whether to merge with existing data
   * @returns {Promise<void>}
   */
  async import(jsonData, merge = true) {
    const importedData = JSON.parse(jsonData);
    let finalData = importedData;

    if (merge) {
      const existing = await this.getAll();
      finalData = { ...existing, ...importedData };
    }

    return new Promise((resolve) => {
      chrome.storage.sync.set({ [this.STORAGE_KEY]: finalData }, resolve);
    });
  }
};

// Make available globally for content scripts
if (typeof window !== 'undefined') {
  window.AcquaintanceStorage = AcquaintanceStorage;
}
