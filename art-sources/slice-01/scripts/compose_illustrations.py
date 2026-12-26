#!/usr/bin/env python3
"""Post-process the selected AI illustrations, outline their title, export web sizes.

Inputs (all original generation traces live next to them):
  art-sources/slice-01/ai/raw/hero-title/slot-03.jpg      selected hero background
  art-sources/slice-01/ai/raw/ed-day-scene/slot-01.jpg    selected day-shift scene

Outputs:
  src/assets/slice/illustrations/*.webp   web-ready hero, background-only hero, scene
  src/assets/slice/avatars/*-{256,96,64}.webp
  src/assets/slice/brand/favicon-{512,64,32}.png + mark-128.png
  art-sources/slice-01/renders/…          editable overlay, review masters, export ledger

Build requirements: Pillow, numpy, fontTools, Edge headless, local Noto SC VFs.
Only Pillow/numpy are needed if the existing renders are reused. Run from repo root:
  PYTHONPATH includes the temp fontTools install (see README in art-sources/slice-01).
  python art-sources/slice-01/scripts/compose_illustrations.py
"""
from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))
from generate_brand import colored_mark, outlined_text  # noqa: E402

ROOT = SCRIPT_DIR.parents[2]
RENDERS = ROOT / "art-sources/slice-01/renders"
AI_RAW = ROOT / "art-sources/slice-01/ai/raw"
ILLUSTRATIONS = ROOT / "src/assets/slice/illustrations"
AVATARS = ROOT / "src/assets/slice/avatars"
BRAND = ROOT / "src/assets/slice/brand"

EDGE = Path("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe")
QA_DATE = "2026-12-26"
REPORT: list[dict] = []


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def rel(path: Path) -> str:
    return path.resolve().relative_to(ROOT.resolve()).as_posix()


def edge_screenshot(url: str, *, width: int, height: int, out: Path, scale: float = 1, background: str = "00000000") -> None:
    if not EDGE.exists():
        raise FileNotFoundError(f"Edge headless not found: {EDGE}")
    if out.exists():
        out.unlink()
    out.parent.mkdir(parents=True, exist_ok=True)
    profile = Path(tempfile.gettempdir()) / "resident-art-edge-export"
    args = [
        str(EDGE),
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        "--disable-background-networking",
        "--log-level=3",
        f"--user-data-dir={profile}",
        f"--window-size={width},{height}",
        f"--force-device-scale-factor={scale}",
        f"--default-background-color={background}",
        f"--screenshot={out}",
        url,
    ]
    result = subprocess.run(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)
    if not out.exists():
        raise RuntimeError(f"Edge did not write screenshot (exit {result.returncode}): {out}")
    # Edge can leave a short-lived helper process holding the profile; never fail the build for that.


def record(path: Path, **meta) -> None:
    with Image.open(path) as im:
        width, height = im.size
        mode = im.mode
        fmt = im.format
    entry = {
        "path": rel(path),
        "width": width,
        "height": height,
        "mode": mode,
        "format": fmt,
        "bytes": path.stat().st_size,
        "sha256": sha256_file(path),
        "generated_on": QA_DATE,
    }
    entry.update(meta)
    REPORT.append(entry)


def save_webp(image: Image.Image, out: Path, *, quality: int, **meta) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out, "WEBP", quality=quality, method=6)
    record(out, encoder="Pillow WebP", quality=quality, **meta)


