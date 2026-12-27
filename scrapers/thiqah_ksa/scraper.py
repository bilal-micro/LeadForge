"""Thiqah KSA Vehicles Centers API scraper (zero hardcoded auth headers)."""

from __future__ import annotations

from typing import Iterable, Iterator

from core.base import BaseScraper
from core.config import ScraperRunConfig
from core.http_client import ResilientHttpClient
from core.models import LeadRecord, Target
from core.registry import register_scraper

ENDPOINT = "https://api-vsc.thiqah.sa/spa/vsc/portal/public/orders/vehicles-centers"


@register_scraper
class ThiqahKsaScraper(BaseScraper):
    """Fetches KSA vehicle service centers from Thiqah's public portal API."""

    source_name = "thiqah_ksa"
    description = "KSA vehicle service centers directory API scraper (Thiqah)."
    record_type = "business"
    required_env_vars = ("THIQAH_AUTH_HEADER",)

    def discover(self, run_config: ScraperRunConfig) -> Iterator[Target]:
        limit = max(1, min(run_config.page_size, 50))
        max_pages = max(1, run_config.max_pages)
        for page in range(1, max_pages + 1):
            yield Target(
                target_id=f"thiqah_ksa:page-{page}",
                url=ENDPOINT,
                metadata={"params": {"page": str(page), "limit": str(limit), "stars": "", "activities": ""}},
            )

    def extract(
        self,
        target: Target,
        run_config: ScraperRunConfig,
        client: ResilientHttpClient,
    ) -> Iterable[LeadRecord]:
        del run_config
        headers = {
            "accept": "application/json, text/plain, */*",
            "accept-language": "en-US,en;q=0.9",
            "lang": "ar",
            "origin": "https://mcc.vsafety.sa",
            "referer": "https://mcc.vsafety.sa/",
        }
        if self.app_config.thiqah_auth_header:
            headers["authorization"] = self.app_config.thiqah_auth_header

        resp = client.get(target.url, params=target.metadata["params"], headers=headers)
        for business in resp.json().get("data", []):
            name = str(business.get("businessName") or "").strip()
            if not name:
                continue
            lat = business.get("latitude")
            lon = business.get("longitude")
            activities = business.get("activities") or []
            activity_fields = [
                str(act.get("name", {}).get("en", "")).strip()
                for act in activities
                if isinstance(act, dict)
            ]
            activity_fields = [a for a in activity_fields if a]

            city = business.get("city") or {}
            city_name = str(city.get("name", {}).get("en", "")).strip()
            governorate_name = str(city.get("governorateName", {}).get("en", "")).strip()
            region_name = str(city.get("region", {}).get("name", {}).get("en", "")).strip()
            address = ", ".join(part for part in (city_name, governorate_name, region_name) if part)

            yield LeadRecord(
                source=self.source_name,
                record_type="business",
                title=name,
                category=", ".join(activity_fields),
                address=address,
                city=city_name,
                region=region_name or governorate_name,
                country="SA",
                lat=float(lat) if lat not in (None, "", "Unknown") else None,
                lon=float(lon) if lon not in (None, "", "Unknown") else None,
                source_record_id=str(business.get("id") or f"{name}|{lat}|{lon}"),
                raw_metadata={"governorate": governorate_name, "activities": activity_fields},
            )
