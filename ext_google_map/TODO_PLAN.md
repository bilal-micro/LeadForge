# TODO_PLAN.md: Google Maps Scraper Enhancement Plan

## Objective
Enhance the Google Maps Scraper Chrome Extension to:
1. Allow users to select a space (e.g., governorate / administrative region / custom area) and automatically start scrolling the Google Maps results feed to extract comprehensive data (companies, clinics, etc.).
2. Automate the "Search this area" ("البحث في هذه المنطقة") mechanism by systematically panning / navigating across the map space and re-querying the viewport.
3. Continuously extract, normalize, and deduplicate business records during navigation and provide clean, robust exports to CSV (with UTF-8 BOM for Arabic support) and Excel (.xlsx).

---

### Phase 1: Architecture, Storage & Extension Core Setup

**Task 1.1: Extension Configuration & Manifest Upgrade**
- [x] Step 1: Update `manifest.json` with appropriate permissions (`storage`, `tabs`, `scripting`, `activeTab`), proper host permissions, content script declarations for Google Maps, and clean extension metadata.
- [x] Step 2: Ensure background service worker and content scripts are configured to handle persistent messaging and tab lifecycle events.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 1.2: Background Service Worker & Session State Management**
- [x] Step 1: Refactor `config/background.js` to manage scraper session state (Idle, Running, Paused, Stopped) using `chrome.storage.local`.
- [x] Step 2: Implement robust message routing between popup and content scripts for real-time item streaming, navigation commands, and error handling.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

---

### Phase 2: Google Maps Content Script - Scroller & Extraction Engine

**Task 2.1: Robust Feed Detection & Smooth Scrolling Engine**
- [x] Step 1: Implement dynamic container detection in `config/content.js` for Google Maps search results feed (`div[role="feed"]` with resilient fallbacks).
- [x] Step 2: Implement humanized incremental auto-scrolling with debounce, dynamic height verification, and reliable end-of-feed detection.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 2.2: Multi-Attribute Business Card Extractor & Normalizer**
- [x] Step 1: Build a resilient card parser in `config/content.js` with fallback selectors to extract Title, Category, Rating, Reviews, Phone, Address, Coordinates, Website, and Google Maps URL.
- [x] Step 2: Implement in-page batch deduplication and send extracted records incrementally to the background/popup.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

---

### Phase 3: Map Navigation & "Search This Area" Automation

**Task 3.1: "Search This Area" Button Detection & Trigger Mechanism**
- [x] Step 1: Implement reliable detection and automatic clicking of Google Maps' "Search this area" button (supporting multi-language labels like "Search this area" and "البحث في هذه المنطقة", aria attributes, and button selectors).
- [x] Step 2: Create a listener that detects when the feed reloads with new results following the "Search this area" action.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 3.2: Automated Area Navigation & Grid Panning Engine**
- [x] Step 1: Implement an automated map navigation engine capable of systematically panning the map across the selected space (governorate/area) or stepping through target sub-districts/coordinates.
- [x] Step 2: Coordinate the autonomous loop: Pan/Navigate -> Trigger "Search this area" -> Auto-scroll feed to bottom -> Extract cards -> Repeat until area coverage is complete.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

---

### Phase 4: Popup User Interface & Governorate Control Panel

**Task 4.1: UI Redesign for Space/Governorate Selection & Live Controls**
- [x] Step 1: Upgrade `app/popup.html` and `app/popup.css` with input controls for business category/query, governorate/region selector, navigation mode settings, and action buttons (Start, Pause, Resume, Stop).
- [x] Step 2: Add live scraping metrics (total items count, unique items count, current governorate/sub-area, live status badge) and responsive preview table.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 4.2: Popup Controller & Real-Time Data Synchronization**
- [x] Step 1: Rewrite `app/popup.js` to coordinate user actions with background and content scripts, render streamed records in real-time, and manage session persistence.
- [x] Step 2: Implement optional background enrichment for social links and phone verification with timeouts and rate control.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

---

### Phase 5: Data Deduplication, Export & End-to-End Verification

**Task 5.1: High-Performance CSV & Excel Export Engine**
- [x] Step 1: Implement an RFC 4180-compliant CSV generator with UTF-8 BOM (`\uFEFF`) support for seamless Arabic and multilingual display in Microsoft Excel.
- [x] Step 2: Integrate Excel (.xlsx) direct export using the included `xlsx.full.min.js` library with auto-fitted column widths.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 5.2: End-to-End Integration Testing & Validation**
- [x] Step 1: Perform complete static code analysis, message passing verification, selector validity checks, and edge case testing (empty results, slow networks, map pan boundaries).
- [x] Step 2: Verify code quality, clean up legacy debug logs, and ensure seamless extension loading in Chrome.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

