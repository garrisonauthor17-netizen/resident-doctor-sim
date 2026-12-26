# 《规培医生》slice-01 原创音频首包

零预算、100% 程序化合成的 A 档首切片音频包。**3 条 BGM + 2 条环境循环 + 16 条短 SFX = 21 个成品**；没有录音、第三方采样、商用曲库、订阅或被授权素材。

## 首包状态

| 项目 | 结果 |
|---|---|
| 分支 | `feat/audio-slice-01`（独立工作区，不改主工作树/`main`） |
| 成品位置 | `public/audio/slice-01/`，共 21 文件，6,052,368 B（约 6.05 MB / 5.77 MiB） |
| BGM | 3 × OGG Vorbis，立体声 48 kHz：108 s + 60 s + 80 s = **248 s（4:08）**，落在 3.25–5 min 目标内 |
| 环境循环 | 2 × OGG Vorbis，立体声 48 kHz：40 s + 24 s = **64 s** |
| SFX | 16 × WAV PCM16，单声道 48 kHz：60–760 ms，合计 **5.46 s** |
| 循环总时长 | 312 s = 5:12 |
| 自动校验 | **289 / 289 通过**；最终结果见 [slice01-checks.md](slice01-checks.md) 与 [slice01-validation.json](slice01-validation.json) |
| 最终交付清单 | [slice01-manifest.json](slice01-manifest.json)，包含逐文件 SHA-256、来源、许可、时长、循环点与响度 |
| 接入模块 | `src/audio/slice/`，独立控制器 + React 适配；不改 `App.tsx`、`EducationView.tsx`、`base.css` 或任何共享 UI/内容代码 |

> 校验报告对应第二次（最终）渲染：manifest `generatedAt = 2026-12-26T09:40:01Z`，manifest SHA-256 `66832ef810bd1b2a59e29c3fe3e85212bdbf52395d867236560b82bfb289219c`。重新运行合成会更新时间戳与哈希，须重新运行校验。

## 文件地图

```text
public/audio/slice-01/
  bgm/       bgm-day-shift.ogg · bgm-risk-tightening.ogg · bgm-review-warmth.ogg
  ambience/  amb-day-clinic-roomtone.ogg · amb-waiting-time-bed.ogg
  sfx/       sfx-01-select.wav … sfx-16-review-complete.wav
src/audio/slice/
  index.ts · catalog.ts · SliceAudioController.ts · defaultController.ts · useSliceAudio.ts
  __tests__/SliceAudioController.test.ts
docs/audio/
  README.md                 本文件：概览、重现、资产表
  slice01-integration.md    接入说明与宿主 props 建议
  slice01-sources.md        来源、原创声明、许可、制作与安全边界
  slice01-manifest.json     机器可读交付清单
  slice01-validation.json   机器可读实测报告（含逐项阈值与实测值）
  slice01-checks.md         可读校验报告
  tools/                    合成、公共 DSP、SFX 设计、校验、独立 Vitest 配置、requirements
```

## 创作与声音设计

三条 BGM 共用一条原创 **“ward-round motif”**（查房主题动机，非引用既有作品）：

- 大调轮廓：`5-1-2-3-2-1-6-5` 的八小节展开，骨干 `A4–D5–E5–F#5`；完整音名见 manifest `theme`。
- **MUS-01 白班·日常底色**：D 大调，80 BPM，36 小节，A–B–A′。暖木拨奏主题、轻电声脉冲、柔 pad/bass/reed 与空气感；最常用底乐。
- **MUS-02 风险收紧**：D 自然小调并带 Phrygian ♭II 色彩，96 BPM，24 小节，A–B–A′。同主题小调变体，钢片琴主奏、柔化低中频脉冲、暗色混响。它表达“需要更专注”，**不是警报、警笛或设备提示复刻**。
- **MUS-03 复盘·余温**：D 大调，72 BPM，24 小节，A–B–A′。主题的暖毡键盘简化重述与长音铺底，也可作结局/夜间安静备用。
- **AMB-01 白班诊室底噪**：40 s，合成房间底噪、缓慢通风气流、极轻纸/衣料与远处低物碰触；无人声。
- **AMB-02 等待/时间层**：24 s，Dsus2 → A7sus4 的缓慢铺底，每小节仅 1–2 个不规则柔和低中频脉冲（间隔 0.75–1.875 s，无秒针/监护仪滴答）。
- **16 条 SFX** 是同一音色家族里的软木/小槌/毡感/纸感短音；SFX-11/15/16 引用主题片段。最高 sample peak 是 SFX-14 的 −3.3 dBFS，所有条目 peak ≤ −3.3 dBFS；无尖锐高频蜂鸣或突发最大音量。

