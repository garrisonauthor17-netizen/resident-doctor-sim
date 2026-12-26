#!/usr/bin/env python3
"""Art pack validator for slice-01.

Checks, without network access:
  * WCAG contrast for three themes parsed from src/assets/slice/tokens/slice01.css
  * SVG structure/safety/currentColor rules, 28 icons + 4 avatars + brand + decor
  * Raster dimensions, formats, byte budgets, manifest/export-report hashes
  * AI provenance traces: raw hash, prompt hash, no obvious secret literals
  * Edge preview smoke report and screenshot dimensions
Writes docs/art/validation-report.json. Exit code 0 iff every check passes.
Run from the repository root:
  python art-sources/slice-01/scripts/validate_assets.py
"""
from __future__ import annotations

import hashlib
import json
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
ASSETS = ROOT / "src/assets/slice"
DOCS = ROOT / "docs/art"
REPORT = DOCS / "validation-report.json"
LOCAL_TZ = timezone.utc
DATE = "2026-12-26"

ICON_NAMES = [
    "back", "forward", "close", "menu", "search", "info", "check", "warning", "error", "clock",
    "wait", "pause", "sound-on", "sound-off", "captions", "external-link", "help", "document", "edit", "chevron",
    "patient", "companion", "nursing", "consult", "dialogue", "result", "handover", "shield",
]
ROLE_KEYS = ["primary-patient", "companion", "nurse", "senior"]
SVG_NS = "http://www.w3.org/2000/svg"
FORBIDDEN_TAGS = {"script", "foreignObject", "image", "iframe", "object", "embed", "audio", "video", "style", "animate", "set", "a"}
SAFE_TAGS = {"svg", "title", "desc", "defs", "clipPath", "rect", "circle", "ellipse", "path", "g", "line", "polyline", "polygon", "linearGradient", "radialGradient", "stop", "mask", "use", "text", "tspan"}
SECRET_PATTERNS = [
    ("google_api_key", re.compile(r"AIza[0-9A-Za-z_-]{20,}")),
    ("bearer_sk_literal", re.compile(r"\bsk-[A-Za-z0-9_-]{20,}")),
    ("github_token_literal", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}")),
    ("private_key_block", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
]
CHECKS: list[dict] = []
CONTRAST_ROWS: list[dict] = []


def add(group: str, name: str, ok: bool, detail: str = "") -> bool:
    CHECKS.append({"group": group, "name": name, "ok": bool(ok), "detail": detail})
    return bool(ok)


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rel(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def local_name(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def hex_to_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def rel_luminance(hex_color: str) -> float:
    channels = []
    for c in hex_to_rgb(hex_color):
        s = c / 255.0
        channels.append(s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4)
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]


def contrast(a: str, b: str) -> float:
    hi, lo = sorted((rel_luminance(a), rel_luminance(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def parse_theme_tokens() -> tuple[dict[str, dict[str, str]], dict]:
    css = (ASSETS / "tokens/slice01.css").read_text(encoding="utf-8")
    tokens: dict[str, dict[str, str]] = {}
    for theme in ("day", "night", "review"):
        match = re.search(r'\[data-rd-theme="' + theme + r'"\]\s*\{(.*?)\n\}', css, re.S)
        if not match:
            raise ValueError(f"Theme block not found: {theme}")
        colors = dict(re.findall(r"(--rd-color-[a-z-]+):\s*(#[0-9A-Fa-f]{6})", match.group(1)))
        tokens[theme] = {k.removeprefix("--rd-color-"): v.upper() for k, v in colors.items()}
    misc = set(re.findall(r"(--rd-[a-z0-9-]+)\s*:", css))
    return tokens, {"variable_count": len(misc), "has_root_day": ':root,\n[data-rd-theme="day"]' in css, "has_night": '[data-rd-theme="night"]' in css, "has_review": '[data-rd-theme="review"]' in css, "has_reduced_motion": "prefers-reduced-motion: reduce" in css, "forbidden_reset_selector": bool(re.search(r"(^|\n)\s*(html|body|h1|h2|p|button|a)\s*\{", css))}


def validate_contrast():
    tokens, misc = parse_theme_tokens()
    add("tokens", "CSS 解析出 day / night / review 三套颜色 tokens", all(len(t) == 24 for t in tokens.values()), f"颜色数量: {', '.join(f'{k}={len(v)}' for k, v in tokens.items())}；CSS 变量总数={misc['variable_count']}")
    add("tokens", "样式表纯 tokens，无全局 reset/元素选择器", not misc["forbidden_reset_selector"] and misc["has_root_day"] and misc["has_night"] and misc["has_review"] and misc["has_reduced_motion"], "可选作用域主题 + reduced-motion 媒体查询；不覆盖设计系统之外的样式")
    for theme, t in tokens.items():
        rules: list[tuple[str, str, str, float]] = []
        for bg in ("canvas", "surface", "surface-muted"):
            rules += [
                ("ink", bg, t["ink"], t[bg]), ("ink>=7", bg, t["ink"], t[bg]),
                ("ink-secondary", bg, t["ink-secondary"], t[bg]), ("ink-tertiary", bg, t["ink-tertiary"], t[bg]),
                ("primary", bg, t["primary"], t[bg]),
                ("control-border", bg, t["control-border"], t[bg]), ("focus", bg, t["focus"], t[bg]),
            ]
        for bg in ("canvas", "surface"):
            rules += [("accent", bg, t["accent"], t[bg])]
            for fg in ("info", "attention", "escalate", "confirm"):
                rules.append((fg, bg, t[fg], t[bg]))
        rules += [
            ("ink", "surface-raised", t["ink"], t["surface-raised"]),
            ("ink-secondary", "surface-raised", t["ink-secondary"], t["surface-raised"]),
            ("ink-tertiary", "surface-raised", t["ink-tertiary"], t["surface-raised"]),
            ("focus", "surface-raised", t["focus"], t["surface-raised"]),
            ("on-primary", "primary", t["on-primary"], t["primary"]),
            ("on-primary", "primary-hover", t["on-primary"], t["primary-hover"]),
            ("primary", "primary-surface", t["primary"], t["primary-surface"]),
        ]
        for fg in ("info", "attention", "escalate", "confirm"):
            rules.append((fg, f"{fg}-surface", t[fg], t[f"{fg}-surface"]))
            for ink in ("ink", "ink-secondary"):
                rules.append((ink, f"{fg}-surface", t[ink], t[f"{fg}-surface"]))
        # Additional informative only pairings (not used as body text, logged for transparency).
        informational = [
            ("accent-info-only", "surface-muted", t["accent"], t["surface-muted"]),
            ("accent-bright-info-only", "accent-bright", t["accent-bright"], t["accent"]),
        ]
        unseen = set()
        for name, bg, fg_hex, bg_hex in rules:
            key = (name, bg)
            if key in unseen:
                continue
            unseen.add(key)
            ratio = contrast(fg_hex, bg_hex)
            if name == "ink>=7":
                threshold = 7.0
            elif name in {"control-border", "focus"}:
                threshold = 3.0
            else:
                threshold = 4.5
            ok = ratio + 1e-9 >= threshold
            row = {"theme": theme, "foreground_role": name, "background_role": bg, "fg": fg_hex, "bg": bg_hex, "ratio": round(ratio, 2), "threshold": threshold, "pass": ok}
            CONTRAST_ROWS.append(row)
            if not ok:
                add("contrast", f"{theme}: {name} on {bg}", False, f"{ratio:.2f}:1 < {threshold}:1 ({fg_hex} on {bg_hex})")
        for name, bg, fg_hex, bg_hex in informational:
            row = {"theme": theme, "foreground_role": name, "background_role": bg, "fg": fg_hex, "bg": bg_hex, "ratio": round(contrast(fg_hex, bg_hex), 2), "threshold": None, "pass": True, "informational": True}
            CONTRAST_ROWS.append(row)
        enforced = [r for r in CONTRAST_ROWS if r["theme"] == theme and not r.get("informational")]
        failed = [r for r in enforced if not r["pass"]]
        body = next(r for r in enforced if r["foreground_role"] == "ink>=7" and r["background_role"] == "surface")
        button = next(r for r in enforced if r["foreground_role"] == "on-primary" and r["background_role"] == "primary")
        add("contrast", f"{theme} 主题正文/按钮/控件/焦点配对全部达标", not failed, f"{len(enforced)} 对强制校验；ink/surface={body['ratio']}:1，on-primary/primary={button['ratio']}:1；最低强制比={min(r['ratio'] for r in enforced)}:1；失败={len(failed)}")


def read_svg(path: Path) -> tuple[str, ET.Element]:
    raw = path.read_text(encoding="utf-8")
    return raw, ET.fromstring(raw.encode("utf-8"))


def svg_safety(raw: str) -> str | None:
    for needle in ("<!DOCTYPE", "<!ENTITY", "<script", "<foreignObject", "javascript:", "data:image", "url(http", "onload=", "onerror="):
        if needle.lower() in raw.lower():
            return f"forbidden token: {needle}"
    return None


def validate_svg():
    # ---- Icons ----
    icon_dir = ASSETS / "icons"
    files = sorted(icon_dir.glob("*.svg"))
    add("icons", "图标数量为 28", len(files) == 28 and {p.stem for p in files} == set(ICON_NAMES), f"实际 {len(files)}；预期 {len(ICON_NAMES)}（基础20+领域8）")
    bad = []
    total = 0
    for name in ICON_NAMES:
        path = icon_dir / f"{name}.svg"
        if not path.exists():
            bad.append(f"{name}: missing")
            continue
        raw, root = read_svg(path)
        total += path.stat().st_size
        tags = {local_name(el.tag) for el in root.iter()}
        attrs = root.attrib
        title = root.find(f"{{{SVG_NS}}}title")
        issues = []
        if svg_safety(raw):
            issues.append(svg_safety(raw))
        if not tags <= {"svg", "title", "path", "circle", "line", "polyline", "rect"}:
            issues.append(f"unexpected tags {sorted(tags - {'svg', 'title', 'path', 'circle', 'line', 'polyline', 'rect'})}")
        for k, v in {"viewBox": "0 0 24 24", "width": "24", "height": "24", "fill": "none", "stroke": "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round", "role": "img"}.items():
            if attrs.get(k) != v:
                issues.append(f"{k}={attrs.get(k)!r}")
        if not (attrs.get("aria-label") or "").strip():
            issues.append("aria-label missing")
        if title is None or not (title.text or "").strip():
            issues.append("title missing/empty")
        if not re.search(r"stroke=\"currentColor\"", raw):
            issues.append("no currentColor stroke")
        if re.search(r"#[0-9A-Fa-f]{3,8}\b", raw) or re.search(r"rgb\(", raw):
            issues.append("fixed color literal")
        shape_nodes = [el for el in root if local_name(el.tag) in {"path", "circle", "line", "polyline", "rect"}]
        if len(shape_nodes) < 1:
            issues.append("no geometry")
        if any(not (el.attrib.get("d") or el.attrib.get("r") or el.attrib.get("points") or el.attrib.get("x") or "") for el in shape_nodes):
            issues.append("empty geometry")
        if issues:
            bad.append(f"{name}: {'; '.join(issues)}")
    add("icons", "每个 SVG 过 XML、24 栅格、1.8 描边、currentColor、内嵌 title/aria-label 与安全结构", not bad, f"28/28 检查通过；总字节 {total}；失败: {bad[:3]}" if not bad else "; ".join(bad[:8]))

    # ---- Avatars ----
    av_bad = []
    av_total = 0
    for key in ROLE_KEYS:
        path = ASSETS / f"avatars/role-{key}.svg"
        raw, root = read_svg(path)
        av_total += len(raw.encode("utf-8"))
        tags = {local_name(el.tag) for el in root.iter()}
        titles = [el for el in root.iter() if local_name(el.tag) == "title"]
        ids = re.findall(r'\bid="([^"]+)"', raw)
        issues = []
        if svg_safety(raw):
            issues.append(svg_safety(raw))
        if not tags <= SAFE_TAGS:
            issues.append(f"unsafe tags {sorted(tags - SAFE_TAGS)}")
        if root.attrib.get("viewBox") != "0 0 256 256" or root.attrib.get("role") != "img":
            issues.append("viewBox/role mismatch")
        if not titles or not (titles[0].text or "").strip():
            issues.append("title missing")
        if len(ids) != len(set(ids)):
            issues.append("duplicate ids")
        if "无五官" not in raw and "無五官" not in raw:
            issues.append("missing geometric/no-face note")
        if issues:
            av_bad.append(f"{key}: {'; '.join(issues)}")
    add("avatars", "4 枚原创几何角色 SVG：256 栅格、无外部资源、内嵌说明、唯一 id", not av_bad and len(list((ASSETS / 'avatars').glob('*.svg'))) == 4, f"4/4 通过；SVG 总字节 {av_total}；失败={av_bad}")

    # ---- Brand ----
    brand_dir = ASSETS / "brand"
    expected_brand_svg = ["logo-horizontal.svg", "logo-horizontal-reversed.svg", "logo-horizontal-mono.svg", "logo-stacked.svg", "logo-stacked-reversed.svg", "logo-stacked-mono.svg", "mark.svg", "mark-mono.svg", "favicon.svg"]
    b_bad = []
    for name in expected_brand_svg:
        path = brand_dir / name
        raw, root = read_svg(path)
        tags = {local_name(el.tag) for el in root.iter()}
        ids = re.findall(r'\bid="([^"]+)"', raw)
        title = root.find(f"{{{SVG_NS}}}title")
        issues = []
        if svg_safety(raw):
            issues.append(svg_safety(raw))
        if not tags <= SAFE_TAGS:
            issues.append(f"unsafe tags {sorted(tags - SAFE_TAGS)}")
        if not root.attrib.get("viewBox") or root.attrib.get("role") != "img":
            issues.append("viewBox/role missing")
        if title is None or not (title.text or "").strip():
            issues.append("title missing/empty")
        if len(ids) != len(set(ids)):
            issues.append("duplicate ids")
        if "mono" in name or name in {"mark.svg", "favicon.svg"}:
            if "currentColor" not in raw and "mono" in name:
                issues.append("mono variant missing currentColor")
        if name.startswith("logo-"):
            if "规培医生" not in raw:
                issues.append("Chinese wordmark missing")
            if "RESIDENT" not in raw:
                issues.append("English subline missing")
        if issues:
            b_bad.append(f"{name}: {'; '.join(issues)}")
    actual_brand_svg = sorted(p.name for p in brand_dir.glob("*.svg"))
    add("brand", "9 个原创品牌 SVG：转曲中英文字标、图案符号、单色变体与 favicon", not b_bad and actual_brand_svg == sorted(expected_brand_svg), f"9/9；失败={b_bad}")

    # ---- Decor ----
    decor_dir = ASSETS / "decor"
    dec_expected = {"divider-ruled.svg": "0 0 1200 48", "tape-index.svg": "0 0 288 64", "corner-fold.svg": "0 0 256 256"}
    d_bad = []
    for name, viewbox in dec_expected.items():
        raw, root = read_svg(decor_dir / name)
        tags = {local_name(el.tag) for el in root.iter()}
        issues = []
        if svg_safety(raw):
            issues.append(svg_safety(raw))
        if not tags <= {"svg", "title", "path", "circle", "rect"}:
            issues.append(f"unexpected tags {tags}")
        if root.attrib.get("viewBox") != viewbox:
            issues.append(f"viewBox {root.attrib.get('viewBox')} != {viewbox}")
        if "currentColor" not in raw:
            issues.append("no currentColor")
        if re.search(r"#[0-9A-Fa-f]{3,8}\b", raw) or "rgb(" in raw:
            issues.append("fixed color literal")
        if not (root.find(f"{{{SVG_NS}}}title") is not None):
            issues.append("title missing")
        if issues:
            d_bad.append(f"{name}: {'; '.join(issues)}")
    add("decor", "A08 三个 currentColor SVG 装饰件：分隔线/索引胶带/纸页折角", not d_bad, f"3/3；viewBox={dec_expected}；失败={d_bad}")


def validate_rasters():
    specs: dict[str, tuple[int, int, str, int]] = {}
    for w, h, budget in [(2560, 1440, 220), (1920, 1080, 130), (1440, 810, 80), (1280, 720, 64)]:
        specs[f"illustrations/hero-title-{w}.webp"] = (w, h, "WEBP", budget * 1024)
    for w, h, budget in [(2560, 1440, 176), (1920, 1080, 96)]:
        specs[f"illustrations/hero-title-bg-{w}.webp"] = (w, h, "WEBP", budget * 1024)
    for w, h, budget in [(2400, 960, 190), (1920, 768, 112), (1280, 512, 56)]:
        specs[f"illustrations/ed-day-scene-{w}.webp"] = (w, h, "WEBP", budget * 1024)
    for key in ROLE_KEYS:
        specs[f"avatars/role-{key}-256.webp"] = (256, 256, "WEBP", 10 * 1024)
        specs[f"avatars/role-{key}-96.webp"] = (96, 96, "WEBP", 4 * 1024)
        specs[f"avatars/role-{key}-64.webp"] = (64, 64, "WEBP", 3 * 1024)
    for name, dim, budget in [("favicon-512.png", 512, 32), ("favicon-64.png", 64, 8), ("favicon-32.png", 32, 4), ("mark-128.png", 128, 8)]:
        specs[f"brand/{name}"] = (dim, dim, "PNG", budget * 1024)
    specs["decor/paper-grain-512.webp"] = (512, 512, "WEBP", 140 * 1024)

    actual = {rel(p).removeprefix("src/assets/slice/") for p in ASSETS.rglob("*") if p.suffix.lower() in {".webp", ".png", ".jpg", ".jpeg"}}
    add("images", "src/assets/slice 栅格文件集合与清单一致（26 个，无遗留大文件）", actual == set(specs), f"实际 {len(actual)}，预期 {len(specs)}；多出={sorted(actual - set(specs))}；缺失={sorted(set(specs) - actual)}")
    rows = []
    failures = []
    total_bytes = 0
    for relpath, (w, h, fmt, budget) in specs.items():
        path = ASSETS / relpath
        size = path.stat().st_size
        total_bytes += size
        with Image.open(path) as im:
            im.load()
            actual_fmt = im.format
            dims = im.size
            mode = im.mode
        ok = actual_fmt == fmt and dims == (w, h) and size <= budget
        if not ok:
            failures.append(f"{relpath}: {actual_fmt} {dims} {size}B budget={budget}")
        rows.append({"file": f"src/assets/slice/{relpath}", "format": actual_fmt, "width": dims[0], "height": dims[1], "mode": mode, "bytes": size, "budget_bytes": budget, "ok": ok})
    add("images", "26 个 web-ready 栅格：格式/尺寸正确且不超过体积预算", not failures, f"通过 {len(rows) - len(failures)}/{len(rows)}；总字节 {total_bytes}（{total_bytes / 1024:.1f} KiB）；失败={failures[:5]}")
    all_web = [p for p in ASSETS.rglob("*") if p.is_file()]
    all_bytes = sum(p.stat().st_size for p in all_web)
    add("images", "整个 src/assets/slice Web 资产合计 ≤ 1.50 MiB", all_bytes <= int(1.5 * 1024 * 1024), f"{len(all_web)} 个文件，{all_bytes:,} bytes = {all_bytes / 1024 / 1024:.3f} MiB（上限 1.500 MiB）")
    # Paper grain specifics
    grain_web = ASSETS / "decor/paper-grain-512.webp"
    grain_master = ROOT / "art-sources/slice-01/renders/decor/paper-grain-512.png"
    with Image.open(grain_web) as im:
        rgba = im.convert("RGBA")
        alpha = rgba.getchannel("A")
        ext = alpha.getextrema()
        levels = sum(1 for count in alpha.histogram() if count)
    with Image.open(grain_master) as im:
        master_info = (im.size, im.mode)
    add("decor", "纸纹 WebP 为 512×512 RGBA 透明母版派生，alpha 含半透明层次", grain_web.stat().st_size <= 140 * 1024 and ext[0] == 0 and ext[1] > 32 and levels >= 8 and master_info == ((512, 512), "RGBA"), f"WebP {grain_web.stat().st_size} bytes；alpha范围={ext}，{levels}级；无损母版={master_info}")


def validate_exports_and_provenance():
    export = json.loads((ROOT / "art-sources/slice-01/renders/export-report.json").read_text(encoding="utf-8"))
    bad = []
    for item in export.get("outputs", []):
        path = ROOT / item["path"]
        if not path.exists():
            bad.append(f"{item['path']}: missing")
            continue
        if path.stat().st_size != item["bytes"] or sha256_file(path) != item["sha256"]:
            bad.append(f"{item['path']}: size/sha mismatch")
        if path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
            with Image.open(path) as im:
                if (im.width, im.height) != (item["width"], item["height"]):
                    bad.append(f"{item['path']}: dimensions mismatch")
    add("exports", "export-report.json 中所有合成/导出条目文件存在、字节/SHA-256/尺寸吻合", not bad and len(export.get("outputs", [])) >= 20, f"核对 {len(export.get('outputs', []))} 个输出；失败={bad}")
    contrast_rows = export.get("hero_text_contrast", [])
    add("exports", "主视觉四组文字（目测背景逐像素）最低对比度均 ≥ 4.5:1，标题 ≥ 7:1", len(contrast_rows) == 4 and all(r["contrast_min"] >= 4.5 for r in contrast_rows) and next(r for r in contrast_rows if r["id"] == "title")["contrast_min"] >= 7.0, "; ".join(f"{r['id']}={r['contrast_min']}:1" for r in contrast_rows))

    # AI traces
    trace_files = sorted((ROOT / "art-sources/slice-01/ai/traces").glob("*/*.json"))
    t_bad = []
    seen_slugs = set()
    for path in trace_files:
        trace = json.loads(path.read_text(encoding="utf-8"))
        img = trace.get("response", {}).get("image", {})
        raw_path = ROOT / img.get("file", "")
        prompt_path = ROOT / trace.get("promptFile", "")
        if not raw_path.is_file() or not prompt_path.is_file():
            t_bad.append(f"{rel(path)}: raw/prompt missing")
            continue
        if sha256_file(raw_path) != img.get("sha256") or raw_path.stat().st_size != img.get("bytes"):
            t_bad.append(f"{rel(path)}: raw hash/bytes mismatch")
        if hashlib.sha256(prompt_path.read_text(encoding="utf-8").strip().encode("utf-8")).hexdigest() != trace.get("promptSha256"):
            t_bad.append(f"{rel(path)}: prompt hash mismatch")
        if trace.get("model") != "gemini-3-pro-image" or trace.get("response", {}).get("modelVersion") != "gemini-3-pro-image":
            t_bad.append(f"{rel(path)}: model mismatch")
        if trace.get("prompt") != prompt_path.read_text(encoding="utf-8").strip():
            t_bad.append(f"{rel(path)}: prompt text mismatch")
        seen_slugs.add(trace.get("slug"))
    add("provenance", "6 条 AI trace：模型、提示词 SHA、原始图 SHA/字节数逐一吻合", len(trace_files) == 6 and not t_bad and seen_slugs == {"hero-title", "ed-day-scene"}, f"traces={len(trace_files)}，失败={t_bad}")


def validate_manifest():
    manifest_path = DOCS / "slice01-manifest.json"
    if not manifest_path.exists():
        add("manifest", "manifest 存在", False, "missing docs/art/slice01-manifest.json")
        return
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    add("manifest", "manifest schema 与必填元数据", manifest.get("schema") == "resident-doctor.slice01-art-manifest/v1" and manifest.get("date") == DATE and manifest.get("branch") == "feat/art-slice-01" and len(manifest.get("assets", [])) >= 8, f"assets={len(manifest.get('assets', []))}，date={manifest.get('date')}，branch={manifest.get('branch')}")
    failures = []
    count = 0
    for asset in manifest["assets"]:
        files = asset.get("files", [])
        if not files:
            failures.append(f"{asset.get('id')}: no files")
        if asset.get("ai_generated"):
            for field in ("model", "prompt_file", "date", "license", "selected_raw", "generation_trace"):
                if not asset.get(field):
                    failures.append(f"{asset.get('id')}: missing {field}")
            if not asset.get("review", {}).get("verdict"):
                failures.append(f"{asset.get('id')}: missing review verdict")
        for f in files:
            count += 1
            p = ROOT / f["path"]
            if not p.is_file():
                failures.append(f"{f['path']}: missing")
                continue
            if f.get("sha256") and p.stat().st_size == f["bytes"] and sha256_file(p) != f["sha256"]:
                failures.append(f"{f['path']}: sha mismatch")
            if f.get("sha256") and p.stat().st_size != f["bytes"]:
                failures.append(f"{f['path']}: bytes mismatch")
            if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"} and f.get("width"):
                with Image.open(p) as im:
                    if (im.width, im.height) != (f["width"], f["height"]):
                        failures.append(f"{f['path']}: dims mismatch")
    for doc in manifest.get("documents", []):
        if doc["path"] == "docs/art/validation-report.json":
            continue
        if not (ROOT / doc["path"]).is_file():
            failures.append(f"{doc['path']}: missing document")
    icon_asset = next(a for a in manifest["assets"] if a["id"] == "A04-icon-set")
    roles = [a for a in manifest["assets"] if a["id"].startswith("A03")]
    add("manifest", "manifest 引用的全部文件存在，字节/SHA/尺寸一致；含 28 图标、4 头像、2 个 AI 插画、品牌、纸感与 tokens", not failures and len(icon_asset.get("icons", [])) == 28 and len(roles) == 4 and sum(1 for a in manifest["assets"] if a.get("ai_generated")) == 2, f"核对 {count} 个资产文件条目 + {len(manifest.get('documents', []))} 文档；失败={failures[:8]}")
    model = manifest.get("ai_generation_log", {}).get("model")
    add("manifest", "AI 生成日志登记模型/日期/提示词/候选选择/许可", model == "gemini-3-pro-image" and manifest.get("ai_generation_log", {}).get("date") == DATE and manifest.get("ai_generation_log", {}).get("outputs", []) and manifest.get("license_summary", {}).get("ai_illustrations"), f"model={model}; secret policy recorded; license_summary keys={sorted(manifest.get('license_summary', {}))}")


def validate_preview():
    report_path = DOCS / "previews/render-report.json"
    if not report_path.exists():
        add("preview", "Edge 渲染报告存在", False, "missing render-report.json")
        return
    report = json.loads(report_path.read_text(encoding="utf-8"))
    problems = []
    if report.get("exceptions"):
        problems.append(f"runtime exceptions={report['exceptions']}")
    for label, expected_w, expected_h in [("desktop", 1440, 900), ("mobile", 390, 844)]:
        info = report.get(label, {})
        for field, expected in [("clientWidth", expected_w), ("scrollWidth", expected_w), ("horizontalOverflow", False), ("brokenImages", []), ("iconCells", 28), ("iconCellsWithSvg", 28), ("iconCellsWithTitle", 28), ("iconCellsWithLabel", 28), ("imageCount", 17)]:
            if info.get(field) != expected:
                problems.append(f"{label}.{field}={info.get(field)!r} != {expected!r}")
        if info.get("iconMinCssPx", 0) < 20:
            problems.append(f"{label}.iconMinCssPx={info.get('iconMinCssPx')}")
        full = DOCS / f"previews/preview-{label}-{'1440' if label == 'desktop' else '390'}-full.png"
        if not full.is_file():
            problems.append(f"{rel(full)} missing")
        else:
            with Image.open(full) as im:
                if im.size != (expected_w, info.get("scrollHeight")):
                    problems.append(f"{rel(full)} size={im.size}, report height={info.get('scrollHeight')}")
    html = (DOCS / "preview.html").read_text(encoding="utf-8")
    if "{{SVG:" in html or html.count("<svg") < 60:
        problems.append("unresolved placeholders or too few inline SVGs")
    add("preview", "Edge 1440/390 实机烟测：无运行时异常/破图/横向溢出，28/28 图标有标题与 SVG", not problems, f"desktop {report['desktop']['scrollHeight']}px 长；mobile {report['mobile']['scrollHeight']}px 长；桌面 17 张图片全部加载；problems={problems[:5]}")
    top = DOCS / "previews/preview-desktop-1440-top.png"
    add("preview", "桌面上首屏截图存在（1440×900）", top.is_file() and Image.open(top).size == (1440, 900), f"{rel(top)} {Image.open(top).size if top.exists() else 'missing'}")
    # Confirm preview renders all three relative image folders through actual image loads recorded above.
    srcs = {i["src"] for i in report["desktop"]["images"]}
    add("preview", "预览覆盖 hero、白班场景、4 枚头像、品牌与图标依赖", any("hero-title" in s for s in srcs) and any("ed-day-scene" in s for s in srcs) and sum("avatars/" in s for s in srcs) == 8, f"实际加载 {len(srcs)} 个不同 src")


def validate_secret_hygiene():
    roots = [ROOT / "art-sources/slice-01", DOCS, ASSETS / "tokens", ASSETS / "brand", ASSETS / "icons", ASSETS / "decor", ASSETS / "avatars"]
    hits = []
    scanned = 0
    for base in roots:
        for path in base.rglob("*"):
            if not path.is_file() or path.suffix.lower() not in {".py", ".mjs", ".json", ".md", ".html", ".txt", ".css", ".svg", ".js", ".yml", ".yaml"}:
                continue
            scanned += 1
            text = path.read_text(encoding="utf-8", errors="replace")
            for label, pattern in SECRET_PATTERNS:
                if pattern.search(text):
                    hits.append(f"{rel(path)} :: {label}")
    add("hygiene", "自有脚本/文档/trace 中无明文 Google/OpenAI/GitHub 密钥或私钥块", not hits, f"扫描 {scanned} 个文本文件；命中（仅规则名）={hits}")


def main():
    validate_contrast()
    validate_svg()
    validate_rasters()
    validate_exports_and_provenance()
    validate_manifest()
    validate_preview()
    validate_secret_hygiene()
    failed = [c for c in CHECKS if not c["ok"]]
    report = {
        "schema": "resident-doctor.slice01-validation-report/v1",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "asset_date": DATE,
        "tool": "art-sources/slice-01/scripts/validate_assets.py",
        "status": "pass" if not failed else "fail",
        "summary": {"total_checks": len(CHECKS), "passed": len(CHECKS) - len(failed), "failed": len(failed)},
        "failed_checks": failed,
        "checks": CHECKS,
        "theme_contrast": {
            "method": "WCAG 2.x relative luminance, sRGB; ratios rounded to 2 decimals",
            "informational_pairs_note": "accent-bright 与 accent/surface-muted 仅记录不强制；强调亮琥珀只做装饰，正文用 accent/ink。",
            "rows": CONTRAST_ROWS,
        },
        "image_budget_rows": [],
    }
    # Keep detailed image rows in the report for reviewers (derived again from actual files).
    for path in sorted(ASSETS.rglob("*")):
        if path.suffix.lower() in {".webp", ".png", ".jpg", ".jpeg"}:
            with Image.open(path) as im:
                report["image_budget_rows"].append({"file": rel(path), "format": im.format, "width": im.width, "height": im.height, "mode": im.mode, "bytes": path.stat().st_size})
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"status: {report['status']} ({report['summary']['passed']}/{report['summary']['total_checks']} checks)")
    for c in CHECKS:
        print(("PASS" if c["ok"] else "FAIL"), f"[{c['group']}] {c['name']} :: {c['detail']}")
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
