"""Freelancer.com project datatable scraper (zero hardcoded cookies/tokens)."""

from __future__ import annotations

from typing import Iterable, Iterator

from core.base import BaseScraper
from core.config import ScraperRunConfig
from core.http_client import ResilientHttpClient
from core.models import LeadRecord, Target
from core.registry import register_scraper

ENDPOINT = "https://www.freelancer.com/ajax/table/project_contest_datatable.php"


@register_scraper
class FreelancerScraper(BaseScraper):
    """Fetches open project listings from Freelancer.com's AJAX datatable endpoint."""

    source_name = "freelancer"
    description = "Freelancer.com open software & tech projects scraper."
    record_type = "job"
    required_env_vars = ("FREELANCER_COOKIES", "FREELANCER_XSRF_TOKEN")

    def discover(self, run_config: ScraperRunConfig) -> Iterator[Target]:
        page_size = max(1, min(run_config.page_size, 100))
        skills = str(run_config.extra.get("skills_chosen", "613,13,427,951,2382"))
        for page in range(max(1, run_config.max_pages)):
            start = page * page_size
            yield Target(
                target_id=f"freelancer:page-{page + 1}",
                url=ENDPOINT,
                metadata={
                    "params": {
                        "tag": run_config.query,
                        "type": "false",
                        "budget_min": "false",
                        "budget_max": "false",
                        "contest_budget_min": "false",
                        "contest_budget_max": "false",
                        "hourlyrate_min": "false",
                        "hourlyrate_max": "false",
                        "hourlyProjectDuration": "false",
                        "skills_chosen": skills,
                        "languages": "false",
                        "status": "open",
                        "vicinity": "false",
                        "countries": "false",
                        "lat": "false",
                        "lon": "false",
                        "iDisplayStart": str(start),
                        "iDisplayLength": str(page_size),
                        "iSortingCols": "1",
                        "iSortCol_0": "6",
                        "sSortDir_0": "desc",
                        "format_version": "3",
                    }
                },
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
            "referer": "https://www.freelancer.com/jobs/",
        }
        if self.app_config.freelancer_xsrf_token:
            headers["x-xsrf-token"] = self.app_config.freelancer_xsrf_token

        resp = client.get(
            target.url,
            params=target.metadata["params"],
            headers=headers,
            cookies=self.app_config.freelancer_cookies or None,
        )
        rows = resp.json().get("aaData", [])
        for row in rows:
            title = str(row.get("project_name") or "").strip()
            if not title:
                continue
            seo_url = str(row.get("seo_url") or "")
            full_url = seo_url if seo_url.startswith("http") else f"https://www.freelancer.com{seo_url}"
            yield LeadRecord(
                source=self.source_name,
                record_type="job",
                title=title,
                url=full_url,
                source_record_id=str(row.get("project_id") or seo_url),
                budget=str(row.get("budget") or ""),
                raw_metadata={"seo_url": seo_url},
            )
