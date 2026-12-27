"""Tests for HTTP backoff, Retry-After, UA rotation, rate limiting, and log redaction."""

from __future__ import annotations

import logging
import random

import httpx

from core.config import PACING_PROFILES
from core.events import EventEmitter
from core.http_client import DomainRateLimiter, ResilientHttpClient
from core.logging_utils import SecretRedactionFilter, redact_mapping, redact_text
from core.user_agents import RotatingUserAgentProvider


def test_http_retries_429_and_503_with_ua_rotation() -> None:
    attempts: list[str] = []
    sleeps: list[float] = []

    def handler(request: httpx.Request) -> httpx.Response:
        attempts.append(request.headers.get("User-Agent", ""))
        if len(attempts) == 1:
            return httpx.Response(429, headers={"Retry-After": "1.5"}, text="slow down")
        if len(attempts) == 2:
            return httpx.Response(503, text="unavailable")
        return httpx.Response(200, json={"ok": True})

    emitter = EventEmitter(run_id="r1", source="test")
    ua = RotatingUserAgentProvider(pool=["UA-Alpha", "UA-Beta"], randomize=False)
    profile = PACING_PROFILES["fast"]

    with ResilientHttpClient(
        profile=profile,
        max_retries=3,
        ua_provider=ua,
        transport=httpx.MockTransport(handler),
        events=emitter,
        sleep_fn=sleeps.append,
        sleep_enabled=True,
        rng=random.Random(42),
    ) as client:
        resp = client.get("https://example.com/items")

    assert resp.status_code == 200
    assert len(attempts) == 3
    assert attempts == ["UA-Alpha", "UA-Beta", "UA-Alpha"]
    assert client.retries_count == 2
    assert client.throttles_count == 1
    assert sleeps[0] == 1.5  # honored Retry-After
    event_types = [e.event_type for e in emitter.events]
    assert "throttle_backoff" in event_types
    assert "retry_scheduled" in event_types


def test_domain_rate_limiter_enforces_spacing() -> None:
    now = [10.0]
    sleeps: list[float] = []

    def fake_clock() -> float:
        return now[0]

    def fake_sleep(duration: float) -> None:
        sleeps.append(duration)
        now[0] += duration

    limiter = DomainRateLimiter(
        requests_per_second=2.0,
        jitter_ratio=0.0,
        sleep_fn=fake_sleep,
        clock_fn=fake_clock,
    )
    assert limiter.acquire("https://example.com/a") == 0.0
    waited = limiter.acquire("https://example.com/b")
    assert waited == 0.5
    assert sleeps == [0.5]
    # Different domain should not wait
    assert limiter.acquire("https://other.example.com/a") == 0.0


def test_secret_redaction_text_mapping_and_filter() -> None:
    msg = "Authorization: Bearer super_secret_token_123456 Cookie: session2=abc123; XSRF-TOKEN=xyz"
    cleaned = redact_text(msg)
    assert "super_secret_token_123456" not in cleaned
    assert "session2=abc123" not in cleaned
    assert "[REDACTED]" in cleaned

    safe_map = redact_mapping({"authorization": "Bearer abc", "cookie": "a=b", "url": "https://example.com"})
    assert safe_map["authorization"] == "[REDACTED]"
    assert safe_map["cookie"] == "[REDACTED]"
    assert safe_map["url"] == "https://example.com"

    record = logging.LogRecord("test", logging.INFO, "", 1, "token=mysecretvalue123", None, None)
    assert SecretRedactionFilter().filter(record) is True
    assert "mysecretvalue123" not in record.msg
