# 《规培医生》Slice-01 视觉规范

> **Style Guide · v1.0 · 2026-12-26**  
> 方向：**A 档「极简临床工作台」**——纸感病历夹 + 现代医疗工作台；白班是暖纸与晨光，夜间是墨青层次与一盏琥珀灯。  
> 适用范围：首波最小可玩垂直切片。此处所有文案、角色与场景均为界面/美术占位，不构成医学建议或临床流程规范。

关联交付：[视觉规范清单](./slice01-manifest.json) · [离线预览样张](./preview.html) · [自动校验报告](./validation-report.json) · [首包索引](./README.md)

---

## 1. 设计原则

1. **工作台，不是视觉小说。** 画面服务于阅读、判断、对话和交接；不靠大量立绘、动态 CG 或影像刺激推进体验。
2. **纸是层级，不是滤镜。** 暖白纸面、细线、索引签和折角只用于区分「画布—纸面—便签—索引」；正文永远优先。
3. **一种语义，三种光线。** 间距、圆角、栅格与字号不随主题变化；只换颜色、阴影与纸纹混合方式。夜间不是白天的机械反色，大面积纸白只保留给小面积便签和纸徽章。
4. **克制用色。** 青绿主操作、墨青/暖白正文、琥珀小面积强调；砖红只留给需要升级/警示的语义，不用于装饰、普通强调或主按钮。
5. **原创且安全。** 无真实患者、医院商标、厂商 Logo、可识别真人、版权角色或照搬画风；无血腥、惊悚与不必要的身体暴露。图标与标识优先几何抽象，来源逐项可追溯。
6. **可访问性是资产的一部分。** 颜色不单独承载信息；正文与交互配对过 AA；焦点、触控尺寸、替代文本与减少动效在交付说明中写明。

---

## 2. 颜色 Tokens

样式源：[`src/assets/slice/tokens/slice01.css`](../../src/assets/slice/tokens/slice01.css)。全部为 `--rd-*` 自定义属性，**只含 tokens，无 reset、无元素选择器、无布局规则**。默认 `:root` 为白班；`data-rd-theme="night"` 为深夜急诊；`data-rd-theme="review"` 为叙评/回顾（低唤醒薄荷纸面）。

### 2.1 三套语义色

| Token（前缀 `--rd-color-`） | 白班 `day` | 夜间 `night` | 叙评 `review` | 用途 |
|---|---|---|---|---|
| `canvas` | `#F7F3EA` | `#111C26` | `#EEF5F1` | 页面/工作区底色 |
| `surface` | `#FFFCF4` | `#172734` | `#F8FCF9` | 卡片、病历纸、主要面板 |
| `surface-raised` | `#FFFEF9` | `#203442` | `#FFFFFF` | 浮层、拾起纸片、弱强调面板 |
| `surface-muted` | `#EFE8DA` | `#1D303D` | `#E2EEE9` | 次级分区、工具条、嵌条 |
| `ink` | `#172A35` | `#EAF2F0` | `#173532` | 主文字、标题、正文 |
| `ink-secondary` | `#3F5660` | `#B6C5CC` | `#3E5955` | 次级说明、导语 |
| `ink-tertiary` | `#4E6470` | `#8FA6B2` | `#4B6762` | 辅助元数据、时间/编号/文件路径 |
| `primary` | `#0B6664` | `#68D8C4` | `#0B6664` | 主操作、链接、选中与确认 |
| `primary-hover` | `#084F4E` | `#8CE5D5` | `#084F4E` | 主操作悬停 |
| `primary-surface` | `#E1F0EA` | `#173F3E` | `#DFF0EA` | 主色浅底/选中底 |
| `on-primary` | `#FFFCF4` | `#082622` | `#F8FCF9` | 主色按钮上的文字与图标 |
| `accent` | `#96601A` | `#F4C56A` | `#865616` | 少量眉题、标记、非关键强调文字 |
| `accent-bright` | `#E8B25A` | `#F4C56A` | `#D9A445` | **仅装饰**：签条、高光、指示线，不承载文字 |
| `info` | `#235A8C` | `#8FC7FF` | `#24486A` | 信息、说明类状态 |
| `info-surface` | `#E7F0F8` | `#1B344A` | `#E2ECF4` | 信息提示底 |
| `attention` | `#6B4300` | `#F4C56A` | `#6B4300` | 注意、待核对 |
| `attention-surface` | `#FFF0CE` | `#3B2E18` | `#FFF3D8` | 注意提示底、领域图标底 |
| `escalate` | `#A73525` | `#FF9A83` | `#A73525` | 需升级/警示（配合图标与文字） |
| `escalate-surface` | `#FBE8E2` | `#3F2524` | `#FBE9E4` | 升级提示底 |
| `confirm` | `#0B6664` | `#68D8C4` | `#0B6664` | 已确认、已完成 |
| `confirm-surface` | `#DDEFE9` | `#173B39` | `#D9EEE7` | 确认状态底 |
| `border` | `#D8D0C2` | `#314956` | `#B9CEC5` | 纸边、分隔线（非交互） |
| `control-border` | `#837767` | `#7893A2` | `#617D75` | 输入框、按钮等控件轮廓 |
| `focus` | `#0B6664` | `#F4C56A` | `#0B6664` | 键盘焦点环（夜间为琥珀） |

