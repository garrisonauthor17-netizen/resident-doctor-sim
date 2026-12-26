# 《规培医生》Slice-01 美术首包

> **A 档「极简临床工作台」** · 零外包预算 · 2026-12-26 · 分支 `feat/art-slice-01`

![桌面预览首屏：字标、主视觉与色板](previews/preview-desktop-1440-top.png)

## 交付了什么

| 交付物 | 内容 | 入口 |
|---|---|---|
| 视觉规范 | 设计原则、三主题色板 tokens、字体/字号、字标用法、纸感/工作台质感、可访问性实测、AI 来源台账与整合约定 | [style-guide.md](./style-guide.md) |
| 主题 tokens | 白班 `day` / 深夜急诊 `night` / 叙评 `review`；仅 CSS custom properties，无 reset、无布局侵入 | [`src/assets/slice/tokens/slice01.css`](../../src/assets/slice/tokens/slice01.css) |
| 品牌/入口 | 9 个 SVG（横/竖日间、反白、单色字标，符号，单色符号，favicon）+ 4 个 PNG；原创字标转曲 | [`src/assets/slice/brand/`](../../src/assets/slice/brand/) |
| 标题页主视觉 ×1 | 2560×1440 母版；带字标 WebP 4 档（1280/1440/1920/2560）+ 无字标底图 2 档（1920/2560） | [`src/assets/slice/illustrations/`](../../src/assets/slice/illustrations/) |
| 白班急诊场景 ×1 | 5:2 横幅 2400×960；WebP 3 档（2400/1920/1280） | 同上 |
| 抽象纸徽章 ×4 | 主患者 / 陪诊者 / 护理 / 高年资·专科；各 SVG 源稿 + 256/96/64 透明 WebP | [`src/assets/slice/avatars/`](../../src/assets/slice/avatars/) |
| 原创图标 ×28 | 基础 20 + 临床工作台 8；24 栅格、1.8 描边、`currentColor`、含 `<title>` | [`src/assets/slice/icons/`](../../src/assets/slice/icons/) |
| 纸感/工作台四件套 | 512 无缝透明纸纹 WebP（约 131 KiB）+ 分隔线 / 索引胶带 / 折角 SVG | [`src/assets/slice/decor/`](../../src/assets/slice/decor/) |
| 离线样张与预览 | 自包含 HTML 样张（64 个内联 SVG）；Edge 1440/390 实机截图与烟测报告 | [preview.html](./preview.html) · [previews/](./previews/) |
| 来源台账 | 逐文件字节数、SHA-256、尺寸、模型、提示词与哈希、日期、许可、后处理、审看记录 | [slice01-manifest.json](./slice01-manifest.json) |
| 自动校验 | tokens 对比度、SVG 结构、图片规格/体积、AI trace、预览烟测、台账一致性 | [validation-report.json](./validation-report.json) |

**Web-ready 资产合计 71 个文件，1.314 MiB（≤ 1.50 MiB 预算）**：26 个栅格（hero 6 + 场景 3 + 纸徽章 12 + 品牌 PNG 4 + 纸纹 1）+ 44 个 SVG（图标 28 + 徽章 4 + 品牌 9 + 装饰 3）+ 1 个 CSS。原始候选与可重建源稿位于 `art-sources/slice-01/`，不计入 Web 预算。

## 怎么看预览

1. **直接打开** [`docs/art/preview.html`](./preview.html)（浏览器打开即可；样张用相对路径加载本仓库的 tokens 与图片，不依赖联网或 npm 安装）。建议 1440px 桌面或切到 390px 移动端查看；离线样张是美术陈列页，不是应用路由、不写业务逻辑。
2. **看已保存截图**：
   - 桌面首屏 1440×900：[`previews/preview-desktop-1440-top.png`](./previews/preview-desktop-1440-top.png)
   - 桌面全页 1440×5931：[`previews/preview-desktop-1440-full.png`](./previews/preview-desktop-1440-full.png)
   - 移动端全页 390×11094：[`previews/preview-mobile-390-full.png`](./previews/preview-mobile-390-full.png)
   - Edge 实机烟测结果：[`previews/render-report.json`](./previews/render-report.json)
3. 样张目录：01 标题主视觉 → 02 三套灯色 → 03 字标家族 → 04 白班场景 → 05 四枚纸徽章 → 06 28 图标（含夜间 `currentColor` 换色）→ 07 三主题组件气质（纸卡/按钮/提示/状态标签，均为占位示例）→ 08 纸感四件套 → 页脚来源。

离线预览已验证：桌面与移动端 **17 张图片全部加载、0 破图 / 0 运行异常 / 无横向溢出**；DOM 中图标 **28/28 有 SVG、`<title>` 与可见标签**，最小图标展示尺寸 28px。整页截图由 Microsoft Edge headless（CDP）生成，非人工拼接。

## 快速整合（给 UI / 架构）

> 本分支未改应用源码；以下为接入约定，具体组件由 UI/架构 Owner 落地。

```ts
// src/main.tsx：引入纯 tokens 样式
import './assets/slice/tokens/slice01.css';
```

