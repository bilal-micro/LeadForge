"""Deterministic multi-key lead deduplication (place_id, phone, URL, source_id)."""

from __future__ import annotations

import re
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from core.models import LeadRecord

_TRACKING_PARAMS = frozenset(
    {
        "utm_source",
        "utm_medium",
        "utm_campaign",
        "utm_term",
        "utm_content",
        "fbclid",
        "gclid",
        "ref",
        "ref_src",
        "_",
    }
)
_ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def normalize_phone(raw: str) -> str:
    """Normalize phone numbers to canonical digits (stripping spaces/dashes/leading 00)."""
    if not raw:
        return ""
    translated = raw.translate(_ARABIC_DIGITS)
    digits = re.sub(r"\D", "", translated)
    if digits.startswith("00"):
        digits = digits[2:]
    return digits if len(digits) >= 7 else ""


def normalize_url(raw: str) -> str:
    """Canonicalize URLs by lowercasing host, stripping tracking params and trailing slash."""
    value = raw.strip()
    if not value:
        return ""
    parsed = urlparse(value)
    if not parsed.scheme or not parsed.netloc:
        return value.rstrip("/").lower()
    query_pairs = [
        (k, v)
        for k, v in parse_qsl(parsed.query, keep_blank_values=False)
        if k.lower() not in _TRACKING_PARAMS
    ]
    query_pairs.sort()
    path = parsed.path.rstrip("/")
    return urlunparse(
        (
            parsed.scheme.lower(),
            parsed.netloc.lower(),
            path,
            "",
            urlencode(query_pairs),
            "",
        )
    )


def _normalize_text(raw: str) -> str:
    return re.sub(r"\s+", " ", raw.strip().lower())


def build_dedup_keys(record: LeadRecord) -> list[str]:
    """Build ordered identity keys for a `LeadRecord`."""
    keys: list[str] = []
    if record.place_id.strip():
        keys.append(f"place_id:{record.place_id.strip().lower()}")
    if record.source_record_id.strip():
        keys.append(f"source_id:{record.source.lower()}:{record.source_record_id.strip().lower()}")
    phone = normalize_phone(record.phone)
    if phone:
        keys.append(f"phone:{phone}")
    url = normalize_url(record.url)
    if url:
        keys.append(f"url:{url}")
    if not keys:
        title = _normalize_text(record.title)
        city = _normalize_text(record.city or record.region or record.address)
        keys.append(f"composite:{record.source.lower()}|{title}|{city}")
    return keys


class LeadDeduplicator:
    """Tracks seen identity keys across batches and checkpoint/resume sessions."""

    def __init__(self, initial_keys: set[str] | list[str] | None = None) -> None:
        self._seen_keys: set[str] = set(initial_keys or [])
        self.duplicates_dropped: int = 0

    @property
    def seen_keys(self) -> set[str]:
        return set(self._seen_keys)

    def check_and_add(self, record: LeadRecord) -> tuple[bool, str | None]:
        """Return `(is_unique, matched_duplicate_key)` and register keys if unique."""
        keys = build_dedup_keys(record)
        for key in keys:
            if key in self._seen_keys:
                self.duplicates_dropped += 1
                return False, key
        self._seen_keys.update(keys)
        return True, None
