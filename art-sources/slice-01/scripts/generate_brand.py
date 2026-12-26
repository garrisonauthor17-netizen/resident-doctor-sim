#!/usr/bin/env python3
"""Build the original 《规培医生》 identity from authored geometry + OFL outlines.

The wordmarks ship as vector outlines, not live text, so they render identically
without bundling a font. The glyph outlines come from the locally installed
Noto Serif SC / Noto Sans SC variable fonts (SIL Open Font License 1.1); only
the small subset needed for the wordmark is converted to SVG paths.

Requirements (build only, never needed at runtime):
  pip install fonttools
  C:/Windows/Fonts/NotoSerifSC-VF.ttf
  C:/Windows/Fonts/NotoSansSC-VF.ttf

Usage (from repository root):
  python art-sources/slice-01/scripts/generate_brand.py
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

try:
    from fontTools.misc.transform import Transform
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
except ImportError as exc:  # pragma: no cover - build-time guidance
    raise SystemExit("fontTools is required to rebuild wordmark outlines: pip install fonttools") from exc

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "src/assets/slice/brand"
FONT_DIR = Path("C:/Windows/Fonts")
SERIF = FONT_DIR / "NotoSerifSC-VF.ttf"
SANS = FONT_DIR / "NotoSansSC-VF.ttf"

INK = "#172A35"
PAPER = "#F7F3EA"
TEAL = "#0B6664"
TEAL_DEEP = "#084F4E"
AMBER = "#F4C56A"
AMBER_RULE_DAY = "#96601A"  # day accent on paper: >= 5.1:1 for small text/UI
SUBLINE_DAY = "#0B6664"
SUBLINE_NIGHT = "#9CDED0"
TITLE_NIGHT = "#FFFCF4"


def n(value: float) -> str:
    s = f"{value:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


@lru_cache(maxsize=None)
def face(path: str, weight: int):
    font = TTFont(path)
    if "fvar" in font:
        font = instantiateVariableFont(font, {"wght": weight}, inplace=False)
    return font


def outlined_text(
    text: str,
    *,
    path: Path,
    weight: int,
    size: float,
    x: float,
    baseline: float,
    tracking: float = 0.0,
    anchor: str = "start",
) -> str:
    """Return a single SVG path holding the outlined text in final coordinates."""
    font = face(str(path), weight)
    glyph_set = font.getGlyphSet()
    cmap = font.getBestCmap()
    hmtx = font["hmtx"].metrics
    upm = font["head"].unitsPerEm
    scale = size / upm

    missing = [ch for ch in text if ord(ch) not in cmap]
    if missing:
        raise ValueError(f"{path.name}: missing glyphs {missing!r}")

    glyph_names = [cmap[ord(ch)] for ch in text]
    width_px = sum(hmtx[g][0] for g in glyph_names) * scale + max(0, len(text) - 1) * tracking
    if anchor == "middle":
        x -= width_px / 2
    elif anchor == "end":
        x -= width_px

    out_pen = SVGPathPen(glyph_set, ntos=lambda v: n(v))
    cursor = 0.0
    for gname in glyph_names:
        tpen = TransformPen(out_pen, Transform(scale, 0, 0, -scale, x + cursor * scale, baseline))
        glyph_set[gname].draw(tpen)
        cursor += hmtx[gname][0] + tracking / scale
    return out_pen.getCommands()


def colored_mark(x: float = 4, y: float = 4, scale: float = 1.0, id_suffix: str = "") -> str:
    """128-unit brand tile: a folded handover sheet, a custom R, an amber index tab."""
    return (
        f'  <g transform="translate({n(x)} {n(y)}) scale({n(scale)})">\n'
        + f'    <rect x="0" y="0" width="128" height="128" rx="31" fill="{TEAL_DEEP}"/>\n'
        + f'    <rect x="1.5" y="1.5" width="125" height="125" rx="29.5" fill="{TEAL}"/>\n'
        + f'    <rect x="2.5" y="2.5" width="123" height="123" rx="28.5" fill="none" stroke="{PAPER}" stroke-opacity=".12" stroke-width="1"/>\n'
        + f'    <rect x="92" y="69" width="20" height="30" rx="7" fill="{TEAL_DEEP}"/>\n'
        + f'    <rect x="92" y="65" width="20" height="29" rx="7" fill="{AMBER}"/>\n'
        + f'    <path d="M40 22h38l20 20v57c0 6.1-4.9 11-11 11H40c-6.1 0-11-4.9-11-11V33c0-6.1 4.9-11 11-11Z" fill="{PAPER}"/>\n'
        + '    <path d="M40 22h38l20 20v57c0 6.1-4.9 11-11 11H40c-6.1 0-11-4.9-11-11V33c0-6.1 4.9-11 11-11Z" fill="none" stroke="#D7E4DD" stroke-width="1"/>\n'
        + '    <path d="M78 22l20 20H86c-4.4 0-8-3.6-8-8V22Z" fill="#C7DBD2"/>\n'
        + f'    <path d="M49 88V53h15.5C75.6 53 83 59.1 83 68.2 83 77.2 76.5 83.2 66.4 83.2L81.5 95" fill="none" stroke="{INK}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>\n'
        + '  </g>\n'
    )


def mono_mark(x: float = 4, y: float = 4, scale: float = 1.0) -> str:
    return (
        f'  <g transform="translate({n(x)} {n(y)}) scale({n(scale)})">\n'
        + '    <rect x="6" y="6" width="116" height="116" rx="27.5" fill="none" stroke="currentColor" stroke-width="5"/>\n'
        + '    <path d="M40 22h38l20 20v57c0 6.1-4.9 11-11 11H40c-6.1 0-11-4.9-11-11V33c0-6.1 4.9-11 11-11Z" fill="none" stroke="currentColor" stroke-width="4"/>\n'
        + '    <path d="M78 22l20 20H86c-4.4 0-8-3.6-8-8V22Z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>\n'
        + '    <path d="M49 88V53h15.5C75.6 53 83 59.1 83 68.2 83 77.2 76.5 83.2 66.4 83.2L81.5 95" fill="none" stroke="currentColor" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round"/>\n'
        + '    <rect x="92.5" y="66" width="18" height="28" rx="6.5" fill="currentColor"/>\n'
        + '  </g>\n'
    )


def horizontal_logo(*, night: bool = False, mono: bool = False) -> str:
    if mono:
        title = sub = rule = "currentColor"
        mark = mono_mark(6, 8, 0.96875)
    else:
        title = TITLE_NIGHT if night else INK
        sub = SUBLINE_NIGHT if night else SUBLINE_DAY
        rule = AMBER if night else AMBER_RULE_DAY
        mark = colored_mark(6, 8, 0.96875)
    title_d = outlined_text("规培医生", path=SERIF, weight=800, size=70, x=154, baseline=80, tracking=5.0)
    sub_d = outlined_text("RESIDENT · FINAL WEEK", path=SANS, weight=600, size=14.5, x=157, baseline=111.5, tracking=3.4)
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 144" width="560" height="144" '
        'role="img" aria-labelledby="rd-logo-title rd-logo-desc">\n'
        '  <title id="rd-logo-title">规培医生 · 横版字标</title>\n'
        '  <desc id="rd-logo-desc">原创折角交接纸与手写R符号，右侧为规培医生字标及副标 RESIDENT · FINAL WEEK。</desc>\n'
        + mark
        + f'  <path d="M140 31v82" fill="none" stroke="{rule}" stroke-width="2.4" stroke-linecap="round"/>\n'
        + f'  <path d="{title_d}" fill="{title}" fill-rule="nonzero"/>\n'
        + f'  <path d="{sub_d}" fill="{sub}" fill-rule="nonzero"/>\n'
        + '</svg>\n'
    )


def stacked_logo(*, night: bool = False, mono: bool = False) -> str:
    if mono:
        title = sub = rule = "currentColor"
        mark = mono_mark(52, 8, 1.0)
    else:
        title = TITLE_NIGHT if night else INK
        sub = SUBLINE_NIGHT if night else SUBLINE_DAY
        rule = AMBER if night else AMBER_RULE_DAY
        mark = colored_mark(52, 8, 1.0)
    line1 = outlined_text("规培", path=SERIF, weight=800, size=86, x=116, baseline=254, tracking=12.0, anchor="middle")
    line2 = outlined_text("医生", path=SERIF, weight=800, size=86, x=116, baseline=348, tracking=12.0, anchor="middle")
    sub_d = outlined_text("RESIDENT · FINAL WEEK", path=SANS, weight=600, size=11.5, x=116, baseline=386, tracking=2.9, anchor="middle")
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 232 400" width="232" height="400" '
        'role="img" aria-labelledby="rd-stack-title rd-stack-desc">\n'
        '  <title id="rd-stack-title">规培医生 · 竖版字标</title>\n'
        '  <desc id="rd-stack-desc">原创折角交接纸符号，下方两行规培、医生大字与 RESIDENT · FINAL WEEK 副标，琥珀短签线。</desc>\n'
        + mark
        + f'  <rect x="96" y="161" width="40" height="4.2" rx="2.1" fill="{rule}"/>\n'
        + f'  <path d="{line1}" fill="{title}" fill-rule="nonzero"/>\n'
        + f'  <path d="{line2}" fill="{title}" fill-rule="nonzero"/>\n'
        + f'  <path d="{sub_d}" fill="{sub}" fill-rule="nonzero"/>\n'
        + '</svg>\n'
    )


def mark_doc(*, mono: bool = False, size: int = 128) -> str:
    label = "规培医生 · 单色符号" if mono else "规培医生 · 品牌符号"
    desc = (
        "折角交接纸、手写R与索引签的单色线稿，使用 currentColor，可置于任意足够对比的背景。"
        if mono
        else "深青圆角底、暖纸折角交接纸、手写R与琥珀索引签组成的原创符号。"
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="{size}" height="{size}" '
        'role="img" aria-label="' + label + '">\n'
        f'  <title>{label}</title>\n'
        f'  <desc>{desc}</desc>\n'
        + (mono_mark(0, 0, 1.0) if mono else (f'  <g transform="translate(-4 -4)">\n' + colored_mark(4, 4, 1.0) + '  </g>\n'))
        + '</svg>\n'
    )


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    files = {
        "mark.svg": mark_doc(size=128),
        "mark-mono.svg": mark_doc(mono=True, size=128),
        "favicon.svg": mark_doc(size=512),
        "logo-horizontal.svg": horizontal_logo(),
        "logo-horizontal-reversed.svg": horizontal_logo(night=True),
        "logo-horizontal-mono.svg": horizontal_logo(mono=True),
        "logo-stacked.svg": stacked_logo(),
        "logo-stacked-reversed.svg": stacked_logo(night=True),
        "logo-stacked-mono.svg": stacked_logo(mono=True),
    }
    for name, text in files.items():
        (OUT / name).write_text(text, encoding="utf-8", newline="\n")
        print(f"{name}: {len(text.encode('utf-8'))} bytes")


if __name__ == "__main__":
    main()
