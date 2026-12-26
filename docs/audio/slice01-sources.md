# slice-01 来源、原创说明与许可

## 结论

本包 21 个音频成品均为本项目在 2026-12-26 **零预算原创程序化合成**：声音全部由确定性 Python/numpy/scipy 数学生成并编码。没有下载、购买、订阅、抓取或挪用任何歌曲、影视、设备录音、采样库、AI 音频生成物或第三方音效。没有 CC0/公共领域替代素材需要登记，也没有外部 URL 需要保留出处。

| 来源类别 | 数量 / 使用情况 |
|---|---|
| 原创程序化合成音频 | 21 / 21 成品（3 BGM、2 环境、16 SFX） |
| 外部音频素材、录音、采样包 | 0 |
| 第三方曲库/订阅/付费授权 | 0 |
| CC0 或公共领域替代 | 0（未使用） |
| AI 生成式音频模型产物 | 0；音乐/SFX 由下面的源代码运算生成，代码与文档由 AI 辅助的编码会话编写 |
| 真实医疗设备报警声的采样或克隆 | 0；不使用设备录音，亦不以合成方式模仿任何真实品牌/型号报警模式 |
| 医学/剧情文本 | 本包不包含 |

## 许可

**原创音频成品、合成脚本与音频文档：CC BY-NC-SA 4.0**（`CC-BY-NC-SA-4.0`），https://creativecommons.org/licenses/by-nc-sa/4.0/ 。

- **BY**：再利用须署名。建议署名：`《规培医生》音频 Worker / Resident Doctor audio worker — original procedural synthesis, 2026-12-26`。
- **NC**：不得直接用于商业用途；商业授权需另行取得权利人许可。
- **SA**：改编成品须以相同或兼容许可分享。
- 范围：`public/audio/slice-01/**` 的原创合成录音、生成这些录音的合成源码（`docs/audio/tools/*.py`）及 `docs/audio/**` 音频文档。依项目分层，代码部分亦可在接收方选择下适用仓库 `LICENSE` 的 MIT；机器可读许可见 `slice01-manifest.json` 的 `license` 与 `provenance`。本说明不改变仓库既有第三方依赖的许可，也不替代项目权利人的最终发布决策。
- `numpy`、`scipy`、`soundfile`/libsndfile、`ffmpeg`/`imageio-ffmpeg` 是生成或校验工具，不是音频素材来源；其软件许可归各项目所有，未被打包为本项目原创内容。交付成品没有嵌入第三方录音或采样。

## 逐文件登记

路径相对 `public/audio/slice-01/`。所有条目 `origin = original-procedural-synthesis`、作者 `Resident Doctor audio worker (AI-assisted code authored for this repository)`、日期 `2026-12-26`；完整哈希、字节数、声道、位深、母带与测量在 [slice01-manifest.json](slice01-manifest.json) 的 `assets[]`。