完整逐项数据直接查 [slice01-manifest.json](slice01-manifest.json)（`assets[].source` / `loudness` / `loop`）与 [slice01-checks.md](slice01-checks.md)。来源和许可见 [slice01-sources.md](slice01-sources.md)。

## 文件、时长与响度一览

### BGM 与环境循环

全部为 48 kHz 立体声 OGG Vorbis，输出路径相对 `public/audio/slice-01/`。循环点为整段 `[0, duration]`；尾音、回声与混响均按模长回绕合成，不是“首尾加淡入淡出”的假循环。播放端不对 wav/ogg 做 crossfade。

| ID | 文件 | 时长 | 文件大小 | 综合响度 LUFS | 真峰值 dBTP | 循环边界相邻样本差 dBFS | 接缝 step / 内部 p99.99 |
|---|---|---:|---:|---:|---:|---:|---:|
| MUS-01 | [bgm/bgm-day-shift.ogg](../../public/audio/slice-01/bgm/bgm-day-shift.ogg) | 1:48 | 1,949,972 B | −19.36 | −5.60 | −54.18 | 0.089× |
| MUS-02 | [bgm/bgm-risk-tightening.ogg](../../public/audio/slice-01/bgm/bgm-risk-tightening.ogg) | 1:00 | 995,040 B | −18.95 | −7.91 | −53.79 | 0.135× |
| MUS-03 | [bgm/bgm-review-warmth.ogg](../../public/audio/slice-01/bgm/bgm-review-warmth.ogg) | 1:20 | 1,375,184 B | −19.45 | −7.56 | −54.69 | 0.097× |
| AMB-01 | [ambience/amb-day-clinic-roomtone.ogg](../../public/audio/slice-01/ambience/amb-day-clinic-roomtone.ogg) | 0:40 | 770,722 B | −26.07 | −12.67 | −60.34 | 0.159× |
| AMB-02 | [ambience/amb-waiting-time-bed.ogg](../../public/audio/slice-01/ambience/amb-waiting-time-bed.ogg) | 0:24 | 436,586 B | −26.31 | −14.44 | −58.02 | 0.268× |

响度采用 ITU-R BS.1770-4 / EBU R128：解码交付 OGG 后，自实现 48 kHz K 加权、400 ms 块/100 ms hop、−70 LUFS 绝对门限与 −10 LU 相对门限；真峰值为 4× 过采样。5 条均与 ffmpeg `ebur128=peak=true` 独立结果一致（|ΔI|、|ΔTP| ≤ 0.35）。完整七项接缝指标见校验报告。

### SFX

全部为 48 kHz、16-bit、单声道小端 WAVE PCM；SFX 过短，不计算综合门限 LUFS。表中为解码/读取交付 WAV 后的 sample peak 与真峰值；“未门限 K 加权参考”仅作横向参考，不是标准综合响度。

