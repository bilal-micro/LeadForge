"""Atomic checkpoint & resume persistence so interrupted runs never lose leads."""

from __future__ import annotations

import json
import os
import tempfile
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from core.models import LeadRecord, utc_now_iso


@dataclass(slots=True)
class CheckpointData:
    """Serializable snapshot of an in-progress or completed scraper job."""

    run_id: str
    source: str
    query: str
    status: str = "running"  # running | interrupted | completed | failed
    cursor: int = 0
    completed_targets: list[str] = field(default_factory=list)
    seen_keys: list[str] = field(default_factory=list)
    records: list[dict[str, Any]] = field(default_factory=list)
    stats: dict[str, Any] = field(default_factory=dict)
    started_at: str = field(default_factory=utc_now_iso)
    updated_at: str = field(default_factory=utc_now_iso)
    error_message: str = ""

    def to_records(self) -> list[LeadRecord]:
        return [LeadRecord.from_dict(item) for item in self.records]


class CheckpointStore:
    """Stores checkpoint JSON files atomically using temp-file + `os.replace`."""

    def __init__(self, base_dir: str | Path = "checkpoints") -> None:
        self.base_dir = Path(base_dir)
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def path_for(self, run_id: str) -> Path:
        safe_id = "".join(c if c.isalnum() or c in {"-", "_"} else "_" for c in run_id)
        return self.base_dir / f"{safe_id}.json"

    def save(self, data: CheckpointData) -> Path:
        """Atomically persist checkpoint snapshot to disk."""
        data.updated_at = utc_now_iso()
        target = self.path_for(data.run_id)
        payload = json.dumps(asdict(data), ensure_ascii=False, indent=2)

        fd, tmp_name = tempfile.mkstemp(dir=self.base_dir, prefix=f".{data.run_id}_", suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                fh.write(payload)
                fh.flush()
                os.fsync(fh.fileno())
            os.replace(tmp_name, target)
        except Exception:
            if os.path.exists(tmp_name):
                os.unlink(tmp_name)
            raise
        return target

    def load(self, run_id: str) -> CheckpointData:
        """Load an existing checkpoint by `run_id`."""
        target = self.path_for(run_id)
        if not target.exists():
            raise FileNotFoundError(f"Checkpoint not found: {target}")
        raw = json.loads(target.read_text(encoding="utf-8"))
        return CheckpointData(**raw)

    def list_all(self) -> list[CheckpointData]:
        """List all saved checkpoints ordered newest first."""
        items: list[CheckpointData] = []
        for path in self.base_dir.glob("*.json"):
            try:
                raw = json.loads(path.read_text(encoding="utf-8"))
                items.append(CheckpointData(**raw))
            except (json.JSONDecodeError, TypeError, ValueError):
                continue
        items.sort(key=lambda c: c.updated_at, reverse=True)
        return items
