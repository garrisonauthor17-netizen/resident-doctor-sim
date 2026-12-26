# 规培医生 · Resident Doctor Simulator

> 原创、非商业、PC 浏览器优先的医疗文字决策游戏（v0.15.0：新增**视频病例首切片**的可玩闭环——两例全合成占位病例、四步决策与确认、跨病例长期状态、独立自动存档与真实浏览器验收；标题沿用 v0.13 的首切片美术系统。全部可玩内容仍为全合成开发占位，不是正式病例、影片或医学结论）。
> 工作标题曾为《夜班未结束》（`night-shift-unfinished`）；自 v0.6 起对外工作名、包名与仓库名统一为《规培医生 / Resident Doctor Simulator》与 `resident-doctor-sim`。

## 项目定位

你是一所**虚构医院**的住院医师，正处在**规培的最后一周，马上转为正式医师**。游戏以**急诊科为主轴**，在多个科室轮换中同样地经历**白班与夜班**，并用**黑色幽默**与**医疗惊悚**写出突发危重、信息不全、等待会诊、制度摩擦与个人疲惫的张力。这里没有唯一的“正确病名”或唯一固定结局：每一次选择、记录、关系和长期线索，都可能在此后的班次里继续回响。

这是一条跨班次、跨科室、面向转正后继续展开的长线职业模拟，不是单夜关卡。**v0.15.0 起，标题页第一主入口是“视频病例首切片”**：一个独立的纯数据/纯函数视频病例内核驱动两例全合成占位病例，四步“选择 → 确定性结果 → 确认推进 → 病例小结”，走完后到达明确的开放原型终点。标题入口仍保留 **v0.10 的职业主线试玩切片**作为次入口：从规培最后一周的第一班出发，走完 `demoCareerCatalog` 的 16 个合成班次，每班做出选择、查看确定性结算、确认复盘并写入自己的独立自动存档。职业主线沿用已合入的 UI 首切片 `SliceWorkbench`、`SliceCaseEncounter`、`SliceEducationDebrief`，可选音频只保留展示/事件契约（当前入口不传 `audio`，不显示音量控件、不播放声音、不创建音频对象）；旧夜班兼容入口与旧引擎继续保留。三者都是**全合成的工程占位**，不是正式剧情、完整病例库、正式结局、影片或医学结论；仓库没有真实视频、音频引擎或音频素材。

旧夜班引擎与标题页的“旧兼容入口”继续保留，用于回归抽取、病例池、科普复盘等能力；它不再是主入口。仓库中所有病例、数值、科室、班次、选择与规则样例均为原创合成占位，不构成医学建议、诊疗规范或任何真实医院/规培制度依据。

**v0.12.0 工程增量**：新增 `src/emergency/**` 的 P1“双病例首急诊白班”纯函数参考内核（D-027），支持两个病例并行、各自逻辑时钟、点击/团队回传、延迟阶段、确定性规则与终局、可选处置项和可跳过复盘的呈现记忆。它仍然**只由工程测试夹具验证，未接入标题页、职业切片、旧引擎、UI 或自动存档**，不要与 v0.15 的 `src/videoCases/**` 混为同一内核；也不代表正式病例、科普或内容发布门禁已完成。

**v0.13.0 工程增量**：将 `resident-art-dev` 在 PR #2 交付的原创视觉系统（A 档「极简临床工作台」，三态主题 tokens、无字标标题主视觉、急诊白班场景、品牌符号与图标）按整合层接入（D-028）。正式标题页现为暖纸底、藏青主视觉、真实 DOM 标题、琥珀主按钮的三卡/轨道预览；主入口职业切片增加只读的**局部**氛围带（急诊白班决策用白班场景，夜班用深夜主题，复盘/终点用 calm review），工作台原有排版、键盘/焦点、B 案复盘与独立存档逻辑不变。P1 内核、音频（仍不注入、不播放）和正式内容闸门均未被本波改变。

**v0.15.0 工程增量**：新增视频病例首切片（D-029）。纯函数内核 `src/videoCases/**`、严格内容校验、版本化独立存档 `videoCaseSave.ts` 与 UI `src/ui/videoCases/VideoCaseView.tsx` 组成可玩闭环；主界面沿用 v0.13 的 A 档视觉 tokens、暖纸/深墨/青绿/琥珀配色和 `?raw` 白名单图标，决策/结果为 `day` 或 `night`，病例小结、终点为 `review`，没有视频播放器或假装播放的媒体。标题第一入口改为“进入视频病例首切片”，职业主线作为保留入口原位保留，旧夜班兼容入口仍在；三者互不覆盖存档。

## 主人决策与产品边界（现行口径）

