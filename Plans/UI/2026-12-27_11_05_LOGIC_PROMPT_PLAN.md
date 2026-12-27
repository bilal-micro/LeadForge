# Logic & Security Handoff Plan — Secret Rotation / History Scrub & Portfolio Seed Entry

- **Date:** `2026-12-27_11_05`
- **Source UI Plan:** [`Plans/UI/2026-12-27_11_05_TODO_PLAN.md`](./2026-12-27_11_05_TODO_PLAN.md)
- **Why Handed Off:** Workflow isolation (`UI Style`) prohibits editing backend seed stores (`belal-backend/`) or running destructive Git history rewrites (`git-filter-repo` + force-push).

---

## (a) Goal & UI Context

Two backend/security operations complement the completed UI integration:

1. **`scrapper-Orch` Security Hygiene & Public Repo Cleanup:**
   - Rotate previously exposed credentials manually across every affected service first.
   - Scrub legacy secret-bearing scripts/dumps **and** `checkpoints/gmaps_7fb3ee27.json` from Git history using `/home/belal/.local/bin/git-filter-repo`.
   - Ensure `checkpoints/` and `Plans/` are excluded from public Git tracking (`.gitignore` + `git rm --cached` + optional history scrub if desired).
2. **`belal-Orch/belal-backend` Portfolio Seed Entry:**
   - Add a **new** `lead-intel-scraping-suite` project entry to `/home/belal/belal-Orch/belal-backend/api/seed_data/projects.json` (keeping `website-generator-scraper` intact!).
   - Once seeded, the frontend's new extensible `src/components/showcase/registry.ts` automatically surfaces the **"Live Demo"** tab inside `ProjectModal.tsx` with zero extra UI code changes.

---

## (b) Exact Backend & Security Contracts

### 1. `scrapper-Orch` History Scrub Paths

- **Prerequisite (manual user step BEFORE running script):** Rotate/revoke legacy credentials for:
  - Freelancer cookies / XSRF token
  - Mostaql cookies / CSRF token
  - WordPress `OrderSyncBot` cookies / WP nonce
  - Django admin credentials / session
  - Thiqah auth header
  - Fawaterk tokens
- **Backup first:** `git clone --mirror https://github.com/bilal-micro/scrapper.git /tmp/scrapper-backup.git` (or `git bundle create /tmp/scrapper-pre-scrub.bundle --all`).
- **Paths to purge via `git-filter-repo --invert-paths` (on a fresh clone):**
  - `freelancer.py`, `mostaql.py`, `truelancer.py`, `workana.py`, `dalelak.py`, `syrtelephone.py`, `scrapper_saudia.py`, `scrapper_souq_almaftouh.py`, `testpay.py`, `testt.py`
  - `wordpress_admin_woo_commerce/`
  - `encrypted_file.enc`, `ext_google_map.zip`, `saver.txt`, `te.txt`, `table_data.csv`
  - `--path-glob '*.xlsx'` and `--path-glob 'daleak_*.txt'`
  - `checkpoints/gmaps_7fb3ee27.json` (currently untracked on disk because `checkpoints/` is already in `.gitignore`; remove locally and include `--path checkpoints/` in `git-filter-repo` to guarantee zero historical checkpoint leaks)
  - `Plans/` (currently tracked in Git; untrack from public index via `git rm -r --cached Plans/` and add `Plans/` to `.gitignore`; optionally also purge via `--path Plans/`)
- **`.gitignore` additions required in `scrapper-Orch/.gitignore`:**
  - `Plans/` (`checkpoints/` is already listed in `.gitignore`)
- **Post-scrub verification & push:**
  - Re-add `origin`: `git remote add origin https://github.com/bilal-micro/scrapper.git`
  - Confirm removed paths are gone from `git log --all --stat` and run secret regex audit across `git rev-list --all` without printing secret values.
  - Run `pytest -v` (expect 21 passed).
  - Push with `git push --force-with-lease origin main`.

### 2. `belal-Orch/belal-backend/api/seed_data/projects.json` Entry

Append the following record (keeping `website-generator-scraper` intact; pick appropriate `sort_order` and adjust `github_url` if repo visibility changes):

