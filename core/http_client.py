"""Resilient HTTP client with rate limiting, jitter, UA rotation, proxy hooks, and backoff."""

from __future__ import annotations

import logging
import random
import time
from typing import Any, Callable
from urllib.parse import urlparse

import httpx

from core.config import PacingProfile
from core.events import EventEmitter
from core.user_agents import RotatingUserAgentProvider, UserAgentProvider

RETRYABLE_STATUS_CODES = frozenset({408, 425, 429, 500, 502, 503, 504})


class DomainRateLimiter:
    """Tracks per-domain request intervals to avoid hammering target hosts."""

    def __init__(
        self,
        requests_per_second: float,
        *,
        jitter_ratio: float = 0.25,
        sleep_fn: Callable[[float], None] = time.sleep,
        clock_fn: Callable[[], float] = time.monotonic,
        rng: random.Random | None = None,
    ) -> None:
        self.min_interval = (1.0 / requests_per_second) if requests_per_second > 0 else 0.0
        self.jitter_ratio = max(0.0, jitter_ratio)
        self._sleep = sleep_fn
        self._clock = clock_fn
        self._rng = rng or random.Random()
        self._last_request_by_domain: dict[str, float] = {}

    def acquire(self, url: str) -> float:
        """Sleep as needed before issuing a request to `url`; returns seconds waited."""
        if self.min_interval <= 0:
            return 0.0
        domain = urlparse(url).netloc.lower()
        now = self._clock()
        last = self._last_request_by_domain.get(domain)
        waited = 0.0
        if last is not None:
            jitter = self.min_interval * self._rng.uniform(0.0, self.jitter_ratio)
            target = last + self.min_interval + jitter
            if target > now:
                waited = target - now
                self._sleep(waited)
        self._last_request_by_domain[domain] = self._clock()
        return waited


class ResilientHttpClient:
    """Wraps `httpx.Client` with retries, exponential backoff + jitter, UA & proxy hooks."""

    def __init__(
        self,
        *,
        profile: PacingProfile,
        max_retries: int = 4,
        timeout_seconds: float = 30.0,
        proxy_url: str | None = None,
        ua_provider: UserAgentProvider | None = None,
        rate_limiter: DomainRateLimiter | None = None,
        transport: httpx.BaseTransport | None = None,
        logger: logging.Logger | None = None,
        events: EventEmitter | None = None,
        sleep_fn: Callable[[float], None] = time.sleep,
        sleep_enabled: bool = True,
        rng: random.Random | None = None,
    ) -> None:
        self.profile = profile
        self.max_retries = max(0, max_retries)
        self.ua_provider = ua_provider or RotatingUserAgentProvider()
        self._rng = rng or random.Random()
        self._sleep_enabled = sleep_enabled
        self._sleep_fn = sleep_fn if sleep_enabled else (lambda _s: None)
        self.rate_limiter = rate_limiter or DomainRateLimiter(
            profile.rate_limit_rps,
            sleep_fn=self._sleep_fn,
            rng=self._rng,
        )
        self.logger = logger
        self.events = events
        self.retries_count = 0
        self.throttles_count = 0

        client_kwargs: dict[str, Any] = {
            "timeout": timeout_seconds,
            "follow_redirects": True,
        }
        if transport is not None:
            client_kwargs["transport"] = transport
        elif proxy_url:
            client_kwargs["proxy"] = proxy_url
        self._client = httpx.Client(**client_kwargs)

    def __enter__(self) -> ResilientHttpClient:
        return self

    def __exit__(self, *_args: object) -> None:
        self.close()

    def close(self) -> None:
        self._client.close()

    def _compute_backoff(self, attempt: int, retry_after_header: str | None = None) -> float:
        if retry_after_header:
            try:
                header_delay = float(retry_after_header.strip())
                if header_delay > 0:
                    return min(header_delay, self.profile.backoff_max_s)
            except ValueError:
                pass
        exp = min(self.profile.backoff_base_s * (2 ** (attempt - 1)), self.profile.backoff_max_s)
        # Full jitter between 50% and 100% of exponential cap
        return exp * self._rng.uniform(0.5, 1.0)

    def request(
        self,
        method: str,
        url: str,
        *,
        headers: dict[str, str] | None = None,
        params: dict[str, Any] | None = None,
        json: Any = None,
        cookies: dict[str, str] | None = None,
        worker_id: str = "worker-1",
    ) -> httpx.Response:
        """Issue an HTTP request with rate limiting, UA rotation, and retry/backoff."""
        domain = urlparse(url).netloc.lower()
        last_exc: Exception | None = None

        for attempt in range(self.max_retries + 2):
            self.rate_limiter.acquire(url)
            req_headers = dict(headers or {})
            if not any(k.lower() == "user-agent" for k in req_headers):
                req_headers["User-Agent"] = self.ua_provider.next_user_agent(domain=domain)

            try:
                response = self._client.request(
                    method,
                    url,
                    headers=req_headers,
                    params=params,
                    json=json,
                    cookies=cookies,
                )
            except (httpx.TimeoutException, httpx.TransportError) as exc:
                last_exc = exc
                if attempt >= self.max_retries:
                    raise
                self.retries_count += 1
                delay = self._compute_backoff(attempt + 1)
                self._notify_retry(url, f"network_error:{type(exc).__name__}", attempt + 1, delay, worker_id)
                self._sleep_fn(delay)
                continue

            if response.status_code in RETRYABLE_STATUS_CODES and attempt < self.max_retries:
                self.retries_count += 1
                if response.status_code == 429:
                    self.throttles_count += 1
                delay = self._compute_backoff(attempt + 1, response.headers.get("Retry-After"))
                event_type = "throttle_backoff" if response.status_code == 429 else "retry_scheduled"
                self._notify_retry(
                    url,
                    f"http_{response.status_code}",
                    attempt + 1,
                    delay,
                    worker_id,
                    event_type=event_type,
                )
                self._sleep_fn(delay)
                continue

            response.raise_for_status()
            return response

        if last_exc:
            raise last_exc
        raise RuntimeError(f"Exhausted retries for {method} {url}")

    def get(self, url: str, **kwargs: Any) -> httpx.Response:
        return self.request("GET", url, **kwargs)

    def post(self, url: str, **kwargs: Any) -> httpx.Response:
        return self.request("POST", url, **kwargs)

    def _notify_retry(
        self,
        url: str,
        reason: str,
        attempt: int,
        delay: float,
        worker_id: str,
        *,
        event_type: str = "retry_scheduled",
    ) -> None:
        if self.logger:
            self.logger.warning(
                "Retrying request (%s) attempt=%d delay=%.2fs",
                reason,
                attempt,
                delay,
                extra={"structured_data": {"url": url, "reason": reason, "attempt": attempt, "delay_s": round(delay, 2)}},
            )
        if self.events:
            self.events.emit(
                event_type,  # type: ignore[arg-type]
                "extraction",
                f"{reason} — backoff {delay:.2f}s (attempt {attempt})",
                worker_id=worker_id,
                payload={"url": url, "reason": reason, "attempt": attempt, "delay_s": round(delay, 2)},
            )
