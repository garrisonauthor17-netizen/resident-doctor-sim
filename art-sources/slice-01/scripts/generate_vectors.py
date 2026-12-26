#!/usr/bin/env python3
"""Generate the original, dependency-free slice-01 vector set.

Outputs:
  src/assets/slice/icons/*.svg    28 icons on a 24 px grid, currentColor only
  src/assets/slice/avatars/*.svg   4 abstract role badges on a 256 px grid

All geometry and colour decisions in this file are original work for
《规培医生》. No third-party icon packs, photographs, faces or hospital marks
are used. Run from the repository root:

  python art-sources/slice-01/scripts/generate_vectors.py
"""
from __future__ import annotations

from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
ICON_DIR = ROOT / "src/assets/slice/icons"
AVATAR_DIR = ROOT / "src/assets/slice/avatars"


def icon_doc(title: str, body: str) -> str:
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" '
        'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" '
        'stroke-linejoin="round" role="img" aria-label="' + escape(title) + '">\n'
        "  <title>" + escape(title) + "</title>\n"
        + "\n".join("  " + line for line in body.strip().splitlines())
        + "\n</svg>\n"
    )


# name -> (accessible Chinese title, purpose, geometry)
ICONS: dict[str, tuple[str, str, str]] = {
    # ---- 20 foundations -------------------------------------------------
    "back": (
        "返回",
        "返回上一层；不表示取消或放弃已填内容",
        '<path d="M19 12H5"/>\n<path d="m11 6-6 6 6 6"/>',
    ),
    "forward": (
        "前进",
        "下一步、继续；仅在流程允许前进时启用",
        '<path d="M5 12h14"/>\n<path d="m13 6 6 6-6 6"/>',
    ),
    "close": (
        "关闭",
        "关闭面板或对话框，不自动等同放弃保存",
        '<path d="m6 6 12 12M18 6 6 18"/>',
    ),
    "menu": (
        "菜单",
        "打开导航菜单",
        '<path d="M4 7h16M4 12h16M4 17h16"/>',
    ),
    "search": (
        "搜索",
        "查找条目、记录或帮助主题",
        '<circle cx="10.8" cy="10.8" r="6.2"/>\n<path d="m15.4 15.4 4.2 4.2"/>',
    ),
    "info": (
        "说明",
        "非阻断说明、名词解释、补充信息",
        '<circle cx="12" cy="12" r="8.5"/>\n<path d="M12 11.2v5.2"/>\n'
        '<circle cx="12" cy="7.8" r="1.05" fill="currentColor" stroke="none"/>',
    ),
    "check": (
        "确认",
        "完成确认、已读回执、正向完成态；必须与文字标签同用",
        '<circle cx="12" cy="12" r="8.5"/>\n<path d="m8.1 12.3 2.8 2.9 5.2-5.8"/>',
    ),
    "warning": (
        "注意",
        "需留意但不阻断的提示；颜色之外必须有标题与正文",
        '<path d="M12 4.1 20.9 19.3c.35.6-.08 1.3-.77 1.3H3.87c-.69 0-1.12-.7-.77-1.3L12 4.1Z"/>\n'
        '<path d="M12 9.4v4.6"/>\n'
        '<circle cx="12" cy="17.1" r="1.05" fill="currentColor" stroke="none"/>',
    ),
    "error": (
        "错误",
        "输入无效、操作未完成或必须处理的阻断错误",
        '<circle cx="12" cy="12" r="8.5"/>\n<path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6"/>',
    ),
    "clock": (
        "时间",
        "班次、时间戳、计时入口；不代替可读的日期时间文本",
        '<circle cx="12" cy="12" r="8.5"/>\n<path d="M12 7.3V12l3.5 2.1"/>',
    ),
    "wait": (
        "等待",
        "正在等待、冷却中、稍后继续；表示等待而非死亡或失败",
        '<path d="M6.5 3.7h11M6.5 20.3h11M8 3.7c0 4.3 2.1 5.8 4 8.3-1.9 2.5-4 4-4 8.3M16 3.7c0 4.3-2.1 5.8-4 8.3 1.9 2.5 4 4 4 8.3"/>\n'
        '<path d="M10.1 17.4h3.8"/>',
    ),
    "pause": (
        "暂停",
        "暂停音频或计时；不是停止或取消操作",
        '<rect x="6.7" y="5.2" width="3.5" height="13.6" rx="1.5" fill="currentColor" stroke="none"/>\n'
        '<rect x="13.8" y="5.2" width="3.5" height="13.6" rx="1.5" fill="currentColor" stroke="none"/>',
    ),
    "sound-on": (
        "声音开启",
        "朗读或环境声已开启；按钮旁显示当前状态文字",
        '<path d="M3.8 9.6h4L12 6.1v11.8l-4.2-3.5h-4a.6.6 0 0 1-.6-.6v-3.6a.6.6 0 0 1 .6-.6Z"/>\n'
        '<path d="M15.3 9.1c1.5 1.6 1.5 4.2 0 5.8M18.1 6.6c3 3 3 7.8 0 10.8"/>',
    ),
    "sound-off": (
        "声音关闭",
        "朗读或环境声已关闭；保留同等面积，不靠斜线颜色区分",
        '<path d="M3.8 9.6h4L12 6.1v11.8l-4.2-3.5h-4a.6.6 0 0 1-.6-.6v-3.6a.6.6 0 0 1 .6-.6Z"/>\n'
        '<path d="m15.5 9.5 4.5 4.5M20 9.5l-4.5 4.5"/>',
    ),
    "captions": (
        "字幕",
        "对话字幕与文字记录开关；与声音图标相邻但不合二为一",
        '<rect x="3.2" y="5" width="17.6" height="14" rx="3"/>\n'
        '<path d="M7.2 10h3.3M12.9 10h3.9M7.2 14h7.2"/>\n'
        '<circle cx="17.2" cy="14" r=".95" fill="currentColor" stroke="none"/>',
    ),
    "external-link": (
        "外部链接",
        "将离开当前流程、跳到外部参考；应同时有可见说明",
        '<path d="M13 5h6v6M19 5l-8.2 8.2"/>\n'
        '<path d="M10.5 6H6.8A1.8 1.8 0 0 0 5 7.8v9.4A1.8 1.8 0 0 0 6.8 19h9.4a1.8 1.8 0 0 0 1.8-1.8V13.5"/>',
    ),
    "help": (
        "帮助",
        "打开帮助、操作说明；不标记临床决策对错",
        '<circle cx="12" cy="12" r="8.5"/>\n'
        '<path d="M9.3 9.4c.1-1.5 1.1-2.6 2.7-2.6 1.6 0 2.8 1 2.8 2.5 0 2.1-2.8 2.3-2.8 4.5"/>\n'
        '<circle cx="12" cy="16.9" r="1.05" fill="currentColor" stroke="none"/>',
    ),
    "document": (
        "文书",
        "病历夹里的文书、说明页或记录条目；图形本身不是医疗记录",
        '<path d="M6.5 3.8h7.3l4.7 4.7v10.7c0 .55-.45 1-1 1h-11c-.55 0-1-.45-1-1V4.8c0-.55.45-1 1-1Z"/>\n'
        '<path d="M13.8 3.8v4.7h4.7M8.5 12.5h7M8.5 16h5"/>',
    ),
    "edit": (
        "编辑",
        "进入编辑或补充记录；保存动作另用“确认/保存”文字按钮",
        '<path d="m4.8 19.2 1.2-4.5L15.8 4.9c.9-.9 1.8-.9 2.7 0l.6.6c.9.9.9 1.8 0 2.7L9.3 18 4.8 19.2Z"/>\n'
        '<path d="m14.2 6.5 3.3 3.3M5.5 20.8h13"/>',
    ),
    "chevron": (
        "展开或收起",
        "折叠区与下拉菜单的指示；展开向上/下，收起由 CSS 旋转 180°（见 aliases）",
        '<path d="m6 9 6 6 6-6"/>',
    ),
    # ---- 8 domain icons -------------------------------------------------
    "patient": (
        "患者",
        "患者角色入口或当前患者会话；抽象单圆头与肩弧，不含五官、年龄或性别",
        '<circle cx="12" cy="8" r="3.7"/>\n'
        '<path d="M4.9 19.8c.5-3.9 3.3-6 7.1-6s6.6 2.1 7.1 6"/>',
    ),
    "companion": (
        "陪诊者",
        "陪同者或家属支持角色；双人弧线叠影表示陪伴，不代表授权范围",
        '<circle cx="9" cy="8.8" r="3.2"/>\n'
        '<path d="M3.8 19c.4-3.2 2.4-4.9 5.2-4.9s4.8 1.7 5.2 4.9"/>\n'
        '<path d="M14.8 5.9c1.8.1 3 1.4 3 3.2 0 1.4-.9 2.6-2.2 3"/>\n'
        '<path d="M16.3 14.2c2.3.5 3.8 2.1 4 4.8"/>',
    ),
    "nursing": (
        "护理",
        "护理同事、护理支持与照护；心形落在托举曲线上，不使用性别化人物或护理帽刻板符号",
        '<path d="M12 13.4C10.7 12.2 5.3 9.3 5.9 6.6 6.3 4.9 8.2 4.4 9.6 5.5L12 7.4l2.4-1.9c1.4-1.1 3.3-.6 3.7 1.1.6 2.7-4.8 5.6-6.1 6.8Z"/>\n'
        '<path d="M3.4 16.3c2.9.1 5.2 1.1 8.6 2.8 2.5-.9 5.1-1.8 8.4-2.2"/>',
    ),
    "consult": (
        "专科会诊",
        "向高年资/专科同事求助或发起会诊的入口；不表示诊断结论",
        '<circle cx="8.6" cy="8.4" r="3.2"/>\n'
        '<path d="M3.4 19c.4-3.5 2.3-5.3 5.2-5.3 1.5 0 2.8.4 3.8 1.2"/>\n'
        '<path d="M14.4 5.6h5.2c.9 0 1.6.7 1.6 1.6v4.2c0 .9-.7 1.6-1.6 1.6h-1.2v2.4l-2.8-2.4h-1.2c-.9 0-1.6-.7-1.6-1.6V7.2c0-.9.7-1.6 1.6-1.6Z"/>\n'
        '<circle cx="15.4" cy="9.5" r=".8" fill="currentColor" stroke="none"/>\n'
        '<circle cx="17.1" cy="9.5" r=".8" fill="currentColor" stroke="none"/>\n'
        '<circle cx="18.8" cy="9.5" r=".8" fill="currentColor" stroke="none"/>',
    ),
    "dialogue": (
        "医患对话",
        "对话、询问与核对；两枚错位气泡表示双向交流，不是单向告知",
        '<path d="M4.2 4.6h7.6c1.1 0 2 .9 2 2v4.4c0 1.1-.9 2-2 2H8.4l-3 2.5v-2.5H4.2c-1.1 0-2-.9-2-2V6.6c0-1.1.9-2 2-2Z"/>\n'
        '<path d="M5.4 7.6h6.2M5.4 10.4h4.2"/>\n'
        '<path d="M17.9 11.9h2.2c1.05 0 1.9.85 1.9 1.9v2.8c0 1.05-.85 1.9-1.9 1.9h-.2l-2.3 2.1V18.5c-1.05 0-1.9-.85-1.9-1.9v-2.8c0-1.05.85-1.9 1.9-1.9Z"/>\n'
        '<circle cx="17.5" cy="15.2" r=".85" fill="currentColor" stroke="none"/>\n'
        '<circle cx="18.9" cy="15.2" r=".85" fill="currentColor" stroke="none"/>\n'
        '<circle cx="20.3" cy="15.2" r=".85" fill="currentColor" stroke="none"/>',
    ),
    "result": (
        "检查与结果",
        "检查安排与结果回看；夹板内勾选表示条目已读，不等于医学正常/异常判断",
        '<path d="M9 4.2H7.5c-1.1 0-2 .9-2 2v12.4c0 1 .9 1.8 2 1.8h9c1.1 0 2-.8 2-1.8V6.2c0-1.1-.9-2-2-2H15"/>\n'
        '<rect x="8.8" y="2.8" width="6.4" height="3.2" rx="1.5"/>\n'
        '<path d="m8.7 13.8 2.3 2.2 4.4-4.8"/>',
    ),
    "handover": (
        "交接",
        "班次交接、任务转交；双向箭头表示交出与接收都必须确认",
        '<path d="M4.5 9.2h14.3M15.2 5.6l3.6 3.6-3.6 3.6"/>\n'
        '<path d="M19.5 14.8H5.2M8.8 11.2 5.2 14.8l3.6 3.6"/>',
    ),
    "shield": (
        "隐私与授权",
        "隐私、同意与权限边界；盾内勾表示已核对的授权范围，不承诺技术安全认证",
        '<path d="M12 3.3 19.2 6v5.7c0 4.1-2.8 7.5-7.2 9.1-4.4-1.6-7.2-5-7.2-9.1V6L12 3.3Z"/>\n'
        '<path d="m8.7 12.2 2.3 2.4 4.4-4.8"/>',
    ),
}

