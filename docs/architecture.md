# 架构说明（第 0 波 → 第 0.13 波增量，含 UI 首切片 v0.11.0 整合、v0.12.0 P1 首急诊白班内核与 v0.13.0 首切片美术整合）

> 状态：v0.13.0（2026-12-26；在 v0.12.0 的 P1 独立内核与 v0.11.0 的 UI/可选音频契约基线之上，把美术首切片接入**正式标题页与职业切片的只读氛围层**，见 §26 与 D-028），与本仓库源码一致。本文描述**已实现的工程底座、随机病例池、多科室/会诊/转诊契约、真实向诊断模拟参考内核、规培轮转/岗位权限接口基座、医院医生工作站事务契约、规培最后一周的急诊主轴职业轨道（多科室、白夜同权、授权分层）内核、旧夜班入口的科普复盘流程、接入主入口的职业主线合成试玩切片、UI 首切片与三态美术氛围层，以及尚未接入主入口的 P1 急诊双病例参考内核**，不规定正式剧情、病例、科普知识、规培制度、药品目录、医嘱套餐或医学结论。决策来源及取舍见 [decisions.md](./decisions.md)，目录归属见 [ownership.md](./ownership.md)，并行任务见 [task-board.md](./task-board.md)。
>
> **v0.10 阅读导航**：§3–§7 为旧引擎流程与存档契约（已含 `clinical?`、`schedule.activeCase.stage?`）；**§14 科室/会诊/转诊系统**、**§15 真实向诊断模拟**、**§16 临床运行态、存档、时间与桥接边界**来自 v0.3；**§17 规培轮转、权限交集与夜班病例解锁**来自 v0.4；**§18 医院医生工作站：信息架构、事务与接入契约**来自 v0.5；**§19 规培医生职业轨道**由 v0.6 初版按 D-020 更新为**规培最后一周、白班夜班同等重要、多科室轮换且急诊科为主轴、仅初期规培受监督（前史/对照）**；**§20 病例难度分层（D-021）**为 v0.8 新增：五档旧数值保持兼容，新增可选三档层级标签、筛选与倍率配置；**§21 科普复盘契约（D-022）**为 v0.9 新增，原“不可跳过”门控后来由 D-023 改为旧引擎内的待展示邀请、界面可读可跳过（见 §21 顶部勘误与 §22.7）；**§22 职业主线可玩垂直切片（D-024）**为 v0.10 新增：主入口可走完 16 个排班班次、选择→确定性结算→确认复盘→跨班次独立存档。D-019 的早期职业成长口径仅作历史记录，以 D-020 为准。夜班/白班都是正式班次类型；为保留旧存档，`night`、`NightDefinition`、旧内容包及 `night-shift-unfinished` 存储键仍作兼容名称保留。临床、培训、工作站参考内核仍未接入主流程；v0.10 主入口是职业轨道加合成遭遇切片，不含正式病例、正式科普文本、完整临床/医嘱事务、随机池或正式结局。
>
> **v0.12.0 补记**：§24/§23 的 UI 整合与可选音频契约继续有效；**§25 的 `src/emergency/**` 是独立参考内核**。它尚未接入 `App.tsx`、`CareerSliceView.tsx`、职业切片或旧引擎的存档槽，不改变主入口玩法、UI 或测试基线；不得把内核的测试夹具当成已发布病例。
>
> **v0.13.0 补记**：§26 记录 D-028 的首切片美术整合。正式标题页使用真实 DOM 标题、无字标 hero 底图与暖纸/藏青设计；职业切片外层只读派生 `day/night/review` 局部主题。`src/assets/slice/**`、`docs/art/**` 与旧证据原样保留，`src/ui/slice/**`、B 案、引擎/存档、P1 与音频绑定均未被本波改写；资产上屏不等于正式病例、正式演出或人工美术终审。

## 1. 目标与非目标

**目标**

- 用数据驱动的纯逻辑核心承载**多夜班长流程**：跨夜保留数值、关系、线索、经历、事实与结束形态，支持多个结局条件、循环、无强制终点的开放停顿，以及可复现的随机病例遭遇。
- 核心规则可独立测试、可重放；页面只是状态的一种投影，不复制规则，不把流程、抽取或结局优先级写死在组件里。
- 所有随机性只来自存档里的显式种子状态：相同内容包、初始种子与选择序列得到相同结果；读档不重掷，刷新不改变已抽到的病例。
- 静态构建、相对路径部署、不依赖后端或运行时远程接口，为 PC 浏览器与离线运行打底。
- 让后续引擎、UI、编辑器、叙事、医学审校、QA 工作包按文件范围并行，交集尽量小。
- 用 PC 浏览器端的「医院医生工作站」承载国内医院常见的**接诊—评估—开立医嘱/检查/会诊—等待回传—确认结果—处置/收治**闭环；借鉴公开可见的工作流程与信息层级，而不是仿制任何厂商系统。

**非目标（当前阶段）**

- 不在代码或文档中定义正式病例、临床处置、医学事实或医学建议。`demoPack`、`casePoolDemoPack`（`src/content/demoPoolPack.ts`）中的两夜、病例、选项与数值全部是**原创开发占位**，不能当作真实病例模板或医学审校结论。
- 不把“参考 iOS 游戏《生命》”理解为复制其病例、文本、数值、界面、素材或专有系统；只借鉴“多科室协作 + 证据驱动的诊疗决策流程”这一通用设计方向，具体契约与实现均为本项目原创的工程占位，临床合理性留待 MED 审校。§14–§17 的临床内核与轮转基座是机制底座，**不是**可直接照搬到正式内容的医学流程或真实规培制度。
- 不实现账号、服务器、云存档、联赛、内购、遥测、运行时 LLM/外部 API，也不在运行时下载远程病例库。
- 不声称完成编辑器 UI、正式病例库装配、人工/自动医学审校门禁、真实浏览器离线验收或部署上线；这些是后续工作包。
- 不复制任何医院信息系统厂商的专有界面、图标、商标、布局素材、源代码、医嘱套餐或真实患者数据；不接入真实 HIS/LIS/PACS/RIS、医保、处方流转或电子签名系统。工作站中的药品、剂量、途径、频次、相互作用、危急值阈值与时限均为内容数据，须经 MED 审校，不由工程侧规定。

## 2. 技术选型与理由

| 选型 | 当前版本/配置 | 理由 |
| --- | --- | --- |
| TypeScript | 5.9.3，`strict`、`noUncheckedIndexedAccess`、`noUnusedLocals`、`noUnusedParameters`、`verbatimModuleSyntax` | 内容包、条件、状态和存档引用靠判别联合与编译期检查防错；随机池与拍点编排让状态形状更复杂，更需要严格类型。 |
| React + React DOM | 19.2.0 | 以状态投影为主的文字交互界面；后续 HUD、线索档案、演出层可组件化，不必引入全局状态框架。 |
| Vite | 7.2.2，`@vitejs/plugin-react` 5.1.1 | 启动快、静态产物明确，`base: './'` 支持根路径或子路径；构建插件生成离线应用壳。Node 要求 `>=22.12.0`。 |
| Vitest | 4.0.13，`environment: 'node'` | 与 Vite/TS 同栈；可对随机种子、坏存档、冷却边界与性质做高速测试。当前不做 DOM/真实浏览器测试。 |
| 随机数 | `src/engine/rng.ts`，`mulberry32-v1` + 显式加权抽样 | 纯函数、无加密安全需求；整个 RNG 状态（算法、种子、当前状态、抽样次数）进入存档，避免读档/刷新重掷。 |
| CSS | 原生 CSS 变量、系统字体栈、本地 SVG/PNG | 无 UI 框架、远程字体或 CDN；病例池 HUD 沿用现有样式与 reduced-motion 处理。 |
| 持久化 | `localStorage` + 版本化 JSON 封套 | 本地单机无后端；存档先严格校验，匹配内容包 `id + version`，不静默修好坏档。 |
| 离线 | 构建期生成 Service Worker | 不增加运行时依赖；同源静态资源 cache-first、导航回退 `index.html`。真实浏览器离线回归留给 QA。 |

当前刻意**没有**引入：路由、Redux/Zustand、后端、数据库、i18n 库、CSS 框架、Electron/Tauri、PWA 更新提示库、独立病例库构建器。病例库装配与编辑器形态仍待后续工作包/决策。

## 3. 模块边界与依赖方向

```text
           ┌──────────────────────────────────────────────┐
           │ src/domain/                                  │
           │ types / state / clinical 纯数据契约          │
           └──────────────────────┬───────────────────────┘
                                  │ 仅类型/纯数据
     ┌────────────────────────────┼──────────────────────────────┐
     ▼                            ▼                              ▼
┌────────────────────────┐  ┌──────────────────────────────┐  ┌───────────────────────┐
│ src/content/           │  │ src/engine/ + src/clinical/  │  │ src/persistence/      │
│ schema / validate /    │◄─┤ 叙事引擎：条件/效果/抽池     │  │ save / browser store  │
│ compile / 占位 demo    │  │ 临床内核：时间/证据/权限     │◄─┤ 严格校验含 clinical?  │
│ clinicalSchema 契约    │  │ clinicalValidate 静态审校    │  │                       │
└───────────┬────────────┘  └───────────────┬──────────────┘  └───────────┬───────────┘
            └───────────────────────────────┼─────────────────────────────┘
                                            ▼
                                  ┌───────────────────────┐
                                  │ src/index.ts 公共出口 │
                                  └───────────┬───────────┘
                                              ▼
                         ┌─────────────────────────────────────┐
                         │ src/ui/ + src/styles/（当前仅叙事 UI）│
                         └──────────────────┬──────────────────┘
                                            ▼
                               src/main.tsx → index.html
```

依赖单向：`ui → 公共出口/规则模块`；规则与持久化**不得**导入 React、DOM 或 UI；`content` 不得导入 `engine`、`persistence` 或 UI（`content/validate.ts` 的依赖仅限领域类型/常量和 `schema.ts`；`content/clinicalValidate.ts` 只读 `domain/clinical` 与 `content/clinicalSchema`）；`domain` 不依赖上层。`src/clinical/kernel.ts` 是纯函数参考内核，只依赖领域类型与常量，不导入 engine、persistence、React 或 DOM；`engine.ts` 导入它初始化和保留临床运行态，`save.ts` 校验它。工作站另行分层：`domain/workstation.ts` 是独立纯数据契约，`content/workstationSchema.ts` 只做工作站目录静态校验，`workstation/kernel.ts` 只做事务/时钟/待办投影，均不导入 UI、React、DOM、持久化或 `clinical/kernel.ts`；当前它们**未被** `engine.ts`、`save.ts`、`domain/state.ts` 或 UI 引用。`src/index.ts` 是给 UI、内容工具与测试的稳定出口，新工作包优先经公共出口引用，不深导内部文件。

| 模块 | 当前文件 | 职责 | 明确不做 |
| --- | --- | --- | --- |
| 领域基础 | `src/domain/types.ts`、`src/domain/state.ts` | `VariableValue`、`FactDefinition`、`RngState`、`GameState`、`NightScheduleState`、冷却历史与纯克隆函数 | 不放剧情/病例文本、不执行规则、不访问浏览器 |
| 临床与工作站领域契约 | `src/domain/clinical.ts`、`src/domain/training.ts`、`src/domain/workstation.ts` | `ClinicalCatalog`、科室/角色/场景计划、临床病例、检查/假设/处置/会诊/转诊/演变/结局定义，可序列化的 `ClinicalRunState`、`ClinicalTrainingState` 与错误码；独立的 `WorkstationCatalog`、医嘱/申请载荷、事务/审校/签名/结果/审计/危急值、`WorkstationState` 与待办读模型契约 | 不含任何正式病例、剂量、阈值、诊断标准、医嘱套餐、相互作用规则或医学建议；不写规则实现；工作站契约不冒充 `ClinicalRunState` 或 `GameState` 的一部分 |
| 内容契约与校验 | `src/content/schema.ts`、`validate.ts`、`compile.ts`、`clinicalSchema.ts`、`trainingSchema.ts`、`clinicalValidate.ts`、`workstationSchema.ts` | 纯 JSON 可序列化的 `ContentPack`、`CaseDefinition`、拍点、条件/效果/结局；临床目录/培训与轮转目录、静态校验；独立工作站目录与静态校验（引用、安全告警/override、结果定义等）；只读索引 | 不执行内容、不读写文件或网络、不判断临床正确性、不自动批准审校；不规定真实规培制度、药品说明书、相互作用或医嘱套餐；不自动把工作站目录并入内容包 |
| 演示内容（非正式） | `src/content/demoPack.ts`、`demoPoolPack.ts` | 旧式两夜链占位包；带 6 个原创占位病例、事实、变体、互斥、固定主线/交接与池拍点、循环/开放/收束的占位包 | **都不是正式剧情或医学内容**；不得把 demo 复制后标成正式病例 |
| 规则引擎 | `src/engine/conditions.ts`、`effects.ts`、`rng.ts`、`engine.ts`、`errors.ts` | 条件求值、效果结算、创建/续夜、选项可用性、选择转换、夜班结算、结局选择、拍点推进、抽病例与变体、冷却/互斥/权重、带种子重放 | 不读系统时钟、不调用 `Math.random()`、不读写存档/环境；不直接写 UI；失败抛带 `code` 的 `GameRuleError` 而非半提交状态 |
| 临床参考内核 | `src/clinical/kernel.ts`、`src/clinical/training.ts` | 纯函数占位状态机：开立/释放检查、证据加权、假设状态、会诊等待/响应、转诊接收决定、病程演变、权限/强制会诊、临时处置、复评、科室轮转与全局临床时钟；培训上下文解析和按岗位的只读解锁查询 | 不读真实时间、不访问存储/UI/网络、不自动运行病程、不生成正式医学结论或真实规培结论；仅作机制参考与后续 CLIN 工作包的起点 |
| 医生工作站参考内核 | `src/workstation/kernel.ts` | 纯函数、不可变的事务状态机：草稿/修订、权限与上级审核、提交/退回/重提、停用/取消与软引用替代、按优先级/分钟推进执行与异步回传、显式确认结果、危急值提醒、审计链，以及派生的待办/逾期读模型 | 不读系统时钟、不调用 `Math.random()`、不访问网络/存储/UI；不计算医学结果、不判断临床正确性、不签发真实电子签名；当前未接入 GameState/存档/桥接/UI |
| 存档 | `src/persistence/save.ts`、`validateState.ts`、`browserSaveStore.ts` | 封套、全量快照校验（含拍点进度、病例队列、RNG、历史、事实、来源边界、临床运行态与培训岗位同步校验）、序列化/反序列化、存储适配器 | 不自动迁移、不修复坏档、不重掷随机数、不承载剧情或临床规则 |
| UI/样式 | `src/ui/App.tsx`、`src/styles/base.css`、`src/main.tsx` | 当前固定使用随机病例池占位包、种子输入、事件/选项、常规 HUD、当前拍点/病例队列/累计抽取 HUD、结局与开放继续、错误提示、自动存档接线 | 不重算抽取/权重/结局、不直接改引擎状态、不写死夜班数；不提供内容包切换；**当前没有医生工作站 UI**，其目标信息架构见 §18，由 UI/医生工作站 Worker 后续实现 |
| 静态壳 | `index.html`、`public/manifest.webmanifest`、`public/icon*`、`vite.config.ts`、`scripts/*` | 页面入口、PWA 清单/本地图标、构建期 SW、产物检查 | 不引入外部脚本/字体/样式或远程 API |

## 4. 内容包 schema（`schemaVersion: 1`，向后兼容的字段扩展）

`ContentPack` 是纯 JSON 兼容对象。当前 demo 用 TS 对象加 `satisfies ContentPack`；正式包归 `content/packs/`，单病例库归 `content/cases/<case-id>/case.json`。类型以 [src/content/schema.ts](../src/content/schema.ts) 为准。`schemaVersion` 仍为 `1`：新字段全部可选，只有实际使用病例池/新字段的包才启用新校验与运行态，旧包和旧档形状不变（见 D-015）。

### 4.1 顶层结构

| 字段 | 说明 |
| --- | --- |
| `schemaVersion` | 必须为 `1`。 |
| `id`、`version`、`title` | 非空字符串；存档与 `id + version` 强绑定。内容语义变化使旧档不兼容时提升 `version`；不静默迁移。 |
| `description?` | 可选简介。 |
| `entryNightId` | `nights` 中存在的开局夜班。 |
| `defaultNextNightId?` | 夜班自然结束且未命中结局、也无自身后继时的全局默认下一夜；`null`/缺省不自动继续。 |
| `variables?`、`relationships?`、`clues?` | 额外变量、数值关系、长期线索定义。保留核心变量 `reputation`、`fear`、`fatigue` 等不可重复声明；详见下文。 |
| `facts?` | 长期布尔事实定义数组（`id`、`label`、可选 `initial` 默认 `false`）；可供病例准入、变体、条件与结局使用。不可重复或为空 id。 |
| `clinical?` | 可选 `ClinicalCatalog`：科室/角色与权限策略、首诊或轮转计划、会诊服务、体征定义和占位临床病例库；可带可选 `training` 培训目录。存在时才校验并编译临床数据，`createRun` 据此建立 `state.clinical`；见 §14–§17 与 `src/content/clinicalSchema.ts`、`src/content/trainingSchema.ts`。 |
| `cases?` | 可复用随机病例定义数组；需有 `beats` 里的 `case-pool` 拍点实际抽取才会在游玩中出现。 |
| `scheduler?` | `defaultSeed?`、`allowedReviewStatuses?`、`weights?`；省略时默认种子常量、只允许 `approved`、各维度倍率 1。 |
| `initialState?` | 覆盖初始变量、关系、已发现线索；类型、边界、已声明 id 全部校验。 |
| `nights` | 非空夜班数组；每个夜班可走旧式节点链或新式 `beats` 编排。 |
| `endings` | 结局数组；允许为空并产生 `NO_ENDINGS_DECLARED` 警告，不强迫声明 `final`。 |

变量（判别联合 `kind`）：数值 `number` 有有限初值与可选 `min/max`（写入越界 clamp，`min > max` 非法）；`boolean` 只支持 `eq/ne`、不接受 `variable.add`；`string` 支持 `eq/ne` 与字符串序比较、可用 `variable.set`，不接受 `variable.add`。核心保留数值变量 `reputation`（默认 50）、`fear`（0）、`fatigue`（0）默认边界 `[0, 100]`，可被 `initialState.variables` 覆盖但不能重新声明。

> **v0.5 边界**：`WorkstationCatalog` 目前是独立目录，经 `validateWorkstationCatalog` 校验、由工作站内核直接接收，**不是** `ContentPack` 的新顶层字段，也未并入 `CompiledContentPack`。未来正式装配时由 ARCH 新增可选 `workstation?` 字段并保持旧包兼容（见 §18.5、D-018）；不能把当前“已可独立校验的目录”说成“已随正式内容包发布”。

### 4.2 夜班、节点、选项（旧式与共用）

- `NightDefinition`：`id`、`title`、`order?`、`entryNodeId`、`nodes[]`、`nextNightId?`、`beats?`。`order` 只是作者排序元数据，引擎不据此跳转。**`beats` 省略时沿用旧式整夜 `nodes` 链；只要给出非空 `beats`，入口固定取第一个拍点，不再用顶层 `entryNodeId` 作为运行起点**；顶层 `entryNodeId` 仍须是合法固定节点（供主线/fallback/旧版兼容）。校验拒绝空 `beats`、重复拍点 id、悬空节点与不可行的抽取范围。
- `EventNode`：`id`（所属夜班或所属变体内唯一）、`title?`、`body`、`choices[]`。顶层节点 id 为 `nightId → nodeId`；病例变体节点位于独立子图，编译后以病例/变体定位，不与主线共享命名空间。
- `ChoiceDefinition`：`id`、`label`、`conditions?`、`outcome`。省略条件即恒可选；锁定选项可由 `getChoiceAvailability` 返回给 UI 展示，`applyChoice` 再校验，不能只靠隐藏 UI 防绕过。
- `OutcomeDefinition`：`nextNodeId` 为同一节点子图（固定节点在同一夜 `nodes`，病例节点在同一变体 `nodes`）的下一 id，或 `null` 结束当前脚本节点/本次病例遭遇；`effects?` 在跳转/结算前按数组顺序应用。

### 4.3 条件（`Condition`）

封闭判别联合，不使用 `eval`/`Function`/脚本字符串：`all`、`any`、`not`、`fact`、`compare`、`clue`。`all` 空数组恒真，`any` 空数组恒假。`fact` 读取 `{ factId, value? }`，`value` 省略按 `true` 比较；未在状态中显式存在时使用定义 `initial ?? false`。`compare.left` 可为变量、关系或派生值 `nightNumber`/`nightsCompleted`/`loops`，运算符 `eq/ne/lt/lte/gt/gte`，`right` 必须是与左值类型匹配的有限字面量。`nightNumber = nightsCompleted + 1`。`clue` 省略 `status` 只要求已发现，不限制后续状态。校验检查引用存在、字面量类型、比较兼容性与嵌套深度上限。

### 4.4 效果（`Effect`）

- `variable.set` / `variable.add`：按变量类型与定义边界校验、截断。
- `relationship.add`：按关系定义边界截断。
- `fact.set`：仅写已声明事实；值必须布尔，跨夜保留。
- `clue.discover` / `clue.update`：发现或更新已发现线索；`clue.update` 对未发现线索报错。

效果都是纯数据、顺序确定；不执行任意表达式、不联网、不读时钟。

### 4.5 结局声明（`EndingDefinition`）

字段与既有规则：`id`、`kind: 'final' | 'open' | 'cycle'`、`title`、`summary?`、`conditions`、`priority?`（高者先，缺省 0）、`nightId?`（仅该夜可判定）、`maxOccurrences?`、`effects?`、`nextNightId?`。命中列表按优先级降序、同优先级按声明顺序；只结算选中的第一个。`final` 不得带非空后继；`cycle` 必须指定有效后继；`open` 可无后继（进入 `open-ended`）或给可选后继（玩家主动 `continueFromOpenEnding`）；没有命中结局时沿夜班后继/默认后继/开放停顿。最终“没有明确结局”的开放停顿与 `final` 收束同等合法，循环不强迫终止。

### 4.6 拍点编排与可复用病例池（新增）

`NightBeatDefinition` 是以下两类联合，按 `beats[]` 顺序执行：

- **`scripted`**：`{ id, kind: 'scripted', title?, entryNodeId }`。固定主线、教学、交接或兜底；沿本夜 `nodes` 内选项走到 `nextNodeId: null` 后进入下一拍点。
- **`case-pool`**：`{ id, kind: 'case-pool', title?, phase: string, count?: {min,max}, filters?: {tagsAny?, severities?, minDifficulty?, maxDifficulty?, difficultyTiers?}, fallbackNodeId? }`。按阶段和过滤条件从整包病例库抽取，逐个走各自命中的变体节点图；一个遭遇结束回到同一池拍点的下一个待遇病例，队列清空后进入下一拍点。

抽取关键规则（均由引擎实现并有测试）：

1. **整夜 2–4 例硬边界**：病历池夜班至少含一个 `case-pool`；每个池 `count` 必须是整数闭区间且位于 `[2,4]`，省略即 `{min:2,max:4}`，`min > max` 非法。同夜多个池的区间合计必须能与 `[2,4]` 相交，否则 `INVALID_CASE_COUNT`。首次进入任一病例池时在可行总范围内抽一次**整夜总目标 `caseDrawTarget`**，之后跨拍点沿用；每个池的当次配额按剩余需求与后续池上下界约束确定（池配额可为 0 并直接推进）。
2. **准入门槛**：`reviewStatus` 必须在 `scheduler.allowedReviewStatuses`（默认 `['approved']`）；病例 `nightPhases` 省略表示不限阶段，否则必须包含该池 `phase`；`filters` 的 `tagsAny` 命中任一标签（省略/空=不限）、`severities` 命中任一档（省略/空=不限）、数值难度在 `minDifficulty..maxDifficulty`；若声明非空 `difficultyTiers`（v0.8，D-021），有效难度层级须命中任一档（与数值范围同时取交集，省略/空=不限）；`requiresFacts` 全部为真；病例 `conditions` 为真；至少一个变体有权重且条件可用。
3. **同夜不重复与互斥对称**：已入选病例本夜不再进入候选；`excludes` 只要 A 排除 B **或** B 排除 A 就互斥（对称执行，校验禁止自排除与悬空引用）；同一病例即使 `cooldownNights: 0` 也不会在同一夜重复。
4. **跨夜冷却**：`caseHistory[caseId]` 记 `timesEncountered`、`lastNightNumber`、`lastVariantId`。若 `cooldownNights > 0` 且 `当前夜序号 - lastNightNumber <= cooldownNights`，本夜不可再入选；等于冷却期结束后才回队。历史在**抽中并确定变体时**记账（队列中的遭遇到此已计数），所以中途读档不会重复计数或重新抽。
5. **权重**：病例基础 `weight > 0`；组合权重 = `weight × severity倍率 × rarity倍率 × difficulty倍率 × difficultyTier倍率`，未列倍率 1；调度器倍率必须有限非负。v0.8 新增的 `scheduler.weights.difficultyTier` 与原 `difficulty` 倍率独立相乘，不会替代或缩放旧表；任一层级/数值倍率为 0 即可排除候选。权重 ≤ 0 或非有限的组合被排除；按候选声明顺序累加，单次抽样用 `randomValue × total` 落入区间。标签本身不改变权重，只有作者/配置显式给出的非 1 倍率才改变抽取概率。
6. **变体**：`CaseVariantDefinition` 有 `id`、`label?`、`weight?`（缺省 1、>0）、`conditions?`、`entryNodeId`、`nodes[]`（非空，节点/选项/结果/条件/效果按固定节点同规则校验，但引用限于该变体子图与整包变量/事实/线索）。抽出病例后在满足条件的变体中按权重独立抽一次；抽中的 `{caseId, variantId, phase}` 立即进入存档队列。
7. **零候选与回退**：若某池当次配额最终选不到任何病例，使用 `fallbackNodeId`（若有）进入本夜 `nodes` 中的固定兜底节点；否则跳过本拍点。该兜底节点链以 `nextNodeId: null` 结束时直接进入本池之后的下一拍点，不再抽取本池，因此应作为本池的终止兜底分支；`fallbackNodeId` 校验必须是本夜固定节点。后续池仍可继续；一旦已经抽到病例，后续候选不足时不会把已抽配额改抽成回退。固定脚本拍点不消耗病例配额。
8. **保存粒度**：进入 `case-pool` 时一次性抽定该池配额并写入 `pendingCases`/`activeCase`/历史/累计次数；每个病例节点选择后只推进当前遭遇，不重掷。每步后状态可保存/恢复；非法队列、越界 beatIndex、目标与计数矛盾、历史指向不存在病例等都被严格拒绝。

`CaseDefinition` 字段：`id`、`title`、`summary?`、`tags[]`（可为空数组，但所有标签去重非空字符串）、`severity: routine|urgent|critical`、`rarity: common|uncommon|rare`、`difficulty: 1..5`、`difficultyTier?: 'standard' | 'hard' | 'expert'`（v0.8 可选作者标签，见 §20）、`nightPhases?`、`weight > 0`、`cooldownNights >= 0` 整数、`excludes?`、`requiresFacts?`、`conditions?`、`reviewStatus: placeholder|draft|in-review|approved`、`source`、`variants[]`（非空）、`clinicalCaseId?`（指向 `clinical.clinicalCases[].id` 的桥接引用，必须存在；本波仅校验、保存与链接，**不会**在抽中后自动驱动临床内核）。这些字段是**技术契约**，不预设“重病例=高严重度”等医学含义。

### 4.7 种子、随机数与调度器（新增）

- `createRun(compiled, options?)` 的 `seed` 可显式传 `0..4294967295` 的无符号 32 位整数；缺省取 `scheduler.defaultSeed`，再缺省为 `0x4e53484f`（`DEFAULT_RUN_SEED`）。非法种子在创建时报 `GameRuleError`。
- `src/engine/rng.ts`：`mulberry32-v1` 的 `drawRandom(rng)` 是纯函数，返回 `[0,1)` 与推进后的 `{ algorithm, seed, state, draws }`；不是加密随机，不用于安全用途。`weightedPickIndex(weights, randomValue)` 是纯函数。
- 只要包声明了 `cases`、`scheduler` 或任一 `beats` 夜班，`createRun` 就在 `persistent` 中保存 `rng`、`caseHistory` 与 `facts`；仅声明 `facts` 的包至少保存 `facts`。每次抽取（目标数、池配额、选病例、选变体）都即时写回 `rng.state` 与 `draws`；所有随机消费顺序固定（候选/变体按声明顺序），所以重放确定。
- 运行时**禁止** `Math.random()`、用系统时间/响应式调度器/外部数据做随机源；UI 的种子输入只是传给 `createRun` 的显式数据。刷新/读档沿用存档内 `rng.state`，不重掷。
- `scheduler.weights` 可按 `severity`、`rarity`、`difficulty`（旧五档数值）与 v0.8 的 `difficultyTier`（`standard|hard|expert` 层级）配倍率；`allowedReviewStatuses` 只能用于**开发/测试解锁**，正式默认只抽 `approved`，不能借权重/过滤器绕过审校门槛（权重 0 只能进一步排除，不能纳入）。各维度独立可省略，省略等同该维度不额外加权。

### 4.8 事实与来源/审校字段（新增）

- `FactDefinition` 存放长期布尔事实，`initial` 缺省 `false`；`createRun` 为新包建立 `persistent.facts`，`fact.set` 持久更新。事实可用于 `condition.fact`、病例 `requiresFacts`、变体与结局条件；本波未实现“条件型初始事实”或临时事实。
- `CaseDefinition.reviewStatus` 只是运行时筛选标签，`approved` 必须对应医学审校台账（后续 MED 工作包）；本波未实现自动覆盖门禁。
- `CaseDefinition.source` 为必填来源声明：`kind: 'original' | 'licensed' | 'public-domain'`、非空 `attribution`、非空 `license`、可选 `reference`/`notes`。**`licensed` / `public-domain` 必须有非空 `reference`**（可审计出处；不得只写“网上”）；原创也须写明署名与许可。`source` 仅用于内容治理，不进入玩家运行存档，不触发联网。校验错误码为 `INVALID_CASE_SOURCE` / `MISSING_CASE_SOURCE_REFERENCE`。

## 5. 运行态状态模型

全部为普通对象/数组/基础值，JSON 往返；状态扩展字段为可选，保证旧包形状不变：

