# Lead & Market Intelligence Scraping Suite

A modular, plugin-based Python scraping framework that standardizes business directory extraction, Google Maps lead harvesting, freelance marketplace monitoring, and ecommerce admin table syncing into one resilient, observable pipeline.

<p align="center">
  <a href="https://belal-hassan.com/demos/scraper-pipeline">
    <img src="showcase/demo.svg" width="960" alt="Lead & Market Intelligence Scraping Suite — animated pipeline showing discovery, parallel workers, Retry-After backoff, multi-key deduplication, atomic checkpointing, and HMAC webhook export" />
  </a>
</p>

<p align="center">
  <a href="https://belal-hassan.com/demos/scraper-pipeline"><strong>Launch Live Interactive Simulator →</strong></a>
  &nbsp;·&nbsp;
  <a href="showcase/demo.html">Local Offline Preview (<code>showcase/demo.html</code>)</a>
  &nbsp;·&nbsp;
  <a href="showcase/portfolio-meta.json">Portfolio Metadata</a>
</p>

## Key Capabilities

- **Plugin Architecture (`scrapers/<source_name>/`)** — Auto-discovered scrapers inheriting from `BaseScraper` with unified config, lifecycle hooks, and normalized `LeadRecord` output.
- **Anti-Block & Resilient HTTP Core** — Per-domain rate limiting with jitter, exponential backoff honoring `Retry-After`, pluggable User-Agent rotation, proxy support, and automatic secret/cookie/token log redaction.
- **Responsible Lead Hygiene** — Deterministic multi-key deduplication (`place_id`, normalized phone digits including Arabic numerals, canonicalized URLs stripping tracking params, `source_record_id`, and composite fallback).
- **Atomic Checkpoint & Resume** — Temp-file + `os.replace` snapshots save collected leads and seen dedup keys mid-run so interrupted jobs resume without losing a single record.
- **Pluggable Exporters** — Export to `JSON`, streaming `JSONL`, RFC 4180 `CSV` (with UTF-8 BOM for Arabic Excel compatibility), or batched `Webhook / CRM API` with optional HMAC-SHA256 signing (`X-Signature-256`).
- **Unified Click CLI** — Run, dry-run, list, inspect checkpoints, and resume any source consistently from one entrypoint (`scrape`).
- **Zero Hardcoded Secrets** — Every token, cookie, CSRF/XSRF header, nonce, proxy, and webhook URL is loaded strictly from `.env` (`.env.example` provided).
- **Companion Chrome Extension** — Preserves [`ext_google_map/`](ext_google_map/manifest.json) for interactive Google Maps scraping with Governorate adaptive zoom, desert-block skipping, and live export.

---

## Architecture & Data Pipeline

```mermaid
flowchart LR
    Q["CLI Query / Target Config<br/>(scrape run &lt;source&gt;)"] --> D["1. Discovery<br/>BaseScraper.discover()"]
    D --> E["2. Extraction<br/>HTTP Client / Optional Playwright<br/>(Rate Limit + Jitter + UA Rotation)"]
    E -->|"429 / 5xx / Timeout"| R["Exponential Backoff + Retry<br/>(Retry-After aware)"]
    R --> E
    E --> N["3. Normalization<br/>LeadRecord Schema"]
    N --> DD["4. Deduplication<br/>place_id · phone · canonical URL"]
    DD -->|"Duplicate"| DROP["Dropped + Telemetry Event"]
    DD -->|"Unique"| CK["5. Atomic Checkpoint<br/>checkpoints/&lt;run_id&gt;.json"]
    CK --> EX{"6. Pluggable Exporter"}
    EX --> J["JSON / JSONL"]
    EX --> C["CSV (UTF-8 BOM)"]
    EX --> W["Webhook / CRM API<br/>(Batched + HMAC-SHA256)"]
```

### Anti-Block & Resilience Flow

