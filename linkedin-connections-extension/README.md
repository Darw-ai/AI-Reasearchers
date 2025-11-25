# LinkedIn Acquaintances Tracker

A Chrome extension to help you track which LinkedIn connections you actually know in person.

## Features

### 1. Acquaintance Indicators
- Visual badges appear next to connections in your connections list
- Green "Know in Person" badge for marked acquaintances
- Toggle button to quickly mark/unmark connections

### 2. Profile Page Integration
- When viewing any LinkedIn profile, see if they're marked as an acquaintance
- Add notes about how you know them (e.g., "Met at conference 2023")
- Mutual acquaintances panel shows which of your acquaintances are connected to this person

### 3. Company Page Integration
- View acquaintances who work at or are connected to a company

### 4. Search Results Enhancement
- Acquaintance badges appear in LinkedIn search results

### 5. Popup Management
- View all your acquaintances in one place
- Search/filter your acquaintances list
- Export data to JSON for backup
- Import data from JSON
- Clear all data option

## Installation

### From Source (Developer Mode)

1. Clone or download this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode" (toggle in top right)
4. Click "Load unpacked"
5. Select the `linkedin-connections-extension` folder

### Usage

1. Navigate to LinkedIn
2. Go to your **Connections** page (`My Network > Connections`)
3. You'll see a "Mark Known" button next to each connection
4. Click to mark people you know in person
5. Visit any profile to see acquaintance info and mutual connections

## Data Storage

- All data is stored in Chrome's sync storage
- Data syncs across devices if you're signed into Chrome
- Export/import functionality for backup

## File Structure

```
linkedin-connections-extension/
├── manifest.json           # Extension configuration
├── icons/                  # Extension icons
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── src/
│   ├── background/
│   │   └── background.js   # Service worker
│   ├── content/
│   │   ├── content.js      # LinkedIn page scripts
│   │   └── styles.css      # Content styles
│   ├── popup/
│   │   ├── popup.html      # Popup UI
│   │   ├── popup.css       # Popup styles
│   │   └── popup.js        # Popup logic
│   └── utils/
│       └── storage.js      # Storage utilities
└── README.md
```

## Permissions

- `storage`: To save your acquaintance data
- `activeTab`: To interact with LinkedIn pages
- `host_permissions` for `linkedin.com`: To inject content scripts

## Privacy

- All data is stored locally in your browser
- No data is sent to any external servers
- Data can be exported/deleted at any time

## Development

To modify the extension:

1. Make your changes
2. Go to `chrome://extensions/`
3. Click the refresh icon on the extension card
4. Reload the LinkedIn page to see changes

## License

MIT