```text
GameState
├─ schemaVersion: 1
├─ phase: 'in-night' | 'open-ended' | 'concluded'
├─ persistent（跨夜持续，夜晚切换不清空）
│  ├─ variables: Record<id, string|number|boolean>
│  ├─ relationships: Record<id, number>
│  ├─ clues: Record<clueId, { status, discoveredOnNight, updatedOnNight, note? }>
│  ├─ nightsCompleted、loops
│  ├─ rng?: { algorithm, seed, state, draws }
│  ├─ caseHistory?: Record<caseId, { caseId, timesEncountered, lastNightNumber, lastVariantId }>
│  └─ facts?: Record<factId, boolean>
├─ night: null | {
│    nightId, nodeId, visitedNodeIds[], decisionsMade,
│    schedule?: {
│      beatIndex, caseDrawTarget: number|null, casesDrawn,
│      pendingCases: [{ caseId, variantId, phase }],
│      activeCase: null | { caseId, variantId, phase, nodeId, visitedNodeIds[], decisionsMade }
│    }
│  }
├─ endingHistory: [{ endingId, kind, nightId, nightNumber, loopNumber, matchedEndingIds[] }]
├─ lastCompletion: null | { nightId, nightNumber, endingId, kind, matchedEndingIds[], nextNightId }
├─ pendingNextNightId: string | null
└─ clinical?: ClinicalRunState   // 仅当 CompiledContentPack 声明 clinical 时必存在；见 §16
   └─ training?: ClinicalTrainingState  // 仅当入口场景计划绑定 trainingPlanId 时必存在；见 §17
```

不变式：`in-night` 必有 `night`、无待续；`open-ended` 无 `night`，`pendingNextNightId` 非空时可主动继续，为空时停留在该开放态；`concluded` 两者皆无。`nightsCompleted` 只在一夜完整结算后增加；循环结局加 `loops` 并按类型自动续夜或进入可继续的开放态。`schedule` 仅对 `beats` 夜班存在；`caseDrawTarget` 为 `null`（尚未首进病例池）或 2–4；`casesDrawn` 为本夜已抽数且不超过 4；`pendingCases` 不含 `activeCase` 且不与历史本夜重复；`activeCase.nodeId` 必在对应变体中。旧式包的状态不会平白多出 `schedule`/`rng` 等字段。含 `clinical` 的包必须有结构完整的 `clinical` 运行态；不含 `clinical` 的包出现该字段会被拒绝。

> **工作站状态不在上图中（v0.5 现状）**：独立 `WorkstationState` 含 `schemaVersion`、`clockMinute`、`nextSequence`、`nextAuditSequence`、`transactions[]`、`criticalAlerts[]`，支持 JSON 往返；它目前既不是 `GameState` 的字段，也不是 `SaveEnvelope` 的一部分。未来桥接层须把 `GameState + WorkstationState + ClinicalRunState` 作为同一快照保存、同一步校验版本/时钟/来源。不得在 UI 本地另存一份“工作站存档”绕过严格校验。

## 6. 端到端数据流

1. **编写**：NAR 在 `content/cases/<case-id>/case.json` 写单病例（模板、变体、来源、审校标记），在 `content/packs/**` 写夜班/拍点/长线和池编排；EDITOR 在草稿区提供编辑/校验；MED 在 `content/reviews/**` 写侧车审校意见。
2. **校验/编译**：`validateContentPack(json)` 返回问题列表（不抛半截异常、不默默修补）；`compileContentPack` 只接受无错误包，生成不可变索引 `nights/nodes/cases/facts/endings` 等。病例池容量/范围、来源、引用、互斥、变体子图都在这里失败即挡住。
3. **开局**：当前 UI 固定加载 `casePoolDemoPack` 并接收可选种子（正式内容包的注册/接入由 ARCH 后续完成）→ `createRun(compiled, { seed })` → 建立持久变量/关系/线索与已声明事实；若包声明了 `cases`/`scheduler`/`beats`，同时建立 `rng` 与 `caseHistory`；进入含 `beats` 的夜班时才建立该夜 `schedule`；若包声明 `clinical`，同时用 `createClinicalRunState` 建立 `clinical`。开局不抽病例，也不自动开立临床遭遇；直到走到病例池或未来 UI/桥接层显式调用临床动作。
4. **流程推进**：`getActiveBeat`/`getCurrentNode`/`getActiveCaseContext` 告诉 UI 当前拍点、固定节点或病例遭遇；`getChoiceAvailability`/`getAvailableChoices` 给出可选/锁定选项与原因；`applyChoice(state, compiled, choiceId)` 在旧式/固定节点与病例节点间正确分派，校验拍点/节点/遭遇一致性，先完整校验后克隆并应用效果。
5. **病例池触发**：脚本节点到末端 → 进入下一拍点 → 若为 `case-pool`：按 4.6 一步抽目标/配额/病例/变体，写历史/RNG/队列 → 启动首个遭遇；一个遭遇结束 → 下一个 `pendingCases` 或完成本池进入下一拍点；全部拍点结束 → 结算夜班。
6. **夜班结算/结局**：按规则选结局、应用效果、记 `endingHistory`，按 `final/open/cycle` 收束、自动进入下一夜、进入可继续开放或停留；无命中沿后继/默认后继，无后继进入开放停顿。`continueFromOpenEnding` 可继续；新开一局用 `createRun` 重建（不重置旧档以外的任何内容）。
7. **存档**：每次成功转换后 `createSaveEnvelope(state, compiled)` → `serializeSave` → `createBrowserSaveStore(localStorage).save('autosave', ...)`，即 `localStorage['night-shift-unfinished:save:autosave']`（单槽 `autosave`）。读档 `parseSave(serialized, compiled)` 校验格式、版本、包绑定、全量状态与调度不变式；失败显示问题列表，不自动修复、不重掷。
8. **临床流程（并行参考内核，尚未接入 UI）**：NAR/EDITOR 填写 `clinical` 目录与病例 → `compileContentPack` 调用临床静态校验并冻结 → `createRun` 初始化 `state.clinical` → 未来 UI/编排层在玩家操作时调用 `startClinicalEncounter`、`performAssessment`、`orderInvestigation`、`performReassessment`、`requestConsultation`、`requestDisposition`、`completeTemporaryIntervention`、`advanceClinicalTime`、`advanceClinicalRotation`。这些函数只返回新的 `ClinicalRunState`，由调用者写回 `game.clinical` 后再走第 7 步保存。内核不会从 `applyChoice` 自动触发；桥接方式见 §16.3。若入口场景绑定培训计划，`createRun` 同步建立 `clinical.training`，`advanceClinicalRotation` 同一步推进岗位；权限读取接口与解锁只读查询见 §17。
9. **医生工作站事务（v0.5 参考内核，尚未接入 UI/存档）**：UI/桥接层从当前患者遭遇与审校后的 `WorkstationCatalog` 构造草稿 → `createWorkstationDraft`/`updateWorkstationDraft` 只留痕不执行 → `submitWorkstationTransaction` 根据权限/审核要求送入待审核或待执行 → `reviewWorkstationTransaction` 由有权的上级批准或退回 → `advanceWorkstationTime` 在显式推进的分钟上依次结算到期执行、长期医嘱停止、结果生成/回传与（桥接提供的）临床后续 → `acknowledgeWorkstationResult` 显式确认并完成 → `getWorkstationTasks`/`getWorkstationReadModel` 仅按状态派生待办、排序与逾期标志。阶段 3 的桥接由事务 ID/来源引用把工作站回传与 `ClinicalRunState` 的证据/假设/病程相接，具体契约见 §18.5；目前各自为独立状态机，不存在隐含的自动接线。

## 7. 存档与跨夜持久化

- 封套 `{ format: 'night-shift-unfinished-save', schemaVersion: 1, savedAt, packId, packVersion, state }`；`parseSave` 返回 `{ ok: true, envelope, state }` 或 `{ ok: false, errors }`，不抛裸异常给 UI。
- `validateStoredState` 检查：变量/关系/事实的类型、有限性、边界、完整性与已声明引用；线索内容、日期与状态；endingHistory/lastCompletion/phase/pendingNextNightId 一致性；夜班与节点引用；**新调度字段**：RNG 算法、种子/状态为 uint32、`draws` 非负整数；`caseHistory` 的病例、计数夜序号、变体与当前夜上限一致性；`facts` 与声明事实一致；`schedule` 的拍点下标、`caseDrawTarget`、`casesDrawn`、待遇/激活遭遇的病例/变体/阶段/节点/访问记录/决策数、本夜不重复、当前拍点与节点状态匹配、配额边界。声明 `cases`/`scheduler`/`beats` 的包，其存档必须带 `rng`、`caseHistory`、`facts`，含 `beats` 的夜班运行时必须带 `schedule`；仅声明 `facts` 的包必须带完整 `facts`；没有这些特性的旧包仍接受旧的精简形状（存档测试包含两者）。
- **临床字段**：包声明 `clinical` 时 `state.clinical` 必存在，`validateClinicalRunState` 在 `validateStoredState` 内检查运行态（科室/角色/场景/会诊服务/病例引用、角色权限、场景位置、整点和非负时间、唯一 id、证据/假设/处置/转诊/演变/结局枚举、遭遇顺序、转诊等待与已关闭状态等）。`clinical` 运行态内的数据问题统一归到 `state.clinical.*`，`validateState.ts` 仍负责叙事与临床状态的交叉存在性规则。详见 §16.1。
- **培训字段**：`clinical.training` 与场景轮转、入口计划强同步；坏档（缺字段、多字段、版本不符、岗位/下标/履历前缀不一致）一律由 `validateClinicalRunState` 拒绝，不补默认值，见 §17.5。
- **工作站字段（v0.5）**：`WorkstationState` 已设计为可序列化并有独立接口与内核测试，但尚未并入 `SaveEnvelope`/`validateStoredState`。未来接入时必须新增独立版本校验与坏档拒绝测试，保留新引用；在接入前，工作站事务不能随现有 `autosave` 恢复，UI 工作包不得宣称已持久化。
- 存档只保存 `packId + packVersion`，不内嵌整包；换包/换版本会拒绝（除未来显式迁移，当前无迁移器）。损坏或篡改的 RNG/队列不会被“修好”。`localStorage` 不可用的降级与手动导出/多槽/迁移仍是后续工作。

## 8. 静态构建与离线应用壳

- `npm run build`：`tsc --noEmit && vite build`；`base: './'`，产物为普通静态文件，无后端、无运行时远程请求。
- 构建插件按产物内容生成 service worker 预缓存清单；`scripts/check-dist.mjs` 检查 `dist` 必要文件、manifest/SW、无外链与资源路径。manifest 引用本地生成的原创图标；字体、CSS、JS 全在包内。
- 以上只证明构建与静态产物检查；真实浏览器离线刷新、首启/升级缓存与子路径托管验收属于 QA。

## 9. 界面呈现层（当前占位）

`src/ui/App.tsx` 是单页状态投影：标题页固定加载 `casePoolDemoPack`（不提供内容包切换；旧式 `demoPack` 仅保留为引擎/存档回归夹具）、新局与可选种子输入、自动读档/存档；游戏内显示夜班/当前拍点、种子与 RNG 抽取计数、已抽数/目标数、待遇病例队列与当前病例变体（占位标题）、变量/关系/线索与事实 HUD、玩家选项/锁定原因、历史与结局说明、开放继续。当前病例池的占位 UI 只是让调度可实际游玩/观察，不是最终 HUD、夜班编辑器或惊悚演出；**当前 UI 尚未加载 `clinical` 目录或展示患者/医嘱/会诊/转诊/病程界面**，后续归 UI-201。UI 的进一步拆分见任务板与所有权。

## 10. 扩展点与变更触达面

| 需求 | 首选扩展点 | 不应做什么 |
| --- | --- | --- |
| 新变量/关系/事实/数值平衡 | 内容包数据 + 现有 schema | 为单个剧情在 UI/引擎写特判 |
| 新条件/效果/结局语义 | `schema.ts` → `validate.ts` → `compile.ts` → `conditions/effects/engine` → 单测/存档/文档；由 ARCH 记录决策 | 在 UI 里预判或传字符串表达式 |
| 新病例 | `content/cases/**` 单病例模板 + 池编排；NAR/MED 负责内容，不用改引擎 | 复制 demo 冒充正式病例；未审校标 `approved` |
| 新病例筛选/权重维度 | 新增可选 scheduler 字段与校验/索引/测试，默认值保持旧包不变 | 把医学判断写成硬编码权重；更改 RNG 算法而不升版本/不迁移 |
| 病例难度/复杂度分层（v0.8 已预留标签） | 作者在病例元数据标 `difficultyTier`（或继续用旧 `difficulty` 推导）；排班用 `filters.difficultyTiers` / `weights.difficultyTier`，后续 UI 只读 DTO | 把标签当正式难度定稿或医学严重度、替 NAR/MED 定标准；让工程按标签随机加病/扣血/惩罚；硬编码医院专科阈值 |
| 新夜班结构 | `beats` 新增可选字段/新拍点种类需 ADR + 契约版本策略 | 把多夜写死为固定数量或让 UI 驱动流程 |
| 新存档槽/导入导出/迁移 | `persistence/**` + UI；先定格式与兼容/拒绝策略 | 静默丢弃坏档、读档时重掷 RNG、自动改旧档 |
| 编辑器/审校视图 | 草稿/侧车只读/lint，复用公共校验和类型 | 自动把 `reviewStatus` 改 `approved`，改引擎规则 |
| 新科室/会诊服务/检查/处置/演变规则 | `clinicalSchema.ts` + `domain/clinical.ts` 数据字段；语义扩展走 ADR + `clinicalValidate.ts`/kernel 同步 | 在 React 中写死科室列表、医嘱耗时、诊断阈值或科室权限；用 UI 绕过强制会诊 |
| 临床时间/病情恶化/检查释放 | 由 §16.2 的纯时钟与到期事件分发扩展；未来桥接层显式调用 | 用 `setTimeout`/系统时钟驱动病程，或在 render 中改患者数据 |
| 新培训阶段/岗位/带教/轮转计划 | `trainingSchema.ts` + `domain/training.ts` 数据；规则解释在 `clinical/training.ts`、`kernel.ts` 与静态/运行态校验；语义变化先补 ADR | 在 UI 写死“第几夜升主班”、用会诊响应绕过岗位白名单、把真实规培制度当默认数据 |
| 培训岗位解锁病例 / 夜班安排 | 仅在 `training.casePools` / `rotations.unlockedCasePoolIds` / `nightAssignments` 声明，经只读接口读取；自动抽取/换岗桥接另行立项 | 在内容包中暗改全局角色权限；把尚未接入调度器的 `nightAssignments` 宣称为已自动生效 |
| 工作站目录条目（药品、给药途径、频次、检验/影像、会诊/转诊/入院/处置、安全规则与结果模板） | NAR/EDITOR 在 MED 审校的独立 `WorkstationCatalog` 填数据；字段/语义扩展先改 ADR 与 `workstationSchema.ts`/`domain/workstation.ts`，涉及执行回传时同步桥接契约 | 在 React 组件里写死药品、剂量、频次、相互作用、危急值阈值或等待时长；复制真实厂商目录/医嘱套餐/患者数据；由 UI 自定告警级别 |
| 工作站事务与界面工作流 | `domain/workstation.ts` 契约 + `workstation/kernel.ts` 参考实现；后续 WSCORE 维护内核，UI/医生工作站 Worker 只做状态投影与动作调用 | 组件自行改事务状态、按 `setTimeout` 伪造回传/恶化、跳过审核或确认、把自由文本备注当成规则输入 |
| 工作站测试目录与接入 | 独立目录校验后由内核显式接收；未来 `ContentPack.workstation`、`GameState.workstation`、存档封套、调度桥接须一次 ADR + 校验/兼容测试落地 | 未经 ADR 把独立目录混入现有 `clinical`、暗改旧包/旧档形状、声称尚未实现的 UI/持久化已完成 |

## 11. 内容生产与医学审校的集成边界

- **单病例库**：`content/cases/<case-id>/case.json` 是正式 `CaseDefinition` 的唯一事实源（NAR 所有），可附 narrative notes；`content/packs/**` 负责夜班/拍点/池编排与结局（NAR 所有）。两者装配为可运行 `ContentPack` 的构建/导入工具尚未实现，由 ARCH 后续接入；在那之前 demo 仍为 ENGINE fixture。**病例池编排不等于病例包，也不等于正式内容已接入 UI。**
- **草稿/编辑器**：`content/drafts/cases/**`、`content/drafts/pools/**`、`src/editor/cases/**`、`src/editor/pools/**` 归 EDITOR；草稿经校验后由 NAR 验收晋升，EDITOR 不得直接写 `content/cases/**` 或 `content/packs/**`，不得自动核准审校状态。`src/editor` 目前尚未实现。
- **来源与审校**：`source` 由 NAR 据实填写（`licensed`/`public-domain` 必须有 `reference`）；`reviewStatus` 是运行时技术筛选字段，正式默认只抽 `approved`。MED 的结论写 `content/reviews/cases/**`（按 `caseId`/`variantId`/节点定位），NAR 根据意见升版本/修订；MED 不直接改剧情或代码。本波只实现 `source`/`reviewStatus` 字段、校验与默认门控，未实现审校台账解析、自动覆盖门禁或任何真实审校结论。开发用 `demoPoolPack` 使用 `placeholder` 并在自己的 `allowedReviewStatuses` 里显式放开，属于开发解锁，不能作为正式发布配置。
- **难度分层（v0.8 新增，D-021）**：`difficulty: 1..5` 是既有技术标度，`difficultyTier: standard|hard|expert` 是可配置的调度标签，不是医学严重度、真实病情分级或“必须更危险/更耗时”的承诺。主人已确定“可以调大病例的整体难度”；真正的难度来源（多重共存问题、演变/失代偿、时间与资源限制、信息不全等）由 NAR／调研与 MED 共同定义并审校，工程只负责标签校验、筛选、倍率与只读展示契约，不生成正式病例、不新增医学术语，也不因标签或随机结果自动施加惩罚。正式内容上线前应由内容负责人确定分层口径与目标配比，再通过已审校数据配置；本版演示数值仅用于机制测试，不代表最终平衡。
- **审校对象粒度**：病例级元数据、每个变体（权重、条件、节点/选项/效果）、每条事实/线索以及其在池编排里的出现条件，都需能由源文件稳定 id 定位；不要让审校意见只能指向“整包”。
- **临床内容（v0.3 新增）**：`clinical` 目录内的科室与角色权限、每个临床病例的主诉/病史/查体项目、检查耗时与报告延迟、结果及证据权重、假设阈值、临时处置、演变时间窗、会诊意见/接收条件、转诊去向均由 NAR 出草稿、MED 审核，随正式包走 `approved` 门禁。占位夹具仅验证机制，**不得**把其中的数值、单位、时间窗或标签当作真实医学参数。静态校验只能判定结构/引用/可满足性，不能判定临床正确性；§15.5 列出待 MED 审的清单。
- **培训与轮转内容（v0.4 新增）**：培训阶段、岗位称谓与动作白名单、带教督导范围、岗位级强制请示规则、轮转顺序、解锁病例池、夜班-培训安排均须由 NAR 提供原创占位/正式草案，MED 审核其临床与教学表述，且只能作为本项目的虚构规则，不代表真实住培制度。`training` 目录存在时，全部引用、动作交集、规则可满足性和入口计划一致性会在编译期静态拒绝；运行时权限仍由内核重新判定。当前没有培训 UI，也没有自动升阶段/按表现解锁的规则。
- **工作站目录与模拟数据（v0.5 新增）**：`WorkstationCatalog` 中的药品、单位、途径、频次、过敏/相互作用规则、检验/影像项目、会诊/转诊/入院/处置定义、优先级与回传时间盒均为**合成占位目录或经审校的原创内容**，不是临床用药、检验或电子病历模板；正式条目须由 NAR/EDITOR 出草案、MED 审校并升版。参考内核只保证流程留痕、权限/审核、安全告警不可绕过和时序一致，不判断某剂量/相互作用/危急值是否医学正确。界面不得展示或导入真实患者信息、真实院内系统截图/模板或厂商专有素材；`source.kind` 与技术校验不能替代人工审校或真实医疗器械/信息系统合规评估。详见 §18。

## 12. 质量门禁与已知缺口

- 基线命令：`npm run check` = `typecheck`（`tsc --noEmit`）→ `vitest run` → `tsc --noEmit && vite build` → `verify:dist`（`scripts/check-dist.mjs`）。CI 模板待授权接入，远端实际结果不凭模板宣称。
- 测试层次：`tests/smoke.test.ts`（3 例）、`tests/engine.test.ts`（旧式规则/状态/结局 11 例）、`tests/content-validation.test.ts`（包、条件、效果、结局校验 12 例）、`tests/persistence.test.ts`（严格存档/浏览器适配器 14 例）、`tests/case-scheduler.test.ts`（随机病例池 22 例）、`tests/clinical-kernel.test.ts`（临床参考内核 13 例，见 §15.5）、`tests/clinicalFixture.ts`（纯机制占位夹具，非正式病例）、`tests/training.test.ts`（培训/轮转基座 6 例，见 §17.7）；v0.5 的 `tests/workstation-kernel.test.ts`（独立工作站参考内核 11 例，见 §18.4）；`tests/career.test.ts`（职业轨道纯内核、D-020 授权/定位校验、演示目录与逻辑时钟 13 例，见 §19）；v0.8 的 `tests/difficulty.test.ts`（难度分层、旧包兼容、筛选与倍率 10 例，见 §20）。
- 已由增量测试/实现覆盖：v0.3 的临床目录/引用/安全整数/审批边界校验、急诊首诊与轮转计划、单夜多遭遇、病史/查体证据更新、检查耗时与报告延迟、复检取后续结果、假阴性/不确定结构与阈值化假设、临时处置与复评、会诊等待及强制会诊约束、待决转诊按到期状态复核、演变规则时间窗/过期、权限扩张不授予缺失权限、与主夜班一起存档和坏档拒绝；v0.4 的培训目录编译/静态可排班校验、角色∩阶段∩岗位权限、岗位级强制会诊、带教返回、解锁查询、运行态同步和坏档拒绝；v0.5 的独立 `WorkstationCatalog` 静态校验与 `WorkstationState` 参考内核事务流转、权限/上级审核、安全告警确认、审计/修订/取消替代、按优先级时间盒推进与跨夜时钟、异步结果显式确认、危急值提醒和派生待办/逾期；v0.6 的职业目录静态校验、阶段/科室/班次模板/轮转校验、确定性排班展开、逻辑时钟与班次状态机；v0.7（D-020）的当前末期一线授权、初期受监督前史、白班/夜班各 5 班的同权占位轨道、急诊科 6 班次严格主轴与跨科推进；v0.8（D-021）的层级推导/显式标注校验、旧包不迁移等效、难度层级过滤与倍率的独立/组合效果、确定性加权抽样对照。v0.9（D-022）的科普复盘契约/审校来源校验、必读待确认状态机、效果只结算一次、存档恢复与占位界面亦已覆盖。当前 `npm run check` 为 **11 个测试文件、158 个测试通过**，并产出静态构建与产物检查通过。
- 已知缺口：无正式病例/编辑器/审校发布门禁/真实浏览器 E2E/多个随机算法版本迁移/多槽与导入导出；仅 demo 包可玩且示例文本是占位；**临床、规培、工作站与职业轨道均尚未接入可玩主流程的 UI；工作站未接入 `GameState`/`ContentPack`/存档/病例调度或临床内核；职业轨道作为独立纯内核尚未嵌入 `GameState` 或存档，亦未驱动随机池、临床/培训结果、长期能力/多结局**；标题页仅只读预览演示时间线，试玩仍是早期夜班占位切片。临床内容正确性未评估；`npm` 依赖和锁文件只由 ARCH 维护。

## 13. 变更纪律

- 改变公共契约或既有规则语义：先改/补 ADR（与旧条目冲突时追加取代说明，不改写历史），再改 schema/validate/compile/engine，同步存档与性能/性质测试，更新本文、任务板、所有权与 README。
- 保持纯函数、入参不变、失败不半提交、随机只用存档 RNG；新增字段优先可选且提供默认值，避免无故迫使旧包/旧档改形状。若确需 breaking change：提升内容包/存档版本并先定迁移/拒绝策略。
- 任何人提交前运行 `npm run check`（或解释仅文档改动的原因）；只动所有权范围内文件；不输出凭据、不修改其他项目或 DSH。

## 14. 科室、会诊与转诊系统（v0.3 新增）

> 目标：住院医师不是“只守一个科室的一张桌子”，而是在白班、夜班及其他班次接触来自多个科室、由不同专科共同负责的患者（初期规培的受监督阶段仅作前史/对照；当前规培最后一周在授权范围内承担一线工作）。**患者在哪里、患者归谁负责、我们怀疑哪个科室、主角此刻在哪个科室**是四个独立维度。参考 iOS 游戏《生命》仅取“多科室协作 + 连续决策”的方向，不复制其内容、数值、界面或素材。

### 14.1 可配置的科室与岗位

| 契约 | 关键字段 | 设计含义 |
| --- | --- | --- |
| `ClinicalDepartmentDefinition` | `id`、`label`、`description?` | 科室只是数据。正式包可按急诊、心内、神内、普外、儿科、妇产、ICU、检验、影像等配置**占位 id/标签**；引擎不内置名单、层级、床位或排班算法。检验/影像是检查执行科室（`performingDepartmentId`），不强制作为患者所在科室。 |
| `ClinicalRoleDefinition` | `id`、`label`、`permissions: ClinicalActionKind[]` | 白名单权限。`permissionPolicy.playerRoleId` 指向主角角色；本波默认最小角色只有 6 类动作：`assessment.perform`、`investigation.order`、`intervention.temporary`、`reassessment.perform`、`consult.request`、`disposition.request`。正式内容可另配上级/专科角色，但内核只裁决当前主角角色。 |
| `ClinicalVitalDefinition` | `id`、`label`、`unit?`、`initial`、`min?`、`max?` | 体征/观察指标的机制槽位与边界。单位、范围和取值由 MED/NAR 审校后配置；内核不对数值作医学解读。 |
| `ClinicalScenePlanDefinition` | `id`、`label`、`kind`、`entryDepartmentId`、`rotationDepartmentIds?`、`reassessmentMinutes` | `kind` 为 `emergency-first-contact`（急诊首诊）或 `rotation`（轮转）。`rotation` 的 `rotationDepartmentIds` 必填非空；急诊首诊可省略或附加跨科暴露路径。`entryScenePlanId` 选择 `createRun` 采用的计划。 |

**权限与请示边界（机制，不是医学规范）**：动作先看角色基础白名单，再看该动作在当前患者状态下是否命中 `permissionPolicy.mandatoryEscalations[]`。命中的规则要求指定会诊服务已有 `responded` 记录，且该次响应的 `grantsActionKinds` 明确包含正在尝试的动作；仅“请求过”或仅“服务返回了意见”不够。`getClinicalPermissionDecision` 返回 `{ allowed, reason: 'allowed' | 'missing-base-permission' | 'mandatory-escalation-required', unmetRuleIds, requiredConsultServiceIds }` 供 UI 解释锁定；临床动作函数用同一裁决强制执行。**会诊响应只能解除强制升级，永远不能授予角色基础白名单里没有的权限**（`PERMISSION_DENIED`）。哪些操作必须请示、何时请示由内容审校决定，不能由 UI 写死。

### 14.2 患者标签与“同时接触多个科室”

- `ClinicalEncounterState` 在 `startClinicalEncounter` 时从病例克隆标签与初始状态：
  - `ownerDepartmentId`：医疗/行政上当前负责的科室；
  - `locationDepartmentId`：患者当前所在科室/观察地点；省略 `initialLocationDepartmentId` 时取**主角当前轮转科室**（`state.rotation.currentDepartmentId`），可被病例初始位置覆盖以表达“急诊首诊时由其他科转入/留观”；
  - `suspectedDepartmentIds[]`：待查的疑似归属科室，可多个，可随内容预设；第一版内核不自动做贝叶斯科室推断，应由专科会诊意见/证据机制或后续扩展更新；
  - `crossDepartmentTags[]`：跨科标签（如“需多科协作”“检查跨科”等**占位标签**，只是字符串，不是内置临床分类）。
- `ClinicalRunState.encounterOrder` + `encounters` 允许**同一夜同时存在多个 `active` 遭遇**，各自保有体征、证据、医嘱、会诊、转诊和演变；共享 `clockMinute` 但数据隔离。一个门诊/急诊患者被收治到病区，不会把主角从另一个患者身边移走。
- 场景计划只描述**主角的科室暴露路径**：`getClinicalRotationSequence` 展开 `[entryDepartmentId, ...rotationDepartmentIds]`；`advanceClinicalRotation` 只推进主角的 `rotation`（`stepIndex/currentDepartmentId/visitedDepartmentIds`），不搬动已开始的病人，也不推进临床时间或结算到期事件，末尾再推进报 `ROTATION_AT_END`。当前 `createClinicalRunState` 固定采用 `catalog.entryScenePlanId`，尚无在局内切换计划或按夜班拍点自动轮转的桥接器。
- **三种落地手段配合**：① 首诊入口让主角先接急诊/入口患者，再用 `rotationDepartmentIds` 安排病区/专科暴露；② 患者侧 `locationDepartmentId` 与 `ownerDepartmentId` 分离，配合会诊让其他科室参与同一患者；③ 多遭遇并发与转诊收治让主角不因转科丢失已接患者。排班、哪些科室在哪些夜班开放、同时几例由内容/后续调度桥接决定，不能写死为单科室单患者。

### 14.3 会诊请求、等待与意见

1. **服务定义** `ClinicalConsultServiceDefinition`：`{ id, label, departmentId, availabilityWindows: [{ startMinute, endMinute }], responseTimeMinutes }`。时间是相对本次临床运行开始的**绝对分钟闭区间**；服务可配置多个可用窗口与响应耗时。
2. **提出** `requestConsultation(state, catalog, encounterId, serviceId)`：仅 `active` 遭遇；同一服务（未取消记录）每例只能请求一次；病例必须有对应 `consultResponses`。内核按可用窗口计算最早可完成的 `dueAtMinute`：从 `max(clockMinute, window.startMinute)` 起算 `responseTimeMinutes`，必须不晚于窗口结束；当前及后续窗口都放不下时报 `CONSULT_UNAVAILABLE`。成功只创建 `pending` 记录并记日志，**不会立刻给意见**。
3. **等待**：`pending` 期间不能执行被该服务约束的强制会诊动作（`MANDATORY_ESCALATION_REQUIRED`）；UI 应显示“已请求/待响应/预计时间”和可做的替代动作（UI-201）。只有 `advanceClinicalTime` 到达 `dueAtMinute` 时，才转为 `responded`，写入 `respondedAtMinute`，应用 `responses[].evidence`，并让该响应通过 `grantsActionKinds` 解锁对应动作。
4. **会诊意见** `ClinicalConsultResponseDefinition`：`{ id, serviceId, opinion, evidence: [{ hypothesisId, weight }], grantsActionKinds? }`。`opinion` 是供 UI/叙事呈现的审校文本，权重是**整数机制分**，不是概率；响应可更新鉴别假设，也可只给意见。意见文本与授权解耦，不允许 UI 解析自然语言来判定权限。
5. **审校闸门**：静态校验要求每个强制会诊规则的 `requiredConsultServiceId` 至少存在一条响应的 `grantsActionKinds` 含规则涉及动作、服务存在、有效可用窗口可容纳其响应时间；运行态与存档校验检查引用与状态一致，不能靠篡改响应状态绕过。

