"""JSON and JSONL exporters."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Sequence

from core.models import LeadRecord, utc_now_iso
from exporters.base import BaseExporter


class JsonExporter(BaseExporter):
    """Exports records as a structured UTF-8 JSON envelope."""

    format_name = "json"

    def __init__(self, *, output_path: str | Path | None = None, default_dir: Path = Path("data")) -> None:
        self.output_path = Path(output_path) if output_path else None
        self.default_dir = Path(default_dir)

    def export(self, records: Sequence[LeadRecord], *, run_id: str, source: str) -> str:
        target = self.output_path or (self.default_dir / f"{run_id}.json")
        target.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "run_id": run_id,
            "source": source,
            "exported_at": utc_now_iso(),
            "count": len(records),
            "records": [r.to_dict() for r in records],
        }
        target.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        return str(target)


class JsonlExporter(BaseExporter):
    """Exports records as newline-delimited UTF-8 JSON (streaming-friendly)."""

    format_name = "jsonl"

    def __init__(self, *, output_path: str | Path | None = None, default_dir: Path = Path("data")) -> None:
        self.output_path = Path(output_path) if output_path else None
        self.default_dir = Path(default_dir)

    def export(self, records: Sequence[LeadRecord], *, run_id: str, source: str) -> str:
        del source
        target = self.output_path or (self.default_dir / f"{run_id}.jsonl")
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("w", encoding="utf-8") as fh:
            for record in records:
                fh.write(json.dumps(record.to_dict(), ensure_ascii=False) + "\n")
        return str(target)
