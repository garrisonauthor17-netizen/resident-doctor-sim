#!/usr/bin/env python3
"""Build docs/art/slice01-manifest.json with real byte sizes, dimensions and SHA-256.

Run from the repository root:
  python art-sources/slice-01/scripts/build_manifest.py
The manifest is deterministic for unchanged files (no wall-clock fields).
"""
from __future__ import annotations

import hashlib
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "docs/art/slice01-manifest.json"
DATE = "2026-12-26"
ART_LICENSE = "项目原创内容资产，随仓库按 LICENSE-CONTENT（CC BY-NC-SA 4.0）分发；署名《规培医生》项目贡献者。"
CODE_LICENSE = "仓库脚本按根目录 LICENSE（MIT）分发。"
AI_LICENSE = (
    "AI 生成插画：2026-12-26 由 Google Gemini API（模型 gemini-3-pro-image）生成；无参考图、无真人影像、无第三方商标或受版权角色。"
    "项目将其作为首切片原创视觉资产并按 LICENSE-CONTENT（CC BY-NC-SA 4.0）分发；生成服务条款可能随供应商变化，本项目不作排他性或法律担保。"
)

ICON_META = [
    ("back", "返回", "base"), ("forward", "前进", "base"), ("close", "关闭", "base"),
    ("menu", "菜单", "base"), ("search", "搜索", "base"), ("info", "说明", "base"),
    ("check", "确认", "base"), ("warning", "注意", "base"), ("error", "错误", "base"),
    ("clock", "时间", "base"), ("wait", "等待", "base"), ("pause", "暂停", "base"),
    ("sound-on", "声音开启", "base"), ("sound-off", "声音关闭", "base"), ("captions", "字幕", "base"),
    ("external-link", "外部链接", "base"), ("help", "帮助", "base"), ("document", "文书", "base"),
    ("edit", "编辑", "base"), ("chevron", "展开 / 收起", "base"),
    ("patient", "患者", "domain"), ("companion", "陪诊者", "domain"), ("nursing", "护理", "domain"),
    ("consult", "专科会诊", "domain"), ("dialogue", "医患对话", "domain"), ("result", "检查与结果", "domain"),
    ("handover", "交接", "domain"), ("shield", "隐私与授权", "domain"),
]

ROLE_META = [
    {
        "key": "primary-patient",
        "id": "A03a-role-primary-patient",
        "zh": "主患者",
        "en": "primary-patient",
        "stamp": "患",
        "source_svg": "art-sources/slice-01/scripts/generate_vectors.py",
        "design": "杏色纸底 + 折角菱形与斜短线 + 单独圆点/半身弧，右下「患」字索引签。四枚中纸色最暖，作为当前主患者的稳定锚点；无病种、病情或人格暗示。",
        "symbolism": "圆点与衣领折线只作为非人形几何标记；不表示疼痛、年龄或身份。",
    },
    {
        "key": "companion",
        "id": "A03b-role-companion",
        "zh": "陪诊者",
        "en": "companion",
        "stamp": "陪",
        "source_svg": "art-sources/slice-01/scripts/generate_vectors.py",
        "design": "浅蓝纸底 + 双弧叠影/陪伴曲线 + 三点 + 独立圆点，右下「陪」字索引签。表示陪同与沟通，不限定为亲属，不暗示性别或年龄。",
        "symbolism": "避免戒指、家庭相册、性别符号等可能限定关系的符号。",
    },
    {
        "key": "nurse",
        "id": "A03c-role-nurse",
        "zh": "护理",
        "en": "nurse",
        "stamp": "护",
        "source_svg": "art-sources/slice-01/scripts/generate_vectors.py",
        "design": "浅青绿纸底 + 心形与托举曲线 + 顶部索引短条与斜光，右下「护」字索引签；不使用女性化头像或护士帽，避免职业刻板印象。",
        "symbolism": "心形与托举曲线表达照护支持，不代表性别或具体操作。",
    },
    {
        "key": "senior",
        "id": "A03d-role-senior",
        "zh": "高年资 / 专科",
        "en": "senior",
        "stamp": "专",
        "source_svg": "art-sources/slice-01/scripts/generate_vectors.py",
        "design": "靛蓝纸底 + 双线外环、琥珀签点与斜线，右下「专」字索引签。提示可求助的专科/带教角色，不表示行政职级、权威或诊断裁决权。",
        "symbolism": "外环指可咨询的邻居节点，不指资历等级徽章；任何权限语义必须另有文字。",
    },
]