ICON_ALIASES = {
    "expand": {"icon": "chevron", "transform": "none", "meaning": "展开 / 下拉"},
    "collapse": {"icon": "chevron", "transform": "rotate(180deg)", "meaning": "收起 / 向上展开"},
    "next": {"icon": "forward", "transform": "none", "meaning": "下一步"},
    "previous": {"icon": "back", "transform": "none", "meaning": "上一步"},
    "sound-mute": {"icon": "sound-off", "transform": "none", "meaning": "静音"},
    "checklist": {"icon": "result", "transform": "none", "meaning": "检查与结果"},
    "privacy": {"icon": "shield", "transform": "none", "meaning": "隐私与授权"},
}


def build_avatar(
    *,
    slug: str,
    role: str,
    title: str,
    paper: str,
    ink: str,
    accent: str,
    variant: str,
) -> str:
    """One 256 px paper badge; figure geometry is abstract and non-anatomical."""
    tab_label = {
        "患": "primary patient",
        "陪": "companion",
        "护": "nurse",
        "专": "senior clinician / specialist",
    }[role]
    pattern = ""
    if variant == "paper-fold":
        pattern = (
            '    <path d="M172 34 222 84" stroke="' + accent + '" stroke-width="2" opacity=".32"/>\n'
            '    <path d="M186 34 222 70" stroke="' + accent + '" stroke-width="2" opacity=".32"/>\n'
        )
    elif variant == "double-ring":
        pattern = (
            '    <circle cx="54" cy="54" r="27" fill="none" stroke="' + accent + '" stroke-width="3" opacity=".34"/>\n'
            '    <circle cx="54" cy="54" r="18" fill="none" stroke="' + accent + '" stroke-width="2" opacity=".34"/>\n'
        )
    elif variant == "shift-band":
        pattern = (
            '    <path d="M30 82 88 24" stroke="' + accent + '" stroke-width="3" opacity=".3"/>\n'
            '    <path d="M46 84 100 30" stroke="' + accent + '" stroke-width="2" opacity=".3"/>\n'
        )
    else:  # companion: keep the negative space quiet around the paired figures
        pattern = (
            '    <circle cx="42" cy="58" r="3" fill="' + accent + '" opacity=".42"/>\n'
            '    <circle cx="54" cy="58" r="3" fill="' + accent + '" opacity=".42"/>\n'
            '    <circle cx="66" cy="58" r="3" fill="' + accent + '" opacity=".42"/>\n'
        )

    if variant == "double-ring":
        fig = (
            f'    <circle cx="122" cy="104" r="32" fill="{ink}"/>\n'
            f'    <path d="M68 196c2-39 23-60 54-60s52 21 54 60" fill="none" stroke="{ink}" stroke-width="24" stroke-linecap="round"/>\n'
            f'    <circle cx="122" cy="104" r="43" fill="none" stroke="{ink}" stroke-width="3" opacity=".55"/>\n'
            f'    <circle cx="174" cy="158" r="7" fill="{accent}" stroke="{paper}" stroke-width="3"/>\n'
        )
    elif variant == "shift-band":
        fig = (
            f'    <circle cx="128" cy="102" r="31" fill="{ink}"/>\n'
            f'    <path d="M72 194c2-38 24-58 56-58s54 20 56 58" fill="none" stroke="{ink}" stroke-width="24" stroke-linecap="round"/>\n'
            f'    <path d="M96 193c13-31 40-45 77-40" fill="none" stroke="{paper}" stroke-width="7" stroke-linecap="round"/>\n'
            f'    <circle cx="174" cy="153" r="6" fill="{accent}" stroke="{paper}" stroke-width="3"/>\n'
        )
    elif variant == "paired-arcs":
        fig = (
            f'    <circle cx="106" cy="108" r="29" fill="{ink}"/>\n'
            f'    <path d="M55 192c2-35 22-55 51-55s49 20 51 55" fill="none" stroke="{ink}" stroke-width="23" stroke-linecap="round"/>\n'
            f'    <circle cx="169" cy="94" r="21" fill="{accent}"/>\n'
            f'    <path d="M157 153c22 6 35 23 37 50" fill="none" stroke="{accent}" stroke-width="11" stroke-linecap="round" opacity=".82"/>\n'
        )
    else:
        fig = (
            f'    <circle cx="122" cy="104" r="32" fill="{ink}"/>\n'
            f'    <path d="M68 196c2-39 23-60 54-60s52 21 54 60" fill="none" stroke="{ink}" stroke-width="24" stroke-linecap="round"/>\n'
            f'    <path d="M171 57l23 23-23 23-23-23 23-23Z" fill="none" stroke="{accent}" stroke-width="5" stroke-linejoin="round" opacity=".9"/>\n'
        )

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" '
        f'role="img" aria-labelledby="title-{slug} desc-{slug}">\n'
        f'  <title id="title-{slug}">{escape(title)}</title>\n'
        f'  <desc id="desc-{slug}">原创抽象几何角色徽章，无五官、无真人肖像；右下角“{role}”为角色字标。对应 {tab_label}。</desc>\n'
        f'  <rect x="6" y="8" width="244" height="242" rx="52" fill="{ink}" opacity=".13"/>\n'
        f'  <rect x="6" y="4" width="244" height="242" rx="52" fill="{paper}" stroke="{ink}" stroke-width="2.5"/>\n'
        '  <g clip-path="url(#clip-' + slug + ')">\n'
        f'    <rect x="6" y="4" width="244" height="242" fill="{paper}"/>\n'
        f'    <circle cx="128" cy="112" r="95" fill="{ink}" opacity=".055"/>\n'
        + pattern
        + fig
        + '  </g>\n'
        f'  <clipPath id="clip-{slug}"><rect x="6" y="4" width="244" height="242" rx="52"/></clipPath>\n'
        # A top-left index notch and bottom-right role stamp share one grammar.
        f'  <rect x="26" y="28" width="38" height="9" rx="4.5" fill="{accent}"/>\n'
        f'  <rect x="164" y="184" width="68" height="52" rx="16" fill="{ink}"/>\n'
        f'  <rect x="164" y="184" width="68" height="52" rx="16" fill="none" stroke="{paper}" stroke-width="3" opacity=".28"/>\n'
        f'  <text x="198" y="222" text-anchor="middle" font-family="\'Noto Serif SC\', \'Source Han Serif SC\', \'Songti SC\', SimSun, serif" '
        f'font-size="35" font-weight="800" fill="{paper}">{role}</text>\n'
        '</svg>\n'
    )