**语义配对规则**

- **正文/长文**：`ink` 于 `canvas` / `surface` / `surface-raised`；说明用 `ink-secondary`；辅助信息用 `ink-tertiary`。`accent` 只做短标签/眉题，可放在 `canvas` / `surface`；**不要放在 `surface-muted` 上作正文**（白班仅 4.32:1）。白班 `accent-bright` 不可作文字色。
- **主操作**：`primary` 底 + `on-primary` 字；悬停 `primary-hover` 底仍用 `on-primary`。夜间主色变为冷亮青 `#68D8C4`、字为深墨 `#082622`，而不是白字压亮青。
- **状态**：`info`/`attention`/`escalate`/`confirm` 分别配自己的 `*-surface` 底，保留同族语义色标题；正文仍用 `ink`。**必须同时有图标与文字标签**；不能只用颜色、只改字重或仅靠位置表达。
- **砖红保留**：`escalate` 仅给升级/警示；不要拿它做普通必填星号、装饰线或主按钮。是否需要「升级」由业务规则与文案决定，美术 token 本身不定义分诊级别。
- **夜间**：大面积背景为 `#111C26`→`#172734` 墨青层次；冷青用于操作，琥珀 `#F4C56A` 同时承担焦点环与 attention；避免大块纯白、纯黑或霓虹渐变。
- **叙评**：薄荷纸面降低唤醒，仍用墨绿主色；砖红只留给真正的复核/升级提示，不把回顾页做成警报页。

### 2.2 表面、阴影与纸纹参数

| Token | 白班 | 夜间 | 叙评 |
|---|---|---|---|
| `color-scheme` | `light` | `dark` | `light` |
| `--rd-shadow-paper` | 暖墨 6% 顶线 + 8% 纸影 | 黑 30% 顶线 + 26% 夜影 | 墨绿 5% + 7% 纸影 |
| `--rd-shadow-lift` | 6% + 13% | 34% + 38% | 5% + 10% |
| `--rd-paper-grain-opacity` | `0.055` | `0.06` | `0.045` |
| `--rd-paper-grain-blend` | `multiply` | `soft-light` | `multiply` |
| `--rd-paper-rule-opacity` | `0.32` | `0.42` | `0.30` |
| `--rd-backdrop` | 暖纸→浅鼠尾草斜向渐变 + 右上柔光 | 墨青渐变 + 右上冷光晕 | 薄荷纸渐变 + 右上柔光 |

完整非颜色 tokens：4px 基准/8px 节奏的 `--rd-space-1..13`、圆角 `xs 2px / sm 4px / md 8px / lg 12px / xl 20px / round 999px`、边框 `1px` 与强调 `1.5px`、焦点 `3px` + `3px` offset、时长 `120 / 180 / 240ms`、层级 `z-base 0 / sticky 20 / overlay 40 / toast 60`。

### 2.3 对比度实测（WCAG 2.2 AA）

目标：正文 ≥ **4.5:1**；大号标题 ≥ 3:1（本包关键正文色均按 4.5:1 管理）；焦点环、控件边界等非文本 ≥ **3:1**。下表为校验脚本直接从 tokens 计算的三主题实测值（`:1`）；每主题 50 对强制配对全部通过，完整矩阵在[校验报告](./validation-report.json) 的 `theme_contrast.rows`。

| 前景 / 背景 | 白班 | 夜间 | 叙评 | 要求 |
|---|---:|---:|---:|---|
| `ink` / `surface` | 14.43 | 13.41 | 12.74 | ≥ 4.5 |
| `ink` / `canvas` | 13.36 | 15.15 | 11.92 | ≥ 4.5 |
| `ink-secondary` / `surface` | 7.55 | 8.61 | 7.34 | ≥ 4.5 |
| `ink-tertiary` / `surface` | 6.06 | 6.01 | 5.94 | ≥ 4.5 |
| `primary` / `surface` | 6.61 | 8.87 | 6.55 | ≥ 4.5 |
| `on-primary` / `primary` | 6.61 | 9.31 | 6.55 | ≥ 4.5 |
| `confirm` / `confirm-surface` | 5.68 | 7.09 | 5.59 | ≥ 4.5 |
| `info` / `info-surface` | 6.25 | 7.20 | 7.94 | ≥ 4.5 |
| `attention` / `attention-surface` | 7.66 | 8.20 | 7.85 | ≥ 4.5 |
| `escalate` / `escalate-surface` | 5.58 | 6.79 | 5.62 | ≥ 4.5 |
| `focus` / `surface` | 6.61 | 9.48 | 6.55 | ≥ 3.0（非文本） |
| `control-border` / `surface` | 4.27 | 4.72 | 4.32 | ≥ 3.0（非文本） |
| `control-border` / `canvas` | 3.95 | 5.33 | 4.04 | ≥ 3.0（非文本） |

**仅记录、不作正文**：`accent` / `surface-muted` 为白班 **4.32**、夜间 8.46、叙评 5.26——白班不达 4.5，因此统一禁止用作正文/小标签；`accent-bright` 与同色底比值为 1.0–2.78，仅装饰。主按钮悬停 `on-primary` / `primary-hover`：6.61 的悬停值为 9.15 / 10.90 / 9.06，均达标。纸纹为轻量装饰叠层，不改变上述实色配对；若 UI 叠加照片式底图必须重新测量。

