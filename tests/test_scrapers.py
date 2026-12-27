"""Offline selector & contract verification tests for all 10 scraper plugins."""

from __future__ import annotations

import json
from pathlib import Path

import httpx

from core.config import AppConfig, ScraperRunConfig
from exporters.json_exporter import JsonExporter
from scrapers.dalylak.scraper import DalylakScraper
from scrapers.freelancer.scraper import FreelancerScraper
from scrapers.gmaps.parser import has_no_results, parse_gmaps_html
from scrapers.gmaps.scraper import GmapsScraper
from scrapers.mostaql.scraper import MostaqlScraper
from scrapers.opensooq.scraper import OpenSooqScraper
from scrapers.syrtelephone.scraper import SyrTelephoneScraper
from scrapers.thiqah_ksa.scraper import ThiqahKsaScraper
from scrapers.truelancer.scraper import TruelancerScraper
from scrapers.woocommerce_admin.scraper import WooCommerceAdminScraper
from scrapers.workana.scraper import WorkanaScraper


def test_gmaps_parser_and_extension_json_import(app_config: AppConfig, tmp_path: Path) -> None:
    html = """
    <div class="Nv2PK">
      <div class="fontHeadlineSmall">Cairo Smile Clinic</div>
      <a class="hfpxzc" href="/maps/place/Cairo+Smile/data=!3d30.0444!4d31.2357!1s0x1458:0x9999">link</a>
      <span class="MW4etd">4.9</span>
      <span class="UY7F9">(210)</span>
      <span class="UsdlK">+20 100 222 3333</span>
      <div class="W4Efsd">Dental clinic · Nasr City</div>
      <a class="lcr4fd" href="https://www.google.com/url?q=https://cairosmile.example.com&amp;sa=U">Web</a>
    </div>
    """
    records = parse_gmaps_html(html, area="محافظة القاهرة")
    assert len(records) == 1
    rec = records[0]
    assert rec.title == "Cairo Smile Clinic"
    assert rec.place_id == "0x1458:0x9999"
    assert rec.lat == 30.0444 and rec.lon == 31.2357
    assert rec.rating == 4.9 and rec.reviews_count == 210
    assert rec.phone == "+20 100 222 3333"
    assert rec.category == "Dental clinic" and rec.address == "Nasr City"
    assert rec.website == "https://cairosmile.example.com"
    assert has_no_results("لم يتم العثور على نتائج في هذا النطاق") is True

    # Extension JSON import via GmapsScraper
    export_file = tmp_path / "ext_export.json"
    export_file.write_text(
        json.dumps([{"title": "Nile Vet", "phone": "+201223334444", "placeId": "0xa:0xb", "rating": "4.5"}]),
        encoding="utf-8",
    )
    scraper = GmapsScraper(app_config)
    summary = scraper.run(
        ScraperRunConfig(query="clinics in Cairo", input_file=str(export_file), sleep_enabled=False),
        JsonExporter(output_path=tmp_path / "gmaps.json"),
    )
    assert summary.records_unique == 1


def test_freelancer_scraper(app_config: AppConfig, tmp_path: Path) -> None:
    def handler(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"aaData": [{"project_name": "Build Python Scraper", "seo_url": "/projects/python/scraper-1"}]},
        )

    summary = FreelancerScraper(app_config, http_transport=httpx.MockTransport(handler)).run(
        ScraperRunConfig(query="python", max_pages=1, sleep_enabled=False),
        JsonExporter(output_path=tmp_path / "fl.json"),
    )
    assert summary.records_unique == 1


def test_mostaql_scraper(app_config: AppConfig, tmp_path: Path) -> None:
    def handler(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"collection": [{"rendered": '<a href="https://mostaql.com/project/99">تطوير أداة سحب بيانات</a>'}]},
        )

    summary = MostaqlScraper(app_config, http_transport=httpx.MockTransport(handler)).run(
        ScraperRunConfig(max_pages=1, sleep_enabled=False),
        JsonExporter(output_path=tmp_path / "mostaql.json"),
    )
    assert summary.records_unique == 1


def test_truelancer_scraper(app_config: AppConfig, tmp_path: Path) -> None:
    def handler(req: httpx.Request) -> httpx.Response:
        assert req.method == "POST"
        return httpx.Response(
            200,
            json={"projects": {"data": [{"title": "ETL Pipeline", "link": "https://www.truelancer.com/job/1"}]}},
        )

    summary = TruelancerScraper(app_config, http_transport=httpx.MockTransport(handler)).run(
        ScraperRunConfig(max_pages=1, sleep_enabled=False),
        JsonExporter(output_path=tmp_path / "tl.json"),
    )
    assert summary.records_unique == 1


def test_workana_scraper(app_config: AppConfig, tmp_path: Path) -> None:
    def handler(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"results": {"results": [{"slug": "build-api", "title": '<a href="/job/build-api">Build API</a>'}]}},
        )

    summary = WorkanaScraper(app_config, http_transport=httpx.MockTransport(handler)).run(
        ScraperRunConfig(max_pages=1, sleep_enabled=False),
        JsonExporter(output_path=tmp_path / "wk.json"),
    )
    assert summary.records_unique == 1


