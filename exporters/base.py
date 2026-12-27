"""Base exporter contract and factory."""

from __future__ import annotations

from abc import ABC, abstractmethod
from pathlib import Path
from typing import Sequence

import httpx

from core.config import AppConfig
from core.models import LeadRecord


class BaseExporter(ABC):
    """Abstract interface for exporting normalized `LeadRecord` collections."""

    format_name: str = ""

    @abstractmethod
    def export(
        self,
        records: Sequence[LeadRecord],
        *,
        run_id: str,
        source: str,
    ) -> str:
        """Persist or transmit records and return the target path/URL descriptor."""


def build_exporter(
    fmt: str,
    app_config: AppConfig,
    *,
    output_path: str = "",
    webhook_url: str = "",
    dry_run: bool = False,
    transport: httpx.BaseTransport | None = None,
) -> BaseExporter:
    """Instantiate an exporter plugin for `json`, `jsonl`, `csv`, or `webhook`."""
    from exporters.csv_exporter import CsvExporter
    from exporters.json_exporter import JsonExporter, JsonlExporter
    from exporters.webhook_exporter import WebhookExporter

    key = fmt.strip().lower()
    out_dir = Path(app_config.output_dir)

    if key == "json":
        return JsonExporter(output_path=output_path or None, default_dir=out_dir)
    if key == "jsonl":
        return JsonlExporter(output_path=output_path or None, default_dir=out_dir)
    if key == "csv":
        return CsvExporter(output_path=output_path or None, default_dir=out_dir)
    if key == "webhook":
        return WebhookExporter(
            webhook_url=webhook_url or app_config.webhook_url,
            auth_token=app_config.webhook_auth_token,
            signing_secret=app_config.webhook_signing_secret,
            batch_size=app_config.webhook_batch_size,
            timeout_seconds=app_config.webhook_timeout_seconds,
            dry_run=dry_run,
            transport=transport,
        )
    raise ValueError(f"Unsupported export format '{fmt}'. Choose from: json, jsonl, csv, webhook.")
