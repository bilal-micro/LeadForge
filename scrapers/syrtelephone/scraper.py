"""SyrTelephone directory scraper preserving `.cards-simple-wrapper` -> `.w3-row` selectors."""

from __future__ import annotations

from typing import Iterable, Iterator

from core.base import BaseScraper
from core.config import ScraperRunConfig
from core.html_utils import parse_html
from core.http_client import ResilientHttpClient
from core.models import LeadRecord, Target
from core.registry import register_scraper

BASE_URL = "https://www.syrtelephone.info"
DEFAULT_URL = f"{BASE_URL}/ar/advertising/%D8%B2%D9%8A%D9%86%D8%A9-%D8%B3%D9%8A%D8%A7%D8%B1%D8%A7%D8%AA"


@register_scraper
class SyrTelephoneScraper(BaseScraper):
    """Scrapes business contact cards from SyrTelephone directory pages."""

    source_name = "syrtelephone"
    description = "SyrTelephone directory scraper (Syria)."
    record_type = "business"

    def discover(self, run_config: ScraperRunConfig) -> Iterator[Target]:
        raw_url = run_config.query.strip() if run_config.query.strip().startswith("http") else ""
        url = raw_url or str(run_config.extra.get("url", DEFAULT_URL))
        yield Target(target_id="syrtelephone:index", url=url)

    def extract(
        self,
        target: Target,
        run_config: ScraperRunConfig,
        client: ResilientHttpClient,
    ) -> Iterable[LeadRecord]:
        del run_config
        resp = client.get(target.url)
        soup = parse_html(resp.content)
        wrapper = soup.find(class_="cards-simple-wrapper")
        row = wrapper.find(class_="w3-row") if wrapper else None
        if not row:
            self.logger.warning("SyrTelephone wrapper/row selectors returned no match")
            return

        for anchor in row.find_all("a"):
            href = anchor.get("href") or ""
            if not href:
                continue
            detail_url = href if href.startswith("http") else f"{BASE_URL}/{href.lstrip('/')}"
            detail_soup = parse_html(client.get(detail_url).content)
            texts = detail_soup.find_all("p")
            if len(texts) < 4:
                continue
            name = texts[0].get_text()
            address = texts[2].get_text()
            raw_phone = texts[3].get_text()
            parts = raw_phone.split(" ")
            phone = parts[1].split("-")[0] if len(parts) > 1 else raw_phone
            if not name:
                continue
            yield LeadRecord(
                source=self.source_name,
                record_type="business",
                title=name,
                address=address,
                phone=phone.strip(),
                country="SY",
                url=detail_url,
            )
