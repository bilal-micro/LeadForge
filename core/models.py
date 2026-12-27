"""Unified data models for leads, jobs, orders, targets, and run summaries."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Any, Literal

RecordType = Literal["business", "job", "order", "customer", "product"]


def utc_now_iso() -> str:
    """Return an ISO-8601 UTC timestamp string."""
    return datetime.now(timezone.utc).isoformat()


@dataclass(slots=True)
class Target:
    """Unit of work yielded by `BaseScraper.discover`."""

    target_id: str
    url: str = ""
    cursor_key: str = ""
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass(slots=True)
class LeadRecord:
    """Normalized record emitted by every scraper plugin."""

    source: str
    title: str
    record_type: RecordType = "business"
    category: str = ""
    phone: str = ""
    email: str = ""
    website: str = ""
    url: str = ""
    place_id: str = ""
    source_record_id: str = ""
    address: str = ""
    city: str = ""
    region: str = ""
    country: str = ""
    lat: float | None = None
    lon: float | None = None
    rating: float | None = None
    reviews_count: int | None = None
    budget: str = ""
    skills: list[str] = field(default_factory=list)
    scraped_at: str = field(default_factory=utc_now_iso)
    raw_metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Serialize record into a JSON-compatible dictionary."""
        return asdict(self)

    def to_flat_dict(self) -> dict[str, Any]:
        """Flatten nested fields for CSV export."""
        data = self.to_dict()
        data["skills"] = ", ".join(self.skills)
        data["raw_metadata"] = ""
        return data

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> LeadRecord:
        """Hydrate a LeadRecord from persisted checkpoint JSON."""
        valid = {f for f in cls.__dataclass_fields__}
        filtered = {k: v for k, v in data.items() if k in valid}
        if "skills" in filtered and isinstance(filtered["skills"], str):
            filtered["skills"] = [s.strip() for s in filtered["skills"].split(",") if s.strip()]
        return cls(**filtered)


@dataclass(slots=True)
class RunSummary:
    """Final metrics returned after a scraper run completes or stops."""

    run_id: str
    source: str
    query: str
    status: str
    started_at: str
    finished_at: str
    targets_total: int = 0
    targets_processed: int = 0
    records_seen: int = 0
    records_unique: int = 0
    duplicates_dropped: int = 0
    retries: int = 0
    throttles: int = 0
    errors: int = 0
    export_format: str = "json"
    export_target: str = ""
    resumed_from_checkpoint: bool = False
    checkpoint_path: str = ""

    def to_dict(self) -> dict[str, Any]:
        """Serialize summary to a dictionary."""
        return asdict(self)