def test_thiqah_ksa_scraper(app_config: AppConfig, tmp_path: Path) -> None:
    def handler(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "data": [
                    {
                        "businessName": "Riyadh Auto Center",
                        "latitude": 24.7136,
                        "longitude": 46.6753,
                        "activities": [{"name": {"en": "Maintenance"}}],
                        "city": {
                            "name": {"en": "Riyadh"},
                            "governorateName": {"en": "Riyadh"},
                            "region": {"name": {"en": "Central"}},
                        },
                    }
                ]
            },
        )

    summary = ThiqahKsaScraper(app_config, http_transport=httpx.MockTransport(handler)).run(
        ScraperRunConfig(max_pages=1, sleep_enabled=False),
        JsonExporter(output_path=tmp_path / "thiqah.json"),
    )
    assert summary.records_unique == 1


def test_opensooq_scraper(app_config: AppConfig, tmp_path: Path) -> None:
    def handler(req: httpx.Request) -> httpx.Response:
        url = str(req.url)
        if "detail-1" in url:
            details = "".join(f'<div class="sc-3a4a26e9-12 drbpbl">{i}</div>' for i in range(10))
            details = details.replace(">1<", '><span class="sc-3a4a26e9-7 dWiehP">Tires</span><')
            details = details.replace(">2<", ">0501234567<").replace(">9<", ">Jeddah<")
            headings = "".join(f"<h2>H{i}</h2>" for i in range(5)) + "<h2>Jeddah Motors</h2>"
            return httpx.Response(200, text=f"<html>{headings}{details}</html>")
        if "/toyota" in url:
            return httpx.Response(
                200,
                text='<span class="sc-8a271201-2 iCLnan">15 stores</span>'
                '<div class="sc-8a271201-5 gutGXV"><a class="sc-8a271201-6 hEAOOZ" href="/detail-1">View</a></div>',
            )
        return httpx.Response(
            200,
            text='<div class="sc-7b8d15ae-0 jGqjV">skip</div>'
            '<div class="sc-7b8d15ae-0 jGqjV"><div class="sc-7b8d15ae-1 bcQvMb">'
            '<a href="/toyota"><span>icon</span><span>Toyota</span></a></div></div>',
        )

    summary = OpenSooqScraper(app_config, http_transport=httpx.MockTransport(handler)).run(
        ScraperRunConfig(max_pages=1, sleep_enabled=False),
        JsonExporter(output_path=tmp_path / "opensooq.json"),
    )
    assert summary.records_unique == 1


def test_dalylak_and_syrtelephone_scrapers(app_config: AppConfig, tmp_path: Path) -> None:
    def dalylak_handler(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            text='<div class="cats_row"><span class="cats_name">Al-Sham Auto</span>'
            '<span class="cats_address">Aleppo</span><span class="cats_phone">021123456</span></div>'
            '<div class="cats_list"><span class="cats_name">Star Garage</span>'
            '<span class="cats_address">Damascus</span><span class="cats_phone">011654321</span></div>',
        )

    d_sum = DalylakScraper(app_config, http_transport=httpx.MockTransport(dalylak_handler)).run(
        ScraperRunConfig(sleep_enabled=False),
        JsonExporter(output_path=tmp_path / "dalylak.json"),
    )
    assert d_sum.records_unique == 2

    def syr_handler(req: httpx.Request) -> httpx.Response:
        if "item-1" in str(req.url):
            return httpx.Response(
                200, text="<p>Damascus Parts</p><p>unused</p><p>Mazzeh</p><p>Tel: 0944111222-ext</p>"
            )
        return httpx.Response(
            200, text='<div class="cards-simple-wrapper"><div class="w3-row"><a href="/item-1">Go</a></div></div>'
        )

    s_sum = SyrTelephoneScraper(app_config, http_transport=httpx.MockTransport(syr_handler)).run(
        ScraperRunConfig(sleep_enabled=False),
        JsonExporter(output_path=tmp_path / "syr.json"),
    )
    assert s_sum.records_unique == 1


def test_woocommerce_admin_html_and_json(app_config: AppConfig, tmp_path: Path) -> None:
    html_table = """
    <table>
      <thead><tr><th>Order</th><th class="hidden">Secret</th><th>Total</th></tr></thead>
      <tbody>
        <tr><td class="column-primary"><span class="order-view">#1042</span></td><td class="hidden">x</td><td>150 EGP</td></tr>
      </tbody>
    </table>
    """

    def handler(req: httpx.Request) -> httpx.Response:
        if "customers" in str(req.url):
            return httpx.Response(200, json=[{"id": 7, "name": "Tariq", "email": "t@example.com"}])
        return httpx.Response(200, text=html_table, headers={"content-type": "text/html"})

    scraper = WooCommerceAdminScraper(app_config, http_transport=httpx.MockTransport(handler))
    orders_sum = scraper.run(
        ScraperRunConfig(max_pages=1, sleep_enabled=False),
        JsonExporter(output_path=tmp_path / "orders.json"),
    )
    assert orders_sum.records_unique == 1

    cust_sum = scraper.run(
        ScraperRunConfig(max_pages=1, sleep_enabled=False, extra={"mode": "customers"}),
        JsonExporter(output_path=tmp_path / "customers.json"),
    )
    assert cust_sum.records_unique == 1
