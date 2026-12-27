"""Batched Webhook / CRM API exporter with retry, optional HMAC signing, and dry-run."""

from __future__ import annotations

import hashlib
import hmac
import json
import time
from typing import Sequence

import httpx

from core.models import LeadRecord, utc_now_iso
from exporters.base import BaseExporter


class WebhookExporter(BaseExporter):
    """POSTs leads in batches to a CRM or Webhook ingestion endpoint."""

    format_name = "webhook"

    def __init__(
        self,
        *,
        webhook_url: str,
        auth_token: str = "",
        signing_secret: str = "",
        batch_size: int = 25,
        timeout_seconds: float = 15.0,
        max_retries: int = 3,
        dry_run: bool = False,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.webhook_url = webhook_url.strip()
        self.auth_token = auth_token.strip()
        self.signing_secret = signing_secret.strip()
        self.batch_size = max(1, batch_size)
        self.timeout_seconds = timeout_seconds
        self.max_retries = max(0, max_retries)
        self.dry_run = dry_run
        self._transport = transport
        self.sent_batches: int = 0
        self.last_payloads: list[dict[str, object]] = []

    def _build_headers(self, raw_body: bytes) -> dict[str, str]:
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        if self.auth_token:
            headers["Authorization"] = f"Bearer {self.auth_token}"
        if self.signing_secret:
            digest = hmac.new(
                self.signing_secret.encode("utf-8"),
                raw_body,
                hashlib.sha256,
            ).hexdigest()
            headers["X-Signature-256"] = f"sha256={digest}"
        return headers

    def export(self, records: Sequence[LeadRecord], *, run_id: str, source: str) -> str:
        items = list(records)
        if not items:
            return f"webhook://{self.webhook_url or 'dry-run'} (0 records)"

        batches = [items[i : i + self.batch_size] for i in range(0, len(items), self.batch_size)]
        if self.dry_run:
            for idx, batch in enumerate(batches, start=1):
                self.last_payloads.append(
                    {
                        "run_id": run_id,
                        "source": source,
                        "batch": idx,
                        "total_batches": len(batches),
                        "sent_at": utc_now_iso(),
                        "records": [r.to_dict() for r in batch],
                    }
                )
            self.sent_batches = len(batches)
            target = self.webhook_url or "dry-run://webhook"
            return f"{target} (dry-run: {len(batches)} batch(es), {len(items)} records)"

        if not self.webhook_url:
            raise ValueError("WEBHOOK_URL is required for live webhook export (or pass --dry-run).")

        client_kwargs: dict[str, object] = {"timeout": self.timeout_seconds}
        if self._transport is not None:
            client_kwargs["transport"] = self._transport

        with httpx.Client(**client_kwargs) as client:  # type: ignore[arg-type]
            for idx, batch in enumerate(batches, start=1):
                payload = {
                    "run_id": run_id,
                    "source": source,
                    "batch": idx,
                    "total_batches": len(batches),
                    "sent_at": utc_now_iso(),
                    "records": [r.to_dict() for r in batch],
                }
                raw_body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
                headers = self._build_headers(raw_body)
                self._post_with_retry(client, raw_body, headers)
                self.last_payloads.append(payload)
                self.sent_batches += 1

        return f"{self.webhook_url} ({self.sent_batches} batch(es), {len(items)} records)"

    def _post_with_retry(self, client: httpx.Client, raw_body: bytes, headers: dict[str, str]) -> None:
        for attempt in range(self.max_retries + 1):
            try:
                resp = client.post(self.webhook_url, content=raw_body, headers=headers)
                if resp.status_code in {429, 500, 502, 503, 504} and attempt < self.max_retries:
                    time.sleep(0.5 * (2**attempt))
                    continue
                resp.raise_for_status()
                return
            except (httpx.TimeoutException, httpx.TransportError):
                if attempt >= self.max_retries:
                    raise
                time.sleep(0.5 * (2**attempt))