| 项目 | 已确定方向 |
| --- | --- |
| IP | 原创虚构医院与角色，不复制《扎啤医院》或任何既有作品的角色、病例、文本、素材、界面、商标 |
| 主角阶段 | **规培最后一周、即将转为正式医师**；不沿用“第一年 / 从零起步 / 白班为主 / 全程受监督”的旧探索口径 |
| 班次与科室 | **白班与夜班同等重要**，均为正式班次；**多科室轮换，急诊科为主轴**；其他科室、门诊、教学、交接等按原创目录配置 |
| 授权与监督 | **只有初期规培受监督**，作为前史/授权对照；当前规培末期可在**授权范围内**承担一线工作，超出范围仍须请示、会诊或上级审核，不代表无限授权或独立执业 |
| 气质与类型 | 文字决策 + 黑色幽默 + 医疗惊悚；真实向流程与时间压力，不是医学考试“出题—选病名” |
| 平台 | PC 浏览器优先，TypeScript + React + Vite；可静态构建、离线运行，无运行期外链 |
| 商业模式 | 非商业；第三方素材不得随意引入，确有需要须单独立项核验授权与来源并留痕 |
| 长线 | 跨班次、跨夜、跨科室保留关系/团队信任、声誉、恐惧、疲劳、事实与长期线索；支持多结局条件、开放停顿、循环与无强制终点的结束形态，并面向转正后继续展开。v0.10 切片先落地信任/声誉/疲劳与班次历史，其他长线量由后续契约扩展，不声称全部已接入 |
| 难度配置 | **整体难度可调，可配置分层**：主人明确“可以调大病例的整体难度”。工程提供 `standard / hard / expert` 作者标签；旧夜班病例池支持可配置筛选/倍率，v0.15 视频病例夹具给两例分别标注 `standard`、`hard` 并在 HUD/流程只读展示，不做随机惩罚，也没有难度开关或隐藏倍率。难度应来自多重问题、演变、资源限制等，由内容/调研与医学审校定义，不凭空新增医学术语；正式难度内容仍待 NAR/MED |
| 病例后的科普 | 主人明确“冷门知识可以少量加入，但病例结束要加上科普”。工程承载通俗复盘、误区、求助提示、可选少量冷知识与来源/审校状态；旧夜班兼容入口在病例结算后默认展示合成占位复盘，可阅读确认或显式跳过，两种操作都不重复结算、不扣数值。正式知识须来自可信资料并经医学审校，不用术语堆砌增加门槛；职业切片尚未接内容科普 |
| 医学 | 不设人类医学顾问；由专门医学信息审核 Worker 给资料与把关，代码与占位不得冒充正式医学/制度结论 |
| 流程 | 仅参考通用诊疗协作抽象（接诊、医嘱、检查、会诊、转诊、回传等），由医学与内容审校另行把关；不照搬厂商界面、logo 或真实患者数据 |
| 分工 | 架构、引擎、UI、内容包/编辑器、叙事、医学审校、QA 分属不同所有权域，按任务板并行 |

完整决策见 [docs/decisions.md](./docs/decisions.md)（D-020 为 2026-12-26 15:40 主人最终口径，取代 D-019 的旧主角/阶段表述；D-021 承载 15:42 的难度配置要求；D-022 承载病例后科普复盘与少量冷知识的要求；D-024 记录 v0.10 可玩职业切片；D-025 记录 UI 首切片初次整合、B 案持久化与正式内容接入闸门；D-026 补记 PR #1 后续音频展示/事件契约的合入；D-027 记录 P1 双病例首急诊白班纯函数内核；D-028 记录首切片美术系统的审阅合入与只读边界；**D-029 记录 v0.15 视频病例首切片、独立存档槽与全合成边界**；历史条目保留原文）。首切片内容交接状态另见 [docs/content-gates-slice01.md](./docs/content-gates-slice01.md)，美术资产来源与使用约定见 [docs/art/README.md](./docs/art/README.md)。

## 快速开始

环境：Node.js ≥ 22.12、npm；仓库含 `package-lock.json`。当前包名 `resident-doctor-sim`，版本 `0.15.0`。

```bash
npm ci
npm run dev         # 本地开发服务器
npm run typecheck   # TypeScript 严格检查
npm test            # Vitest 全量测试
npm run build       # 类型检查 + Vite 生产构建到 dist/
npm run preview     # 预览静态构建
npm run verify:dist # 检查静态产物与离线壳
npm run check       # typecheck → test → build → verify:dist
```

> 未安装 Node 时先安装 Node 22 LTS 或更新版本。生产构建是纯静态文件，可由任意静态服务器托管。CI 工作流模板保存在 [docs/ci-workflow.template.yml](./docs/ci-workflow.template.yml)，待仓库权限允许后启用；当前无线上部署/Release 声明。

真实浏览器冒烟脚本不增加 npm 依赖（Node 22 的 WebSocket + 已启动的隔离 Edge/Chromium CDP + 已运行的预览服务器）。v0.15 当前验收脚本是 `scripts/smoke-video-case.mjs`，需要显式提供 `NSHIFT_CDP_PORT`、`NSHIFT_APP_URL`，可用 `NSHIFT_EVIDENCE_DIR` 改变默认 `evidence/v0.15/` 输出目录；它验证生产构建、四步完整流程、刷新/重进恢复、禁用选项、三态主题、独立存档与 390px 窄屏。`scripts/smoke-ui.mjs` 保留为 v0.13 职业主线/美术验收脚本。两者都是本地验收工具，不随 `npm test` 启动浏览器，也不是 CI、无障碍认证或全浏览器矩阵；`evidence/v0.10/`、`evidence/v0.13/` 为历史冻结证据，不被新脚本重写。

## 已实现内容（截至 v0.15.0，含视频病例首切片）

