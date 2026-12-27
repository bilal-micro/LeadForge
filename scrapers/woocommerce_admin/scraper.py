"""WooCommerce/WordPress admin HTML table + JSON analytics scraper (env-backed auth)."""

from __future__ import annotations

from typing import Iterable, Iterator

from core.base import BaseScraper
from core.config import ScraperRunConfig
from core.html_utils import HTMLNode, parse_html
from core.http_client import ResilientHttpClient
from core.models import LeadRecord, Target
from core.registry import register_scraper


def parse_admin_table(html: bytes | str) -> list[dict[str, str]]:
    """Parse WordPress/Django admin HTML table skipping `hidden` columns.

    Preserves `.column-primary .order-view` extraction from the legacy script
    while avoiding list mutation bugs while iterating.
    """
    soup = parse_html(html)
    table = soup.find("table")
    if not table:
        return []

    header_row = table.find("thead") or table.find("tr")
    if not header_row:
        return []
    headers = [
        th.get_text()
        for th in header_row.find_all("th")
        if "hidden" not in th.classes and th.get_text()
    ]

    rows: list[dict[str, str]] = []
    for tr in table.find_all("tr")[1:]:
        visible_cells = [td for td in tr.find_all("td") if "hidden" not in td.classes]
        if not visible_cells:
            continue
        row_data: dict[str, str] = {}
        for idx, cell in enumerate(visible_cells):
            if idx >= len(headers):
                break
            if "column-primary" in cell.classes:
                order_view = cell.find(class_="order-view")
                val = order_view.get_text() if order_view else cell.get_text()
            else:
                val = cell.get_text()
            if val:
                row_data[headers[idx]] = val
        if row_data:
            rows.append(row_data)

    return rows


@register_scraper
class WooCommerceAdminScraper(BaseScraper):
    """Extracts orders, customers, or products from configured WP/WooCommerce admin."""

    source_name = "woocommerce_admin"
    description = "WooCommerce / WordPress admin HTML table & JSON reports scraper."
    record_type = "order"
    required_env_vars = ("WP_BASE_URL", "WP_COOKIES", "WP_NONCE")

    def discover(self, run_config: ScraperRunConfig) -> Iterator[Target]:
        base = self.app_config.wp_base_url or "https://your-store.example.com"
        mode = str(run_config.extra.get("mode", "orders")).lower()
        for page in range(1, max(1, run_config.max_pages) + 1):
            if mode == "customers":
                yield Target(
                    target_id=f"wc:customers-p{page}",
                    url=f"{base}/wp-json/wc-analytics/reports/customers",
                    metadata={
                        "mode": "json",
                        "params": {
                            "orderby": "date_last_active",
                            "order": "desc",
                            "page": str(page),
                            "per_page": str(min(run_config.page_size, 100)),
                            "_locale": "user",
                        },
                    },
                )
            else:
                yield Target(
                    target_id=f"wc:orders-p{page}",
                    url=f"{base}/wp-admin/edit.php",
                    metadata={"mode": "html", "params": {"post_type": "shop_order", "paged": str(page)}},
                )

    def extract(
        self,
        target: Target,
        run_config: ScraperRunConfig,
        client: ResilientHttpClient,
    ) -> Iterable[LeadRecord]:
        del run_config
        headers = {"Accept": "application/json, text/html;q=0.9"}
        if self.app_config.wp_nonce:
            headers["X-WP-Nonce"] = self.app_config.wp_nonce
        if self.app_config.wp_base_url:
            headers["Referer"] = f"{self.app_config.wp_base_url}/wp-admin/"

        resp = client.get(
            target.url,
            params=target.metadata["params"],
            headers=headers,
            cookies=self.app_config.wp_cookies or None,
        )

        if target.metadata.get("mode") == "json" or "application/json" in resp.headers.get("content-type", ""):
            payload = resp.json()
            items = payload if isinstance(payload, list) else payload.get("data", [])
            for item in items:
                name = str(item.get("name") or item.get("username") or item.get("email") or "").strip()
                if not name:
                    continue
                yield LeadRecord(
                    source=self.source_name,
                    record_type="customer",
                    title=name,
                    email=str(item.get("email") or ""),
                    source_record_id=str(item.get("id") or item.get("user_id") or name),
                    raw_metadata={k: v for k, v in item.items() if k in {"orders_count", "total_spend", "country"}},
                )
            return

        for row in parse_admin_table(resp.content):
            title = next(iter(row.values()), "")
            if not title:
                continue
            yield LeadRecord(
                source=self.source_name,
                record_type="order",
                title=title,
                source_record_id=title,
                raw_metadata={**row, "admin_page_url": target.url},
            )
