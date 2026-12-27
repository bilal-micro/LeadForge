"""Dalylak business directory scraper preserving `.cats_row` and `.cats_list` selectors."""

from __future__ import annotations

from typing import Iterable, Iterator

from core.base import BaseScraper
from core.config import ScraperRunConfig
from core.html_utils import parse_html
from core.http_client import ResilientHttpClient
from core.models import LeadRecord, Target
from core.registry import register_scraper

DEFAULT_URL = "https://www.dalylak.com/00003/a/content00000032.htm"


@register_scraper
class DalylakScraper(BaseScraper):
    """Scrapes business listings from Dalylak category pages."""

    source_name = "dalylak"
    description = "Dalylak regional business directory scraper."
    record_type = "business"

    def discover(self, run_config: ScraperRunConfig) -> Iterator[Target]:
        raw_url = run_config.query.strip() if run_config.query.strip().startswith("http") else ""
        url = raw_url or str(run_config.extra.get("url", DEFAULT_URL))
        yield Target(target_id="dalylak:page-1", url=url)

    def extract(
        self,
        target: Target,
        run_config: ScraperRunConfig,
        client: ResilientHttpClient,
    ) -> Iterable[LeadRecord]:
        del run_config
        resp = client.get(target.url)
        soup = parse_html(resp.content)
        for cls_name in ("cats_row", "cats_list"):
            for element in soup.find_all(class_=cls_name):
                name_el = element.find(class_="cats_name")
                addr_el = element.find(class_="cats_address")
                phone_el = element.find(class_="cats_phone")
                name = name_el.get_text() if name_el else ""
                if not name:
                    continue
                address_text = addr_el.get_text() if addr_el else ""
                phone_text = phone_el.get_text() if phone_el else ""
                yield LeadRecord(
                    source=self.source_name,
                    record_type="business",
                    title=name,
                    address=address_text,
                    phone=phone_text,
                    country="SY",
                    source_record_id=f"{name.strip().lower()}|{phone_text.strip()}|{address_text.strip().lower()}",
                    raw_metadata={"container_class": cls_name, "listing_page_url": target.url},
                )
