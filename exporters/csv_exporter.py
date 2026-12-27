"""RFC 4180 CSV exporter with UTF-8 BOM for Arabic/multilingual Excel support."""

from __future__ import annotations

import csv
from pathlib import Path
from typing import Sequence

from core.models import LeadRecord
from exporters.base import BaseExporter

CSV_COLUMNS: tuple[str, ...] = (
    "source",
    "record_type",
    "title",
    "category",
    "phone",
    "email",
    "website",
    "url",
    "place_id",
    "source_record_id",
    "address",
    "city",
    "region",
    "country",
    "lat",
    "lon",
    "rating",
    "reviews_count",
    "budget",
    "skills",
    "scraped_at",
)


class CsvExporter(BaseExporter):
    """Exports normalized `LeadRecord` items to UTF-8 BOM CSV."""

    format_name = "csv"

    def __init__(self, *, output_path: str | Path | None = None, default_dir: Path = Path("data")) -> None:
        self.output_path = Path(output_path) if output_path else None
        self.default_dir = Path(default_dir)

    def export(self, records: Sequence[LeadRecord], *, run_id: str, source: str) -> str:
        del source
        target = self.output_path or (self.default_dir / f"{run_id}.csv")
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("w", encoding="utf-8-sig", newline="") as fh:
            writer = csv.DictWriter(fh, fieldnames=CSV_COLUMNS, extrasaction="ignore")
            writer.writeheader()
            for record in records:
                writer.writerow(record.to_flat_dict())
        return str(target)
