"""Mostaql.com projects scraper preserving `collection[].rendered` anchor parsing."""

from __future__ import annotations

from typing import Iterable, Iterator

from core.base import BaseScraper
from core.config import ScraperRunConfig
from core.html_utils import parse_html
from core.http_client import ResilientHttpClient
from core.models import LeadRecord, Target
from core.registry import register_scraper

ENDPOINT = "https://mostaql.com/projects"


@register_scraper
class MostaqlScraper(BaseScraper):
    """Fetches project listings from Mostaql's XHR JSON endpoint."""

    source_name = "mostaql"
    description = "Mostaql Arabic freelance projects scraper."
    record_type = "job"
    required_env_vars = ("MOSTAQL_COOKIES", "MOSTAQL_CSRF_TOKEN")

    def discover(self, run_config: ScraperRunConfig) -> Iterator[Target]:
        category = str(run_config.extra.get("category", "development"))
        budget_max = str(run_config.extra.get("budget_max", "10000"))
        for page in range(1, max(1, run_config.max_pages) + 1):
            params: dict[str, str] = {
                "category": category,
                "budget_max": budget_max,
                "sort": "latest",
                "page": str(page),
            }
            if run_config.query:
                params["keyword"] = run_config.query
            yield Target(
                target_id=f"mostaql:page-{page}",
                url=ENDPOINT,
                metadata={"params": params},
            )

    def extract(
        self,
        target: Target,
        run_config: ScraperRunConfig,
        client: ResilientHttpClient,
    ) -> Iterable[LeadRecord]:
        del run_config
        headers = {
            "accept": "application/json, text/javascript, */*; q=0.01",
            "accept-language": "en-US,en;q=0.9,ar;q=0.8",
            "referer": "https://mostaql.com/projects",
            "x-requested-with": "XMLHttpRequest",
        }
        if self.app_config.mostaql_csrf_token:
            headers["x-csrf-token"] = self.app_config.mostaql_csrf_token

        resp = client.get(
            target.url,
            params=target.metadata["params"],
            headers=headers,
            cookies=self.app_config.mostaql_cookies or None,
        )
        items = resp.json().get("collection", [])
        for item in items:
            rendered = str(item.get("rendered") or "")
            anchor = parse_html(rendered).find("a")
            if not anchor:
                continue
            title = anchor.get_text()
            url = anchor.get("href") or ""
            if not title:
                continue
            yield LeadRecord(
                source=self.source_name,
                record_type="job",
                title=title,
                url=url,
                source_record_id=str(item.get("id") or url),
                category="development",
            )