---

## 3. 字体与排版

### 3.1 字体栈（系统 / OFL 优先，无付费字体、无运行时网络字体）

| 角色 | Token | 字体栈 | 使用场景 |
|---|---|---|---|
| 展示衬线 | `--rd-font-display` | `"Noto Serif SC", "Source Han Serif SC", "Songti SC", STSong, SimSun, serif` | 章节标题、品牌时刻、交接纸大标题、正式摘要 |
| 界面无衬线 | `--rd-font-ui` | `"Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", system-ui, sans-serif` | 正文、表单、按钮、导航、说明 |
| 等宽 | `--rd-font-mono` | `"JetBrains Mono", "Cascadia Mono", "Cascadia Code", Consolas, "Liberation Mono", monospace` | 时间、编号、英文眉题/小标签、路径；**不用于长中文正文** |

说明：

- 仓库**不分发任何字体二进制**，运行时也不请求远程字体。Windows 无 Noto 时自然回退到宋体/微软雅黑/Consolas 等系统字体；如需统一跨平台观感，可由宿主按 OFL 自行安装 Noto Serif SC / Noto Sans SC，或在后续版本按 OFL 子集自托管。
- 字标与标题主视觉中的「规培医生 / RESIDENT · FINAL WEEK / 最后一周…」已通过 `fontTools` 转为 SVG 路径并栅格化，**不依赖打开页面时是否安装 Noto**（源稿见 `art-sources/slice-01/renders/hero-title-overlay.svg`）。Noto 字体按 SIL OFL 1.1，允许用于标识与转曲；不得把字体文件本身当作项目原创资产售卖。

### 3.2 字号、行高与节奏

| Token | 值 | 约等于（16px root） | 建议用途 |
|---|---|---|---|
| `--rd-text-display` | `clamp(3.25rem, 2.05rem + 3.8vw, 5.25rem)` | 52–84px | 仅品牌/入口的展示级时刻，一屏至多一处 |
| `--rd-text-h1` | `clamp(2.125rem, 1.55rem + 1.9vw, 2.75rem)` | 34–44px | 页面主标题 |
| `--rd-text-h2` | `clamp(1.5rem, 1.32rem + 0.65vw, 2rem)` | 24–32px | 章节标题 |
| `--rd-text-h3` | `1.5rem` | 24px | 卡片标题 |
| `--rd-text-lead` | `clamp(1.125rem, 1.07rem + 0.22vw, 1.25rem)` | 18–20px | 导语 |
| `--rd-text-body` | `1.0625rem` | 17px | 阅读正文、对话 |
| `--rd-text-sm` | `0.9375rem` | 15px | 次级说明、表单辅助 |
| `--rd-text-label` | `0.875rem` | 14px | 按钮、标签、字段名 |
| `--rd-text-micro` | `0.75rem` | 12px | 眉题、版本号、装饰元数据；**不承载关键或唯一信息** |

行高：display `1.12`、heading `1.28`、tight `1.45`、body `1.75`、label `1.4`。字距：display `0.02em`、heading/body `0.01em`、label `0.05em`、英文全大写眉题 `0.12em`。字重：400/500/600 供界面使用，700/800 留给展示衬线标题或品牌字标。

排版规则：不修改根 `html` 字号；正文宽度建议 `--rd-reading-max: 36em`；工作台最大宽 `--rd-workbench-max: 90rem`（1440px），普通内容 `--rd-content-max: 75rem`（1200px）。长文/控件标签用无衬线，大标题才用衬线；英文全大写只用于短眉题，不用于句子。数字（时间、编号）优先等宽以免跳动。

---

## 4. 品牌、字标与入口主视觉

### 4.1 原创符号

**一间值班室的门牌，一张还没签完的交接纸。** 青绿圆角方章内是折角交接纸、手写墨青 **R**（Resident / Round）与右侧琥珀索引签；字标「规培医生」用 Noto Serif SC 800 转曲，英文副标 `RESIDENT · FINAL WEEK` 用 Noto Sans SC 600 转曲。符号与排版为原创几何，无红十字、医院徽、药企/软件商标或版权角色。

### 4.2 品牌文件表

全部位于 `src/assets/slice/brand/`（9 SVG + 4 PNG）：

| 文件 | 用途 | 使用规则 |
|---|---|---|
| `logo-horizontal.svg` | 暖底日间横版主字标 | 暖纸/白底首选；完整字标宽度 **≥ 360 CSS px** |
| `logo-horizontal-reversed.svg` | 深墨底反白横版 | 仅放在稳定深色底（如夜晚 #111C26 / 面板 #172734）；不压亮纸、插画高光或花哨纹理 |
| `logo-horizontal-mono.svg` | 单色 `currentColor` 横版 | 资源受限、单色印或需继承文字色时使用；仍遵守最小宽度 |
| `logo-stacked.svg` / `logo-stacked-reversed.svg` / `logo-stacked-mono.svg` | 竖版三态 | 对称、居中场景（启动页、海报角落）；建议宽 ≥ 200px |
| `mark.svg` / `mark-mono.svg` | 独立符号/App 图标 | 独立使用 ≥ 32px；保持圆角方章完整 |
| `favicon.svg` / `favicon-32.png` / `favicon-64.png` / `favicon-512.png` / `mark-128.png` | 站点图标、桌面快捷方式、分享图/应用图标 | 小尺寸直接使用派生 PNG；不要拿横版字标缩成 favicon |