---

### Phase 6: Static 300px Block Grid Lawnmower Navigation & Area Coverage

**Task 6.1: Precision Mouse Cursor Drag Engine (Pointer & Mouse Events)**
- [x] Step 1: Implement precision pointer and mouse drag dispatch (`pointerdown`, interpolated `pointermove` steps, `pointerup`) on the Google Maps canvas with a visible virtual cursor indicator.
- [x] Step 2: Ensure drag calculations target the right-hand map viewport area rather than the left results panel.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 6.2: Governorate Lawnmower / Snake Block Grid Traversal**
- [x] Step 1: Build a systematic lawnmower/serpentine grid navigation engine (traversing across rows by fixed 300px blocks, shifting vertically, and reversing direction) to comprehensively cover the entire governorate.
- [x] Step 2: Coordinate the loop: Pan 300px block -> Trigger "Search this area" -> Wait for feed refresh -> Scroll and extract cards -> Continue to next block until all blocks are covered.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 6.3: UI Controls for Block Size & Grid Steps**
- [x] Step 1: Add UI controls in `app/popup.html` and `app/popup.js` to configure block step size (default 300px) and total blocks to explore.
- [x] Step 2: Display live block progress (e.g., "Block 4 of 16 (Row 1, Column 4)") and current pan direction.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

---

### Phase 7: All 27 Egypt Governorates & Deep Zoom In/Out Map Exploration Engine

**Task 7.1: Comprehensive 27 Egypt Governorates Database & UI Integration**
- [x] Step 1: Add all 27 Egyptian governorates (Cairo, Giza, Alexandria, Qalyubia, Port Said, Suez, Ismailia, Damietta, Dakahlia, Sharqia, Kafr El Sheikh, Gharbia, Monufia, Beheira, Faiyum, Beni Suef, Minya, Asyut, Sohag, Qena, Luxor, Aswan, Red Sea, New Valley, Matrouh, North Sinai, South Sinai) with exact coordinates and central neighborhoods in `app/popup.html` and `app/popup.js`.
- [x] Step 2: Implement quick search / filtering in the governorate dropdown for instant access.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 7.2: Automated Zoom In / Zoom Out Controls & Deep Street-Level Exploration**
- [x] Step 1: Implement direct Google Maps UI Zoom In (`#widget-zoom-in`, `button[aria-label="Zoom in"]`, `button[aria-label="تكبير"]`) and Zoom Out (`#widget-zoom-out`, `button[aria-label="Zoom out"]`, `button[aria-label="تصغير"]`) triggers in `config/content.js`.
- [x] Step 2: Implement multi-level zoom scanning (initial governorate overview -> zoom in to street/district level at zoom 14-15z to reveal maximum hidden local clinics -> scan block -> zoom out / pan to adjacent district).
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 7.3: Hybrid Map UI Navigation (Pointer Drag + UI Buttons + Keyboard Arrow Keys)**
- [x] Step 1: Reinforce map movement by combining simulated cursor drags with Google Maps keyboard navigation (`ArrowRight`, `ArrowLeft`, `ArrowUp`, `ArrowDown`) on `#scene` to ensure map camera moves reliably even if WebGL restricts pointer events.
- [x] Step 2: Verify and trigger the "Search this area" button after every zoom or pan movement to refresh the feed with newly revealed clinics.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

---

### Phase 8: Guaranteed Re-Search in Current Zone ("إعادة البحث في هذا النطاق") Automation

**Task 8.1: Multi-Selector Button Target & Full Event Dispatch Chain**
- [x] Step 1: Expand "Search this area" / "إعادة البحث في هذا النطاق" detection with comprehensive selectors (`button[data-value*="البحث"]`, `button[aria-label*="البحث"]`, `button[jsaction*="searchhere"]`, floating pill containers, and multilingual text matches).
- [x] Step 2: Dispatch full event chain (`pointerdown`, `mousedown`, `pointerup`, `mouseup`, `click`) to both the button and its inner text spans with a visual highlight indicator.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 8.2: Infallible Search-Box Fallback Re-query for Current Zone**
- [x] Step 1: If the floating pill button is absent or delayed after map movement, automatically click `#searchbox-searchbutton` / submit current viewport query to forcibly re-search the active map zone.
- [x] Step 2: Wait for feed refresh animation and new card rendering before initiating next scroll pass.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