AVATARS = [
    dict(
        slug="role-primary-patient",
        role="患",
        title="主患者角色标识",
        paper="#F3D8B8",
        ink="#7A4A22",
        accent="#B36A2E",
        variant="paper-fold",
        rationale="杏色纸底、折角菱形；只表示角色入口，不暗示任何病种、病容或脆弱性。",
    ),
    dict(
        slug="role-companion",
        role="陪",
        title="陪诊者角色标识",
        paper="#DDE9F2",
        ink="#235A8C",
        accent="#4F86B5",
        variant="paired-arcs",
        rationale="浅蓝纸底、双弧叠影；表示陪同与双向沟通，不限定为亲属，也不暗示性别或年龄。",
    ),
    dict(
        slug="role-nurse",
        role="护",
        title="护理角色标识",
        paper="#D9EBE4",
        ink="#0B6664",
        accent="#2E9A8F",
        variant="shift-band",
        rationale="浅青绿纸底、纸色肩部斜带与青绿索引扣；不使用性别化头像或护理帽，避免职业刻板印象。",
    ),
    dict(
        slug="role-senior",
        role="专",
        title="高年资与专科角色标识",
        paper="#E4E3EE",
        ink="#3D4A78",
        accent="#C18C42",
        variant="double-ring",
        rationale="靛蓝灰纸底、双线外环与琥珀签点；提示可求助的专科/带教角色，不表示职级、权威或诊断裁决。",
    ),
]


def main() -> None:
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    AVATAR_DIR.mkdir(parents=True, exist_ok=True)
    for name, (title, _purpose, body) in ICONS.items():
        (ICON_DIR / f"{name}.svg").write_text(icon_doc(title, body), encoding="utf-8", newline="\n")
    for spec in AVATARS:
        safe = {k: v for k, v in spec.items() if k != "rationale"}
        doc = build_avatar(**safe)
        (AVATAR_DIR / f"{spec['slug']}.svg").write_text(doc, encoding="utf-8", newline="\n")
    print(f"icons: {len(ICONS)} -> {ICON_DIR}")
    print(f"avatars: {len(AVATARS)} -> {AVATAR_DIR}")


if __name__ == "__main__":
    main()