### 14.4 转诊 / 收治 / 出院 / 转出

`ClinicalDispositionKind = 'admit' | 'refer' | 'discharge' | 'transfer-out'`，由病例的 `dispositionTargets[]` 声明每个目标的规则：

| 字段 | 约定 |
| --- | --- |
| `kind`、`label`、`targetDepartmentId?` | `admit/refer/transfer-out` 必须有已声明目标科室；`discharge` 不得设置目标科室。目标名由内容决定，内核不规定“哪种病该收哪个科”。 |
| `acceptance?: ClinicalPredicate` | 接收条件；省略即无条件。谓词可检查 `all/any/not`、体征阈值、标志、已知发现、假设状态、已响应会诊。 |
| `requiredConsultServiceId?` | 到决定时刻必须已有该服务的 `responded` 记录（`pending` 不算）。与动作级 `mandatoryEscalations` 是两道独立闸门：前者约束某次转诊目标，后者约束主角能否发起某类动作。 |
| `decisionDelayMinutes >= 1` | 从提出到给出决定的等待分钟数；`dueAtMinute = 当前 clockMinute + decisionDelayMinutes`。 |
| `outcomeId`、`rejectionOutcomeId?` | 接收/拒绝时写入请求的 `outcomeId`；仅表示机制结果记录，不自动映射到叙事 `endings`。 |

**状态机**：`requestDisposition` 先校验权限/目标，要求遭遇 `active` 且当前没有 `pending` 处置请求（`DISPOSITION_PENDING`），生成 `pending` 请求但不立即搬床。到 `dueAtMinute` 时，内核以**当时**的患者状态重新判断会诊前提与 `acceptance`：

- 通过 → `accepted`，写 `resolvedAtMinute` 与目标 `outcomeId`，遭遇转为 `admitted | referred | discharged | transferred-out`；非出院目标把 `ownerDepartmentId` 与 `locationDepartmentId` 都设为 `targetDepartmentId`；同时取消该遭遇其余待决医嘱/会诊/转诊并写取消日志。
- 不通过 → `rejected`，记 `resolvedAtMinute` 与可选 `rejectionOutcomeId`；遭遇保持 `active`，之后可再次请求（允许在病情变化后重新尝试）；医嘱/会诊不会仅因一次转诊被拒而取消。

这是“等待接收决定 + 用到期时证据复核”的最小实现；床位占用、排队容量、多级转诊链、拒绝后的替代路径文案由后续内容/CLIN 工作包扩展，不在内核硬编码。

## 15. 真实向诊断模拟（v0.3 新增，机制占位而非医学结论）

> “真实向”指**流程上可信、可追踪、可被内容审校**：信息需要主动采集，检查需要时间，结果可以不确定或前后不一致，证据逐步改变假设，患者不会在玩家思考时静止不动，处置后要再评估，转诊/会诊/收治有协作与等待。这里的所有数值与规则结构仅服务机制验证，**不声称符合任何真实疾病或临床指南**。

### 15.1 一个遭遇内可执行的闭环

```text
病例初始状态（主诉、归属/疑似科室/跨科标签、初始体征/标志/已知发现）
      ↓ startClinicalEncounter
病史/查体 ──耗时 + 日志──► knownFindingIds + evidence 更新假设
开立检验/影像 ──执行耗时──► 生成 pending（readyAt = orderedAt + resultDelay）
      │                           ↓ advanceClinicalTime 到达 readyAt
      │                    released + 结果 evidence 更新假设
      ├─ 允许复检且未到上限 ─► 下一次 attempt 取后续结果
临时处置 ──耗时后结算机制效果（vital/flag）──► 仍需复评/复查，不等于治愈
再评估/任何耗时动作/显式时间推进 ──► 共享时钟到点结算全部遭遇的到期事件与演变规则
会诊请求 ──pending/等待──► 到 dueAt 响应：意见 + evidence + 受限授权
转诊/收治/出院/转出请求 ──等待决定──► 到期按当时状态 accepted / rejected + outcomeId
```

### 15.2 内容定义与运行时职责

- **主诉与病史**：`ClinicalCaseDefinition.chiefComplaint` 为内容字段；`historyAndExams[]` 中 `kind: 'history' | 'exam'` 的评估项由 `performAssessment` 执行一次；耗时 `durationMinutes`，完成后把 `findings[]` 并入已知发现，`evidence[]` 对该遭遇的鉴别假设逐条加权。未采集的病史/查体不会自动出现在状态里。
- **检验/影像**：`ClinicalInvestigationDefinition` 含 `performingDepartmentId`、执行耗时 `durationMinutes`、报告延迟 `resultDelayMinutes`、`allowsRepeat`、`maxOrdersPerEncounter?`、`resultsByAttempt[]`。开立时先推进执行耗时，再记 `orderedAtMinute`、`readyAtMinute = orderedAtMinute + resultDelayMinutes`、`attempt` 与 `resultId`（`pending`）；到达时刻才 `released` 并应用结果证据。检查结果完全由内容按第 n 次开立指定，内核不掷骰、不引入隐藏随机概率：假阴性/不确定是作者编写的 `status` 与 `audit` 机制字段，重复检查可得到后续不同结果（`allowsRepeat`、开立上限、`resultsByAttempt` 超出后沿用最后一项）。**这是可复现的确定性机制占位；概率诊断模型、检验灵敏度/特异度不是本波实现。**
- **结果与假设**：`ClinicalResultDefinition` 为 `{ id, label, status: positive|negative|indeterminate, audit?: true-positive|true-negative|false-positive|false-negative|uncertain|not-applicable, note?, evidence[] }`。`audit` 供作者/MED/复盘，不直接作为常规患者 HUD 的“标准答案”展示。`ClinicalHypothesisDefinition` 有 `label`、`initialScore?`、`supportedAt?`、`againstAt?`、`excludedAt?`。
- **证据更新**：每条证据是 `{ hypothesisId, weight: integer }`（可为负），累加到 `score` 并增加 `evidenceCount`；`status` 按阈值重算，判定顺序为 `score >= supportedAt → supported`，否则 `score <= excludedAt → excluded`，否则 `score <= againstAt → against`，否则 `considered`。**证据分是作者设定的机制分，不是校准概率或似然比**；没有自动“确诊”动作，最终沟通由审校后的叙事呈现。`initialScore` 是初始分，`evidenceCount` 只统计已应用证据条目。
- **临时处置与再评估**：`completeTemporaryIntervention` 消耗 `durationMinutes`、结算 `vital.add | vital.set | flag.set` 并记日志，不自动给出诊断或宣布治愈；`performReassessment` 消耗场景计划的 `reassessmentMinutes`、推进时钟与到期事件并记录 `lastReassessmentAtMinute`。二者都要权限与状态约束；处置后的患者可能因演变规则继续变化，鼓励复评而非一次性按钮通关。
- **病情随时间演变**：`ClinicalEvolutionRuleDefinition` 在遭遇开始后的相对分钟窗口 `[earliestMinute, latestMinute?]` 内生效；`when?` 省略则到窗口起点必触发，否则在窗口内守卫**首次成立**时触发一次并应用 `effects`（`vital.add/set`、`flag.set`）；过了 `latestMinute` 仍未触发则标 `expired`，不执行效果。触发可改变后续守卫并引发同一时刻的下一轮判定（内核迭代到不再触发）；不再活跃的遭遇不触发。真实病例可据此写“观察一段时间无干预则恶化”的**占位机制**，时间窗/效应全由审校后内容决定，不在内核写医疗阈值。
- **专科会诊 / 收治 / 转出与结局**：见 §14.3、§14.4；`outcomes[]` 记录到转诊请求的 `outcomeId` 与事件日志中，供未来的长线映射与 UI 展示。

### 15.3 参考内核函数（`src/clinical/kernel.ts`，由 `src/index.ts` 导出）

| 函数 | 作用 |
| --- | --- |
| `createClinicalRunState(catalog)` | 依据 `entryScenePlanId` 建初始时钟/轮转，无患者。 |
| `startClinicalEncounter(state, catalog, { clinicalCaseId, locationDepartmentId?, sourceCaseKey? })` | 新建一个 `active` 遭遇并返回 `{ state, encounterId }`，可与其他遭遇并存。 |
| `performAssessment` / `orderInvestigation` / `completeTemporaryIntervention` / `performReassessment` | 四类患者动作，推进时钟并更新对应状态。 |
| `requestConsultation` / `requestDisposition` | 创建 `pending` 协作/去向请求，到点等待时钟结算。 |
| `advanceClinicalTime(state, catalog, targetMinute)` | 显式全局时间推进；结算所有活跃遭遇的到期检查、会诊、转诊与演变。 |
| `advanceClinicalRotation` / `getClinicalRotationSequence` | 主角科室暴露路径，不移动患者、不推进时间。 |
| `getClinicalPermissionDecision` / `evaluateClinicalPredicate` | 供 UI/桥接读取权限裁决与谓词结果，不修改状态。 |

所有动作函数是纯函数：不修改入参，先校验后克隆并返回新 state；失败抛带 `code`（`CLINICAL_TRANSITION_ERROR_CODES`）的 `ClinicalTransitionError`，不返回半提交状态。动作不是 HTTP API/React hook；任何未来 UI、命令层或夜班调度器都通过公共出口调用这些函数，并把返回的 `clinical` 写回 `GameState` 再存自动档。

### 15.4 局部运行态（位于 `GameState.clinical`）

```text
ClinicalRunState
├─ schemaVersion: 1, planId, clockMinute, nextSequence
├─ rotation: { stepIndex, currentDepartmentId, visitedDepartmentIds[] }
├─ encounterOrder: encounterId[]           // 声明式顺序决定同刻处理顺序
├─ encounters: Record<encounterId, {
│    clinicalCaseId, sourceCaseKey?, startedAtMinute, status,
│    ownerDepartmentId, locationDepartmentId, suspectedDepartmentIds[], crossDepartmentTags[],
│    vitals{}, flags{}, knownFindingIds[], completedAssessmentIds[],
│    hypothesisOrder[], hypotheses{ hypothesisId: { score, status, evidenceCount } },
│    orders[]（pending/released/cancelled + readyAt/releasedAt）、
│    consultations[]（pending/responded/cancelled + dueAt/respondedAt）、
│    dispositions[]（pending/accepted/rejected/cancelled + dueAt/resolvedAt/outcomeId）、
│    evolutionOrder[], evolution{ ruleId: { status, firedAtMinute? } },
│    lastReassessmentAtMinute
│  }>
└─ journal: [{ atMinute, type, encounterId?, refId? }]  // 与状态一起入档的审计日志
```

`CLINICAL_EVENT_TYPES` 覆盖遭遇开始、轮转、评估、开立/释放检查、假设更新、会诊请求/响应、临时处置、复评、演变触发/过期、转诊请求/接受/拒绝/取消；`refId` 按事件类型指向对应评估/医嘱/会诊/处置/规则/假设 id。`nextSequence` 单调生成 `enc-` / `ord-` / `cons-` / `disp-` 等运行态 id；`sourceCaseKey` 仅记来源，不驱动状态。

### 15.5 “真实感”可测验收点与审校清单

以下每项都应能被自动化测试/审校清单定位；**机制通过 ≠ 医学正确**，正式内容另需 MED 签字。

| 维度 | 可测验收（当前/后续） | 当前状态（v0.3.0） |
| --- | --- | --- |
| 检验结果延迟 | 开立后 `pending`、到期前结果不进入证据；`readyAt = orderedAt + resultDelay`；到点后恰好转 `released` 并更新证据/日志。 | 已实现并测（含 `durationMinutes` 与 `resultDelayMinutes` 分开）。 |
| 不确定/假阴性与复检 | 同一检查不同 `attempt` 可配置不同结果；首检假阴性不宣布排除；复检申请受 `allowsRepeat`/上限约束；每次结果只结算一次。 | 已实现并测（`result-negative` + `audit: false-negative`，随后复检 `result-positive`）。 |
| 证据驱动假设 | 只有实际获得的发现/结果/会诊意见改变对应假设；阈值未到保持 `considered`；跨遭遇不串证据；内核不自动宣布病名。 | 已实现并测（含同夜两例隔离）。 |
| 会诊等待 | 在可用窗口内 `dueAt = max(now, windowStart) + responseTime`；`pending` 时无法执行受限动作；仅到期后响应解锁；空窗口/放不下响应时间 `CONSULT_UNAVAILABLE`；静态规则不可满足被拒。 | 已实现并测。 |
| 收治/转诊等待与接收条件 | 到 `dueAt` 按**当时**状态判定；条件不足先拒后达标可再次请求；接收获新科室与结局记录；拒绝不搬床；同遭遇只允许一个 `pending`。 | 已实现并测。 |
| 病情恶化时间窗 | 演变仅在窗口内且守卫满足时触发一次；窗口未到不动、到最晚仍不满足则 `expired`；触发效果（如指标变化/标志）可在新时间点被后续规则看到。 | 已实现并测（含窗口内触发/过期边界）。 |
| 多科室同时接诊/轮转 | 同一夜多个遭遇并行；全局时钟推进互不丢事件；`suspectedDepartmentIds/crossDepartmentTags` 入态；轮转移动主角而非患者；末尾报错。 | 已实现并测（角色、标签、计划、多遭遇）。 |
| 权限与强制升级 | 白名单动作才可执行；`mandatoryEscalations` 在守卫成立时要求指定会诊已响应且响应授权该动作；扩张不授予缺失基础权限；存档篡改被拒。 | 已实现并测。 |
| 存档/读档 | 临床运行态随主夜班保存；等待中的检查/会诊/转诊、时钟、日志、证据与来源字段往返一致；缺字段、越界数值、非法运行态被 `validateStoredState` 拒绝。 | 已实现并测。 |
| 与病例池/长线/结局/调度桥接 | 病例 `clinicalCaseId` 引用、遭遇 `sourceCaseKey`；临床 outcome 可转成持久变量/事实/线索/叙事结局；夜班调度按模拟时间推进检查/会诊/恶化窗口；跨夜保留/重置策略明确。 | **未实现**；当前仅在 `createRun` 初始化、引擎夜班切换保留与存档校验层接通，桥接契约见 §16.3；归 CLIN-103/ENG-202/QA-201。 |
| 临床正确性/可理解性 | 每条主诉、病史、查体、检查性能、结果概率/不确定、证据方向、处置、监测、恶化/恢复时间窗、会诊意见、收治条件、转出/结局有 MED 审校记录与来源；UI 不把 `audit`/标准答案泄露。 | **未开始**；正式内容全部待 MED 审校，现有夹具只测机制。 |

## 16. 临床运行态、存档、时间与桥接边界

### 16.1 与编译、运行态、存档的衔接（已实现）

- `compileContentPack` 通过 `validateContentPack` 对存在 `clinical` 字段的包运行 `validateClinicalCatalog`，有错误即拒绝编译，并把已校验的目录带入 `CompiledContentPack.clinical`；对 `cases[].clinicalCaseId` 和 `source`、`reviewStatus` 继续按包规则校验。没有 `clinical` 的旧包形状不变。
- `createRun` 仅当 `compiled.clinical` 存在时调用 `createClinicalRunState(catalog)` 写入 `state.clinical`；否则不写该字段。随机池抽中病例时**不**自动开立临床遭遇；未来桥接器需显式调用 `startClinicalEncounter` 并传 `sourceCaseKey`。
- `applyChoice`、`finishNight`、`beginNight`、`continueFromOpenEnding` 等叙事转换保留既有 `clinical` 字段，不丢弃、不重算、不自动推进；跨夜仍保留同一 `clockMinute` 的临床运行态。是否“换夜重置时钟/清空已结束遭遇/新建计划”尚无规则，见 §16.3。
- `validateStoredState` 对含 `clinical` 的包要求 `state.clinical` 存在且严格匹配目录；无该目录的包含 `clinical` 会被拒（`MISSING_CLINICAL_STATE` / `UNKNOWN_CLINICAL_STATE` 等）。`validateClinicalRunState` 检查运行态引用、唯一顺序、时间、权限、证据、医嘱、会诊、转诊与事件日志，坏档不被修补。`parseSave` 仍按包 id+version 绑定，不迁移旧档。`clinical` 字段非可选包进入旧存档会因缺字段被拒，需按版本策略换包或未来迁移器处理，不能静默补默认值。

### 16.2 共享时钟、到期顺序与存档粒度（已实现）

- `clockMinute` 是**本次游戏临床运行开始起的模拟分钟**，非 Unix 时间、不读设备时钟、不因后台/刷新自动流逝。只有显式动作或调用 `advanceClinicalTime(target)` 才推进；目标必须是 `>= 当前` 的整数（否则 `INVALID_TIME`）。存读档保留同一个整数，读档后从保存点继续。
- 每个动作先校验权限/引用/状态，再克隆。耗时动作推进到 `now + duration`（期间可能先结算别的到点事件）；`orderInvestigation` 在执行耗时之后的时刻记 `orderedAt`，报告再等 `resultDelay`；总等待为两者之和。`dueAt`/`readyAt` 落在同一分钟的事件，在时钟首次到达该分钟时一次结算。
- 到达目标前的实现顺序：取最小的未来里程碑 → `clockMinute = milestone` → `processScheduledDue`（按 `encounterOrder`，每例先 pending 医嘱释放、再 pending 会诊响应、再 pending 转诊决定；接受转诊使遭遇关闭则停止该例后续队列）→ `processEvolution`（按 `evolutionOrder` 反复扫描，窗口内满足守卫的规则触发一次，直到某轮无新触发；随后把超过 `latestMinute` 仍未触发的 pending 规则标 `expired`）→ 取下一里程碑；最后在 `targetMinute` 再做一次到期/演变扫描（同刻已处理则无额外变化）。所以同一分钟里检查结果先于演变规则可用。
- 到达时刻的会诊与检查结算在各自遭遇内进行；证据互不串例。关闭或已决定的记录不再重复处理；取消的请求不生效。`journal` 与业务状态一起保存，不独立追加。
- 本波不存真实时间戳。后续若要“离线时间流逝/限时现实等待”需另立 ADR（模拟时钟 vs 系统时间隔离），不能偷偷用 `Date.now()` 破坏可复现与读档一致性。

### 16.3 长线状态、随机池与夜班调度桥接（接口约定；当前未实现，归后续工作包）

当前代码只完成“数据可携带 + 显式调用参考内核”的底层。以下是后续 `src/engine/clinicalBridge.ts`（拟归 ENG/CLIN-103）必须兑现的契约；**在此之前不得对外宣称已自动联动**：

1. **遭遇 ↔ 随机病例池**：池抽中 `CaseDefinition` 后，用其 `clinicalCaseId` 显式启动临床遭遇，写 `sourceCaseKey: { caseId, variantId }`。是否启动、何时启动由未来经 ADR 批准的桥接配置决定（例如新增拍点种类，名称待定，目前没有该字段或运行逻辑）；同一病例重复抽取仍按现有 RNG/队列唯一。叙事节点链与临床流程并行还是卡点衔接由内容配置，不在 kernel 写死。
2. **玩家动作 ↔ 叙事选择**：拟在 `ChoiceDefinition`/效果层增加纯数据“临床动作引用”（尚未定义），或由桥接命令层把未来的只读“可用临床动作”选择器结果映射为 UI 动作；桥接器负责调用 kernel、把新 state 写回、保存、记叙事历史（何时/哪个遭遇/哪个动作）。不得在 React 组件中直接改 `game.clinical`。
3. **时钟 ↔ 夜班调度**：夜班编排以 `advanceClinicalTime` 为唯一推进入口（如换拍点/等待/跨夜前定长推进）；`advanceClinicalRotation` 可由轮转拍点触发。`advanceClinicalTime` 内不调用叙事 `applyChoice`；桥接器在动作返回后读取新产生的结局/日志再触发叙事效果，确保不递归半提交。
4. **临床结局 ↔ 长线持久状态/开放结局**：定义纯数据投影（如 `ClinicalOutcomeSignal { encounterId, sourceCaseKey?, kind, targetId, outcomeId, atMinute }`），由桥接器在 `disposition-resolved` 日志/请求差分中提取，然后**只一次**应用内容声明的叙事效果：`fact.set` / `variable.add|set` / `clue.discover|update` / 声誉/关系，或把结局作为 `EndingDefinition.conditions` 可读取的稳定事实/标记。临床 `outcomes[]` 本身不等于叙事 `endings[]`；避免把数值直接写进 UI 或 kernel。
5. **跨夜与失败保护**：明确哪些临床遭遇/时钟跨夜保留、何时关闭/归档、当日志重放时如何幂等去重。桥接应用部分失败时必须整步回滚（同一事务内先算新叙事+新临床，再返回合并状态，最后统一存档）；跨夜结算和读档校验必须能拒绝重复应用结局或缺失桥接标记的坏档。
6. **长线记忆与线索**：现有运行态中的 `suspectedDepartmentIds/crossDepartmentTags/sourceCaseKey`、`encounters[].dispositions[].outcomeId` 与 `ClinicalRunState.journal` 可作为投影源；`nightId/nightNumber` 与科室排班尚未存在于临床运行态，需由桥接层追加最小字段并升级契约，不能写死在 UI。

这些点由 [task-board.md](./task-board.md) 的 `CLIN-103`、`ENG-202`、`UI-201`、`QA-201` 分拆验收。

## 17. 规培轮转、权限交集与夜班病例解锁（v0.4 新增）

### 17.1 目的与设计边界

本层回答“不同授权阶段的住院医师如何同时接触多科室病人，同时守住权限边界”。初期规培的受监督口径作为前史/对照保留；当前规培最后一周可在授权范围内承担一线工作，但不是无限授权。它不是 §14–§16 的替代，而是在其上加一层**可配置的岗位/培训上下文**：

1. **接触多科室的第一条通路仍是急诊首诊与跨科协作**：患者有归属/疑似科室、跨科标签和当前所在科室（§14.2）；主角位置由临床轮转决定，但不会把其他科室的病人从世界中移走。首诊、会诊、转诊/接收条件仍由既有临床内核处理。
2. **第二条通路是明确声明的轮转**：`ClinicalScenePlan`（`kind: 'rotation'`）可绑定 `trainingPlanId`；`training.rotations[]` 给出岗位所在科室、培训阶段、可联络带教、岗位动作白名单、岗位级强制请示规则与解锁的培训病例池。初始只有一个明确入口岗位；`advanceClinicalRotation` 才进入下一站。
3. **权限是收紧而不是奖励解锁**：有效直接动作 = 主角角色权限 ∩ 当前培训阶段上限 ∩ 当前轮转岗位白名单；会诊响应只能解除已适用的强制会诊规则，不能让会诊“授予”一个基础白名单之外的动作。这样任何阶段都不靠剧情特判越权；末期的一线授权在范围内执行，超出范围仍须请示、会诊或上级审核。
4. **本条增量只提供数据契约、纯函数和运行时状态同步**；不规定真实规培政策、不写正式病例或阈值，不自动根据表现/夜班升阶，也不直接改叙事引擎调度。

### 17.2 内容契约（`src/content/trainingSchema.ts`）

`ClinicalCatalog.training?: ClinicalTrainingCatalog` 为可选字段；只有需要规培/岗位语义的包才声明，旧包和无培训目录的目录形状、运行态与旧档保持兼容。

| 类型 / 字段 | 含义与约束 |
| --- | --- |
| `ClinicalTrainingCatalog` | `entryPlanId`；`stages[]`、`supervisors[]`、`rotations[]`、`plans[]`、`casePools[]`、`nightAssignments[]`。 |
| `ClinicalTrainingStageDefinition` | `id`、`label`、可选 `description`、`permittedActionKinds[]`（该阶段可直接执行的动作上限）。 |
| `ClinicalSupervisorDefinition` | `id`、`label`、`roleLabel`（显示/教学责任称谓，不授予权限）、`departmentIds[]`（可跨科带教但须显式声明且为已声明科室）。 |
| `ClinicalTrainingRotationDefinition` | `id`、`label`、`stageId`、`departmentId`、非空 `supervisorIds[]`（均可解析）、`permittedActionKinds[]`、`escalationRules[]`、`unlockedCasePoolIds[]`。 |
| `ClinicalTrainingEscalationRuleDefinition` | 继承 `ClinicalEscalationRuleDefinition`（`id`、`actionKinds[]`、可选 `when`、`requiredConsultServiceId`、`reasonCode`），新增 `supervisorId`（规则联络的带教，必须在岗位可联络名单中）。 |
| `ClinicalTrainingPlanDefinition` | `id`、`label`、非空不重复的 `rotationIds[]`（轮转岗位顺序；每一站映射到岗位的 `departmentId`）。 |
| `ClinicalTrainingCasePoolDefinition` | `id`、`label`、可选 `description`、非空不重复的 `clinicalCaseIds[]`（必须引用已声明临床病例）、可选无重复 `contentTags[]`（仅元数据，当前不参与抽取）。 |
| `ClinicalTrainingNightAssignmentDefinition` | `id`、`label`、非空不重复 `nightIds[]`（在完整包校验中必须是已声明叙事夜班）、非空不重复 `planIds[]`（已声明培训计划）。**只是安排元数据，不代表某夜会自动进入某岗位。** |

`src/domain/training.ts` 只保存可 JSON 序列化的跨夜状态，不复制目录：

```ts
interface ClinicalTrainingState {
  schemaVersion: 1;
  planId: string;                 // 当前培训计划
  rotationIndex: number;          // 当前岗位在 plan.rotationIds 中的下标
  currentRotationId: string;
  visitedRotationIds: string[];   // 始终等于计划前缀 [0..rotationIndex]
}
```

它位于 `ClinicalRunState.training?`，与 `ClinicalRunState.rotation`（`stepIndex/currentDepartmentId/visitedDepartmentIds`）并存但只有一个规则真源：路径切换必须由 `advanceClinicalRotation` 一步更新两者。旧的无培训计划场景不产生该字段。

### 17.3 编译与静态校验（已实现）

- 入口绑定：`training` 存在时入口场景计划必须为 `rotation` 且绑定 `training.entryPlanId`；`trainingPlanId` 仅可用于 `rotation` 计划且必须解析到已声明培训计划。`entryDepartmentId` 必须等于首个培训岗位的科室；若同时显式给了 `rotationDepartmentIds`，其完整序列必须等于各岗位科室展开结果；不绑培训计划时 `rotation` 仍沿旧规则要求非空 `rotationDepartmentIds`。
- 结构与引用：各目录 id 重复、缺必填字段、未知科室/病例/池/阶段/岗位/计划/带教、空名单或重复引用都会报错（如 `INVALID_TRAINING_*`、`UNKNOWN_TRAINING_*`、`TRAINING_PLAN_DEPARTMENT_MISMATCH`）。`nightIds` 对叙事夜班的完整性在完整内容包校验中检查；单测直接校验目录时允许尚未提供完整夜班集合。
- 静态权限上界：阶段的每个动作必须属于主角角色；每个岗位的每个动作必须同时属于所属阶段与主角角色（`TRAINING_PERMISSION_EXCEEDS_STAGE` / `TRAINING_PERMISSION_EXCEEDS_ROLE`）。运行态仍会独立取交集，不因静态正确而省略检查。
- 岗位规则可排班：规则的动作必须在本岗位白名单内（否则无法触发）；`supervisorId` 已声明且在该岗位名单内；要求的服务必须有可容纳响应时长的可用窗口，并且**当前包内所有临床病例**都有该服务响应且响应授予规则动作。缺响应窗口/响应/授权时报 `UNSATISFIABLE_TRAINING_ESCALATION`。这是保守的包级可满足性检查，不是临床正确性证明；`when` 仍是必须经允许谓词校验的数据表达式。
- 入口培训计划必须是已声明计划；场景科室展开与培训计划不一致时拒绝编译。`compileContentPack` 只有在 `validateClinicalCatalog` 无错误时才会产生 `CompiledContentPack.clinical`。

### 17.4 权限、带教与会诊等待（已实现）

`getClinicalPermissionDecision(state, catalog, encounterId, actionKind)` 是只读判定；各动作函数入口调用同一判定并在不允许时抛带 `code` 的 `GameRuleError` / `ClinicalTransitionError`，因此绕过 UI 也会被拒绝。顺序固定：

1. **基础白名单**：角色不包含动作 → `{ allowed: false, reason: 'missing-base-permission', restrictedBy: 'role' }`；否则若阶段不允许 → `restrictedBy: 'training-stage'`；否则若岗位不允许 → `restrictedBy: 'training-rotation'`。此分支不返回可被响应补足的建议服务。
2. **适用强制请示**：全局 `permissionPolicy.mandatoryEscalations` 加上当前岗位的 `escalationRules`（仅当前岗位生效；带可选 `when` 谓词时先求值）。对每个覆盖该动作的规则，必须存在同一遭遇中 `status === 'responded'`、服务 id 匹配且对应病例响应 `grantsActionKinds` 包含该动作的会诊；`pending/declined/cancelled` 不算。
3. 有未满足规则 → `{ allowed: false, reason: 'mandatory-escalation-required', unmetRuleIds, requiredConsultServiceIds, requiredSupervisorIds, activeTrainingRotationId }`。`requiredSupervisorIds` 只从当前岗位贡献的未满足规则收集，去重保序；直接执行会抛 `MANDATORY_ESCALATION_REQUIRED`，错误含 `ruleIds`。全部满足才 `allowed: true, reason: 'allowed'`。两种结果在培训上下文存在时都带 `activeTrainingRotationId`。

等待体验完全复用 §15/§16 的确定性时钟：`requestConsultation` 本身耗时并计权限；会诊到期由 `advanceClinicalTime` 在到达 `dueAtMinute` 的分钟结算为 `responded` 并写日志。没有真实计时器、实时倒计时或第二套等待队列。带教 id 当前是**责任与叙事路由标识**，不要求另建一个带教排班系统，也不会自动弹消息；UI 应展示“需要联络谁/哪个服务/哪个规则”，何时以及如何请示仍由未来桥接层显式调用会诊。同一会诊响应可能同时满足全局规则与岗位规则；这不扩大基础权限。