---

### Phase 9: Governorate-Wide Search, Desert Skipping, Adaptive Zoom Blocks & Anti-Block Pacing

**Task 9.1: Governorate ("محافظة") Search Query**
- [x] Step 1: Build the area query as `محافظة <Arabic name>` for every preset governorate (and optionally prefix custom spaces) via a "Search entire governorate" toggle in `app/popup.html` / `app/popup.js`.
- [x] Step 2: Send the full query `<keyword> محافظة <name>` from `config/background.js` (drop the old English `in <city>` form) and tag records with the governorate label.
- [x] Step 3: Fix the `updateSubareasFromSelection` ReferenceError (`subareasInput` / `PRESET_SPACES` undefined) that broke dashboard init.
- [x] Step 4: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 9.2: Geo-Addressed Adaptive Quadtree Blocks (smaller blocks + zoom in/out)**
- [x] Step 1: Add approximate bounding boxes for all 27 governorates; compute root cells (≤16) at the deepest base zoom that fits the governorate.
- [x] Step 2: Implement Web-Mercator projection helpers + URL (`@lat,lon,zoom z`) reader for closed-loop navigation (zoom buttons + chunked drags, zoom-out-to-travel for long jumps, drift correction).
- [x] Step 3: Depth-first quadtree: dense blocks are split into 4 smaller blocks one zoom level deeper (up to the selected max zoom), then the engine zooms back out for the next block.
- [x] Step 4: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 9.3: Desert / Empty Block Skipping**
- [x] Step 1: Detect "no results" messages and blocks whose results all lie outside the current viewport bounds → mark as desert and skip instantly (no scrolling, no zoom-in).
- [x] Step 2: Report skipped desert count in the live block metric.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 9.4: Limited List Scrolling (no huge scroll / reload)**
- [x] Step 1: Replace "scroll to bottom until end" with a small per-block scroll budget (configurable 2/3/5 gentle passes); dense lists are handled by zooming in instead of deep scrolling.
- [x] Step 2: Detect feed refresh by result signature instead of fixed sleeps; remove the search-box fallback that re-framed the whole governorate.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 9.5: Timeout Management & Anti-Block Pacing**
- [x] Step 1: Add Safe / Balanced / Fast pacing profiles (jittered action delays, search cooldowns, periodic long breaks).
- [x] Step 2: Add step timeouts + per-block watchdog, exponential backoff on soft failures, auto-stop after repeated failures, and CAPTCHA / `google.com/sorry` detection that pauses the session.
- [x] Step 3: Persist quadtree progress so Resume (or a page reload) continues from the same block.
- [x] Step 4: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 9.6: Close Existing Google Maps Tabs & Open Fresh Google Maps Tab on Start**
- [x] Step 1: Update `config/background.js` so starting a session closes all previously open Google Maps tabs and opens a brand-new Google Maps tab for the search URL.
- [x] Step 2: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 9.7: Instant Block Skip on "لم يتم العثور على نتائج"**
- [x] Step 1: Expand `hasNoResults()` in `config/content.js` to scan the entire visible page (`document.body.innerText`, floating map alerts/toasts, and `aria-label`s) for `"لم يتم العثور على نتائج"` and all Arabic/English no-results variants.
- [x] Step 2: Immediately abort/skip the current block (and break out of any active scroll or zoom-in cycle) as soon as `"لم يتم العثور على نتائج"` appears.
- [x] Step 3: Review and refactor the code to ensure it is as short, clean, and optimized as possible.

**Task 9.8: Free Mode (Manual Scroll & Search with Live Auto-Extraction)**
- [x] Step 1: Add a Scraping Mode selector (`Auto Grid Mode` vs `Free Mode: I Scroll & Search, Auto-Extract Only`) in `app/popup.html` and `app/popup.js`, dynamically toggling auto-grid controls when Free Mode is selected.
- [x] Step 2: Update `config/background.js` to pass `scraperMode` (`auto` or `free`); in Free Mode, attach to an existing Google Maps tab without closing/reloading it if one is already open, or open a new tab if none is open.
- [x] Step 3: Implement `runFreeMode()` in `config/content.js` using a debounced `MutationObserver`, capture-phase `scroll` listener, and periodic scan that extracts both feed cards and single-place details (`h1.DUwDvf`) with zero automated scrolling or map movement, plus a live on-page status pill.
- [x] Step 4: Review and refactor the code to ensure it is as short, clean, and optimized as possible.
