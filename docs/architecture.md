# 架构说明（第 0 波 + 随机病例库增量）

> 状态：v0.2.0，与本仓库当前源码一致。本文描述**已实现的工程底座、随机病例池契约与后续扩展边界**，不规定正式剧情、病例或医学结论。决策来源及取舍见 [decisions.md](./decisions.md)，目录归属见 [ownership.md](./ownership.md)，并行任务见 [task-board.md](./task-board.md)。

## 1. 目标与非目标

**目标**

- 用数据驱动的纯逻辑核心承载**多夜班长流程**：跨夜保留数值、关系、线索、经历、事实与结束形态，支持多个结局条件、循环、无强制终点的开放停顿，以及可复现的随机病例遭遇。
- 核心规则可独立测试、可重放；页面只是状态的一种投影，不复制规则，不把流程、抽取或结局优先级写死在组件里。
- 所有随机性只来自存档里的显式种子状态：相同内容包、初始种子与选择序列得到相同结果；读档不重掷，刷新不改变已抽到的病例。
- 静态构建、相对路径部署、不依赖后端或运行时远程接口，为 PC 浏览器与离线运行打底。
- 让后续引擎、UI、编辑器、叙事、医学审校、QA 工作包按文件范围并行，交集尽量小。

**非目标（当前阶段）**

- 不在代码或文档中定义正式病例、临床处置、医学事实或医学建议。`demoPack`、`casePoolDemoPack`（`src/content/demoPoolPack.ts`）中的两夜、病例、选项与数值全部是**原创开发占位**，不能当作真实病例模板或医学审校结论。
- 不实现账号、服务器、云存档、联赛、内购、遥测、运行时 LLM/外部 API，也不在运行时下载远程病例库。
- 不声称完成编辑器 UI、正式病例库装配、人工/自动医学审校门禁、真实浏览器离线验收或部署上线；这些是后续工作包。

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
                               ┌────────────────────────────────┐
                               │ src/domain/                    │
                               │ 基础类型、变量/事实、状态快照  │
                               └───────────────┬────────────────┘
                                               │ 仅类型/纯数据
             ┌─────────────────────────────────┼──────────────────────────────┐
             ▼                                 ▼                              ▼
┌──────────────────────────┐       ┌─────────────────────────────┐    ┌──────────────────────┐
│ src/content/             │       │ src/engine/                 │    │ src/persistence/     │
│ schema / validate /      │◄──────┤ conditions / effects /      │    │ save / browser store │
│ compile / 两个 demo 包   │       │ rng / engine 状态机与调度   │◄───┤ 依赖 CompiledContentPack│
└────────────┬─────────────┘       └──────────────┬──────────────┘    └──────────┬───────────┘
             └────────────────────────────────────┼──────────────────────────────┘
                                                  ▼
                                       ┌──────────────────────┐
                                       │ src/index.ts 公共出口│
                                       └──────────┬───────────┘
                                                  ▼
                                  ┌──────────────────────────────┐
                                  │ src/ui/ + src/styles/        │
                                  │ 标题、事件、HUD、结局、存档UI│
                                  └──────────────┬───────────────┘
                                                 ▼
                                        src/main.tsx → index.html