| ID | 触发语义 | 文件 | 时长 | 峰值 dBFS | 未门限参考 | 特征 |
|---|---|---|---:|---:|---:|---|
| SFX-01 | 选择/聚焦 | [sfx-01-select.wav](../../public/audio/slice-01/sfx/sfx-01-select.wav) | 60 ms | −5.20 | −13.12 | 极短柔木轻触 |
| SFX-02 | 确认/提交 | [sfx-02-confirm.wav](../../public/audio/slice-01/sfx/sfx-02-confirm.wav) | 220 ms | −4.20 | −16.63 | 两音上行 |
| SFX-03 | 取消/返回 | [sfx-03-cancel.wav](../../public/audio/slice-01/sfx/sfx-03-cancel.wav) | 150 ms | −5.40 | −16.87 | 更轻更短两音下行，不伪装失败 |
| SFX-04 | 中性提示/状态更新 | [sfx-04-neutral-notice.wav](../../public/audio/slice-01/sfx/sfx-04-neutral-notice.wav) | 260 ms | −4.70 | −17.10 | 无方向两音提示 |
| SFX-05 | 翻页/纸卡 | [sfx-05-page-turn.wav](../../public/audio/slice-01/sfx/sfx-05-page-turn.wav) | 300 ms | −5.00 | −22.04 | 合成纸感噪声，不含采样 |
| SFX-06 | 时间推进 | [sfx-06-time-advance.wav](../../public/audio/slice-01/sfx/sfx-06-time-advance.wav) | 150 ms | −4.90 | −15.17 | 低中频柔步，非嘀嗒钟声 |
| SFX-07 | 检查/结果回报 | [sfx-07-check-result.wav](../../public/audio/slice-01/sfx/sfx-07-check-result.wav) | 380 ms | −4.20 | −15.84 | 三音上行小槌，不做好坏评判 |
| SFX-08 | 发起会诊/求助 | [sfx-08-consult-request.wav](../../public/audio/slice-01/sfx/sfx-08-consult-request.wav) | 360 ms | −4.50 | −12.47 | 温暖开放五度 |
| SFX-09 | 接收确认/回执 | [sfx-09-receipt-ack.wav](../../public/audio/slice-01/sfx/sfx-09-receipt-ack.wav) | 200 ms | −4.80 | −15.28 | 轻盈两音回应 |
| SFX-10 | 交接完成/归档 | [sfx-10-handover-complete.wav](../../public/audio/slice-01/sfx/sfx-10-handover-complete.wav) | 480 ms | −3.80 | −17.51 | 三音落定，不庆祝不煽情 |
| SFX-11 | 线索被注意 | [sfx-11-clue-noticed.wav](../../public/audio/slice-01/sfx/sfx-11-clue-noticed.wav) | 420 ms | −4.40 | −16.26 | 主题动机轻亮片段 + 轻纸气息 |
| SFX-12 | 需复评提示 | [sfx-12-reassess-reminder.wav](../../public/audio/slice-01/sfx/sfx-12-reassess-reminder.wav) | 480 ms | −4.60 | −14.05 | 柔和来回两音，不催 |
| SFX-13 | 当前不可用 | [sfx-13-unavailable.wav](../../public/audio/slice-01/sfx/sfx-13-unavailable.wav) | 200 ms | −5.60 | −14.78 | 低中频柔声“压住”，非错误蜂鸣 |
| SFX-14 | 时间窗收紧 | [sfx-14-critical-time-window.wav](../../public/audio/slice-01/sfx/sfx-14-critical-time-window.wav) | 620 ms | −3.30 | −14.19 | 更清晰、有分量但圆润；不是报警声 |
| SFX-15 | 科普/复盘进入 | [sfx-15-review-enter.wav](../../public/audio/slice-01/sfx/sfx-15-review-enter.wav) | 420 ms | −4.60 | −14.89 | 与 MUS-03 同源的暖毡键盘片段 |
| SFX-16 | 复盘完成/收束 | [sfx-16-review-complete.wav](../../public/audio/slice-01/sfx/sfx-16-review-complete.wav) | 760 ms | −3.70 | −15.88 | 温暖完整和弦，仅确认内容闭环 |

全部 SFX 满足：交付 WAV 时长与清单/源码一致；sample peak ∈ [−6, −3] dBFS、带保护余量、无削波样本；首尾 1 ms 峰值 ≤ −20 dBFS（升余弦收边，SFX-01 最短 60 ms 仍保留 1.5 ms 起音与 8 ms 释放）。逐项真峰值、RMS、DC 与边缘值见校验报告。16 个文件名可查 `assets[]` 或 `src/audio/slice/catalog.ts`。

## 交付前验证记录（2026-12-26，本工作区）

| 检查 | 命令 / 对象 | 结果 |
|---|---|---|
| 最终全量渲染 | `synth_slice01.py`（SFX-01 起音修正后的最终版） | exit 0；5 循环 + 16 SFX + manifest 全部重写；约 75 s；`--masters-dir` 在本轮未输出母带 |
| 文件与清单离线校验 | `validate_slice01.py` | exit 0；**289 / 289 pass，0 failed**；输出 JSON/checks 记录见上 |
| 仓库类型检查 | `npm run typecheck`（由 `npm run check` 调用） | exit 0 |
| 仓库根测试 | `npm run test`（Vitest 4.0.13） | **11 test files passed，158 tests passed** |
| 生产构建 | `npm run build`（tsc + Vite 7.2.2） | exit 0；60 modules；产出 `dist/index.html`、`dist/sw.js`、`dist/assets/index-*.css`、`dist/assets/index-*.js` |
| 构建产物检查 | `npm run verify:dist` | exit 0；预缓存 7 项均存在且非空；入口 6 个同源相对资源；无外部脚本/样式/图标 |
| 静态资源复制核对 | 逐文件比较 `public/audio/slice-01/**` 与 `dist/audio/slice-01/**` | 21/21 存在，SHA-256 全部相同（最终构建后核对） |
| 独立音频控制器测试 | `npx vitest run --config docs/audio/tools/vitest.audio.config.ts` | **1 file，19/19 tests passed**；exit 0 |
| 文档相对链接 | README、接入说明、来源表、校验记录的 Markdown 链接 | 无缺失（成品资源链接从 `docs/audio/` 指向 `../../public/audio/`） |

单元测试用 fake Audio 验证默认静音/首次手势同步发起/场景切换/硬静音/独立音量/持久化容错/SFX 重播/错误恢复/页面可见性/淡入；**未做真实浏览器 E2E 或真人听测**。npm 检查的完整日志仅保留在本地被忽略的 `docs/audio/.preview/`，不是入库构建产物。