```mermaid
sequenceDiagram
    participant CLI as CLI / Orchestrator
    participant Base as BaseScraper
    participant RL as DomainRateLimiter
    participant HTTP as ResilientHttpClient
    participant Target as Target Site / API
    participant Ckpt as CheckpointStore

    CLI->>Base: run(run_config, exporter)
    Base->>RL: acquire(url)
    RL-->>Base: jittered wait complete
    Base->>HTTP: GET/POST (rotated User-Agent + proxy)
    HTTP->>Target: Request #1
    Target-->>HTTP: 429 Too Many Requests (Retry-After)
    HTTP->>HTTP: Emit throttle_backoff & sleep(exp + jitter)
    HTTP->>Target: Request #2
    Target-->>HTTP: 200 OK
    HTTP-->>Base: Response payload
    Base->>Base: Normalize -> Deduplicate
    Base->>Ckpt: atomic save (tmp + os.replace)
    Base->>CLI: RunSummary + Export target
```

---

## Registered Scraper Plugins

| Source | Type | Target / Strategy | Required Env Vars |
|---|---|---|---|
| `gmaps` | `business` | Google Maps search snapshots, `ext_google_map` JSON imports, or optional Playwright | Optional (`GMAPS_*`) |
| `freelancer` | `job` | Freelancer.com AJAX datatable (`aaData`) | `FREELANCER_COOKIES`, `FREELANCER_XSRF_TOKEN` (optional) |
| `mostaql` | `job` | Mostaql projects XHR (`collection[].rendered`) | `MOSTAQL_COOKIES`, `MOSTAQL_CSRF_TOKEN` (optional) |
| `truelancer` | `job` | Truelancer v1 projects POST API (`projects.data[]`) | None |
| `workana` | `job` | Workana jobs XHR (`results.results[]`) | None |
| `thiqah_ksa` | `business` | Thiqah KSA vehicles centers API | `THIQAH_AUTH_HEADER` |
| `opensooq` | `business` | OpenSooq KSA automotive service centers | None |
| `dalylak` | `business` | Dalylak regional directory (`.cats_row` / `.cats_list`) | None |
| `syrtelephone` | `business` | SyrTelephone directory (`.cards-simple-wrapper`) | None |
| `woocommerce_admin` | `order` / `customer` | WordPress/WooCommerce admin tables & analytics JSON | `WP_BASE_URL`, `WP_COOKIES`, `WP_NONCE` |

---

## Repository Layout

```text
├── cli.py                  # Unified Click CLI (`scrape list | run | resume | checkpoints`)
├── core/                   # BaseScraper, config, models, HTTP client, UA rotation, dedup, checkpoint, events, logging
├── exporters/              # JSON, JSONL, UTF-8 BOM CSV, and HMAC-signed Webhook/CRM exporters
├── scrapers/               # 10 auto-discovered plugins under `scrapers/<source_name>/`
├── showcase/               # Standalone React/SVG simulator, offline `demo.html`, animated `demo.svg`, and `portfolio-meta.json`
├── ext_google_map/         # Companion Chrome Extension (MV3) for live Google Maps scraping
├── tools/clicker.py        # Standalone PyAutoGUI WebSocket helper utility
├── tests/                  # Offline dry-run & mock test suite (`pytest`)
├── pyproject.toml          # Packaging & `scrape` console script definition
└── .env.example            # Sanitized environment configuration template
```

---

## Quickstart

```bash
# 1. Install dependencies (optional: `.[browser]` for live Google Maps Playwright)
pip install -e ".[dev]"

# 2. Configure environment variables
cp .env.example .env
# Edit .env with your own cookies, tokens, proxies, or WEBHOOK_URL

# 3. Inspect available scrapers
python3 cli.py list

# 4. Run a dry-run job exporting to webhook preview + telemetry JSONL
python3 cli.py run gmaps --query "clinics in Cairo" --export webhook --dry-run --emit-events data/events.jsonl

# 5. Export Arabic-friendly CSV from a saved snapshot or live API
python3 cli.py run gmaps --query "clinics in Cairo" --input-file path/to/export.json --export csv --output data/cairo_clinics.csv

# 6. Resume an interrupted run without losing leads
python3 cli.py checkpoints
python3 cli.py resume <run_id> --export json
```

