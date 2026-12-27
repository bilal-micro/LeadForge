"""HTML & JSON parser preserving verified Google Maps selectors from ext_google_map."""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import parse_qs, urlparse

from core.html_utils import HTMLNode, parse_html
from core.models import LeadRecord

CARD_SELECTOR = 'div.Nv2PK, div[role="article"]'
NO_RESULTS_RE = re.compile(
    r"لم يتم العثور على نتائج|لم يتم العثور على أي نتائج|لم يتم العثور على|لا توجد نتائج|"
    r"ليست هناك نتائج|يتعذر على خرائط Google العثور|لا يمكن لخرائط Google العثور|"
    r"Google Maps can'?t find|No results found",
    re.IGNORECASE,
)
END_OF_LIST_RE = re.compile(
    r"You've reached the end of the list|وصلت إلى نهاية القائمة|No more results|لا توجد نتائج أخرى",
    re.IGNORECASE,
)
_COORD_3D4D_RE = re.compile(r"!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)")
_COORD_AT_RE = re.compile(r"@(-?\d+\.\d+),(-?\d+\.\d+)")
_CID_RE = re.compile(r"0x[0-9a-fA-F]+:0x[0-9a-fA-F]+")
_PHONE_FALLBACK_RE = re.compile(r"(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}")
_INT_RE = re.compile(r"([\d,]+)")
_FLOAT_RE = re.compile(r"(\d+(?:\.\d+)?)")


def extract_coords_and_place_id(url: str, title: str = "") -> tuple[float | None, float | None, str]:
    """Extract `(lat, lon, place_id)` using the same regexes as `content.js`."""
    lat: float | None = None
    lon: float | None = None
    coord_match = _COORD_3D4D_RE.search(url) or _COORD_AT_RE.search(url)
    if coord_match:
        lat = float(coord_match.group(1))
        lon = float(coord_match.group(2))
    cid_match = _CID_RE.search(url)
    place_id = cid_match.group(0) if cid_match else f"{title}|{lat or ''}|{lon or ''}"
    return lat, lon, place_id


def unwrap_google_redirect(raw_href: str) -> str:
    """Unwrap `/url?q=...` outbound redirect URLs."""
    if "/url?q=" in raw_href:
        parsed = urlparse(raw_href)
        q_vals = parse_qs(parsed.query).get("q")
        if q_vals:
            return q_vals[0]
    return raw_href


def _parse_rating(raw: str) -> float | None:
    match = _FLOAT_RE.search(raw)
    return float(match.group(1)) if match else None


def _parse_reviews(raw: str) -> int | None:
    match = _INT_RE.search(raw)
    return int(match.group(1).replace(",", "")) if match else None


def has_no_results(html_or_text: str) -> bool:
    """Detect Arabic or English Google Maps empty/desert messages."""
    return bool(NO_RESULTS_RE.search(html_or_text))


def is_end_of_list(html_or_text: str) -> bool:
    """Detect Arabic or English end-of-feed markers."""
    return bool(END_OF_LIST_RE.search(html_or_text))


def parse_card_node(card: HTMLNode, *, origin: str = "https://www.google.com", area: str = "") -> LeadRecord | None:
    """Parse a single `div.Nv2PK` / `div[role="article"]` card node."""
    title_el = card.select_one('.fontHeadlineSmall, .qBF1Pd, h3, [role="heading"]')
    title = title_el.get_text() if title_el else ""
    if not title:
        return None

    link_el = card.select_one('a.hfpxzc, a[href*="/maps/place/"]')
    url = (link_el.get("href") or "") if link_el else ""
    if url.startswith("/"):
        url = f"{origin}{url}"

    lat, lon, place_id = extract_coords_and_place_id(url, title)

    rating_el = card.select_one('.MW4etd, span[aria-label*="stars"], span[aria-label*="نجوم"]')
    rating = _parse_rating(rating_el.get_text() or (rating_el.get("aria-label") or "")) if rating_el else None

    reviews_el = card.select_one('.UY7F9, span[aria-label*="reviews"], span[aria-label*="مراجعة"]')
    reviews_count = _parse_reviews(reviews_el.get_text() or (reviews_el.get("aria-label") or "")) if reviews_el else None

    phone_el = card.select_one('.UsdlK, [data-tooltip*="phone"], [data-tooltip*="هاتف"]')
    phone = phone_el.get_text() if phone_el else ""
    if not phone:
        phone_match = _PHONE_FALLBACK_RE.search(card.get_text())
        if phone_match and len(phone_match.group(0)) >= 7:
            phone = phone_match.group(0).strip()

    category = ""
    address = ""
    text_blocks = [b.get_text() for b in card.select(".W4Efsd") if b.get_text()]
    if text_blocks:
        parts = [p.strip() for p in text_blocks[0].split("·") if p.strip()]
        if parts:
            category = parts[0]
        if len(parts) > 1:
            address = parts[1]
        if not address and len(text_blocks) > 1:
            address = text_blocks[1].replace("·", "").strip()

    web_el = card.select_one(
        'a.lcr4fd, a[data-value*="Website"], a[aria-label*="Website"], a[aria-label*="الموقع الإلكتروني"]'
    )
    website = unwrap_google_redirect(web_el.get("href") or "") if web_el else ""

    return LeadRecord(
        source="gmaps",
        record_type="business",
        title=title,
        category=category,
        phone=phone,
        website=website,
        url=url,
        place_id=place_id,
        address=address,
        region=area,
        lat=lat,
        lon=lon,
        rating=rating,
        reviews_count=reviews_count,
    )