## 重生成与校验

从仓库根目录运行。2026-12-26 在此工作区实测环境：CPython 3.12.14、numpy 2.5.5、scipy 1.18.1、soundfile 0.14.0 / libsndfile 1.2.2、imageio-ffmpeg 0.8.2（Windows 11）。合成与编码只需要 `numpy/scipy/soundfile`；`imageio-ffmpeg` 仅给校验器提供独立 `ebur128` 可执行文件，不参与生成。也可设置 `FFMPEG_BIN` 指向系统 ffmpeg。

```powershell
python -m venv .venv-audio
.\.venv-audio\Scripts\python.exe -m pip install -r docs\audio\tools\requirements.txt

# 1) 重合成 5 条循环 + 16 条 SFX，并重写 manifest
.\.venv-audio\Scripts\python.exe docs\audio\tools\synth_slice01.py

# 2) 独立重解码交付文件、重测响度/真峰值/接缝/边缘、核对源码与清单
.\.venv-audio\Scripts\python.exe docs\audio\tools\validate_slice01.py
```

Linux/macOS 将解释器换成 `.venv-audio/bin/python` 即可。全量本机渲染约 75 s，校验约 25 s；生成器的固定种子保证同库版本下音频采样内容确定，`generatedAt`、编码元数据与 manifest 哈希会随重跑变化。

需要听感审阅用的 48 kHz / 24-bit 立体声循环 WAV 中间母带时，中间母带**不入 git**，按需再生：

```powershell
.\.venv-audio\Scripts\python.exe docs\audio\tools\synth_slice01.py --masters-dir RESULT_DIR\audio-masters
```

控制器测试与类型检查：

```powershell
npm run typecheck
npx vitest run --config docs/audio/tools/vitest.audio.config.ts
```

独立配置只收集 `src/audio/slice/__tests__/**/*.test.ts`，不接管仓库根 Vitest 配置。合成脚本只写 `public/audio/slice-01/` 与 `docs/audio/` 下的清单/报告（母带仅写 `--masters-dir` 指定目录）；`docs/audio/.gitignore` 排除本地 `.deps/`、`.preview/`、`__pycache__`。

## 合成实现

- `tools/audio_common.py`：48 kHz 常量、BS.1770-4 K 加权/门限综合响度、momentary max、4× 过采样真峰值、sample peak/RMS/DC；可选查找 ffmpeg 并解析 `ebur128=peak=true` 最终 Summary；OGG 解码。声学响度不是“代码估算”：校验器直接读取交付 OGG/WAV。
- `tools/synth_core.py`：确定性 PRNG、ADSR、加性音色（柔木拨奏、钢片琴类谱、毡感键盘、圆脉冲、柔簧内声部、soft bass/pad）、限带噪声、周期母带处理、循环卷积混响。没有采样读取路径。
- `tools/sfx_slice01.py`：16 个 cue 的参数化定义；软正弦/加性击槌、扫频与噪声整形；逐项 sample peak 归一、短升余弦边沿。SFX-01 首 1 ms 实测 0.0762（约 −22.36 dBFS），修复早期起音过陡后最终校验通过。
- `tools/synth_slice01.py`：三条 BGM 与两条环境的分段渲染、合成器级 wrap-add、闭环母带归一与真峰保护（BGM −1.8 dBTP、环境 −3.5 dBTP 守卫）、libsndfile OGG Vorbis 编码（48 kHz 立体声、`compression_level=0.4`、q≈4）、SFX PCM16 导出，最后原子写 manifest。最终音频未用动态压缩或限幅，只做母带增益归一。
- `tools/validate_slice01.py`：读回实际文件并独立重测；验证 OGG 魔数/帧数/时长、WAV RIFF 结构、21 文件 SHA-256、0 外部音频来源与许可、响度目标、接缝与 SFX 边缘、包体总量与路径边界、登记/脚本/许可/文档引用、控制器独立音量/默认静音等集成契约。详见 [slice01-checks.md](slice01-checks.md) 的检查分组。

## 保证边界

- 已实测：本机合成/校验/单元测试/类型检查/生产构建；循环是**解码成品**模长回绕连续性与边界跳变统计通过，不是只检查源数组。
- 交付环与 SFX 边界、响度、时长、文件可解码均客观实测。**未做**真人主观听感评分、医学/临床含义评估或真实移动端/各浏览器连续循环听测；宿主集成由 UI/架构 Worker 完成。审阅者可在独立环境中用上述母带命令重生成后试听。
- 本包不含医学、剧情或教育文本；SFX 命名与说明只是交互声音语义。
