/**
 * Google Maps Pro Scraper - Popup Controller
 * Coordinates scraping jobs, real-time table rendering, metrics synchronization,
 * and high-performance CSV / Excel exports.
 */

// All 27 Governorates of Egypt: populated center (lat, lon), Arabic name, and bounding box [south, west, north, east].
const EGYPT_GOVERNORATES = {
  Cairo: { lat: 30.0444, lon: 31.2357, nameAr: 'القاهرة', bbox: [29.75, 31.15, 30.20, 31.95] },
  Giza: { lat: 30.0131, lon: 31.2089, nameAr: 'الجيزة', bbox: [28.00, 28.50, 30.25, 31.40] },
  Alexandria: { lat: 31.2001, lon: 29.9187, nameAr: 'الإسكندرية', bbox: [30.80, 29.35, 31.35, 30.10] },
  Dakahlia: { lat: 31.0409, lon: 31.3785, nameAr: 'الدقهلية', bbox: [30.70, 31.15, 31.55, 32.10] },
  Sharqia: { lat: 30.5877, lon: 31.5020, nameAr: 'الشرقية', bbox: [30.25, 31.30, 31.10, 32.25] },
  Qalyubia: { lat: 30.4660, lon: 31.1853, nameAr: 'القليوبية', bbox: [30.05, 31.00, 30.65, 31.55] },
  Gharbia: { lat: 30.7865, lon: 31.0004, nameAr: 'الغربية', bbox: [30.55, 30.70, 31.15, 31.30] },
  Monufia: { lat: 30.5599, lon: 31.0118, nameAr: 'المنوفية', bbox: [30.20, 30.40, 30.80, 31.30] },
  Beheira: { lat: 31.0409, lon: 30.4700, nameAr: 'البحيرة', bbox: [30.00, 29.80, 31.55, 30.95] },
  'Kafr El Sheikh': { lat: 31.1107, lon: 30.9388, nameAr: 'كفر الشيخ', bbox: [30.90, 30.40, 31.65, 31.35] },
  Damietta: { lat: 31.4175, lon: 31.8144, nameAr: 'دمياط', bbox: [31.15, 31.55, 31.55, 32.05] },
  'Port Said': { lat: 31.2653, lon: 32.3019, nameAr: 'بورسعيد', bbox: [30.95, 32.05, 31.35, 32.60] },
  Ismailia: { lat: 30.5965, lon: 32.2715, nameAr: 'الإسماعيلية', bbox: [30.20, 31.70, 30.95, 32.75] },
  Suez: { lat: 29.9668, lon: 32.5498, nameAr: 'السويس', bbox: [29.40, 32.10, 30.40, 32.80] },
  Faiyum: { lat: 29.3084, lon: 30.8428, nameAr: 'الفيوم', bbox: [29.00, 30.30, 29.70, 31.20] },
  'Beni Suef': { lat: 29.0661, lon: 31.0994, nameAr: 'بني سويف', bbox: [28.70, 30.60, 29.40, 31.40] },
  Minya: { lat: 28.0871, lon: 30.7618, nameAr: 'المنيا', bbox: [27.60, 30.40, 28.75, 31.20] },
  Asyut: { lat: 27.1783, lon: 31.1859, nameAr: 'أسيوط', bbox: [26.80, 30.70, 27.70, 31.70] },
  Sohag: { lat: 26.5570, lon: 31.6948, nameAr: 'سوهاج', bbox: [26.10, 31.30, 27.00, 32.20] },
  Qena: { lat: 26.1551, lon: 32.7160, nameAr: 'قنا', bbox: [25.80, 32.15, 26.40, 33.00] },
  Luxor: { lat: 25.6872, lon: 32.6396, nameAr: 'الأقصر', bbox: [25.10, 32.40, 25.90, 32.90] },
  Aswan: { lat: 24.0889, lon: 32.8998, nameAr: 'أسوان', bbox: [22.00, 31.30, 25.20, 33.20] },
  'Red Sea': { lat: 27.2579, lon: 33.8116, nameAr: 'البحر الأحمر', bbox: [22.00, 32.60, 29.00, 36.90] },
  'New Valley': { lat: 25.4514, lon: 30.5472, nameAr: 'الوادي الجديد', bbox: [22.00, 25.00, 27.60, 31.00] },
  Matrouh: { lat: 31.3543, lon: 27.2373, nameAr: 'مطروح', bbox: [29.00, 24.70, 31.70, 29.40] },
  'North Sinai': { lat: 31.1316, lon: 33.7984, nameAr: 'شمال سيناء', bbox: [29.60, 32.60, 31.35, 34.90] },
  'South Sinai': { lat: 27.9158, lon: 34.3299, nameAr: 'جنوب سيناء', bbox: [27.70, 32.60, 29.90, 34.95] }
};