**最小安全区**：四周留白至少半个「R」竖笔高度；不拉伸、不倾斜、不裁切、不加投影/描边/渐变，不改符号颜色或在其上叠机构/品牌联名；单色/反白版本已提供，不要用滤镜临时生成。没有医院/机构合作标识，任何机构名不得拼入字标。

### 4.3 标题页主视觉 A01「最后一页交接纸」

- **画面**：俯视深青木桌，暖纸色的交接夹、未合盖的钢笔停在空白签字线上、小叠便签、听诊器与空白胸牌；左上角小尺寸符号 + 眉题，左侧墨青为阅读区，右侧是暖纸与琥珀索引签。隐喻「最后一周，把名字签稳」，不画真人或悲情叙事。
- **带字标 WebP**（可直接用于入口 hero）：`hero-title-1280.webp`（1280×720，约 59 KiB）、`hero-title-1440.webp`（1440×810，约 72 KiB）、`hero-title-1920.webp`（1920×1080，约 116 KiB）、`hero-title-2560.webp`（2560×1440，约 206 KiB）。
- **无字标背景 WebP**（推荐给需要实时 DOM 标题/本地化/模式切换按钮的 UI）：`hero-title-bg-1920.webp`（约 90 KiB）、`hero-title-bg-2560.webp`（约 162 KiB）。无字标版已包含左侧阅读衬底，DOM 文案仍放左侧。
- **母版与证据**：`art-sources/slice-01/renders/hero-title-2560.jpg`、`hero-title-bg-2560.jpg`、转曲源稿 `hero-title-overlay.svg`、透明排版层 `hero-title-overlay.png` 与逐像素对比记录 `hero-title-contrast.json`。
- **安全区**：左侧墨青阅读区约占 x ≤ 6.5%–38.5%；DOM 眉题起点约 `x=6.5% / y=7%`，主标题约 `x=4.7% / y=24%`，副文案至 `y≈87%`。不要把正文压到右侧白纸、桌面、笔尖或胸牌上。标题区已叠 #0B202B 平滑左衬底（x≤840/2560 不透明度 48%，到 x=1240 衰减为 0），不要移除或再叠第二层黑色蒙版。
- **实测对比**（字形不透明像素对下方背景逐像素取样，1:1）：眉题最低 **9.44**；主标题最低 **7.05**；副文案最低 **14.83**；英文副标最低 **9.97**。即使 WebP 有损压缩后仍保持大号标题显著高于 4.5:1 的余量。
- **无障碍**：带字标图不是纯装饰。若同一屏已有可见/隐藏的真实标题，用 `alt=""` 避免重复；若图片是唯一标题载体，使用完整 `alt="《规培医生》——最后一周，把名字签稳。RESIDENT · FINAL WEEK"`。字标内嵌文字不是变量文案，切语言或需要可选中的标题时请改用无字标底图 + DOM。
- **许可/来源**：AI 生成底图（Google Gemini，`gemini-3-pro-image`，2026-12-26，原始三候选选 1）+ 本项目转曲字标/排版与衬底；按 `LICENSE-CONTENT`（CC BY-NC-SA 4.0）分发。详见第 8 节。

---

## 5. 首切片急诊白班场景 A02

- **主题**：普通白班的一个分诊/接待入口，平静而有秩序，而不是抢救刺激。暖纸色墙面、青绿玻璃门框、浅橡木弧形接待台、留白排班格、候诊长凳、窗外晨光；没有真人和可读文字。
- **文件**：`src/assets/slice/illustrations/ed-day-scene-2400.webp`（2400×960，约 175 KiB，5:2 母版）、`ed-day-scene-1920.webp`（1920×768，约 99 KiB，**桌面推荐**）、`ed-day-scene-1280.webp`（1280×512，约 51 KiB，**窄屏推荐**）。WebP 质量依次 88/85/83；不重绘、不额外调色，仅中心裁切、缩放与编码。
- **用途**：章节页、工作台环境横幅、空状态/入口氛围。用作底部环境图时必须把**正文放在独立纸面或遮罩上**，不要直接压在繁杂窗景/纹理上。情绪/流程状态只能由文字 + 图标 + 语义 token 表达，不让插画承担状态语义。
- **裁切**：桌面 5:2 横幅 `object-fit: cover; object-position: 50% 48%`，优先保留台面文书和门头。手机若不能保持 5:2，可用约 `aspect-ratio: 5 / 3`、`object-position: 42% 50%`，焦点仍在接待台与入口；不要裁掉台面主体。提供 `width`/`height` 属性防止 CLS；首屏以下可 `loading="lazy" decoding="async"`。
- **无障碍 `alt`**：描述性用法示例——`alt="白班急诊接待区的风格化插画：暖纸色墙面、青绿玻璃门框与浅橡木弧形接待台，桌上有台灯、盆栽和叠放文书，无人物。"` 若该图只是重复装饰，用 `alt=""`。不要声称画面展示了真实分诊标准或医疗器械准确结构。
- **目检结论（执行 Worker）**：三张候选中选用 slot-01。拒绝 slot-02（更像安静办公室/诊室，入口感弱）、slot-03（深色地面标记过重、偏冷且行政化）。选中稿无真人、无血腥、无针具/监护波形/解剖图/药品包装，无可读文字、具体时间或机构商标；墙面格板、纸张线条与药皂按压瓶均为装饰性简化，不作为医疗/感染控制/器械教学参考。放大细节见 `art-sources/slice-01/renders/review/scene-slot01-desk-detail.png`。最终建议由项目方美术/负责人再作独立终审。

