"""Unified CLI entrypoint for the Lead & Market Intelligence Scraping Suite."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import click
from rich.console import Console
from rich.table import Table

from core.checkpoint import CheckpointStore
from core.config import ScraperRunConfig, load_app_config
from core.registry import get_scraper, list_scrapers
from exporters.base import build_exporter

console = Console()


@click.group(help="Lead & Market Intelligence Scraping Suite CLI.")
@click.option("--env-file", type=click.Path(dir_okay=False), default=None, help="Optional path to .env file.")
@click.option("--log-format", type=click.Choice(["console", "json"]), default=None, help="Override log format.")
@click.pass_context
def cli(ctx: click.Context, env_file: str | None, log_format: str | None) -> None:
    app_config = load_app_config(env_file)
    if log_format:
        app_config.log_format = log_format
    ctx.ensure_object(dict)
    ctx.obj["app_config"] = app_config


@cli.command(name="list", help="List all registered scraper plugins.")
def list_cmd() -> None:
    scrapers = list_scrapers()
    table = Table(title="Registered Scraper Plugins")
    table.add_column("Source", style="cyan", no_wrap=True)
    table.add_column("Type", style="green")
    table.add_column("Env Vars", style="yellow")
    table.add_column("Description")

    for name, cls in scrapers.items():
        env_vars = ", ".join(cls.required_env_vars) if cls.required_env_vars else "None (public)"
        table.add_row(name, cls.record_type, env_vars, cls.description)
    console.print(table)


@cli.command(name="run", help="Run a scraper plugin with resilient retries, dedup, and checkpointing.")
@click.argument("source")
@click.option("--query", "-q", default="", help="Search query, keyword, or target URL.")
@click.option(
    "--export",
    "export_format",
    type=click.Choice(["json", "jsonl", "csv", "webhook"]),
    default="json",
    show_default=True,
    help="Export backend.",
)
@click.option("--output", "-o", default="", help="Output file path (for json/jsonl/csv).")
@click.option("--webhook-url", default="", help="Override WEBHOOK_URL for webhook export.")
@click.option(
    "--profile",
    type=click.Choice(["safe", "balanced", "fast"]),
    default=None,
    help="Anti-block pacing profile.",
)
@click.option("--max-pages", type=int, default=3, show_default=True, help="Maximum pages/batches to fetch.")
@click.option("--page-size", type=int, default=20, show_default=True, help="Items per page when supported.")
@click.option("--input-file", type=click.Path(exists=True, dir_okay=False), default=None, help="Offline HTML/JSON snapshot.")
@click.option("--run-id", default="", help="Explicit run identifier for checkpointing.")
@click.option("--dry-run", is_flag=True, help="Execute deterministic sample extraction without live traffic.")
@click.option("--no-sleep", is_flag=True, help="Disable pacing delays (useful for offline tests).")
@click.option("--emit-events", default="", help="Write typed pipeline telemetry events to a JSONL path.")
@click.option("--json-summary", is_flag=True, help="Print final run summary as JSON.")
@click.pass_context
def run_cmd(
    ctx: click.Context,
    source: str,
    query: str,
    export_format: str,
    output: str,
    webhook_url: str,
    profile: str | None,
    max_pages: int,
    page_size: int,
    input_file: str | None,
    run_id: str,
    dry_run: bool,
    no_sleep: bool,
    emit_events: str,
    json_summary: bool,
) -> None:
    app_config = ctx.obj["app_config"]
    try:
        scraper_cls = get_scraper(source)
    except KeyError as exc:
        raise click.ClickException(str(exc)) from exc

    run_config = ScraperRunConfig(
        query=query,
        max_pages=max_pages,
        page_size=page_size,
        profile=profile or app_config.default_profile,
        export_format=export_format,
        output_path=output,
        dry_run=dry_run,
        input_file=input_file or "",
        run_id=run_id,
        sleep_enabled=not (no_sleep or dry_run),
        emit_events_path=emit_events,
    )
    exporter = build_exporter(
        export_format,
        app_config,
        output_path=output,
        webhook_url=webhook_url,
        dry_run=dry_run,
    )
    scraper = scraper_cls(app_config)
    summary = scraper.run(run_config, exporter)

    if json_summary:
        click.echo(json.dumps(summary.to_dict(), ensure_ascii=False, indent=2))
    else:
        _print_summary(summary)


@cli.command(name="resume", help="Resume an interrupted scraper run from its saved checkpoint.")
@click.argument("run_id")
@click.option(
    "--export",
    "export_format",
    type=click.Choice(["json", "jsonl", "csv", "webhook"]),
    default="json",
    show_default=True,
)
@click.option("--output", "-o", default="", help="Output file path.")
@click.option("--max-pages", type=int, default=3, show_default=True)
@click.option("--dry-run", is_flag=True)
@click.option("--no-sleep", is_flag=True)
@click.option("--json-summary", is_flag=True)
@click.pass_context
def resume_cmd(
    ctx: click.Context,
    run_id: str,
    export_format: str,
    output: str,
    max_pages: int,
    dry_run: bool,
    no_sleep: bool,
    json_summary: bool,
) -> None:
    app_config = ctx.obj["app_config"]
    store = CheckpointStore(app_config.checkpoint_dir)
    try:
        ckpt = store.load(run_id)
    except FileNotFoundError as exc:
        raise click.ClickException(str(exc)) from exc

    scraper_cls = get_scraper(ckpt.source)
    run_config = ScraperRunConfig(
        query=ckpt.query,
        max_pages=max_pages,
        profile=app_config.default_profile,
        export_format=export_format,
        output_path=output,
        dry_run=dry_run,
        sleep_enabled=not (no_sleep or dry_run),
    )
    exporter = build_exporter(export_format, app_config, output_path=output, dry_run=dry_run)
    summary = scraper_cls(app_config).run(
        run_config,
        exporter,
        checkpoint_store=store,
        resume_run_id=run_id,
    )
    if json_summary:
        click.echo(json.dumps(summary.to_dict(), ensure_ascii=False, indent=2))
    else:
        _print_summary(summary)


@cli.command(name="checkpoints", help="List saved checkpoint snapshots.")
@click.pass_context
def checkpoints_cmd(ctx: click.Context) -> None:
    app_config = ctx.obj["app_config"]
    store = CheckpointStore(app_config.checkpoint_dir)
    items = store.list_all()
    if not items:
        console.print("[dim]No checkpoints found.[/dim]")
        return

    table = Table(title=f"Saved Checkpoints ({Path(app_config.checkpoint_dir)})")
    table.add_column("Run ID", style="cyan")
    table.add_column("Source", style="green")
    table.add_column("Status")
    table.add_column("Leads", justify="right")
    table.add_column("Updated")
    for item in items:
        table.add_row(item.run_id, item.source, item.status, str(len(item.records)), item.updated_at)
    console.print(table)


def _print_summary(summary: object) -> None:
    data = summary.to_dict()  # type: ignore[attr-defined]
    table = Table(title=f"Run Summary — {data['run_id']}")
    table.add_column("Metric", style="bold")
    table.add_column("Value")
    for key in (
        "source",
        "query",
        "status",
        "targets_processed",
        "records_seen",
        "records_unique",
        "duplicates_dropped",
        "retries",
        "throttles",
        "errors",
        "export_format",
        "export_target",
        "checkpoint_path",
    ):
        table.add_row(key, str(data[key]))
    console.print(table)


if __name__ == "__main__":
    sys.exit(cli())
