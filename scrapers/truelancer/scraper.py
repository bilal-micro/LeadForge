"""Truelancer API scraper preserving POST `projects.data[]` extraction."""

from __future__ import annotations

from typing import Iterable, Iterator

from core.base import BaseScraper
from core.config import ScraperRunConfig
from core.http_client import ResilientHttpClient
from core.models import LeadRecord, Target
from core.registry import register_scraper

ENDPOINT = "https://api.truelancer.com/api/v1/projects"


@register_scraper
class TruelancerScraper(BaseScraper):
    """Fetches project listings from Truelancer's public v1 projects API."""

    source_name = "truelancer"
    description = "Truelancer freelance projects API scraper."
    record_type = "job"

    def discover(self, run_config: ScraperRunConfig) -> Iterator[Target]:
        skills = run_config.extra.get("jobfilter_skills", ["41", "75", "785"])
        category = str(run_config.extra.get("category", "1"))
        for page in range(1, max(1, run_config.max_pages) + 1):
            payload: dict[str, object] = {
                "page": str(page),
                "category": category,
                "jobfilter_skills": skills,
                "sort": "latest",
                "pmin": str(run_config.extra.get("pmin", "0")),
                "pmax": str(run_config.extra.get("pmax", "5000")),
                "currency": str(run_config.extra.get("currency", "USD")),
            }
            if run_config.query:
                payload["keyword"] = run_config.query
            yield Target(
                target_id=f"truelancer:page-{page}",
                url=ENDPOINT,
                metadata={"payload": payload},
            )

    def extract(
        self,
        target: Target,
        run_config: ScraperRunConfig,
        client: ResilientHttpClient,
    ) -> Iterable[LeadRecord]:
        del run_config
        headers = {
            "accept": "*/*",
            "accept-language": "en-US,en;q=0.9,ar;q=0.8",
            "content-type": "application/json; charset=UTF-8",
            "origin": "https://www.truelancer.com",
            "referer": "https://www.truelancer.com/",
        }
        resp = client.post(target.url, headers=headers, json=target.metadata["payload"])
        rows = resp.json().get("projects", {}).get("data", [])
        for row in rows:
            title = str(row.get("title") or "").strip()
            if not title:
                continue
            link = str(row.get("link") or "")
            yield LeadRecord(
                source=self.source_name,
                record_type="job",
                title=title,
                url=link,
                source_record_id=str(row.get("id") or link),
                budget=str(row.get("budget") or ""),
            )
