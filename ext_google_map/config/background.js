/**
 * Background Service Worker for Google Maps Pro Scraper
 * Coordinates scraper sessions, manages storage, and handles navigation
 */

const DEFAULT_STATE = {
  status: 'IDLE',
  scraperMode: 'auto',
  activeTabId: null,
  query: '',
  space: '',
  bbox: null,
  initialCoords: null,
  blockSize: 140,
  gridCols: 6,
  gridRows: 6,
  maxZoom: 17,
  scrollBudget: 3,
  profile: 'safe',
  progress: null,
  totalFound: 0,
  uniqueFound: 0,
  currentArea: '',
  statusText: 'Idle'
};

// Initialize state on startup
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({
    scraperState: DEFAULT_STATE,
    scrapedRecords: []
  });
});

/**
 * Close all existing Google Maps tabs first and open a brand-new Google Maps tab for the session
 */
async function openFreshMapsTab(targetUrl, initialState) {
  const allTabs = await chrome.tabs.query({});
  const oldMapsTabs = allTabs.filter(
    t => t.id && t.url && (/google\.[^/]+\/maps/i.test(t.url) || t.url.includes('maps.google.'))
  );
  const oldIds = oldMapsTabs.map(t => t.id);

  // Stop any running content scripts in old tabs before closing them
  for (const id of oldIds) {
    chrome.tabs.sendMessage(id, { action: 'EXECUTE_STOP' }).catch(() => {});
  }

  // Check if closing all old Maps tabs first would close the last tab in every normal window
  const nonMapsNormalTabs = allTabs.filter(
    t => t.id && !oldIds.includes(t.id) && !t.url?.startsWith('chrome-extension://')
  );

  if (oldIds.length > 0 && nonMapsNormalTabs.length > 0) {
    try {
      await chrome.tabs.remove(oldIds);
    } catch (e) {}
  }

  // Persist RUNNING state right before creating the new tab so content.js auto-boots on load
  await chrome.storage.local.set({ scraperState: initialState });
  const newTab = await chrome.tabs.create({ url: targetUrl, active: true });

  // If old Maps tabs were the only tabs in the window, remove them now that the new tab is open
  if (oldIds.length > 0 && nonMapsNormalTabs.length === 0) {
    try {
      await chrome.tabs.remove(oldIds);
    } catch (e) {}
  }

  return newTab.id;
}

// Serialize all storage read-modify-write operations to avoid status races
let opQueue = Promise.resolve();
const serial = (fn) => (opQueue = opQueue.then(fn, fn));

