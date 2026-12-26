#!/usr/bin/env python3
"""Generate the optional A08 paper / workbench primitives for slice-01.

Outputs (all original, deterministic):
  src/assets/slice/decor/divider-ruled.svg   1200×48  currentColor handover rule
  src/assets/slice/decor/tape-index.svg       288×64  currentColor torn paper tape
  src/assets/slice/decor/corner-fold.svg      256×256 currentColor folded page corner
  src/assets/slice/decor/paper-grain-512.webp 512×512 seamless RGBA grain tile
  art-sources/slice-01/renders/decor/paper-grain-512.png  lossless generation master

Run from the repository root with Pillow + numpy available:
  python art-sources/slice-01/scripts/generate_decor.py
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
DECOR = ROOT / "src/assets/slice/decor"
RENDERS = ROOT / "art-sources/slice-01/renders/decor"
DATE = "2026-12-26"

SVG_HEAD = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
    'fill="none" stroke="currentColor" role="img" aria-label="{label}">\n'
    "  <title>{label}</title>\n"
)


def svg_doc(w: int, h: int, label: str, body: list[str]) -> str:
    return SVG_HEAD.format(w=w, h=h, label=label) + "\n".join("  " + line for line in body) + "\n</svg>\n"


def write_svgs() -> None:
    DECOR.mkdir(parents=True, exist_ok=True)

    divider = svg_doc(
        1200,
        48,
        "病历纸感分隔线",
        [
            f'<!-- A08 · original workbench primitive · {DATE} · inherits currentColor -->',
            '<path d="M0 24.75H1088" stroke-width="1.5" stroke-linecap="round" stroke-opacity=".34"/>',
            '<path d="M1100 24.75H1166" stroke-width="2" stroke-linecap="round"/>',
            '<circle cx="1182" cy="24.75" r="2.4" fill="currentColor" stroke="none"/>',
        ],
    )
    (DECOR / "divider-ruled.svg").write_text(divider, encoding="utf-8", newline="\n")

    tape = svg_doc(
        288,
        64,
        "索引纸胶带",
        [
            f'<!-- A08 · original workbench primitive · {DATE} · inherits currentColor -->',
            '<path d="M30 10H258L272 17L264 25L273 33L264 41L271 49L259 54H30L16 47L24 39L15 31L24 23L17 15Z" '
            'fill="currentColor" fill-opacity=".14" stroke-width="1.5" stroke-opacity=".32" stroke-linejoin="round"/>',
            '<path d="M40 22H234M40 32H202M40 42H222" stroke-width="1.5" stroke-linecap="round" stroke-opacity=".2"/>',
        ],
    )
    (DECOR / "tape-index.svg").write_text(tape, encoding="utf-8", newline="\n")

    fold = svg_doc(
        256,
        256,
        "纸页折角",
        [
            f'<!-- A08 · original workbench primitive · {DATE} · inherits currentColor -->',
            '<path d="M152 104H256V0Z" fill="currentColor" fill-opacity=".1" stroke="none"/>',
            '<path d="M160 0L256 96L160 96Z" fill="currentColor" fill-opacity=".18" stroke-width="2" stroke-linejoin="round"/>',
            '<path d="M160 96H256" stroke-width="2" stroke-linecap="round" stroke-opacity=".7"/>',
            '<path d="M172 96L256 108V96Z" fill="currentColor" fill-opacity=".08" stroke="none"/>',
        ],
    )
    (DECOR / "corner-fold.svg").write_text(fold, encoding="utf-8", newline="\n")


def make_grain() -> None:
    """Seamless 512 px RGBA paper grain: sparse dark fibres + warm light flecks.

    The tile carries moderate native alpha and is laid over a paper surface at
    the theme token opacity (≈5%). No third-party textures or photographs.
    """
    RENDERS.mkdir(parents=True, exist_ok=True)
    n = 512
    rng = np.random.default_rng(20261226)

    # Grain clouds: white noise on a smaller grid, bicubic-upscaled to 512.
    # This keeps the alpha plane smooth (a lean WebP tile) while the crisp
    # fibres below carry the tactile paper detail. The tile edges stay seamless.
    noise_grid = 96
    noise = Image.fromarray(
        rng.normal(127.5, 48.0, (noise_grid, noise_grid)).clip(0, 255).astype(np.uint8), "L"
    )
    fine = np.asarray(noise.resize((n, n), Image.Resampling.BICUBIC), dtype=np.float32)
    fine = np.asarray(
        Image.fromarray(fine.astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(0.5)), dtype=np.float32
    )
    z = (fine - float(fine.mean())) / max(float(fine.std()), 1e-6)

    dark_a = np.clip(z / 2.1, 0.0, 1.0) * 178.0
    light_a = np.clip(-z / 2.1, 0.0, 1.0) * 120.0

    # Sparse short fibres. Draw on a wrapped 3×3 canvas so crossing fibres tile.
    fibre = Image.new("L", (n * 3, n * 3), 0)
    d = ImageDraw.Draw(fibre)
    for _ in range(260):
        cx = int(rng.integers(0, n))
        cy = int(rng.integers(0, n))
        length = float(rng.uniform(4.0, 13.0))
        angle = float(rng.uniform(-0.55, 0.25))
        dx, dy = length * np.cos(angle), length * np.sin(angle)
        a = int(rng.integers(34, 132))
        for ox in (0, n, 2 * n):
            for oy in (0, n, 2 * n):
                x0, y0 = cx + ox, cy + oy
                d.line((x0, y0, x0 + dx, y0 + dy), fill=a, width=1)
    f = np.asarray(fibre.crop((n, n, 2 * n, 2 * n)), dtype=np.float32)
    dark_a = np.maximum(dark_a, f)

    # Low-frequency periodic mottling for a gentle paper-cloud effect.
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    mott = (
        np.sin(2 * np.pi * (xx * 2 / n + yy * 1 / n) + 0.7) * 0.42
        + np.sin(2 * np.pi * (xx * 5 / n - yy * 3 / n) + 1.4) * 0.24
        + np.sin(2 * np.pi * (xx * 11 / n + yy * 7 / n) + 0.2) * 0.12
    )
    dark_a = np.maximum(dark_a, np.clip(mott, 0.0, 1.0) * 44.0)
    light_a = np.maximum(light_a, np.clip(-mott, 0.0, 1.0) * 30.0)

    dark_rgb = np.array([22.0, 34.0, 40.0], dtype=np.float32)   # cool ink fibre
    light_rgb = np.array([255.0, 250.0, 238.0], dtype=np.float32)  # warm paper fleck
    use_dark = dark_a >= light_a
    alpha = np.where(use_dark, dark_a, light_a)
    rgb = np.where(use_dark[..., None], dark_rgb, light_rgb)
    rgba = np.dstack([rgb, alpha]).clip(0, 255).astype(np.uint8)
    master = Image.fromarray(rgba, "RGBA")
    master.save(RENDERS / "paper-grain-512.png", "PNG", optimize=True)
    master.save(DECOR / "paper-grain-512.webp", "WEBP", quality=45, alpha_quality=40, method=6)


def main() -> None:
    write_svgs()
    make_grain()
    for p in sorted(DECOR.iterdir()):
        print(f"{p.name}: {p.stat().st_size} bytes")


if __name__ == "__main__":
    main()