```tsx
// src/ui/slice/EntryView.tsx：推荐用无字标底图 + 真实 DOM 标题/文案
import heroBg from '../../assets/slice/illustrations/hero-title-bg-1920.webp';

<section data-rd-theme="day">
  <img src={heroBg} width={1920} height={1080} alt="" />
  <h1>规培医生</h1>
</section>
```

- 主题只换 `data-rd-theme`，不改间距/圆角/字号：`day`（默认）、`night`（夜间急诊）、`review`（叙评/回顾）。默认 `:root` 即白班，夜间 token 也可局部嵌套。
- 入口只要展示成品标题，可直接用 `hero-title-1440.webp`（或 1920/2560）；若需要动态文案、可选中标题、字幕或模式按钮，用 `hero-title-bg-1920.webp` + DOM 文字，文案始终在左侧深色区（建议起点 x≈6.5%，最大宽度 32%）。带字标与无字标版都已有左侧阅读衬底，勿再叠黑蒙版。
- 场景横幅桌面用 `ed-day-scene-1920.webp`、窄屏用 `ed-day-scene-1280.webp`；5:2，`object-position: 50% 48%`（手机可 `5/3; 42% 50%`）。它只作环境氛围，不承载分诊状态/医学结论。
- 4 枚徽章透明底，推荐 96/64px 展示（头图可 256px），角色名始终另有可见文字；可邻近标签时 `alt=""`，独立出现时写「抽象纸徽章（主患者），非真实人像」。不要按主题把杏色/浅蓝/青绿/靛蓝纸底反相。
- 图标用 Vite `?raw` 内联继承 `color`（纯图标按钮由按钮层给 `aria-label` + ≥44px 命中区）；用 `<img>` 不能继承 `currentColor`。完整 `Icon` 示例、状态用法与 CSS 片段在 [style-guide.md 第 9 节](./style-guide.md#9-与-ui--架构的整合约定)。
- 纸纹用组件伪元素轻叠，严格按 `--rd-paper-grain-opacity`（5.5% / 6% / 4.5%）与 `--rd-paper-grain-blend`，`pointer-events:none`，可关闭；不要直接当全屏噪点背景。胶带/折角每屏各 ≤ 2 处。
- 应用接入后请运行仓库原有的 build / typecheck / test，并在 1440 与 390px 实机检查入口与工作台。

## 来源、模型与许可

- **原创代码几何**：原创字标（Noto 字形转曲 + 手写 R/折角纸/琥珀签几何）、28 图标、4 抽象纸徽章、纸纹/分隔线/胶带/折角、tokens 与预览代码均为 2026-12-26 本项目原创。
- **AI 插画**：Google Gemini API，模型 **`gemini-3-pro-image`**，2026-12-26；标题主视觉与白班急诊场景各生成 3 个候选，经逐张目视后分别选用 `slot-03`、`slot-01`，其余 4 张仅保留原始候选供追溯。提示词、prompt SHA-256、原始图片 SHA-256/字节数、trace、后处理与拒绝理由见 [清单](./slice01-manifest.json) 和 [style-guide 第 8 节](./style-guide.md#8-来源许可与-ai-生成记录)。无参考图、真人影像、医院商标或版权角色；密钥未落盘/未输出。
- **字体**：展示 `Noto Serif SC`，界面 `Noto Sans SC`，等宽 `JetBrains Mono/Cascadia/Consolas`；运行时仅用系统/OFL 栈，不分发字体文件、无付费字体。字标/标题已转曲，不依赖运行时安装。Noto 字形按 SIL OFL 1.1。
- **许可**：脚本与 tokens CSS 按根 [`LICENSE`](../../LICENSE)（MIT）；原创字标/图标/徽章/装饰/文档按根 [`LICENSE-CONTENT`](../../LICENSE-CONTENT)（CC BY-NC-SA 4.0）；AI 插画作为项目首切片内容随 `LICENSE-CONTENT` 分发，服务商条款可能变化，正式对外发布前请项目方复核并做独立人类美术终审。

> 审看诚实声明：6 张候选均由执行 Worker 用图像读取逐张目视、局部放大，并在 Edge 实机预览中复核；这是生成之外的独立审看步骤，但**不是独立人类美术终审**。尚待项目方负责人最终确认。

## 目录结构

```text
D:/resident_art_work/
├─ src/assets/slice/                    # 仅 Web-ready，可被 Vite 直接引用（1.314 MiB）
│  ├─ tokens/slice01.css                # 三主题 --rd-* tokens
│  ├─ brand/                            # 9 SVG + 4 PNG
│  ├─ illustrations/                    # hero 6 WebP + scene 3 WebP
│  ├─ avatars/                          # 4 SVG + 12 WebP
│  ├─ icons/                            # 28 SVG
│  └─ decor/                            # 3 SVG + 1 纸纹 WebP
├─ art-sources/slice-01/
│  ├─ ai/
│  │  ├─ prompts/                       # hero-title.txt, ed-day-scene.txt
│  │  ├─ raw/<slug>/slot-01..03.jpg     # 6 张原始候选（约 16 MB）
│  │  ├─ traces/<slug>/slot-01..03.json # 脱敏接口记录、提示词与图片哈希
│  │  └─ selection.json                 # 选图理由与生成配置（无密钥）
│  ├─ renders/                          # 2560 母版、透明排版层、纸纹/徽章母版、对比度记录、选图放大证据
│  └─ scripts/                          # 可重建/合成/预览/清单/校验脚本
└─ docs/art/
   ├─ README.md                         # 本文件
   ├─ style-guide.md                    # 视觉规范 v1.0
   ├─ slice01-manifest.json             # 资产与来源总账
   ├─ validation-report.json            # 自动校验报告
   ├─ preview.html                      # 离线预览样张
   └─ previews/                         # 桌面/移动截图 + render-report.json
```

## 重建与校验

构建依赖仅在需要重出资产时使用，不进入 Web 运行时，也不随仓库再分发：Python 3 + Pillow、numpy、fontTools（重建字标需要本机 `C:/Windows/Fonts/NotoSerifSC-VF.ttf`、`NotoSansSC-VF.ttf`）、Node ≥ 22（内置 WebSocket）、Microsoft Edge。以下命令从仓库根目录运行：

```powershell
# 原创矢量/装饰（generate_vectors.py 不需要第三方库；generate_brand.py 需要 fontTools + Noto 字体）
python art-sources/slice-01/scripts/generate_vectors.py
python art-sources/slice-01/scripts/generate_brand.py
python art-sources/slice-01/scripts/generate_decor.py

# 仅在需要重新生成 AI 候选时（需本机已有可用配置，脚本只读密钥，不打印；默认 3 候选）
node art-sources/slice-01/scripts/generate_ai.mjs --prompt-file art-sources/slice-01/ai/prompts/hero-title.txt --slug hero-title --model gemini-3-pro-image --aspect 16:9 --image-size 2K --variations 3
node art-sources/slice-01/scripts/generate_ai.mjs --prompt-file art-sources/slice-01/ai/prompts/ed-day-scene.txt --slug ed-day-scene --model gemini-3-pro-image --aspect 21:9 --image-size 2K --variations 3

# 由已选原图重合成 WebP、导出报告（依赖 Pillow/numpy/fontTools + Noto 字体）
python art-sources/slice-01/scripts/compose_illustrations.py

# 重新组装预览并实机渲染
python art-sources/slice-01/scripts/build_preview.py
node art-sources/slice-01/scripts/render_preview.mjs

# 重新生成清单并校验
python art-sources/slice-01/scripts/build_manifest.py
python art-sources/slice-01/scripts/validate_assets.py
```

说明：

- 渐变/纸纹/AI 图导出为确定性步骤；若重新调用 AI，模型输出不可保证逐像素复现，新候选必须重新进行目视审看、更新选择记录与 trace，不应直接覆盖已批准资产。
- **头像位图的派生**：`generate_vectors.py` 输出 4 个 SVG 源稿；256px 透明 PNG 母版与 256/96/64 WebP 已入库（可直接使用）。当前未附独立「SVG→头像位图」重导脚本；若重出需用 Chromium/Edge 透明栅格化后按清单 `256/96/64 + WebP q90, alpha_quality 95, method 6` 重导，并同步重建清单/校验。
- `validate_assets.py` 依赖先存在最新 manifest 与预览渲染报告；任何 tokens/资产/来源变动后请按上序重跑。校验不联网，结果写入 [`validation-report.json`](./validation-report.json)；退出码 0 且 `status=pass` 才表示全部通过。
- `generate_ai.mjs` 默认从本机既有 dotenv 读取配置，仅用于有权限的重建者；`art-sources` 与 `docs/art` 中不含任何密钥或密钥片段。

## 仍缺 / 后续

| 项 | 状态与原因 |
|---|---|
| A09 四种状态情境插画 | 未做。首切片以 tokens + 图标 + 文字表达状态，等现实状态/文案稳定后补。 |
| A10 1600×520 教育横幅 | 未做。等 `EducationView` 纳入首切片、叙事/医学文案定稿后生产，避免返工。 |
| 夜间急诊专属场景、真实人物立绘、动态 CG | 不在 A 档最小首包；A 档避免大量立绘/CG，夜间由 tokens、纸徽章、图标 currentColor 与组件主题承担。 |
| 更多角色/科室徽章 | 仅 4 枚核心角色；新增须沿用几何+字签语言，不复用真人脸/刻板符号。 |
| 独立人类美术终审、法务/AI 条款确认 | 执行 Worker 已逐张目检登记；正式发布前由项目方负责人确认。 |
| 头像位图的一键重导脚本、运行时自托管 Noto 子集 | 分别见上文；不影响当前 Web 资产直接引用。 |

## 变更边界

本分支只写自有资产与文档：`src/assets/slice/**`、`art-sources/slice-01/**`、`docs/art/**`。未修改 `App.tsx`、`base.css`、`EducationView.tsx`、业务 `content/engine/domain`、`src/ui/slice/**`、根 `LICENSE*` 或 `.gitignore`；不写正式医学内容或代码逻辑。