### 17.5 生命周期、只读解锁与存档（已实现）

- **初始化**：`createClinicalRunState(catalog)` 在入口计划绑定培训时要求 `training.entryPlanId` 对应计划有效；写入 `training = { schemaVersion: 1, planId, rotationIndex: 0, currentRotationId: rotationIds[0], visitedRotationIds: [rotationIds[0]] }`，同时场景位置从入口科室开始。`createRun` 仅在 `clinical` 存在时调用它；无培训目录的旧包不产生该字段。
- **轮转**：`getClinicalRotationSequence(catalog, planId)` 对绑定培训计划的场景返回各 `rotationIds` 映射的科室序列，否则返回旧的 `[entryDepartmentId, ...rotationDepartmentIds]`。`advanceClinicalRotation(state, catalog)` 克隆后同时推进 `rotation` 与 `training` 并追加 `rotation-advanced` 日志；不移动已开始患者、不推进时钟、不使检查/会诊提前到期，末尾再次调用抛 `ROTATION_AT_END`。培训计划当前固定为入口计划，不支持运行中切换到其他计划或跨夜自动换岗；阶段只随岗位定义切换，没有独立升阶阈值。
- **解析保护**：`resolveActiveTrainingContext(state, catalog)` 只有在培训状态与入口计划、岗位下标、岗位前缀、当前岗位科室、场景 `stepIndex` 全部同步且所有带教可解析时才返回上下文；否则返回 `undefined`。权限判定遇到“目录/状态只存在一边或上下文无效”抛 `INVALID_CLINICAL_STATE`，不会悄悄回退成无培训高权限。
- **可读解锁查询**（不抽病例、不写状态、不改 RNG）：`getUnlockedTrainingCasePoolIds(state, catalog)` 返回当前岗位声明的池 id（保序）；`getUnlockedClinicalCaseIds(state, catalog)` 将已声明池展开为已声明临床病例 id，按池及池内顺序去重；`getTrainingNightAssignmentsForNight(catalog, nightId)` 返回 `{ assignmentId, planIds }[]`，无匹配为 `[]`。这些查询只是未来调度器/编辑器的读取接口；尚未接入叙事抽池、培训池候选过滤或编辑器列表。
- **初始夹具验证的样例路径**：观察岗位不能处置 → 入口科室跟班仍不能处置 → 专科岗位基础白名单允许临时处置，但岗位规则要求先取得专科会诊响应；请求后等待期间仍为 `pending`、权限仍拒绝；到 `dueAtMinute` 结算为 `responded` 后临时处置放行，并复用同一响应满足全局处置规则。该路径是占位夹具行为测试，不是任何病种或规培教学建议。
- **存档**：`clinical.training` 随 `ClinicalRunState` 纳入同一快照。`validateClinicalRunState` 在入口计划绑定培训时要求 `training` 存在、版本正确、`planId` 一致、下标/岗位/履历前缀正确、`rotation.stepIndex === training.rotationIndex`；未绑定培训计划却携带 `training` 也被拒绝。缺字段、错版本、不同步分别以 `INVALID_CLINICAL_STATE` / `CLINICAL_TRAINING_STATE_VERSION` / `INVALID_TRAINING_STATE` 等拒绝，不修补旧档；测试覆盖了含未完成夜班的保存/重读。关闭夜班、开始下一夜等叙事转换保留整块 `clinical`，但不会自行推进时间、换岗或结算培训。
- **未做**：`nightAssignments` 自动应用、表现驱动升阶/解锁、培训池与叙事 `cases[].clinicalCaseId` 的自动匹配、自动触发会诊/带教通知、临床/培训结果写回叙事变量或结局、UI、正式内容审核。派工见任务板 §7；桥接仍受 §16.3 的约束。

### 17.6 变更触达面

- 新增岗位/阶段/规则值：NAR 数据 + MED 审校；不改内核。新增动作种类或规则语义（如“仅某阶段可做”“带教回复超时”）：先补 ADR，再改 `domain/clinical.ts` / `trainingSchema.ts`、`clinicalValidate.ts`、`kernel.ts`、运行态校验与测试。
- 轮转由夜班/节点驱动：未来 ENG 桥接在明确时点调用 `advanceClinicalRotation`，并将时间、患者处置与叙事结果作为同一步纯函数事务；不得在 React render 或 `setTimeout` 中改 `state.clinical.training`。
- 专业内容：MED 至少审“各授权阶段的岗位动作上限是否合理、初期受监督前史与末期一线授权的边界、带教职责、请示触发、等待时长/响应延迟、是否将真实病种或制度误写为固定规则”；技术测试只能证明约束一致、可重放、可拒绝坏档。

### 17.7 当前自动化覆盖（`tests/training.test.ts`，6 例）

1. 培训目录可编译，初始化同步场景轮转与首个培训岗位；移除培训目录和绑定后的旧型包仍保持兼容。
2. 有效动作取角色∩阶段∩岗位交集；观察岗位不能处置，入口跟班因岗位白名单不能处置，专科岗位满足规则后放行；会诊响应不能补齐阶段/岗位收紧的动作。
3. 岗位级强制请示随轮转切换，等待中权限仍拒绝，按分钟推进至到期才放行并返回责任带教；轮转不移动既有患者、末尾拒绝继续推进。
4. 当前岗位解锁的培训池/临床病例随轮转变化；夜班绑定只返回元数据且无匹配为空。
5. 含未完成夜班的培训运行态可保存/重读；缺失 `training` 或与场景轮转不同步的坏档被拒绝。
6. 静态校验拒绝越权动作、未知池/病例、不可排班或超出岗位动作的规则、规则带教不在岗位名单、入口不匹配及未知夜班。

完整运行 `npm run check` 另含前述 6 个原有测试文件和静态构建检查；具体数量以实际运行输出为准。

## 18. 医院医生工作站：信息架构、事务与接入契约（v0.5 新增）

> **来源与边界**：主人于 2026-12-26 追加“PC 浏览器端医院医生工作站，参照国内医院医生电脑上的真实工作程序（如开药、安排检查）”。这里取的是医院信息系统常见且可独立设计的**信息层级与闭环**：患者列表 → 病历/体征 → 草稿医嘱与处方 → 提交/审核 → 执行/回传 → 待办/危急值 → 处置与交班。不是对某厂商产品的像素级、字段级或交互级复刻；不使用其截图、logo、商标、图标、配色模板、文案、私有代码、真实医嘱套餐、医保目录或任何真实患者数据。所有可见名称、流程时间与规则由本项目原创的合成/审校数据定义，**不代表任何真实医院的制度、药品目录或医疗建议**。本节定义设计契约；除 §18.4 明列的独立参考内核外，工作台 UI、正式目录、桥接与持久化均为后续工作包。

### 18.1 设计目标与硬约束

1. **先呈现任务，再呈现表单**：住院医师在各班次面对多个科室的患者、异步回传和有限信息；工作台把“当前该做什么、什么正在等、什么已经回来但未确认”做成可见的工作流，而不是一张巨大的无优先级录入表。
2. **同一患者、多个科室视角**：患者列表可由所属科室、当前所在科室、疑似科室、跨科标签、轮转岗位或接诊场景进入；首诊/跟班/专科轮转时同一个患者会出现不同可操作范围。患者归属、疑似科室、标签、当前位置与实际权限是独立维度，不把“选了心内科”当作获得心内科处方权（§14、§17）。
3. **所有角色只能做权限内的事**：医嘱/检查/会诊/转诊/入院/处置一律受角色 ∩ 阶段 ∩ 岗位与内容审校规则约束。当前规培末期的“一线授权”仅指授权范围内可承担一线工作，不等于无限授权；需要上级审核的动作必须待审；无权限动作显示原因与可用的请示路径，不在组件中放行。强制会诊/接收条件由上游临床规则与桥接检查，不能靠工作台 UI 绕过。
4. **医嘱是承诺/申请，不是医学结果**：工作台负责记录、审核、排程、回传标记与留痕；检验数值、诊断假设、病程恶化、会诊意见内容与是否接收由 `ClinicalRunState`/未来服务适配器给出。任何 UI 不得自己编造结果或把“提交了检查”显示成“检查正常”。
5. **所有时间是逻辑分钟**：没有 `Date.now()`、`setTimeout`、`setInterval` 驱动医学流程。界面上的时钟、等待倒计时文案、排序与新状态均从权威状态和共同分钟投影；刷新后不加速、不重掷、不自动生成回传。
6. **数据只来自审校目录**：药品、剂量、单位、途径、频次、过敏/相互作用、检验/影像项目、会诊/转诊/处置类别、各级时间盒、结果/回传规则、提示文案、签名声明都是 `WorkstationCatalog` 数据；UI 只渲染 `messageKey` 对应文案并显示告警等级，不自行推导相互作用、危急值或“正常范围”。代码内只保留测试夹具，不内嵌真实用药方案。

### 18.2 PC 浏览器「医生工作站」信息架构（目标态，尚未实现 UI）

桌面优先，最低按 1280×720 设计并验证 1366×768 常见笔记本；窄屏可降为单列但保持全部功能可达，不依赖悬停。信息分五区，导航与页面标题使用语义地标：

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ 顶栏：虚构医院/夜班与逻辑时间/当前科室或轮转/岗位/权限[开发模拟数据] 待办(危急 n) │
├────────────────┬─────────────────────────────────────┬───────────────────────┤
│ 患者工作列表    │ 患者工作区（选中患者的上下文）        │ 右侧患者摘要/上下文   │
│ 范围与筛选      │ 页签：病历概览｜医嘱与处方｜检验(LIS)  │ 合成姓名/床号/来源     │
│ 待处理/危急置顶 │       影像(PACS/RIS)｜会诊转诊｜病程  │ 归属/疑似/跨科标签     │
│ [患者卡：床号+  │                                     │ 当前可执行权限与原因   │
│  合成名+问题+   │ [当前页签的结构化内容或可编辑草稿]    │ 过敏/用药等只读摘要    │
│  优先级+待办数] │                                     │ 长期线索/关系（授权后）│
├────────────────┴─────────────────────────────────────┴───────────────────────┤
│ 事务托盘 / 待办抽屉：草稿、被退回、待审核、待执行、待回传、已回传待确认、提醒   │
└──────────────────────────────────────────────────────────────────────────────┘
```

| 区域 | 必须包含的信息/动作 | 不允许的做法 |
| --- | --- | --- |
| 顶栏与场景条 | 虚构医院标识（本项目原创）、当前夜班、**逻辑时间**、当前轮转科室/岗位、可用权限摘要、待办计数、危急值置顶入口；持续显示“开发占位/模拟数据”标识 | 冒充真实医院生产系统；显示真实机构品牌、真实医师执业身份或可用的医保/支付入口 |
| 患者工作列表 | 只列当前夜班已接诊/轮转可见患者；按归属/所在/疑似科室、标签、优先级、床号或轮转权限筛选；行内含合成姓名、床号/位置、主要问题摘要、紧急程度、待确认提醒/待办数量；键盘可切换；列表空/过滤空有区别 | 从真实患者库导入；按颜色唯一表达紧急度；把所有随机池未来患者预先展示；允许 UI 用“我怀疑的科室”修改真实归属或权限 |
| 患者概览 | 合成身份/年龄等仅作为病例数据；主诉、现病史/既往史/过敏史等已采集内容；生命体征（最新+趋势时间）、意识/疼痛等审校字段；当前科室归属/疑似/交叉标签、主管团队、轮转可做范围；尚未采集项写“未采集/未知”，不是正常 | 自动补全未采集病史；在无趋势数据时绘制伪造曲线；将占位正常值显示为医学结论；把临床假设当作确诊 |
| 诊断假设/证据 | 从 `ClinicalRunState` 投影的假设状态、支持/反对证据条目、尚未确定的检查；区分“新证据出现”“不确定性”“需要复检”。直接显示内核给出的状态，不杜撰概率 | 让玩家点选一个病名即完成诊断；前端计算贝叶斯概率/权重；隐藏不确定结果与假阴性可能性 |
| 检验 (LIS)/影像 (PACS/RIS) | 可开立项目按类别与优先级；显示已提交、待执行、检查/执行中、待回传、已回传待确认、已确认/完成、被退回、已取消及原因；到点回传后进入显著待办，显式确认；结果引用与报告状态来自临床/适配器 | 用本地定时器“到点自动弹出正常报告”；回传即完成；在参考内核中生成数值；无审校阈值却自动标红；把已确认等同于治愈 |
| 医嘱与处方 | 长期/临时区分；药品、剂量、单位、途径、频次、可选备注；非药物医嘱/处置；草稿实时字段校验；提交前预览；紧急/常规；安全提示：`blocking` 不可提交，`warning` 必须逐条确认+理由才可继续（若目录允许）；长期医嘱可见执行中/计划停止/停用原因 | 硬编码药名、剂量、频次、相互作用或途径；默认可绕过 blocking；把自由文本备注送入规则求值；不审核即自动激活；处方界面替代真实处方/药师审核 |
| 会诊/转诊/入院/处置 | 选审校目录中服务/去向并填写非空理由；显示可用时段、等待中的会诊/待决转诊、已返回意见或接收决定、未满足条件、下一步可做的再评估/请示；提交、退回、取消按内核规则 | 承诺“发出即到”；在等待中点击出会诊意见；把转诊申请当成已收治；让 UI 代替专科决定接收条件 |
| 草稿与待办托盘 | 跨页保留当前草稿；状态徽章+文字：“草稿/已退回/待上级审核/待执行/执行中/待回传/已回传待确认/已完成/已取消”；每条显示优先级、到期/计划时间、逾期标记（仅派生）；快捷跳转到对应患者/页签 | 把 RESULTED 显示为已完成；在渲染时重新派发或局部写状态；把已保存草稿说成已提交；批量提交时谎称全成全败 |
| 审计/病程时间线 | 只读显示创建、修订、提交、签章声明、审核意见、退回、批准、执行、回传、确认、停用/取消及操作者角色与逻辑时间；与修订/取消记录可定位 | 允许修改或删除历史审计；展示真实员工账号；将模拟签名写成具有法律效力的电子签名 |

**视觉与内容纪律**：采用本项目既定深色医院夜班视觉语言，只借用“表单 + 状态 + 列表 + 时间线”的通用信息系统范式；不宣称还原某真实 HIS/LIS/PACS 的专有布局。由于本作含惊悚/黑色幽默，演出层可以用节奏、声音、文案与灯光营造压力，但危急值、医嘱状态和审核提示必须保持稳定可读，不能用闪烁/故障动画遮蔽关键信息。

### 18.3 玩家闭环与状态机（目标流程）

1. **进入工作站**：从急诊首诊、病房接班或轮转任务进入一位合成患者；桥接层分配 `encounterId` 并绑定 `clinicalCaseId`、当前患者/病例、当前岗位与可操作动作。患者可能归属其他科室或带跨科标签；玩家可浏览摘要与自己的待办，不能越权开立。
2. **评估与决定**：采集主诉/病史/查体（`performAssessment`），按需开立检查/检验/会诊；新结果以证据更新鉴别假设（§15），未完成信息显示为未知。需要上级决定时可发起请示/会诊并等待，权限记录随培训轮转更新。
3. **起草**：在医嘱/处方/检查/会诊等页填写结构化草稿；`createWorkstationDraft` / `updateWorkstationDraft` 仅验证并留痕，不占执行时间、不生效。任何 UI 选择都转换为白名单中的目录 `id` 和数值，备注只是展示文本。
4. **提交与电子审核（模拟）**：`submitWorkstationTransaction` 校验操作者、时点、草稿/退回/修订状态与目录安全规则。创建签署记录并依目录要求或桥接权限层要求进入 `PENDING_REVIEW`；不需要审核的进入 `PENDING_EXECUTION`。部分项目按角色∩阶段∩岗位规则及审校目录要求上级批准，提交者不能审核自己的事务；被退回的草稿可修订后重提，审核历史保留且重提不自动降级。
5. **执行与等待**：上级 `reviewWorkstationTransaction` 批准时按逻辑分钟排执行（`executionDueAtMinute = 批准时刻 + 执行延迟`），退回则回草稿态。`advanceWorkstationTime(state, catalog, toMinute)` 只处理 `<= toMinute` 的到期事件：临时医嘱/无需回传项目在到期执行后完成；长期医嘱在到期执行后 `ACTIVE`（跨夜保留，可设计划停止时刻）；需回传项目在到期执行后 `PENDING_RESULT` 并排 `resultDueAtMinute`。这是流程排程，不代表真实药物的药代/起效时间。
6. **回传、确认与临床处理**：到 `resultDueAtMinute` 后只是 `RESULTED` + 回传标记，必须由有权限的临床角色在匹配的逻辑分钟 `acknowledgeWorkstationResult` 才 `COMPLETED`。审校过的结果规则/桥接适配器可把检验数值、报告或会诊条件写回临床状态，以事务/回传引用定位；桥接应防止重复应用同一条结果。危急值/病情恶化由系统或服务角色经 `raiseWorkstationCriticalAlert` 触发（`critical-result` / `clinical-deterioration`），置顶待办直至有权限的人确认；确认是“已知悉”，不等于病情解决，也不自动改变临床状态或完成原事务。
7. **变更、停用与交班**：未提交草稿可带原因修订，旧载荷进入 `revisions[]`；已提交事务不能被原地重写，只能按允许状态取消/停用并保留签名、审核、取消记录，再用新草稿/新事务 `replacesTransactionId` 建立**软引用**替代关系。完成或已有回传的事务不可取消。长期医嘱跨夜处于 `ACTIVE` 时仍是长线待办；下一班必须能继续看到并处理。交班/夜班结算时未确认回传、审核中/待执行/执行中/ACTIVE 或危急提醒的保留、暂停或升级策略属于桥接产品规则，**不得默认清空或静默算完成**。

统一生命周期（`WorkstationTransactionStatus`，实现以 `src/domain/workstation.ts` 为准）：

```text
                ┌──────────── 修订（留痕 revisions）
                ▼
DRAFT ──提交──► PENDING_REVIEW ──批准──► PENDING_EXECUTION ──到期──► COMPLETED（临时/无需回传）
  ▲                  │                          │
  └── RETURNED ◄─退回─┘                          ├─长期──► ACTIVE ──到期或停用──► COMPLETED
                                                └─需回传─► PENDING_RESULT ──到期──► RESULTED
                                                                                   │显式确认
                                                                                   ▼
                                                                               COMPLETED
未完结且允许取消的事务 ──带理由取消/停用──► CANCELLED（RESULTED/COMPLETED 不可取消）
```

**优先级与时间盒**：`routine` / `urgent` 的 `executionDelayMinutes`、`resultDelayMinutes`、长期 `activeDurationMinutes` 由目录条目+优先级决定，不在组件里写分钟数。预览“预计何时回传”只是按当前目录的计算，实际以状态为准；到点回传后若一直未确认，待办读模型以 `dueAtMinute < clockMinute` 派生 `overdue`，不改写业务状态。危急提醒在待办排序中始终最高，其余按紧急>常规、到期/创建顺序确定性排列（细节见 §18.4 与内核）。

### 18.4 已落盘的独立参考内核（v0.5 实现范围）

文件与归属：`src/domain/workstation.ts`（纯数据类型/常量，ARCH）、`src/content/workstationSchema.ts`（目录静态校验，ARCH）、`src/workstation/kernel.ts`（参考内核，初始基线与后续维护见 ownership）、`tests/workstation-kernel.test.ts`（11 个合成夹具测试）。三者经 `src/index.ts` 导出。**本波没有新建真正药品/检查目录、没有新增 React 工作站组件、没有接入应用入口或现有 UI，也没有把工作站状态并入出生/存档/夜班引擎。**

已实现的契约与函数：

- 目录（`WorkstationCatalog`）：带版本/来源/审校标记的词汇表（单位、途径、频次）、药品（允许的单位/途径/频次集合）、非药物医嘱与通用服务定义（lab、imaging、consult、referral、admission、disposition）、每种优先级的时间盒与回传延迟、审核要求（`none`/`supervisor`）、回传模式（`none`/`required`）、药品过敏/相互作用/剂量范围安全规则（`blocking` 不可覆盖，`warning` 需逐条确认与理由，规则可带消息 key）、可选的审校提醒文案键，以及指向临床目录条目的可选 `sourceRef`。`validateWorkstationCatalog` 只接受结构/引用/可满足性无错误的目录；它是静态约束，不验证临床正确性。**尚未实现**目录级“签名声明表”与按角色配置的 override 权限；当前 `WorkstationSignature.statementId` 由内核使用默认 `'submission'`，warning 的覆盖仅记录理由与操作者。
- 草稿/提交/审核/取消：`createWorkstationState`、`createWorkstationDraft`、`updateWorkstationDraft`、`submitWorkstationTransaction`、`reviewWorkstationTransaction`、`cancelWorkstationTransaction`；审阅与权限细节以实际函数签名为准。`WorkstationActor` 的 `clinician`/`supervisor`/`service`/`system` 是粗粒度流程角色，**不是身份认证**；可信桥接必须从会话/规培权限层构造，不能让 UI 传 `role: 'supervisor'` 自批。提交人不能批准自己的事务；已要求审核的事务重提不自动取消审核要求；每次批准/退回/提交签章/执行/回传/确认/取消按序写 `audit[]`，草稿修订保留 `revisions[]`，替换只保存 `replacesTransactionId`。
- 调度/结果/危急值：`advanceWorkstationTime` 按逻辑分钟推进并不可回拨；同分钟到期事件按固定顺序（先执行到期、再长期到期、再回传到期，同类型按事务序号）反复结算以支持零延迟级联，跨多夜保持。`acknowledgeWorkstationResult` 只在 `RESULTED` 且 `atMinute === clockMinute` 时完成并记确认人/备注；`raiseWorkstationCriticalAlert` 只允许 service/system 角色；`acknowledgeWorkstationCriticalAlert` 确认提醒；`getWorkstationTasks` / `getWorkstationReadModel` 纯派生待办、排序与逾期，不往状态写第二份派生表。
- 结果内容边界：`WorkstationResult` 仅证明回传时点已到，可带 `resultRef`，不携带检验数值、诊断或会诊意见正文；这些属于临床状态或桥接适配器。参考内核不实现假阴性/不确定结果/复检/恶化时间窗——对应机制在 §15 的临床内核，由桥接关联，见 §18.5。
- 错误与不可变性：所有命令先校验后克隆，失败抛带 `code` 的独立 `WorkstationRuleError`（`WORKSTATION_*`，不复用叙事引擎的 `GameRuleError`），不部分提交；`tests/workstation-kernel.test.ts` 的 11 例使用完全合成的原创测试目录，覆盖上述流转、审核/权限、告警、取消/替代、同分钟级联、回传确认、待办派生。v0.5 引入时为 8 个测试文件、92 项测试；v0.9 全仓为 11 个测试文件、158 项测试通过（新增 D-022 科普契约与流程 43 项，详见 §21）。

### 18.5 与病例池、诊断状态机、跨夜存档/回放和事件调度的桥接契约（待实现）

以下是 ENG/WSCORE/UI 工作包必须遵守的接口与数据流约定；除 §18.4 外尚未编码，不宣称已可运行。

```ts
// 目标态类型名（尚未实现；经 ADR 后放 domain/ 并由公共出口导出）
interface WorkstationSessionContext {
  encounterId: string;            // 与 clinical encounter / 叙事 activeCase 的稳定关联键
  caseId: string;                 // 随机池抽中的 case，而非全部未来池患者
  patientId: string;
  phase: 'first-contact' | 'rotation' | 'follow-up' | 'handover';
  currentDepartmentId: string | null;
  logicalClockMinute: number;     // 必须等于 ClinicalRunState / 权威逻辑时钟
}
type WorkstationCommand =
  | { kind: 'create-draft'; payload: WorkstationOrderPayload; priority: WorkstationPriority }
  | { kind: 'update-draft'; transactionId: string; payload: ...; reason?: string }
  | { kind: 'submit' | 'review' | 'cancel' | 'ack-result' | 'ack-alert' | 'advance'; /* 各自已验证的参数 */ };
// WorkstationGateway 只是计划中的纯/受控接缝：可信层捕获 actor，UI 只发用户意图，不指定 actor.role。
```

1. **内容装配与审校**：未来 `ContentPack` 增加可选 `workstation?: WorkstationCatalog`（或由构建工具装配为经校验的侧车目录并绑定 `packId+version`），不改变旧包形状。NAR 负责病例关联的药品/检查/会诊/转诊/入院/处置目录项与结果规则；EDITOR 提供编辑与目录引用校验；MED 审核药品字段、剂量/途径/频次适用边界、过敏/相互作用告警与 override 权限、检查时间盒与回传延迟、危急值标准、会诊接收条件、请示与审核要求、签名声明。通过审校门禁的目录条目才允许在正式包出现；参考内核仅接收已校验目录。正式内容不能复用真实医院药品字典/套餐原文；每条来源与审校记录可定位。
2. **与随机病例池/夜班调度**：`case-pool` 拍点抽取并激活遭遇后，桥接用 `activeCase` 的病例/变体与当前 `schedule` 创建/恢复对应 `WorkstationSessionContext`；固定/主线事件也可以显式开启临床遭遇。抽取概率仍只由 `persistence.rng`（§4.7）控制，工作台内不发生随机抽取，不因刷新/开单个患者重新抽病例。未来 `nightAssignments`/轮转只读查询决定当前岗位可用的工作站动作与患者可见范围（§17）。
3. **与诊断/病程状态机共用一条时间线**：桥接在一次纯事务中先调用 `advanceClinicalTime`，再以同一目标分钟 `advanceWorkstationTime`，或统一到一个确定性调度器；两者先后需固定并在测试中验证（建议先由时钟推进到每个到期分钟，先结算临床恶化/结果产生，再结算工作站执行/回传，以免同一分钟漏掉危急值）。无论采用哪种，都不得出现两个时钟分叉。回传仅产生 `RESULTED`，真实数值/报告/会诊意见/接收条件从临床状态/审校适配器读取并写入 `resultRef`；显式确认触发桥接把结果标为“已知悉/可纳入后续决策”，不自动成为诊断结论。
4. **动作到临床命令的显式映射**：未来的受审动作映射表把工作站事务类型连接到临床操作，例如（均为机制示例，不是医学执行规则）：需回传的 lab/imaging 在 `executedAtMinute` 关联临床开立/预排结果；consult 提交到等待响应并可产生会诊意见；referral/admission 关联接收条件和待决转诊；disposition 关联去向/出院等受控动作；medication/general-order 的长期医嘱只在 `ACTIVE` 期计入桥接的“当前医嘱”只读摘要，提醒规则是否把给药作为临床动作必须由审校内容明确。未映射/未审校条目不自动影响临床变量；桥接在重放/读档后依据幂等键（事务 ID + 修订/结果引用）避免重复施加同一效果。工作台内核本身不实现这些副作用。
5. **危急值/恶化与回传未到**：`critical-result` 由审校结果规则在适配器产生结果时触发，`clinical-deterioration` 由临床病程达到条件时触发；两者都调用 `raiseWorkstationCriticalAlert`，带来源/事务引用。`overdue` 仅是应回传未回传的派生提醒；真正迟到/失联的模拟必须由未来调度器在固定到期分钟产生可追溯事件和临床后果，不能只在界面把时间变红。日程/插队/取消必须改变待办和事件计划；当前尚未实现。
6. **与长线状态/结局衔接**：长期 `ACTIVE` 医嘱、未确认回传、待审/待执行/待回传、待决会诊/转诊、危急提醒确认状态应随遭遇/夜班保留到下一夜（不因 `finishNight` 清空）；跨夜保留哪些、以何规则结算由桥接与内容决定。桥接从已确认的遭遇/结局/长期医嘱/不良事件映射到现有 `variables`、`relationships`、`facts`、`clues`、`endingHistory` 与 `CaseScheduleState`；禁止在 React 或工作台内直接改结局。闭环至少支持：接诊 → 开立/审核 → 等待与执行 → 回传确认 → 证据/假设更新或复检 → 会诊/转诊/收治 → 处置/再评估 → 遭遇关闭 → 结局/交接延续。无明确最终结局时仍可进入原有开放停顿，未完结医嘱作为可展示的长期线索/负担，不必强行“治好/死亡”终章。
7. **保存、读档与回放**：目标快照为 `SaveEnvelope.state = { ...GameState, clinical, workstation? }`（具体嵌入形状提升存档 schema/版本后经 ADR 确认）；`workstation` 与内容包 `id + version`、目录版本绑定。读档必须严格验证 `WorkstationState` 并交叉检查：`clockMinute` 与权威逻辑时间一致、`encounterId` 指向存在/允许的遭遇、长期事务状态与计划停止时刻、审核与签名/修订/取消自洽、序号不重复、回传引用不被伪造、岗位权限未被存档越权。旧包/无工作站存档保持兼容；坏档报错不修复。回放/重放使用相同目录、初始状态、种子与显式命令序列（含逻辑分钟和可信角色）应确定性得到相同事务/审计/待办；同一命令重放不得二次执行或二次施加临床效果。当前未实现命令日志、迁移器或跨版本回放，不能宣称已支持。

### 18.6 权限、审校与界面防呆/无障碍验收

- **业务权限边界**：参考内核的 `WorkstationActorRole` 只区分 clinician/supervisor/service/system 与“提交者≠审核者”。住院医师按当前阶段授权能安全地查看自己轮转/接诊范围内患者、起草与提交允许的项目、确认自己有权确认的回传；当前规培末期可在授权范围内承担一线工作，初期受监督阶段仅作前史/对照。哪些药/检查/会诊/转诊/入院/处置需上级审核或禁止，由 `training` 权限层、D-020 职业授权口径与审校目录共同约束，并映射到内核审核要求（权限层可以追加审核，不能绕过目录强制审核，见内核测试）。超范围操作必须由可信桥接拒绝；UI 禁用/隐藏只是提示，不是安全边界。
- **真实感是流程可验证，不是堆表单**：验收需演示并记录：常规/紧急执行或回传时间不同；同一分钟多个到期事件确定性结算；报告到点先待确认，显式确认才完成；被退回的草稿修订重提保留历史且重新审核；已提交内容的修改走取消/停用 + 新单替代；长期医嘱跨夜仍 ACTIVE；错误/无权限/超时操作被拒绝且不半提交；回传丢失/逾期可由读模型发现（真正的迟到/失联事件由后续调度器实现）。
- **界面状态与错误防呆**：任何提交/签署/取消/停用前显示确认摘要（患者、操作、剂量/单位/途径/频次等目录字段、优先级、是否需审核、预计时间）；关键操作可键盘完成；需要 override 的警告必须逐条展开原因说明并填写非空理由，blocking 不提供继续按钮且服务端仍拒绝；多字段错误定位到字段并汇总，保留用户草稿不丢；提交后禁用重复触发直到返回并显示处理中/结果；提交成功返回的显示状态以引擎返回的权威读模型为准，不乐观改成已执行；加载/空/错误/权限不足/过期草稿/目录不可用各有可读状态。保存失败/离线时的草稿恢复与单提交结果不确定性提示属 UI/桥接验收，不可悄悄吞掉。
- **可读性与无障碍（目标验收基准）**：全流程可仅键盘操作（合理 Tab 顺序、可见 focus、Escape 关闭非破坏性浮层但不丢草稿、不使用 Tab 键作为唯一快捷键）；页签/列表/弹窗/提示使用语义角色与可访问名称，动态回传与危急提醒用适当的 live region；颜色不单独表达告警/状态，危急/紧急/常规均有文字/图标/形状与可读对比度；正文与表单支持浏览器 200% 缩放；reduced-motion 禁动画；避免快速闪烁；焦点管理在切患者或新提醒插入时不丢失。真实浏览器自动化/读屏手测留给 UI-301/QA-301。
- **合成数据与隐私**：开发、测试和演示只用合成姓名/床号/病例；工作台必须显示“模拟/开发占位”提示；不得接入或抄录真实 EMR、检验报告、处方、医保或患者数据，不复制厂商商标/界面素材/图标；测试夹具中的药名/服务名与数值只能是原创占位且明确非医疗建议。未来若引入真实公开药品通用名等事实信息，须 MED 审核并记录来源，不能与参考目录混称。

### 18.7 当前未完成清单与派工指针

- **已实现**：§18.4 的独立纯函数参考内核/目录静态校验、11 例测试、公共出口与本节约定。
- **未实现**：医生工作站任何 React UI/路由/快捷键；正式 `workstation` 内容目录与医学审校结果；与 `GameState`/`ClinicalRunState`/`ContentPack`/`SaveEnvelope` 的自动接线；结果/医嘱/会诊回传的实际临床效果映射、逾时/失联调度事件；命令日志/回放、迁移器；真实浏览器 E2E/无障碍/离线验收。
- **派工与验收**：见 [task-board.md](./task-board.md) §8（第 0.4 波增量：UI/医生工作站、WSCORE、EDITOR、NAR、MED、QA 与 ENG 桥接包），文件范围见 [ownership.md](./ownership.md) §3、§5 与 §6。[decisions.md](./decisions.md) D-018 记录本波决策与影响。

## 19. 规培医生职业轨道：规培最后一周、白夜同权与急诊主轴（v0.6 初版，v0.7 按 D-020 更新）

### 19.1 定位升级与兼容边界

- **当前设定（D-020，主人 2026-12-26 15:40 最终口径）**：主角是虚构医院的住院医师，正处于**规培最后一周、即将转为正式医师**。白班与夜班同等重要，都是正式班次；职业轨道在**多个科室轮换**，并以**急诊科为主轴**。**只有初期规培受监督**，该阶段在本目录中仅作前史/授权对照；当前阶段可承担**授权范围内的一线工作**，超出范围仍须请示、会诊或上级审核。D-019 曾用的“从新入职起步/第一年/白班为主/全程受监督”等口径不再是现行设定，仅在决策记录中保留历史。
- **内部命名兼容**：旧 `NightDefinition`、`GameState.night`、`nightId`、`ContentPack.nights` 仍服务早期随机病例池切片，不强行改名破坏旧包与旧档；`package.json`、manifest、标题页和本文档采用新名称。浏览器存储键 `night-shift-unfinished`、存档格式名保留为兼容常量，不能因品牌变化清掉旧存档。
- **已实现 vs 目标态**：已交付独立职业轨道领域模块、授权口径与目录校验、符合 D-020 的合成演示目录、测试和标题页静态预览；**没有**将职业轨道接入 `GameState`、随机池、旧存档或临床/工作站调度。旧可玩切片仍以早期夜班合成占位包运行，标题页明确标注“职业预览未接入可玩叙事”，不得把演示预览宣称为已可玩的完整职业主线。

### 19.2 排班目录契约（`src/domain/career.ts`，`schemaVersion: 1`）

```ts
type ShiftKind = 'day' | 'outpatient' | 'ward-round' | 'emergency' | 'on-duty'
  | 'night' | 'handover' | 'rest' | 'teaching' | 'other';
