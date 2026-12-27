"""Google Maps scraper plugin supporting offline snapshots, dry-run, and optional Playwright."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Iterable, Iterator
from urllib.parse import quote

from core.base import BaseScraper
from core.config import ScraperRunConfig
from core.http_client import ResilientHttpClient
from core.models import LeadRecord, Target
from core.registry import register_scraper
from scrapers.gmaps.governorates import GOV_PREFIX_AR, find_governorate
from scrapers.gmaps.parser import parse_gmaps_html, records_from_extension_json


@register_scraper
class GmapsScraper(BaseScraper):
    """Google Maps business leads scraper (companion to `ext_google_map/`)."""

    source_name = "gmaps"
    description = "Google Maps local business scraper (HTML snapshot, extension JSON import, or Playwright)."
    record_type = "business"
    supports_live_browser = True

    def build_search_url(self, query: str) -> str:
        """Build localized Google Maps search URL using governorate metadata when matched."""
        gov = find_governorate(query)
        search_term = query.strip() or "businesses in Cairo"
        if gov and GOV_PREFIX_AR not in search_term and gov.name_ar not in search_term:
            search_term = f"{search_term} في {GOV_PREFIX_AR} {gov.name_ar}"
        url = f"https://www.google.com/maps/search/{quote(search_term)}"
        if gov:
            url += f"/@{gov.lat},{gov.lon},14z"
        return url

    def discover(self, run_config: ScraperRunConfig) -> Iterator[Target]:
        if run_config.input_file:
            path = Path(run_config.input_file)
            yield Target(
                target_id=f"file:{path.name}",
                url=str(path),
                metadata={"mode": "file", "area": run_config.query},
            )
            return

        gov = find_governorate(run_config.query)
        url = self.build_search_url(run_config.query)
        yield Target(
            target_id=f"gmaps:{gov.name_en if gov else 'custom'}:block-1",
            url=url,
            metadata={"mode": "browser", "area": gov.name_ar if gov else run_config.query},
        )

    def extract(
        self,
        target: Target,
        run_config: ScraperRunConfig,
        client: ResilientHttpClient,
    ) -> Iterable[LeadRecord]:
        del client
        if target.metadata.get("mode") == "file":
            path = Path(target.url)
            content = path.read_text(encoding="utf-8")
            if path.suffix.lower() == ".json":
                payload = json.loads(content)
                items = payload.get("records", payload) if isinstance(payload, dict) else payload
                return records_from_extension_json(items)
            return parse_gmaps_html(content, area=str(target.metadata.get("area") or ""))

        try:
            from playwright.sync_api import sync_playwright  # type: ignore[import-not-found]
        except ImportError as exc:
            raise RuntimeError(
                "Live Google Maps scraping requires optional browser dependencies: "
                "install with `pip install -e '.[browser]' && playwright install chromium`, "
                "or pass `--input-file <snapshot.html|export.json>` / `--dry-run`."
            ) from exc

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=self.app_config.gmaps_headless)
            page = browser.new_page()
            try:
                page.goto(target.url, wait_until="domcontentloaded", timeout=int(self.app_config.timeout_seconds * 1000))
                page.wait_for_selector('div.Nv2PK, div[role="article"]', timeout=15000)
                html = page.content()
            finally:
                browser.close()
        return parse_gmaps_html(html, area=str(target.metadata.get("area") or run_config.query))

    def extract_dry_run(self, run_config: ScraperRunConfig) -> Iterable[LeadRecord]:
        query = run_config.query or "clinics in Cairo"
        gov = find_governorate(query)
        city = gov.name_en if gov else "Cairo"
        return [
            LeadRecord(
                source=self.source_name,
                record_type="business",
                title="Al-Nile Dental Clinic",
                category="Dental clinic",
                phone="+20 100 123 4567",
                website="https://alnile-dental.example.com",
                url="https://www.google.com/maps/place/Al-Nile/@30.0444,31.2357,17z/!3d30.0444!4d31.2357",
                place_id="0x14583fa60b21beeb:0x79dfb296e8423bba",
                address="Downtown, Cairo",
                city=city,
                region=gov.name_ar if gov else city,
                country="EG",
                lat=30.0444,
                lon=31.2357,
                rating=4.8,
                reviews_count=142,
                raw_metadata={"dry_run": True, "query": query},
            ),
            LeadRecord(
                source=self.source_name,
                record_type="business",
                title="Al-Nile Dental Clinic (Duplicate Phone)",
                category="Dental clinic",
                phone="0020-100-123-4567",
                url="https://www.google.com/maps/place/Al-Nile-Dup/?utm_source=maps",
                place_id="0x14583fa60b21beeb:0x0000000000000001",
                city=city,
                raw_metadata={"dry_run": True, "expected_duplicate": True},
            ),
            LeadRecord(
                source=self.source_name,
                record_type="business",
                title="Zamalek Care Medical Center",
                category="Medical clinic",
                phone="+20 2 2735 8899",
                website="https://zamalekcare.example.com",
                url="https://www.google.com/maps/place/ZamalekCare/@30.0626,31.2197,17z/!3d30.0626!4d31.2197",
                place_id="0x145840c5b4a1f001:0x1a2b3c4d5e6f7788",
                address="Zamalek, Cairo",
                city=city,
                region=gov.name_ar if gov else city,
                country="EG",
                lat=30.0626,
                lon=31.2197,
                rating=4.6,
                reviews_count=89,
                raw_metadata={"dry_run": True, "query": query},
            ),
        ]
