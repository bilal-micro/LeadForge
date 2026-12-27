"""Core framework for the Lead & Market Intelligence Scraping Suite."""

from core.base import BaseScraper
from core.checkpoint import CheckpointData, CheckpointStore
from core.config import AppConfig, PacingProfile, ScraperRunConfig, load_app_config
from core.dedup import LeadDeduplicator
from core.events import EventEmitter, PipelineEvent
from core.http_client import ResilientHttpClient
from core.models import LeadRecord, RunSummary, Target
from core.registry import get_scraper, list_scrapers, register_scraper
from core.user_agents import RotatingUserAgentProvider, UserAgentProvider

__all__ = [
    "AppConfig",
    "BaseScraper",
    "CheckpointData",
    "CheckpointStore",
    "EventEmitter",
    "LeadDeduplicator",
    "LeadRecord",
    "PacingProfile",
    "PipelineEvent",
    "ResilientHttpClient",
    "RotatingUserAgentProvider",
    "RunSummary",
    "ScraperRunConfig",
    "Target",
    "UserAgentProvider",
    "get_scraper",
    "list_scrapers",
    "load_app_config",
    "register_scraper",
]