def hero_overlay_svg() -> str:
    """Transparent 2560×1440 editorial type layer. Text is outlined, not baked fonts."""
    ivory = "#FFFCF4"
    amber = "#F4C56A"
    mint = "#9CDED0"

    # Imported font paths are resolved inside generate_brand.outlined_text via SERIF/SANS constants.
    from generate_brand import SANS, SERIF

    eyebrow_d = outlined_text("急诊 · 最后一周", path=SANS, weight=650, size=30, x=242, baseline=156, tracking=5.5)
    title_1 = outlined_text("规培", path=SERIF, weight=800, size=286, x=124, baseline=612, tracking=18)
    title_2 = outlined_text("医生", path=SERIF, weight=800, size=286, x=124, baseline=912, tracking=18)
    tag_1 = outlined_text("最后一周，", path=SERIF, weight=650, size=72, x=128, baseline=1142, tracking=4.5)
    tag_2 = outlined_text("把名字签稳。", path=SERIF, weight=650, size=72, x=128, baseline=1238, tracking=4.5)
    footer = outlined_text("RESIDENT · FINAL WEEK", path=SANS, weight=650, size=24, x=128, baseline=1344, tracking=5.2)
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2560 1440" width="2560" height="1440" '
        'role="img" aria-labelledby="hero-overlay-title hero-overlay-desc">\n'
        '  <title id="hero-overlay-title">规培医生 · 标题主视觉文字层</title>\n'
        '  <desc id="hero-overlay-desc">左上是原创品牌符号与“急诊 · 最后一周”眉题；主标题两行规培、医生；下方琥珀短线与两行文案“最后一周，把名字签稳。”；底部英文副标 RESIDENT · FINAL WEEK。</desc>\n'
        + colored_mark(124, 96, 0.76)
        + f'  <g id="eyebrow" fill="{amber}"><path d="{eyebrow_d}"/></g>\n'
        + f'  <g id="title" fill="{ivory}"><path d="{title_1}"/><path d="{title_2}"/></g>\n'
        + '  <rect id="amber-rule" x="128" y="1030" width="108" height="6" rx="3" fill="#F4C56A"/>\n'
        + f'  <g id="tagline" fill="{ivory}"><path d="{tag_1}"/><path d="{tag_2}"/></g>\n'
        + f'  <g id="footer-subline" fill="{mint}"><path d="{footer}"/></g>\n'
        + '</svg>\n'
    )


def apply_left_scrim(image: Image.Image) -> Image.Image:
    """Quiet, deterministic ink-teal scrim under the title zone.

    The raw artwork already has a dark left margin, but its mosaic blocks meet
    the right edge of the wordmark. A soft full-height scrim keeps those blocks
    visible while giving the light glyphs a stable dark field. Everything from
    x=1240 to the right edge is pixel-identical to the fit background before
    WebP compression.
    """
    arr = np.asarray(image.convert("RGB"), dtype=np.float32).copy()
    width = arr.shape[1]
    x = np.arange(width, dtype=np.float32)
    full_until, fade_end = 840.0, 1240.0
    progress = np.clip((x - full_until) / (fade_end - full_until), 0.0, 1.0)
    smooth = progress * progress * (3.0 - 2.0 * progress)
    alpha = 0.48 * (1.0 - smooth)
    scrim_rgb = np.array([11.0, 32.0, 43.0], dtype=np.float32)  # #0B202B
    arr = arr * (1.0 - alpha[None, :, None]) + scrim_rgb[None, None, :] * alpha[None, :, None]
    return Image.fromarray(np.clip(np.rint(arr), 0, 255).astype(np.uint8), "RGB")


def relative_luminance(rgb: np.ndarray) -> np.ndarray:
    srgb = rgb.astype(np.float64) / 255.0
    lin = np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)
    return 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]