When installed as an editable package (`pip install -e .`), invoke the CLI directly with `scrape`:

```bash
scrape run gmaps --query "clinics in Cairo" --export webhook
```

---

## CLI Command Reference

Global options go **before** the subcommand:

```bash
python3 cli.py [--env-file PATH] [--log-format console|json] <command>
```

| Command | Purpose |
|---|---|
| `list` | Show every auto-discovered scraper plugin, its record type, env vars, and description. |
| `run <source>` | Execute a scraper with retries, deduplication, checkpointing, and export. |
| `resume <run_id>` | Continue an interrupted run from `checkpoints/<run_id>.json`. |
| `checkpoints` | List saved checkpoint snapshots and their statuses. |

### `run` options

| Option | Default | Meaning |
|---|---|---|
| `--query`, `-q` | `""` | Search keyword, tag, area, or URL depending on the plugin. |
| `--export` | `json` | Output backend: `json`, `jsonl`, `csv`, or `webhook`. |
| `--output`, `-o` | `""` | Explicit output path for `json`, `jsonl`, or `csv`. |
| `--webhook-url` | `""` | Overrides `WEBHOOK_URL` for this run. |
| `--profile` | `.env` default (`safe`) | Pacing profile: `safe`, `balanced`, or `fast`. |
| `--max-pages` | `3` | Maximum pages/batches to fetch (plugin-dependent). |
| `--page-size` | `20` | Items per page where the plugin supports it. |
| `--input-file` | none | Offline HTML or JSON snapshot (`gmaps`). |
| `--run-id` | auto `<source>_<8hex>` | Explicit run ID and checkpoint filename. |
| `--dry-run` | off | Deterministic sample extraction with no live traffic and no pacing sleeps. |
| `--no-sleep` | off | Disable pacing delays while still performing live requests. |
| `--emit-events` | `""` | Write typed pipeline telemetry JSONL to this path. |
| `--json-summary` | off | Print the final `RunSummary` as JSON instead of a Rich table. |

### `resume` options

`resume <run_id>` accepts `--export`, `--output`, `--max-pages`, `--dry-run`, `--no-sleep`, and `--json-summary`. It reuses the checkpoint's source and query and resumes from completed targets.

---

## Scraper Usage Catalog

All examples work as `python3 cli.py ...` or `scrape ...` after editable install. Every plugin supports `--dry-run`; `gmaps` also supports offline `--input-file` snapshots.

| Source | Example command | Input & pagination behavior | Env vars / notes |
|---|---|---|---|
| `gmaps` | `scrape run gmaps -q "clinics in Cairo" --export json --run-id gmaps_cairo` | `--query` is the search area (Arabic governorate names are auto-localized). `--max-pages`/`--page-size` are unused; one target or one snapshot is processed. | Optional `GMAPS_HEADLESS`, `GMAPS_BLOCK_SIZE`, `GMAPS_GRID_COLS`, `GMAPS_GRID_ROWS`, `GMAPS_MAX_ZOOM`, `GMAPS_SCROLL_BUDGET`. Live scraping needs `pip install -e ".[browser]" && playwright install chromium`. |
| `freelancer` | `scrape run freelancer -q "python" --max-pages 3 --page-size 50 --export json` | `--query` maps to `tag`; `--page-size` is clamped to 100; `--max-pages` controls datatable pages. | `FREELANCER_COOKIES`, `FREELANCER_XSRF_TOKEN` (sent when provided). |
| `mostaql` | `scrape run mostaql -q "django" --max-pages 2 --export json` | `--query` adds `keyword`; `--max-pages` controls pages 1..N; `--page-size` is unused. | `MOSTAQL_COOKIES`, `MOSTAQL_CSRF_TOKEN` (sent when provided). |
| `truelancer` | `scrape run truelancer -q "python" --max-pages 2 --export json` | `--query` adds `keyword`; `--max-pages` controls pages 1..N; `--page-size` is unused. | None (public POST v1 API). |
| `workana` | `scrape run workana -q "flutter" --max-pages 2 --export json` | `--query` adds `query`; `--max-pages` controls pages 1..N; `--page-size` is unused. | None (public XHR). |
| `thiqah_ksa` | `scrape run thiqah_ksa --max-pages 2 --page-size 50 --export json` | `--query` is unused; `--page-size` is clamped to 50; `--max-pages` controls API pages. | `THIQAH_AUTH_HEADER` (sent as `authorization`). |
| `opensooq` | `scrape run opensooq --max-pages 2 --export json` | Scrapes the KSA automotive centers index; `--max-pages` caps pagination **per brand**; `--page-size` is unused. | None (public site). |
| `dalylak` | `scrape run dalylak -q "https://www.dalylak.com/00003/a/content00000032.htm" --export json` | If `--query` starts with `http`, it is used as the listing URL; otherwise the default category page is used. One page only. | None (public directory). |
| `syrtelephone` | `scrape run syrtelephone -q "https://www.syrtelephone.info/ar/advertising/..." --export json` | If `--query` starts with `http`, it is used as the listing URL; otherwise the default category page is used. One page only. | None (public directory). |
| `woocommerce_admin` | `scrape run woocommerce_admin --max-pages 2 --page-size 50 --export json` | Default CLI mode is `orders` (admin HTML table). `--max-pages` controls pages 1..N; `--page-size` is clamped to 100 for JSON mode. | `WP_BASE_URL`, `WP_COOKIES`, `WP_NONCE`. |