```

依赖单向：`ui → 公共出口/规则模块`；规则与持久化**不得**导入 React、DOM 或 UI；`content` 不得导入 `engine`、`persistence` 或 UI（`content/validate.ts` 的依赖仅限领域类型/常量和 `schema.ts`）；`domain` 不依赖上层。`src/index.ts` 是给 UI、内容工具与测试的稳定出口，新工作包优先经公共出口引用，不深导内部文件。

| 模块 | 当前文件 | 职责 | 明确不做 |
| --- | --- | --- | --- |
| 领域基础 | `src/domain/types.ts`、`src/domain/state.ts` | `VariableValue`、`FactDefinition`、`RngState`、`GameState`、`NightScheduleState`、冷却历史与纯克隆函数 | 不放剧情/病例文本、不执行规则、不访问浏览器 |
| 内容契约与校验 | `src/content/schema.ts`、`validate.ts`、`compile.ts` | 纯 JSON 可序列化的 `ContentPack`、`CaseDefinition`、拍点、条件/效果/结局；静态与语义校验；只读索引（夜班/节点/病例/变体/事实） | 不执行内容、不读写文件或网络、不判断临床正确性、不自动批准审校 |
| 演示内容（非正式） | `src/content/demoPack.ts`、`demoPoolPack.ts` | 旧式两夜链占位包；带 6 个原创占位病例、事实、变体、互斥、固定主线/交接与池拍点、循环/开放/收束的占位包 | **都不是正式剧情或医学内容**；不得把 demo 复制后标成正式病例 |
| 规则引擎 | `src/engine/conditions.ts`、`effects.ts`、`rng.ts`、`engine.ts`、`errors.ts` | 条件求值、效果结算、创建/续夜、选项可用性、选择转换、夜班结算、结局选择、拍点推进、抽病例与变体、冷却/互斥/权重、带种子重放 | 不读系统时钟、不调用 `Math.random()`、不读写存档/环境；不直接写 UI；失败抛带 `code` 的 `GameRuleError` 而非半提交状态 |
| 存档 | `src/persistence/save.ts`、`browserSaveStore.ts` | 封套、全量快照校验（含拍点进度、病例队列、RNG、历史、事实、来源边界）、序列化/反序列化、存储适配器 | 不自动迁移、不修复坏档、不重掷随机数、不承载剧情规则 |
| UI/样式 | `src/ui/App.tsx`、`src/styles/base.css`、`src/main.tsx` | 当前固定使用随机病例池占位包、种子输入、事件/选项、常规 HUD、当前拍点/病例队列/累计抽取 HUD、结局与开放继续、错误提示、自动存档接线 | 不重算抽取/权重/结局、不直接改引擎状态、不写死夜班数；不提供内容包切换 |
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
| `cases?` | 可复用随机病例定义数组；需有 `beats` 里的 `case-pool` 拍点实际抽取才会在游玩中出现。 |
| `scheduler?` | `defaultSeed?`、`allowedReviewStatuses?`、`weights?`；省略时默认种子常量、只允许 `approved`、各维度倍率 1。 |
| `initialState?` | 覆盖初始变量、关系、已发现线索；类型、边界、已声明 id 全部校验。 |
| `nights` | 非空夜班数组；每个夜班可走旧式节点链或新式 `beats` 编排。 |
| `endings` | 结局数组；允许为空并产生 `NO_ENDINGS_DECLARED` 警告，不强迫声明 `final`。 |

变量（判别联合 `kind`）：数值 `number` 有有限初值与可选 `min/max`（写入越界 clamp，`min > max` 非法）；`boolean` 只支持 `eq/ne`、不接受 `variable.add`；`string` 支持 `eq/ne` 与字符串序比较、可用 `variable.set`，不接受 `variable.add`。核心保留数值变量 `reputation`（默认 50）、`fear`（0）、`fatigue`（0）默认边界 `[0, 100]`，可被 `initialState.variables` 覆盖但不能重新声明。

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
- **`case-pool`**：`{ id, kind: 'case-pool', title?, phase: string, count?: {min,max}, filters?: {tagsAny?, severities?, minDifficulty?, maxDifficulty?}, fallbackNodeId? }`。按阶段和过滤条件从整包病例库抽取，逐个走各自命中的变体节点图；一个遭遇结束回到同一池拍点的下一个待遇病例，队列清空后进入下一拍点。

抽取关键规则（均由引擎实现并有测试）：

1. **整夜 2–4 例硬边界**：病历池夜班至少含一个 `case-pool`；每个池 `count` 必须是整数闭区间且位于 `[2,4]`，省略即 `{min:2,max:4}`，`min > max` 非法。同夜多个池的区间合计必须能与 `[2,4]` 相交，否则 `INVALID_CASE_COUNT`。首次进入任一病例池时在可行总范围内抽一次**整夜总目标 `caseDrawTarget`**，之后跨拍点沿用；每个池的当次配额按剩余需求与后续池上下界约束确定（池配额可为 0 并直接推进）。
2. **准入门槛**：`reviewStatus` 必须在 `scheduler.allowedReviewStatuses`（默认 `['approved']`）；病例 `nightPhases` 省略表示不限阶段，否则必须包含该池 `phase`；`filters` 的 `tagsAny` 命中任一标签（省略/空=不限）、`severities` 命中任一档（省略/空=不限）、难度在 `minDifficulty..maxDifficulty`；`requiresFacts` 全部为真；病例 `conditions` 为真；至少一个变体有权重且条件可用。
3. **同夜不重复与互斥对称**：已入选病例本夜不再进入候选；`excludes` 只要 A 排除 B **或** B 排除 A 就互斥（对称执行，校验禁止自排除与悬空引用）；同一病例即使 `cooldownNights: 0` 也不会在同一夜重复。
4. **跨夜冷却**：`caseHistory[caseId]` 记 `timesEncountered`、`lastNightNumber`、`lastVariantId`。若 `cooldownNights > 0` 且 `当前夜序号 - lastNightNumber <= cooldownNights`，本夜不可再入选；等于冷却期结束后才回队。历史在**抽中并确定变体时**记账（队列中的遭遇到此已计数），所以中途读档不会重复计数或重新抽。
5. **权重**：病例基础 `weight > 0`；组合权重 = `weight × severity倍率 × rarity倍率 × difficulty倍率`，未列倍率 1；调度器倍率必须有限非负。权重 ≤ 0 或非有限的组合被排除；按候选声明顺序累加，单次抽样用 `randomValue × total` 落入区间。
6. **变体**：`CaseVariantDefinition` 有 `id`、`label?`、`weight?`（缺省 1、>0）、`conditions?`、`entryNodeId`、`nodes[]`（非空，节点/选项/结果/条件/效果按固定节点同规则校验，但引用限于该变体子图与整包变量/事实/线索）。抽出病例后在满足条件的变体中按权重独立抽一次；抽中的 `{caseId, variantId, phase}` 立即进入存档队列。
7. **零候选与回退**：若某池当次配额最终选不到任何病例，使用 `fallbackNodeId`（若有）进入本夜 `nodes` 中的固定兜底节点；否则跳过本拍点。该兜底节点链以 `nextNodeId: null` 结束时直接进入本池之后的下一拍点，不再抽取本池，因此应作为本池的终止兜底分支；`fallbackNodeId` 校验必须是本夜固定节点。后续池仍可继续；一旦已经抽到病例，后续候选不足时不会把已抽配额改抽成回退。固定脚本拍点不消耗病例配额。
8. **保存粒度**：进入 `case-pool` 时一次性抽定该池配额并写入 `pendingCases`/`activeCase`/历史/累计次数；每个病例节点选择后只推进当前遭遇，不重掷。每步后状态可保存/恢复；非法队列、越界 beatIndex、目标与计数矛盾、历史指向不存在病例等都被严格拒绝。

`CaseDefinition` 字段：`id`、`title`、`summary?`、`tags[]`（可为空数组，但所有标签去重非空字符串）、`severity: routine|urgent|critical`、`rarity: common|uncommon|rare`、`difficulty: 1..5`、`nightPhases?`、`weight > 0`、`cooldownNights >= 0` 整数、`excludes?`、`requiresFacts?`、`conditions?`、`reviewStatus: placeholder|draft|in-review|approved`、`source`、`variants[]`（非空）。这些字段是**技术契约**，不预设“重病例=高严重度”等医学含义。

### 4.7 种子、随机数与调度器（新增）

- `createRun(compiled, options?)` 的 `seed` 可显式传 `0..4294967295` 的无符号 32 位整数；缺省取 `scheduler.defaultSeed`，再缺省为 `0x4e53484f`（`DEFAULT_RUN_SEED`）。非法种子在创建时报 `GameRuleError`。
- `src/engine/rng.ts`：`mulberry32-v1` 的 `drawRandom(rng)` 是纯函数，返回 `[0,1)` 与推进后的 `{ algorithm, seed, state, draws }`；不是加密随机，不用于安全用途。`weightedPickIndex(weights, randomValue)` 是纯函数。
- 只要包声明了 `cases`、`scheduler` 或任一 `beats` 夜班，`createRun` 就在 `persistent` 中保存 `rng`、`caseHistory` 与 `facts`；仅声明 `facts` 的包至少保存 `facts`。每次抽取（目标数、池配额、选病例、选变体）都即时写回 `rng.state` 与 `draws`；所有随机消费顺序固定（候选/变体按声明顺序），所以重放确定。
- 运行时**禁止** `Math.random()`、用系统时间/响应式调度器/外部数据做随机源；UI 的种子输入只是传给 `createRun` 的显式数据。刷新/读档沿用存档内 `rng.state`，不重掷。
- `scheduler.weights` 可按 `severity`、`rarity`、`difficulty` 配倍率；`allowedReviewStatuses` 只能用于**开发/测试解锁**，正式默认只抽 `approved`，不能借权重/过滤器绕过审校门槛（权重 0 只能进一步排除，不能纳入）。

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
└─ pendingNextNightId: string | null
```