---

## 6. 四枚抽象角色标识 A03

**不是头像，是值班纸徽章。** 统一 256 栅格：圆角纸卡 + 淡色圆底 + 半身弧/独立圆点 + 几何符号 + 右下角色字签。无五官、肤色、年龄、性别、族裔、病容、人格或病种暗示；角色/权限语义必须另有可见文字，不能只凭颜色或图形。

| 资产 ID / key | 可见名 / 字签 | 纸色与识别记号 | 语义与禁止过度解读 | WebP（256 / 96 / 64） |
|---|---|---|---|---|
| `A03a` `primary-patient` | 主患者 / **患** | 杏色纸底、折角菱形与斜短线，四枚中最暖；稳定锚点 | 指当前正在交互的主患者；≠ 病情轻重、病种、脆弱或性格 | `role-primary-patient-256/96/64.webp` |
| `A03b` `companion` | 陪诊者 / **陪** | 浅蓝纸底、双弧叠影与三点 | 陪同与沟通支持；不限定为亲属、伴侣，不暗示性别/年龄 | `role-companion-256/96/64.webp` |
| `A03c` `nurse` | 护理 / **护** | 浅青绿纸底、心形与托举曲线、顶部索引条与斜光 | 表达照护支持；不用女性化头像/护士帽，不表示具体操作或性别 | `role-nurse-256/96/64.webp` |
| `A03d` `senior` | 高年资 / 专科 / **专** | 靛蓝纸底、双线外环、斜线与琥珀签点 | 表示可请教/可求助的专科或带教角色；不表示行政职级、权威或诊断裁决权 | `role-senior-256/96/64.webp` |

- **文件**：`src/assets/slice/avatars/role-<key>-{256,96,64}.webp` 为 Web-ready 透明底位图（256 约 7.0–7.6 KiB；96 约 2.9–3.2 KiB；64 约 1.8–2.0 KiB）；`role-<key>.svg` 为原创几何矢量源稿；`art-sources/slice-01/renders/avatars/role-<key>.png` 为 256px 透明栅格母版。SVG 内的右下字签是 `<text>`（依赖系统衬线回退）；需要字形完全确定时用已烘焙的 WebP/PNG，或由 UI 用 HTML 叠角标。
- **用法**：列表/卡片推荐 **64 或 96px**（预览在 64px 夜间实测可辨；透明底，两种光线都能放）；身份头图可至 256px；不建议小于 40px，字签会难以辨认。纸色与字签是纸徽章语言的一部分，**不随主题反相/变色**；夜间只占小面积，不把它当发光图标或霓虹头像。
- **无障碍**：若角色名已在紧邻处由可见文字给出，头像一般作装饰 `alt=""`；若头像独立承担身份识别，`alt="主患者徽章（抽象纸徽章，非真实人像）"`。不要写「男/女患者」「老人」「护士姐姐」等图中没有且强化刻板印象的描述。新增头像须沿用同一几何半身弧 + 角色字签语言，不引入真实脸、真人照片或流行 IP 风格。

---

## 7. 图标系统 A04 与纸感工作台 A08

### 7.1 28 枚线性 SVG 图标

位置 `src/assets/slice/icons/<name>.svg`，文件名与 `name` 一致。规范：**24×24 user units 栅格；1.8 描边；圆端 `round`；圆角连接 `round`；`fill="none"` 空心线性（仅圆点等小节点为实心）；全部 `stroke="currentColor"`；内嵌 `<title>`、`role="img"` 与 `aria-label`。** 不使用 emoji、第三方图标包、红十字、听诊器或护士帽来代表职业。

| 组 | 图标（文件名 / 中文名） |
|---|---|
| **基础 20** | `back` 返回 · `forward` 前进 · `close` 关闭 · `menu` 菜单 · `search` 搜索 · `info` 说明 · `check` 确认 · `warning` 注意 · `error` 错误 · `clock` 时间 · `wait` 等待 · `pause` 暂停 · `sound-on` 声音开启 · `sound-off` 声音关闭 · `captions` 字幕 · `external-link` 外部链接 · `help` 帮助 · `document` 文书 · `edit` 编辑 · `chevron` 展开/收起 |
| **临床工作台 8** | `patient` 患者 · `companion` 陪诊/陪诊者 · `nursing` 护理 · `consult` 专科会诊 · `dialogue` 医患对话 · `result` 检查与结果 · `handover` 交接 · `shield` 隐私与授权 |

**用法与尺寸**