### Offline and live Google Maps examples

```bash
# 1. Deterministic dry-run sample (no network)
scrape run gmaps -q "clinics in Cairo" --dry-run --export json --json-summary

# 2. Import a saved JSON or HTML snapshot
scrape run gmaps --input-file snapshot.html --query "clinics in Cairo" --export csv -o data/gmaps.csv

# 3. Live rendered Google Maps scrape (optional Playwright dependency)
pip install -e ".[browser]"
playwright install chromium
scrape run gmaps -q "clinics in Cairo" --export json
```

`--input-file` accepts an HTML snapshot or JSON in either `{ "records": [...] }` envelope form or a bare list of records.

### WooCommerce customers JSON mode

`woocommerce_admin` switches between orders HTML and customers JSON via `ScraperRunConfig.extra["mode"]`; there is no `--mode` CLI flag. Use the Python API for customers:

```python
from core.config import ScraperRunConfig, load_app_config
from core.registry import get_scraper
from exporters.base import build_exporter

app = load_app_config()
cfg = ScraperRunConfig(max_pages=2, page_size=50, extra={"mode": "customers"})
exporter = build_exporter("json", app)
get_scraper("woocommerce_admin")(app).run(cfg, exporter)
```

---

## Exporters & Pacing Profiles

### Exporters

| Format | Default path | Behavior |
|---|---|---|
| `json` | `data/<run_id>.json` | UTF-8 envelope with `run_id`, `source`, `exported_at`, `count`, and `records`. |
| `jsonl` | `data/<run_id>.jsonl` | One UTF-8 JSON record per line, stream-friendly. |
| `csv` | `data/<run_id>.csv` | RFC 4180 CSV with UTF-8 BOM for Arabic Excel compatibility and the fixed `LeadRecord` column set. |
| `webhook` | `WEBHOOK_URL` / `--webhook-url` | Batched JSON `POST` (`WEBHOOK_BATCH_SIZE`, default 25) with retries on `429`/`5xx`/transport errors. |

Webhook requests include `Authorization: Bearer <WEBHOOK_AUTH_TOKEN>` when configured and `X-Signature-256: sha256=<hex>` computed as HMAC-SHA256 over the raw JSON body when `WEBHOOK_SIGNING_SECRET` is set. Live webhook export requires a URL; `--dry-run` captures payloads in memory without network calls.

### Pacing profiles

| Profile | Delay range | Backoff range | Rate limit (req/s/domain) | Break every N targets | Break duration |
|---|---|---|---|---|---|
| `safe` (default) | 1.3–2.5 s | 2–60 s | 0.4 | 8 | 35–65 s |
| `balanced` | 0.9–1.7 s | 1.5–45 s | 0.75 | 14 | 20–40 s |
| `fast` | 0.4–0.9 s | 1–20 s | 1.5 | 22 | 10–20 s |

