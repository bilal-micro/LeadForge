"""Structured logging with automatic secret/cookie/token redaction."""

from __future__ import annotations

import json
import logging
import re
from datetime import datetime, timezone
from typing import Any

_SENSITIVE_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"(?i)(authorization\s*[:=]\s*)(?:bearer\s+|basic\s+)?[^\s,;\"']+"),
    re.compile(r"(?i)(cookie\s*[:=]\s*)[^\"'\n]+"),
    re.compile(r"(?i)((?:xsrf|csrf|wp[-_]?nonce|sessionid|token|secret)\s*[:=]\s*)[^\s,;\"']+"),
    re.compile(r"(?i)(bearer\s+)[A-Za-z0-9._~+/=-]{12,}"),
)

_SENSITIVE_KEYS = frozenset(
    {
        "authorization",
        "cookie",
        "cookies",
        "x-xsrf-token",
        "x-csrf-token",
        "x-wp-nonce",
        "csrftoken",
        "sessionid",
        "webhook_auth_token",
        "webhook_signing_secret",
        "token",
        "secret",
        "password",
    }
)


def redact_text(text: str) -> str:
    """Mask bearer tokens, cookies, nonces, and credentials in arbitrary text."""
    redacted = text
    for pattern in _SENSITIVE_PATTERNS:
        redacted = pattern.sub(r"\1[REDACTED]", redacted)
    return redacted


def redact_mapping(data: dict[str, Any]) -> dict[str, Any]:
    """Return a copy of `data` with sensitive header/config keys masked."""
    cleaned: dict[str, Any] = {}
    for key, value in data.items():
        if key.lower() in _SENSITIVE_KEYS:
            cleaned[key] = "[REDACTED]"
        elif isinstance(value, dict):
            cleaned[key] = redact_mapping(value)
        elif isinstance(value, str):
            cleaned[key] = redact_text(value)
        else:
            cleaned[key] = value
    return cleaned


class SecretRedactionFilter(logging.Filter):
    """Logging filter that scrubs secrets from log messages and extra fields."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = redact_text(record.msg)
        if record.args:
            if isinstance(record.args, dict):
                record.args = redact_mapping(record.args)
            elif isinstance(record.args, tuple):
                record.args = tuple(redact_text(a) if isinstance(a, str) else a for a in record.args)
        extra = getattr(record, "structured_data", None)
        if isinstance(extra, dict):
            record.structured_data = redact_mapping(extra)
        return True


class JsonLogFormatter(logging.Formatter):
    """Format log records as single-line JSON."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        extra = getattr(record, "structured_data", None)
        if isinstance(extra, dict):
            payload.update(extra)
        if record.exc_info:
            payload["exception"] = redact_text(self.formatException(record.exc_info))
        return json.dumps(payload, ensure_ascii=False)


class ConsoleLogFormatter(logging.Formatter):
    """Compact human-readable console formatter."""

    def format(self, record: logging.LogRecord) -> str:
        ts = datetime.now(timezone.utc).strftime("%H:%M:%S")
        base = f"[{ts}] {record.levelname:<7} {record.name}: {record.getMessage()}"
        extra = getattr(record, "structured_data", None)
        if isinstance(extra, dict) and extra:
            pairs = " ".join(f"{k}={v}" for k, v in extra.items())
            return f"{base} | {pairs}"
        return base


def get_logger(name: str, *, log_format: str = "console", level: str = "INFO") -> logging.Logger:
    """Create or retrieve a configured logger with secret redaction."""
    logger = logging.getLogger(name)
    logger.setLevel(getattr(logging, level.upper(), logging.INFO))
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(
            JsonLogFormatter() if log_format.lower() == "json" else ConsoleLogFormatter()
        )
        handler.addFilter(SecretRedactionFilter())
        logger.addHandler(handler)
        logger.propagate = False
    return logger