- 设计基准 24px；紧凑行内 20px；章节/空状态装饰可达 32px；离线样张为看清线重以 28px 陈列。不要小于 18px；如必须，换更简符号而非拉细描边。
- 纯图标按钮必须由 UI 提供 **≥ 44×44 CSS px 命中区**与可访问名称（`aria-label` 或可见文字）；图标自身不扩大热区。
- 颜色继承 `color`；日间默认 `primary #0B6664` 或与正文一致，夜间建议 `#68D8C4` on `#172734`（实测 8.87:1；预览右侧 8 枚已验证）。不要硬编码 fill/stroke 颜色，不要给图标加彩色渐变、投影或多色描边。
- **Vite 内联**：`import patient from '../../assets/slice/icons/patient.svg?raw';` 由 UI 统一封装容器。装饰图标外层 `aria-hidden="true"`；仅图标按钮给按钮 `aria-label`，内部隐藏重复朗读。`?raw` 只用于仓内可信静态 SVG，绝不把它接到用户输入。用 `<img>` 加载时不能继承 `currentColor`，需要换色请内联、CSS mask 或单色固定版。
- 语义不要混用：`close` 是关闭/清除；`error` 是错误状态；`warning` 是注意；`info` 是说明；`help` 才是帮助入口。`pause` 是暂停不是停止；`wait` 用于等待/处理中。`chevron` 可 CSS 旋转表示展开/收起，但按钮需同步 `aria-expanded`。状态必须「图标 + 文字 + 语义色」三重编码，色弱或黑白打印仍可辨。见第 2 节状态配对。

### 7.2 A08 纸感/工作台四件套

全部由 `generate_decor.py` 原创、确定性生成，不来自扫描件、图库或 AI。

| 文件（`src/assets/slice/decor/`） | 规格与用法 |
|---|---|
| `divider-ruled.svg` | `viewBox 0 0 1200 48` 的 currentColor 细长分隔线（长细线收尾、粗短线 + 圆点，像手账页眉）。用 `?raw` 内联后按容器宽度缩放；仅在章节/纸卡内作节奏分隔，不替代表单边框或有语义的 `<hr>` 时请保留可访问角色。 |
| `tape-index.svg` | `viewBox 0 0 288 64`，撕边索引纸胶带，currentColor；示例内嵌文字「待核对」。**只作示例装饰**；业务文案请用 HTML 叠字，不要把固定文字当状态语义，也不要修改 SVG 源硬编码其他业务文本。 |
| `corner-fold.svg` | `viewBox 0 0 256 256`，纸页折角/翻页指示；放在卡片右上角作小面积页签。不是按钮，不要暗示可点击除非外层真的是按钮并有焦点/命中区。 |
| `paper-grain-512.webp` | 512×512 无缝透明纸纹小片（RGBA，134,058 bytes，WebP q45/alpha 40，约 131 KiB）。无损母版：`art-sources/slice-01/renders/decor/paper-grain-512.png`。由 96 网格噪声上采 + 260 根冷墨纤维/暖白纸屑生成；较首版 405,632 bytes 的高熵噪声大幅减重。 |

**纸感叠加参考**（UI 可用伪元素实现，不改 tokens）：

```css
.paper-card { position: relative; isolation: isolate; background: var(--rd-color-surface); color: var(--rd-color-ink); border: var(--rd-border-width) solid var(--rd-color-border); border-radius: var(--rd-radius-xl); box-shadow: var(--rd-shadow-paper); }
.paper-card::before {
  content: ""; position: absolute; inset: 0; border-radius: inherit; z-index: 0;
  pointer-events: none;
  background: url("../../assets/slice/decor/paper-grain-512.webp") 0 0 / 256px 256px repeat;
  opacity: var(--rd-paper-grain-opacity);
  mix-blend-mode: var(--rd-paper-grain-blend);
}
.paper-card > * { position: relative; z-index: 1; }
```

（路径示例假设样式文件位于 `src/ui/slice/*.css`，其他位置请相应调整；组件也可把伪元素限定在卡片局部而非覆盖整个视口。）默认纸纹透明度：白班 **5.5% multiply**、夜间 **6% soft-light**、叙评 **4.5% multiply**。离线预览 A08 卡为让读者看清纸纹，展示时把母版以 18% multiply 叠在暖纸上，**不是建议业务组件使用的默认值**。

**工作台质感规则**

- 一张纸只承载一件事：主卡片用 `surface` + `--rd-border-width` 边框 + `--rd-shadow-paper`；抬起的浮层才用 `surface-raised` / `--rd-shadow-lift`。不要每层都加投影，不做玻璃拟态、发光描边或拟皮质纹理。
- 纸纹是纯装饰，必须 `pointer-events: none`、`aria-hidden`、不承载任何信息；文字、图标、控件在上层保持清晰。每屏索引胶带 ≤ 2 处、折角 ≤ 2 处；不要给输入框、按钮、长段正文底铺斑驳纹理。可提供「降低纸感/关闭纹理」开关：把组件局部纸纹不透明度降至 0，不影响信息。
- 圆角有节制：卡片 20px（`xl`）左右，内层面板 8–12px（`md`/`lg`），小标签可以 pill；不要所有元素都 999px。触控目标 44px，间距沿 4px 基准、8px 节奏；相邻操作至少 8px。
- 按钮与输入：主按钮 `primary` / `on-primary`；次按钮透明/纸面底 + `control-border`；焦点统一 `outline: var(--rd-focus-width) solid var(--rd-color-focus); outline-offset: var(--rd-focus-offset);`，不要 `outline: none` 除非提供同强度可见替代。禁用态不能只降低到不可读，应保留原因说明与足够对比。