// Runtime message listener
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handler = async () => {
    switch (message.action) {
      case 'START_SCRAPER': {
        const {
          scraperMode,
          query,
          space,
          bbox,
          initialCoords,
          blockSize,
          gridCols,
          gridRows,
          maxZoom,
          scrollBudget,
          profile
        } = message.payload || {};

        const mode = scraperMode || 'auto';
        // Full governorate query with "محافظة", e.g. "عيادات في محافظة القاهرة"
        const fullQuery = [query, space].filter(Boolean).join(' في ');
        let startUrl = fullQuery
          ? `https://www.google.com/maps/search/${encodeURIComponent(fullQuery)}`
          : 'https://www.google.com/maps';

        if (initialCoords && initialCoords.lat && initialCoords.lon) {
          const z = initialCoords.zoom || 14;
          startUrl += `/@${initialCoords.lat},${initialCoords.lon},${z}z`;
        } else if (bbox) {
          const [s, w, n, e] = bbox;
          startUrl += `/@${((s + n) / 2).toFixed(5)},${((w + e) / 2).toFixed(5)},13z`;
        }

        const cols = gridCols || 6;
        const rows = gridRows || 6;

        const newState = {
          ...DEFAULT_STATE,
          status: 'RUNNING',
          scraperMode: mode,
          query: query || '',
          space: space || '',
          bbox: bbox || null,
          initialCoords: initialCoords || null,
          blockSize: blockSize || 140,
          gridCols: cols,
          gridRows: rows,
          maxZoom: maxZoom || 17,
          scrollBudget: scrollBudget || 3,
          profile: profile || 'safe',
          progress: null,
          currentArea: space || 'Current Viewport',
          blockInfo: mode === 'free'
            ? '🖐️ Free Mode (Manual Scroll & Search)'
            : `Block 1/${cols * rows} · Desert Skipped: 0`,
          statusText: mode === 'free'
            ? '🖐️ Free Mode active — scroll & search on Google Maps to auto-extract!'
            : `Searching "${fullQuery}"...`
        };

        // 1. Close all already-open Google Maps tabs and open a brand-new Google Maps tab
        const tabId = await openFreshMapsTab(startUrl, newState);
        newState.activeTabId = tabId;
        await chrome.storage.local.set({ scraperState: newState });

        // 2. Also send EXECUTE_START once loaded as a backup trigger
        setTimeout(() => {
          chrome.tabs.sendMessage(tabId, { action: 'EXECUTE_START', payload: newState }).catch(() => {});
        }, 2000);

        return { success: true, tabId };
      }

      case 'PAUSE_SCRAPER': {
        const { scraperState } = await chrome.storage.local.get('scraperState');
        const updated = {
          ...(scraperState || DEFAULT_STATE),
          status: 'PAUSED',
          statusText: message.payload?.statusText || 'Scraper paused'
        };
        await chrome.storage.local.set({ scraperState: updated });

        chrome.runtime.sendMessage({ action: 'STATUS_STREAM_UPDATE', payload: updated }).catch(() => {});
        if (scraperState?.activeTabId) {
          chrome.tabs.sendMessage(scraperState.activeTabId, { action: 'EXECUTE_PAUSE' }).catch(() => {});
        }
        return { success: true };
      }

      case 'RESUME_SCRAPER': {
        const { scraperState } = await chrome.storage.local.get('scraperState');
        const updated = {
          ...(scraperState || DEFAULT_STATE),
          status: 'RUNNING',
          statusText: 'Resuming scraping...'
        };
        await chrome.storage.local.set({ scraperState: updated });

        chrome.runtime.sendMessage({ action: 'STATUS_STREAM_UPDATE', payload: updated }).catch(() => {});
        if (scraperState?.activeTabId) {
          chrome.tabs.sendMessage(scraperState.activeTabId, { action: 'EXECUTE_RESUME', payload: updated }).catch(() => {});
        }
        return { success: true };
      }

      case 'STOP_SCRAPER': {
        const { scraperState } = await chrome.storage.local.get('scraperState');
        const updated = {
          ...(scraperState || DEFAULT_STATE),
          status: 'STOPPED',
          statusText: message.payload?.statusText || 'Scraper stopped'
        };
        await chrome.storage.local.set({ scraperState: updated });
        chrome.runtime.sendMessage({ action: 'STATUS_STREAM_UPDATE', payload: updated }).catch(() => {});

        if (scraperState?.activeTabId) {
          chrome.tabs.sendMessage(scraperState.activeTabId, { action: 'EXECUTE_STOP' }).catch(() => {});
        }
        return { success: true };
      }

      case 'BATCH_EXTRACTED': {
        const incomingItems = message.payload.items || [];
        const { scrapedRecords = [] } = await chrome.storage.local.get('scrapedRecords');

        const existingMap = new Map();
        scrapedRecords.forEach(r => {
          const key = r.placeId || r.url || `${r.title}|${r.phone || ''}|${r.lat || ''}|${r.lon || ''}`;
          existingMap.set(key, r);
        });

        let addedCount = 0;
        incomingItems.forEach(item => {
          const key = item.placeId || item.url || `${item.title}|${item.phone || ''}|${item.lat || ''}|${item.lon || ''}`;
          if (!existingMap.has(key)) {
            existingMap.set(key, item);
            addedCount++;
          }
        });

        const updatedRecords = Array.from(existingMap.values());
        await chrome.storage.local.set({ scrapedRecords: updatedRecords });

        chrome.runtime.sendMessage({
          action: 'DATA_STREAM_UPDATE',
          payload: {
            newItems: incomingItems,
            totalUnique: updatedRecords.length,
            addedCount
          }
        }).catch(() => {});

        return { success: true, totalCount: updatedRecords.length };
      }

      case 'UPDATE_STATUS': {
        const { scraperState } = await chrome.storage.local.get('scraperState');
        if (scraperState && (scraperState.status === 'STOPPED' || scraperState.status === 'IDLE')) {
          return { success: true };
        }
        const updated = { ...(scraperState || DEFAULT_STATE), ...message.payload };
        await chrome.storage.local.set({ scraperState: updated });

        chrome.runtime.sendMessage({
          action: 'STATUS_STREAM_UPDATE',
          payload: updated
        }).catch(() => {});

        return { success: true };
      }

      case 'CLEAR_STORED_DATA': {
        const { scraperState } = await chrome.storage.local.get('scraperState');
        if (scraperState?.activeTabId) {
          chrome.tabs.sendMessage(scraperState.activeTabId, { action: 'EXECUTE_CLEAR' }).catch(() => {});
        }
        await chrome.storage.local.set({ scrapedRecords: [], scraperState: DEFAULT_STATE });
        return { success: true };
      }

      default:
        return { error: 'Unknown action' };
    }
  };

  serial(handler).then(sendResponse).catch(err => sendResponse({ error: err.message }));
  return true;
});

/**
 * Anti-block guard: Google redirects to /sorry/ (CAPTCHA) when it detects automated traffic.
 * Pause the session so the user can solve it, then press Resume.
 */
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (!changeInfo.url || !changeInfo.url.includes('google.com/sorry')) return;
  serial(async () => {
    const { scraperState } = await chrome.storage.local.get('scraperState');
    if (scraperState?.activeTabId !== tabId || scraperState.status !== 'RUNNING') return;
    const updated = {
      ...scraperState,
      status: 'PAUSED',
      statusText: '⛔ Google CAPTCHA detected. Solve it in the Maps tab, wait a few minutes, then press Resume.'
    };
    await chrome.storage.local.set({ scraperState: updated });
    chrome.runtime.sendMessage({ action: 'STATUS_STREAM_UPDATE', payload: updated }).catch(() => {});
  });
});