type ShiftActivity = 'patient-care' | 'rounds' | 'clinic' | 'consultation'
  | 'procedures' | 'documentation' | 'handover' | 'rest' | 'teaching' | 'self-study';
type DepartmentKind = 'emergency' | 'internal-medicine' | 'neurology' | 'surgery'
  | 'pediatrics' | 'obstetrics-gynecology' | 'icu' | 'diagnostics' | 'other';
type CareerAuthorizationMode = 'supervised-training' | 'first-line-authorized';
type CareerDayNightParity = 'equal';

interface CareerStageDefinition {
  id: string; label: string; order: number; summary?: string;
  authorizationMode?: CareerAuthorizationMode;
}

interface CareerPracticeDefinition {
  currentStageId: string;       // 当前规培最后一周阶段
  phaseLabel: string;           // 如“规培最后一周”
  nextRoleLabel: string;        // 如“正式医师”
  shiftPolicy: {
    dayNightParity: CareerDayNightParity;
    anchorDepartmentId: string; // 存在、kind=emergency、实际排班且严格主轴
  };
}

interface CareerScheduleCatalog {
  schemaVersion: 1;
  id: string;
  label: string;
  stages: CareerStageDefinition[];               // 含 authorizationMode（声明 practice 时必填）
  departments: CareerDepartmentDefinition[];      // id, label, kind, summary?
  shiftTemplates: CareerShiftTemplateDefinition[]; // id, label, kind, departmentId, durationMinutes, activities, summary?
  rotations: CareerRotationDefinition[];          // id, label, stageId, departmentId, shiftTemplateIds[]
  track: CareerTrackBlockDefinition[];            // { rotationId, repetitions }[]
  practice?: CareerPracticeDefinition;            // 当前职业定位；旧通用排班夹具可省略
}
```

- **科室是可配置实例**：`DepartmentKind` 提供急诊、内科、神经内科、外科、儿科、妇产科、ICU、检验/影像平台、其他；具体医院可定义多个同 kind 的科室（如心内科与消化内科都是 `internal-medicine`）或神经/妇产/重症等，不要求每个 kind 都出现。班次模板的 `departmentId` 必须属于该 kind 对应科室；轮转的 `departmentId` 必须与所引用每个班次模板的科室一致。
- **授权分层（D-020）**：`CAREER_AUTHORIZATION_PROFILES` 是只读授权说明表。`supervised-training` = 初期规培、受监督、不得独立承担一线工作，仅作前史/对照；`first-line-authorized` = 规培最后一周、不受普遍性带教监督、可在授权范围内承担一线工作。`authorizationMode` 是阶段级标签，不是对具体医嘱/检查/处方的放行；具体动作仍由 §17 培训权限、§18 工作站、临床规则与审校目录取交集决定。当前阶段的授权模式必须是 `first-line-authorized`；目录还须保留至少一个 `supervised-training` 前史阶段。旧通用排班夹具不声明 `practice`，不需要为测试强行加主角设定。
- **当前定位与排班政策**：声明 `practice` 的目录必须同时满足：① `currentStageId` 存在且为 `first-line-authorized`；② 所有阶段均标注合法 `authorizationMode`，且至少一个 `supervised-training` 阶段；③ 当前 `track` 中每个轮转块都引用 `stageId === currentStageId` 的轮转，初期受监督阶段不排入当前轨道；④ 当前轨道至少覆盖两个科室；⑤ `shiftPolicy.dayNightParity === 'equal'`，且当前轨道显式 `kind: 'day'` 与 `kind: 'night'` 的班次数都大于 0 且彼此相等（本版用“展开班次数相等”作为白夜同权的最小结构校验；`emergency`/`on-duty`/`outpatient`/`teaching` 等不混入这两个计数）；⑥ `anchorDepartmentId` 指向存在且 `kind: 'emergency'` 的科室，实际排入当前轨道，且展开班次数严格多于其他任一科室（按 `模板数 × repetitions` 计）。这些是对当前模拟目录的契约，不是对现实医院排班的普遍断言。
- **阶段与轨道**：阶段按 `order` 升序显示/校验，轨道块按 `track` 顺序展开，每块执行 `repetitions` 次该轮转的班次模板序列。阶段晋级由轨道位置驱动，不绑死现实规培年限或考试；D-020 当前目录仅将 `final-week` 排入轨道，早期受监督阶段作为前史；后续能力门槛、晋级事件与多结局由内容层声明并另行评审，不把“规培结束”写死为单一固定结局。
- **班次是完整单位**：`durationMinutes` 为正整数逻辑分钟；`activities` 是非空合法活动列表，`night` 只是 kind，`rest` 卡也可以只是带休息/自学活动的短班次。无 `practice` 的通用目录仍可不含夜班，证明职业引擎机制本身没有把夜班写死。
- **静态校验**：`validateCareerCatalog(input, path='career')` 纯函数返回 `CareerCatalogIssue[]`；未知/重复 id、非法 kind、无效时长、重复或非法活动、跨科模板错配、未知轮转、非安全整数重复次数、空轮转模板列表、当前轨道误排非当前阶段、缺授权标注、把受监督阶段当作当前、缺前史受监督阶段、白夜未同时出现/班次数不等、主轴非急诊/不存在/非严格最多等错误均有稳定错误码。`buildCareerTimeline` 保留运行时拒绝坏目录的防御，不信任类型断言。

### 19.3 确定性时间线与运行态

`buildCareerTimeline(catalog): ScheduledCareerShift[]` 从 0 起全局编号；每个元素含 `index, shiftTemplateId, label, kind, departmentId, departmentLabel, stageId, stageLabel, rotationId, rotationLabel, rotationRepetition, withinRepetitionIndex, activities, startMinute, endMinute, durationMinutes, isLastOfRotationRepetition`。名义 `startMinute/endMinute` 只是从 0 连续累加的轨道参考；实际开始/结束以运行态为准，允许延迟开始或延迟结算。

`CareerState` 是可 JSON 往返的纯数据，**只保存进度、时钟和累计值，时间线由目录确定性重建**：

```ts
interface CareerState {
  schemaVersion: 1;
  catalogId: string;
  nextShiftIndex: number;       // 下一名尚未开始/正在进行的全局班次
  logicalMinute: number;        // 只进不退的职业逻辑时钟
  activeShift: { shiftIndex: number; startedAtMinute: number; scheduledEndMinute: number } | null;
  completedShifts: number;
  completedByKind: Record<string, number>;
  completedByDepartment: Record<string, number>;
  completedByStage: Record<string, number>;
  completedRotationRepetitions: Record<string, number>;
}
```

- `createCareerState(catalog)` 从轨道起点创建状态，首个班次尚未开始，`logicalMinute=0`。
- `advanceCareerClock(state, catalog, toMinute)` 仅单调推进职业逻辑时钟，不自动开始/结束班次。
- `startNextCareerShift(state, catalog)` 在逻辑时钟处开始下一班，记录 `scheduledEndMinute = logicalMinute + durationMinutes`；已有活动班次时拒绝。
- `completeCareerShift(state, catalog)` 仅在 `logicalMinute >= scheduledEndMinute` 时显式完成，推进 `nextShiftIndex` 并累计 kind、department、stage 与该轮转重复完成次数；未到点报 `CAREER_SHIFT_NOT_DUE`。不读取系统时钟，不安排真实 `setTimeout`。
- `assertCareerState(state, catalog)` 严格核对 schema、目录 id、索引/活动班次、时钟、所有计数与已完成轮转重复次数的推导一致性；非法存档直接抛 `CareerModelError`，不静默修复。
- `getCareerOverview(state, catalog)` 返回给 HUD/读模型的只读投影：当前/下一班、当前阶段与科室、总班次、已完成数、`trackComplete`、`remainingMinute`；不写回状态。当前“职业状态”以班次/科室/阶段累计计数为主；知识、临床能力、沟通、抗压、荣誉/信誉、疲劳等数值成长与晋级门槛属于后续桥接/角色属性工作包，不冒充已实现。
- `getCareerAuthorizationProfile(mode)` 返回授权口径（`mode, label, supervised, firstLineAuthorized, description`）：`supervised-training` 仅表示初期受监督前史，`first-line-authorized` 才表示当前末期可承担授权内一线工作；未知 mode 抛 `CAREER_INVALID_CATALOG`。
- `getCareerPracticeOverview(catalog)` 是当前定位的只读投影（`phaseLabel, nextRoleLabel, currentStage, authorization, shiftPolicy`），与班次进度无关，轨道走完后仍可读取；对未声明 `practice` 的旧通用夹具返回 `null`，对坏引用、非急诊主轴、或把受监督阶段当作当前阶段抛 `CAREER_INVALID_CATALOG`。它不写回状态，也不替代具体临床/工作站权限判断。
- **错误码**：`CAREER_INVALID_CATALOG`、`CAREER_INVALID_STATE`、`CAREER_CLOCK_REWIND`、`CAREER_SHIFT_ACTIVE`、`CAREER_NO_ACTIVE_SHIFT`、`CAREER_SHIFT_NOT_DUE`、`CAREER_TRACK_FINISHED`。

### 19.4 演示目录与标题页投影

- `src/content/demoCareerCatalog.ts` 导出 `demoCareerCatalog`（D-020 合成夹具，`id: demo-resident-final-week`）：2 个阶段——`early-residency-supervised` 初期规培受监督（前史/对照）与 `final-week` 规培最后一周（当前，`first-line-authorized`）；6 个科室（急诊、心血管内科、神经内科、儿科、检验影像平台、普通外科）；12 种班次模板、6 个轮转、7 个轨道块，确定性展开 **16 个班次**，全部属于 `final-week`。显式 `kind: day` 5 班、`kind: night` 5 班，白夜同数且都实际被推进；急诊科 6 班（2 个白班+2 个夜班+2 个交接）严格多于其他各科的 2 班；另有儿科门诊/教学、普外门诊、检验影像日/夜窗口等合成占位。全部名称/时长/活动为原创夹具，不代表真实医院制度、规培方案或医学结论。
- `src/ui/App.tsx` 标题页采用《规培医生 / RESIDENT DOCTOR SIMULATOR》品牌，调用 `buildCareerTimeline(demoCareerCatalog)` 与 `getCareerPracticeOverview(demoCareerCatalog)` 做只读静态预览：标题/主视觉说明“规培最后一周、马上转为正式医师、白班夜班同样重要、急诊主轴多科室、授权内一线工作”；三张说明卡与时间线班次标签均来自目录/读模型而非手写数值，白班和夜班在预览中使用同等强调。页面明确标注仍处于工程占位阶段：**可玩入口仍是 `casePoolDemoPack` 的早期合成夜班切片**，不代表完整最后一周主线或正式内容；没有伪造多科室/职业轨道已接入主流程。
- `src/content/demoCareerCatalog.ts` 归 ARCH 维护；`src/domain/career.ts`、`tests/career.test.ts` 的内核实现可由后续 CLIN/CAREER Worker 在所有权约定下接手，公共契约变更经 ARCH。

### 19.5 与现有核心的衔接契约（目标态，当前未接线）

1. **排班 → 班次上下文 → 随机池**：桥接层读取 `getCareerOverview`，把 `stageId, departmentId, kind, shiftTemplateId, rotationId, activities` 作为只读 `ShiftContext` 传给事件/病例选择器。随机病例池可按班次类型/科室/阶段过滤或加权；夜班、日班、门诊、教学、休息各有不同事件包。`persistence.rng` 仍是唯一随机源，抽取结果与班次索引入档；纯休息班不强制抽危重病例，但可以有成长/关系/长线事件。转换后 `rest` 仍可推进时钟与成长结算。
2. **完成班次 → 多轴结算 → 职业发展**：在 `completeCareerShift` 之前（或同一事务）由内容包结算选择/事件效果，写入 `persistent.variables`（如知识、临床、沟通、抗压、荣誉、疲劳）、关系、事实与长期线索；`CareerState` 继续记录客观累计。当前设定是规培最后一周、即将转正，因此后续阶段设计从这一时点向前推进（转正后的白夜班、多科室轮转与长线责任），不重回“从第一年/全程受监督起步”的旧口径。目标扩展可选后续阶段、转正/准入条件与事件引用，并复用现有 `Condition` 评估器；条件未满足时可为开放停顿或继续分支，不自动固定唯一结局。当前只实现轨道位置阶段与静态 `practice` 定位，未实现数值门槛、转正演出、能力成长或多结局分支。
3. **与临床/培训/工作站的衔接**：当班科室、班次类型与阶段授权决定可接诊范围、可执行动作与审核要求（复用 `src/domain/training.ts` 的权限交集与 D-020 `authorizationMode` 职业口径；旧培训基座中偏“受监督新人”的样例只作初期前史或一般权限机制，不作为当前主角的普遍状态）。跨科室患者通过急诊首诊、会诊、转诊和检查回传进入当前班次；`src/clinical` 的异步事件和 `src/workstation` 的事务待办按同一班次逻辑时钟推进。不得在 UI 内另算时钟或重复规则。临床/工作站的参考内核当前也尚未接入排班时钟。
4. **长线与存档**：目标快照为 `GameState` 增加可选 `career?: CareerState` 与 `ContentPack` 增加可选 `career?: CareerScheduleCatalog`（或装配侧车），保存 `catalogId + schemaVersion + pack id/version`；读档必须交叉验证目录与状态。旧包/无 `career` 存档保持原行为。跨班次保留的状态、长期线索、未完事件以及关系/成长均不得在 `finishNight` 或单班结束时清空；没有明确最终结局时，职业轨道结束或阶段过渡可进入 `open` 停顿或继续循环/无终点模式，不能写死为单一固定结局。当前 `createRun`/`finishNight`/存档均不读写 `CareerState`，`CareerState` 只通过独立纯函数校验与 JSON 往返测试。
5. **确定性与回放**：时间线只由目录展开，时钟由调用方显式推进；无 `Date.now()`/`Math.random()`/DOM 依赖。后续录制班次索引、显式命令序列（含时钟增量与 RNG 状态）即可重放；当前没有持久化桥接或回放器，不宣称完成。

### 19.6 可测验收与当前测试

- 目录：通用无 `practice` 夹具合法（含无夜班目录）；坏引用/重复/错配/空列表被定位；D-020 演示目录为 2 阶段/6 科室/12 模板/16 班次，显式白班 5、夜班 5，急诊 6 班次最多，当前轨道全部属于 `final-week`，初期受监督阶段仅保留为前史。声明 `practice` 后校验并拒绝：当前阶段不是一线授权、缺前史受监督阶段、缺授权标注或非法 mode、把前史阶段排入当前轨道、少于两个科室、白夜一类缺席或数量不等、主轴不存在/非急诊/非严格最多、政策不完整。
- 运行态：开始/未到点拒绝完成/到点显式完成/重复开始拒绝/末尾拒绝/累计计数与轮转重复推导/时钟不可回拨/坏存档严格拒绝/JSON 往返；D-020 演示轨道可完整走过 16 班，累计白班 5、夜班 5、急诊 6，完工后当前阶段仍是 `final-week` 且授权仍为 `first-line-authorized`。`tests/career.test.ts` 共 13 项（原 10 项机制/夹具测试 + 3 项 D-020 授权、定位、白夜/主轴验收）；v0.9 全仓 11 个测试文件、158 项通过（D-021 难度 10 项见 §20，D-022 科普契约与流程 43 项见 §21），仍以实际 `npm run check` 输出为准。
- 真实感/长线扩展验收归后续工作包：跨班次随机池、转正后的阶段推进、能力门槛、职业多结局、跨夜存档接线、真实浏览器预览与可访问性见 [task-board.md](./task-board.md) §10（D-020 增补）；历史 v0.6 计划见 §9。

## 20. 病例难度分层与可配置调度（v0.8 新增，D-021）

> 主人于 2026-12-26 明确“可以调大病例的整体难度”。本节只承载**作者标签与调度配置**，机制定位为“可分层、可筛选、可加权”，不是医学上的难度评分标准、自动生成器或随机惩罚器。完整决策与边界见 [decisions.md](./decisions.md) D-021。

### 20.1 三层标签、旧五档与派生规则

- **旧数值轴保留**：`CaseDifficulty = 1 | 2 | 3 | 4 | 5`，`CaseDefinition.difficulty` 仍必填且保持原校验/调度含义；不重定义任何旧值或旧倍率。`CASE_DIFFICULTIES = [1,2,3,4,5]` 为只读常量。
- **新层级轴可选**：`difficultyTier?: CaseDifficultyTier`，`CaseDifficultyTier = 'standard' | 'hard' | 'expert'`，`CASE_DIFFICULTY_TIERS` 固定此顺序。`CASE_DIFFICULTY_TIER_BANDS` 定义 `standard: 1–2`、`hard: 3–4`、`expert: 5`。这些英文枚举是内容数据/配置键，不新增医学名词。
- **推导与覆盖**：`deriveCaseDifficultyTier(difficulty)` 只把旧数值映射到层级；`getCaseDifficultyTier({difficulty, difficultyTier?})` 在显式标签存在时使用显式值，否则使用推导值。`difficultyTier` 省略是正常旧包形态，不自动迁移文件或存档；`compileContentPack` 不重写作者数据，运行筛选/权重时读取有效层级。
- **静态校验**：`difficultyTier` 出现时必须为三枚举之一，否则 `INVALID_CASE_DIFFICULTY_TIER`（`cases[i].difficultyTier`）。合法显式标签必须位于对应数值区间：standard ↔ 1–2、hard ↔ 3–4、expert ↔ 5；矛盾报 `CASE_DIFFICULTY_TIER_MISMATCH`（同路径）。非法数值继续由原难度校验拒绝。二者是同一病例的两条轴，不新增或删除原 `difficulty` 字段。
- **非语义承诺**：`severity` 表示原调度维度，`rarity` 表示原稀有度，`difficulty/difficultyTier` 是作者对病例/遭遇工程复杂度的分层入口；三者互不替代。难度不能由“严重度自动推高”，工程不会凭 expert 标签生成额外病情、并发症、失败率、惩罚或时限。用例夹具只使用 `case-observation` 等合成 id，不写正式病例或医学结论。

### 20.2 调度配置：筛选与倍率

```ts
interface CasePoolFilters {
  tagsAny?: string[];
  severities?: CaseSeverity[];
  minDifficulty?: CaseDifficulty;
  maxDifficulty?: CaseDifficulty;
  difficultyTiers?: CaseDifficultyTier[]; // v0.8：省略/空数组不限；非空命中任一档
}

interface SchedulerWeights {
  severity?: Record<string, number>;
  rarity?: Record<string, number>;
  difficulty?: Record<string, number>;       // 旧五档键，保留默认倍率表
  difficultyTier?: Record<string, number>;   // v0.8：三档键，未列/未配该维度为 1
}
```

- **过滤是准入条件**：`filters.difficultyTiers` 对有效层级取并集（命中任一即通过）；与 `minDifficulty/maxDifficulty` 的交集是“同时满足数值范围与层级集合”。`reviewStatus`、阶段、标签、严重度、事实、条件、变体可用性仍是原准入门槛，本功能不绕过其中任何一个。`difficultyTiers: []` 等同不限制。非数组或含未知值报 `INVALID_CASE_POOL_FILTERS`（定位 `nights[i].beats[j].filters.difficultyTiers`）；旧仅数值过滤完全不变。
- **权重是可选乘法因子**：对通过准入门槛的候选，`multiplier = severity × rarity × difficulty × difficultyTier`（缺失维度/键均默认 1）；组合权重 = `definition.weight × multiplier`。原 `difficulty` 与 `difficultyTier` 同时存在时各自生效并相乘；任一因子为 0 则排除，不保留最小权重。整张 `weights` 省略仍为中性权重；不改变 RNG 算法、候选顺序或声明顺序累加算法。`scheduler.weights.difficultyTier` 仅允许有限非负数值，未知键（不在三档中）或负数/NaN/Infinity 报 `INVALID_SCHEDULER_WEIGHT`（`scheduler.weights.difficultyTier.<key>`）。
- **为什么不用随机惩罚**：标签和倍率只影响“抽到哪种作者的病例”以及队列/概率配比，不会让一个病例在运行中随机变难。整体难度提高应由内容层面更多高复杂度遭遇/多重问题/演变/资源限制承载，并在抽样配置上向 hard/expert 倾斜；这些内容标准由 NAR、调研与 MED 定义，不由引擎硬编码。
- **兼容性**：`ContentPack.schemaVersion` 仍为 1；新增字段全部可选，旧病例省略 `difficultyTier`、旧池省略 `difficultyTiers`、旧权重省略 `difficultyTier` 时行为与原版本相同。`GameState`/存档结构不新增字段；有效层级与倍率仅从同版本内容包确定性推导。演示占位包只为六例加显式 tier，不改数值 `difficulty`、原权重、文本、节点、选项、种子或抽取顺序。

### 20.3 演示、测试、UI 只读接口与未做项

- `src/content/demoPoolPack.ts`（合成开发夹具，非正式病例）显式标出四个 standard 与一个 hard（`case-urgent-call`），无 expert 示范病例；原 `scheduler.weights.difficulty` 五档倍率表不变，新增层级倍率默认全 1，因此不改变可玩占位抽取。`tests/difficulty.test.ts` 用内存内派生/修改的测试夹具验证三档权重/筛选，不向演示包新增正式内容。
- v0.8 落地时已实际通过：`npm run typecheck`；`npx vitest run tests/difficulty.test.ts tests/smoke.test.ts`（13 项：新 10 + 冒烟 3）。当时的全仓基线为 10 个测试文件、115 项测试；该 10 项已保留在 v0.9 的 11 个测试文件、158 项全量结果中，当前验证记录见 §21.6 与 README。
- 后续 UI/编辑器可只读调用公共导出的 `getCaseDifficultyTier(caseDefinition)` 取有效标签，并读取 `CASE_DIFFICULTY_TIERS` / `CASE_DIFFICULTY_TIER_BANDS` 做标签显示、图例或编辑选项；建议中文展示文案由 UI/内容负责人确定，例如“标准 / 进阶 / 高复杂度”只是可选占位译法，不是医学分级。本波**未**在可玩 HUD 显示标签、未提供难度切换开关/预设、未给编辑器加专用表单、未统计实际抽取分布，也未改动任何正式病例、剧情、数值平衡或医学审校入口。调度只影响抽中概率/准入，不强制整包在同夜全部覆盖各 tier；按池配额、冷却、互斥、回退等旧规则执行。
- 后续工作包：`EDITOR-DIFFICULTY` 提供编辑器字段/层级可视化与 pool filters/weights 表单，复用 `validateContentPack` 错误；`NAR/MED-DIFFICULTY` 定义正式难度分层标准与专家/困难夹具（需审校、不做真实患者数据或既定医学评分）；`UI-DIFFICULTY` 显示标签及“概率配置，不是随机惩罚”的规则说明；`QA-DIFFICULTY` 做内容分布观察/配置预设的可复现统计；`ARCH` 仅在需要新增层级语义（例如预设原型、跨层升级、结局加权）时再立 ADR。

## 21. 病例结束后的必读科普复盘（v0.9 新增，D-022）

> **现行运行时勘误（v0.10 / D-023）**：本章 21.4–21.6 的“必读、不可跳过、确认后才推进”是 v0.9 初版历史实现。现行旧夜班引擎在照常结算后把复盘放入 `education.pending` 队列作为邀请；玩家可确认或显式跳过，二者都不重放效果、不改数值、不扣分。职业主线切片不含科普，切片复盘也不是科普。现行契约见 [decisions.md](./decisions.md) D-023 与 §22.7。

> 2026-12-26 主人追加：“冷门知识可以少量加入，但【病例结束要加上科普】。”本章只定义**内容承载、审校元数据、结案后的必读状态机与界面契约**，不写正式科普、不新增医学术语，也不把占位文本当作医学结论。正式内容由 NAR 依据可信资料供稿、MED 审校；工程不设置人类医学顾问，不自行生成或认证医学知识。决策与兼容取舍见 [decisions.md](./decisions.md) D-022。

### 21.1 目标与范围

- **玩家体验目标**：每个声明了科普的病例在处置结果落定后，以一段可读的“病例科普与复盘”解释发生了什么、治疗或处置的理由、常见误区与何时应及时求助；文字面向非专业玩家，避免用术语堆砌提高门槛。可附少量与病例相关的冷知识作为延伸。
- **工程范围**：扩展内容 schema/校验、活动病例阶段、存档严格校验、纯函数引擎、公共导出、主试玩 UI 与合成演示；不改职业轨道/随机池抽取/结算数值/难度倍率，不改其他参考内核接线状态，不引入第三方素材或真实医疗数据。
- **当前已落盘与未落盘**：已落盘的是契约、`awaiting-education` 必读流程、占位演示包、主试玩入口、纯静态 UI 组件与 43 项测试。未落盘的是正式科普内容/真实来源、MED 审校结论、编辑器表单、术语/可读性自动化检查、统一投稿/发布门禁、职业主线接入与真实浏览器 E2E；不得把占位通过测试写成科普已审校或已正式发布。

### 21.2 内容契约

`src/content/schema.ts` 公共类型（`src/index.ts` 通配导出）：

```ts
interface EducationSourceReference {
  id: string;        // 同一段 education 内唯一
  citation: string;  // 可读出处；未审校占位须明确“占位/无外部来源”
  locator?: string;  // 可选章节/页码/内部编号或规范链接，仅作文本
}

interface CaseEducationDefinition {
  title?: string;                // 可选小标题；固定主标题仍为“病例科普与复盘”
  diagnosis_plain: string;       // 用白话解释疾病/问题与本例结论
  red_flags: string[];           // 需要留意的信号
  reasoning: string[];           // 复盘思路：分步解释与理由
  pitfalls: string[];            // 常见误区/认知偏差/易忽略环节
  seek_care_now: string;         // 何时应及时求助
  scope_disclaimer: string;      // 适用范围与边界
  curiosities?: string[];        // 可选、少量延伸冷知识
  source_refs: EducationSourceReference[];
  review_status: ReviewStatus;   // placeholder | draft | in-review | approved
}

