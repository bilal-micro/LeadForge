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