const GOV_PREFIX = 'محافظة';

// Application state
let currentRecords = [];
let isScrapingActive = false;

// DOM Elements
const scraperModeSelect = document.getElementById('scraper-mode-select');
const modeHelpText = document.getElementById('mode-help-text');
const searchQueryInput = document.getElementById('search-query');
const spaceSelect = document.getElementById('space-select');
const customSpaceGroup = document.getElementById('custom-space-group');
const customSpaceInput = document.getElementById('custom-space-input');
const blockSizeInput = document.getElementById('block-size-input');
const gridSizeSelect = document.getElementById('grid-size-select');
const maxZoomSelect = document.getElementById('max-zoom-select');
const scrollBudgetSelect = document.getElementById('scroll-budget-select');
const profileSelect = document.getElementById('profile-select');
const governorateToggle = document.getElementById('governorate-toggle');

const btnStart = document.getElementById('btn-start');
const btnPause = document.getElementById('btn-pause');
const btnResume = document.getElementById('btn-resume');
const btnStop = document.getElementById('btn-stop');
const btnClear = document.getElementById('btn-clear');
const btnExportCsv = document.getElementById('btn-export-csv');
const btnExportXlsx = document.getElementById('btn-export-xlsx');

const statusBadge = document.getElementById('status-badge');
const metricTotal = document.getElementById('metric-total');
const metricArea = document.getElementById('metric-area');
const metricBlock = document.getElementById('metric-block');
const metricStatus = document.getElementById('metric-status');

const dataTbody = document.getElementById('data-tbody');
const tableSearch = document.getElementById('table-search');

/**
 * Initialize Dashboard and load persisted data
 */
async function initializeDashboard() {
  updateSubareasFromSelection();
  updateModeUI();

  // Load persisted state and records from chrome storage
  const { scraperState, scrapedRecords = [] } = await chrome.storage.local.get(['scraperState', 'scrapedRecords']);

  if (scrapedRecords && scrapedRecords.length > 0) {
    currentRecords = scrapedRecords;
    renderRecordsTable(currentRecords);
    metricTotal.textContent = currentRecords.length;
  }

  if (scraperState) {
    if (scraperState.scraperMode && scraperModeSelect) {
      scraperModeSelect.value = scraperState.scraperMode;
      updateModeUI();
    }
    applyEngineStatus(scraperState.status || 'IDLE');
    if (scraperState.currentArea) metricArea.textContent = scraperState.currentArea;
    if (scraperState.blockInfo && metricBlock) metricBlock.textContent = scraperState.blockInfo;
    if (scraperState.statusText) metricStatus.textContent = scraperState.statusText;
  }
}

/**
 * Toggle visibility of Auto-Grid controls vs Free Mode
 */
function updateModeUI() {
  const isFree = scraperModeSelect?.value === 'free';
  document.querySelectorAll('.auto-only-group').forEach(el => {
    el.style.display = isFree ? 'none' : 'flex';
  });
  if (modeHelpText) {
    modeHelpText.textContent = isFree
      ? '🖐️ Free Mode: No automatic scrolling or map movement! You scroll, pan, and search on Google Maps yourself while the extension automatically extracts every visible card & place in real time.'
      : '🏜️ Desert / empty blocks are detected & skipped automatically without scrolling or zooming in. Populated blocks zoom in/out deeply with gentle scrolling and anti-block cooldowns.';
  }
}