def parse_gmaps_html(html: str, *, origin: str = "https://www.google.com", area: str = "") -> list[LeadRecord]:
    """Parse Google Maps search results HTML (cards + optional open place panel)."""
    if has_no_results(html):
        return []
    soup = parse_html(html)
    records: list[LeadRecord] = []
    for card in soup.select(CARD_SELECTOR):
        rec = parse_card_node(card, origin=origin, area=area)
        if rec is not None:
            records.append(rec)

    panel_rec = parse_place_panel_node(soup, area=area)
    if panel_rec is not None:
        records.append(panel_rec)
    return records


def parse_place_panel_node(soup: HTMLNode, *, page_url: str = "", area: str = "") -> LeadRecord | None:
    """Parse single open place details panel (`h1.DUwDvf`) matching `parseOpenPlacePanel()`."""
    title_el = soup.select_one("h1.DUwDvf")
    title = title_el.get_text() if title_el else ""
    if not title:
        return None
    lat, lon, place_id = extract_coords_and_place_id(page_url, title)
    cat_el = soup.select_one('button.DkEaL, [jsaction*="pane.rating.category"]')
    rating_el = soup.select_one('div.F7nice span[aria-hidden="true"], .MW4etd')
    reviews_el = soup.select_one('div.F7nice span[aria-label*="reviews"], div.F7nice span[aria-label*="مراجعة"], .UY7F9')
    phone_el = soup.select_one('button[data-item-id*="phone:tel:"], [data-tooltip*="هاتف"], [data-tooltip*="phone"]')
    addr_el = soup.select_one('button[data-item-id="address"], [data-tooltip*="عنوان"], [data-tooltip*="address"]')
    web_el = soup.select_one('a[data-item-id="authority"], a[aria-label*="Website"], a[aria-label*="الموقع الإلكتروني"]')

    phone = ""
    if phone_el:
        data_id = phone_el.get("data-item-id") or ""
        phone = data_id.replace("phone:tel:", "").strip() if "phone:tel:" in data_id else phone_el.get_text()

    return LeadRecord(
        source="gmaps",
        record_type="business",
        title=title,
        category=cat_el.get_text() if cat_el else "",
        phone=phone,
        website=unwrap_google_redirect(web_el.get("href") or "") if web_el else "",
        url=page_url,
        place_id=place_id,
        address=addr_el.get_text() if addr_el else "",
        region=area,
        lat=lat,
        lon=lon,
        rating=_parse_rating(rating_el.get_text()) if rating_el else None,
        reviews_count=_parse_reviews((reviews_el.get("aria-label") or "") or reviews_el.get_text())
        if reviews_el
        else None,
    )


def records_from_extension_json(items: list[dict[str, Any]]) -> list[LeadRecord]:
    """Convert records exported by the companion `ext_google_map` extension."""
    out: list[LeadRecord] = []
    for item in items:
        title = str(item.get("title") or "").strip()
        if not title:
            continue
        rating_val = item.get("rating")
        reviews_val = item.get("reviewsCount") or item.get("reviews_count")
        out.append(
            LeadRecord(
                source="gmaps",
                record_type="business",
                title=title,
                category=str(item.get("category") or ""),
                phone=str(item.get("phone") or ""),
                website=str(item.get("website") or ""),
                url=str(item.get("url") or ""),
                place_id=str(item.get("placeId") or item.get("place_id") or ""),
                address=str(item.get("address") or ""),
                region=str(item.get("scrapedArea") or ""),
                lat=float(item["lat"]) if item.get("lat") is not None else None,
                lon=float(item["lon"]) if item.get("lon") is not None else None,
                rating=_parse_rating(str(rating_val)) if rating_val not in (None, "") else None,
                reviews_count=_parse_reviews(str(reviews_val)) if reviews_val not in (None, "") else None,
            )
        )
    return out