不变式：`in-night` 必有 `night`、无待续；`open-ended` 无 `night`，`pendingNextNightId` 非空时可主动继续，为空时停留在该开放态；`concluded` 两者皆无。`nightsCompleted` 只在一夜完整结算后增加；循环结局加 `loops` 并按类型自动续夜或进入可继续的开放态。`schedule` 仅对 `beats` 夜班存在；`caseDrawTarget` 为 `null`（尚未首进病例池）或 2–4；`casesDrawn` 为本夜已抽数且不超过 4；`pendingCases` 不含 `activeCase` 且不与历史本夜重复；`activeCase.nodeId` 必在对应变体中。旧式包的状态不会平白多出 `schedule`/`rng` 等字段。

## 6. 端到端数据流

1. **编写**：NAR 在 `content/cases/<case-id>/case.json` 写单病例（模板、变体、来源、审校标记），在 `content/packs/**` 写夜班/拍点/长线和池编排；EDITOR 在草稿区提供编辑/校验；MED 在 `content/reviews/**` 写侧车审校意见。
2. **校验/编译**：`validateContentPack(json)` 返回问题列表（不抛半截异常、不默默修补）；`compileContentPack` 只接受无错误包，生成不可变索引 `nights/nodes/cases/facts/endings` 等。病例池容量/范围、来源、引用、互斥、变体子图都在这里失败即挡住。
3. **开局**：当前 UI 固定加载 `casePoolDemoPack` 并接收可选种子（正式内容包的注册/接入由 ARCH 后续完成）→ `createRun(compiled, { seed })` → 建立持久变量/关系/线索与已声明事实；若包声明了 `cases`/`scheduler`/`beats`，同时建立 `rng` 与 `caseHistory`；进入含 `beats` 的夜班时才建立该夜 `schedule`。开局不抽病例，直到走到病例池。
4. **流程推进**：`getActiveBeat`/`getCurrentNode`/`getActiveCaseContext` 告诉 UI 当前拍点、固定节点或病例遭遇；`getChoiceAvailability`/`getAvailableChoices` 给出可选/锁定选项与原因；`applyChoice(state, compiled, choiceId)` 在旧式/固定节点与病例节点间正确分派，校验拍点/节点/遭遇一致性，先完整校验后克隆并应用效果。
5. **病例池触发**：脚本节点到末端 → 进入下一拍点 → 若为 `case-pool`：按 4.6 一步抽目标/配额/病例/变体，写历史/RNG/队列 → 启动首个遭遇；一个遭遇结束 → 下一个 `pendingCases` 或完成本池进入下一拍点；全部拍点结束 → 结算夜班。
6. **夜班结算/结局**：按规则选结局、应用效果、记 `endingHistory`，按 `final/open/cycle` 收束、自动进入下一夜、进入可继续开放或停留；无命中沿后继/默认后继，无后继进入开放停顿。`continueFromOpenEnding` 可继续；新开一局用 `createRun` 重建（不重置旧档以外的任何内容）。
7. **存档**：每次成功转换后 `createSaveEnvelope(state, compiled)` → `serializeSave` → `createBrowserSaveStore(localStorage).save('autosave', ...)`，即 `localStorage['night-shift-unfinished:save:autosave']`（单槽 `autosave`）。读档 `parseSave(serialized, compiled)` 校验格式、版本、包绑定、全量状态与调度不变式；失败显示问题列表，不自动修复、不重掷。

