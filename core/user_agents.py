"""User-Agent rotation pool and pluggable provider interface."""

from __future__ import annotations

import itertools
import random
from typing import Protocol, Sequence

DEFAULT_USER_AGENTS: tuple[str, ...] = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36 Edg/132.0.0.0",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:134.0) Gecko/20100101 Firefox/134.0",
)


class UserAgentProvider(Protocol):
    """Protocol for pluggable User-Agent rotation strategies."""

    def next_user_agent(self, *, domain: str = "") -> str:
        """Return the User-Agent string for the next request."""
        ...


class RotatingUserAgentProvider:
    """Cycles through a curated or custom User-Agent list (round-robin or random)."""

    def __init__(
        self,
        pool: Sequence[str] | None = None,
        *,
        randomize: bool = True,
        rng: random.Random | None = None,
    ) -> None:
        cleaned = [ua.strip() for ua in (pool or DEFAULT_USER_AGENTS) if ua.strip()]
        self._pool = tuple(cleaned) or DEFAULT_USER_AGENTS
        self._randomize = randomize
        self._rng = rng or random.Random()
        self._cycle = itertools.cycle(self._pool)

    def next_user_agent(self, *, domain: str = "") -> str:
        del domain  # Hook available for domain-sticky subclasses
        if self._randomize:
            return self._rng.choice(self._pool)
        return next(self._cycle)
