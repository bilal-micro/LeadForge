"""Tests for JSON, JSONL, UTF-8 BOM CSV, and HMAC-signed Webhook exporters."""

from __future__ import annotations

import hashlib
import hmac
import json
from pathlib import Path

import httpx

from core.models import LeadRecord
from exporters.csv_exporter import CsvExporter
from exporters.json_exporter import JsonExporter, JsonlExporter
from exporters.webhook_exporter import WebhookExporter


def _sample_records() -> list[LeadRecord]:
    return [
        LeadRecord(
            source="gmaps",
            title="عيادة النيل",
            category="Dental",
            phone="+201001234567",
            city="Cairo",
            skills=["dentistry"],
        ),
        LeadRecord(
            source="gmaps",
            title="Maadi Medical Center",
            category="Clinic",
            phone="+20225190000",
            city="Cairo",
        ),
    ]


def test_json_and_jsonl_exporters(tmp_path: Path) -> None:
    records = _sample_records()
    json_path = JsonExporter(output_path=tmp_path / "leads.json").export(records, run_id="r1", source="gmaps")
    loaded = json.loads(Path(json_path).read_text(encoding="utf-8"))
    assert loaded["count"] == 2
    assert loaded["records"][0]["title"] == "عيادة النيل"

    jsonl_path = JsonlExporter(output_path=tmp_path / "leads.jsonl").export(records, run_id="r1", source="gmaps")
    lines = Path(jsonl_path).read_text(encoding="utf-8").strip().splitlines()
    assert len(lines) == 2
    assert json.loads(lines[1])["title"] == "Maadi Medical Center"


def test_csv_exporter_uses_utf8_bom_for_arabic(tmp_path: Path) -> None:
    csv_path = CsvExporter(output_path=tmp_path / "leads.csv").export(
        _sample_records(), run_id="r1", source="gmaps"
    )
    raw = Path(csv_path).read_bytes()
    assert raw.startswith(b"\xef\xbb\xbf")
    text = raw.decode("utf-8-sig")
    assert "عيادة النيل" in text
    assert "+201001234567" in text


def test_webhook_exporter_batches_and_hmac_signs() -> None:
    captured: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured.append(request)
        return httpx.Response(200, json={"accepted": True})

    exporter = WebhookExporter(
        webhook_url="https://crm.example.com/ingest",
        auth_token="crm-tok",
        signing_secret="hmac-secret",
        batch_size=1,
        transport=httpx.MockTransport(handler),
    )
    result = exporter.export(_sample_records(), run_id="r1", source="gmaps")
    assert "2 batch(es)" in result
    assert len(captured) == 2
    req = captured[0]
    assert req.headers["Authorization"] == "Bearer crm-tok"
    expected_sig = hmac.new(b"hmac-secret", req.content, hashlib.sha256).hexdigest()
    assert req.headers["X-Signature-256"] == f"sha256={expected_sig}"


def test_webhook_dry_run_skips_network() -> None:
    exporter = WebhookExporter(webhook_url="https://crm.example.com/ingest", dry_run=True)
    result = exporter.export(_sample_records(), run_id="r1", source="gmaps")
    assert "dry-run" in result
    assert len(exporter.last_payloads) == 1