| ID | 标题 | 成品文件 | 程序化合成来源（无外部素材） |
|---|---|---|---|
| MUS-01 | 白班·日常底色 | [bgm/bgm-day-shift.ogg](../../public/audio/slice-01/bgm/bgm-day-shift.ogg) | 加性 pad/低音/木感拨奏/柔簧内声部、轻圆脉冲、种子噪声空气与纸感擦响、合成混响；原创查房动机 D 大调，80 BPM，36 小节 |
| MUS-02 | 风险收紧 | [bgm/bgm-risk-tightening.ogg](../../public/audio/slice-01/bgm/bgm-risk-tightening.ogg) | 同动机 D 小调变体；钢片琴类加性主奏、柔簧、低亮度 pad、圆脉冲八分型、软低音、种子 brush 噪声、暗色合成混响；96 BPM，24 小节 |
| MUS-03 | 复盘·余温 | [bgm/bgm-review-warmth.ogg](../../public/audio/slice-01/bgm/bgm-review-warmth.ogg) | 暖 pad、soft bass、毡感键盘加性主奏与分解音型、B 段柔簧内声部、种子空气、合成混响；查房动机大调暖化重述，72 BPM，24 小节 |
| AMB-01 | 白班诊室底噪 | [ambience/amb-day-clinic-roomtone.ogg](../../public/audio/slice-01/ambience/amb-day-clinic-roomtone.ogg) | 整周期逆 FFT 整形低频房间噪声、慢调制中频气流、极轻高频空气、55 Hz 通风类合成正弦慢漂移、5 次柔和纸/布擦响与 2 次远处低频软碰、环形混响；40 s |
| AMB-02 | 等待/时间层 | [ambience/amb-waiting-time-bed.ogg](../../public/audio/slice-01/ambience/amb-waiting-time-bed.ogg) | Dsus2 → A7sus4 缓慢交叉淡化加性 pad、种子低中频气流、每小节 1–2 个不规则低中频圆脉冲（0.75–1.875 s）、虚线八分圆回声、环形混响；24 s，80 BPM，8 小节 |
| SFX-01 | 选择/聚焦 | [sfx/sfx-01-select.wav](../../public/audio/slice-01/sfx/sfx-01-select.wav) | 60 ms，D5+D4 极短软木拨触；1.5 ms 升余弦起音、8 ms 释放 |
| SFX-02 | 确认/提交 | [sfx/sfx-02-confirm.wav](../../public/audio/slice-01/sfx/sfx-02-confirm.wav) | 220 ms，A4→D5 两音上行软木小槌 |
| SFX-03 | 取消/返回 | [sfx/sfx-03-cancel.wav](../../public/audio/slice-01/sfx/sfx-03-cancel.wav) | 150 ms，D5→A4 更轻更短两音下行，不伪装失败 |
| SFX-04 | 中性提示 | [sfx/sfx-04-neutral-notice.wav](../../public/audio/slice-01/sfx/sfx-04-neutral-notice.wav) | 260 ms，无方向柔和两音，中性状态更新 |
| SFX-05 | 翻页/纸卡 | [sfx/sfx-05-page-turn.wav](../../public/audio/slice-01/sfx/sfx-05-page-turn.wav) | 300 ms，带限种子噪声塑形为轻柔纸感摩擦，无纸/衣物录音 |
| SFX-06 | 时间推进 | [sfx/sfx-06-time-advance.wav](../../public/audio/slice-01/sfx/sfx-06-time-advance.wav) | 150 ms，低中频柔和一步，不是钟表滴答或设备声 |
| SFX-07 | 检查/结果回报 | [sfx/sfx-07-check-result.wav](../../public/audio/slice-01/sfx/sfx-07-check-result.wav) | 380 ms，三音上行的柔和小槌，仅表示信息回报、不作价值评判 |
| SFX-08 | 发起会诊/求助 | [sfx/sfx-08-consult-request.wav](../../public/audio/slice-01/sfx/sfx-08-consult-request.wav) | 360 ms，温暖开放五度，表现支持/中性，不当成错误或弱者提示 |
| SFX-09 | 接收确认回执 | [sfx/sfx-09-receipt-ack.wav](../../public/audio/slice-01/sfx/sfx-09-receipt-ack.wav) | 200 ms，轻盈两音回应，表示收到/已递交 |
| SFX-10 | 交接完成/归档 | [sfx/sfx-10-handover-complete.wav](../../public/audio/slice-01/sfx/sfx-10-handover-complete.wav) | 480 ms，三音落定小乐句，有完成感而不庆祝、不煽情 |
| SFX-11 | 线索被注意 | [sfx/sfx-11-clue-noticed.wav](../../public/audio/slice-01/sfx/sfx-11-clue-noticed.wav) | 420 ms，主题动机轻亮片段与一丝合成纸气息 |
| SFX-12 | 需复评提示 | [sfx/sfx-12-reassess-reminder.wav](../../public/audio/slice-01/sfx/sfx-12-reassess-reminder.wav) | 480 ms，柔和的来回两音，提醒回看而非催促 |
| SFX-13 | 当前不可用 | [sfx/sfx-13-unavailable.wav](../../public/audio/slice-01/sfx/sfx-13-unavailable.wav) | 200 ms，低中频柔声“压住”，不是错误蜂鸣或惩罚音 |
| SFX-14 | 危急升级/时间窗告急 | [sfx/sfx-14-critical-time-window.wav](../../public/audio/slice-01/sfx/sfx-14-critical-time-window.wav) | 620 ms，较清晰、低中频更有分量的柔圆音，不尖刺、不突然最大化、不是压力型报警复刻 |
| SFX-15 | 科普/复盘进入 | [sfx/sfx-15-review-enter.wav](../../public/audio/slice-01/sfx/sfx-15-review-enter.wav) | 420 ms，与 MUS-03 同源的暖毡键盘动机片段，引导进入安静回顾 |
| SFX-16 | 完成/收束 | [sfx/sfx-16-review-complete.wav](../../public/audio/slice-01/sfx/sfx-16-review-complete.wav) | 760 ms，温暖完整收束和弦，仅确认内容闭环，不评判好坏 |

