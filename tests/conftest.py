"""Shared fixtures for offline scraping suite tests."""

from __future__ import annotations

from pathlib import Path

import pytest

from core.config import AppConfig


@pytest.fixture
def app_config(tmp_path: Path) -> AppConfig:
    """Return an isolated `AppConfig` pointing to temporary directories."""
    return AppConfig(
        default_profile="fast",
        max_retries=2,
        backoff_base_seconds=0.01,
        backoff_max_seconds=0.05,
        rate_limit_rps=1000.0,
        checkpoint_dir=tmp_path / "checkpoints",
        output_dir=tmp_path / "data",
        webhook_url="https://crm.example.com/ingest",
        webhook_signing_secret="test-secret-key",
        freelancer_xsrf_token="test-xsrf",
        mostaql_csrf_token="test-csrf",
        thiqah_auth_header="Bearer test-token",
        wp_base_url="https://store.example.com",
        wp_nonce="test-nonce",
    )
