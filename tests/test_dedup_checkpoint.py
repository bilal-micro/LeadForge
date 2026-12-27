"""Tests for multi-key deduplication and atomic checkpoint/resume."""

from __future__ import annotations

from pathlib import Path
from typing import Iterable, Iterator

from core.base import BaseScraper
from core.checkpoint import CheckpointStore
from core.config import AppConfig, ScraperRunConfig
from core.dedup import LeadDeduplicator, normalize_phone, normalize_url
from core.http_client import ResilientHttpClient
from core.models import LeadRecord, Target
from exporters.json_exporter import JsonExporter


def test_normalize_phone_and_url() -> None:
    assert normalize_phone("+20 (100) 123-4567") == "201001234567"
    assert normalize_phone("0020 100 123 4567") == "201001234567"
    assert normalize_phone("٠١٠٠١٢٣٤٥٦٧") == "01001234567"
    assert (
        normalize_url("HTTPS://Example.com/place/1/?utm_source=maps&b=2&a=1")
        == "https://example.com/place/1?a=1&b=2"
    )


def test_dedup_by_place_id_phone_and_url() -> None:
    dedup = LeadDeduplicator()
    base = LeadRecord(
        source="gmaps",
        title="Clinic A",
        place_id="0x1:0x2",
        phone="+20 100 555 0000",
        url="https://maps.google.com/place/a/?utm_source=g",
    )
    assert dedup.check_and_add(base)[0] is True

    same_place = LeadRecord(source="gmaps", title="Clinic A Renamed", place_id="0x1:0x2")
    assert dedup.check_and_add(same_place) == (False, "place_id:0x1:0x2")

    same_phone = LeadRecord(source="gmaps", title="Clinic A Branch", phone="0020-100-555-0000")
    assert dedup.check_and_add(same_phone) == (False, "phone:201005550000")

    same_url = LeadRecord(source="gmaps", title="Clinic A Dup", url="https://maps.google.com/place/a/")
    assert dedup.check_and_add(same_url) == (False, "url:https://maps.google.com/place/a")

    unique_other = LeadRecord(source="gmaps", title="Clinic B", phone="+20 111 999 8888")
    assert dedup.check_and_add(unique_other)[0] is True
    assert dedup.duplicates_dropped == 3


class _FlakyScraper(BaseScraper):
    source_name = "flaky_test"

    def __init__(self, app_config: AppConfig, fail_on_target: str | None = None) -> None:
        super().__init__(app_config)
        self.fail_on_target = fail_on_target

    def discover(self, run_config: ScraperRunConfig) -> Iterator[Target]:
        del run_config
        yield Target(target_id="p1", url="https://example.com/1")
        yield Target(target_id="p2", url="https://example.com/2")
        yield Target(target_id="p3", url="https://example.com/3")

    def extract(self, target: Target, run_config: ScraperRunConfig, client: ResilientHttpClient) -> Iterable[LeadRecord]:
        del run_config, client
        if target.target_id == self.fail_on_target:
            raise KeyboardInterrupt("Simulated Ctrl+C")
        if target.target_id == "p1":
            return [LeadRecord(source=self.source_name, title="Lead 1", phone="01001112222")]
        if target.target_id == "p2":
            return [
                LeadRecord(source=self.source_name, title="Lead 1 Dup", phone="0100-111-2222"),
                LeadRecord(source=self.source_name, title="Lead 2", phone="01003334444"),
            ]
        return [LeadRecord(source=self.source_name, title="Lead 3", phone="01005556666")]


def test_checkpoint_and_resume_preserves_leads_without_dups(app_config: AppConfig, tmp_path: Path) -> None:
    store = CheckpointStore(tmp_path / "ckpt")
    exporter = JsonExporter(output_path=tmp_path / "out.json")
    cfg = ScraperRunConfig(run_id="resume_demo", query="clinics", checkpoint_every=1, sleep_enabled=False)

    # First run interrupts on p2 after saving p1
    first = _FlakyScraper(app_config, fail_on_target="p2")
    summary_1 = first.run(cfg, exporter, checkpoint_store=store)
    assert summary_1.status == "interrupted"
    assert summary_1.records_unique == 1

    saved = store.load("resume_demo")
    assert saved.status == "interrupted"
    assert saved.completed_targets == ["p1"]

    # Second run resumes from checkpoint and collects p2 + p3 while deduping Lead 1 Dup
    second = _FlakyScraper(app_config, fail_on_target=None)
    summary_2 = second.run(cfg, exporter, checkpoint_store=store, resume_run_id="resume_demo")
    assert summary_2.status == "completed"
    assert summary_2.resumed_from_checkpoint is True
    assert summary_2.records_unique == 3
    assert summary_2.duplicates_dropped == 1