## 7. 存档与跨夜持久化

- 封套 `{ format: 'night-shift-unfinished-save', schemaVersion: 1, savedAt, packId, packVersion, state }`；`parseSave` 返回 `{ ok: true, envelope, state }` 或 `{ ok: false, errors }`，不抛裸异常给 UI。
- `validateStoredState` 检查：变量/关系/事实的类型、有限性、边界、完整性与已声明引用；线索内容、日期与状态；endingHistory/lastCompletion/phase/pendingNextNightId 一致性；夜班与节点引用；**新调度字段**：RNG 算法、种子/状态为 uint32、`draws` 非负整数；`caseHistory` 的病例、计数夜序号、变体与当前夜上限一致性；`facts` 与声明事实一致；`schedule` 的拍点下标、`caseDrawTarget`、`casesDrawn`、待遇/激活遭遇的病例/变体/阶段/节点/访问记录/决策数、本夜不重复、当前拍点与节点状态匹配、配额边界。声明 `cases`/`scheduler`/`beats` 的包，其存档必须带 `rng`、`caseHistory`、`facts`，含 `beats` 的夜班运行时必须带 `schedule`；仅声明 `facts` 的包必须带完整 `facts`；没有这些特性的旧包仍接受旧的精简形状（存档测试包含两者）。
- 存档只保存 `packId + packVersion`，不内嵌整包；换包/换版本会拒绝（除未来显式迁移，当前无迁移器）。损坏或篡改的 RNG/队列不会被“修好”。`localStorage` 不可用的降级与手动导出/多槽/迁移仍是后续工作。

