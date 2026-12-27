"""Zero-dependency HTML DOM parser supporting CSS and attribute selectors.

Uses Python's stdlib `html.parser` so every scraper and offline test runs
out-of-the-box without requiring external C/HTML dependencies.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from html.parser import HTMLParser
from typing import Iterable

_VOID_TAGS = frozenset(
    {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
)
_ATTR_RE = re.compile(r'\[([a-zA-Z0-9_:-]+)(?:(\*?=)"?([^"\]]*)"?)?\]')
_TAG_RE = re.compile(r"^[a-zA-Z0-9_:-]+")
_CLASS_RE = re.compile(r"\.([a-zA-Z0-9_-]+)")
_ID_RE = re.compile(r"#([a-zA-Z0-9_-]+)")


@dataclass
class HTMLNode:
    """Lightweight DOM node supporting BeautifulSoup-like and CSS queries."""

    tag: str
    attrs: dict[str, str] = field(default_factory=dict)
    children: list[HTMLNode] = field(default_factory=list)
    _text_parts: list[str] = field(default_factory=list)

    @property
    def classes(self) -> list[str]:
        raw = self.attrs.get("class", "")
        return [c for c in raw.split() if c]

    @property
    def text(self) -> str:
        return self.get_text()

    def get(self, name: str, default: str | None = None) -> str | None:
        return self.attrs.get(name.lower(), default)

    def get_text(self, separator: str = " ", strip: bool = True) -> str:
        parts: list[str] = []
        for child in self._text_parts:
            if isinstance(child, str):
                parts.append(child)
        # Re-walk in document order if children exist
        if self.children:
            parts = list(self._iter_text())
        joined = separator.join(p for p in parts if p)
        if strip:
            joined = re.sub(r"\s+", " ", joined).strip()
        return joined

    def _iter_text(self) -> Iterable[str]:
        for item in self._text_parts:
            if isinstance(item, str):
                yield item
            else:
                yield from item._iter_text()

    def iter_descendants(self, include_self: bool = False) -> Iterable[HTMLNode]:
        if include_self and self.tag != "#root":
            yield self
        for child in self.children:
            yield child
            yield from child.iter_descendants(include_self=False)

    def find_all(
        self,
        tag: str | None = None,
        *,
        class_: str | None = None,
        attrs: dict[str, str] | None = None,
    ) -> list[HTMLNode]:
        """Find all descendants matching optional tag, class string, or attrs."""
        target_classes = class_.split() if class_ else []
        results: list[HTMLNode] = []
        for node in self.iter_descendants(include_self=False):
            if tag and node.tag != tag.lower():
                continue
            if target_classes and not all(c in node.classes for c in target_classes):
                continue
            if attrs and not all(node.attrs.get(k.lower()) == v for k, v in attrs.items()):
                continue
            results.append(node)
        return results

    def find(
        self,
        tag: str | None = None,
        *,
        class_: str | None = None,
        attrs: dict[str, str] | None = None,
    ) -> HTMLNode | None:
        matches = self.find_all(tag, class_=class_, attrs=attrs)
        return matches[0] if matches else None

    def select(self, selector: str) -> list[HTMLNode]:
        """Evaluate a comma-separated list of simple/descendant CSS selectors."""
        seen: set[int] = set()
        results: list[HTMLNode] = []
        for group in selector.split(","):
            tokens = group.strip().split()
            if not tokens:
                continue
            candidates = list(self.iter_descendants(include_self=False))
            matched = [n for n in candidates if _matches_simple(n, tokens[0])]
            for token in tokens[1:]:
                next_matched: list[HTMLNode] = []
                for parent in matched:
                    for desc in parent.iter_descendants(include_self=False):
                        if _matches_simple(desc, token):
                            next_matched.append(desc)
                matched = next_matched
            for node in matched:
                nid = id(node)
                if nid not in seen:
                    seen.add(nid)
                    results.append(node)
        return results

    def select_one(self, selector: str) -> HTMLNode | None:
        matches = self.select(selector)
        return matches[0] if matches else None


def _matches_simple(node: HTMLNode, token: str) -> bool:
    """Match a single CSS token (`tag#id.cls[attr*=val]`)."""
    attr_specs = _ATTR_RE.findall(token)
    stripped = _ATTR_RE.sub("", token)
    tag_match = _TAG_RE.match(stripped)
    if tag_match and node.tag != tag_match.group(0).lower():
        return False
    id_match = _ID_RE.search(stripped)
    if id_match and node.attrs.get("id") != id_match.group(1):
        return False
    for cls in _CLASS_RE.findall(stripped):
        if cls not in node.classes:
            return False
    for attr_name, op, expected in attr_specs:
        key = attr_name.lower()
        if key not in node.attrs:
            return False
        actual = node.attrs[key]
        if op == "=" and actual != expected:
            return False
        if op == "*=" and expected not in actual:
            return False
    return True


class _DOMBuilder(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = HTMLNode(tag="#root")
        self._stack: list[HTMLNode] = [self.root]

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        node = HTMLNode(
            tag=tag.lower(),
            attrs={k.lower(): (v if v is not None else "") for k, v in attrs},
        )
        parent = self._stack[-1]
        parent.children.append(node)
        parent._text_parts.append(node)  # type: ignore[arg-type]
        if node.tag not in _VOID_TAGS:
            self._stack.append(node)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        node = HTMLNode(
            tag=tag.lower(),
            attrs={k.lower(): (v if v is not None else "") for k, v in attrs},
        )
        parent = self._stack[-1]
        parent.children.append(node)
        parent._text_parts.append(node)  # type: ignore[arg-type]

    def handle_endtag(self, tag: str) -> None:
        target = tag.lower()
        for idx in range(len(self._stack) - 1, 0, -1):
            if self._stack[idx].tag == target:
                del self._stack[idx:]
                break

    def handle_data(self, data: str) -> None:
        if data:
            self._stack[-1]._text_parts.append(data)


def parse_html(content: str | bytes) -> HTMLNode:
    """Parse HTML text/bytes into an `HTMLNode` tree."""
    text = content.decode("utf-8", errors="replace") if isinstance(content, bytes) else content
    builder = _DOMBuilder()
    builder.feed(text)
    builder.close()
    return builder.root