```json
{
  "slug": "lead-intel-scraping-suite",
  "title": "Lead & Market Intelligence Scraping Suite",
  "subtitle": "Plugin-Based Python ETL Pipeline & Anti-Block Resilient HTTP Core",
  "description": "Ten production scrapers unified into one resilient, observable Python extraction pipeline sharing a normalized LeadRecord schema, per-domain jittered rate limiting, Retry-After-aware exponential backoff, multi-key deduplication (including Arabic numeral normalization), atomic checkpoint/resume, HMAC-SHA256 batched webhooks, and a typed telemetry stream powering an interactive React/SVG simulator.",
  "tags": [
    "Python",
    "Click",
    "httpx",
    "Playwright",
    "ETL Pipeline",
    "Deduplication",
    "HMAC Webhooks",
    "Checkpointing",
    "React",
    "SVG"
  ],
  "why_good": [
    "Auto-Discovered Plugin Architecture: Ten BaseScraper plugins (Google Maps, Freelancer, Mostaql, Truelancer, Workana, Thiqah KSA, OpenSooq, Dalylak, SyrTelephone, WooCommerce Admin) behind one unified CLI (`scrape list | run | resume | checkpoints`).",
    "Anti-Block HTTP Core: Per-domain pacing profiles (safe/balanced/fast), jitter, Retry-After-aware exponential backoff, User-Agent rotation, proxy hooks, and automatic secret-redacting structured logs.",
    "Responsible Data Hygiene & Recovery: Multi-key deduplication across place_id, source_record_id, normalized Arabic/Latin phones, and canonicalized URLs, paired with atomic tmp+os.replace checkpoints.",
    "Interactive Observability: Typed JSONL telemetry (`core/events.py`) drives an offline-capable React/TypeScript/SVG pipeline simulator with HTTP 429 throttle injection."
  ],
  "why_not": [
    "Live target extraction still requires user-supplied session cookies, nonces, or proxies configured in `.env` and adherence to site terms of service.",
    "Optional Playwright Chromium dependency is required only for live rendered Google Maps scraping beyond JSON/HTML snapshot imports."
  ],
  "final_thoughts": "Turning ten brittle one-off scripts into a single typed, checkpointed, secret-safe pipeline proved that resilience and observability matter more than the extraction selector itself.",
  "live_url": "https://belal-hassan.com/demos/scraper-pipeline",
  "github_url": "https://github.com/bilal-micro/scrapper",
  "status": "live",
  "featured": true,
  "sort_order": 5
}
```

> Note: Check existing `sort_order` values in `belal-Orch/belal-backend/api/seed_data/projects.json` so there are no collisions, then run the repo's existing Django seed management command and verify `GET /api/projects/` returns `lead-intel-scraping-suite`.

---

## (c) Acceptance Criteria

- [ ] All previously exposed credentials are confirmed rotated on their external platforms before force-push.
- [ ] Backup mirror/bundle exists outside the working tree prior to running `git-filter-repo`.
- [ ] Scrubbed `scrapper-Orch` history contains none of the legacy secret-bearing files or `checkpoints/gmaps_7fb3ee27.json`.
- [ ] `scrapper-Orch/.gitignore` excludes `checkpoints/` and `Plans/`, and `Plans/` + `checkpoints/` are untracked from public Git index.
- [ ] `pytest -v` passes all 21 offline tests in `scrapper-Orch`.
- [ ] `belal-Orch/belal-backend/api/seed_data/projects.json` includes `lead-intel-scraping-suite` while keeping `website-generator-scraper` intact, and the portfolio API serves it cleanly.
- [ ] Opening the `lead-intel-scraping-suite` card on `belal-hassan.com` automatically displays the **"Live Demo"** tab via `src/components/showcase/registry.ts`.

---

## Ready-to-Use Logic Chat Prompt

```text
Execute both backend/security tasks from `scrapper-Orch/Plans/UI/2026-12-27_11_05_LOGIC_PROMPT_PLAN.md`:

1. Security Hygiene & Git History Scrub in `/home/belal/scrapper-Orch`:
   - Confirm with me that all legacy exposed credentials (Freelancer, Mostaql, WordPress OrderSyncBot, Django admin, Thiqah, Fawaterk) have been manually rotated before rewriting history.
   - Create a full backup mirror/bundle first (`/tmp/scrapper-pre-scrub.bundle`).
   - Add `checkpoints/` and `Plans/` to `.gitignore` and remove them from tracked index (`git rm -r --cached checkpoints/ Plans/`), while keeping local files safely on disk if needed.
   - On a fresh clone, run `/home/belal/.local/bin/git-filter-repo --invert-paths` removing:
     freelancer.py, mostaql.py, truelancer.py, workana.py, dalelak.py, syrtelephone.py, scrapper_saudia.py, scrapper_souq_almaftouh.py, testpay.py, testt.py, wordpress_admin_woo_commerce/, encrypted_file.enc, ext_google_map.zip, saver.txt, te.txt, table_data.csv, checkpoints/gmaps_7fb3ee27.json, --path-glob '*.xlsx', --path-glob 'daleak_*.txt'.
   - Verify removed paths are absent from `git log --all --stat`, run a secret regex audit across all history objects (never printing secret values), re-run `pytest -v`, re-add `origin` (`https://github.com/bilal-micro/scrapper.git`), and wait for my confirmation before running `git push --force-with-lease origin main`.

2. Portfolio Backend Seed Entry in `/home/belal/belal-Orch`:
   - Inspect existing `sort_order` values in `belal-backend/api/seed_data/projects.json` and append the new `lead-intel-scraping-suite` project JSON from `scrapper-Orch/Plans/UI/2026-12-27_11_05_LOGIC_PROMPT_PLAN.md` WITHOUT modifying or deleting `website-generator-scraper`.
   - Run the Django seed management command and verify `GET /api/projects/` returns `lead-intel-scraping-suite` with `live_url: "https://belal-hassan.com/demos/scraper-pipeline"`.
   - Run existing backend tests (`belal-backend/api/test_portfolio.py`) and confirm pass.
```