## 8. 静态构建与离线应用壳

- `npm run build`：`tsc --noEmit && vite build`；`base: './'`，产物为普通静态文件，无后端、无运行时远程请求。
- 构建插件按产物内容生成 service worker 预缓存清单；`scripts/check-dist.mjs` 检查 `dist` 必要文件、manifest/SW、无外链与资源路径。manifest 引用本地生成的原创图标；字体、CSS、JS 全在包内。
- 以上只证明构建与静态产物检查；真实浏览器离线刷新、首启/升级缓存与子路径托管验收属于 QA。

## 9. 界面呈现层（当前占位）

`src/ui/App.tsx` 是单页状态投影：标题页固定加载 `casePoolDemoPack`（不提供内容包切换；旧式 `demoPack` 仅保留为引擎/存档回归夹具）、新局与可选种子输入、自动读档/存档；游戏内显示夜班/当前拍点、种子与 RNG 抽取计数、已抽数/目标数、待遇病例队列与当前病例变体（占位标题）、变量/关系/线索与事实 HUD、玩家选项/锁定原因、历史与结局说明、开放继续。当前病例池的占位 UI 只是让调度可实际游玩/观察，不是最终 HUD、夜班编辑器或惊悚演出；UI 的进一步拆分见任务板与所有权。

## 10. 扩展点与变更触达面

| 需求 | 首选扩展点 | 不应做什么 |
| --- | --- | --- |
| 新变量/关系/事实/数值平衡 | 内容包数据 + 现有 schema | 为单个剧情在 UI/引擎写特判 |
| 新条件/效果/结局语义 | `schema.ts` → `validate.ts` → `compile.ts` → `conditions/effects/engine` → 单测/存档/文档；由 ARCH 记录决策 | 在 UI 里预判或传字符串表达式 |
| 新病例 | `content/cases/**` 单病例模板 + 池编排；NAR/MED 负责内容，不用改引擎 | 复制 demo 冒充正式病例；未审校标 `approved` |
| 新病例筛选/权重维度 | 新增可选 scheduler 字段与校验/索引/测试，默认值保持旧包不变 | 把医学判断写成硬编码权重；更改 RNG 算法而不升版本/不迁移 |
| 新夜班结构 | `beats` 新增可选字段/新拍点种类需 ADR + 契约版本策略 | 把多夜写死为固定数量或让 UI 驱动流程 |
| 新存档槽/导入导出/迁移 | `persistence/**` + UI；先定格式与兼容/拒绝策略 | 静默丢弃坏档、读档时重掷 RNG、自动改旧档 |
| 编辑器/审校视图 | 草稿/侧车只读/lint，复用公共校验和类型 | 自动把 `reviewStatus` 改 `approved`，改引擎规则 |