def file_info(rel: str, role: str, **extra) -> dict:
    path = ROOT / rel
    if not path.is_file():
        raise FileNotFoundError(rel)
    data = path.read_bytes()
    info = {"path": rel, "role": role, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    suffix = path.suffix.lower()
    if suffix in {".png", ".jpg", ".jpeg", ".webp"}:
        with Image.open(path) as im:
            info.update({"width": im.width, "height": im.height, "format": im.format, "mode": im.mode})
    elif suffix == ".svg":
        root = ET.fromstring(data)
        vb = root.attrib.get("viewBox", "")
        info["format"] = "SVG"
        if vb:
            _, _, vw, vh = [float(v) for v in vb.split()]
            info["viewBox"] = vb
            info["width"] = int(vw) if vw.is_integer() else vw
            info["height"] = int(vh) if vh.is_integer() else vh
    info.update(extra)
    return info


def webp_info(rel: str, role: str) -> dict:
    return file_info(rel, role)


def candidate_infos(slug: str) -> list[dict]:
    return [file_info(f"art-sources/slice-01/ai/raw/{slug}/slot-0{i}.jpg", f"AI 候选 {i}（保留供追溯）") for i in (1, 2, 3)]


def main() -> None:
    selection = json.loads((ROOT / "art-sources/slice-01/ai/selection.json").read_text(encoding="utf-8"))

    hero_web = [
        webp_info(f"src/assets/slice/illustrations/hero-title-{w}.webp", f"web-ready 带字标标题主视觉 {w}px 宽")
        for w in (2560, 1920, 1440, 1280)
    ]
    hero_bg = [
        webp_info(f"src/assets/slice/illustrations/hero-title-bg-{w}.webp", f"web-ready 无字标主视觉背景 {w}px 宽")
        for w in (2560, 1920)
    ]
    hero_render = [
        file_info("art-sources/slice-01/renders/hero-title-2560.jpg", "2560×1440 带字标母版（JPEG q95 4:4:4）"),
        file_info("art-sources/slice-01/renders/hero-title-bg-2560.jpg", "2560×1440 无字标母版（JPEG q95 4:4:4）"),
        file_info("art-sources/slice-01/renders/hero-title-overlay.svg", "标题排版与装饰线的可编辑栅格化源稿（正文已转曲）"),
        file_info("art-sources/slice-01/renders/hero-title-overlay.png", "标题排版透明栅格层"),
        file_info("art-sources/slice-01/renders/hero-title-contrast.json", "标题四组文字的逐像素对比度测量记录"),
    ]

    hero_asset = {
        "id": "A01-hero-title",
        "title": "标题页主视觉：最后一页交接纸",
        "category": "illustration-key-art",
        "origin": "AI",
        "ai_generated": True,
        "model": "gemini-3-pro-image",
        "generator_endpoint": selection["endpoint"],
        "date": DATE,
        "selected_raw": "art-sources/slice-01/ai/raw/hero-title/slot-03.jpg",
        "raw_candidates": candidate_infos("hero-title"),
        "prompt_file": "art-sources/slice-01/ai/prompts/hero-title.txt",
        "prompt_sha256": hashlib.sha256((ROOT / "art-sources/slice-01/ai/prompts/hero-title.txt").read_text(encoding="utf-8").strip().encode("utf-8")).hexdigest(),
        "generation_trace": "art-sources/slice-01/ai/traces/hero-title/slot-03.json",
        "selection": "slot-03（三选一；其余两张仅保留在 raw 备查）",
        "review": {
            "reviewer": "resident-art-dev（执行 Worker 的视觉审看，非独立人类美术终审）",
            "reviewed_on": DATE,
            "method": "逐张 read_image 目视 + 局部放大裁切复核 + 对比度测量 + 预览实机渲染目检",
            "verdict": "approved-for-slice01",
            "findings": [
                "选择理由：右侧俯视书桌、未合盖钢笔点在空白签字线上，呼应「最后一周，把名字签稳」；左侧约四成深墨青留白适合排版；不带任何可读文字。",
                "拒绝 slot-01：左侧几何块状伪影明显，听诊器裁切不连贯；拒绝 slot-02：俯视静物偏拥挤，左侧方块拼贴不够克制。",
                "安全审看：无真人/手/脸，无可读文字或数字；杯子、胸牌无标识；听诊器/文件夹为风格化简笔，不作为医学操作或器械教学参考。",
                "首轮合成后标题右缘压亮青色块，最低对比 3.26:1；加左侧 #0B202B 平滑阅读衬底后复测标题最低 7.05:1，眉题 9.44:1，副文案 14.83:1，英文副标 9.97:1。",
                "最终在 docs/art/preview.html（1440×810 展示）实机目检：文字锐利、留白与右侧主体平衡，无裁切错误。",
            ],
            "evidence_files": [
                "art-sources/slice-01/renders/review/hero-slot03-detail.png",
                "docs/art/previews/preview-desktop-1440-top.png",
            ],
        },
        "files": hero_web + hero_bg + hero_render,
        "postprocess": [
            "Pillow ImageOps.fit：2752×1536 原图中心裁切为 16:9，LANCZOS 缩至 2560×1440；不重绘、不局部重生成。",
            "左侧阅读衬底：叠加 #0B202B，x≤840 不透明度 48%，840→1240 平滑淡出至 0，x≥1240 保持原图；只压暗标题区。",
            "字标：Noto Serif SC 800 / Noto Sans SC 600 转曲排版；手写 R 图标 + 「规培医生」+ RESIDENT · FINAL WEEK + 眉题「急诊 · 最后一周」+ 副文案「最后一周，把名字签稳。」；可编辑转曲源稿在 renders/hero-title-overlay.svg。",
            "带字标版输出 2560/1920/1440/1280 WebP；无字标背景版输出 2560/1920 WebP；均从带阅读衬底的同一合成底图缩出。",
            "对照度按 WCAG 2.x 相对亮度对字形不透明像素下方背景取样（见 renders/hero-title-contrast.json），不把渐变衬底当作单一实色估算。",
        ],
        "license": AI_LICENSE,
        "integration": {
            "recommended_web": "src/assets/slice/illustrations/hero-title-1440.webp（4:3 网格常见 1342px 展示宽度足够）；大屏用 1920/2560。",
            "responsive": "srcset 1280w/1440w/1920w/2560w；16:9 容器，object-fit: cover。",
            "background_only": "hero-title-bg-1920.webp / 2560.webp，适合要在 DOM 内放可排版文字、字幕或模式切换按钮的标题页；文字仍须放左半区。",
            "text_safe_area": "左侧墨青阅读区；建议 DOM 文案起点约 x=6.5%、最大宽度 32%；不要把正文压到右侧暖桌、白纸或笔尖上。",
        },
    }

    scene_web = [
        webp_info(f"src/assets/slice/illustrations/ed-day-scene-{w}.webp", f"web-ready 白班急诊接待/分诊场景 {w}px 宽")
        for w in (2400, 1920, 1280)
    ]
    scene_asset = {
        "id": "A02-ed-day-scene",
        "title": "首切片急诊白班场景：日常秩序里的分诊入口",
        "category": "illustration-scene",
        "origin": "AI",
        "ai_generated": True,
        "model": "gemini-3-pro-image",
        "generator_endpoint": selection["endpoint"],
        "date": DATE,
        "selected_raw": "art-sources/slice-01/ai/raw/ed-day-scene/slot-01.jpg",
        "raw_candidates": candidate_infos("ed-day-scene"),
        "prompt_file": "art-sources/slice-01/ai/prompts/ed-day-scene.txt",
        "prompt_sha256": hashlib.sha256((ROOT / "art-sources/slice-01/ai/prompts/ed-day-scene.txt").read_text(encoding="utf-8").strip().encode("utf-8")).hexdigest(),
        "generation_trace": "art-sources/slice-01/ai/traces/ed-day-scene/slot-01.json",
        "selection": "slot-01（三选一；其余两张仅保留在 raw 备查）",
        "review": {
            "reviewer": "resident-art-dev（执行 Worker 的视觉审看，非独立人类美术终审）",
            "reviewed_on": DATE,
            "method": "逐张 read_image 目视 + 桌面局部放大裁切复核 + 预览实机 1342px/移动端缩放目检",
            "verdict": "approved-for-slice01",
            "findings": [
                "选择理由：弧形浅橡木接待台、留白排班格、青绿玻璃门框、候诊长凳与窗外晨光共同构成温暖但不失专业感的白班急诊入口；无人，空间本身传达秩序。",
                "拒绝 slot-02：更像安静办公室/诊室；拒绝 slot-03：平面标记过黑过重、气氛偏冷且行政化。",
                "安全审看：无真人/患者影像，无血腥、针具、监护仪波形、解剖图、药品或可读文字/数字/机构商标；墙上格板为留白装饰，桌上纸张无结构内容，时钟不表达具体时间。",
                "物件复核：弧形木台、皂液瓶、台灯、盆栽、叠放文书夹、玻璃滑门、长凳结构可辨；植物与纹理为风格化笔触；不作真实医疗机构、器械或感染控制参考。",
                "最终在 docs/art/preview.html 以 1342px 宽实机目检，边缘干净、色调和图标/头像协调，未重新生成或调色。",
            ],
            "evidence_files": [
                "art-sources/slice-01/renders/review/scene-slot01-desk-detail.png",
                "docs/art/previews/preview-desktop-1440-full.png",
            ],
        },
        "files": scene_web,
        "postprocess": [
            "Pillow ImageOps.fit：3168×1344 原图中心裁切为 5:2（高 1320 再轻微重采样），LANCZOS 出 2400×960 母版，不重绘/不调色。",
            "从 2400×960 母版 LANCZOS 缩出 1920×768、1280×512；WebP 质量 88 / 85 / 83（method=6）。",
            "预览页以 5:2 横幅展示，无文字内嵌。",
        ],
        "license": AI_LICENSE,
        "integration": {
            "recommended_web": "src/assets/slice/illustrations/ed-day-scene-1920.webp（工作台宽幅或章节页约 1342px 展示）；手机端用 1280 或 1920 裁切。",
            "responsive": "srcset 1280w/1920w/2400w；5:2 容器，object-position 建议 50% 48%（保留台面与门头）。",
            "usage_note": "只作环境/章节氛围插画，不承载诊断、分诊级别或流程状态；状态提示请用文字 + 图标 + 语义色。",
            "crop_mobile": "窄屏若必须保持横幅，可用 aspect-ratio: 5/3; object-fit: cover; object-position: 42% 50%，焦点仍落在接待台与诊所入口，不裁掉台面文书。",
        },
    }

    role_assets = []
    for meta in ROLE_META:
        key = meta["key"]
        files = [
            webp_info(f"src/assets/slice/avatars/role-{key}-{size}.webp", f"web-ready 透明纸徽章 {size}px")
            for size in (256, 96, 64)
        ] + [
            file_info(f"src/assets/slice/avatars/role-{key}.svg", "原创矢量源稿（256 栅格）"),
            file_info(f"art-sources/slice-01/renders/avatars/role-{key}.png", "256×256 透明栅格母版"),
        ]
        role_assets.append({
            "id": meta["id"],
            "title": f"抽象角色纸徽章：{meta['zh']}",
            "category": "avatar-symbol",
            "origin": "original",
            "ai_generated": False,
            "model": None,
            "date": DATE,
            "design_brief": meta["design"],
            "symbolism": meta["symbolism"],
            "role_key": meta["en"],
            "visible_label": meta["stamp"],
            "full_label": meta["zh"],
            "source_script": meta["source_svg"],
            "prompt_or_design_summary": "纯几何半身弧 + 无五官独立圆点 + 角色字签；不使用真人脸、性别、年龄、肤色、族裔、病容或职业刻板符号。",
            "review": {
                "reviewer": "resident-art-dev",
                "reviewed_on": DATE,
                "method": "四枚 256px/64px 透明图目检 + 桌面/移动预览实机目检",
                "verdict": "approved-for-slice01",
                "findings": ["几何轮廓与配色区分清楚；四枚在浅色和夜间深底上都可辨；角标字在 64px 下仍可辨字形，角色名始终由 UI 可见文字另行标注。"],
            },
            "files": files,
            "postprocess": [
                "generate_vectors.py 以固定坐标生成 256×256 SVG；纸徽章保持不随主题翻转的纸色，夜间仅作为小面积索引。",
                "Pillow 将 SVG 栅格为 4× 透明 PNG 再 LANCZOS 缩到 256/96/64，WebP quality 90（alpha_quality 95, method 6）。",
            ],
            "license": ART_LICENSE,
            "integration": {
                "recommended_web": f"src/assets/slice/avatars/role-{key}-96.webp 或 -64.webp；透明背景，可放在任何主题表面。",
                "alt_text": f"抽象纸徽章（{meta['zh']}），不作为真实人像",
                "accessibility": f"角色名称始终另见可见文字「{meta['zh']}」；纯装饰使用 alt=\"\"，表达角色身份时 alt 写明「{meta['zh']}徽章」。不要仅凭颜色/图形传达角色权限或情绪。",
                "fallback": f"src/assets/slice/avatars/role-{key}.svg",
            },
        })

    icon_files = [
        file_info(f"src/assets/slice/icons/{name}.svg", f"原创 SVG 图标：{zh}（{group}）", viewBox="0 0 24 24", grid=24, stroke=1.8, color="currentColor")
        for name, zh, group in ICON_META
    ]
    icon_asset = {
        "id": "A04-icon-set",
        "title": "28 枚原创线性 SVG 图标：通用基础 20 + 临床工作台 8",
        "category": "icon-set",
        "origin": "original",
        "ai_generated": False,
        "model": None,
        "date": DATE,
        "source_script": "art-sources/slice-01/scripts/generate_vectors.py",
        "prompt_or_design_summary": "24×24 栅格、1.8 描边、圆端圆角、空心几何；全部 stroke=currentColor；不使用红十字符号、听诊器或女性化护士帽作职业图标；临床组包含患者/陪诊者/护理/会诊/对话/检查结果/交接/隐私授权。",
        "review": {
            "reviewer": "resident-art-dev",
            "reviewed_on": DATE,
            "method": "28 枚逐名结构与 currentColor 自动校验；docs/art/preview.html 在日间表面、浅琥珀领域底与夜间深底上实机目检；Edge 报告 28/28 图标有 title、无破图。",
            "verdict": "approved-for-slice01",
            "findings": ["日间默认图标 28px 展示线重均匀；夜间测试 8 枚用亮青 #68D8C4 正常继承；全部仅用描边/少量实心圆点且标题内嵌。"],
        },
        "spec": {
            "grid": "24×24 user units",
            "strokeWidth": 1.8,
            "linecap": "round",
            "linejoin": "round",
            "color": "currentColor",
            "defaultCssSize": "28px（预览展示）；设计基准 24px；紧凑行内 20px；章节标题 32px",
            "touchTarget": "纯图标按钮须由 UI 保证至少 44×44 CSS px 命中区与 aria-label",
        },
        "icons": [
            {"name": name, "label_zh": zh, "group": group, "path": f"src/assets/slice/icons/{name}.svg"}
            for name, zh, group in ICON_META
        ],
        "files": icon_files,
        "license": ART_LICENSE,
        "integration": {
            "vite_raw_inline": "import patient from './icons/patient.svg?raw'; 用 <span className=\"rd-icon\" aria-hidden=\"true\" dangerouslySetInnerHTML={{__html: patient}} /> 或由 UI 层统一封装；图标内已有 <title>，装饰场景外层 aria-hidden 即可。",
            "svg_sprite_alternative": "若不使用 ?raw，可把 28 个 SVG 作为静态 SVG 文件经 <img> 引用，但那样不能继承 currentColor；需要换色时请用 mask-image 或内联方案。",
            "css_size": ".rd-icon { display:inline-flex; width:24px; height:24px; color:inherit; flex:none; } .rd-icon > svg { width:100%; height:100%; display:block; }",
            "naming": "文件名与 icons[].name 一致；group=base 用于通用操作，group=domain 用于急诊工作台语义。",
        },
    }

    decor_files = [
        file_info("src/assets/slice/decor/paper-grain-512.webp", "无缝透明纸纹 WebP 小片（512×512 RGBA）"),
        file_info("src/assets/slice/decor/divider-ruled.svg", "交接纸分隔线（currentColor）"),
        file_info("src/assets/slice/decor/tape-index.svg", "索引纸胶带（currentColor，内嵌中文占位「待核对」）"),
        file_info("src/assets/slice/decor/corner-fold.svg", "纸页折角（currentColor）"),
        file_info("art-sources/slice-01/renders/decor/paper-grain-512.png", "纸纹无损透明母版（512×512 RGBA）"),
    ]
    decor_asset = {
        "id": "A08-paper-decor",
        "title": "A08 纸感/工作台四件套",
        "category": "decor-primitives",
        "origin": "original",
        "ai_generated": False,
        "model": None,
        "date": DATE,
        "source_script": "art-sources/slice-01/scripts/generate_decor.py",
        "prompt_or_design_summary": "以代码原创生成：暖白纸屑 + 冷墨纤维的无缝透明纸纹；手账式长细线 + 粗短线 + 圆点分隔；撕边索引胶带；折角纸页符号。全部继承 currentColor（纸纹为中性透明位图）。",
        "review": {
            "reviewer": "resident-art-dev",
            "reviewed_on": DATE,
            "method": "母版及预览页 1440/390 实机目检；纸纹在 512 母版基础上由 96 网格噪声上采 + 260 根纤维生成，WebP 45/alpha 40 压到 134,058 bytes（首版 405,632 bytes 高熵噪声已弃用）。",
            "verdict": "approved-for-slice01",
            "findings": ["纸纹按 tokens 以 5.5%/6%/4.5% 叠在纸面，不遮挡正文；预览实机三主题卡片上颗粒细腻。分隔线、胶带、折角在不同主题中随 currentColor 正常换色。"],
            "design_note": "胶带示例内嵌「待核对」仅在装饰 SVG 的标题/示例层使用；业务文字如需动态变化应由 UI 用 HTML 叠字，不要改 SVG 源或用作固定状态语义。",
        },
        "files": decor_files,
        "license": ART_LICENSE,
        "integration": {
            "paper_grain": "组件伪元素或背景叠加 decor/paper-grain-512.webp，background-size:256px; opacity:var(--rd-paper-grain-opacity); mix-blend-mode:var(--rd-paper-grain-blend)。日/夜/评语三主题的 opacity/blend 已内置 tokens。纹路仅是装饰层，必须 pointer-events:none，不可承载信息；可提供低刺激关闭开关（grain-opacity→0）。",
            "svg_inline": "divider-ruled / tape-index / corner-fold 以 ?raw 内联，颜色跟随 color；divider 的 stroke-opacity 和 tape 的 fill-opacity 由源稿控制。",
            "limits": "每屏索引胶带/折角各不超过 2 处；不要用作正文背景色块或大面积斑驳滤镜。",
        },
    }

    brand_files = [
        file_info("src/assets/slice/brand/logo-horizontal.svg", "暖底日间横版字标（Noto Serif SC 800 + Noto Sans SC 600，转曲路径）"),
        file_info("src/assets/slice/brand/logo-horizontal-reversed.svg", "深墨底反白横版字标"),
        file_info("src/assets/slice/brand/logo-horizontal-mono.svg", "单色 currentColor 横版字标（仅用于稳定纯色底）"),
        file_info("src/assets/slice/brand/logo-stacked.svg", "暖底竖版字标"),
        file_info("src/assets/slice/brand/logo-stacked-reversed.svg", "深墨底反白竖版字标"),
        file_info("src/assets/slice/brand/logo-stacked-mono.svg", "单色 currentColor 竖版字标"),
        file_info("src/assets/slice/brand/mark.svg", "主符号/App 图标（折角交接纸 + 手写 R + 琥珀索引签）"),
        file_info("src/assets/slice/brand/mark-mono.svg", "单色 currentColor 主符号"),
        file_info("src/assets/slice/brand/favicon.svg", "矢量 favicon 源稿"),
        file_info("src/assets/slice/brand/favicon-32.png", "32×32 favicon 导出"),
        file_info("src/assets/slice/brand/favicon-64.png", "64×64 favicon/快捷方式导出"),
        file_info("src/assets/slice/brand/favicon-512.png", "512×512 应用图标/社交分享导出"),
        file_info("src/assets/slice/brand/mark-128.png", "128×128 主符号透明导出"),
        file_info("art-sources/slice-01/renders/brand-horizontal-day.png", "字标横版暖底 QA 渲染"),
        file_info("art-sources/slice-01/renders/brand-horizontal-night.png", "字标横版夜间反白 QA 渲染"),
        file_info("art-sources/slice-01/renders/brand-stacked-day.png", "字标竖版暖底 QA 渲染"),
    ]
    brand_asset = {
        "id": "brand-identity",
        "title": "原创品牌符号与中英文字标",
        "category": "brand-identity",
        "origin": "original",
        "ai_generated": False,
        "model": None,
        "date": DATE,
        "source_script": "art-sources/slice-01/scripts/generate_brand.py",
        "prompt_or_design_summary": "原创符号：青绿圆角方章内一张折角交接纸，手写墨青 R 与侧边琥珀索引签，呼应「规培医生 / Resident / 最后一页签字」。字标「规培医生」用 Noto Serif SC 800 转曲，英文副标 RESIDENT · FINAL WEEK 用 Noto Sans SC 600 转曲，几何竖线/短横为原创排版。",
        "asset_origin": {
            "symbol_and_layout": "原创几何与代码排版（resident-art-dev，2026-12-26）",
            "type_glyphs": "Noto Serif SC 800（思源宋体同源）与 Noto Sans SC 600 的字形轮廓；由 generate_brand.py 经 fontTools 读取字体并转曲。",
            "font_license": "Noto 字体采用 SIL Open Font License 1.1；允许用于商标/图形及转曲嵌入。仓内不分发字体二进制文件；仅嵌入字形轮廓。重生成脚本需要本机安装对应 Noto 字体，缺字体时不会在运行时报错，因为成品 SVG 已完成转曲。",
        },
        "review": {
            "reviewer": "resident-art-dev",
            "reviewed_on": DATE,
            "method": "暖底/夜间反白横竖版栅格图逐张目检 + 预览页日间横版/反白横版/单色符号实机目检 + 结构校验",
            "verdict": "approved-for-slice01",
            "findings": [
                "主字标 4 字轮廓完整，无缺字或豆腐块；RESIDENT · FINAL WEEK 字距清爽。",
                "手写 R 与折角纸、琥珀签形成唯一识别点；非任何真实医院、软件或药品商标；不含红十字。",
                "反白版只在墨青/深墨稳定底使用，不压亮纸或照片；单色版用于资源受限/单色印。",
            ],
        },
        "files": brand_files,
        "license": "项目原创字标与符号随仓库按 LICENSE-CONTENT（CC BY-NC-SA 4.0）分发；Noto 字形轮廓源自 SIL OFL 1.1 字体，字体本身不随包分发；脚本按 MIT。",
        "usage": {
            "horizontal_min_width": "360 CSS px；窄于此改用符号 + 实时 HTML 文字「规培医生」，不要继续缩小字标。",
            "stacked": "对称、居中场景；宽度 ≥ 200px 更佳，不拉伸/不加描边。",
            "reversed": "仅用于稳定深墨底，不压 AI 插画高光、纸张或纹理。",
            "mark": "符号独立使用 ≥32px；16–31px 仅用 favicon/无字标小尺寸。",
            "clearspace": "四周留出至少一个「R」竖笔高度的 1/2；不要改色、加阴影、倾斜、裁切或另加机构商标。",
        },
    }

    tokens_asset = {
        "id": "design-tokens",
        "title": "A 档极简临床工作台主题 tokens（白班 / 夜间 / 叙评）",
        "category": "stylesheet-tokens",
        "origin": "original",
        "ai_generated": False,
        "model": None,
        "date": DATE,
        "source_file": "src/assets/slice/tokens/slice01.css",
        "prompt_or_design_summary": "纯 CSS 自定义属性，不写 reset、不选中元素、不强制布局；默认 :root 与 [data-rd-theme=\"day\"] 为白班，[data-rd-theme=\"night\"] 深夜急诊，[data-rd-theme=\"review\"] 叙评；包含颜色、字体栈、字重/字号 ramp、4px spacing、圆角、边框、焦点、motion、z-index、纸纹与 backdrop。",
        "files": [file_info("src/assets/slice/tokens/slice01.css", "可选的 --rd-* CSS custom properties；项目自有无外部依赖")],
        "license": CODE_LICENSE,
        "integration": {
            "import": "由 UI 层在应用入口或对应样式里引入；例如在 src/main.tsx 写 `import './assets/slice/tokens/slice01.css';`，在 src/ui/slice/*.css 写 `@import '../../assets/slice/tokens/slice01.css';`（按导入文件位置调整相对路径）或配 Vite alias。不要直接改此文件，要改 tokens 请在本分支或后续美术 PR 提。",
            "theme_scope": "在 <html data-rd-theme=\"day\"> 或任意容器 data-rd-theme=\"night\"/\"review\" 上启用；tokens 可继承，所以夜间卡片可嵌入日间页。",
            "motion": "系统 prefers-reduced-motion 或 [data-rd-motion=\"reduced\"] 会把过渡压至 1ms；组件仍须自行移除 translate/scale 位移。",
        },
    }

    documents = [
        {"path": "docs/art/README.md", "role": "首包索引、交付清单与整合说明"},
        {"path": "docs/art/style-guide.md", "role": "视觉规范、色板/字体/图标/纸感/可访问性/AI来源与用法"},
        {"path": "docs/art/preview.html", "role": "离线自包含预览样张（引用 tokens 与 web-ready 资产）"},
        {"path": "docs/art/previews/preview-desktop-1440-top.png", "role": "1440×900 首屏预览截图"},
        {"path": "docs/art/previews/preview-desktop-1440-full.png", "role": "桌面完整预览长图（1440px 宽）"},
        {"path": "docs/art/previews/preview-mobile-390-full.png", "role": "移动端完整预览长图（390px 宽）"},
        {"path": "docs/art/previews/render-report.json", "role": "Edge CDP 渲染烟测报告（无破图/横向溢出/异常）"},
        {"path": "docs/art/slice01-manifest.json", "role": "本清单（资产、来源、模型、提示词、日期、许可与后处理）"},
        {"path": "docs/art/validation-report.json", "role": "自动校验结果（图片尺寸/体积、SVG 结构、对比度、预览烟测）"},
    ]

    manifest = {
        "schema": "resident-doctor.slice01-art-manifest/v1",
        "project": "《规培医生》",
        "slice": "slice-01",
        "version": "1.0.0",
        "date": DATE,
        "branch": "feat/art-slice-01",
        "owner": "resident-art-dev（Art / Visual Worker）",
        "direction": "A 档「极简临床工作台」：纸感病历夹 + 现代医疗工作台；冷色白班与深夜急诊光线对比；原创无外包。",
        "license_summary": {
            "code": "脚本与 tokens CSS：根目录 LICENSE（MIT）",
            "original_artwork_and_docs": "原创字标/图标/纸徽章/纸感四件套/规范文档：根目录 LICENSE-CONTENT（CC BY-NC-SA 4.0），署名《规培医生》项目贡献者。",
            "ai_illustrations": AI_LICENSE,
            "fonts": "运行时不加载、不分发任何字体二进制；字体栈为系统/OFL 后备。字标 SVG 已把 Noto Serif SC 800 + Noto Sans SC 600 字形转曲嵌入，Noto 字体按 SIL OFL 1.1，无付费字体。",
            "third_party_assets": "Web-ready 资产中无第三方照片、真实患者影像、医院商标、版权角色、库存图标或付费素材；生成脚本使用的 numpy/Pillow/fontTools 等未在仓内再分发，见 README。",
        },
        "ai_generation_log": {
            "date": DATE,
            "provider": "Google Gemini API (Generative Language API)",
            "endpoint": selection["endpoint"],
            "model": "gemini-3-pro-image",
            "secrets_policy": "密钥仅从本机既有环境只读使用；未写入仓库、trace、日志、报告或回复。",
            "generation_config": selection["generation_config"],
            "outputs": [
                {"slug": "hero-title", "slots": 3, "selected_slot": 3, "prompt_file": "art-sources/slice-01/ai/prompts/hero-title.txt"},
                {"slug": "ed-day-scene", "slots": 3, "selected_slot": 1, "prompt_file": "art-sources/slice-01/ai/prompts/ed-day-scene.txt"},
            ],
            "selection_record": "art-sources/slice-01/ai/selection.json",
            "trace_directory": "art-sources/slice-01/ai/traces/",
            "raw_directory": "art-sources/slice-01/ai/raw/",
            "review_note": "6 张候选均已逐张目检登记；选中的 2 张派生为 web-ready 多尺寸 WebP，其余 4 张仅作原始候选保留、不被任何网页或预览引用。",
        },
        "assets": [hero_asset, scene_asset, *role_assets, icon_asset, decor_asset, brand_asset, tokens_asset],
        "source_scripts": [
            {"path": "art-sources/slice-01/scripts/generate_ai.mjs", "role": "只读本机配置调用 Gemini 生图，保存 3 候选、提示词摘要与脱敏 trace"},
            {"path": "art-sources/slice-01/scripts/generate_brand.py", "role": "品牌几何、字体转曲、字标/图标栅格导出"},
            {"path": "art-sources/slice-01/scripts/generate_vectors.py", "role": "28 图标 + 4 纸徽章 SVG 与透明栅格导出"},
            {"path": "art-sources/slice-01/scripts/generate_decor.py", "role": "A08 纸纹母版与 3 个 currentColor SVG"},
            {"path": "art-sources/slice-01/scripts/compose_illustrations.py", "role": "AI 选图裁切/缩放/阅读衬底/标题合成、对比度测量、导出报告"},
            {"path": "art-sources/slice-01/scripts/preview_template.html", "role": "预览样张模板（占位符内联 SVG）"},
            {"path": "art-sources/slice-01/scripts/build_preview.py", "role": "将模板构建为 docs/art/preview.html"},
            {"path": "art-sources/slice-01/scripts/render_preview.mjs", "role": "无 npm 依赖的 Edge CDP 截图与 DOM 烟测"},
            {"path": "art-sources/slice-01/scripts/build_manifest.py", "role": "从实际文件生成带 SHA-256/尺寸的本清单"},
            {"path": "art-sources/slice-01/scripts/validate_assets.py", "role": "结构/尺寸/体积/SVG/对比度/预览/清单校验并写 validation-report.json"},
        ],
        "documents": documents,
        "deferred": [
            {"item": "四种状态情境插画", "reason": "调研 A09；本轮范围为最小首包，优先保证标题/白班主场景/头像/图标整体质量，状态表达暂由 tokens + 图标 + 文字承载。"},
            {"item": "1600×520 教育横幅", "reason": "调研 A10；等待 EducationView 纳入首切片且叙事/医学文案定稿后再出图，避免图先于内容返工。"},
            {"item": "夜间急诊、真实人物立绘、动态 CG", "reason": "A 档明确不做大量立绘与动态 CG；夜间暂以 tokens、图标 currentColor、头像小纸徽章与组件主题表达。"},
            {"item": "更多角色/科室头像", "reason": "首包仅 4 枚核心角色抽象标识；新增角色须沿用同一几何语言，不复用真实脸或刻板符号。"},
            {"item": "独立人类美术终审 / 法务确认", "reason": "本轮视觉审看由执行 Worker 目检记录；正式对外发布前建议由项目方人类美术/负责人确认 AI 生成条款与品牌审看。"},
        ],
        "counts": {
            "web_ready_raster_files": sum(1 for a in [hero_asset, scene_asset, *role_assets, icon_asset, decor_asset, brand_asset] for f in a["files"] if f["path"].startswith("src/assets/slice/") and f.get("format") in {"PNG", "JPEG", "WEBP"}),
            "web_ready_svg_icons": len(icon_files),
            "web_ready_svg_avatars": len(role_assets),
            "web_ready_svg_brand_and_decor": 9 + 3,
            "abstract_role_avatars": len(role_assets),
            "ai_selected_illustrations": 2,
            "ai_reviewed_candidates": 6,
        },
    }

    # Fail loudly if any nested reference is stale.
    def walk_refs(obj):
        if isinstance(obj, dict):
            for key, value in obj.items():
                if key in {"path", "files", "evidence_files", "selected_raw", "prompt_file", "generation_trace", "source_file", "source_script", "selection_record", "trace_directory", "raw_directory"} or key.endswith("_file"):
                    refs = value if isinstance(value, list) else [value]
                    if key == "files" and refs and isinstance(refs[0], dict):
                        refs = [r["path"] for r in refs]
                    for ref in refs:
                        if isinstance(ref, str) and (ref.startswith("src/") or ref.startswith("docs/") or ref.startswith("art-sources/")) and ref not in {"docs/art/validation-report.json", "docs/art/slice01-manifest.json"}:
                            if not (ROOT / ref).exists():
                                raise FileNotFoundError(f"Manifest reference missing: {key} -> {ref}")
                else:
                    walk_refs(value)
        elif isinstance(obj, list):
            for value in obj:
                walk_refs(value)

    walk_refs(manifest)
    OUT.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"manifest: {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes), assets={len(manifest['assets'])}, icons={len(icon_files)}, roles={len(role_assets)}")


if __name__ == "__main__":
    main()
