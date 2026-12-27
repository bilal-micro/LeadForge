"""BaseScraper abstract interface orchestrating the full scraping pipeline."""

from __future__ import annotations

import logging
import random
import time
import uuid
from abc import ABC, abstractmethod
from typing import TYPE_CHECKING, Iterable, Iterator

import httpx

from core.checkpoint import CheckpointData, CheckpointStore
from core.config import AppConfig, ScraperRunConfig
from core.dedup import LeadDeduplicator
from core.events import EventEmitter
from core.http_client import ResilientHttpClient
from core.logging_utils import get_logger
from core.models import LeadRecord, RunSummary, Target, utc_now_iso
from core.user_agents import RotatingUserAgentProvider

if TYPE_CHECKING:
    from exporters.base import BaseExporter


class BaseScraper(ABC):
    """Shared lifecycle for every scraper plugin in `scrapers/<source_name>/`.

    Pipeline stages:
        Discovery -> Extraction -> Normalization -> Deduplication -> Checkpoint -> Export
    """

    source_name: str = ""
    description: str = ""
    record_type: str = "business"
    required_env_vars: tuple[str, ...] = ()
    supports_live_browser: bool = False

    def __init__(
        self,
        app_config: AppConfig,
        *,
        http_transport: httpx.BaseTransport | None = None,
        logger: logging.Logger | None = None,
    ) -> None:
        self.app_config = app_config
        self._http_transport = http_transport
        self.logger = logger or get_logger(
            f"scraper.{self.source_name}",
            log_format=app_config.log_format,
            level=app_config.log_level,
        )

    @abstractmethod
    def discover(self, run_config: ScraperRunConfig) -> Iterator[Target]:
        """Yield targets (pages, API offsets, categories, map blocks) to extract."""

    @abstractmethod
    def extract(
        self,
        target: Target,
        run_config: ScraperRunConfig,
        client: ResilientHttpClient,
    ) -> Iterable[LeadRecord]:
        """Fetch and parse normalized `LeadRecord` items for a single target."""

    def extract_dry_run(self, run_config: ScraperRunConfig) -> Iterable[LeadRecord]:
        """Return deterministic sample records for `--dry-run` and smoke tests."""
        return [
            LeadRecord(
                source=self.source_name,
                record_type=self.record_type,  # type: ignore[arg-type]
                title=f"Sample {self.source_name} lead ({run_config.query or 'default'})",
                url=f"https://example.com/{self.source_name}/sample-1",
                source_record_id="sample-1",
                city="Cairo",
                raw_metadata={"dry_run": True},
            )
        ]

    def build_http_client(
        self,
        run_config: ScraperRunConfig,
        events: EventEmitter,
    ) -> ResilientHttpClient:
        """Instantiate a configured `ResilientHttpClient` for this run."""
        profile = self.app_config.get_profile(run_config.profile)
        ua_provider = RotatingUserAgentProvider(
            pool=self.app_config.custom_user_agents or None
        )
        return ResilientHttpClient(
            profile=profile,
            max_retries=self.app_config.max_retries,
            timeout_seconds=self.app_config.timeout_seconds,
            proxy_url=self.app_config.get_proxy_url(),
            ua_provider=ua_provider,
            transport=self._http_transport,
            logger=self.logger,
            events=events,
            sleep_enabled=run_config.sleep_enabled,
        )

    def run(
        self,
        run_config: ScraperRunConfig,
        exporter: BaseExporter,
        *,
        checkpoint_store: CheckpointStore | None = None,
        resume_run_id: str | None = None,
        events: EventEmitter | None = None,
    ) -> RunSummary:
        """Execute the standardized, resumable scraping pipeline."""
        store = checkpoint_store or CheckpointStore(self.app_config.checkpoint_dir)
        started_at = utc_now_iso()
        resumed = False

        if resume_run_id:
            ckpt = store.load(resume_run_id)
            run_id = ckpt.run_id
            dedup = LeadDeduplicator(ckpt.seen_keys)
            collected: list[LeadRecord] = ckpt.to_records()
            completed_targets = set(ckpt.completed_targets)
            started_at = ckpt.started_at
            resumed = True
            if not run_config.query:
                run_config.query = ckpt.query
        else:
            run_id = run_config.run_id or f"{self.source_name}_{uuid.uuid4().hex[:8]}"
            dedup = LeadDeduplicator()
            collected = []
            completed_targets = set()
            ckpt = CheckpointData(
                run_id=run_id,
                source=self.source_name,
                query=run_config.query,
                status="running",
                started_at=started_at,
            )

        emitter = events or EventEmitter(
            run_id=run_id,
            source=self.source_name,
            jsonl_path=run_config.emit_events_path or None,
        )
        emitter.emit(
            "job_started",
            "discovery",
            f"Starting {self.source_name} (query={run_config.query!r}, resumed={resumed})",
            payload={"query": run_config.query, "dry_run": run_config.dry_run, "resumed": resumed},
        )

        records_seen = len(collected)
        errors_count = 0
        targets_processed = len(completed_targets)
        status = "completed"
        profile = self.app_config.get_profile(run_config.profile)
        rng = random.Random()

        with self.build_http_client(run_config, emitter) as client:
            try:
                if run_config.dry_run:
                    for idx, record in enumerate(self.extract_dry_run(run_config), start=1):
                        records_seen += 1
                        emitter.emit(
                            "worker_dispatched",
                            "extraction",
                            f"Dry-run fixture #{idx}",
                            worker_id=f"worker-{(idx % 3) + 1}",
                        )
                        is_unique, dup_key = dedup.check_and_add(record)
                        if is_unique:
                            collected.append(record)
                            emitter.emit(
                                "record_extracted",
                                "normalization",
                                record.title,
                                worker_id=f"worker-{(idx % 3) + 1}",
                                payload=record.to_dict(),
                            )
                        else:
                            emitter.emit(
                                "record_deduplicated",
                                "deduplication",
                                f"Duplicate dropped ({dup_key})",
                                payload={"dup_key": dup_key, "title": record.title},
                            )
                    targets_processed = max(1, targets_processed)
                else:
                    targets = list(self.discover(run_config))
                    for idx, target in enumerate(targets, start=1):
                        if target.target_id in completed_targets:
                            continue
                        worker_id = f"worker-{((idx - 1) % 3) + 1}"
                        emitter.emit(
                            "worker_dispatched",
                            "extraction",
                            f"Target {target.target_id}",
                            worker_id=worker_id,
                            payload={"target_id": target.target_id, "url": target.url},
                        )
                        try:
                            for record in self.extract(target, run_config, client):
                                records_seen += 1
                                is_unique, dup_key = dedup.check_and_add(record)
                                if is_unique:
                                    collected.append(record)
                                    emitter.emit(
                                        "record_extracted",
                                        "normalization",
                                        record.title,
                                        worker_id=worker_id,
                                        payload=record.to_dict(),
                                    )
                                else:
                                    emitter.emit(
                                        "record_deduplicated",
                                        "deduplication",
                                        f"Duplicate dropped ({dup_key})",
                                        worker_id=worker_id,
                                        payload={"dup_key": dup_key, "title": record.title},
                                    )
                            completed_targets.add(target.target_id)
                            targets_processed += 1
                            ckpt.cursor = idx
                        except KeyboardInterrupt:
                            status = "interrupted"
                            ckpt.status = "interrupted"
                            self._sync_checkpoint(store, ckpt, completed_targets, dedup, collected, emitter)
                            raise
                        except Exception as exc:
                            errors_count += 1
                            self.logger.error(
                                "Target %s failed: %s",
                                target.target_id,
                                exc,
                                extra={"structured_data": {"target_id": target.target_id}},
                            )
                            emitter.emit(
                                "error",
                                "extraction",
                                str(exc),
                                worker_id=worker_id,
                                payload={"target_id": target.target_id},
                            )
                            ckpt.error_message = str(exc)

                        if (
                            targets_processed % max(1, run_config.checkpoint_every) == 0
                            or idx == len(targets)
                        ):
                            self._sync_checkpoint(store, ckpt, completed_targets, dedup, collected, emitter)

                        if run_config.sleep_enabled and idx < len(targets):
                            time.sleep(rng.uniform(profile.min_delay_s, profile.max_delay_s))

                ckpt.status = status
                checkpoint_path = self._sync_checkpoint(
                    store, ckpt, completed_targets, dedup, collected, emitter
                )
            except KeyboardInterrupt:
                status = "interrupted"
                ckpt.status = "interrupted"
                checkpoint_path = self._sync_checkpoint(
                    store, ckpt, completed_targets, dedup, collected, emitter
                )
            except Exception as exc:
                status = "failed"
                ckpt.status = "failed"
                ckpt.error_message = str(exc)
                checkpoint_path = self._sync_checkpoint(
                    store, ckpt, completed_targets, dedup, collected, emitter
                )
                raise

            export_target = exporter.export(collected, run_id=run_id, source=self.source_name)
            emitter.emit(
                "export_completed",
                "export",
                f"Exported {len(collected)} records to {export_target}",
                payload={"format": exporter.format_name, "target": export_target, "count": len(collected)},
            )
            retries_count = client.retries_count
            throttles_count = client.throttles_count

        summary = RunSummary(
            run_id=run_id,
            source=self.source_name,
            query=run_config.query,
            status=status,
            started_at=started_at,
            finished_at=utc_now_iso(),
            targets_total=targets_processed,
            targets_processed=targets_processed,
            records_seen=records_seen,
            records_unique=len(collected),
            duplicates_dropped=dedup.duplicates_dropped,
            retries=retries_count,
            throttles=throttles_count,
            errors=errors_count,
            export_format=exporter.format_name,
            export_target=export_target,
            resumed_from_checkpoint=resumed,
            checkpoint_path=str(checkpoint_path),
        )
        emitter.emit("job_finished", "export", f"Completed {run_id}", payload=summary.to_dict())
        return summary

    @staticmethod
    def _sync_checkpoint(
        store: CheckpointStore,
        ckpt: CheckpointData,
        completed_targets: set[str],
        dedup: LeadDeduplicator,
        collected: list[LeadRecord],
        emitter: EventEmitter,
    ) -> str:
        ckpt.completed_targets = sorted(completed_targets)
        ckpt.seen_keys = sorted(dedup.seen_keys)
        ckpt.records = [r.to_dict() for r in collected]
        ckpt.stats = {"unique_count": len(collected), "duplicates_dropped": dedup.duplicates_dropped}
        path = store.save(ckpt)
        emitter.emit(
            "checkpoint_saved",
            "checkpoint",
            f"Saved {len(collected)} records to checkpoint",
            payload={"path": str(path), "count": len(collected)},
        )
        return str(path)