def contrast_ratio(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    la = relative_luminance(a)
    lb = relative_luminance(b)
    hi, lo = np.maximum(la, lb), np.minimum(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def hero_contrast_report(background: Image.Image, overlay: Image.Image) -> list[dict]:
    base = np.array(background.convert("RGB"))
    layer = np.array(overlay.convert("RGBA"))
    # Region, text colour and role. Boxes include the complete glyph extents.
    regions = [
        ("eyebrow", (238, 120, 720, 168), (244, 197, 106), "small text / 眉题"),
        ("title", (116, 340, 780, 950), (255, 252, 244), "large text / 主标题"),
        ("tagline", (120, 1060, 660, 1260), (255, 252, 244), "large text / 副文案"),
        ("footer-subline", (120, 1315, 700, 1356), (156, 222, 208), "small text / 英文副标"),
    ]
    rows: list[dict] = []
    for name, (x0, y0, x1, y1), rgb, role in regions:
        alpha = layer[y0:y1, x0:x1, 3]
        mask = alpha >= 235
        if not mask.any():
            raise RuntimeError(f"No opaque glyph pixels in {name}; check overlay placement")
        bg_pixels = base[y0:y1, x0:x1][mask]
        fg = np.tile(np.array(rgb, dtype=np.uint8), (bg_pixels.shape[0], 1))
        ratios = contrast_ratio(fg, bg_pixels)
        rows.append(
            {
                "id": name,
                "role": role,
                "fg": "#" + "".join(f"{c:02X}" for c in rgb),
                "region_px_at_2560": [x0, y0, x1, y1],
                "contrast_min": round(float(ratios.min()), 2),
                "contrast_median": round(float(np.median(ratios)), 2),
                "contrast_max": round(float(ratios.max()), 2),
                "method": "WCAG 2.x relative luminance over the brightest/darkest AI-background pixels beneath opaque (alpha≥235) glyph pixels",
            }
        )
    return rows


def main() -> None:
    RENDERS.mkdir(parents=True, exist_ok=True)
    ILLUSTRATIONS.mkdir(parents=True, exist_ok=True)
    AVATARS.mkdir(parents=True, exist_ok=True)
    BRAND.mkdir(parents=True, exist_ok=True)
    selected = json.loads((ROOT / "art-sources/slice-01/ai/selection.json").read_text(encoding="utf-8"))
    hero_raw = ROOT / selected["hero"]["raw"]
    scene_raw = ROOT / selected["scene"]["raw"]

    # ---------- 1. Hero background: crop/fit, keep a clean version for live HTML text ----------
    with Image.open(hero_raw) as src:
        hero_fit = ImageOps.fit(src.convert("RGB"), (2560, 1440), method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
    hero_bg = apply_left_scrim(hero_fit)
    hero_bg.save(RENDERS / "hero-title-bg-2560.jpg", "JPEG", quality=95, subsampling=0)
    record(
        RENDERS / "hero-title-bg-2560.jpg",
        source=rel(hero_raw),
        postprocess="Pillow ImageOps.fit: centre-crop 2752×1536 → aspect 16:9, LANCZOS resize to 2560×1440; deterministic ink-teal #0B202B readability scrim on the title field (48% through x=840, smooth fade to 0 at x=1240; right side untouched); no generative edits; JPEG q95 4:4:4 review master",
    )
    for w, q in [(2560, 88), (1920, 86)]:
        h = round(w * 9 / 16)
        im = hero_bg if w == 2560 else hero_bg.resize((w, h), Image.Resampling.LANCZOS)
        save_webp(
            im,
            ILLUSTRATIONS / f"hero-title-bg-{w}.webp",
            quality=q,
            source=rel(hero_raw),
            postprocess=f"background only; centre-fit 16:9; readability scrim baked (48% through x=840→0 at x=1240); LANCZOS to {w}×{h}; WebP q{q}",
        )

    # ---------- 2. Hero title overlay: outlined type + symbol, alpha composite ----------
    overlay_svg = RENDERS / "hero-title-overlay.svg"
    overlay_svg.write_text(hero_overlay_svg(), encoding="utf-8", newline="\n")
    overlay_png = RENDERS / "hero-title-overlay.png"
    edge_screenshot(overlay_svg.resolve().as_uri(), width=2560, height=1440, out=overlay_png, background="00000000")
    overlay = Image.open(overlay_png).convert("RGBA")
    if overlay.size != (2560, 1440):
        raise RuntimeError(f"Overlay render has unexpected size {overlay.size}")
    hero = Image.alpha_composite(hero_bg.convert("RGBA"), overlay).convert("RGB")
    hero.save(RENDERS / "hero-title-2560.jpg", "JPEG", quality=95, subsampling=0)
    record(
        RENDERS / "hero-title-2560.jpg",
        source=[rel(hero_raw), rel(overlay_svg)],
        postprocess="Same 16:9 centre-fit 2560×1440 background with deterministic left readability scrim + outlined Noto Serif SC / Noto Sans SC typography and original colour mark, alpha-composited with Pillow; JPEG q95 4:4:4 review master",
    )
    for w, q in [(2560, 88), (1920, 86), (1440, 85), (1280, 84)]:
        h = round(w * 9 / 16)
        im = hero if w == 2560 else hero.resize((w, h), Image.Resampling.LANCZOS)
        save_webp(
            im,
            ILLUSTRATIONS / f"hero-title-{w}.webp",
            quality=q,
            source=[rel(hero_raw), rel(overlay_svg)],
            postprocess=f"title lockup baked; LANCZOS to {w}×{h}; WebP q{q}",
        )
    hero_contrast = hero_contrast_report(hero_bg, overlay)
    (RENDERS / "hero-title-contrast.json").write_text(
        json.dumps({"generated_on": QA_DATE, "canvas": "2560×1440", "rows": hero_contrast}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )

    # ---------- 3. Day-shift ED scene: fit 5:2, colour left untouched ----------
    with Image.open(scene_raw) as src:
        # Fit directly to the 2400×960 master; the 3168×1344 original never needs upscaling.
        scene_master = ImageOps.fit(src.convert("RGB"), (2400, 960), method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
    for w, q in [(2400, 88), (1920, 85), (1280, 83)]:
        h = round(w * 2 / 5)
        im = scene_master if w == 2400 else scene_master.resize((w, h), Image.Resampling.LANCZOS)
        save_webp(
            im,
            ILLUSTRATIONS / f"ed-day-scene-{w}.webp",
            quality=q,
            source=rel(scene_raw),
            postprocess=f"centre-crop 3168×1344 → 5:2 (removes 38 px top and bottom at source width), LANCZOS to {w}×{h}; no retouch/retint; WebP q{q}",
        )

    # ---------- 4. Role badges: SVG master → 256 RGBA render → WebP 256/96/64 ----------
    avatar_dir = RENDERS / "avatars"
    avatar_dir.mkdir(parents=True, exist_ok=True)
    for slug in ["role-primary-patient", "role-companion", "role-nurse", "role-senior"]:
        svg = AVATARS / f"{slug}.svg"
        render = avatar_dir / f"{slug}.png"
        edge_screenshot(svg.resolve().as_uri(), width=256, height=256, out=render, background="00000000")
        master = Image.open(render).convert("RGBA")
        if master.size != (256, 256):
            raise RuntimeError(f"Unexpected avatar render size for {slug}: {master.size}")
        for size in (256, 96, 64):
            im = master if size == 256 else master.resize((size, size), Image.Resampling.LANCZOS)
            save_webp(
                im,
                AVATARS / f"{slug}-{size}.webp",
                quality=92,
                source=rel(svg),
                postprocess=f"Edge headless render of SVG at 256×256 RGBA; LANCZOS downscale to {size}×{size}; WebP q92 with alpha",
            )

    # ---------- 5. Brand rasters ----------
    favicon512 = BRAND / "favicon-512.png"
    edge_screenshot((BRAND / "favicon.svg").resolve().as_uri(), width=512, height=512, out=favicon512, background="00000000")
    fav = Image.open(favicon512).convert("RGBA")
    if fav.size != (512, 512):
        raise RuntimeError(f"Unexpected favicon size {fav.size}")
    record(favicon512, source="src/assets/slice/brand/favicon.svg", postprocess="Edge headless render at 512×512 RGBA, transparent background")
    for size in (64, 32):
        out = BRAND / f"favicon-{size}.png"
        fav.resize((size, size), Image.Resampling.LANCZOS).save(out, "PNG", optimize=True)
        record(out, source="src/assets/slice/brand/favicon.svg", postprocess=f"Edge render 512×512 RGBA → LANCZOS {size}×{size} PNG with alpha")
    mark_out = BRAND / "mark-128.png"
    edge_screenshot((BRAND / "mark.svg").resolve().as_uri(), width=128, height=128, out=mark_out, background="00000000")
    record(mark_out, source="src/assets/slice/brand/mark.svg", postprocess="Edge headless render at 128×128 RGBA, transparent background")

    generated_at = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    report = {
        "schema": "resident-doctor.slice01.render-report/v1",
        "generated_at_utc": generated_at,
        "asset_date": QA_DATE,
        "selection_file": "art-sources/slice-01/ai/selection.json",
        "hero_text_contrast": hero_contrast,
        "outputs": REPORT,
    }
    (RENDERS / "export-report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
    )
    print(f"Exported {len(REPORT)} raster files; report: {RENDERS / 'export-report.json'}")
    for row in hero_contrast:
        print(f"  hero {row['id']}: contrast min {row['contrast_min']}:1 / median {row['contrast_median']}:1")
    for row in REPORT:
        print(f"  {row['path']}  {row['width']}×{row['height']}  {row['bytes']/1024:.1f} KiB")


if __name__ == "__main__":
    main()
