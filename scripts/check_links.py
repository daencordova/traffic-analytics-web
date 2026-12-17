#!/usr/bin/env python3
"""Static checks for the landing: local href/src/url()/import references exist
and in-page anchors resolve to an id. No third-party dependencies."""

from __future__ import annotations

import re
import sys
from pathlib import Path

ATTR_RE = re.compile(r'\b(?:href|src)="([^"]+)"')
CSS_URL_RE = re.compile(r'url\(\s*["\']?([^"\')]+)["\']?\s*\)')
JS_IMPORT_RE = re.compile(r'(?:from\s+|import\s*\(\s*)["\']([^"\']+)["\']')
ID_RE = re.compile(r'\bid="([^"]+)"')


def is_external(ref: str) -> bool:
    return ref.startswith(("http://", "https://", "mailto:", "tel:", "data:", "javascript:", "//"))


def clean_ref(ref: str) -> str:
    return ref.split("#", 1)[0].split("?", 1)[0]


def main(site_arg: str) -> int:
    site = Path(site_arg).resolve()
    index = site / "index.html"
    errors: list[str] = []
    if not index.exists():
        print(f"Missing {index}", file=sys.stderr)
        return 1

    html = index.read_text(encoding="utf-8")
    ids = set(ID_RE.findall(html))
    checked = 0

    for ref in ATTR_RE.findall(html):
        if is_external(ref):
            continue
        if ref.startswith("#"):
            target = ref[1:]
            if target and target not in ids:
                errors.append(f"index.html: anchor #{target} has no matching id")
            continue
        path = clean_ref(ref)
        if path:
            checked += 1
            if not (site / path).exists():
                errors.append(f"index.html: missing local asset {ref}")

    for css_path in site.glob("*.css"):
        css = css_path.read_text(encoding="utf-8")
        for ref in CSS_URL_RE.findall(css):
            if is_external(ref) or ref.startswith(("#", "%23")):
                continue
            checked += 1
            target = (css_path.parent / clean_ref(ref)).resolve()
            if not target.exists():
                errors.append(f"{css_path.name}: missing url() asset {ref}")

    for js_path in site.glob("*.js"):
        js = js_path.read_text(encoding="utf-8")
        for ref in JS_IMPORT_RE.findall(js):
            if is_external(ref):
                continue
            checked += 1
            target = (js_path.parent / clean_ref(ref)).resolve()
            if not target.exists():
                errors.append(f"{js_path.name}: missing import {ref}")

    if errors:
        print(f"{len(errors)} link problem(s) found:", file=sys.stderr)
        for err in errors:
            print(f" - {err}", file=sys.stderr)
        return 1
    print(f"OK: {checked} local references checked")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1] if len(sys.argv) > 1 else "site"))