- **视频病例首切片（v0.15.0 / D-029，当前第一主入口）**：
  - `src/videoCases/types.ts` 定义版本化纯数据契约：合成来源、角色授权与已授予权限、病例/步骤/观察项/情境更新、带权限要求的选项、确定性效果与结果、跨病例统计、决策历史与阶段；`validate.ts` 的 `validateVideoCasePack` / `assertValidVideoCasePack` 做结构、引用、唯一性、权限、数值范围等静态校验，`kernel.ts` 提供纯函数 `createVideoCaseState`、`selectVideoCaseOption`、`confirmVideoCaseFeedback`、`continueAfterVideoCaseReview`、`getVideoCaseCaseEntries`、`countCompletedVideoCases`、`createVideoCaseSaveEnvelope`、`parseVideoCaseSave` 等状态迁移与读档核验。非法选项、错误阶段、重复提交与不可信存档不会修改传入状态。
  - `src/decisions/types.ts` 是选项 `decision` 的版本化结构化参数契约：`intent`、逐步用药参数（剂量/单位/途径/释放方式/顺序/相对逻辑分钟）、阈值分支（含 `between` 范围）、复评窗口/次数/间隔与顺序步骤，仅做结构、引用式类型与内部一致性校验，不解释临床症状、不提供剂量推荐或药代动力学；它支持后续内容与 UI 稳定显示，不改变结算规则。demo 只用结构化占位决策，不引入真实药名或剂量。
  - `src/videoCases/demoPack.ts` 是两例全合成占位夹具：`demo-video-case-pack`，每例两个决策步骤（共 4 个决策、2 次病例小结），明确不来自真实视频或患者。第一例 `standard` 在 `day` 主题下呈现，第二例 `hard` 在 `night` 主题下呈现；每例展示 `处置安全 / 团队信任 / 疲劳` 三项 0–100 整数占位统计。选择和确认立即写入本切片独立自动存档，刷新后回到待确认结果而不重复结算；确认后才推进下一步/小结，关闭小结才进入下一例。第二例继承已确认的三项长期状态与逻辑时钟，终局停在开放的原型终点。
  - `src/persistence/videoCaseSave.ts` 只使用独立槽 `video-case-slice-auto`（本地键 `night-shift-unfinished:save:video-case-slice-auto`），封装版本信封并通过 `parseVideoCaseSave` 严格校验；不读写职业主线 `career-slice-auto`、旧夜班 `auto` 或其他数据。损坏/错包/非法状态的视频档被拒绝且不会用新局覆盖。
  - `src/ui/videoCases/VideoCaseView.tsx` 与 `src/styles/video-case.css` 提供可玩的首页、决策卡、结果及实际差值、病例小结、终点与 HUD；`App.tsx` 仅做入口与独立会话接线，不改动 `src/emergency/**`、职业切片或旧引擎。全程原生按钮、禁用权限外选项并解释原因，无模态锁焦点、无音频、无随机惩罚、无隐藏倍率；用例 `tests/videoCases.test.ts`、`tests/decisions.test.ts` 与真实浏览器证据 `evidence/v0.15/` 为支撑。所有阶段与数值均为工程占位，不能当作真实临床决策、医学评分、正式影片改编或已审科普。
- **工程底座**：React 19 + Vite 7 + TypeScript 5.9 + Vitest 4，原生 CSS，无运行期后端；内容包静态校验、不可变纯函数、带 schema 版本与严格校验的 localStorage 自动存档。旧引擎支持开放、循环与收束三类结束，开放停顿可继续。
- **随机病例池（v0.2）**：拍点 `scripted` / `case-pool`、权重抽取、病例变体、确定性种子（`mulberry32-v1`）、同夜队列与随机进度随存档保留；`source` / `reviewStatus` 字段让未审校占位不能冒充正式医学内容。
- **多科室 / 会诊 / 转诊 / 诊断模拟基座（v0.3）**：`src/domain/clinical.ts`、`src/content/clinicalSchema.ts`、`src/clinical/kernel.ts` 等定义科室、患者、会诊/转诊、检查延迟、证据与鉴别假设更新；已接入 `GameState.clinical` 存档校验，仍是参考内核，未自动驱动主叙事。
- **规培轮转与权限交集（v0.4）**：`src/domain/training.ts`、`src/content/trainingSchema.ts`、`src/clinical/training.ts` 提供角色 ∩ 阶段 ∩ 岗位权限、带教/会诊等待、审核边界与病例解锁机制；偏受监督的样例仅作机制或初期前史，不代表当前末期普遍受监督。
- **医生工作站事务内核（v0.5）**：`src/domain/workstation.ts`、`src/content/workstationSchema.ts`、`src/workstation/kernel.ts` 提供医嘱、处方、检验/检查、会诊、转诊的草稿—审核—执行—回传—取消参考事务；UI、持久化与调度接线尚未完成。
- **规培最后一周职业轨道（v0.6–v0.7 / D-020，v0.10 起接入主入口）**：`src/domain/career.ts`、`src/content/careerSchema.ts` 提供纯数据排班目录、授权 profiles、`practice` 定位与政策校验、确定性时间线、逻辑时钟、班次推进/累计及只读投影：
  - `supervised-training`：初期规培受监督，仅作前史/权限对照；`first-line-authorized`：规培最后一周当前阶段，可在授权范围内承担一线工作，超出范围仍须请示/会诊/审核。
  - `getCareerPracticeOverview` 返回当前阶段、下一角色、授权口径与 `shiftPolicy`；声明 `practice` 后目录须有当前一线阶段、至少一个初期受监督前史阶段，当前轨道只在当前阶段排班并覆盖 ≥2 科室，显式白班与夜班均存在且数量相等，`anchorDepartmentId` 必须为实际排班且班次数严格最多的急诊科室。
  - `src/content/demoCareerCatalog.ts` 是合成演示：2 阶段、6 科室、12 模板、16 个展开班次，白班 5、夜班 5，急诊 6 班严格最多；初期受监督阶段不排入当前轨道。旧的无 `practice` 通用排班夹具仍合法，证明引擎没有写死夜班或单科室。