Set the default with `SCRAPER_DEFAULT_PROFILE` or override per run with `--profile`.

---

## Companion Scripts & Extension

### `ext_google_map/` Chrome Extension (MV3)

The manifest (`ext_google_map/manifest.json`, version `2.2.0`) defines an unpacked Manifest V3 extension with a popup action (`config/default.html`), a Google Maps content script (`config/content.js`), and a background service worker (`config/background.js`). It supports:

- **Auto Grid Mode** — adaptive block grid with governorate filtering, desert/empty-block skipping, and gentle auto-scroll.
- **Free Mode** — manual scrolling/panning/searching on Google Maps with live auto-extraction.
- **Exports** — UTF-8 BOM CSV and Excel `.xlsx` downloads.
- **Install** — open `chrome://extensions`, enable Developer mode, click **Load unpacked**, and select the `ext_google_map/` directory.

### `tools/clicker.py`

Standalone PyAutoGUI WebSocket helper on `ws://localhost:8765`. It accepts JSON messages such as `{"state": "scrolldown", "x": 800, "y": 600}` (moves to the coordinates and scrolls down randomly) and `{"state": "click", "x": 800, "y": 600}` (`x`/`y` are parsed but unused; it moves to hardcoded `(1566, 250)`, scrolls, then clicks). It is not part of the core package and requires extra installs not listed in `pyproject.toml`:

```bash
pip install websockets pyautogui
python3 tools/clicker.py
```

---

## Running Tests

All tests run 100% offline using `httpx.MockTransport` and fixture HTML/JSON:

```bash
pytest -v
```

---

## Interactive Pipeline Simulator

The typed telemetry event schema emitted by `--emit-events` (`core/events.py`) powers the standalone interactive pipeline simulator and showcase assets in [`showcase/`](showcase/):

- **Live Interactive Demo:** [belal-hassan.com/demos/scraper-pipeline](https://belal-hassan.com/demos/scraper-pipeline) (embedded in the portfolio with Obsidian & Burnished Bronze styling).
- **[`showcase/ScraperPipelineSimulator.tsx`](showcase/ScraperPipelineSimulator.tsx):** Zero-dependency drop-in React/TypeScript/SVG component (horizontal/vertical responsive SVG, parallel workers, live HTTP `429` throttle injection, normalized dedup keys, checkpoint pulse, leads table / mobile grouped list, collapsible telemetry log, optional `hideThemeToggle`, and `events?: PipelineEvent[]` replay prop).
- **[`showcase/demo.html`](showcase/demo.html):** Standalone zero-dependency local offline preview (supports `?autoplay=1&theme=dark|light` and loading local JSONL files via `FileReader`).
- **[`showcase/demo.svg`](showcase/demo.svg):** GitHub-safe animated `960×400` SVG (CSS keyframes + SMIL `<animateMotion>`, light/dark `prefers-color-scheme`, no `<script>`, `foreignObject`, or external URLs).
- **[`showcase/portfolio-meta.json`](showcase/portfolio-meta.json):** Structured case-study metadata, topics, and architecture highlights.

### Replay Real CLI Telemetry Locally

```bash
python3 cli.py run gmaps --query "clinics in Cairo" --export json --dry-run --emit-events data/events.jsonl
```

Open `showcase/demo.html` in any browser and load `data/events.jsonl`, or pass the parsed array into `<ScraperPipelineSimulator events={events} />`.

---

## Responsible Scraping & Security Notes

- Always honor target site rate limits, terms of service, and applicable privacy regulations.
- Keep `SCRAPER_DEFAULT_PROFILE=safe` for production workloads to enable jittered delays and cooldown breaks.
- Never commit `.env` files, active session cookies, bearer tokens, or private webhook URLs.
- Structured logs automatically redact sensitive headers and tokens (`Authorization`, `Cookie`, `X-XSRF-TOKEN`, `X-CSRF-TOKEN`, `X-WP-Nonce`, `token`, `secret`).
