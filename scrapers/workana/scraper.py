"""Workana jobs XHR scraper preserving `results.results[]` + anchor parsing."""

from __future__ import annotations

from typing import Iterable, Iterator

from core.base import BaseScraper
from core.config import ScraperRunConfig
from core.html_utils import parse_html
from core.http_client import ResilientHttpClient
from core.models import LeadRecord, Target
from core.registry import register_scraper

ENDPOINT = "https://www.workana.com/jobs"


@register_scraper
class WorkanaScraper(BaseScraper):
    """Fetches IT & programming jobs from Workana's JSON XHR endpoint."""

    source_name = "workana"
    description = "Workana IT & programming freelance jobs scraper."
    record_type = "job"

    def discover(self, run_config: ScraperRunConfig) -> Iterator[Target]:
        skills = str(run_config.extra.get("skills", "python,flutter,web-development-1,javascript"))
        language = str(run_config.extra.get("language", "en"))
        for page in range(1, max(1, run_config.max_pages) + 1):
            params: dict[str, str] = {
                "category": str(run_config.extra.get("category", "it-programming")),
                "language": language,
                "skills": skills,
                "page": str(page),
            }
            if run_config.query:
                params["query"] = run_config.query
            yield Target(
                target_id=f"workana:page-{page}",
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
            "Accept": "application/json, text/plain, */*",
            "Referer": "https://www.workana.com/jobs",
            "X-Requested-With": "XMLHttpRequest",
        }
        resp = client.get(target.url, params=target.metadata["params"], headers=headers)
        rows = resp.json().get("results", {}).get("results", [])
        for row in rows:
            title_html = str(row.get("title") or "")
            anchor = parse_html(title_html).find("a")
            href = (anchor.get("href") or "") if anchor else ""
            slug = str(row.get("slug") or "").strip()
            title = slug or (anchor.get_text() if anchor else "")
            if not title:
                continue
            full_url = href if href.startswith("http") else f"https://www.workana.com{href}"
            yield LeadRecord(
                source=self.source_name,
                record_type="job",
                title=title,
                url=full_url,
                source_record_id=slug or href,
                category="it-programming",
            )
