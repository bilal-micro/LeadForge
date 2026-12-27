"""End-to-end Click CLI tests."""

from __future__ import annotations

import json
from pathlib import Path

from click.testing import CliRunner

from cli import cli


def test_cli_list_displays_all_ten_plugins() -> None:
    runner = CliRunner()
    result = runner.invoke(cli, ["list"])
    assert result.exit_code == 0, result.output
    for plugin in (
        "dalylak",
        "freelancer",
        "gmaps",
        "mostaql",
        "opensooq",
        "syrtelephone",
        "thiqah_ksa",
        "truelancer",
        "woocommerce_admin",
        "workana",
    ):
        assert plugin in result.output


def test_cli_run_gmaps_dry_run_webhook_and_events(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("SCRAPER_CHECKPOINT_DIR", str(tmp_path / "ckpt"))
    monkeypatch.setenv("SCRAPER_OUTPUT_DIR", str(tmp_path / "out"))
    events_path = tmp_path / "events.jsonl"

    runner = CliRunner()
    result = runner.invoke(
        cli,
        [
            "run",
            "gmaps",
            "--query",
            "clinics in Cairo",
            "--export",
            "webhook",
            "--dry-run",
            "--run-id",
            "gmaps_cli_test",
            "--emit-events",
            str(events_path),
            "--json-summary",
        ],
    )
    assert result.exit_code == 0, result.output
    summary = json.loads(result.output)
    assert summary["run_id"] == "gmaps_cli_test"
    assert summary["source"] == "gmaps"
    assert summary["records_unique"] == 2
    assert summary["duplicates_dropped"] == 1
    assert summary["export_format"] == "webhook"
    assert events_path.exists()
    events = [json.loads(line) for line in events_path.read_text(encoding="utf-8").splitlines()]
    event_types = {e["event_type"] for e in events}
    assert {"job_started", "record_extracted", "record_deduplicated", "checkpoint_saved", "export_completed", "job_finished"} <= event_types

    # Checkpoints command lists the saved run
    ckpt_res = runner.invoke(cli, ["checkpoints"])
    assert ckpt_res.exit_code == 0
    assert "gmaps_cli_test" in ckpt_res.output

    # Resume command succeeds cleanly
    resume_res = runner.invoke(
        cli,
        ["resume", "gmaps_cli_test", "--export", "csv", "--output", str(tmp_path / "resumed.csv"), "--dry-run", "--json-summary"],
    )
    assert resume_res.exit_code == 0, resume_res.output
    resumed = json.loads(resume_res.output)
    assert resumed["resumed_from_checkpoint"] is True
    assert Path(tmp_path / "resumed.csv").read_bytes().startswith(b"\xef\xbb\xbf")
