/**
 * Google Maps Content Script for Pro Scraper (v2.2.0)
 * Features:
 * 1. Governorate-wide search ("محافظة ...") with persistent deduplication
 * 2. Instant Desert / Empty Block Detection & Skipping (zero scrolling or zooming in desert blocks)
 * 3. Smaller Blocks (140px default) + Multi-Level Zoom-In / Zoom-Out Sub-Block Exploration
 * 4. Gentle Limited List Scrolling (2-4 short passes max; no huge scroll down, no searchbox reload)
 * 5. Comprehensive Timeout & Anti-Block Management (jittered delays, cooldowns, rest breaks, watchdog, CAPTCHA pause)
 */

(() => {
  if (window.top !== window.self) return;
  if (!window.location.href.includes('/maps')) return;
  if (window.__gmaps_scraper_active) return;
  window.__gmaps_scraper_active = true;

  console.log('[Pro Scraper] Governorate Adaptive Zoom, Desert-Skip & Anti-Block Engine initialized.');

  // ==========================================
  // PACING PROFILES & TIMEOUT CONSTANTS
  // ==========================================
  const PROFILES = {
    safe: {
      action: [1300, 2500],
      search: [3500, 6500],
      blockCooldown: [3000, 6000],
      breakEvery: 8,
      breakMs: [35000, 65000]
    },
    balanced: {
      action: [900, 1700],
      search: [2200, 4200],
      blockCooldown: [1800, 3500],
      breakEvery: 14,
      breakMs: [20000, 40000]
    },
    fast: {
      action: [600, 1100],
      search: [1400, 2600],
      blockCooldown: [1000, 2000],
      breakEvery: 22,
      breakMs: [12000, 22000]
    }
  };

  const TIMEOUTS = {
    feed: 12000,
    refresh: 6500,
    searchBtn: 2800,
    urlUpdate: 2200,
    blockWatchdog: 180000
  };

  const CARD_SEL = 'div.Nv2PK, div[role="article"]';
  const NO_RESULTS_RE = /لم يتم العثور على نتائج|لم يتم العثور على أي نتائج|لم يتم العثور على|لا توجد نتائج|ليست هناك نتائج|يتعذر على خرائط Google العثور|لا يمكن لخرائط Google العثور|Google Maps can'?t find|No results found/i;
  const END_OF_LIST_RE = /You've reached the end of the list|وصلت إلى نهاية القائمة|No more results|لا توجد نتائج أخرى/i;

  // Session state
  const S = {
    running: false,
    paused: false,
    scraperMode: 'auto',
    freeAddedCount: 0,
    seen: new Set(),
    query: '',
    space: '',
    bbox: null,
    blockSize: 140,
    gridCols: 6,
    gridRows: 6,
    baseZoom: 14,
    maxZoom: 17,
    scrollBudget: 3,
    profile: PROFILES.safe,
    currentRow: 0,
    currentCol: 0,
    movingEast: true,
    stats: {
      blocksDone: 0,
      desertsSkipped: 0,
      zoomCycles: 0,
      searches: 0
    },
    failures: 0,
    blocksSinceBreak: 0,
    deadline: 0
  };

  // ==========================================
  // TIMEOUT MANAGEMENT, SLEEP & WATCHDOG
  // ==========================================
  class Stopped extends Error {}

  const rawSleep = (ms) => new Promise(r => setTimeout(r, ms));
  const rand = ([min, max]) => min + Math.floor(Math.random() * (max - min + 1));

  /**
   * Pause/stop-aware sleep with per-block watchdog timeout enforcement
   */
  async function wait(ms) {
    let left = ms;
    while (left > 0) {
      if (!S.running) throw new Stopped();
      if (S.paused) {
        if (S.deadline) S.deadline += 500;
        await rawSleep(500);
        continue;
      }
      if (S.deadline && Date.now() > S.deadline) {
        throw new Error('Block timeout exceeded — skipping slow block to prevent hang');
      }
      const step = Math.min(left, 250);
      await rawSleep(step);
      left -= step;
    }
  }

  /**
   * Poll `fn` until truthy or `timeoutMs` expires (never hangs)
   */
  async function waitFor(fn, timeoutMs, intervalMs = 300) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const val = fn();
      if (val) return val;
      await wait(intervalMs);
    }
    return fn() || null;
  }

  /**
   * Live countdown in status bar during anti-block cooldown breaks
   */
  async function countdownBreak(ms, label) {
    for (let left = ms; left > 0; left -= 1000) {
      sendStatus(`${label} (${Math.ceil(left / 1000)}s remaining)...`);
      await wait(Math.min(1000, left));
    }
  }

  // ==========================================
  // MESSAGING & PROGRESS PERSISTENCE
  // ==========================================
  function send(action, payload) {
    try {
      chrome.runtime.sendMessage({ action, payload }).catch(() => {});
    } catch (e) {}
  }

  function formatBlockInfo() {
    if (S.scraperMode === 'free') {
      return `🖐️ Free Mode · Session +${S.freeAddedCount} (${S.seen.size} total)`;
    }
    const total = S.gridCols * S.gridRows;
    const currentIdx = Math.min(total, S.currentRow * S.gridCols + (S.movingEast ? S.currentCol : (S.gridCols - 1 - S.currentCol)) + 1);
    return `Block ${currentIdx}/${total} (R${S.currentRow + 1}:C${S.currentCol + 1}) · 🏜️ Desert Skipped: ${S.stats.desertsSkipped}`;
  }

  function sendStatus(statusText, extra = {}) {
    send('UPDATE_STATUS', {
      statusText,
      currentArea: S.space || 'Selected Governorate',
      blockInfo: formatBlockInfo(),
      ...extra
    });
  }

  function saveProgress() {
    send('UPDATE_STATUS', {
      progress: {
        currentRow: S.currentRow,
        currentCol: S.currentCol,
        movingEast: S.movingEast,
        stats: S.stats
      },
      blockInfo: formatBlockInfo()
    });
  }

  // ==========================================
  // VIRTUAL CURSOR INDICATOR
  // ==========================================
  let virtualCursorEl = null;

  function initVirtualCursor() {
    if (document.getElementById('gmaps-virtual-cursor')) {
      virtualCursorEl = document.getElementById('gmaps-virtual-cursor');
      return;
    }

    virtualCursorEl = document.createElement('div');
    virtualCursorEl.id = 'gmaps-virtual-cursor';
    virtualCursorEl.style.cssText = `
      position: fixed;
      z-index: 999999;
      pointer-events: none;
      display: none;
      align-items: center;
      gap: 6px;
      transform: translate(-12px, -12px);
      transition: transform 0.05s linear;
      font-family: sans-serif;
    `;

    virtualCursorEl.innerHTML = `
      <div id="cursor-dot" style="
        width: 26px;
        height: 26px;
        background: rgba(37, 99, 235, 0.95);
        border: 2px solid #ffffff;
        border-radius: 50%;
        box-shadow: 0 0 14px rgba(37, 99, 235, 0.7);
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        font-size: 15px;
      ">✋</div>
      <div id="cursor-badge" style="
        background: #0f172a;
        color: #f8fafc;
        padding: 4px 8px;
        border-radius: 4px;
        font-size: 11px;
        font-weight: 600;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(0,0,0,0.3);
      ">Moving Map</div>
    `;

    document.body.appendChild(virtualCursorEl);
  }

  function showVirtualCursor(x, y, text = 'Panning Block') {
    initVirtualCursor();
    if (!virtualCursorEl) return;
    virtualCursorEl.style.left = `${x}px`;
    virtualCursorEl.style.top = `${y}px`;
    virtualCursorEl.style.display = 'flex';
    const badge = virtualCursorEl.querySelector('#cursor-badge');
    if (badge) badge.textContent = text;
  }

  function updateVirtualCursor(x, y, isGrabbing = true) {
    if (!virtualCursorEl) return;
    virtualCursorEl.style.left = `${x}px`;
    virtualCursorEl.style.top = `${y}px`;
    const dot = virtualCursorEl.querySelector('#cursor-dot');
    if (dot) dot.textContent = isGrabbing ? '✊' : '✋';
  }

  function hideVirtualCursor() {
    if (virtualCursorEl) virtualCursorEl.style.display = 'none';
  }

  // ==========================================
  // GEO & VIEWPORT BOUNDS HELPERS
  // ==========================================
  function project(lat, lon, z) {
    const size = 256 * 2 ** z;
    const sin = Math.sin((lat * Math.PI) / 180);
    return {
      x: ((lon + 180) / 360) * size,
      y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size
    };
  }

  function unproject(x, y, z) {
    const size = 256 * 2 ** z;
    const n = Math.PI - (2 * Math.PI * y) / size;
    return {
      lat: (180 / Math.PI) * Math.atan(Math.sinh(n)),
      lon: (x / size) * 360 - 180,
      z
    };
  }

  /**
   * Parse `@lat,lon,zoom z` from current Google Maps URL
   */
  function readView() {
    const m = window.location.href.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+(?:\.\d+)?)z/);
    return m ? { lat: parseFloat(m[1]), lon: parseFloat(m[2]), z: parseFloat(m[3]) } : null;
  }

  /**
   * Compute geographic bounding box `{ n, s, e, w }` for a map viewport `v`
   */
  function viewBounds(v, margin = 1.2) {
    if (!v) return null;
    const c = project(v.lat, v.lon, v.z);
    const hw = (window.innerWidth / 2) * margin;
    const hh = (window.innerHeight / 2) * margin;
    const nw = unproject(c.x - hw, c.y - hh, v.z);
    const se = unproject(c.x + hw, c.y + hh, v.z);
    return { n: nw.lat, w: nw.lon, s: se.lat, e: se.lon };
  }

  function inBounds(item, bounds) {
    if (!bounds || item.lat == null || item.lon == null) return null;
    return item.lat <= bounds.n && item.lat >= bounds.s && item.lon >= bounds.w && item.lon <= bounds.e;
  }

  // ==========================================
  // ZOOM IN & ZOOM OUT ENGINE
  // ==========================================
  function findZoomInBtn() {
    const selectors = [
      '#widget-zoom-in',
      'button[aria-label="Zoom in"]',
      'button[aria-label="تكبير"]',
      'button[aria-label*="Zoom in"]',
      'button[aria-label*="تكبير"]',
      'button[jsaction*="zoom.in"]',
      'div[jsaction*="zoom.in"] button',
      'button.widget-zoom-in'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return el;
    }
    return null;
  }

  function findZoomOutBtn() {
    const selectors = [
      '#widget-zoom-out',
      'button[aria-label="Zoom out"]',
      'button[aria-label="تصغير"]',
      'button[aria-label*="Zoom out"]',
      'button[aria-label*="تصغير"]',
      'button[jsaction*="zoom.out"]',
      'div[jsaction*="zoom.out"] button',
      'button.widget-zoom-out'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return el;
    }
    return null;
  }

  function dispatchWheelZoom(dir) {
    const { x, y, targetEl } = getMapCenter();
    try {
      targetEl.dispatchEvent(new WheelEvent('wheel', {
        deltaY: dir > 0 ? -120 : 120,
        wheelDelta: dir > 0 ? 120 : -120,
        clientX: x,
        clientY: y,
        bubbles: true,
        cancelable: true,
        view: window
      }));
    } catch (e) {}
  }

  async function triggerZoomIn(steps = 1) {
    for (let i = 0; i < steps; i++) {
      const btn = findZoomInBtn();
      sendStatus(`🔎 Zooming IN (${i + 1}/${steps}) to unpack smaller street-level block...`);
      if (btn) {
        simulateFullClick(btn);
      } else {
        dispatchWheelZoom(1);
      }
      await wait(rand(S.profile.action));
    }
  }

  async function triggerZoomOut(steps = 1) {
    for (let i = 0; i < steps; i++) {
      const btn = findZoomOutBtn();
      sendStatus(`🔍 Zooming OUT (${i + 1}/${steps}) to return to block grid...`);
      if (btn) {
        simulateFullClick(btn);
      } else {
        dispatchWheelZoom(-1);
      }
      await wait(rand(S.profile.action));
    }
  }

  /**
   * Ensure the map zoom matches `targetZoom` (corrects if Google Maps auto-zoomed out on desert)
   */
  async function syncZoomLevel(targetZoom) {
    const v = readView();
    if (!v) return;
    const diff = Math.round(targetZoom - v.z);
    if (diff > 0) {
      await triggerZoomIn(Math.min(diff, 4));
    } else if (diff < 0) {
      await triggerZoomOut(Math.min(Math.abs(diff), 4));
    }
  }

  // ==========================================
  // HYBRID SMALL-BLOCK MAP PANNING ENGINE
  // ==========================================
  function getMapCenter() {
    const feed = findFeedContainer();
    const feedRight = feed ? Math.min(feed.getBoundingClientRect().right, window.innerWidth * 0.5) : 410;
    const mapWidth = Math.max(300, window.innerWidth - feedRight);
    const mapX = Math.floor(feedRight + mapWidth / 2);
    const mapY = Math.floor(window.innerHeight / 2);

    const targetEl = document.elementFromPoint(mapX, mapY) ||
                     document.querySelector('canvas.widget-scene-canvas') ||
                     document.querySelector('canvas') ||
                     document.querySelector('#scene') ||
                     document.body;

    return { x: mapX, y: mapY, targetEl };
  }

  function dispatchPointerEvent(type, element, clientX, clientY, buttons = 0, movementX = 0, movementY = 0) {
    const eventInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      detail: type === 'pointerdown' ? 1 : 0,
      screenX: clientX + (window.screenX || 0),
      screenY: clientY + (window.screenY || 0),
      clientX,
      clientY,
      movementX,
      movementY,
      button: 0,
      buttons,
      which: buttons ? 1 : 0,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      width: 1,
      height: 1,
      pressure: buttons ? 0.5 : 0
    };

    try {
      element.dispatchEvent(new PointerEvent(type, eventInit));
    } catch (e) {}

    const mouseType = type.replace('pointer', 'mouse');
    try {
      element.dispatchEvent(new MouseEvent(mouseType, eventInit));
    } catch (e) {}
  }

  function dispatchKeyboardPan(direction, blockSize = 140) {
    const target = document.querySelector('canvas.widget-scene-canvas, canvas, #scene, div#content-container') || document.body;
    try { target.focus(); } catch (e) {}

    let key = 'ArrowRight';
    let keyCode = 39;
    if (direction === 'east') { key = 'ArrowRight'; keyCode = 39; }
    else if (direction === 'west') { key = 'ArrowLeft'; keyCode = 37; }
    else if (direction === 'south') { key = 'ArrowDown'; keyCode = 40; }
    else if (direction === 'north') { key = 'ArrowUp'; keyCode = 38; }

    const taps = Math.max(2, Math.min(5, Math.round(blockSize / 55)));
    for (let i = 0; i < taps; i++) {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, keyCode, which: keyCode, bubbles: true }));
      target.dispatchEvent(new KeyboardEvent('keyup', { key, code: key, keyCode, which: keyCode, bubbles: true }));
    }
  }

  async function dragMapBy(deltaX, deltaY, label = 'Panning Small Block') {
    const { x: startX, y: startY, targetEl } = getMapCenter();

    showVirtualCursor(startX, startY, label);
    await rawSleep(50);

    dispatchPointerEvent('pointerdown', targetEl, startX, startY, 1, 0, 0);
    updateVirtualCursor(startX, startY, true);
    await rawSleep(40);

    const steps = 12;
    const durationMs = 340;
    let prevX = startX;
    let prevY = startY;

    for (let i = 1; i <= steps; i++) {
      const progress = i / steps;
      const ease = 1 - Math.pow(1 - progress, 2);
      const currX = Math.round(startX + deltaX * ease);
      const currY = Math.round(startY + deltaY * ease);

      dispatchPointerEvent('pointermove', targetEl, currX, currY, 1, currX - prevX, currY - prevY);
      updateVirtualCursor(currX, currY, true);
      prevX = currX;
      prevY = currY;
      await rawSleep(Math.floor(durationMs / steps));
    }

    // Hold briefly before pointerup so Google Maps does not fling the camera past the small block
    await rawSleep(110);
    dispatchPointerEvent('pointerup', targetEl, prevX, prevY, 0, 0, 0);
    updateVirtualCursor(prevX, prevY, false);
    await rawSleep(70);

    hideVirtualCursor();
  }

  async function panMapHybrid(direction, blockSize) {
    let deltaX = 0;
    let deltaY = 0;
    let label = '';

    if (direction === 'east') {
      deltaX = -blockSize;
      label = `➡️ Small Block East (${blockSize}px)`;
    } else if (direction === 'west') {
      deltaX = blockSize;
      label = `⬅️ Small Block West (${blockSize}px)`;
    } else if (direction === 'south') {
      deltaY = -blockSize;
      label = `⬇️ Small Block South (${blockSize}px)`;
    } else if (direction === 'north') {
      deltaY = blockSize;
      label = `⬆️ Small Block North (${blockSize}px)`;
    }

    const beforeUrl = window.location.href;

    // 1. Smooth pointer drag with movementX/movementY
    await dragMapBy(deltaX, deltaY, label);

    // 2. Hybrid keyboard arrow reinforcement
    dispatchKeyboardPan(direction, blockSize);

    // 3. Wait up to 2.2s for Google Maps to settle camera & update URL
    await waitFor(() => window.location.href !== beforeUrl, TIMEOUTS.urlUpdate, 250);
  }

  // ==========================================
  // FEED DETECTION, DESERT CHECK & GENTLE SCROLL
  // ==========================================
  function findFeedContainer() {
    const feed = document.querySelector('div[role="feed"]');
    if (feed) return feed;

    const byAria = document.querySelector('div[aria-label*="Results for"], div[aria-label*="نتائج لـ"]');
    if (byAria) return byAria;

    const card = document.querySelector(CARD_SEL);
    if (card) {
      let parent = card.parentElement;
      while (parent && parent !== document.body) {
        const style = window.getComputedStyle(parent);
        if (
          (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          parent.scrollHeight > parent.clientHeight
        ) {
          return parent;
        }
        parent = parent.parentElement;
      }
    }

    return null;
  }

  function hasNoResults() {
    const bodyText = document.body?.innerText || '';
    if (NO_RESULTS_RE.test(bodyText)) return true;

    const alertEls = document.querySelectorAll('[role="alert"], [aria-live], [aria-label*="نتائج"], [aria-label*="results"]');
    for (const el of alertEls) {
      if (el.offsetParent === null) continue;
      const txt = `${el.innerText || ''} ${el.getAttribute('aria-label') || ''}`;
      if (NO_RESULTS_RE.test(txt)) return true;
    }
    return false;
  }

  function isEndOfList(feed) {
    if (!feed) return true;
    const badge = feed.querySelector('.HJaStb, .PbZDve');
    if (badge && window.getComputedStyle(badge).display !== 'none') return true;
    return END_OF_LIST_RE.test(feed.innerText || '');
  }

  function feedSignature() {
    const feed = findFeedContainer();
    if (!feed) return 'none';
    return Array.from(feed.querySelectorAll('a.hfpxzc, a[href*="/maps/place/"]'))
      .slice(0, 4)
      .map(a => a.getAttribute('href') || '')
      .join('|') || 'empty';
  }

  function parseVisibleCards() {
    const cards = document.querySelectorAll(CARD_SEL);
    const parsed = [];
    cards.forEach(card => {
      try {
        const item = parseCard(card);
        if (item && item.title) parsed.push(item);
      } catch (e) {}
    });
    return parsed;
  }

  /**
   * Deduplicate against `S.seen` and stream new items to background storage
   */
  function collectNewItems(items) {
    const fresh = [];
    for (const item of items) {
      const key = item.placeId || item.url || `${item.title}|${item.phone || ''}|${item.lat || ''}|${item.lon || ''}`;
      if (!S.seen.has(key)) {
        S.seen.add(key);
        fresh.push(item);
      }
    }
    if (fresh.length > 0) {
      send('BATCH_EXTRACTED', { items: fresh });
    }
    return fresh.length;
  }

  /**
   * 4-Way Desert / Empty Block Detector:
   * Checks immediately (before any scrolling or zooming in!) whether the current block is desert:
   * 1. Explicit "No results found" / "لا توجد نتائج" in DOM.
   * 2. No feed container and no cards rendered.
   * 3. Google Maps auto-zoomed way out (>0.85 levels) after "Search this area" because local desert had 0 places.
   * 4. Visible cards have coordinates, and 0 of them fall inside the current block's viewport bounds.
   * 5. Feed did not refresh after moving to this block AND 0 new unseen cards exist.
   */
  function evaluateBlockDesert(preView, postView, feedRefreshed, isFirstBlock) {
    if (hasNoResults()) {
      return { isDesert: true, reason: 'لم يتم العثور على نتائج', inViewCount: 0, newCount: 0 };
    }

    const items = parseVisibleCards();
    if (items.length === 0) {
      return { isDesert: true, reason: 'Empty feed (0 cards)', inViewCount: 0, newCount: 0 };
    }

    // Collect any genuinely new items already visible at the top of the list
    const newCount = collectNewItems(items);

    // Check if Google Maps forcibly zoomed out because this desert block had 0 local results
    const autoZoomedOut = preView && postView && (postView.z < preView.z - 0.85);

    // Check how many visible cards lie inside the block's target viewport bounds
    const referenceView = preView || postView || readView();
    const bounds = viewBounds(referenceView, 1.25);
    let withCoords = 0;
    let inViewCount = 0;

    for (const it of items) {
      const inside = inBounds(it, bounds);
      if (inside !== null) {
        withCoords++;
        if (inside) inViewCount++;
      }
    }

    // If cards have coordinates and NONE are inside this block's viewport, they are stale results from a distant city
    if (withCoords > 0 && inViewCount === 0) {
      return { isDesert: true, reason: '0 results inside block coordinates', inViewCount: 0, newCount };
    }

    // If Google auto-zoomed out and no new local cards appeared
    if (autoZoomedOut && newCount === 0) {
      return { isDesert: true, reason: 'Auto-zoomed out from empty desert', inViewCount, newCount: 0 };
    }

    // After the first block, if neither the feed refreshed nor any new unseen items appeared at the top
    if (!isFirstBlock && !feedRefreshed && newCount === 0) {
      return { isDesert: true, reason: 'No new places in block', inViewCount: 0, newCount: 0 };
    }

    return { isDesert: false, reason: 'Populated block', inViewCount: inViewCount || items.length, newCount };
  }

  /**
   * Gentle, limited list scrolling (NO huge scroll down, NO reload!).
   * Scrolls at most `maxPasses` short steps and stops immediately if no new items load.
   */
  async function scrollFeedGently(maxPasses, labelPrefix = 'Block') {
    const feed = findFeedContainer();
    if (!feed) return 0;

    let totalAdded = 0;
    let consecutiveZero = 0;

    for (let pass = 1; pass <= maxPasses; pass++) {
      if (!S.running || hasNoResults()) break;
      if (isEndOfList(feed)) {
        sendStatus(`✅ ${labelPrefix}: Reached end of short list at pass ${pass}/${maxPasses}.`);
        break;
      }

      // Gentle human-like scroll step (55% - 80% of visible feed height, ~320-450px)
      const stepPx = Math.round(feed.clientHeight * (0.55 + Math.random() * 0.25));
      feed.scrollBy({ top: stepPx, behavior: 'smooth' });
      feed.dispatchEvent(new Event('scroll', { bubbles: true }));

      await wait(rand(S.profile.action));

      const added = collectNewItems(parseVisibleCards());
      totalAdded += added;
      sendStatus(`📜 ${labelPrefix}: Gentle scroll ${pass}/${maxPasses} (+${added} new leads)`);

      if (added === 0) {
        consecutiveZero++;
        if (consecutiveZero >= 1) break; // Stop immediately instead of scrolling endlessly
      } else {
        consecutiveZero = 0;
      }
    }

    return totalAdded;
  }

  function parseCard(card) {
    const titleEl = card.querySelector('.fontHeadlineSmall, .qBF1Pd, h3, [role="heading"]');
    const title = titleEl ? titleEl.textContent.trim() : '';
    if (!title) return null;

    const linkEl = card.querySelector('a.hfpxzc, a[href*="/maps/place/"]');
    let url = linkEl ? linkEl.getAttribute('href') : '';
    if (url && url.startsWith('/')) {
      url = window.location.origin + url;
    }

    let lat = null;
    let lon = null;
    if (url) {
      const matchCoordinates = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ||
                               url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
      if (matchCoordinates) {
        lat = parseFloat(matchCoordinates[1]);
        lon = parseFloat(matchCoordinates[2]);
      }
    }

    let placeId = '';
    const cidMatch = url.match(/0x[0-9a-fA-F]+:0x[0-9a-fA-F]+/);
    if (cidMatch) {
      placeId = cidMatch[0];
    } else {
      placeId = `${title}|${lat || ''}|${lon || ''}`;
    }

    let rating = '';
    let reviewsCount = '';
    const ratingEl = card.querySelector('.MW4etd, span[aria-label*="stars"], span[aria-label*="نجوم"]');
    if (ratingEl) rating = ratingEl.textContent.trim();

    const reviewsEl = card.querySelector('.UY7F9, span[aria-label*="reviews"], span[aria-label*="مراجعة"]');
    if (reviewsEl) {
      const countMatch = reviewsEl.textContent.match(/\(?([\d,]+)\)?/);
      if (countMatch) reviewsCount = countMatch[1].replace(/,/g, '');
    }

    let phone = '';
    const phoneEl = card.querySelector('.UsdlK, [data-tooltip*="phone"], [data-tooltip*="هاتف"]');
    if (phoneEl) {
      phone = phoneEl.textContent.trim();
    } else {
      const text = card.textContent || '';
      const phoneMatch = text.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}/);
      if (phoneMatch && phoneMatch[0].length >= 7) phone = phoneMatch[0].trim();
    }

    let category = '';
    let address = '';
    const textBlocks = card.querySelectorAll('.W4Efsd');
    if (textBlocks.length > 0) {
      const fullDetails = Array.from(textBlocks).map(t => t.textContent.trim()).filter(Boolean);
      if (fullDetails.length > 0) {
        const parts = fullDetails[0].split('·').map(s => s.trim());
        if (parts.length > 0) category = parts[0];
        if (parts.length > 1) address = parts[1];
      }
      if (!address && fullDetails.length > 1) {
        address = fullDetails[1].replace(/·/g, '').trim();
      }
    }

    let website = '';
    const websiteEl = card.querySelector('a.lcr4fd, a[data-value*="Website"], a[aria-label*="Website"], a[aria-label*="الموقع الإلكتروني"]');
    if (websiteEl) {
      let rawHref = websiteEl.getAttribute('href') || '';
      if (rawHref.includes('/url?q=')) {
        try {
          const parsed = new URL(rawHref, window.location.origin);
          website = parsed.searchParams.get('q') || rawHref;
        } catch {
          website = rawHref;
        }
      } else {
        website = rawHref;
      }
    }

    return {
      title,
      category,
      phone,
      rating,
      reviewsCount,
      address,
      website,
      lat,
      lon,
      placeId,
      url,
      scrapedArea: S.space || 'Selected Governorate'
    };
  }

  // ==========================================
  // "RE-SEARCH ON CURRENT ZONE" TRIGGER (NO RELOAD)
  // ==========================================
  function findSearchThisAreaBtn() {
    const searchAreaSelectors = [
      'button[data-value*="Search this area"]',
      'button[data-value*="Search here"]',
      'button[data-value*="البحث في هذه المنطقة"]',
      'button[data-value*="البحث في هذا النطاق"]',
      'button[data-value*="إعادة البحث"]',
      'button[aria-label*="Search this area"]',
      'button[aria-label*="Search here"]',
      'button[aria-label*="البحث في هذه المنطقة"]',
      'button[aria-label*="البحث في هذا النطاق"]',
      'button[aria-label*="إعادة البحث"]',
      'button[jsaction*="searchhere"]',
      'button[jsaction*="pane.searchhere"]',
      'button[jsaction*="mouseover:pane.searchhere"]',
      'div[jsaction*="searchhere"] button',
      'button.e2G3jf',
      'button.NhBT4e',
      'button.kFsXvd',
      '.NhBT4e'
    ];

    for (const sel of searchAreaSelectors) {
      const btn = document.querySelector(sel);
      if (btn && btn.offsetParent !== null) return btn;
    }

    const buttons = document.querySelectorAll('button');
    for (const btn of buttons) {
      const text = (btn.textContent || '').trim().toLowerCase();
      if (
        text.includes('search this area') ||
        text.includes('search here') ||
        text.includes('re-search') ||
        text.includes('إعادة البحث في هذا النطاق') ||
        text.includes('إعادة البحث في هذه المنطقة') ||
        text.includes('البحث في هذا النطاق') ||
        text.includes('البحث في هذه المنطقة') ||
        text.includes('إعادة البحث هنا') ||
        text.includes('البحث هنا') ||
        text.includes('بحث في هذا النطاق')
      ) {
        if (btn.offsetParent !== null) return btn;
      }
    }

    return null;
  }

  function simulateFullClick(element) {
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const clientX = rect.left + rect.width / 2;
    const clientY = rect.top + rect.height / 2;

    const origOutline = element.style.outline;
    const origBoxShadow = element.style.boxShadow;
    element.style.outline = '3px solid #2563eb';
    element.style.boxShadow = '0 0 16px rgba(37, 99, 235, 0.9)';
    setTimeout(() => {
      element.style.outline = origOutline;
      element.style.boxShadow = origBoxShadow;
    }, 1000);

    const eventOpts = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX,
      clientY,
      button: 0,
      buttons: 1
    };

    element.dispatchEvent(new PointerEvent('pointerdown', eventOpts));
    element.dispatchEvent(new MouseEvent('mousedown', eventOpts));
    element.dispatchEvent(new PointerEvent('pointerup', { ...eventOpts, buttons: 0 }));
    element.dispatchEvent(new MouseEvent('mouseup', { ...eventOpts, buttons: 0 }));
    element.click();

    const child = element.querySelector('span, div');
    if (child) child.click();
  }

  /**
   * Click the floating "Search this area" button ONLY (never reloads via #searchbox-searchbutton).
   * Returns `true` if the feed refreshed or no-results appeared.
   */
  async function triggerSearchThisArea() {
    const beforeSig = feedSignature();
    const hadNoResultsBefore = hasNoResults();
    const btn = await waitFor(findSearchThisAreaBtn, TIMEOUTS.searchBtn, 250);

    if (!btn) {
      return false;
    }

    // Cooldown before triggering search to prevent Google rate-limiting
    await wait(rand(S.profile.search));
    S.stats.searches++;

    sendStatus('🔄 Clicking "Re-search on current zone" (إعادة البحث في هذا النطاق)...');
    simulateFullClick(btn);

    // Give Google Maps time to fire the search request and update the DOM
    await wait(1300);

    const changed = await waitFor(
      () => {
        if (feedSignature() !== beforeSig) return true;
        if (!hadNoResultsBefore && hasNoResults()) return true;
        return false;
      },
      hadNoResultsBefore ? 2800 : TIMEOUTS.refresh,
      350
    );
    return !!(changed || hasNoResults());
  }

  // ==========================================
  // MULTI-LEVEL ZOOM IN / ZOOM OUT BLOCK EXPLORATION
  // ==========================================
  async function explorePopulatedBlockWithZoomCycle() {
    const startView = readView();
    const baseZ = startView ? Math.round(startView.z) : S.baseZoom;
    const zoomSteps = Math.max(1, Math.min(4, S.maxZoom - baseZ));
    let zoomedInCount = 0;

    S.stats.zoomCycles++;

    try {
      for (let step = 1; step <= zoomSteps; step++) {
        if (!S.running) break;

        // 1. Zoom IN one level deeper into this populated block
        await triggerZoomIn(1);
        zoomedInCount++;

        const preSubView = readView();
        const refreshed = await triggerSearchThisArea();
        const postSubView = readView();

        // 2. Check if this deeper sub-zoom patch has "لم يتم العثور على نتائج" or is empty/desert
        const subCheck = evaluateBlockDesert(preSubView, postSubView, refreshed, false);
        if (subCheck.isDesert || hasNoResults()) {
          sendStatus(`🏜️ "${subCheck.reason}" at sub-zoom +${step} — skipping block!`);
          break;
        }

        // 3. Gentle short scroll (at most 2 passes at sub-zoom level)
        const subBudget = Math.max(1, Math.min(2, S.scrollBudget - 1));
        await scrollFeedGently(subBudget, `Zoom +${step} (${Math.round(postSubView?.z || baseZ + step)}z)`);
        if (hasNoResults()) break;

        // 4. At the deepest zoom level, do a small micro-pan East & West to cover smaller sub-blocks
        if (step === zoomSteps) {
          const microStep = Math.max(70, Math.round(S.blockSize * 0.6));
          await panMapHybrid('east', microStep);
          const microPre = readView();
          const microRef = await triggerSearchThisArea();
          const microCheck = evaluateBlockDesert(microPre, readView(), microRef, false);
          if (!microCheck.isDesert && !hasNoResults()) {
            await scrollFeedGently(1, 'Micro-Block East');
          }
          await panMapHybrid('west', microStep);
        }
      }
    } finally {
      // 5. Always Zoom OUT back to base grid level before moving to the next block
      if (zoomedInCount > 0 && S.running) {
        await triggerZoomOut(zoomedInCount);
        await syncZoomLevel(baseZ);
      }
    }
  }

  // ==========================================
  // ANTI-BLOCK GUARDS & MAIN SMALL-BLOCK GRID LOOP
  // ==========================================
  function captchaVisible() {
    return !!document.querySelector('iframe[src*="recaptcha"], form#captcha-form, #recaptcha') ||
      /unusual traffic|حركة مرور غير عادية/i.test(document.title);
  }

  async function guardAgainstBlock() {
    if (!captchaVisible()) return;
    S.paused = true;
    send('PAUSE_SCRAPER', {
      statusText: '⛔ CAPTCHA / Unusual traffic detected. Solve it in Google Maps, wait 2–3 min, then press Resume.'
    });
    await wait(1000);
  }

  async function processSingleBlock(isFirstBlock) {
    const preView = readView();
    if (preView && isFirstBlock) {
      S.baseZoom = Math.round(preView.z);
    }

    // 1. Trigger "Search this area" if we moved to a new block
    let refreshed = false;
    if (!isFirstBlock) {
      refreshed = await triggerSearchThisArea();
    } else {
      // Wait for initial search feed on first block
      await waitFor(() => findFeedContainer() || hasNoResults(), TIMEOUTS.feed, 400);
      refreshed = true;
    }

    const postView = readView();

    // 2. DESERT CHECK (before any scrolling or zooming in!)
    const desertCheck = evaluateBlockDesert(preView, postView, refreshed, isFirstBlock);
    if (desertCheck.isDesert) {
      S.stats.desertsSkipped++;
      sendStatus(`🏜️ Desert / Empty Block (${desertCheck.reason}) — Ignored immediately!`);
      // If Google Maps auto-zoomed out on the empty desert search, restore base zoom
      if (preView && postView && postView.z < preView.z - 0.85) {
        await syncZoomLevel(S.baseZoom);
      }
      return;
    }

    // 3. Populated Block: Gentle limited scroll (NO huge scroll down!)
    sendStatus(`🏙️ Populated block (${desertCheck.inViewCount} local places) — reading gently...`);
    await scrollFeedGently(S.scrollBudget, 'Base Block');

    if (hasNoResults()) {
      S.stats.desertsSkipped++;
      sendStatus('🏜️ "لم يتم العثور على نتائج" detected — skipping block immediately!');
      return;
    }

    // 4. Multi-Level Zoom In / Zoom Out exploration inside this populated block
    await explorePopulatedBlockWithZoomCycle();

    S.stats.blocksDone++;
    S.blocksSinceBreak++;
  }

  async function runSmallBlockGrid() {
    sendStatus(`Waiting for "${S.space}" results to load...`);
    await waitFor(() => findFeedContainer() || hasNoResults(), TIMEOUTS.feed, 400);

    // Ensure initial zoom is at least 14z so blocks are small and well-defined
    const initView = readView();
    if (initView && initView.z < 13.5) {
      await triggerZoomIn(Math.min(3, Math.round(14 - initView.z)));
      await triggerSearchThisArea();
    }

    let isFirstBlock = S.currentRow === 0 && S.currentCol === 0 && S.stats.blocksDone === 0 && S.stats.desertsSkipped === 0;

    while (S.running && S.currentRow < S.gridRows) {
      await guardAgainstBlock();

      // Periodic Anti-Block Rest Break
      if (S.blocksSinceBreak >= S.profile.breakEvery) {
        S.blocksSinceBreak = 0;
        await countdownBreak(rand(S.profile.breakMs), '☕ Anti-block timeout cooldown');
      }

      // Process current block with per-block watchdog timeout
      try {
        S.deadline = Date.now() + TIMEOUTS.blockWatchdog;
        await processSingleBlock(isFirstBlock);
        isFirstBlock = false;
        S.failures = 0;
      } catch (err) {
        if (err instanceof Stopped) throw err;
        S.failures++;
        console.warn('[Pro Scraper] Block warning:', err.message);
        if (S.failures >= 5) {
          finish(`⛔ Auto-paused after ${S.failures} consecutive timeouts. Wait a few minutes and Resume.`);
          return;
        }
        await countdownBreak(Math.min(15000 * S.failures, 60000), `⚠️ Timeout recovery backoff`);
      } finally {
        S.deadline = 0;
      }

      if (!S.running) break;

      // Advance to next small block in serpentine / lawnmower order
      const atRowEnd = S.movingEast
        ? S.currentCol >= S.gridCols - 1
        : S.currentCol <= 0;

      if (!atRowEnd) {
        const dir = S.movingEast ? 'east' : 'west';
        S.currentCol += S.movingEast ? 1 : -1;
        saveProgress();
        await wait(rand(S.profile.blockCooldown));
        await panMapHybrid(dir, S.blockSize);
      } else {
        S.currentRow++;
        if (S.currentRow >= S.gridRows) {
          saveProgress();
          break;
        }
        S.movingEast = !S.movingEast;
        saveProgress();
        await wait(rand(S.profile.blockCooldown));
        await panMapHybrid('south', S.blockSize);
      }
    }

    if (S.running) {
      finish(`✅ Completed ${S.space}: ${S.stats.blocksDone} populated blocks scraped, ${S.stats.desertsSkipped} desert blocks skipped!`);
    }
  }

  function finish(statusText) {
    S.running = false;
    S.paused = false;
    hideVirtualCursor();
    hideFreeModePill();
    send('STOP_SCRAPER', { statusText, blockInfo: formatBlockInfo() });
  }

  // ==========================================
  // FREE MODE (USER SCROLLS & SEARCHES, AUTO-EXTRACT ONLY)
  // ==========================================
  let freeModePillEl = null;

  function updateFreeModePill(lastAdded = 0) {
    if (!freeModePillEl) {
      freeModePillEl = document.createElement('div');
      freeModePillEl.id = 'gmaps-free-mode-pill';
      freeModePillEl.style.cssText = `
        position: fixed;
        bottom: 20px;
        left: 20px;
        z-index: 999999;
        pointer-events: none;
        background: #0f172a;
        color: #f8fafc;
        border: 2px solid #22c55e;
        border-radius: 999px;
        padding: 8px 14px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 12px;
        font-weight: 600;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
        display: flex;
        align-items: center;
        gap: 8px;
        transition: transform 0.15s ease, border-color 0.2s ease;
      `;
      document.body.appendChild(freeModePillEl);
    }
    freeModePillEl.style.display = 'flex';
    const statusLabel = S.paused ? '⏸️ Free Mode Paused' : '🖐️ Free Mode Auto-Extracting';
    const pulseText = lastAdded > 0 ? ` · ✨ +${lastAdded} new!` : '';
    const nextText = `${statusLabel} · Total: ${S.seen.size} (+${S.freeAddedCount} this session)${pulseText}`;
    if (freeModePillEl.textContent !== nextText) {
      freeModePillEl.textContent = nextText;
    }
    if (lastAdded > 0) {
      freeModePillEl.style.transform = 'scale(1.06)';
      setTimeout(() => {
        if (freeModePillEl) freeModePillEl.style.transform = 'scale(1)';
      }, 250);
    }
  }

  function hideFreeModePill() {
    if (freeModePillEl) freeModePillEl.style.display = 'none';
  }

  /**
   * Also extract details if the user clicks on a single place card/marker in Free Mode
   */
  function parseOpenPlacePanel() {
    const titleEl = document.querySelector('h1.DUwDvf');
    if (!titleEl || titleEl.offsetParent === null) return null;
    const title = titleEl.textContent.trim();
    if (!title) return null;

    const url = window.location.href;
    const coords = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    const lat = coords ? parseFloat(coords[1]) : null;
    const lon = coords ? parseFloat(coords[2]) : null;
    const cidMatch = url.match(/0x[0-9a-fA-F]+:0x[0-9a-fA-F]+/);
    const placeId = cidMatch ? cidMatch[0] : `${title}|${lat || ''}|${lon || ''}`;

    const catEl = document.querySelector('button.DkEaL, [jsaction*="pane.rating.category"]');
    const category = catEl ? catEl.textContent.trim() : '';

    const ratingEl = document.querySelector('div.F7nice span[aria-hidden="true"], .MW4etd');
    const rating = ratingEl ? ratingEl.textContent.trim() : '';

    const reviewsEl = document.querySelector('div.F7nice span[aria-label*="reviews"], div.F7nice span[aria-label*="مراجعة"], .UY7F9');
    let reviewsCount = '';
    if (reviewsEl) {
      const m = (reviewsEl.getAttribute('aria-label') || reviewsEl.textContent || '').match(/([\d,]+)/);
      if (m) reviewsCount = m[1].replace(/,/g, '');
    }

    const phoneBtn = document.querySelector('button[data-item-id*="phone:tel:"], [data-tooltip*="هاتف"], [data-tooltip*="phone"]');
    let phone = '';
    if (phoneBtn) {
      const dataId = phoneBtn.getAttribute('data-item-id') || '';
      phone = dataId.includes('phone:tel:')
        ? dataId.replace('phone:tel:', '').trim()
        : (phoneBtn.textContent || '').replace(/[^\d+\s()-]/g, '').trim();
    }

    const addrBtn = document.querySelector('button[data-item-id="address"], [data-tooltip*="عنوان"], [data-tooltip*="address"]');
    const address = addrBtn ? addrBtn.textContent.trim() : '';

    const webLink = document.querySelector('a[data-item-id="authority"], a[aria-label*="Website"], a[aria-label*="الموقع الإلكتروني"]');
    const website = webLink ? (webLink.getAttribute('href') || '') : '';

    return {
      title,
      category,
      phone,
      rating,
      reviewsCount,
      address,
      website,
      lat,
      lon,
      placeId,
      url,
      scrapedArea: S.space || 'Free Mode'
    };
  }

  /**
   * Free Mode loop: NO auto-scrolling, NO auto-panning, NO auto-zooming.
   * Watches user scroll & DOM changes and auto-extracts every visible card or place.
   */
  async function runFreeMode() {
    updateFreeModePill(0);
    sendStatus('🖐️ Free Mode active — scroll, pan, or search anywhere on Google Maps and leads will auto-extract!');

    const scanNow = () => {
      if (!S.running || S.paused || S.scraperMode !== 'free') return;

      // Sync area label if user typed a new search in Google Maps search box
      const searchInput = document.querySelector('#searchboxinput');
      if (searchInput && searchInput.value.trim()) {
        S.space = searchInput.value.trim();
      }

      const items = parseVisibleCards();
      const singlePlace = parseOpenPlacePanel();
      if (singlePlace) items.push(singlePlace);

      const added = collectNewItems(items);
      if (added > 0) {
        S.freeAddedCount += added;
        updateFreeModePill(added);
        sendStatus(`🖐️ Free Mode: Auto-extracted +${added} new leads (Session: +${S.freeAddedCount}, Total: ${S.seen.size})`);
      } else {
        updateFreeModePill(0);
      }
    };

    let debounceTimer = null;
    const triggerDebouncedScan = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(scanNow, 180);
    };

    const observer = new MutationObserver(triggerDebouncedScan);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('scroll', triggerDebouncedScan, true);

    try {
      scanNow();
      while (S.running && S.scraperMode === 'free') {
        await rawSleep(900);
        if (!S.paused) scanNow();
        else updateFreeModePill(0);
      }
    } finally {
      observer.disconnect();
      window.removeEventListener('scroll', triggerDebouncedScan, true);
      if (debounceTimer) clearTimeout(debounceTimer);
      hideFreeModePill();
    }
  }

  /**
   * Initialize or resume session, pre-loading already-scraped records into `S.seen`
   */
  async function startScraperSession(state) {
    if (S.running) return;
    S.running = true;
    S.paused = false;
    S.scraperMode = state.scraperMode || 'auto';
    S.freeAddedCount = 0;

    // Load existing records so we never re-emit or miscount already-scraped clinics
    try {
      const { scrapedRecords = [] } = await chrome.storage.local.get('scrapedRecords');
      scrapedRecords.forEach(r => {
        const key = r.placeId || r.url || `${r.title}|${r.phone || ''}|${r.lat || ''}|${r.lon || ''}`;
        if (key) S.seen.add(key);
      });
    } catch (e) {}

    S.query = state.query || '';
    S.space = state.space || '';
    S.bbox = state.bbox || null;
    S.blockSize = state.blockSize || 140;
    S.gridCols = state.gridCols || 6;
    S.gridRows = state.gridRows || 6;
    S.baseZoom = state.initialCoords?.zoom || 14;
    S.maxZoom = state.maxZoom || 17;
    S.scrollBudget = state.scrollBudget || 3;
    S.profile = PROFILES[state.profile] || PROFILES.safe;

    // Restore progress if resuming
    S.currentRow = state.progress?.currentRow || 0;
    S.currentCol = state.progress?.currentCol || 0;
    S.movingEast = state.progress?.movingEast !== undefined ? state.progress.movingEast : true;
    S.stats = state.progress?.stats || {
      blocksDone: 0,
      desertsSkipped: 0,
      zoomCycles: 0,
      searches: 0
    };
    S.failures = 0;
    S.blocksSinceBreak = 0;

    if (S.scraperMode === 'free') {
      runFreeMode().catch(err => {
        if (err instanceof Stopped) return;
        console.error('[Pro Scraper] Free mode error:', err);
        finish(`❌ Error: ${err.message}`);
      });
      return;
    }

    runSmallBlockGrid().catch(err => {
      if (err instanceof Stopped) return;
      console.error('[Pro Scraper] Fatal engine error:', err);
      finish(`❌ Error: ${err.message}`);
    });
  }

  // Auto-boot from storage if an active scraping session is in progress
  chrome.storage.local.get(['scraperState']).then(({ scraperState }) => {
    if (scraperState && scraperState.status === 'RUNNING') {
      console.log('[Pro Scraper] Auto-starting governorate session from storage:', scraperState);
      startScraperSession(scraperState);
    }
  }).catch(() => {});

  // Runtime message listener
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message.action) {
      case 'PING':
        sendResponse({ status: 'PONG' });
        break;

      case 'EXECUTE_START':
        startScraperSession(message.payload || {});
        sendResponse({ success: true });
        break;

      case 'EXECUTE_PAUSE':
        S.paused = true;
        sendResponse({ success: true });
        break;

      case 'EXECUTE_RESUME':
        if (S.running) {
          S.paused = false;
          sendStatus('Resuming scraping...');
        } else {
          startScraperSession(message.payload || {});
        }
        sendResponse({ success: true });
        break;

      case 'EXECUTE_STOP':
        S.running = false;
        S.paused = false;
        hideVirtualCursor();
        hideFreeModePill();
        sendResponse({ success: true });
        break;

      case 'EXECUTE_CLEAR':
        S.seen.clear();
        S.freeAddedCount = 0;
        if (S.running && S.scraperMode === 'free') updateFreeModePill(0);
        sendResponse({ success: true });
        break;

      default:
        sendResponse({ error: 'Unknown action' });
    }
    return true;
  });
})();