---

## 8. 来源、许可与 AI 生成记录

### 8.1 许可分层

| 内容 | 许可 / 来源 | 备注 |
|---|---|---|
| `art-sources/slice-01/scripts/**`、`src/assets/slice/tokens/slice01.css` | 根目录 [`LICENSE`](../../LICENSE)（MIT） | 构建/校验脚本与纯 tokens 样式 |
| 原创字标、28 图标、4 纸徽章、纸感四件套、文档/预览 | 根目录 [`LICENSE-CONTENT`](../../LICENSE-CONTENT)（CC BY-NC-SA 4.0） | 署名：《规培医生》项目贡献者；非商业，相同方式共享 |
| A01/A02 AI 生成插画及其派生 | 作为项目首切片内容随 `LICENSE-CONTENT` 分发；模型服务为 Google Gemini API | 生成服务于 2026-12-26 使用；服务商条款可能变化，本项目不作法律担保或排他性保证；对外商用/发行前请项目方复核 |
| Noto Serif SC / Noto Sans SC 字形轮廓（仅转曲嵌入字标/主视觉） | SIL Open Font License 1.1 | 不随仓分发字体二进制；`generate_brand.py` 重建时需本机安装 Noto 字体 |
| 第三方照片、库存图标、医院商标、版权角色、付费字体、参考图 | **无** | 图标/头像/装饰/品牌全部代码原创；AI 提示词无参考图、无 IP/品牌名 |

Pillow、numpy、fontTools、Node 为构建/校验工具，不随资产包再分发；运行时不加载它们。仓库现有 `LICENSE` 与 `LICENSE-CONTENT` 未被本分支修改。

### 8.2 AI 生成台账摘要（全部为 2026-12-26）

- **供应商/模型**：Google Gemini API（Generative Language API），`gemini-3-pro-image`；接口 `generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image:generateContent`。密钥仅从本机既有配置只读使用，**未写入、打印或提交**；脚本只落盘脱敏请求/响应摘要、图片与 trace。
- **生成方式**：每张图 3 个候选，`responseModalities: ["TEXT","IMAGE"]`，`imageSize: 2K`；无图生图参考图/图生图输入，仅文本提示词。共 **6 张候选全部逐张目视审看**；2 张选中用于首包，其余 4 张保留在 raw 供追溯，**不在 web 资产/预览中引用**。

| 资产 | 提示词（完整原文见文件） | 请求宽高 | 候选 → 选用 | 原始尺寸 | 后处理与交付 |
|---|---|---|---|---|---|
| A01 标题主视觉 | `art-sources/slice-01/ai/prompts/hero-title.txt`（深青木桌、暖纸交接夹、未合盖钢笔、听诊器、胸牌无字、左侧墨青留白、无人物无品牌，约定扁平编辑插画 + 有限色板 + 纸感颗粒） | 16:9 | 3 → **slot-03** | 2752×1536 | Pillow `ImageOps.fit` 中心裁切为 16:9，LANCZOS 到 2560×1440；左侧 `#0B202B` 48%→0（x 840→1240）阅读衬底；用 Noto 转曲叠加原创字标/文案；导出带字标 4 档 WebP + 无字标 2 档。不重绘、不局部重生成。 |
| A02 白班急诊场景 | `art-sources/slice-01/ai/prompts/ed-day-scene.txt`（虚构日间急诊接待/分诊入口、暖纸墙、青绿玻璃门框、浅橡木弧形台、留白排班格、长凳晨光；明确无人物、无品牌、无可读字、无血腥） | 21:9 | 3 → **slot-01** | 3168×1344 | 中心裁切为 5:2（高 1320），LANCZOS 到 2400×960 母版，再生 1920×768/1280×512；WebP q88/85/83（method 6）。不重绘、不调色。 |

**目检要点（执行 Worker，非独立人类美术终审）**

- A01：选中 slot-03，因为俯视桌面留白/未合盖钢笔呼应签字意象，左侧深墨青适合标题；slot-01 左侧块状伪影明显且听诊器裁切不连贯；slot-02 静物堆叠较满、左侧方拼贴不够克制。选中稿无真人/手/脸，无可读字或数字，杯子与胸牌无品牌；听诊器/文件夹为风格化简笔，非医学操作/器械教学参考。放大证据：`art-sources/slice-01/renders/review/hero-slot03-detail.png`。
- A02：选中 slot-01，接待台、排班格、玻璃门、长凳与晨光最贴合「白色班次入口」；slot-02 更像安静办公室，slot-03 地面深色标记过重偏行政化。无人物、血腥、药品/监护/解剖或可读文本；时钟不表达具体时间、排班格是装饰性留白。放大证据：`art-sources/slice-01/renders/review/scene-slot01-desk-detail.png`。
- 首次标题合成右缘压到亮青块，最低对比仅 3.26:1；增加左侧衬底后四组文字最低对比为 **9.44 / 7.05 / 14.83 / 9.97**（见 `art-sources/slice-01/renders/hero-title-contrast.json`），最终 1440px 实机目检文字锐利。**建议在正式发布前由项目方人类美术/负责人做独立终审并确认 AI 条款。**
- 逐文件大小、SHA-256、尺寸、提示词 SHA-256、原始响应 image SHA-256 与全部原始候选见 [`slice01-manifest.json`](./slice01-manifest.json) 及 `art-sources/slice-01/ai/traces/<slug>/slot-0N.json`。提示词哈希按脚本实际发送的 `.strip()` 后文本计算。