- **职业主线可玩垂直切片（v0.10 / D-024；v0.15 起为保留的第二主入口）**：
  - `src/career/slice.ts` 是独立的纯数据契约、静态校验与不可变状态机；`src/content/demoCareerSlicePack.ts` 给 16 个实际排班模板各绑定一个原创合成遭遇，每个遭遇 2–4 个选择。`src/persistence/careerSliceSave.ts` 负责版本信封和严格读档；`src/ui/CareerSliceView.tsx` 是主切片的唯一状态控制容器。
  - 切片只消费 `trust`（团队信任）、`reputation`（职业声誉）、`fatigue`（疲劳）三项 0–100 整数长期状态，初值 50/50/20；选择给出显式非零整数增量，执行时截断到 0..100 并记下真实变化；部分选项由闭区间门槛锁定并显示未满足原因，没有随机惩罚、隐藏惩罚、真实医学数值或人格测评含义。
  - 每班状态流转：`between-shifts` 开始班次（不推进逻辑时钟）→ `decision` 选择（立即按确定增量更新状态、记待确认选择、进入 `debrief`，此时班次尚未计入完成）→ `debrief` 确认复盘（才完成班次、推进职业排班时钟并计入白/夜完成数）→ 下一班或 `finished`。重复提交/阶段错位/不合法选择被拒绝且原状态不变。
  - 每次选择与确认写入独立自动存档槽 `career-slice-auto`（本地键 `night-shift-unfinished:save:career-slice-auto`）。刷新或返回标题后可从标题重新进入并无损恢复当前班、待确认结算、历史和职业排班进度；不会读写或覆盖旧夜班存档。损坏 JSON、信封版本、内容包版本或重放不一致会被拒绝且不覆盖原档。
  - **UI 首切片（PR #1）**：`src/ui/careerSliceAdapter.ts` 把当前切片状态、职业排班与复盘投影成 `src/ui/slice/**` 的纯视图 props；`SliceWorkbench` 提供身份/班次/授权/逻辑时钟/HUD/进度/历史外壳，`SliceCaseEncounter` 呈现合成工作情境（明示无患者、无诊断/治疗），`SliceEducationDebrief` 承接默认展示的班次复盘。`src/styles/slice.css` 与 `src/styles/career-slice.css` 均在入口挂载；PR 原始证据及后续音频/降级预览证据保留在 `src/ui/slice/evidence/`（`audio-real/` 是 UI Worker 在临时 worktree 合入 PR #3 后的记录，不是本仓库已接真实音频或 ARCH 复验的声明）。
  - **可选音频展示/事件契约（PR #1 后续提交，v0.11.0）**：`src/ui/slice/audioContract.ts` 仅声明默认静音、用户手势启停、三通道音量、5 场景与 16 个 SFX 键的数据接口；`SliceAudioControls` 只在显式传入 `audio` 时渲染，`SliceAudioSceneSync` 只做场景同步；`useSliceSfx` 只由用户动作回调触发。`src/audio/slice/**`、真实音频实现/媒体与偏好存档不在本仓库；独立预览在缺少引擎时走 `available:false` 降级绑定。当前正式入口不传 `audio`，保持无音频入口、无播放的纯视觉/键盘流程。
  - **复盘 B 案与持久化**：首次出现复盘有一次性、非模态的说明条（不锁焦点、不锁滚动、无 `role="dialog"`/`aria-modal`），可略过；可用“跳过复盘，完成本班”或收起复盘完成当前班次，等同确认复盘，保留已结算数值且不重复结算。`CareerSliceState.debrief?` 仅保存 `{ introSeen, reviewOpen }`：首次提示确认、打开/关闭归档复盘均随同一独立档持久化；归档再次查看只更新这个 UI 元数据，不改数值、历史、逻辑时钟或排班。无该字段的 v0.10 旧切片档仍按 `false/false` 读取，无需改存档 schema/槽。此处复盘是**合成班次复盘**，不是已审医学病例科普，当前全部标为 `review_status: 'placeholder'`且来源为工程占位。
  - 走完第 16 班后进入标明的**开放原型终点**：展示总计、三项状态、白/夜各 5 班与 16 条班次记录，提供“重新开始最后一周 / 返回标题（保留本局档案）”，并可再次查看上一班归档复盘；不宣布唯一固定结局，不写转正后的故事。职业模型当前是切片自己的 `CareerSliceState`，旧引擎的完整长线事实/线索/关系、随机池、临床/培训/工作站与正式科普尚未迁入切片。
- **首切片美术系统整合（v0.13.0 / D-028）**：
  - `resident-art-dev` 的 PR #2（头提交 `ced874d`）经审阅合入为 `84508b7`；`src/assets/slice/{tokens,brand,illustrations,icons,avatars,decor}/` 与 `docs/art/**`、原始来源/哈希台账和作者证据保留原归属。运行时样式顺序在 `src/main.tsx` 为 tokens → base → slice → career-slice → `art-integration.css`（整合层最后）；`index.html` 改用自有品牌 favicon，仍无外链运行时资源。画面采用 A 档「极简临床工作台」：暖纸底、藏青墨色、青绿主色、琥珀强调，Noto 中文字体栈仅走系统/OFL，不打包字体。
  - `src/ui/art/ArtIcon.tsx` 仅登记本项目审阅入仓的 7 个白名单 SVG（`?raw` 内联、`currentColor`），无任意 HTML/网络图标输入；装饰默认 `aria-hidden`，语义图标可传 `label`。`brandMarkUrl` 是仓库自有 R 折角符号。`App.tsx` 标题改用无字标 `hero-title-bg-{1920,2560}.webp` 背景与真实 DOM 标题/副标题/主 CTA，保留职业主线入口、旧兼容入口、可选种子、两套读档提示、动态职业轨迹与全部占位/错误/状态公告；不再用烘焙带字图充当标题。
  - `src/ui/art/ArtShiftBanner.tsx` 是职业切片内**只读、无状态**的氛围带：`review` 用于班次复盘、归档复盘与切片终点；`night` 用于夜班等待选择（深色、文字/纸徽章，不借用白班场景）；其余 `day`。只有 `phase === 'decision'`、实际班次 `kind === 'day'` 且科室是主轴急诊科时，才用 `ed-day-scene-{1280,1920}.webp` 的环境图；图上不承载分诊、诊断或医学结论。外层 `CareerSliceView.tsx` 只读已有适配状态派生 `data-art-theme` / `data-art-scene`，不改 `src/career/**` 或任何结算/存档字段；复盘仍走原 B 案非模态、可跳过、首次提示只显示一次和归档重开不改数值的交互。
  - 3 个主题只通过 `data-rd-theme` / 局部色彩与纹样作用；工作台主体保持原高对比深色界面，不引入全局暗色切换、全屏纸纹、动画阻塞、声音或遥测。纸徽章、其余 21 个图标、头像组和装饰包随资产入仓但本版未全部挂到游戏画面，不把资产交付量当功能覆盖。原创字标/图标/几何与 AI 辅助插画的来源、模型、提示词哈希、许可与“待项目方人工美术终审”的诚实声明见 [docs/art/README.md](./docs/art/README.md) 与 [台账](./docs/art/slice01-manifest.json)。