interface CaseDefinition {
  // …既有字段不变
  education?: CaseEducationDefinition;
}
```

- **可选是为兼容，不是新内容可省略**：`CaseDefinition.education?` 让 v0.1–v0.8 旧包、旧夹具与旧存档照常运行；产品规则要求新投稿病例、试玩/正式内容均为每个病例提供 `education`。当前 `validateContentPack` 只在字段存在时校验其合法性；编辑器、入库与正式审校门禁的必填策略是后续工作，不在本波把旧包判错。
- **文本即数据**：所有科普字段为纯文本/字符串列表，不执行 HTML/Markdown，不在运行期发起外部请求；`source_refs` 只用于展示和追溯，不自动验证文献真实性。UI 使用固定栏目并对 React 文本转义。原病例的 `title`、`reviewStatus`、`difficultyTier` 等含义不变；科普的 `review_status` 与病例能否被抽取的 `reviewStatus` 独立。
- **少量冷知识**：`curiosities?` 省略或空数组时界面不渲染该栏目；有内容时以独立可选栏目显示在主体之后。它不影响作答、分数、结算、抽取或奖励；工程不设强制数量上限，数量克制、相关性与可读性由 NAR/MED 编辑审校。类别/字段本身不含任何具体医学名词。

### 21.3 静态校验、审校状态与来源

- `validateCaseEducation` 在 `validate.ts` 中由病例校验调用；字段存在时检查对象/数组/必填非空字符串等形态，错误路径定位到 `cases[i].education…`。结构错误用 `INVALID_CASE_EDUCATION`；`review_status` 非法用 `INVALID_EDUCATION_REVIEW_STATUS`；`approved` 但 `source_refs` 为空用 `EDUCATION_SOURCES_REQUIRED`。`placeholder / draft / in-review` 允许暂无来源，占位来源也必须诚实写明不是外部医学依据。
- `approved` 仅表示元数据声明通过审校且至少有来源条目；工程不核验来源质量、证据等级、医学正确性或审校者身份。正式内容须走 MED 审校台账并保留证据；当前演示全为 `placeholder`，只有一个诚实标注的内部编辑占位来源。
- UI 的只读映射在 `EducationView.tsx`：`placeholder` → “开发占位”，`draft` → “草稿”，`in-review` → “审校中”，`approved` → “已标记审校通过”；根元素带 `data-review-status`，附 `role="note"` 的提示，空来源也有“尚未登记来源；当前内容不得视为已审校”提示。`approved` 的提示仍说明是虚构故事中的复盘，不能替代合格医疗专业人员的面诊、诊断或治疗建议。标签文案是工程呈现，不替代内容负责人最终定稿。

### 21.4 状态机：结算一次 → 待读 → 确认 → 原流程继续

`src/domain/state.ts` 新增 `CASE_ENCOUNTER_STAGES = ['in-progress', 'awaiting-education']`、`CaseEncounterStage`，活动病例 `ActiveCaseEncounter.stage?: CaseEncounterStage`；省略等同于旧档 `in-progress`。规范流程：

```text
病例进行中（可选普通拍点/病例内选项）
  └─ 当前病例最后一个选项 applyChoice：结算该选项效果、decisionsMade +1
       ├─ 病例无 education（旧包兼容）→ completeActiveCase → 同夜下一例/下一拍点/夜结算（旧行为）
       └─ 病例有 education → activeCase.stage = 'awaiting-education' → 返回 state（冻结）
                         → 玩家阅读 → acknowledgeCaseEducation → completeActiveCase → 原队列/拍点/夜结算
