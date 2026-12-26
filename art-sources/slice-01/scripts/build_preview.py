#!/usr/bin/env python3
"""Inline the original currentColor SVGs into the self-contained preview sheet.

Template: art-sources/slice-01/scripts/preview_template.html
Output:   docs/art/preview.html   (relative links to src/assets/slice/**; works on file://)

Placeholders: {{SVG:name}} resolves name.svg from icons/, decor/ or brand/.
Run from the repository root:
  python art-sources/slice-01/scripts/build_preview.py
"""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
TEMPLATE = ROOT / "art-sources/slice-01/scripts/preview_template.html"
OUT = ROOT / "docs/art/preview.html"
ASSETS = ROOT / "src/assets/slice"
PLACEHOLDER = re.compile(r"\{\{SVG:([a-z0-9-]+)\}\}")


def resolve(name: str) -> str:
    for folder in ("icons", "decor", "brand"):
        p = ASSETS / folder / f"{name}.svg"
        if p.exists():
            raw = p.read_text(encoding="utf-8").strip()
            # Keep the inline SVG tidy while preserving its own title/aria metadata.
            return raw
    raise FileNotFoundError(f"SVG placeholder not found: {name}")


def main() -> None:
    html = TEMPLATE.read_text(encoding="utf-8")
    used: list[str] = []

    def sub(match: re.Match[str]) -> str:
        name = match.group(1)
        used.append(name)
        return resolve(name)

    rendered = PLACEHOLDER.sub(sub, html)
    if "{{SVG:" in rendered:
        raise RuntimeError("Unresolved SVG placeholders remain")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(rendered, encoding="utf-8", newline="\n")
    print(f"preview: {OUT.relative_to(ROOT)} ({len(rendered.encode('utf-8'))} bytes), {len(used)} inline SVG symbols")


if __name__ == "__main__":
    main()