- **病例难度分层与可配置调度（v0.8 / D-021，最小实现）**：
  - 保留原有 `difficulty: 1..5` 与旧 `scheduler.weights.difficulty`，新增可选作者标签 `difficultyTier: 'standard' | 'hard' | 'expert'`（区间：1–2 / 3–4 / 5）；省略标签时按旧数值推导，旧内容包无需迁移。显式标签的非法值、与数值区间矛盾、非法层级倍率会被静态校验拒绝。
  - 病例池可用 `filters.difficultyTiers` 按层级准入（与原有数值范围等条件取交集）；调度器可用 `weights.difficultyTier` 配三档倍率，和旧 severity/rarity/difficulty 倍率独立相乘，未配置默认 1，0 表示排除。RNG 算法、种子、候选顺序与旧权重不变，不加随机惩罚。
  - `getCaseDifficultyTier`、`CASE_DIFFICULTY_TIERS`、`CASE_DIFFICULTY_TIER_BANDS` 等公共只读接口供后续 UI/编辑器显示；v0.15 视频病例 HUD/决策/小结展示内容包声明的只读难度标签，但新旧入口均没有难度选择开关、自适应提升或自动倍率预设。旧夜班演示包只给既有合成病例补 tier 元数据，不新增正式病例、术语或平衡结论。
- **病例后的科普复盘契约与占位体验（v0.9 / D-022，随后简化为可读可跳过）**：
  - `CaseDefinition.education?` 是病例的作者科普内容：标题、通俗解读、需要留意的信号、常见误区、复盘思路、何时应及时求助、适用范围声明、来源与审校状态；可选 `curiosities` 收纳少量延伸冷知识。它是可选字段，以兼容旧内容包、旧夹具和旧存档；产品规则要求新内容继续提供科普，正式审校与统一门禁仍是后续工作。
  - 只有 `review_status: approved`（且来源列表非空）才会被界面标成“已标记审校通过”；`placeholder / draft / in-review` 明确显示对应占位或未审校提示，不冒充正式科普。结构校验只检查字段与来源声明，不等于医学审核通过。
  - 在旧夜班兼容入口中，当前病例的最后一个选择先结算一次；旧引擎在运行时补记为 `education.pending` 邀请队列，不冻结普通选择，初版 `awaiting-education` 只保留为迁移兼容读取。复盘默认展示合成占位内容；在界面中可点“我已读完，继续”或显式“跳过科普，继续”，二者都不再次结算、不扣数值，跳过不改变已经确定的处置结果。底层 `acknowledgeCaseEducation` 与显式 `skipCaseEducation` 只处理邀请/计数，`markEducationIntroSeen` 只关说明；当前职业主线切片没有接入旧夜班的这些科普条目。
  - 旧夜班入口使用 `caseEducationDemoPack`，它只在既有六个合成占位病例上补明确标注的全占位科普，`casePoolDemoPack` 保留不变；全部不是正式病例、医学结论或面向患者的诊疗/求助建议。
- **P1 双病例首急诊白班参考内核（v0.12.0 / D-027，独立模块，未接主入口）**：
  - `src/emergency/contract.ts` 定义版本化内容包与运行态：固定双病例 `CS-01` / `CS-06`、急诊白班设置、`P0` 权限模式标签（`R-OWN` / `R-ACTIVATE` / `R-REQUEST` / `TEAM-ONLY` / `BLOCKED`）、`direct` / `staged` / `team-report` 三种订单、纯数据条件与 `set` / `increment` / `append` 确定性效果、后果规则、终局规则、可选处置项（`contentRef`/`evidenceTag`）以及 `EmergencyEducationMemory`。所有正式文案、临床数值和结局只通过不透明引用指向外部冻结内容，仓库不内嵌正式病例文本或医学结论。
  - `src/emergency/validate.ts` 提供 `validateEmergencyShiftPack`、`compileEmergencyShiftPack`、`getEmergencyPublishabilityIssues`、`assertPublishableEmergencyShiftPack`：严格校验结构、标识唯一性、病例归属、事件模板、权限与执行者/订单匹配、时间/阶段单调、引用完整性及复盘可跳过 B 案契约。正式发布候选必须为 `origin: 'formal'`、`approved-locked` 并具备四类合法 `sha256:` 锁定摘要；合成夹具和待审/缺锁内容不能通过，但该门禁不替代独立医学审核或外部文件校验。
  - `src/emergency/kernel.ts` 提供纯函数状态机：`createEmergencyShiftState`、`focusEmergencyEpisode`、`getEmergencyActionAvailability`、`clickEmergencyAction`、`recordEmergencyTeamReport`、`advanceEmergencyClock`、`acknowledgeEmergencyEducationNotice`、`reopenEmergencyEducation`、`dismissEmergencyEducation`、`getEmergencyEducationBinding`、`isEmergencyShiftComplete` 等。两病例各自有以首次接触为零的逻辑时钟和值/记录/动作/审计；聚焦切换、点击、团队回传与显式等待均确定、可重放，不做随机惩罚；非法输入被拒绝且不修改原状态。
  - 结算考虑延迟与因果：阶段和时钟规则按逻辑时间顺序处理，早到期的后果不因较晚终局被跳过；选项的 `evidenceTag` 只是元数据，不转成评分或隐藏扣分；只有该病例声明顺序中第一条满足的终局规则生效，两病例均终局且复盘触发后才算整班完成。复盘默认展示但可略过/确认，可重开归档，不改变病例值、时钟或终局。
  - 本版没有 P1 专用 UI、存档槽、跨夜持久化或内容编辑器，也没有把 P1 难度层级、正式叙事/审校文本、真实计时、音频或主循环接入；`tests/fixtures/emergencyFixture.ts` 是纯合成夹具。后续工作包与文件归属见 [task-board §16](./docs/task-board.md) / [ownership §14](./docs/ownership.md)。