```

1. **进入待读之前**：普通非末尾选项行为完全不变；当拍点/病例的选择链走到 `nextNodeId === null` 时，`applyChoice` 调内部 `settleEndOfCase`。它只读取活动病例定义：有 `education` 时仅设置 `stage='awaiting-education'` 并返回，不调用 `completeActiveCase`、不推进 schedule 指针、不抽下一例、不推进夜或拍点、不再次结算效果。效果先于复盘生效是明确契约：复盘解释已发生的处置，不是可回退选择的其他分支。
2. **待读期间**：`getCurrentNode(state, compiled)` 返回 `null`；`getAvailableChoices` 与 `getChoiceAvailability` 返回空/无可用项；`applyChoice` 首先检查待读态并以 `GameRuleError('EDUCATION_NOT_ACKNOWLEDGED')` 拒绝，保证不会重复应用效果或跳过。`getPendingCaseEducation(state, compiled)` 仅在 `stage === 'awaiting-education'` 时返回 `PendingCaseEducation`（含活动病例只读上下文、`education`、`nightId`、`nightNumber`），其他状态返回 `null`；待读但找不到活动病例科普的坏状态抛 `INVALID_CASE_ENCOUNTER`。该投影不修改状态、不耗随机数。
3. **确认读完**：`acknowledgeCaseEducation(state, compiled)` 纯函数；无待读时抛 `GameRuleError('NO_PENDING_EDUCATION')`；有则先以同一读取校验，再 `completeActiveCase(cloneState(state), compiled)`。它清除活动病例并严格复用旧结案路径：声明 `nextCase` 时启动下一例，否则按调度回到同夜下一拍点/下一天/进入既有夜结算。确认不重新结算效果、不改队列或已抽变体、不消耗 RNG/种子，不增加决策数；确认后可继续的普通选择照常产生效果。
4. **结束形态不变**：如果确认后进入夜结算/结局评估，沿用 D-008/D-015 的原有规则；科普不会抢先完成病例，也不会改变结算条件或结局优先级。没有 `education` 的旧包/旧夹具不进入待读态，原行为、种子、队列与奖励保持。
5. **多条退出路径都受约束**：因为 `stage` 是 `GameState` 的唯一事实来源，UI 的“返回标题/继续自动存档/刷新页面”只能保存或恢复待读态，不能把活动病例当完成；重新读档时 `getCurrentNode` 仍隐藏且需确认。损坏的存档（非法 stage 或待读时缺 education）应被读档校验拒绝，不能静默降级。

### 21.5 存档、版本与兼容

- `GameState` 仍为既有封套内同一形状增量，存档 `schemaVersion` 保持 1，存储键仍是历史兼容名 `night-shift-unfinished`；无新存档槽或文件。`src/persistence/save.ts` 校验 `schedule.activeCase.stage` 若出现必须是枚举值，`awaiting-education` 时必须能解析对应病例且声明 `education`，否则 `INVALID_CASE_ENCOUNTER`。旧档没有 `stage` 不迁移，按 `in-progress` 解析。
- 内容包 `schemaVersion` 保持 1；`education` 省略是合法旧包形态。`casePoolDemoPack` 原对象完全不变；新 `caseEducationDemoPack` 为独立导出、只是浅拷贝旧包并给六例补占位科普元数据，不覆盖旧包、不改节点/选项/种子/权重/difficulty。原 `casePoolDemoPack` 仍可用于旧行为回归测试。
- 若要强制“所有入库内容必须带已审校科普”，后续应通过编辑器/CLI 入库策略或独立发布校验标志实施，不应直接改旧 schema 必填而破坏已发布包与旧测试；若未来要新增可验证的 reviewedAt/reviewer、教程完成度分析或隐藏冷知识等，须另立 ADR。

### 21.6 主试玩 UI 接入与只读接口

- `src/ui/EducationView.tsx` 是纯展示组件，不读写存档、不直接调引擎；props 为 `pending: PendingCaseEducation` 与 `onAcknowledge: () => void`。固定标题 `h1`“病例科普与复盘”，展示审校标签/提示、对应病例标题/变体/夜数、适用范围、诊断通俗解读、需要留意的信号、常见误区、复盘思路（有序列表）、何时应及时求助、可选冷知识、来源列表与唯一按钮“我已读完，继续”。没有跳过、关闭或进入下一例的点击旁路；键盘可达依赖原生 `button`/语义列表；真实浏览器视觉/屏幕阅读器验收仍由 UI/QA 后续实施。
- `App.tsx` 的主可玩 `compiled` 改为 `caseEducationDemoPack`；`pendingEducation = getPendingCaseEducation(state, compiled)`，当非空时渲染 `EducationView` 替代事件卡，状态栏显示“科普复盘待确认”，提示条与工程占位说明同步。`applyChoice` 之后若得到待读态，commit 状态并提示处置已结算、读完确认再继续；`acknowledgeEducation` 调引擎确认后 commit，由原流程返回下一节点/下一例/夜结算/结局界面。标题页与静态职业预览不读取科普状态，也不宣称已接职业主线。
- `tests/education.test.ts` 43 项覆盖：契约结构、四档审校状态与来源规则、可选冷知识/来源等边界；终局效果只结算一次、待读隐藏节点选项、拒绝直接选择、特殊固定节点与旧包返回 `null`；待读状态拒绝后状态不可变；多夜每例必读且不改变抽取结果/队列/夜计数；待读存档 JSON 往返、旧档省略 stage、非法 stage 或待读却无 education 拒绝；`EducationView` 的静态服务器渲染标题、四状态中文标签/提示、唯一继续按钮、可选栏目显示与空来源提示。它证明工程契约和流程，不证明任何医学知识正确。
- **验证记录**：2026-12-26 v0.9 参数化全量实测见 README“验证状态”；截至本版 `npm run check` 为 **11 个测试文件、158 项测试通过**，Vite 构建与 `verify:dist` 通过。旧 10 文件/115 项全部保留，新增 43 项。真实浏览器交互、正式内容编辑、审校、知识质量与可访问性验收未包含在单测内，明确留待 §12 工作包。

### 21.7 扩展点与后续边界

- **新病例作者**：每例填写完整 `education`，正文用通俗语言，来源可回溯；审校未完成时如实标 `placeholder/draft/in-review`，不要为了通过校验标 `approved` 或编造 citation。`curiosities` 只放少量、有教学意义且不抢主线的延伸，宁缺毋滥。
- **编辑器/入库**：在独立 `src/editor/education/**` 子目录做分字段表单、审校状态与来源列表、实时调用 `validateContentPack` 错误定位；NAR 供稿与 MED 审校分别写自有草稿/审校目录，不并发改共享演示包、App、全局 CSS 或引擎。
- **术语/可读性 QA**：后续由内容/医学与 QA 定义作者清单和低门槛可读性检查（例如术语首次解释、避免未定义缩写、面向非专业玩家）；可做文本统计/敏感词/占位扫描，但不能把自动脚本当医学正确性或审校通过。当前工程不内置医学词典、不编造术语规则。
- **其他内容入口与统一接线**：`caseEducationDemoPack` 仅接主试玩；职业轨道、多科室班次、临床/工作站内核和未来正式编辑器仍须经 ARCH 设计统一桥接，不在本波伪装完成。

---

## 22. 职业主线可玩垂直切片（v0.10，D-024）

> 2026-12-26 主人要求把“规培最后一周”的职业主线从静态预览推进到**真正可玩的主入口**：从第一班开始能一路经过选择、结算、复盘与下一班，白班和夜班等量，跨班次存档可刷新恢复，并保持原创、全合成占位与既有测试。决策见 [decisions.md](./decisions.md) D-024，工作包见 [task-board.md](./task-board.md) §13，路径归属见 [ownership.md](./ownership.md) §11。

### 22.1 范围、入口与数据流

- **主入口**：标题页第一组主动作“进入职业主线试玩切片 →”进入 `src/ui/CareerSliceView.tsx`；标题下方独立的“旧兼容入口”仍可启动 `caseEducationDemoPack` 的早期夜班占位。标题同时检查两套独立存档并分别提示，互不混淆。
- **全合成占位**：`src/content/demoCareerSlicePack.ts` 为 `demoCareerCatalog` 的 16 个实际排班模板各写一个遭遇，共 12 个模板、16 个绑定（同一模板复用同一作者遭遇），每个遭遇 2–4 个选择；文本只谈占位便签、灯、白板、交接等工程情境，不写正式病例、医学术语、诊疗建议或正式结局。职业切片不使用随机种子或 RNG，相同初值、内容包、目录与选择序列必得相同状态。
- **端到端数据流**：纯数据 `CareerSlicePack` + 既有 `CareerScheduleCatalog` → `validateCareerSlicePack` 静态校验 → `createCareerSliceSession` 得到 `CareerSliceState`（内嵌原 `CareerState` 并由既有 `createCareerState(catalog)` 初始化）→ `CareerSliceView` 调 `career`/`slice` 纯函数处理事件 → `serializeCareerSliceSave` / `parseCareerSliceSave` 版本化保存 → React 只读投影出主卡、三项状态、班次进度、当前定位、班次记录、结算增量与复盘确认。UI 不重算规则，不改内容数据，不存第二份事实来源。
- **明确未接**：`CareerSliceState` 不是旧 `GameState`，也不冒充其全量字段；切片没有接入 `clinical`、`training`、`workstation`、随机病例池、难度标签/倍率、来源审校、科普复盘、完整关系/事实/长期线索、正式结局引擎或正式内容包。临床等参考内核仍按各自既有状态独立存在，有待后续正式桥接。

### 22.2 数据契约（`src/career/slice.ts`，经 `src/index.ts` 导出）

```ts
const CAREER_SLICE_SCHEMA_VERSION = 1 as const;
const CAREER_SLICE_STAT_KEYS = ['trust', 'reputation', 'fatigue'] as const;
type CareerSliceStatKey = (typeof CAREER_SLICE_STAT_KEYS)[number];
type CareerSliceStats = Record<CareerSliceStatKey, number>;
type CareerSlicePhase = 'between-shifts' | 'decision' | 'debrief' | 'finished';

interface CareerSliceStatRequirement { min?: number; max?: number }
type CareerSliceRequirement = Partial<Record<CareerSliceStatKey, CareerSliceStatRequirement>>;

interface CareerSliceChoice {
  id: string;
  label: string;
  detail?: string;
  effects: Partial<CareerSliceStats>; // 至少一项非零整数增量；执行时截断到 0..100
  outcome: string;
  requires?: CareerSliceRequirement; // 每项闭区间 [min,max]，至少一个边界
}

interface CareerSliceEncounter {
  id: string;
  shiftTemplateId: string;
  title: string;
  body: string;
  choices: CareerSliceChoice[]; // 2..4
}

interface CareerSlicePack {
  schemaVersion: 1;
  id: string;
  version: string;
  catalogId: string;
  label: string;
  disclaimer: string;
  startingStats: CareerSliceStats;
  encounters: CareerSliceEncounter[];
}

interface CareerSliceHistoryRecord {
  shiftIndex: number;
  shiftTemplateId: string;
  encounterId: string;
  choiceId: string;
  delta: CareerSliceStats;       // 截断后的真实变化
  statsAfter: CareerSliceStats;  // 确认时已结算的快照
}

interface CareerSliceState {
  schemaVersion: 1;
  packId: string;
  packVersion: string;
  stats: CareerSliceStats;
  phase: CareerSlicePhase;
  pendingChoiceId: string | null;
  history: CareerSliceHistoryRecord[];
  career: CareerState; // 复用 v0.6/v0.7 职业轨道排班、授权、逻辑时钟与累计
}
```

- **初值与语义**：演示初值 `trust: 50, reputation: 50, fatigue: 20`。三项均为 0–100 工程占位整数；团队信任是组内协作的主观占位，职业声誉是他人评价的占位，疲劳是跨班消耗的占位。均不是医学/心理测量、正式考核成绩、真实能力或制度标准。
- **文本边界**：作者文本是纯文本，React 转义渲染，不作为 HTML 执行；UI 始终显示“职业主线试玩切片 · 全合成占位”与结尾“开放原型终点”，不将原型完成写成正式转正、固定真结局或医学结论。
- **公共纯函数**：`normalizeCareerSliceDelta(effects)`、`applyCareerSliceDelta(stats, effects)`、`validateCareerSlicePack(pack, catalog)`、`assertCareerSlicePack`、`getCareerSliceEncounter(pack, shiftTemplateId)`、`getCareerSliceChoiceAvailability(stats, choice)`、`createCareerSliceSession(pack, catalog)`、`startCareerSliceShift`、`resolveCareerSliceChoice`、`completeCareerSliceShift`、`validateCareerSliceState(input, pack, catalog)`；错误统一为 `CareerSliceError`，公开码 `CAREER_SLICE_INVALID_PACK | INVALID_CHOICE | CHOICE_LOCKED | INVALID_PHASE | INVALID_STATE`。

### 22.3 内容与授权静态校验

- **目录准入**：`validateCareerSlicePack` 先调用既有职业目录校验并核对 `pack.catalogId === catalog.id`；不声明 `practice` 的通用旧目录不能拿来加载当前切片。只有当前阶段为 `first-line-authorized` 的规培末期一线目录可用；纯初期受监督前史不被当作当前主角状态。切片仍覆盖目录实际排班的全部白班、夜班、交接、门诊、教学等班次，不只听命于白班/夜班二选一。
- **包与遭遇**：版本、非空字符串、`startingStats` 三键整数 0..100、至少一个班次、遭遇 id 唯一且必须在目录的排班模板中、每个实际排班模板至少且唯一绑定一个遭遇、没有多余模板、`title/body/outcome` 等非空、每遭遇 2–4 个选择、同遭遇选择 id 唯一。任何不合法返回带字段 `path` 的问题列表，不静默清洗或补写。
- **增量与门槛**：`effects` 只允许三项已知状态键，每项为整数、至少一项非零（允许显式 0 与正负混合，实际全零非法）；`requires` 只含三项已知键、每项 `min/max` 为 0..100 整数、至少一边且 `min <= max`。运行态 `getCareerSliceChoiceAvailability` 对每条要求给出可读的未满足原因；只有当前 `stats` 满足全部条件才可选。锁住是确定性状态门槛，不是随机概率。

### 22.4 班次状态机与确定性结算

```text
createCareerSliceSession
  └─ between-shifts（无 activeShift；若尚未完成全部班次）
       └─ startCareerSliceShift（仅此时合法；进入目录排班，逻辑时钟尚未推进）
            └─ decision
                 └─ resolveCareerSliceChoice(choiceId)
                      校验阶段/活动班次/遭遇/选择/门槛
                      → 立即更新 stats（截断 0..100），pendingChoiceId=choiceId
                      → debrief（本班尚未完成、未写 history、未推时钟/累计）
                         ├─ 再次选择/跳过确认 → 拒绝，原状态不变
                         └─ completeCareerSliceShift（必须有合法 pendingChoiceId）
                              → career 逻辑时钟先推进到该班次 scheduledEndMinute
                              → 既有 completeCareerShift 累计班次类型/科室/轮转
                              → 追加 history（截断后的 delta 与 statsAfter）
                              → 还有下一班：between-shifts；最后班：finished
```

1. **两个时点分开**：`resolve` 只负责选择的确定效果与显示待确认结算；`complete` 才把本班计入“已结束/白班完成/夜班完成”，并移动 `.career` 中的活动班次、逻辑时钟与累计。因此刷新/返回标题停在 `debrief` 时不会丢结算，也不会提前把班算完。
2. **状态不可变**：所有入口对输入先做运行态严格校验，返回新对象（嵌套更新处复制），失败抛 `CareerSliceError`，调用方传入对象和既有存档保持原样。重复 resolve、未开始就 resolve、未 resolve 就 complete、未知 choice、被锁选择都明确拒绝。
3. **门槛在运行态重验**：resolve 根据进入 `decision` 时的 `stats` 求可用性；`complete` 及存档重放也会检查 `pendingChoiceId` 是当前遭遇选择且结算前门槛成立，防止手改档把合法状态伪装成“解锁后选择”。
4. **开放原型终点**：第 16 班确认后 `career.activeShift === null` 且 `nextShiftIndex >= timeline.length`，进入 `finished`，不再有 `startNextCareerShift`。界面展示完成数 16、白班 5、夜班 5、决策与确认各 16、最终状态与全部班次历史；可“重新开始最后一周”（覆盖切片档）或返回标题保留。这里不写“唯一结局”“正式转正完成”或转正后的剧情。

### 22.5 独立存档、严格重放与浏览器存储

- `src/persistence/careerSliceSave.ts` 定义 `CAREER_SLICE_SCHEMA_VERSION = 1`、`CAREER_SLICE_AUTO_SLOT = 'career-slice-auto'`、`CareerSliceSaveEnvelope { schemaVersion, packId, packVersion, state }`，以及 `serializeCareerSliceSave` / `parseCareerSliceSave`。实际 localStorage 键为 `night-shift-unfinished:save:career-slice-auto`（前缀历史兼容命名不变）；旧夜班档通常为同前缀的 `autosave` 槽，两者不共享、不覆盖、不迁移。`BrowserSaveStore.list()` 只枚举同前缀槽，切片只 load/save 自己的槽。
- **写边界**：`serializeCareerSliceSave` 先用当前包/目录严格校验运行态，失败则抛错不落盘；正常保存为纯 JSON 快照，不使用 `eval`、类实例或函数。UI 在开始班次、每次选择、复盘确认、重新开始、首次提示状态等改变状态时写入；存档失败只报告状态，不把未写成功说成已保存。
- **读边界**：原始字符串视为不可信输入。`parseCareerSliceSave` 捕获非法 JSON、检查信封版本、`packId/packVersion` 是否匹配当前包，再调用 `validateCareerSliceState` 并只在通过时返回 `{ ok: true, state }`；失败返回 `{ ok: false, errors }` 不改旧档。错误码包含 `CAREER_SLICE_SAVE_INVALID_JSON / INVALID_SAVE / SAVE_VERSION_MISMATCH / PACK_MISMATCH / INVALID_STATE`。
- **重放而非只看范围**：`validateCareerSliceState` 检查三键整数 0..100、阶段与 `pendingChoiceId` 是否一致、活动班次是否属于目录、历史条数/索引/模板/遭遇/选择/真实 delta/`statsAfter` 是否与按序重放一致；并重算 `career` 的已完成、进行中班次、下一班索引、逻辑时钟累计与当前阶段是否一致。对 `debrief`，重放截至上一班历史再验证当前 `pendingChoiceId` 的结算及门槛。篡改任一数字、伪造历史、跳过确认、提前完成、非法阶段等都被拒绝而不是静默修复。
- **内容/版本演进**：当前切片的 `schemaVersion = 1`，与旧 `GameState`、内容包 `schemaVersion` 都是各自独立版本域。修改作者包文本但保留 `packId/packVersion` 不改变已校验路径；改变选择效果、门槛、目录顺序/时长等语义时必须提升包/目录版本兼容策略，当前实现会以重放不一致或包不匹配拒绝旧档，不自动迁移。`careerSliceSave` 不改变旧 `src/persistence/save.ts` 的 schema 或槽。

### 22.6 UI 投影、可访问性与回归

- `CareerSliceView` 是无路由、无外部请求、无计时器/动画驱动规则的 React 阅读界面。props 为 `{ store: SaveStore | null; onExit: () => void; onSavedChange?: (hasSave: boolean) => void }`；初始化只读 `CAREER_SLICE_AUTO_SLOT` 恢复状态，无档时展示“从第一班开始”的引言与“开始规培最后一周”按钮。每次状态变化先通过纯函数再保存并展示状态消息；保存异常/读档异常/非法选项均用 `role="alert"`/状态条反馈。
- 呈现：标题与主卡显示当前班次序号/总班数、白/夜班类型、科室、阶段；进度条与班次类型计数来自状态/目录，HUD 三项长期状态来自 `stats`；当前定位显示职业阶段、当前授权口径（来自 `getCareerAuthorizationProfile`）、当前班次与逻辑时钟（占位分钟）。复盘页显示“确定性结算”、各项实际变化、说明“仅来自你的选择，没有骰子/随机惩罚/隐藏惩罚”，只提供“确认复盘，结束本班 →”主动作。开放终点展示工程边界与重启/返回。
- 视觉延续现有深绿/琥珀/象牙白设计变量，新增 `career-*` 命名空间，状态条不只靠颜色同时给数值与文字；使用原生按钮/有序列表/`aria-live` 状态提示；既有 reduced-motion/响应式规则继续生效。v0.10 只做了桌面真实浏览器冒烟与静态渲染/测试，未完成移动端全量、屏幕阅读器、高对比、键盘全流程或 axe 自动验收。

### 22.7 与旧引擎、D-022/D-023 的关系及验证

- **双入口兼容**：`App.tsx` 保留原 `caseEducationDemoPack`、`GameState` 引擎、种子输入与旧自动存档/读档/复盘逻辑，新增独立 `screen === 'career'` 分支与标题 `hasCareerSave` 探测。旧引擎的 `night-shift-unfinished` 历史键与新独立键不互写。旧夜班测试、引擎/存档/科普行为不因切片新增而改变。
- **D-022 勘误**：§21.4/§21.6 记录的是 v0.9 初版强制待读门控；当前磁盘实现（代码注释称 D-023 B 版）已把科普复盘作为可读可跳过的邀请：旧引擎推进与效果正常完成，`education.pending`/计数持久化；`acknowledgeCaseEducation` 与 `skipCaseEducation` 仅移除队首邀请/记录计数，不推进节点、不改数值、不重放效果、不扣分；`markEducationIntroSeen` 只关闭一次性提示；`normalizeLegacyEducationState` 兼容旧的 `activeCase.stage='awaiting-education'` 强制门控存档。旧界面复盘页同时有“我已读完，继续”和“跳过科普，继续”，且不再要求阅读才继续；初版 D-022 的“必读/唯一确认按钮”不再是当前运行时行为。ADR 原文留作历史，D-023 补记该已落盘实现。
- **职业切片没有接科普**：新 `CareerSliceState` 无 `education` 字段；切片的 `debrief` 是“职业班次选择的确认结算”而非病例科普，文案和结构不混用。后续如要把科普/难度接入切片，须通过新 ADR 扩展 `CareerSlicePack` 或统一桥接，不偷渡进当前三项状态机。
- **测试边界**：`tests/careerSlice.test.ts` 14 项覆盖示例包与 16 模板绑定、重复/缺绑定/非法 choices/effects/requires 的静态拒绝、仅一线目录可加载、开始/选择/确认时点与跨班持久化、整 16 班确定性/白夜计数/开放终点、不可变重放、截断与真实 delta、多条件及门槛锁定、非法操作/重复提交不改状态、运行态篡改拒绝、待确认存档往返、信封/JSON/版本/内容篡改拒绝与独立槽隔离。`tests/career.test.ts` 13 项继续覆盖 D-020 排班/权限。v0.10 实测 `tests/education.test.ts` 47 项（较 v0.9 新增 4 项），其余旧测试 162 项均保留。此次 `npm run check` 为 **12 文件 176 项通过**、Vite 64 模块、`verify:dist` 通过（7 预缓存/6 同源）。桌面 Edge CDP 临时验收完成了真实选择/确认 16 班、刷新恢复待确认态、最终白/夜各 5 与旧入口启动互不覆盖；验收脚本不随仓库分发，不构成可复现 E2E 套件或无障碍/医学审校证据。

### 22.8 扩展点

- **作者内容**：后续 NAR 在自有正式目录生产原创遭遇/班次/叙事；`demoCareerSlicePack.ts` 仅开发夹具，不把正式病例塞入 demo。正式文本仍须符合 D-020 的白夜同权/急诊主轴/授权分层，医学主张交 MED；工程不写术语或结论。编辑器在自有 `src/editor/career/**` 先做表单/预览/校验原型，根 schema 变更由 ARCH 集中合入。
- **系统桥接**：后续由 ARCH 提契约将 `CareerSliceState` 与旧 `GameState`、临床/培训/工作站、来源/难度/科普、RNG 和正式结局整合；在未设计迁移/统一状态前，保持两套主入口并列，不用“改个 import”制造两套真相。新增字段优先独立可选/版本化并提供旧档兼容或显式拒绝策略。
- **UI/QA**：UI 在 `src/ui/career/**` 做正式演出、响应式/无障碍、字号/减少动态等增强原型，不抢写共享 `CareerSliceView.tsx`/`App.tsx`/全局 CSS；QA 在 `tests/qa/career/**`、`tests/e2e/career/**` 建立可重复真实浏览器测试，覆盖首班到终点、刷新各阶段、坏档、两槽隔离、键盘/缩放/屏幕阅读器与静态离线壳，不把本次临时冒烟当完整 E2E。

## 23. v0.10 UI 首切片整合：PR #1、引擎适配与 B 案持久化（v0.10.1，D-025）

> 生效说明：§22.6–§22.8 记录的是 v0.10 初版手写 `CareerSliceView` 的历史架构；其“只做桌面冒烟/脚本不入库/复盘只有确认按钮”等描述已被本节取代。引擎契约、独立存档键与 16 班合成范围不变。
>
> **合并事实补记（v0.11.0 / D-026）**：本章保留 v0.10.1 验收基线；其中“经 GitHub 合并 PR #1”“PR 30 项即全部 UI 单测”等仅描述当时快照。`6db698d` 实际是 ARCH 本地合入 PR 初版 `aafe851` 的集成交叉合并，GitHub 当时仍显示 PR #1 OPEN；PR 最终头 `3eaa736` 随后在 v0.11.0 由 `cb2e27a` 合入 `main`。现行带可选音频契约的架构与测试数见 §24。

### 23.1 合入范围与依赖方向

- **已审阅集成（初版快照）**：UI Worker `resident-ui-dev` 的 PR #1（分支 `feat/slice-ui-01`，初版提交 `aafe851979cb64d794e0baed152bed7e9d032a54`）提供 `src/ui/slice/**`、`src/styles/slice.css`、`tests/ui/slice/**`、`src/ui/slice/evidence/**`（原始 14 张截图与浏览器报告）及 `INTEGRATION.md`。它基于 v0.10 引擎提交 `e38d3dd`；ARCH 当时将其在本地集成为 `main` 的交叉合并 `6db698d`（父 `e38d3dd` 与 `aafe851`），随后在同一工作区接线。GitHub 当时未将该本地合并识别为 PR merge；后续最终头与实际合并见 §24 与 D-026。
- **三层方向**：纯核心 `src/career/slice.ts` + `src/domain/career.ts` + 合成演示目录/包（无 React、无 DOM、无存储）；纯适配 `src/ui/careerSliceAdapter.ts`（只做引擎读模型到展示 props 的投影，不持有状态、不结算、不掷骰、不写正式文案）；呈现层 `src/ui/slice/{SliceWorkbench,SliceCaseEncounter,SliceEducationDebrief,...}.tsx`（只通过 props/事件收发，不导入切片内核、不读写存档）。`src/ui/CareerSliceView.tsx` 是唯一集成容器，导入公共核心与适配器，拥有会话状态与所有状态迁移；React 只是它的渲染载体。`src/styles/career-slice.css` 只做与旧 `base.css` 隔离的集成版式，`src/main.tsx` 加载既有 `base.css`、UI 首切片 `slice.css` 与 `career-slice.css`，无外部样式/脚本/图标。

### 23.2 数据流与事件形状

| 环节 | 纯投影 / 动作 | 边界说明 |
| --- | --- | --- |
| 启动/读档 | `loadBoot(store)` 使用既有 `parseCareerSliceSave` 与当前 demo 包/目录；控制台无会话时展示 `career-slice-boot` 引言，已有可恢复会话直接展示对应阶段 | 标题返回是 `App` 全页导航，回标题后重新点主入口即可读回独立档；坏档仍走既有严格拒绝，不静默修复 |
| 外壳 HUD | `buildCareerSliceIdentity`、`buildCareerSliceShiftContext`、`buildCareerSliceAuthorization`、`buildCareerSliceClock`、`CareerStatsHud` → `SliceWorkbench` 的 `identity/shift/authorization/clock/todos/hudExtra/reopenSlot/onExit` | 身份/阶段/授权来自 `getCareerPracticeOverview`；班次索引/类型/名义时长来自排班；当前授权的 `pendingReviewCount` 为 UI 占位 0，不表示已有正式审签模块；归档查看时显示上一班并注明“回看复盘” |
| 遭遇与选择 | `buildCareerSliceEncounterProps(state, pack, encounter, options)` → `SliceCaseEncounter`；`onSelect(option)` 仅把 `option.id` 交给 `resolveCareerSliceChoice` | props 明示 `presentation: 'work-situation'`、无患者合成情境、合成取舍；每项文案直接列出确定性效果；引擎锁定项被 `disabled` 并带可读理由。适配器不计算可选性，直接调用 `getCareerSliceChoiceAvailability` |
| 待确认复盘 | `buildCareerSliceEducationContent(encounter, choice)` → `SliceEducationDebrief(framing="shift")`；`onSkip` 或 `onCollapse` 调用同一 `finishActiveReview` | 八字段齐全的**合成复盘占位**，`review_status: 'placeholder'`，来源 id 为 `slice-placeholder-*`，不写医学知识。`onSkip` 明示“跳过复盘，完成本班”是结束班次，不是跳过引擎的 `skipCaseEducation`；`finishActiveReview` 先 `markCareerSliceIntroSeen` 再 `completeCareerSliceShift`，仅一次结算、推逻辑时钟、归档历史 |
| 归档再开 | `openCareerSliceReview` / `closeCareerSliceReview` → 同一 `SliceEducationDebrief` 传 `framing="shift"`、已归档班次与上一班内容 | 只在 `between-shifts` 或 `finished` 且存在已归档历史时可打开；只切 `debrief.reviewOpen`（打开同时视作已看过首次说明），不改三状态、历史、排班/时钟、下次索引、包版本；关闭回原班间或终点，不产生新确认 |
| 终点/恢复 | 终点仍由 `CareerSliceView` 渲染既有 `slice-summary career-summary` 开放原型说明与“重新开始最后一周 / 返回标题（保留本局档案）”；班间/终点提供 `reopenSlot`（`data-slice-action="reopen"`）与归档页内收起/关闭按钮 | 重新开始创建新切片会话并覆盖同一独立自动档；旧夜班槽仍不改。只提供上一条历史的回看入口，不假装有完整结局/病例图鉴系统 |

所有状态变更均走 `act` → 纯函数返回新 `CareerSliceState` → `commit` 更新 React 会话并调用 `serializeCareerSliceSave` 写同一自动槽；若把新状态写盘失败，只明示写入失败，不报告已保存。`src/ui/slice/index.ts` 仍可只读导入展示组件/类型作原型，但正式挂载使用本适配路径；原先的 `SlicePrototype` 演示状态不是游戏存档。

### 23.3 B 案的持久化契约

- `CareerSliceState` 追加**可选** `debrief?: { introSeen: boolean; reviewOpen: boolean }`，仍为 `schemaVersion: 1`、同 `packId/packVersion`、同一 `career-slice-auto` 槽；不新增存储键、不改 `CareerSaveEnvelope` 版本号、不改旧 `GameState`/科普数据结构。v0.10 初版没有该字段的合法切片档继续可读（读取路径按未看过/未展开处理，下一次合法状态写入自然补齐）；非法值、非布尔、缺/多键、没有已确认首次说明却 `reviewOpen: true`、以及没有已归档历史或阶段不对应的 `reviewOpen` 均由 `validateCareerSliceState` 拒绝（错误码沿用 `CAREER_SLICE_INVALID_STATE` / 非法阶段操作等）。
- `markCareerSliceIntroSeen(state, pack, catalog)`：只将 `introSeen` 置真并保留 `reviewOpen`；已为真时幂等。`openCareerSliceReview`：仅班间/终点且有历史允许，未确认时一并置 `introSeen: true, reviewOpen: true`；重复调用幂等。`closeCareerSliceReview`：仅清 `reviewOpen`、保留 `introSeen`；未打开时幂等。选择进入新的待确认复盘时保留历史 `introSeen`、关闭临时 `reviewOpen`；所有非法调用抛类型化 `CareerSliceError` 且不改原状态。
- 三状态只由显式选择效果在 `resolveCareerSliceChoice` 更新；首次提示的接触/确认不是效果，不参与数值门槛。`validateCareerSliceState` 重放历史时仍核对三状态/真实 delta/快照，确认后的可选 UI 元数据不得改变确定性回放、历史计数或逻辑时钟。
- **B 案体验**：首次进入待确认复盘时，`SliceEducationDebrief` 在默认可见的复盘内容前显示一次性、非模态、不锁焦点/滚动的说明条；点击“知道了”仅记 `introSeen`，不结束班次。之后可自由阅读/滚动或用“跳过复盘，完成本班”/收起完成；再次打开归档时不重播说明；关闭/收起归档不结束已完成班次。组件保持原有 Tab 顺序/焦点与 `prefers-reduced-motion` 约束，颜色之外另有文字/语义标签。

### 23.4 验证与证据

- `npm run check` 实测通过：**17 个测试文件、217 项测试全部通过**；Vite 生产构建成功，`verify:dist` 通过（预缓存全部存在非空、仅同源相对资源）。新增 `tests/ui/careerSliceView.test.tsx` 11 项：原有 8 项覆盖排班/情境/选项的真实映射、空档职业起点、进行中的界面、选后待确认复盘默认显示八字段合成占位且无 `role=dialog`/`aria-modal` 与说明条一次、说明隐藏后完成并出现重开入口、归档重开不改跨班统计与时钟且收起返回原阶段、16 班终点与开放原型说明；追加 3 项覆盖旧档缺 `debrief` 仍可读写并只补 UI 元数据、非法 `debrief`/无历史打开标记拒绝、确认提示/再开/收起幂等且不改三状态/历史/排班时钟或完成计数。`tests/careerSlice.test.ts` 14 项、UI PR 的 30 项与所有旧夜班/科普/存档/内核测试均保留并通过。
- **入库的真实浏览器冒烟** `scripts/smoke-ui.mjs` 连接隔离临时用户目录的桌面 Edge、预览本地生产构建，只用 Node 22 内置 `WebSocket`，无新依赖。用环境变量 `NSHIFT_CDP_PORT`、`NSHIFT_APP_URL`（可选 `NSHIFT_EVIDENCE_DIR`、`NSHIFT_REPORT_PATH`）运行；只在目标 preview origin 清除自己临时档以新开局。README 提供命令。脚本实证 239 项检查、10 张截图（`evidence/v0.10/`，1440×1200；终点另截 390×844 无横向溢出；`debrief-first` 为整页），0 浏览器异常/console error。覆盖：标题双入口、引言、首班三选项、状态 50/50/20 → 52/51/23、待确认不提前结束、首次提示出现一次、刷新经标题重入恢复待确认且数值不重结、说明确认后刷新仍只出现一次、跳过/确认各只归档一次、归档再开不改数值/不重播、关闭返回原阶段、连夜班接续、真实 DOM 走完 16 班及白/夜各 5 完成数、终点 83/68/79 与归档操作。
- **未覆盖/不夸大**：冒烟没有点真实“重新开始最后一周”按钮（纯函数/SSR 已覆盖 restart，终点归档与其他行为已测）；未完成键盘全流程、屏幕阅读器、高对比、200% 浏览器缩放或 axe 认证。390×844 只验证终点无横向溢出并截图，不等于全套移动端验收。PR #1 原有 14 张证据仍在 `src/ui/slice/evidence/` 保留为历史组件原型证据；新证据是主入口整合后的实测，不互相替换。

### 23.5 首切片正式内容闸门（D-025）

- 医学侧交付 `D:/night_shift_medical/docs/slice01/epilogues.json`（`approved`，内部 AI 双审；仅推荐 CS-01 急性胸痛与 CS-06 急性上消化道出血，首选 CS-01）和叙事返修候选 `v1.1-cross-review-response-draft02`（`draft / pending_medical_recheck`）均按外部只读交接处理。医学 `approved` 不传递给叙事改写文本、待审提示或工程 UI；旧“只是胃不舒服”初稿/旧根稿不是现行输入。
- 本波没有把任何正式或待审病例文本接入可玩内容，也没有把已审胸痛/消化道出血科普绑定到合成工作情境。详细来源状态、禁止事项、接入顺序与候补工作包见 [content-gates-slice01.md](./content-gates-slice01.md)；任务板 §14 与 ownership §12 同步。正式内容接入需 MED 复核锁定 → NAR 映射 → 新版本化内容契约与单一写入者 → QA 核对，不通过修改 demo 包绕过。

## 24. v0.11.0 增量：PR #1 最终头、可选音频展示/事件契约（D-026）

### 24.1 来源、合并与不变式

- **来源与最终合入**：`resident-ui-dev` 在初版 `aafe851` 之后向同一 PR #1 分支追加 `678d804`（可选音频控件、事件映射）与 `3eaa736`（整合说明与实证）。ARCH 审阅增量后将其并入 `main`，交叉合并提交 `cb2e27ade05bfefee2dd1949d781c57424c96d68` 的两父是 D-025 集成基线 `eb600e8` 与最新 UI 头 `3eaa736`。因此 D-025 中 `6db698d` 是本地集成交叉合并、并非当时已被 GitHub 认定的 PR merge；服务器 PR 状态以 GitHub 页面为准，`main` 树已包含最终头提交。
- **保持的分层**：§23 的纯核心/纯适配/展示组件/唯一集成容器边界不变。新组件仍只依赖 props/回调；`src/ui/CareerSliceView.tsx` 是真实游戏状态的唯一集成容器，不把音频状态、场景推断或音效触发混入 `src/career/slice.ts`、职业目录/包、适配器或持久化 schema。旧的 `GameState`、独立切片槽、三状态、16 班和 B 案均未改规则。
- **冲突解决**：自动合并研究/工作台/入口/样式，人工合并 `src/ui/slice/SliceEducationDebrief.tsx` 与 `src/ui/slice/INTEGRATION.md`。复盘同时保留 ARCH 的 `SliceDebriefFraming`（`case` 旧科普 / `shift` 合成班次复盘）、`framing="shift"` 投影响应、可跳过/收起、非模态与非锁定；以及上游新增的 `SliceEducationFieldId` 导出、可选 `onIntroDismiss`、`onFieldToggle` 接口（宿主未传时不启用折叠）。不恢复被 D-023/D-025 淘汰的强制阅读或医学科普假定。

### 24.2 可选音频契约（仅展示层）

| 模块/字段 | 职责 | 边界与当前接线 |
| --- | --- | --- |
| `src/ui/slice/audioContract.ts`、`audioEvents.ts`、`audio-runtime.d.ts` | `SliceAudioBinding`、三通道音量/五场景/十六 SFX 形状与纯场景/SFX 投影辅助；声明真实实现的预期返回形状 | 仅类型、常量与纯 UI 映射；没有真实控制器、`AudioContext` 创建、媒体文件或存储实现。`deriveSliceAudioScene` 只由展示状态选择演出主题，不改门槛、结算或存档 |
| `SliceAudioControls.tsx` | 在显式提供 `audio` 时展示静音/音量/启用等界面；无绑定或 `null` 不渲染 | 默认静音；开关/音量调整只调用绑定回调，不在渲染或副作用里自动开始播放。传入 `available:false` 的降级绑定时控件禁用并说明未接入 |
| `SliceAudioSceneSync.tsx`、`useSliceSfx` | 可选场景同步与由交互事件触发的短提示音 | 仅在宿主显式传入场景或调用交互时工作；不在 Engine 中播放，不以随机惩罚/额外计时驱动音效；用户手势与绑定实现负责真实播放权限 |
| `types.ts`、`index.ts`、`SliceWorkbench.tsx`、`SlicePrototype.tsx`、预览入口 | `audio?: SliceAudioBinding \| null`、`audioScene?` 等可选 props 向后兼容；预览可按构建别名使用真实引擎或降级绑定 | 省略 `audio` 的原有调用合法且零音频入口。预览的 `vite.preview.config.ts`/`previewAudioFallback.ts` 是 UI 独立检查工具，不是游戏运行入口或产品构建依赖 |

**正式应用的当前事实**：`main.tsx` 只挂 `base.css → slice.css → career-slice.css`；`CareerSliceView.tsx`、`App.tsx` 不传 `audio`/`audioScene`，也不导入 `src/audio/**` 或预览降级实现。因此主入口当前不显示音频控件，不创建音频对象，不播放、不请求或缓存任何音频；没有音频偏好设置键进入存档。后续若接真实引擎，须由授权集成者将绑定注入唯一容器，保持默认静音与首次手势，并另立决策/测试验证启停、音量、场景切换、失败降级、偏好兼容及无障碍。

### 24.3 数据流与存档兼容

- **无 D-026 数据写入**：选择仍走 `resolveCareerSliceChoice`（立即确定性更新三状态）→ `commit` 写 `career-slice-auto` → 用户确认/跳过/收起才 `completeCareerSliceShift` 一次。音频展示控件/场景同步不读写 `CareerSliceState`，不改 `debrief` 元数据或 `schemaVersion: 1`，不新增槽、包字段或服务端接口；当前 `main` 不持久化音频设置。
- **缺省与降级**：`audio` 可选是源码兼容边界，不是存档迁移；旧 v0.10/v0.10.1 档照旧读取，坏档/非法 `debrief` 规则不变。无绑定不渲染入口；独立预览显式注入不可用绑定只用于呈现“未接入”状态。缺少真实引擎时不静默替换成假声音、不把 SFX 表当素材库。
- **未来接入点**：`SliceWorkbench.audio`/`SlicePrototype.audio` 与场景/SFX 键为候选 DI 接口；正式接线时真实绑定应由单一音频模块提供。是否需要全局设置入口、音效素材许可/审校、后台切换/减少动态策略及本地偏好键，均属新工作包，不在 v0.11.0 预先实现。

### 24.4 验证、证据与限制

- **合入后实际命令**：`npm run typecheck` 通过；`npx vitest run tests/ui/slice` = **5 文件 49 项通过**（`slice-state` 10、`slice-encounter` 5、`slice-education` 6、`slice-workbench` 9、`slice-audio` 19）；`npm run check` 退出 0，**18 文件 236 项全通过**、Vite 7.2.2 生产构建 74 模块到本地相对资源、`verify:dist` 7 预缓存/6 同源通过。`package.json`/lock 同步为 `0.11.0`，无新增依赖。
- **主入口回归**：合入后对重建产物再次以隔离 Edge 用户目录+本地 preview 用 `scripts/smoke-ui.mjs` 实测，**239 项检查、10 张截图、0 浏览器异常/console error**；完成 16 班、白/夜各 5、终点信任 83/声誉 68/疲劳 79、逻辑分钟 7230、390 宽无溢出。该冒烟只覆盖无音频注入的视觉/键盘/DOM/存档流程，**没有验证、也不证明真实音频播放/听感/音量或屏幕阅读器兼容性**。证据报告为 ARCH 本次实测（保留在临时输出并在交付说明记录），`evidence/v0.10/**` 与 `src/ui/slice/evidence/**` 的原证据不被覆盖。
- **PR 证据归属**：新增的 `slice-audio.test.tsx` 19 项及 `src/ui/slice/evidence/**` 由 UI Worker 提供；其中标为 `audio-real` 的记录来自对方临时 worktree 合入 PR #3 的验证，不能推导本仓库有 `src/audio/**`、真实声音或 ARCH 复跑其全部浏览器检查。本仓库只有可选展示/事件契约合入。测试、截图与证据均属工程/合成范围，不构成医学验证、正式内容审阅或第三方素材授权。

### 24.5 后续独立工作包

后续工作包见 [task-board.md](./task-board.md) §15。真实音频控制器/素材接入（等待音频线 PR #3 的权利、素材与实现审阅，由单一集成者注入）；UI 原型进一步可访问性/音效演出设计（只写自有原型，不能直接改冻结证据或共享切片挂载）；QA 对新绑定做真实浏览器/键盘/降级与无障碍独立验收。统一临床/难度/工作站桥接、正式病例/科普和编辑器接入仍是后续独立 ADR，不由本决定完成。

## 25. v0.12.0 P1 双病例首急诊白班参考内核（D-027）

### 25.1 定位与边界

- P1 是**一个独立、纯函数、可测试的急诊白班机制包**：一个班次设置内有两个病例（`EMERGENCY_EPISODE_IDS = ['CS-01', 'CS-06']`），支持聚焦切换、两病例并存的逻辑时钟、点击/团队回传、延迟阶段、后果规则、终局判定、可选处置项与复盘呈现内存。ID 是双病例的稳定外部契约，不代表临床排序、正确接诊顺序或真实病例内容。
- 模块只承载**标识、状态形状、不透明内容引用和机制**；没有面向患者的正式文案、剂量、阈值或正式结局。`contentRef`、`outcomeRef`、`numericCardRefs`、`verificationRefs` 是不透明引用，由冻结的外部叙述/医学审校包解释；本仓库不含正式 P1 内容。公开导出来自 `src/index.ts`（`export * from './emergency/{contract,validate,kernel}'`）。
- `release.track: 'P0'` 标明 P1 沿用的 P0 轨迹版本/审校血缘，不表示已发布 P0 内容或完成真实来源校验。内核本身不判断“医学正确”；`tests/fixtures/emergencyFixture.ts` 仅是可运行工程夹具，`origin: 'synthetic-test-fixture'`、`reviewStatus: 'synthetic-fixture'`，不含真实病例文案，不构成医学建议。
- 当前**未接入**：主入口/UI、职业切片、旧夜班引擎、`GameState`、`localStorage` 自动存档、编辑器、正式难度调度或真实内容加载。`src/emergency/kernel.ts` 的输入/输出都是内存态；持久化桥接、跨系统状态合并、正式内容门禁需另立任务与决定。

### 25.2 数据契约（`src/emergency/contract.ts`）

| 结构 | 关键字段 / 语义 |
| --- | --- |
| `EmergencyShiftRelease` | `track: 'P0'`、`trajectoryVersion`、`contentVersion`、`origin`（`formal` / `synthetic-test-fixture`）、`reviewStatus`（`approved-locked` / `pending-review` / `synthetic-fixture`）及 4 个可空锁定摘要（轨迹清单、叙事、医学教育、内容） |
| `EmergencyShiftPack` | `schemaVersion: 1`、`kind: 'p1-first-emergency-day-shift'`、`packId`、`release`、`setting`（`emergency`、`day`、`ordinal: 1`）、`episodes`、`actions`、`education`、`rules` |
| `EmergencyActionDefinition` | 稳定 `id`、所属 `episodeId`、非空 `category`、允许的 P0 `permissions`、真实执行者 `executors`、`order` 异步订单、可选 `options/requires/effects`、可选 `maxUses`（默认 1）与不透明追溯引用 |
| `EmergencyActionOption` | `id`、可选 `contentRef`、仅展示/元数据用途的 `evidenceTag`（不转分数）、`requires` 与确定性 `effects`；可执行动作若有选项，必须选择一个可用项 |
| `EmergencyOrderDefinition` | 三种：`direct`（属于 `R-OWN`，点击者在 `clickDurationMin` 后完成本人动作）；`staged`（`R-ACTIVATE`/`R-REQUEST`，点击发出后由执行者按阶段推进至终态，`afterMin` 是相对点击时刻的**累计**逻辑分钟，须单调不减、首个不早于点击耗时、最后一个阶段为终局事件）；`team-report`（仅 `TEAM-ONLY`，玩家不可点击，由团队回传完成） |
| `EmergencyEffect` | `set` / `increment` / `append`，明确、确定、追加审计；不做随机惩罚或自动偏好扣分 |
| `EmergencyConsequenceRule` | 归属某病例，`trigger` 为事件或病例逻辑时钟；可选 `when`，有 `effects`；每病例每条规则至多触发一次 |
| `EmergencyEpisodeDefinition` | `terminalRules[]`，声明顺序即优先顺序；`outcomeRef`/`educationId` 为不透明引用，判定只读事件/标志/时钟等已声明条件 |
| `EmergencyEducationDefinition` | B 案契约：`contentRef`、`skippable: true`、`defaultShow: true`、归属病例；无内联正式科普正文 |
| `EmergencyShiftState` | `packId/contentVersion`、`activeEpisodeId`、`contactOrder`、`focusHistory`、各病例运行态、`education` 呈现内存、`nextOrderSeq`；无墙钟时间或 RNG |
| `EmergencyEpisodeState` | `entered`、病例锚定 `clockMin`、标量 `values`、追加 `records`、每动作 `actions` 运行态、待执行 `pending` 队列、`events`、效果 `ledger`、已触发规则与可选 `terminal` |
| `EmergencyEducationRecord` / `Memory` | `triggered`、`presentations`、`skipped`、`acknowledged`；根内存 `firstNoticeShown`、`openId`。与临床值/时钟/结算完全分离，设计上作为跨夜保留的呈现记忆 |

权限是数据标签：`R-OWN` 才可直接完成本人动作；`R-ACTIVATE`/`R-REQUEST` 仅走推进阶段；`TEAM-ONLY` 仅接受团队回传；`BLOCKED` 永不成为可执行动作。执行者中的 `PLAYER` 只允许出现在 `direct` 且权限含 `R-OWN` 的动作中。重复使用动作须声明 `maxUses`，事件模板含 `{n}`（运行时替换为第几次使用）以避免重复事件碰撞。

### 25.3 静态校验与发布门禁（`src/emergency/validate.ts`）

- `validateEmergencyShiftPack(input: unknown): string[]`：严格校验未知字段/类型、版本与班次设置、两病例身份与顺序、全局唯一标识空间、事件模板、权限/订单模式/执行者一致、目标、条件引用、效果字段/数值、规则归属、终局/教育引用与 B 案约束。无信任夹具的默认值，不接受未知键或缺失必需结构。
- `compileEmergencyShiftPack(input)`：校验失败抛 `EmergencyContentError`（含完整 issues）；成功返回同一已验证内容包。内核入口均先编译校验，避免非法数据进入状态机。
- **事件归属**：每个事件模板记住发射它的病例；引用必须已声明且属于同一病例。规则不得因另一病例的同名事件被误触发，动作/执行者事件不得跨病例串线。终局事件必须是该病例声明的模板；错误会在校验阶段报告。
- **团队回传边界**：`team-report` 是不可点击动作，只接受带合法执行者的团队回传；不得声明非空玩家选项；`direct` 须含 `R-OWN` 且执行者含 `PLAYER`，不得混入 `R-REQUEST`/`TEAM-ONLY`；`staged` 的执行者不得含 `PLAYER`，`clickDurationMin` 与阶段 `afterMin` 均为非负安全整数，最后阶段事件等于终局事件。
- **发布可用性**：`getEmergencyPublishabilityIssues(pack)` 汇总结构错误与正式发布缺项；`assertPublishableEmergencyShiftPack(pack)` 只对正式且 `approved-locked`、带完整来源锁的内容放行。只有 `origin: 'formal'`、`reviewStatus: 'approved-locked'`、`track: 'P0'` 且四类锁定摘要都是合法 `sha256:` 前缀加 64 位小写十六进制，才是可发布候选；正式/锁定状态但摘要缺失或合成夹具均被拒绝。**发布门禁不等于独立医学审核通过**；不校验外部引用文件的实际哈希或内容，不证明已获权利/审校，真实装配前仍需证据核对。
- 这些是工程不变量，不把“延迟越多/偏好越保守/顺序越自由”编码为优劣。若内容包需要真实世界的临床标准、时间窗或数值，须由 MED/NAR 给出并冻结版本，工程不自行创造。

### 25.4 运行语义与确定性（`src/emergency/kernel.ts`）

- **入口**：`createEmergencyShiftState(pack)`、`focusEmergencyEpisode(state, pack, episodeId)`、`getEmergencyActionAvailability(state, pack, episodeId, actionId, optionId?)`、`evaluateEmergencyCondition(episode, condition, now)`、`clickEmergencyAction(state, pack, { episodeId, actionId, optionId? })`、`recordEmergencyTeamReport(state, pack, { episodeId, actionId, eventId, actor })`、`advanceEmergencyClock(state, pack, episodeId, minutes)`、`isEmergencyShiftComplete(state)`、`getEpisodeTerminalRule(pack, episodeId, outcomeRef)` 等。所有改变状态的操作返回新对象；输入非法或动作不可用抛 `EmergencyShiftError` 且不改原状态。
- **双病例**：二者各自有独立时钟（以首次接触 FMC 为零）、值/记录/动作/审计；`contactOrder` 记录第一次进入顺序（可自由选择先看哪个，不是正确性评分）；切换聚焦只改变当前操作病例，不把两个病例的时钟或值合并。两病例都到终局前 `complete` 为假。
- **时间只由显式操作推进**：命令不携带宿主时间，`clickEmergencyAction` 以该病例当前 `clockMin` 为点击时刻；`direct` 登记完成到期并把时钟前移到 `clickedAtMin + clickDurationMin`，`staged` 在点击时刻记录 `clickEvent`、把时钟前移 `clickDurationMin` 并登记首阶段到期点 `clickedAtMin + afterMin`。`advanceEmergencyClock` 仅能推进当前聚焦且未终局的病例，按时间顺序结算到期阶段、事件后果与时钟规则；`recordEmergencyTeamReport` 在当前病例的现有 `clockMin` 记录团队终态回执，不推进时间，校验动作类型为 `team-report`、执行者在 `executors` 中、前置条件与使用次数、回执事件匹配及病例未终局。没有墙钟、RNG、隐式心跳；不得通过自动睡眠/现实时间触发较晚的后果。
- **因果结算**：每次时间游标移动后按时间顺序结算已到期事件、阶段与时钟规则（同一时刻按稳定顺序），再评估终局。早到期的时钟规则不会被较晚终局“跳过”，未来才到期的规则也不会提前触发。重复使用订单有独立 `orderSeq/useNumber`、阶段索引和到期时间；完成/取消/锁定使用次数受状态守卫。
- **条件语言**：事件已发生、标量标志相等/至少/低于、病例时钟至少/低于，以及 `all`/`any`/`not`；条件只读当前病例状态，不读 React/DOM/宿主时钟，不调用外部网络或模型。
- **终局**：只评当前病例按声明顺序第一条满足的终局规则，记录 `outcomeRef`、`educationId`、`atMin`；终局后该病例不再接受点击/回传/时钟推进。一个病例终局不结束另一个病例，只有两个病例都已终局且终局复盘记录已触发，`isEmergencyShiftComplete(state)` 才为真（呈现/调度仍可另行扩展）。
- **副作用审计**：规则和动作的效果写入 `ledger`（`sourceId`、`atMin`、效果），`append` 保留序列；`set`/`increment` 是确定性状态操作，错误/非法效果在入口拒绝，不静默修正。测试中的毒化/缺失值用于验证稳健性，不代表要求正式内容使用这类值。

### 25.5 可选处置项与证据标签

- 选项 `requires` 只按上述条件在当前病例求值；可用选项为闭集，`getEmergencyActionAvailability` 返回原因（归属/非活动/终局/团队专有/待完成/次数耗尽/条件未满足/无可用项/必须选/未知项/项锁定）。
- 可执行动作若声明非空 `options` 必须提交恰好一个当前可用 `optionId`；若没有选项则不得提交。非法/缺失/锁定选项不消耗次数、不产生事件/效果，原状态不变。
- `evidenceTag`（`preferred`/`acceptable`/`conditional`/`incorrect`/`dangerous`）**只供呈现**，内核不根据它自动加分、扣分或判负；正式判断与反馈由叙事/医学审核后的内容引用表达。`deferrals`/`preferences` 不自动受罚；需要后果时由作者显式写入确定性规则/效果。
- 选项效果按声明顺序执行并审计，资源限制/多问题并发等难度来自作者内容，不来自随机惩罚。当前无难度层级参数接入本内核；若要按 D-021 暴露标签，应另立内容契约，不在 P1 代码里生成。

### 25.6 复盘记忆（B 案契约，仅内核）

- `triggered` 在某病例终局后为真，内核同时登记该终局对应复盘的首次呈现（`presentations: 1`、`openId` 指向该复盘）。教育/复盘默认可展示但**永远可略过/关闭，不是强制流程门控**；`presentations` 统计首次呈现及此后明确再次打开的次数，纯呈现计数，不改变病例状态、时钟、值或终局。
- `acknowledgeEmergencyEducationNotice(state)`：显式消费一次性说明，只把 `firstNoticeShown` 记忆为真，重复调用返回原引用；`reopenEmergencyEducation(state, pack, educationId)`：只能打开已触发的复盘，递增呈现次数，再次查看不重播一次性提示、不改历史临床表现；`dismissEmergencyEducation(state, pack, educationId, 'skipped' | 'acknowledged')`：显式放弃/已读，只改对应记录及关闭状态，不能 dismiss 未触发的复盘，重复相同 dismiss 结果幂等。
- `getEmergencyEducationBinding(state, educationId)` 返回 `EducationPresentationBinding { educationId, triggered, archived, open, introSeen, skipped, acknowledged }` 供未来 UI 适配。`skipped` 与 `acknowledged` 是两个独立的历史标志，不互斥：可先跳过，之后再次查看并标记已读；未触发的默认均 false。具体复制文本由外部审校包提供。
- 该记忆**当前不持久化**：没有 localStorage 键、存档 schema 迁移或跨夜桥接。§22.7 的 `CareerSliceState.debrief` 是已接入主入口的独立 UI 元数据，不与这里的 `EmergencyEducationMemory` 共用状态；后续若统一必须设计版本化迁移与双槽隔离，不覆盖旧档。

### 25.7 测试夹具、验证记录与扩展点

- `tests/fixtures/emergencyFixture.ts` 是纯合成双病例夹具：含直接动作、分阶段动作、团队专有动作、重复使用、条件选项、时钟/事件后果与教育记录，全部标识/引用为工程占位。测试文件 `tests/emergency-validator.test.ts`（9 项）与 `tests/emergency-kernel.test.ts`（22 项）覆盖：两病例初始态与聚焦、所有条件/效果/选项可用性、直接与分阶段时序、团队回传与防伪造、次数限制/非法输入原状态不变、晚到时钟后果的因果顺序、终局声明优先级与教育记忆/幂等及发布门禁。
- v0.12.0 实测基线（2026-12-26，本环境）：`npm test` = **20 文件 267 项全部通过**（其中 P1 两文件 31 项）；`npm run check` = 类型检查、全量测试、Vite 7.2.2 静态构建 77 模块、`verify:dist`（7 预缓存/6 同源）全过。P1 是 TypeScript/Vitest 纯逻辑测试，不含真实浏览器、UI、无障碍或正式内容/医学审核证明；本波未新增依赖。
- 后续接入建议：ENG 负责双病例状态桥接/根存档封套与迁移测试；UI 只读 binding/availability/ledger/复盘 DTO，不复制时间/终局/计分；MED/NAR 提供冻结的外部叙事/审校包与稳定 `contentRef`，正式内容装配不得走测试夹具别名；QA 独立核验正式来源锁、坏档原状态、跨夜长期记忆。各包见 task-board §16，路径边界见 ownership §14。

## 26. v0.13.0 首切片美术系统整合：三态主题、真实 DOM 标题与只读氛围带（D-028）

### 26.1 交付来源、定位与合并事实

- 来源是 `resident-art-dev` 的 PR #2（分支 `feat/art-slice-01`，头提交 `ced874dd7c03c355225931ec13c08a0ad5e7bd4f`），主题为 A 档「极简临床工作台」：暖纸底、藏青墨色、青绿主色与琥珀强调。原创代码与视觉资产继续按作者自有的 `docs/art/**`、`src/assets/slice/**` 路径保留，台账、校验报告、离线预览和作者预览图不改写；ARCH 只在整合层消费它们。
- 合并提交为 `84508b7343e7bf4c53a16e02ce27d5c99f81cd1a`（`Merge PR #2: slice-01 visual system and illustration pack`），第一父 `9b9e058` 是 v0.12.0 P1 内核基线，第二父 `ced874d` 是美术交付。合并保留原作者提交历史，不压成 ARCH 自写；本版新整合代码、测试、文档、证据为后续独立提交。
- 本版只改变**呈现层**：标题页换装、职业切片加氛围主题和场景边界。`src/career/**`、`src/persistence/**`、`src/engine/**`、`src/emergency/**`、`src/domain/**`、`src/ui/slice/**`、旧夜班引擎/科普流程均无业务改动；没有新存档字段、槽位、迁移、网络依赖、字体文件、音频注入或新 npm 依赖。存档键仍为职业切片独立槽 `night-shift-unfinished:save:career-slice-auto` 与旧槽各自隔离。

### 26.2 挂载顺序与范围隔离（`src/main.tsx`、`index.html`、`src/styles/art-integration.css`）

1. `src/main.tsx` 按 `assets/slice/tokens/slice01.css → styles/base.css → styles/slice.css → styles/career-slice.css → styles/art-integration.css` 引入。前四个是既有基线；最后加载的整合层只覆盖标题页 `.title-screen--art` 的纸张/文字/按钮/三卡/轨道呈现，以及 `ArtShiftBanner` 的 `.art-shift-banner--{day,night,review}` 面板。它不把整个工作台重刷成浅色、不改切片现有 DOM/键盘交互，也不把 tokens 解释成业务状态。
2. 运行时主题只靠 `data-rd-theme` 与带作用域的 CSS custom properties；`day` 为默认基础灯色，`night` 用于深夜，`review` 用于回看。主题色号、字体栈、阴影/圆角/纸纹变量与来源在 `docs/art/style-guide.md`、`docs/art/slice01-manifest.json`；字体只使用系统/OFL 栈，不分发字体文件，插画在构建时由 Vite 哈希并随 `dist/assets/` 静态提供。
3. `index.html` 的图标改为仓库自有 `src/assets/slice/brand/favicon.svg`、`favicon-32.png`、`favicon-512.png`（Vite 构建哈希输出），保留中文 `lang`、viewport、theme-color、manifest 与无脚本提示。`verify:dist` 要求所有预缓存资源存在非空、入口只引用同源相对资源，无外链脚本/样式/图标。
4. 回退策略：整合层是独立文件，可整文件与相应挂载/组件一起回退，而保留作者资产与既有工作台样式；不需要数据迁移。作者样张中的头像、其余图标、纸徽章/装饰等未在本次 UI 全线启用，勿从“资产入仓”推断“全部已上屏”。

### 26.3 标题页结构与静态数据流（`src/ui/App.tsx`、`src/ui/art/ArtIcon.tsx`）

- `TitleScreen` 改为原生 `<main className="title-screen title-screen--art" data-rd-theme="day" data-art-entry="v0.13">`。主视觉 `.art-title-hero` 使用无字标底图 `hero-title-bg-1920.webp` / `hero-title-bg-2560.webp`（`srcSet` + `sizes`，`alt=""` 纯氛围），叠加**真实可选中 DOM**：品牌 R 符号、`ORIGINAL · NON-COMMERCIAL · PC BROWSER` 眉题、`h1#resident-doctor-title`「规培医生。」、英文副题、定位导语与职业主线按钮。标题应由 DOM 文本表达而不是烘焙在图片里，以便本地化、读屏、响应式排版与测试；带字宫内成品图继续只作作者预览。
- `ArtIconName` 只允许 `clock | consult | document | error | handover | info | shield` 七个随源审阅的 SVG；`ArtIcon.tsx` 静态 import 并用 Vite `?raw` 内联，不接收任意 SVG、URL 或用户输入。传 `label` 时 `role="img"` + `aria-label`，省略时 `aria-hidden="true"`；`brandMarkUrl` 为静态品牌符号导入。README 的三张要点卡（授权、白夜同权、急诊主轴）分别只装饰性使用 shield/clock/consult，正文仍由现行职业数据读取。
- 标题主流程仍由 App 的同一状态/回调驱动：`onCareer` 开/续职业切片，旧入口的种子输入、`onStart`、`onLoad`、错误 `role="alert"`、状态行与占位 `role="note"` 全部保留。旧入口现在置于 `.art-legacy` 纸卡，有独立可读标题；按钮仍是原生 button，不靠颜色/图标替代文字。错误框加 error 图标，仅装饰。样式/图标不读写 `GameState`、`CareerSliceState` 或 localStorage。
- 桌面以 1440 宽度设计，窄屏由 `.art-title-hero` 重排为上方无字底图、下方真实文字与 CTA，三卡与旧入口纵向堆叠；390px 实测无横向溢出。主标题、CTA 与声明均真实可见，无须依赖悬浮或图片文字识别。

### 26.4 只读氛围带契约（`src/ui/art/ArtShiftBanner.tsx`、`src/ui/CareerSliceView.tsx`）

```ts
export type ArtTheme = 'day' | 'night' | 'review';
export interface ArtShiftBannerProps {
  theme: ArtTheme;
  departmentLabel: string;
  shiftLabel: string;
  /** 仅急诊白班、且处于等待选择时使用带环境氛围的白班场景；其余情形不借用该图。 */
  showDayScene?: boolean;
}
```

`ArtShiftBanner` 是纯展示组件：输入只有主题、既有班次标签和场景布尔值；输出原生 `<aside aria-label="当前氛围：…">`，带 `data-rd-theme`、`data-art-scene="ed-day" | "none"`。`departmentLabel`/`shiftLabel` 来自既有职业切片投影（不是新的临床/科室事实）。它不调用 store/kernel，不调度、不计分、不持有时钟或随机数，不设置定时器或动画阻塞；主题切换由 React 同步重渲染。

| 条件（依 `CareerSliceView` 现有只读状态派生） | `artTheme` | `showDayScene` / 图片 | 呈现用意 |
| --- | --- | --- | --- |
| `phase === 'debrief' && activeShift !== null`（等待确认的复盘） | `review` | `false`，不渲染 `<picture>` | 从工作情境切回安静阅读；B 案可跳过/收起仍由原复盘组件控制 |
| 归档复盘重开（`reviewOpen === true`，无活动班） | `review` | `false`，零图 | 再次查看归档不误显示白班场景，不改历史/时钟/数值 |
| `phase === 'finished'`（16 班开放原型终点） | `review` | `false`，零图 | 终点是回看/总结时刻，不是新的处置或新班 |
| 非上述状态且 `displayShift.kind === 'night'` | `night` | `false`，零图 | 深夜使用冷色深蓝局部面板、时钟图标、文字与同心圆纹；**不把白班场景调暗/反相挪用** |
| 其余非复盘/非终点：`phase === 'decision'`、`displayShift.kind === 'day'`、`departmentId === ANCHOR_DEPARTMENT_ID` | `day` | `true`，`<picture>`：≤720px 用 `ed-day-scene-1280.webp`，否则 `ed-day-scene-1920.webp` | 急诊白班等待选择的合成环境氛围，浅纸+青绿，图上叠左侧真实班次标签和“仅氛围、不承载分诊/诊断/结论”声明 |
| 其余白班/门诊/教学/交接等（含未开始的班间等待或非主轴科室） | `day` | `false`，零图 | 同主题浅纸信息面板；非急诊白班不借用急诊环境图，避免暗示错误场所 |

`CareerSliceView` 在已有 `data-slice-phase` 的根节点上加 `data-art-theme={artTheme}`，主内容上方渲染一个 `ArtShiftBanner`。它沿用原复盘 `activeReview`、归档 `reviewingArchive`、`displayShift` 与 `ANCHOR_DEPARTMENT_ID` 的既有计算，不建第二套班次/状态机。测试定位的旧 `data-slice-phase`、按钮/字段/文本不变；新增属性只是给测试/样式观察视觉层。

**数据流（只向下）**：持久化 `CareerSliceState` → `load`/`session`（原 career slice 状态机） → 现有 `buildCareerSliceWorkbenchProps`/复盘投影 → `CareerSliceView` 选 `artTheme/showDayScene` → `ArtShiftBanner` DOM/局部 CSS。没有自 UI 回流到领域层的路径；点选择仍是原 action → 原 `settleCareerSliceChoice` → 存档；复盘确认/跳过/归档重开仍调用原 API。故替换 banner 或主题不会改变数值/时钟/保存内容。

### 26.5 B 案、合成边界与可访问性

- B 案不变量原样：首次复盘一次性说明、非模态（无 `role="dialog"`/`aria-modal`、不锁焦点/滚动）、可略过/收起、确认或收起只完成一次本班；`debrief?: {introSeen, reviewOpen}` 持久化不变。美术把 debrief 标为 `review` 只是视觉降噪，不把复盘变为必读/强制、不改变可操作按钮集合或键盘路径。
- 所有标题/导语/三张职业要点/16 班轨道/工作台/复盘仍是合成工程占位文本与数据；白班场景是无患者、无器材可操作的合成医院走廊插画，不承载分诊级别、诊断、治疗、数值或制度断言。`ArtShiftBanner` 的说明明示“合成环境仅氛围/不承接临床判断”；夜班与复盘同样带合成/不催促声明。不得在后续内容中把装饰图当作医学证据、真实医院平面图或正式惊悚演出。
- 标题图与场景图均为装饰 `alt=""`，避免读屏重复朗读图片文字；真实 DOM 文本与按钮仍可读可聚焦。图标 `aria-hidden` 默认、语义图标才 `role="img"`；颜色之外保留眉题/标题/说明/图标形状。白班与夜班轨道项同粗青绿边栏和同等字重，不将任何一方弱化。
- 自动化范围：`tests/ui/art-integration.test.tsx` 8 项用 SSR/组件树断言白名单、标题标记、主/旧入口、主题/场景矩阵、B 案文本与持久化语义、CSS 顺序/自有 favicon；不测真实绘制像素。真实 Edge 冒烟验证了生产资源加载/主题属性/无未捕获异常/390px 无横向溢出并留图；未进行完整屏幕阅读器、键盘逐项遍历、高对比、强制减少动态、200% 缩放或人工美术验收，不以此自称无障碍认证。

### 26.6 验证记录、来源与扩展点

- v0.13.0 实测：`npm run check` = 21 文件 275 项通过（较 v0.12 记录新增 8 项美术整合测试）；Vite 构建通过；`verify:dist` 14 项预缓存全存在非空、6 个同源相对资源、无外链脚本/样式/图标。真实 Edge headless 隔离 profile + preview 生产 `dist` 冒烟：250 项检查、13 张截图、0 异常/0 console.error/0 Log error，完整数据在 `evidence/v0.13/browser-smoke-report.json`，图在同目录；作者原证据不覆盖。旧 `evidence/v0.10/` 239 项/10 图是历史 v0.11 记录，v0.12 未重跑也不被冒用。
- 浏览器实测状态要点：标题主入口 `.title-screen--art[data-rd-theme=day]` + 真实标题/无字标底图/自有品牌符号；第一个急诊白班决策 `data-art-theme=day, data-art-scene=ed-day, picture img=1`；待确认复盘与归档重开 `review/none/0`；第二班夜班 `night/none/0`、其复盘 `review/none`；终点 `review/none`；16 次选择/16 次确认后 stats 83/68/79、completedByKind day5/night5 及跨班历史保持；刷新恢复待确认、归档不改状态。移动 390×844 标题首屏与终点 `scrollWidth <= innerWidth`，标题 `h1` 与主 CTA 可见。
- 来源/许可照作者台账：原创字标/图标/几何/纸纹/装饰归本项目原创，tokens 与脚本 MIT、视觉内容 CC BY-NC-SA 4.0；标题插画与白班场景为作者记录的 AI 辅助生成（具体模型/提示词哈希/选图/后处理在 `docs/art/slice01-manifest.json`），非第三方既有作品素材；正式对外发布前项目方仍需独立人工美术终审并复核服务条款。本整合未另引入任何外部图片/字体/音效或运行时外链。
- 扩展点：后续惊悚演出/正式病例可由指定 UI 在独立原型与契约中扩展主题语义，但必须沿用本只读边界、保持 B 案/合成标识、更新 D-028 后续 ADR 与真实浏览器证据；不得把危险征象、真实患者数据或未审医学文本塞进装饰插画或 ArtShiftBanner。若要全站换肤、加动效/音频或使用剩余资产，另立工作包与验收，不顺手改 `src/ui/slice/**`、`src/career/**`、存档或作者冻结证据。

## 27. v0.15.0 视频病例首切片：可玩闭环、结构化决策与独立存档（D-029）

本节描述 2026-12-26 落盘的首个“决定 → 结果 → 确认 → 病例小结 → 下一例 → 原型终点”可玩闭环。它是**全合成工程夹具**，不是视频改编、正式剧情或医学结论；不替代 §25 的 P1 参考内核产品化，也不改动 §22–§26 的职业主线、旧夜班或美术资产归属。

### 27.1 模块边界与依赖方向

| 层 | 主要文件 | 职责 | 明确不做什么 |
|---|---|---|---|
| 决策参数契约 | `src/decisions/types.ts` | 定义选项内用药、方案调整、阈值分支、复评、协作等结构化 `VideoCaseDecisionSpec`，以及枚举、中文只读标签、分钟/阈值的稳定展示格式化 | 不判断药物/剂量/阈值是否医学正确，不产生医嘱，不执行真实临床规则 |
| 内容契约与校验 | `src/videoCases/types.ts`、`src/videoCases/validate.ts` | 严格校验病例包、来源/审核元数据、权限引用、选项、效果、ID 唯一性、文本长度和数值范围；导出可抛出中文路径错误的断言函数 | 不做 I/O；不接触 React/DOM/localStorage；不把 `reviewStatus=placeholder` 当作批准 |
| 纯状态机 | `src/videoCases/kernel.ts` | `createVideoCaseState`、`selectVideoCaseOption`、`confirmVideoCaseFeedback`、`continueAfterVideoCaseReview` 与只读查询 | 不修改入参、不写存储、不读时钟/随机数；确认不重算效果，难度不影响结果 |
| 独立存档 | `src/persistence/videoCaseSave.ts` | 槽位 `video-case-slice-auto`；写入封套；读取时严格校验并用内容包重放历史 | 不读其他槽位；不迁移或覆盖职业/旧夜班档；坏档不自动开新局 |
| 展示层 | `src/ui/videoCases/VideoCaseView.tsx`、`src/ui/videoCases/SliceHome.tsx`、`src/styles/video-case.css` | 将内核投影成首页、选择、结果、病例小结、终局、历史与只读 HUD；三态纸徽章/主题呈现；接入已授予权限的禁用状态与“新局”确认 | 不在组件里复制结算/权限逻辑；不展示未审诊疗建议；不自动播放媒体 |
| 入口与应用壳 | `src/ui/App.tsx`、`src/styles/art-integration.css`、`src/main.tsx`、`src/index.ts` | 新增 `video` 入口与可读的存档存在状态；在既有 CSS 顺序末尾加载 `video-case.css`；公共出口重导出内核/校验/存档与决策类型 | 不删除/重排旧入口；旧职业主线和旧夜班的存档键、DOM 行为保持 |

数据流单向：`demoPack / 后续已审内容包 → validate → 纯内核 → state → UI 投影 / 存档封套`。`VideoCaseView.tsx` 仅是集成外壳：调用内核处理事件，只有显式持久化函数才接触 `SaveStore`。`src/decisions/**` 是 v0.15 的纯数据契约，与早期 `src/emergency/**`、`src/clinical/**` 医嘱事务不是同一模块。

### 27.2 内容包 schema（严格、可扩展但不放行未知字段）

- 顶层 `VideoCasePack`：`schemaVersion: 1`、`id`、`version`、`title`、可选 `subtitle/description`、`reviewStatus`、`source`、`actor`、`permissions`、`initialStats`、`cases`。包和病例的 `reviewStatus` 沿用工程来源元数据；当前内置夹具均为 `placeholder`，展示层不得把它写成已审或批准。
- 来源：`source.kind` 与 `source.citation` 必填；`kind` 为 `original | video-adaptation | synthetic-fixture`。`video-adaptation` 必须同时有 `seriesId`、`episodeRef`；`approved` 必须有 `reviewedBy`；`synthetic-fixture` 禁止携带 `seriesId/episodeRef`，避免合成夹具冒充改编来源。这仅是来源元数据校验，不替代版权/医学审核。
- 角色与权限：`actor.roleLabel`、`actor.grantedPermissionIds`；`permissions[{ id, label, description? }]`。已授予 ID 必须在本包有声明且不重复；选项的 `requiredPermissions` 空/缺省表示不设专门权限，否则必须全部属于已授予集合。UI 禁用是体验，内核再次检查才是权限边界。
- 统一难度：`cases[].difficultyTier: 'standard' | 'hard' | 'expert'`，复用 `src/content/difficulty.ts` 的统一枚举与标签，不新造第二套。它是作者对多重问题、演变、资源约束等复杂度的声明，当前不参与权限、数值、时钟或随机计算；也不含随机惩罚。
- 病例：`id/title/subtitle?/difficultyTier/reviewStatus/tags?`、`patient{ displayName, ageLabel, sexLabel, visitId, locationLabel, triageLabel?, tags? }` 与至少一个 `steps[]`。这些字段都是展示用占位资料，不应填入真实患者信息。
- 决策步骤：`id/title/situation/prompt`、至少一个只读 `observations[{ id,label,value,tone?: key|context|pending }]`、可选 `updates[{ id,title,text,tone?: reassess|routine }]`、至少两个 `options[]`。
- 选项：`id/kind/label`，可选 `description/kindLabel/actionLabel/requiredPermissions`，必填 `decision` 与 `outcome{ title,detail,tags?,statusLabel?,nextHint?,effects? }`，可选 `timeCostMinutes`（0–10080 的整数逻辑分钟）。`kind` 为 `first-line | escalation | consult | todo | reassess | other`；`effects` 只允许 `safety/trust/fatigue` 的可选整数调整，每项声明范围 −100..100；结算实际增量按 0–100 夹取后记录，不保存原始越界值。
- 标识符采用小写短横线 token，包/病例/步骤/选项/观测/许可等各自在所属范围唯一；引用必须可解析。校验器拒绝未知字段、非法版本、错误类型、空文本、超限文本、非法枚举、重复 ID 与越界数值，错误路径指向具体字段。

### 27.3 结构化决策参数：工程只承载明确数据，不生成医学判断

每个选项必须携带 `decision: VideoCaseDecisionSpec`，沿用统一 intent 家族与中文只读标签；参数只用于结构化呈现与将来的审校/校验，不驱动真实治疗决策。

- **用药医嘱 `drugs[]`**：每项含 `drug`、`dose{ amount, unit }`、`route`、`release`、`order`、`atMinute`。剂量数值为有限正数（工程范围上限 1,000,000）；顺序为正整数且同一用药列表内唯一；时点为非负整数逻辑分钟。字符串标签不是推荐药物/剂量，当前夹具只使用合成占位参数。
- **阈值分支 `thresholds[]`**：`metric`、`operator: lt|lte|gt|gte|eq|between`、`value`、`unit`、`then`，仅 `between` 可带 `upperValue` 且必须大于 `value`。校验器只验证结构完整性，不判断某个指标该不该用、阈值是否正确或 `then` 在医学上是否成立。
- **时序 `timing`**：`atMinute`、可选 `windowMinutes/repeatCount/intervalMinutes/label`。窗口/间隔为正；`repeatCount` 为 ≥1 整数；当重复次数大于 1 时必须同时给出窗口与间隔，并满足 `interval × (repeatCount − 1) ≤ window`。它是参数自洽检查，不是给药计划建议。
- **有序步骤 `sequence[]`**：非空数组，每项 `order/action/atMinute`；`order` 必须恰好组成 `1..n` 且唯一，动作非空（≤160 字符），时点为非负整数。它与 `drugs[].order` 各自校验；目前只有 `sequence` 强制连续编号。
- **格式化只读**：`formatDecisionMinute` 将逻辑分钟以四舍五入到非负整数后显示为 `T+HH:MM`；`describeDecisionThreshold`、阈值/意图中文标签只用于稳定 UI 展示，不作临床解释。后续正式内容如增加新 intent/参数家族，应扩展契约、校验、测试和 MED/NAR 审校，而不是在 UI 拼字符串或让组件执行规则。

### 27.4 状态、阶段与确定性结算

`VideoCaseState` 保存：`schemaVersion:1`、`packId`、`packVersion`、`caseIndex`、`stepIndex`、`phase`、三项长期统计 `stats{ safety,trust,fatigue }`、`elapsedMinutes`、`pending`（待确认结果或 null）、`history`。首次创建只从内容包 `initialStats` 初始化，不读 localStorage、不做随机。

四个阶段构成最小闭环：

1. `decision`：`selectVideoCaseOption` 检查阶段、选项存在与完整权限，然后对所选 `effects` 逐项 `before → clamp(before+effect, 0..100)`，将实际差值写入新的 `pending`；`elapsedMinutes += timeCostMinutes`，历史追加（含病例/步骤/选项、结果、delta、决策表示、前/后、时间）。返回 `{ ok:false, code:'phase'|'option-missing'|'permission', message }` 或 `{ ok:true,state,entry }`；状态不可变，原状态不受影响。`pending` 存在时重复调用按阶段拒绝，不会重复结算。
2. `feedback`：展示确定性结果、差值、逻辑时间和“下一步提示”。`confirmVideoCaseFeedback` 只消费已结算的 `pending`，不重算数值；若当前病例还有下一步则进入下一步 `decision`，否则进入 `case-review`。无待确认结果或阶段不符会抛出，不静默成功。
3. `case-review`：展示本病例各步骤的决定/结果摘要；`continueAfterVideoCaseReview` 才进入下一例首步 `decision`，或最后进入 `finished`。所以确认后仍可安全刷新在待复盘状态，不会意外丢失待读内容。
4. `finished`：原型终点，不是正式固定结局。保留全部历史、跨病例统计与逻辑时钟；可显式重开覆盖本切片独立档。UI 明示“原型终点/非正式结局”，不宣称完成正式一周或正式职业结局。

`getVideoCaseCaseEntries`、`countCompletedVideoCases`、选项许可/锁原因、已授予权限摘要均为只读查询。第二例直接继承第一例已确认后的三项统计与累计时间；病例之间只有这一条合成状态链，不回写职业主线或旧夜班。相同选项序列完全确定，难度仅被读取用于展示，不改变权限/结果/时间/随机性。未来引入更复杂机制时另立 ADR 与契约，不向本内核暗插随机惩罚。

### 27.5 存档封套与不信任读回

- 封套由 `createVideoCaseSaveEnvelope(state, pack, savedAt?)` 生成：保存 schema 版本、包 ID、包版本、ISO 时间、完整状态深拷贝。`writeVideoCaseSave(store,state)` 写槽位 `video-case-slice-auto`，不改写职业切片、旧夜班或音频偏好槽。
- `readVideoCaseSave(store,pack)` 的投影为 `empty`、`loaded{ state,savedAt }` 或 `invalid{ issues }`。读取异常、无效 JSON、错误版本、其他包、缺字段、无效时间、非法区间、历史被改或原始状态不一致都走 `invalid`；不把原始损坏值静默重置成首步。
- `parseVideoCaseSave` 不只相信存档里的 `stats/pending`：它先验证封套和原始状态形状，再从 `history[].optionId` 用当前内容包重放每一步，并按历史期望相位推进确认/继续。每一条重放结果必须与保存条目经过稳定序列化后完全一致；最终原始状态必须等于合法阶段快照之一（`feedback` 的待确认态，或确认/继续后已落盘的下一阶段）。因此改数值、改阶段/时间、删改历史、使用未授予权限的选项或伪造包版本都会被拒绝。
- 它检测的是结构一致性和同包重放完整性，不替代数字签名/安全服务端防作弊；本项目是离线本地游戏，不承诺对抗能改浏览器代码的玩家。v1 未引入跨版本自动迁移；换正式包/版本时需新 ADR、明确迁移策略并另测，不能让旧档跨包混读。
- UI 生命周期：首页仅在有效读取时启用/提示继续；损坏档只显示错误并停留首页，**显式开始/重开**才写新档并覆盖该切片槽。首切片开始、选择结算、确认、查看/跳过总结与推进、重启均立即写独立槽；选择后刷新/返回标题重进回到待确认结果且不重复结算。`SaveStore` 不可用时仅内存试玩并显示警告；写失败不伪装成功。

### 27.6 UI 投影、三态主题与无障碍边界

- `VideoCaseView` 只负责显示与调用内核：首页说明“先做决定，再读结果”、病例数、步骤数与合成边界；工作台显示进度、当前病例/已确认病例、逻辑时间、病例卡/情境/信息更新/只读观察/决定记录；等待确认的结果页突出确定性差值，不自动前进；病例小结只回顾本病例已确认选择，不充当医学知识解释；终点提供显式“重新开始首切片/返回标题”及记录回看。历史只读可折叠不妨碍主操作。
- 主题由实际阶段/病例主题派生，根节点 `data-rd-theme` 为 `day`（标准占位例、暖纸/墨绿文字/日间）、`night`（高难占位例、深墨底/浅文字/夜间，颜色对比加强）或 `review`（病例小结与原型终点，低刺激的 calm review 阅读面）。全部通过 `video-case.css` 的 `[data-rd-theme]` 局部变量覆盖，复用/受控追加在 `art-integration.css` 的根作用域，不回滚§26 的既有艺术整合；画面仍为原创 CSS/纸徽章/几何装饰，不嵌入真实视频、真实病历、外部图像或运行时外链。
- HUD 中角色、授权状态、三项统计名称/说明、难度标签都来自数据或只读投影；授权外选项保留说明但禁用，且内核直接调用同样拒绝。状态变化由文本、数值、色条共同表达，不仅依赖颜色；提供语义化标题/区域、可聚焦控件与可见焦点样式。动效/减少动态与全站无障碍仍未完成独立审计，不能据 390px 冒烟或单平台截图宣称完整键盘/读屏/高对比/200% 缩放/跨浏览器认证。

### 27.7 工程接口、公共出口与验证

- `src/index.ts` 新导出决策契约、视频病例类型/校验/内核与独立存档；旧公共 API 保留。内置合成夹具从 `src/videoCases/demoPack.ts` 导出 `demoVideoCasePack`。`VideoCaseView` 的 props 接收注入式 `SaveStore | null`、`onExit` 与 `onSavedChange`，便于测试与隔离验证；`App` 仍是保存生命周期的组合根。
- 自动验证：`npm run check` = `tsc --noEmit` + Vitest + `vite build` + `scripts/check-dist.mjs`。本版新增 `tests/videoCases.test.ts` **17 项**（包结构/版本/难度/未知字段、来源门槛、权限与初值、引用/唯一性/非法效果、新局、不可变与夹取/时钟/重复拒绝、确认阶段、真实 delta、内核权限、确定性、独立槽往返、坏 JSON 保留、坏封套、重放篡改、伪造权限历史）与 `tests/decisions.test.ts` **9 项**（药物、阈值分支、时序窗口、有序步骤、可空/路径/断言、枚举只读与格式化），共 26 项。全套 **23 个测试文件、301 项**通过；Vite 7.2.2 输出为静态 `dist/`，预缓存 14 项，无外链脚本/样式/图标。
- 真实浏览器证据在 `evidence/v0.15/browser-smoke-report.json` 及同目录 PNG；脚本 `scripts/smoke-video-case.mjs` 用隔离浏览器 profile、Vite 生产 `dist/` 和本地 HTTP 从标题主入口走完整条路径，记录阶段、存档键、刷新/返回标题恢复、禁用权限、错误角色拒绝与移动宽度。该脚本是集成验证，不替代单元测试、人工医学审校、完整无障碍或跨浏览器认证；旧 evidence 目录的历史数据不被改写。

### 27.8 扩展点、限制与后续工作包

- **正式内容接入**：由 NAR/MED/版权负责人提供原创、已溯源、经审校的病例文本、选项结果、难度理由和结构化决策参数；不得将视频或既有作品的角色/病例/桥段/截图改几个字后塞入。工程已接受 `video-adaptation` 来源元数据，但当前不包含任何真实视频素材、转码、字幕、播放器或正式授权文件；若要真实视频改编须另立来源许可、审校记录与媒体管线。
- **医学与决策内核**：`VideoCaseDecisionSpec` 是数据描述，不连接 `src/clinical/**`、`src/emergency/**`、医嘱执行或监护仪。若要由医学规则驱动检查/阈值提醒，必须另设审校后的参考策略/版本与测试，不在展示层或 CLI 里悄悄新增。
- **难度体系**：后续 EDITOR/NAR/QA 可加按 `difficultyTier` 筛选/统计、作者侧难度说明与覆盖报表；不得把它实现为随机扣血/隐藏惩罚。正式内容难度研究及审校仍由内容/医学/调研 Worker 负责。
- **存档演进**：可后续抽离共用严格存档框架或增加版本迁移，但需保持旧槽隔离、损坏不覆盖、可重放审计；当前三套持久化路由不强行合并。
- **产品化待办**：正式多夜/多班、角色与关系扩写、P1 参考内核 UI、真实媒体、音频、完整可访问性、跨浏览器实机与自动化 CI 工作流仍属后续工作包；v0.15 仅完成合成首切片的工程可玩闭环，不能把 301 项测试或 72 项冒烟当作这些工作完成。
