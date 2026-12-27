"""OpenSooq KSA scraper preserving original `sc-*` selectors with defensive bounds checks."""

from __future__ import annotations

import math
from typing import Iterable, Iterator

from core.base import BaseScraper
from core.config import ScraperRunConfig
from core.html_utils import parse_html
from core.http_client import ResilientHttpClient
from core.models import LeadRecord, Target
from core.registry import register_scraper

BASE_URL = "https://sa.opensooq.com"
DEFAULT_ENTRY_URL = f"{BASE_URL}/ar/%D9%85%D8%B1%D8%A7%D9%83%D8%B2-%D8%AE%D8%AF%D9%85%D8%A7%D8%AA-%D8%A7%D9%84%D8%B3%D9%8A%D8%A7%D8%B1%D8%A7%D8%AA"


@register_scraper
class OpenSooqScraper(BaseScraper):
    """Scrapes OpenSooq KSA car service centers while preserving legacy selectors."""

    source_name = "opensooq"
    description = "OpenSooq KSA automotive service centers scraper."
    record_type = "business"

    def discover(self, run_config: ScraperRunConfig) -> Iterator[Target]:
        entry_url = str(run_config.extra.get("entry_url", DEFAULT_ENTRY_URL))
        yield Target(target_id="opensooq:brands-index", url=entry_url)

    def extract(
        self,
        target: Target,
        run_config: ScraperRunConfig,
        client: ResilientHttpClient,
    ) -> Iterable[LeadRecord]:
        resp = client.get(target.url)
        soup = parse_html(resp.content)
        sections = soup.find_all(class_="sc-7b8d15ae-0 jGqjV")
        if len(sections) < 2:
            self.logger.warning("OpenSooq brand section selector returned %d nodes", len(sections))
            return

        brand_elements = sections[1].find_all(class_="sc-7b8d15ae-1 bcQvMb")
        for element in brand_elements:
            link = element.find("a")
            spans = element.find_all("span")
            if not link or not link.get("href"):
                continue
            brand_path = link.get("href") or ""
            car_name = spans[1].get_text() if len(spans) > 1 else ""
            brand_url = brand_path if brand_path.startswith("http") else f"{BASE_URL}{brand_path}"

            brand_resp = client.get(brand_url)
            brand_soup = parse_html(brand_resp.content)
            count_el = brand_soup.find(class_="sc-8a271201-2 iCLnan")
            total_stores = _parse_first_int(count_el.get_text()) if count_el else 20
            pages = min(max(1, math.ceil(total_stores / 20)), max(1, run_config.max_pages))

            for page in range(1, pages + 1):
                page_resp = client.get(f"{brand_url}?page={page}")
                page_soup = parse_html(page_resp.content)
                for service in page_soup.find_all(class_="sc-8a271201-5 gutGXV"):
                    detail_link = service.find(class_="sc-8a271201-6 hEAOOZ")
                    detail_path = detail_link.get("href") if detail_link else None
                    if not detail_path:
                        continue
                    detail_url = detail_path if detail_path.startswith("http") else f"{BASE_URL}{detail_path}"
                    record = self._parse_detail(client.get(detail_url).content, detail_url, car_name)
                    if record:
                        yield record

    def _parse_detail(self, content: bytes, detail_url: str, car_name: str) -> LeadRecord | None:
        soup = parse_html(content)
        headings = soup.find_all("h2")
        details = soup.find_all(class_="sc-3a4a26e9-12 drbpbl")
        if len(headings) < 6 or len(details) < 10:
            self.logger.debug("Skipping incomplete OpenSooq detail page: %s", detail_url)
            return None
        name = headings[5].get_text()
        if not name:
            return None
        fields = [f.get_text() for f in details[1].find_all(class_="sc-3a4a26e9-7 dWiehP") if f.get_text()]
        phone = details[2].get_text()
        location = details[9].get_text()
        return LeadRecord(
            source=self.source_name,
            record_type="business",
            title=name,
            category=", ".join(fields),
            phone=phone,
            address=location,
            country="SA",
            url=detail_url,
            raw_metadata={"car_brand": car_name, "fields": fields},
        )


def _parse_first_int(text: str) -> int:
    for token in text.split():
        digits = "".join(ch for ch in token if ch.isdigit())
        if digits:
            return int(digits)
    return 0