### 验证状态

- 最近一次全量验证（v0.15.0 视频病例首切片，2026-12-26）：`npm run check` 通过（TypeScript 严格检查；**23 个测试文件、301 项测试**；Vite 7.2.2 静态构建 101 个模块到 `dist/`，主 JS 约 538 kB / gzip 约 160 kB 的 Vite >500 kB 体积提示不是失败；`verify:dist` 实际列出 **14 项预缓存**全部存在非空、入口 6 个同源相对资源、无外部脚本/样式/图标）。本版新增 `tests/videoCases.test.ts`（17 项：校验、权限/结算/夹取、相位、纯函数、只读标签、严格重放与存档拒绝等）与 `tests/decisions.test.ts`（9 项：结构化参数/阈值/时序/顺序校验与格式化）；此前 `tests/ui/art-integration.test.tsx` 8 项、职业主线切片和 P1 31 项纯逻辑测试全部保留通过。精确分组数量以 `npm run check` 输出为准。
- 最近一次真实浏览器验收（v0.15.0）：隔离 profile 的桌面 Edge headless（CDP，Vite 生产构建 `dist/`，`scripts/smoke-video-case.mjs`）实际 **72 项检查全部通过、26 张 PNG 截图、0 未捕获异常、0 console.error、0 Log error**。从标题第一入口走完两例四步决策、确认与两次小结到终点；验证首例 `day`/标准、第二例 `night`/高难、小结与终点 `review`、`处置安全/团队信任/疲劳` 62/58/24 → 83/68/36、逻辑用时 0 → 50 分钟（占位）；验证选择后立即自动存档、刷新/返回标题重进恢复待确认结果且不重复结算、权限外选项禁用、错误角色不被悄悄接受、完成后重进仍为终点、仅写视频独立存档键、390×844 移动宽度无横向溢出。完整报告、里程碑与截图在 [evidence/v0.15/browser-smoke-report.json](./evidence/v0.15/browser-smoke-report.json) 及其同目录。此验收不替代完整键盘/读屏/高对比/200% 缩放、Firefox/Safari 或人工医学验收。
- 历史记录：v0.13.0 的 21 文件 275 项、250 项检查/13 图保存在 v0.13 当时的提交与 `evidence/v0.13/`；v0.11.0 239 项/10 图在 `evidence/v0.10/`；v0.12.0 仅逻辑/构建验证，不宣称 P1 有 UI/浏览器覆盖。旧证据均未改写，详见 [architecture §24–§27](./docs/architecture.md)。
- 以上为开发时实测记录；贡献前请重跑，以命令输出为准。

### 尚待后续工作包完成

- **正式职业主线内容与系统融合**：当前 16 班仍是工程占位，没有正式病例、临床与工作站调用、随机池/来源/难度、完整关系/恐惧/长期线索、正式科普或惊悚演出。首切片医学侧已交接两项病例与 `approved` 的 `epilogues.json`，叙事返修候选 v1.1 仍为 `draft / pending_medical_recheck`，尚不能作为正式已审内容接入；工程目前没有把任何正式/待审病例文本粘进合成遭遇，详见 [首切片内容接入闸门](./docs/content-gates-slice01.md)。将职业切片与旧引擎、临床/培训/工作站、正式内容包和统一进度接起来需要 NAR/MED 锁定版本，ARCH 先扩展契约，再由 ENG/UI/NAR/MED/QA 分线实现。美术侧已接入的是标题页与职业切片氛围/主题，不等于正式病例、惊悚演出或全部视觉资产已上线；AI 辅助插画待项目方独立人工美术终审。
- **P1 参考内核的产品化接入**：`src/emergency/**` 仍是独立内存内核；缺少根存档封套/跨夜桥接、P1 专用 UI（双病例切换、事件/审计时间线、B 案复盘呈现）、正式内容加载/来源锁验证、编辑器/难度元数据、无障碍与真实浏览器验收。需由 ENG/UI/MED/NAR/QA 按 task-board §16 指派推进，不得把测试夹具或锁摘要校验当作已获医学批准；v0.15 的可玩视频病例切片是另一条 `src/videoCases/**` 合成夹具，不表示 P1 产品化完成。
- **视频病例切片的正式化**：当前只有两例全合成夹具与基本可玩闭环；仍需 NAR/MED 提供并审校真实/正式病例或其授权改编文本、来源追踪、难度分层与科普；正式内容入仓/发布前须补医学审校闸门、内容版本迁移与编辑/校验工具、细粒度无障碍及真实浏览器矩阵。若涉及外部影片改编，须先确认权利与可追溯的系列/集数引用，不能把合成包或测试通过当作已经授权或已审核；本波没有引入视频播放器、素材文件或任何外部媒体。
- **转正式医师后的独立阶段、多阶段继续、能力成长与转正/开放继续分支**：v0.10 只走到规培最后一周的原型终点，不能把它当游戏最终结局；正式多阶段主线、更多夜班/白班与多种收束仍待内容与契约。
- **正式难度内容与编辑/展示**：NAR 与 MED 定义难度来源/标准并另行审校，再产出正式病例；UI 只读标签、难度预设、编辑器表单与分布验证为独立可并行工作包。
- **正式科普内容、统一门禁与体验增强**：正式病例逐例配备通俗复盘、常见误区、求助提示、可选少量冷知识与可追溯来源，由 NAR 供稿、MED 审校；编辑器字段、术语一致性、发布门禁与无障碍/长文阅读原型见任务板。占位复盘不能当作医疗建议或已审校知识。
- 临床/培训/工作站参考内核接入正式主循环、正式目录的医学审校、自动化和可访问性验收、离线发布与部署；CI 工作流待权限接入。详见 [任务板](./docs/task-board.md)。

