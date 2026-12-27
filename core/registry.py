"""Plugin registry for automatic discovery and lookup of scraper plugins."""

from __future__ import annotations

import importlib
import pkgutil
from typing import Type

from core.base import BaseScraper

_REGISTRY: dict[str, Type[BaseScraper]] = {}
_DISCOVERED = False


def register_scraper(cls: Type[BaseScraper]) -> Type[BaseScraper]:
    """Class decorator registering a `BaseScraper` plugin by `source_name`."""
    if not cls.source_name:
        raise ValueError(f"{cls.__name__} must define a non-empty source_name")
    _REGISTRY[cls.source_name.lower()] = cls
    return cls


def discover_scrapers(package_name: str = "scrapers") -> None:
    """Import every sub-package inside `scrapers/` so decorators register them."""
    global _DISCOVERED
    if _DISCOVERED:
        return
    pkg = importlib.import_module(package_name)
    for mod in pkgutil.iter_modules(pkg.__path__, prefix=f"{package_name}."):
        importlib.import_module(mod.name)
    _DISCOVERED = True


def list_scrapers() -> dict[str, Type[BaseScraper]]:
    """Return all registered scraper classes sorted by source name."""
    discover_scrapers()
    return dict(sorted(_REGISTRY.items()))


def get_scraper(name: str) -> Type[BaseScraper]:
    """Resolve a registered scraper class by name."""
    discover_scrapers()
    key = name.strip().lower()
    if key not in _REGISTRY:
        available = ", ".join(sorted(_REGISTRY))
        raise KeyError(f"Unknown scraper '{name}'. Available scrapers: {available}")
    return _REGISTRY[key]
