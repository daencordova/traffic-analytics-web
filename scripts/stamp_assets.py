#!/usr/bin/env python3
"""Copy the static site to a deploy directory and stamp local asset references
with a short content hash (?v=...) so GitHub Pages cache cannot mix versions.

Usage: python3 scripts/stamp_assets.py site _site
"""

from __future__ import annotations

import datetime as _dt
import hashlib
import re
import shutil
import sys
from pathlib import Path

TEXT_EXT = {".html", ".css", ".js"}


def main(src_arg: str, dst_arg: str) -> int:
    src = Path(src_arg).resolve()
    dst = Path(dst_arg).resolve()
    if not src.is_dir():
        print(f"Source site directory not found: {src}", file=sys.stderr)
        return 1
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(src, dst)

    files = [p for p in dst.rglob("*") if p.is_file()]
    hashes: dict[str, str] = {}
    for path in files:
        rel = path.relative_to(dst).as_posix()
        hashes[rel] = hashlib.sha256(path.read_bytes()).hexdigest()[:10]

    # Longest first so e.g. scene-concept.js is handled before shorter names.
    rels = sorted(hashes.keys(), key=len, reverse=True)
    stamped = 0
    for path in files:
        if path.suffix not in TEXT_EXT:
            continue
        rel_self = path.relative_to(dst).as_posix()
        text = path.read_text(encoding="utf-8")
        original = text
        for rel in rels:
            if rel == rel_self:
                continue
            version = hashes[rel]
            for candidate in (rel, f"./{rel}"):
                pattern = re.compile(
                    r"(?<=[\"'])" + re.escape(candidate) + r"(?=[\"'])"
                )
                text, count = pattern.subn(f"{candidate}?v={version}", text)
                stamped += count
        if text != original:
            path.write_text(text, encoding="utf-8")

    # Keep the sitemap lastmod fresh on every deploy (UTC date).
    sitemap = dst / "sitemap.xml"
    if sitemap.exists():
        today = _dt.datetime.now(_dt.timezone.utc).date().isoformat()
        xml = sitemap.read_text(encoding="utf-8")
        xml = re.sub(r"<lastmod>[^<]+</lastmod>", f"<lastmod>{today}</lastmod>", xml)
        sitemap.write_text(xml, encoding="utf-8")

    print(f"Stamped {stamped} asset references in {dst}")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("Usage: stamp_assets.py <site_dir> <output_dir>", file=sys.stderr)
        raise SystemExit(2)
    raise SystemExit(main(sys.argv[1], sys.argv[2]))