/**
 * Show the custom space input only when "Custom" is selected
 */
function updateSubareasFromSelection() {
  customSpaceGroup.style.display = spaceSelect.value === 'Custom' ? 'flex' : 'none';
}

/**
 * Build the Google Maps area query, e.g. "محافظة القاهرة" for the whole governorate
 */
function buildAreaQuery(selected, customText) {
  const name = selected === 'Custom' ? customText : (EGYPT_GOVERNORATES[selected]?.nameAr || selected);
  if (!name) return '';
  return governorateToggle.checked && !name.includes(GOV_PREFIX) ? `${GOV_PREFIX} ${name}` : name;
}

/**
 * Update UI buttons and badge based on engine status
 */
function applyEngineStatus(status) {
  statusBadge.className = 'badge';

  switch (status) {
    case 'RUNNING':
      statusBadge.classList.add('badge-running');
      statusBadge.textContent = 'Running';
      btnStart.style.display = 'none';
      btnPause.style.display = 'inline-flex';
      btnResume.style.display = 'none';
      btnStop.disabled = false;
      isScrapingActive = true;
      break;

    case 'PAUSED':
      statusBadge.classList.add('badge-paused');
      statusBadge.textContent = 'Paused';
      btnStart.style.display = 'none';
      btnPause.style.display = 'none';
      btnResume.style.display = 'inline-flex';
      btnStop.disabled = false;
      isScrapingActive = false;
      break;

    case 'STOPPED':
    case 'IDLE':
    default:
      statusBadge.classList.add('badge-idle');
      statusBadge.textContent = 'Idle';
      btnStart.style.display = 'inline-flex';
      btnPause.style.display = 'none';
      btnResume.style.display = 'none';
      btnStop.disabled = true;
      isScrapingActive = false;
      break;
  }
}

/**
 * Append or replace records in the DOM table
 */
function renderRecordsTable(records) {
  const filterVal = (tableSearch.value || '').toLowerCase().trim();
  const frag = document.createDocumentFragment();

  records.forEach((item, index) => {
    if (filterVal) {
      const match = (item.title || '').toLowerCase().includes(filterVal) ||
                    (item.category || '').toLowerCase().includes(filterVal) ||
                    (item.phone || '').toLowerCase().includes(filterVal) ||
                    (item.address || '').toLowerCase().includes(filterVal);
      if (!match) return;
    }

    const tr = document.createElement('tr');

    const tdIdx = document.createElement('td');
    tdIdx.textContent = index + 1;
    tr.appendChild(tdIdx);

    const tdTitle = document.createElement('td');
    tdTitle.textContent = item.title || '-';
    tr.appendChild(tdTitle);

    const tdCat = document.createElement('td');
    tdCat.textContent = item.category || '-';
    tr.appendChild(tdCat);

    const tdPhone = document.createElement('td');
    tdPhone.textContent = item.phone || '-';
    tr.appendChild(tdPhone);

    const tdRate = document.createElement('td');
    tdRate.textContent = item.rating ? `⭐ ${item.rating}` : '-';
    tr.appendChild(tdRate);

    const tdReviews = document.createElement('td');
    tdReviews.textContent = item.reviewsCount ? `(${item.reviewsCount})` : '-';
    tr.appendChild(tdReviews);

    const tdAddr = document.createElement('td');
    tdAddr.textContent = item.address || '-';
    tr.appendChild(tdAddr);

    const tdArea = document.createElement('td');
    tdArea.textContent = item.scrapedArea || '-';
    tr.appendChild(tdArea);

    const tdWeb = document.createElement('td');
    if (item.website) {
      const a = document.createElement('a');
      a.href = item.website;
      a.target = '_blank';
      a.className = 'table-link';
      a.textContent = 'Visit Site';
      tdWeb.appendChild(a);
    } else {
      tdWeb.textContent = '-';
    }
    tr.appendChild(tdWeb);

    const tdUrl = document.createElement('td');
    if (item.url) {
      const a = document.createElement('a');
      a.href = item.url;
      a.target = '_blank';
      a.className = 'table-link';
      a.textContent = 'View Map';
      tdUrl.appendChild(a);
    } else {
      tdUrl.textContent = '-';
    }
    tr.appendChild(tdUrl);

    frag.appendChild(tr);
  });

  dataTbody.innerHTML = '';
  dataTbody.appendChild(frag);
}