SFX 共同方法：Python/numpy 加性击槌音、软正弦扫频、种子带限噪声；逐项 sample peak 归一、短升余弦边缘。`lufsUngated` 只是未门限 K 加权参考；短音不用于综合响度验收。

## 可复现构建链与完整性

1. `docs/audio/tools/synth_slice01.py` 调度 `synth_core.py`、`sfx_slice01.py`、`audio_common.py`，生成 21 个文件并写出 `docs/audio/slice01-manifest.json`。固定种子、固定数学、同一库版本下采样内容确定；时间戳/编码元数据可能变化。
2. OGG 由 soundfile/libsndfile 的 Vorbis 写入器编码，循环母带为 48 kHz 立体声；不交付 24-bit WAV 循环母带，可用 `--masters-dir RESULT_DIR` 按需再生。SFX 直接导出 16-bit mono PCM WAV。成品体积 6,052,368 B（约 6.05 MB / 5.77 MiB），小于清单预算 12 MB。
3. `docs/audio/tools/validate_slice01.py` 重读交付文件，计算 SHA-256 并与 manifest 比对；重测时长、解码样本数、响度、真峰值、循环接缝/SFX 首尾边缘；ffmpeg `ebur128=peak=true` 只做独立交叉校验。校验摘要和逐项日志分别在 `slice01-validation.json`、`slice01-checks.md`。
4. 本包不存外部源音频。最终 manifest 中 `provenance.externalAudioAssets`、`recordingsUsed`、`purchasedOrLicensedSamples`、`cc0FallbackMaterialsUsed` 全为空；源代码没有读取样本/录音文件或联网下载素材的逻辑。

## 体验边界与已知限制

- **非警报设计**：无真实设备报警采样/克隆；MUS-02 是柔和的小调音乐变奏与低中频脉冲，非警笛；AMB-02 脉冲间隔不规则，非每秒提示；SFX-13/14 圆润、不尖刺、无突发满刻度。所有结论来自设计参数、生成逻辑与客观测量，不等同于临床或人因验证。
- **非焦虑/不抢阅读**：BGM 综合响度约 −19 LUFS、环境约 −26 LUFS，比短音保守；BGM 与 SFX 同属 D 大调/G 大调功能音级家族。是否足够克制需由策划/音频审阅者在实际混音与真实设备上试听确认。
- **已运行检查**：生成器全量重渲染成功；校验 289/289；独立音频控制器 Vitest、TypeScript 类型检查、仓库 test/build/verify:dist 的最终结果见交付报告与校验报告。客观测试无法替代实际浏览器对 OGG Vorbis 循环边界的试听与移动端自动播放策略验收。
- **音频控制器边界**：仅管理 `HTMLAudioElement` 播放与设置，不含 WebAudio 图、不自动 preload、不读取医学/剧情状态、不接管 App/全局 CSS、不读取或改变 `prefers-reduced-motion`。详见 `slice01-integration.md`。
- 本次没有付费授权、外部素材或未决版权项；未来若替换或混入第三方音频，须另行登记原始链接/作者/许可/取得日期并重新校验，不能沿用本包的“零外部来源”声明。