---

## 9. 与 UI / 架构的整合约定

1. **只引入，不直接改美术源文件。** 本分支仅新增 `src/assets/slice/**`、`art-sources/slice-01/**`、`docs/art/**`；未改 `App.tsx`、`base.css`、`EducationView.tsx`、业务 content/engine/domain 或 `src/ui/slice/**`。
2. **样式**：在应用入口（如 `src/main.tsx`）`import './assets/slice/tokens/slice01.css';`；在 `src/ui/slice/*.css` 内则写 `@import '../../assets/slice/tokens/slice01.css';`（须位于样式文件顶部；按导入位置调整相对路径），或配 Vite alias。在 `<html>` 或主题容器设置 `data-rd-theme="day" | "night" | "review"`；可局部嵌套覆盖，例如夜间页里的暖色便签可保留小纸片。不要同时导入另一套同名 `--rd-*` tokens 造成覆盖。
3. **静态资产导入**：`src/ui/slice/EntryView.tsx` 中示例 `import heroBg from '../../assets/slice/illustrations/hero-title-bg-1920.webp';`、`import badge96 from '../../assets/slice/avatars/role-primary-patient-96.webp';`；Vite 会处理为哈希 URL。图片带 `width`/`height`；hero 为 16:9、场景为 5:2（移动裁切自行用容器比例）。入口优先用无字标背景 + 真实 `<h1>`/DOM 文案，以保留响应式换行、屏幕阅读器与可选中文本；若直接用带字标 WebP，按其内嵌文案处理 `alt`，不要和 DOM 标题重复朗读。
4. **图标**：由 UI 层写一个极薄的 `Icon` 包装组件，用 `import.meta.glob('../../assets/slice/icons/*.svg', { eager: true, query: '?raw', import: 'default' })` 或逐项静态 `?raw` 导入，内联到 `<span className="rd-icon" aria-hidden="true">`，尺寸/颜色由父级 CSS 控制。示例：

```tsx
// src/ui/slice/Icon.tsx（由 UI Owner 决定是否采用；本分支不创建此文件）
import patient from '../../assets/slice/icons/patient.svg?raw';
export function PatientIcon() {
  return <span className="rd-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: patient }} />;
}
```

```css
.rd-icon { display: inline-flex; width: 24px; height: 24px; flex: none; color: inherit; }
.rd-icon > svg { width: 100%; height: 100%; display: block; }
```

5. **情绪/状态映射**：白班 = 默认；入夜/夜间急诊片段切 `night`；回顾/反思/教育阅读切 `review`。token 只提供颜色/节奏/纸感变量，不实现主题切换、路由或状态机；由架构/UI 决定挂载点并测试切换动画。状态 UI 用 `info`/`attention`/`escalate`/`confirm` 的图标 + 文字 + 语义色，非医学规则由业务层定义。选择「回收/继续/确认」等按钮请用主色，不要用砖红做普通取消或装饰。
6. **验收清单**：UI 引入后运行仓库原有 typecheck/build/test；用真实应用页面在 1440 与 390 宽检查 hero 排版、long text 放大 200%、键盘焦点可见、纯图标按钮 aria-label 与 44px 命中区、夜间对比、reduced-motion；若更改 tokens 或派生尺寸，同步更新本目录的 manifest/校验报告并重新跑 `validate_assets.py`。最终资产数量/校验结果以 [validation-report.json](./validation-report.json) 为准。

---

## 10. 已知边界与后续资产

**本包已覆盖**：三主题 tokens、字标/入口主视觉、白班急诊场景、4 枚纸徽章、28 枚图标、纸感四件套、预览/来源台账/自动校验。

**本轮明确未做（不是遗漏）**：

- **A09 四种状态情境插画**：暂由 tokens + 图标 + 文字表达状态，后续按真实界面状态补。
- **A10 1600×520 教育横幅**：等 `EducationView` 纳入首切片、教育文案定稿后再生产，避免图先于内容。
- **夜间急诊专属场景插画、人物立绘、动态 CG**：A 档不做大量立绘/CG；夜间以墨青 tokens、琥珀点色、纸徽章和组件主题承担。
- **更多角色/科室头像、夜间场景图**：新增须沿用本规范；不直接拿 AI 生成人脸当患者头像。
- **独立人类美术终审 / 法务条款确认**：本包目检与 AI 使用记录由执行 Worker 完成；正式对外发布前请项目方负责人复核。
- **运行时字体二进制**：为保持包体积与许可简单，未自托管 Noto；如跨平台字体外观必须一致，后续可按 OFL 自托管子集。
