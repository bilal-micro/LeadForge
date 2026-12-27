"""Typed pipeline telemetry events shared by CLI runs and the UI Simulator."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Callable, Literal

from core.models import utc_now_iso

EventType = Literal[
    "job_started",
    "worker_dispatched",
    "throttle_backoff",
    "retry_scheduled",
    "record_extracted",
    "record_deduplicated",
    "checkpoint_saved",
    "export_completed",
    "job_finished",
    "error",
]


@dataclass(slots=True)
class PipelineEvent:
    """Single telemetry event emitted during a scraping pipeline run."""

    event_type: EventType
    run_id: str
    source: str
    stage: str
    worker_id: str = "worker-1"
    message: str = ""
    payload: dict[str, Any] = field(default_factory=dict)
    timestamp: str = field(default_factory=utc_now_iso)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class EventEmitter:
    """Dispatches `PipelineEvent` objects to callbacks and an optional JSONL sink."""

    def __init__(
        self,
        *,
        run_id: str,
        source: str,
        jsonl_path: str | Path | None = None,
        listeners: list[Callable[[PipelineEvent], None]] | None = None,
    ) -> None:
        self.run_id = run_id
        self.source = source
        self.jsonl_path = Path(jsonl_path) if jsonl_path else None
        self._listeners: list[Callable[[PipelineEvent], None]] = list(listeners or [])
        self.events: list[PipelineEvent] = []
        if self.jsonl_path:
            self.jsonl_path.parent.mkdir(parents=True, exist_ok=True)

    def emit(
        self,
        event_type: EventType,
        stage: str,
        message: str = "",
        *,
        worker_id: str = "worker-1",
        payload: dict[str, Any] | None = None,
    ) -> PipelineEvent:
        """Record, persist (if configured), and broadcast a pipeline event."""
        event = PipelineEvent(
            event_type=event_type,
            run_id=self.run_id,
            source=self.source,
            stage=stage,
            worker_id=worker_id,
            message=message,
            payload=payload or {},
        )
        self.events.append(event)
        if self.jsonl_path:
            with self.jsonl_path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(event.to_dict(), ensure_ascii=False) + "\n")
        for listener in self._listeners:
            listener(event)
        return event
