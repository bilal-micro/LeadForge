"""Environment-backed configuration and pacing profiles."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from dotenv import load_dotenv


@dataclass(frozen=True, slots=True)
class PacingProfile:
    """Anti-block delay, cooldown, and break schedule."""

    name: str
    min_delay_s: float
    max_delay_s: float
    backoff_base_s: float
    backoff_max_s: float
    rate_limit_rps: float
    break_every_targets: int
    break_duration_s: tuple[float, float]


PACING_PROFILES: dict[str, PacingProfile] = {
    "safe": PacingProfile(
        name="safe",
        min_delay_s=1.3,
        max_delay_s=2.5,
        backoff_base_s=2.0,
        backoff_max_s=60.0,
        rate_limit_rps=0.4,
        break_every_targets=8,
        break_duration_s=(35.0, 65.0),
    ),
    "balanced": PacingProfile(
        name="balanced",
        min_delay_s=0.9,
        max_delay_s=1.7,
        backoff_base_s=1.5,
        backoff_max_s=45.0,
        rate_limit_rps=0.75,
        break_every_targets=14,
        break_duration_s=(20.0, 40.0),
    ),
    "fast": PacingProfile(
        name="fast",
        min_delay_s=0.4,
        max_delay_s=0.9,
        backoff_base_s=1.0,
        backoff_max_s=20.0,
        rate_limit_rps=1.5,
        break_every_targets=22,
        break_duration_s=(10.0, 20.0),
    ),
}


def parse_cookies_env(raw: str) -> dict[str, str]:
    """Parse cookie env values formatted as JSON object or `k=v; k2=v2`."""
    value = raw.strip()
    if not value:
        return {}
    if value.startswith("{"):
        parsed = json.loads(value)
        if isinstance(parsed, dict):
            return {str(k): str(v) for k, v in parsed.items()}
    cookies: dict[str, str] = {}
    for pair in value.split(";"):
        if "=" not in pair:
            continue
        k, v = pair.split("=", 1)
        key = k.strip()
        if key:
            cookies[key] = v.strip()
    return cookies


def _split_csv_env(name: str) -> list[str]:
    raw = os.getenv(name, "").strip()
    return [item.strip() for item in raw.split(",") if item.strip()]


@dataclass(slots=True)
class AppConfig:
    """Global application configuration loaded strictly from environment variables."""

    default_profile: str = "safe"
    max_retries: int = 4
    timeout_seconds: float = 30.0
    backoff_base_seconds: float = 1.5
    backoff_max_seconds: float = 45.0
    rate_limit_rps: float = 0.5
    log_format: str = "console"
    log_level: str = "INFO"
    checkpoint_dir: Path = field(default_factory=lambda: Path("checkpoints"))
    output_dir: Path = field(default_factory=lambda: Path("data"))

    http_proxy: str = ""
    https_proxy: str = ""
    proxy_rotation_urls: list[str] = field(default_factory=list)
    custom_user_agents: list[str] = field(default_factory=list)

    webhook_url: str = ""
    webhook_auth_token: str = ""
    webhook_signing_secret: str = ""
    webhook_batch_size: int = 25
    webhook_timeout_seconds: float = 15.0

    # Per-source secrets (never hardcoded)
    freelancer_cookies: dict[str, str] = field(default_factory=dict)
    freelancer_xsrf_token: str = ""
    mostaql_cookies: dict[str, str] = field(default_factory=dict)
    mostaql_csrf_token: str = ""
    thiqah_auth_header: str = ""
    wp_base_url: str = ""
    wp_cookies: dict[str, str] = field(default_factory=dict)
    wp_nonce: str = ""
    ecom_admin_url: str = ""
    ecom_csrf_token: str = ""
    ecom_session_id: str = ""

    # Google Maps live Playwright defaults
    gmaps_headless: bool = True
    gmaps_block_size: int = 140
    gmaps_grid_cols: int = 6
    gmaps_grid_rows: int = 6
    gmaps_max_zoom: int = 17
    gmaps_scroll_budget: int = 3

    def get_proxy_url(self) -> str | None:
        """Return preferred proxy URL for outbound HTTP requests."""
        return self.https_proxy or self.http_proxy or (
            self.proxy_rotation_urls[0] if self.proxy_rotation_urls else None
        )

    def get_profile(self, name: str | None = None) -> PacingProfile:
        """Resolve a pacing profile by name with safe fallback."""
        key = (name or self.default_profile or "safe").lower()
        return PACING_PROFILES.get(key, PACING_PROFILES["safe"])


def load_app_config(env_file: str | Path | None = None) -> AppConfig:
    """Load `.env` (if present) and construct an `AppConfig` instance."""
    if env_file is not None:
        load_dotenv(env_file, override=False)
    else:
        load_dotenv(override=False)

    return AppConfig(
        default_profile=os.getenv("SCRAPER_DEFAULT_PROFILE", "safe"),
        max_retries=int(os.getenv("SCRAPER_MAX_RETRIES", "4")),
        timeout_seconds=float(os.getenv("SCRAPER_TIMEOUT_SECONDS", "30")),
        backoff_base_seconds=float(os.getenv("SCRAPER_BACKOFF_BASE_SECONDS", "1.5")),
        backoff_max_seconds=float(os.getenv("SCRAPER_BACKOFF_MAX_SECONDS", "45.0")),
        rate_limit_rps=float(os.getenv("SCRAPER_RATE_LIMIT_PER_DOMAIN_RPS", "0.5")),
        log_format=os.getenv("SCRAPER_LOG_FORMAT", "console"),
        log_level=os.getenv("SCRAPER_LOG_LEVEL", "INFO"),
        checkpoint_dir=Path(os.getenv("SCRAPER_CHECKPOINT_DIR", "checkpoints")),
        output_dir=Path(os.getenv("SCRAPER_OUTPUT_DIR", "data")),
        http_proxy=os.getenv("HTTP_PROXY", ""),
        https_proxy=os.getenv("HTTPS_PROXY", ""),
        proxy_rotation_urls=_split_csv_env("SCRAPER_PROXY_ROTATION_URLS"),
        custom_user_agents=_split_csv_env("SCRAPER_CUSTOM_USER_AGENTS"),
        webhook_url=os.getenv("WEBHOOK_URL", ""),
        webhook_auth_token=os.getenv("WEBHOOK_AUTH_TOKEN", ""),
        webhook_signing_secret=os.getenv("WEBHOOK_SIGNING_SECRET", ""),
        webhook_batch_size=int(os.getenv("WEBHOOK_BATCH_SIZE", "25")),
        webhook_timeout_seconds=float(os.getenv("WEBHOOK_TIMEOUT_SECONDS", "15")),
        freelancer_cookies=parse_cookies_env(os.getenv("FREELANCER_COOKIES", "")),
        freelancer_xsrf_token=os.getenv("FREELANCER_XSRF_TOKEN", ""),
        mostaql_cookies=parse_cookies_env(os.getenv("MOSTAQL_COOKIES", "")),
        mostaql_csrf_token=os.getenv("MOSTAQL_CSRF_TOKEN", ""),
        thiqah_auth_header=os.getenv("THIQAH_AUTH_HEADER", ""),
        wp_base_url=os.getenv("WP_BASE_URL", "").rstrip("/"),
        wp_cookies=parse_cookies_env(os.getenv("WP_COOKIES", "")),
        wp_nonce=os.getenv("WP_NONCE", ""),
        ecom_admin_url=os.getenv("ECOM_ADMIN_URL", ""),
        ecom_csrf_token=os.getenv("ECOM_CSRF_TOKEN", ""),
        ecom_session_id=os.getenv("ECOM_SESSION_ID", ""),
        gmaps_headless=os.getenv("GMAPS_HEADLESS", "true").lower() not in {"0", "false", "no"},
        gmaps_block_size=int(os.getenv("GMAPS_BLOCK_SIZE", "140")),
        gmaps_grid_cols=int(os.getenv("GMAPS_GRID_COLS", "6")),
        gmaps_grid_rows=int(os.getenv("GMAPS_GRID_ROWS", "6")),
        gmaps_max_zoom=int(os.getenv("GMAPS_MAX_ZOOM", "17")),
        gmaps_scroll_budget=int(os.getenv("GMAPS_SCROLL_BUDGET", "3")),
    )


@dataclass(slots=True)
class ScraperRunConfig:
    """Per-run execution options supplied by CLI or caller."""

    query: str = ""
    max_pages: int = 3
    page_size: int = 20
    profile: str = "safe"
    export_format: str = "json"
    output_path: str = ""
    dry_run: bool = False
    input_file: str = ""
    run_id: str = ""
    checkpoint_every: int = 5
    sleep_enabled: bool = True
    emit_events_path: str = ""
    extra: dict[str, Any] = field(default_factory=dict)