## 当前试玩（均为开发占位）

1. 运行 `npm run dev` 或预览静态构建，打开标题页。标题保持 v0.13 的暖纸+藏青主视觉；**第一主入口是“进入视频病例首切片 →”**。下方“保留入口”可进入 v0.10 职业主线试玩切片；再下方“旧兼容入口”保留可选种子（0–4294967295 整数）、旧夜班试玩与旧自动存档。视频病例与职业主线均无需种子。
2. 视频病例首切片从首页开始，依次完成两例（每例两步）。阅读合成病例卡、观察项/情境更新与方案，选择一项：权限外的选项在界面禁用并说明缺少的授权，内核也拒绝直接调用；点击后立即结算并写入视频切片独立档，显示带实际差值的确定性结果。必须点击确认结果才推进下一步；病例小结是“决定与结果回顾”，不是医学知识科普；最后停在开放的“原型终点”，可重开本切片或返回标题保留档案。
3. 视频切片内切三态主题：第一例决策/结果为暖纸日间，第二例决策/结果为深墨夜间，小结与终点为 calm review；HUD 只读显示当前难度标签与三项长期状态。刷新或从标题重进可回到已保存的待确认结果/阶段且不会重复结算；损坏、错版本或重放不一致的档会被拒绝且不被新局静默覆盖。重新开始会覆盖本切片的独立自动档，不影响职业主线或旧夜班。
4. 保留的职业主线入口仍是 v0.10 的 16 班合成试玩：工作台上方只读氛围带随班次/复盘切三态；急诊白班等待选择用白班场景，夜班用深色而不套白班图。复盘首次出现有一次性非模态说明，可略过；确认/跳过/收起会结束本班并进入下一班，不重复结算。走完 16 班可重开或返回标题保档，也可在班间/终点再次查看上轮复盘。它写入自己的 `career-slice-auto`，与另外两套独立。
5. 旧兼容入口沿用原随机夜班流程：选择写入旧存档，结束病例后展示可读可跳过的合成占位科普，确认/跳过都不重复结算；其历史键保留 `night-shift-unfinished` 命名。它用于兼容回归，不代表主角只上夜班或正式游戏只有一章。
6. 若存档 JSON、版本、内容包、状态或选项非法，界面会严格拒绝并说明原因；不要伪造存档绕过流程。三套入口当前都是全合成占位，不是正式病例、真实影片、医学结论或医院制度。

## 目录导航