/**
 * Handle Start Button
 */
btnStart.addEventListener('click', async () => {
  const scraperMode = scraperModeSelect ? scraperModeSelect.value : 'auto';
  const query = searchQueryInput.value.trim();
  const selected = spaceSelect.value;
  const space = buildAreaQuery(selected, customSpaceInput.value.trim());
  const govData = EGYPT_GOVERNORATES[selected] || null;
  const bbox = govData?.bbox || null;

  const blockSize = parseInt(blockSizeInput.value, 10) || 140;
  const gridParts = (gridSizeSelect.value || '6x6').split('x');
  const gridCols = parseInt(gridParts[0], 10) || 6;
  const gridRows = parseInt(gridParts[1], 10) || 6;
  const maxZoom = parseInt(maxZoomSelect.value, 10) || 17;
  const scrollBudget = parseInt(scrollBudgetSelect.value, 10) || 3;
  const profile = profileSelect.value || 'safe';

  const initialCoords = govData
    ? { lat: govData.lat, lon: govData.lon, zoom: 14 }
    : null;

  metricArea.textContent = space || 'Current Viewport';
  if (metricBlock) {
    metricBlock.textContent = scraperMode === 'free'
      ? '🖐️ Free Mode (Manual Scroll & Search)'
      : `Block 1/${gridCols * gridRows} · Desert Skipped: 0`;
  }
  metricStatus.textContent = scraperMode === 'free'
    ? '🖐️ Free Mode active — scroll & search on Google Maps to auto-extract!'
    : `Searching "${[query, space].filter(Boolean).join(' ')}"...`;
  applyEngineStatus('RUNNING');

  const response = await chrome.runtime.sendMessage({
    action: 'START_SCRAPER',
    payload: {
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
    }
  });

  if (response?.error) {
    alert(`Error: ${response.error}`);
    applyEngineStatus('IDLE');
  }
});

/**
 * Handle Pause Button
 */
btnPause.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ action: 'PAUSE_SCRAPER' });
  applyEngineStatus('PAUSED');
  metricStatus.textContent = 'Paused by user';
});

/**
 * Handle Resume Button
 */
btnResume.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ action: 'RESUME_SCRAPER' });
  applyEngineStatus('RUNNING');
  metricStatus.textContent = 'Resuming...';
});

/**
 * Handle Stop Button
 */
btnStop.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ action: 'STOP_SCRAPER' });
  applyEngineStatus('STOPPED');
  metricStatus.textContent = 'Scraping stopped.';
});

/**
 * Handle Clear Button
 */
btnClear.addEventListener('click', async () => {
  if (confirm('Are you sure you want to clear all collected business records?')) {
    await chrome.runtime.sendMessage({ action: 'CLEAR_STORED_DATA' });
    currentRecords = [];
    dataTbody.innerHTML = '';
    metricTotal.textContent = '0';
    metricStatus.textContent = 'Data cleared.';
  }
});

/**
 * Governorate and Scraping Mode select changes
 */
spaceSelect.addEventListener('change', updateSubareasFromSelection);
if (scraperModeSelect) {
  scraperModeSelect.addEventListener('change', updateModeUI);
}

/**
 * Table Search Filter input
 */
tableSearch.addEventListener('input', () => {
  renderRecordsTable(currentRecords);
});