## 11. 内容生产与医学审校的集成边界

- **单病例库**：`content/cases/<case-id>/case.json` 是正式 `CaseDefinition` 的唯一事实源（NAR 所有），可附 narrative notes；`content/packs/**` 负责夜班/拍点/池编排与结局（NAR 所有）。两者装配为可运行 `ContentPack` 的构建/导入工具尚未实现，由 ARCH 后续接入；在那之前 demo 仍为 ENGINE fixture。**病例池编排不等于病例包，也不等于正式内容已接入 UI。**
- **草稿/编辑器**：`content/drafts/cases/**`、`content/drafts/pools/**`、`src/editor/cases/**`、`src/editor/pools/**` 归 EDITOR；草稿经校验后由 NAR 验收晋升，EDITOR 不得直接写 `content/cases/**` 或 `content/packs/**`，不得自动核准审校状态。`src/editor` 目前尚未实现。
- **来源与审校**：`source` 由 NAR 据实填写（`licensed`/`public-domain` 必须有 `reference`）；`reviewStatus` 是运行时技术筛选字段，正式默认只抽 `approved`。MED 的结论写 `content/reviews/cases/**`（按 `caseId`/`variantId`/节点定位），NAR 根据意见升版本/修订；MED 不直接改剧情或代码。本波只实现 `source`/`reviewStatus` 字段、校验与默认门控，未实现审校台账解析、自动覆盖门禁或任何真实审校结论。开发用 `demoPoolPack` 使用 `placeholder` 并在自己的 `allowedReviewStatuses` 里显式放开，属于开发解锁，不能作为正式发布配置。
- **审校对象粒度**：病例级元数据、每个变体（权重、条件、节点/选项/效果）、每条事实/线索以及其在池编排里的出现条件，都需能由源文件稳定 id 定位；不要让审校意见只能指向“整包”。

## 12. 质量门禁与已知缺口

- 基线命令：`npm run check` = `typecheck`（`tsc --noEmit`）→ `vitest run` → `tsc --noEmit && vite build` → `verify:dist`（`scripts/check-dist.mjs`）。CI 模板待授权接入，远端实际结果不凭模板宣称。
- 测试层次：`tests/smoke.test.ts`（端到端基础流程/构建产物清单）；`tests/engine.test.ts`（旧式规则/状态/结局）；`tests/content-validation.test.ts`（包、条件、效果、结局校验）；`tests/persistence.test.ts`（严格存档/浏览器适配器）；`tests/case-scheduler.test.ts`（随机池：默认种子/确定性、2–4 例、同夜去重与冷却、回队、变体条件与回退、final/cycle/open、中途存档、坏档拒绝、旧包兼容、来源声明、互斥对称与性质、每步可存档）。
- 已由本增量测试/实现覆盖：种子（显式/包默认/缺省/非法）、刷新与读档不重掷、队列和当前遭遇恢复、权重与准入门槛、同夜去重/跨夜冷却、互斥对称、变体条件与回退、旧包形状与存档兼容、来源字段校验；具体数量以 `npm test` 输出为准。
- 已知缺口：无正式病例/编辑器/审校发布门禁/真实浏览器 E2E/多个随机算法版本迁移/多槽与导入导出；仅 demo 包可玩且示例文本是占位；临床内容正确性未评估。`npm` 依赖和锁文件只由 ARCH 维护。

## 13. 变更纪律

- 改变公共契约或既有规则语义：先改/补 ADR（与旧条目冲突时追加取代说明，不改写历史），再改 schema/validate/compile/engine，同步存档与性能/性质测试，更新本文、任务板、所有权与 README。
- 保持纯函数、入参不变、失败不半提交、随机只用存档 RNG；新增字段优先可选且提供默认值，避免无故迫使旧包/旧档改形状。若确需 breaking change：提升内容包/存档版本并先定迁移/拒绝策略。
- 任何人提交前运行 `npm run check`（或解释仅文档改动的原因）；只动所有权范围内文件；不输出凭据、不修改其他项目或 DSH。