| 路径 | 内容 / 所有者 |
| --- | --- |
| `src/domain/` | 纯类型与领域：旧引擎状态、临床（CLIN）、培训（TRAIN）、规培职业轨道（CAREER）、医生工作站（WSCORE） |
| `src/career/` | v0.10 `slice.ts`：职业主线可玩切片的 schema、校验、确定性状态机、存档校验与公共类型 |
| `src/videoCases/` | v0.15 视频病例首切片：纯数据 `types.ts`、严格校验 `validate.ts`、确定性内核/严格重放 `kernel.ts`、两例合成夹具 `demoPack.ts`；不依赖 React/store（ARCH/ENG） |
| `src/decisions/` | v0.15 `types.ts`：选项的结构化决策参数、阈值/时序/顺序校验与展示格式化（只校验作者数据，不产生医学结论） |
| `src/content/` | 内容包契约与校验、占位夹具、职业目录 schema、合成演示职业目录、合成 `demoCareerSlicePack`（ARCH/EDITOR/内容所有者边界见文档） |
| `src/engine/` | 不可变事件/节点引擎、条件、效果、随机数；旧夜班病例结算后的科普待读/确认/跳过支持 |
| `src/clinical/`、`src/workstation/` | 临床/培训校验与工作站参考内核（独立于 UI，未接主流程） |
| `src/emergency/` | v0.12.0 P1 双病例首急诊白班参考内核：`contract.ts` 类型/契约、`validate.ts` 静态校验与发布可用性、`kernel.ts` 确定性内存状态机、复盘呈现记忆；未接 UI/存档/主循环（ARCH→ENG） |
| `src/persistence/` | 旧引擎存档封套、`careerSliceSave.ts` 职业切片独立存档封套、v0.15 `videoCaseSave.ts` 视频切片独立存档封套（`video-case-slice-auto`）、浏览器存储 |
| `src/ui/`、`src/ui/art/`、`src/ui/videoCases/`、`src/styles/`、`public/` | React 页面与接入层：`App.tsx` 标题/三入口/独立会话接线、`CareerSliceView.tsx` 职业状态控制与只读主题派生、`careerSliceAdapter.ts` 纯适配、`slice/**` 已合入 UI 首切片、`videoCases/VideoCaseView.tsx` 视频病例可玩界面与独立读写档、`art/ArtIcon.tsx` 白名单图标、`art/ArtShiftBanner.tsx` 三态氛围带、`EducationView.tsx` 旧科普；原生 CSS 中 `video-case.css` 为独立视觉命名空间，`art-integration.css` 为职业主线挂载的整合层 |
| `src/assets/slice/`、`docs/art/` | 美术 Worker 原创视觉资产（tokens、品牌、插画、图标、纸徽章/装饰、台账/预览）；运行时由整合层引用，其他 UI 不复制或重绘同名资产 |
| `tests/` | 工程、随机病例池、临床/培训/工作站、职业轨道与 `careerSlice` 切片、难度、科普复盘、存档测试，以及 `tests/videoCases.test.ts`（17项）、`tests/decisions.test.ts`（9项）、`tests/ui/slice/**`、`tests/ui/careerSliceView.test.tsx`、`tests/ui/art-integration.test.tsx`（8项）；v0.12 的 `tests/emergency-validator.test.ts` 9项、`tests/emergency-kernel.test.ts` 22项及合成夹具仍保留；全量2026-12-26为23文件301项 |
| `docs/architecture.md` | 模块边界、数据模型、状态机与扩展点；职业口径 §19、难度 §20、科普契约 §21、v0.10 职业切片 §22、v0.10 UI 首切片整合 §23、v0.11 可选音频契约 §24、v0.12 P1 内核 §25、v0.13 美术整合 §26，**v0.15 视频病例首切片、决策参数、严格读档与入口接线见 §27** |
| `docs/decisions.md` | 主人决策与架构取舍；D-020定位、D-021难度、D-022科普、D-023运行时补记、D-024职业切片、D-025 UI整合/内容闸门、D-026可选音频、D-027 P1内核、D-028美术整合，**D-029 v0.15视频病例首切片与边界**，历史D-001–D-019保留 |
| `docs/task-board.md` | 可直接派发的工作包、依赖、验收与所有权；v0.10职业切片§13、UI整合§14、音频契约§15、P1内核§16、v0.13美术整合§17，**v0.15视频病例首切片交付与后续并行包见 §18**，历史计划见§1–§12 |
| `docs/ownership.md` | 各 Worker 可写范围、共享契约变更流程；v0.10切片§11、UI首切片§12、音频§13、P1内核§14、v0.13美术整合§15，**v0.15视频病例内核/决策契约/存档/UI整合与证据边界见 §16** |
| `docs/content-gates-slice01.md` | 首切片 NAR/MED 交付来源、审校状态与正式接入前置条件（只记录交接，不收录待审正文） |
| `scripts/` | 静态产物校验、原创图标生成与真实浏览器冒烟：`smoke-video-case.mjs`（v0.15 主入口验收，默认 `evidence/v0.15/`）、`smoke-ui.mjs`（v0.13 职业/美术回归，默认 `evidence/v0.13/`）；`evidence/v0.10/` 为历史证据 |

## 许可与原创声明

- **代码**：采用 [MIT License](./LICENSE)。
- **剧情、世界观、角色、病例文本、文档与原创视觉资产**：除另有明确标注外，采用 [Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International（CC BY-NC-SA 4.0）](./LICENSE-CONTENT)。
- 项目为**非商业**原创作品。不得将本项目或其衍生内容用于商业发行、付费墙、广告变现或其他商业用途（适用法域允许的例外除外）。
- **第三方素材不得随意引入**：不得复制既有游戏、影视、小说、漫画、医疗软件或真实医院界面的文本、角色、病例、图像、图标、商标、音频、字体、代码或界面布局。贡献者提交素材即声明其为自己原创或拥有可再许可的充分权利，并按上述许可授权；任何例外须先由主人/主智能体确认并记录来源与许可，不得由单个 Worker 自行合入。
- 本项目不提供医疗建议。所有医学相关字段、审核资料与占位内容均须经专门医学信息审核流程；未审校内容不得作为正式剧情、医嘱目录或产品宣传中的医学结论。

## 参与协作

先读 [ownership.md](./docs/ownership.md)、[task-board.md](./docs/task-board.md) 与 [decisions.md](./docs/decisions.md) 的 D-020、D-021、D-022、D-024、D-025、D-026、D-027、D-028、D-029。不要直接修改其他所有者路径；公共契约与集成变更由 ARCH 统一处理。正式内容接入前先核对 [首切片内容闸门](./docs/content-gates-slice01.md)，不得将未过审叙事或旧占位稿直接接入；真实音频引擎/音频素材仍须单独审阅来源与权利后由指定集成者注入，不能只凭可选控件合入就宣称游戏已有声音。美术资产遵守 [美术来源/许可说明](./docs/art/README.md)，不得绕过台账引入未审图片或随意改写作者冻结预览；正式对外发布前仍需项目方复核 AI 素材条款与人工美术终审。P1 参考内核的夹具、测试、内容引用或发布门禁通过都不能替代 NAR/MED 的正式审校；视频病例切片的合成夹具、结构/严格存档校验和浏览器冒烟同样不是医学批准或正式影片授权。提交前运行 `npm run check`（或按任务要求完成局部校验并报告），保留可复现验证记录，不提交 `dist/`、`node_modules/`、凭据或真实患者数据。