/**
 * Real-time message listener from Background
 */
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'DATA_STREAM_UPDATE') {
    const { newItems = [], totalUnique = 0 } = message.payload || {};
    metricTotal.textContent = totalUnique;

    // Refresh records from local storage
    chrome.storage.local.get('scrapedRecords').then(({ scrapedRecords = [] }) => {
      currentRecords = scrapedRecords;
      renderRecordsTable(currentRecords);
    });
  } else if (message.action === 'STATUS_STREAM_UPDATE') {
    const { status, statusText, currentArea, blockInfo } = message.payload || {};
    if (status) applyEngineStatus(status);
    if (statusText) metricStatus.textContent = statusText;
    if (currentArea) metricArea.textContent = currentArea;
    if (blockInfo && metricBlock) metricBlock.textContent = blockInfo;
  }
});

// ==========================================
// EXPORT ENGINES (CSV & EXCEL)
// ==========================================

/**
 * Export data to RFC 4180 CSV with UTF-8 BOM
 */
btnExportCsv.addEventListener('click', () => {
  if (currentRecords.length === 0) {
    alert('No data available to export. Run the scraper first!');
    return;
  }

  const headers = [
    'Index',
    'Title',
    'Category',
    'Phone',
    'Rating',
    'Reviews Count',
    'Address',
    'Scraped Area',
    'Latitude',
    'Longitude',
    'Website',
    'Google Maps URL'
  ];

  const escapeCSV = (val) => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = [headers.map(escapeCSV).join(',')];

  currentRecords.forEach((item, idx) => {
    const row = [
      escapeCSV(idx + 1),
      escapeCSV(item.title || ''),
      escapeCSV(item.category || ''),
      escapeCSV(item.phone || ''),
      escapeCSV(item.rating || ''),
      escapeCSV(item.reviewsCount || ''),
      escapeCSV(item.address || ''),
      escapeCSV(item.scrapedArea || ''),
      escapeCSV(item.lat || ''),
      escapeCSV(item.lon || ''),
      escapeCSV(item.website || ''),
      escapeCSV(item.url || '')
    ];
    rows.push(row.join(','));
  });

  // Prepend UTF-8 Byte Order Mark (\uFEFF) for proper Arabic rendering in Excel
  const csvContent = '\uFEFF' + rows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const timestamp = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `google_maps_leads_${timestamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

/**
 * Export data to Microsoft Excel (.xlsx) using xlsx.full.min.js
 */
btnExportXlsx.addEventListener('click', () => {
  if (currentRecords.length === 0) {
    alert('No data available to export. Run the scraper first!');
    return;
  }

  if (typeof XLSX === 'undefined') {
    alert('Excel export library is not loaded. Please use CSV export.');
    return;
  }

  const exportData = currentRecords.map((item, idx) => ({
    Index: idx + 1,
    Title: item.title || '',
    Category: item.category || '',
    Phone: item.phone || '',
    Rating: item.rating ? parseFloat(item.rating) : '',
    Reviews: item.reviewsCount ? parseInt(item.reviewsCount, 10) : '',
    Address: item.address || '',
    Area: item.scrapedArea || '',
    Latitude: item.lat || '',
    Longitude: item.lon || '',
    Website: item.website || '',
    'Google Maps URL': item.url || ''
  }));

  const worksheet = XLSX.utils.json_to_sheet(exportData);

  // Set column widths
  worksheet['!cols'] = [
    { wch: 6 },  // Index
    { wch: 28 }, // Title
    { wch: 18 }, // Category
    { wch: 16 }, // Phone
    { wch: 8 },  // Rating
    { wch: 10 }, // Reviews
    { wch: 32 }, // Address
    { wch: 16 }, // Area
    { wch: 12 }, // Latitude
    { wch: 12 }, // Longitude
    { wch: 25 }, // Website
    { wch: 40 }  // URL
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Leads');

  const timestamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `google_maps_leads_${timestamp}.xlsx`);
});

// Run initialization
document.addEventListener('DOMContentLoaded', initializeDashboard);
