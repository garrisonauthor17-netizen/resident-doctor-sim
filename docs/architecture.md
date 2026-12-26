# 架构说明（第 0 波基线）

> 状态：v0.1.0，与本仓库当前源码一致。本文描述**已实现的工程底座与后续扩展边界**，不规定正式剧情或医学结论。决策来源及取舍见 [decisions.md](./decisions.md)，目录归属见 [ownership.md](./ownership.md)，并行任务见 [task-board.md](./task-board.md)。

## 1. 目标与非目标

**目标**

- 用数据驱动的纯逻辑核心承载**多夜班长流程**：跨夜保留数值、关系、线索、经历与结束形态，支持多个结局条件、循环与无强制终点的开放停顿。
- 核心规则可独立测试、可复现；页面只是状态的一种投影，不复制规则，不把流程写死在组件里。
- 静态构建、相对路径部署、不依赖后端或运行时远程接口，为 PC 浏览器与离线运行打底。
- 让后续引擎、UI、编辑器、叙事、医学审校、QA 工作包可以按文件范围并行，交集尽量小。

**非目标（当前阶段）**

- 不在代码或文档中定义正式病例、临床处置、医学事实或医学建议。`notesCollected`、`placeholder_colleague`、“夜班体征”等都是占位。
- 不实现账号、服务器、云存档、联赛、内购、遥测、运行时 LLM/外部 API。
- 不声称完成医学审校、编辑器体验、离线浏览器实机验收或多浏览器兼容验收；这些是后续工作包。

## 2. 技术选型与理由

| 选型 | 当前版本/配置 | 理由 |
| --- | --- | --- |
| TypeScript | 5.9.3，`strict`、`noUncheckedIndexedAccess`、`noUnusedLocals`、`noUnusedParameters`、`verbatimModuleSyntax` | 内容包、条件、状态和存档引用靠判别联合与编译期检查防错；长流程数据结构的重构更安全。 |
| React + React DOM | 19.2.0 | 适合以状态投影为主的文字交互界面；后续 HUD、线索档案、演出层可组件化，不需要为当前规模引入全局状态框架。 |
| Vite | 7.2.2，`@vitejs/plugin-react` 5.1.1 | 开发启动快、静态构建产物明确；配置 `base: './'` 以支持根路径或子路径静态托管；可通过构建插件生成离线应用壳。Node 要求 `>=22.12.0`。 |
| Vitest | 4.0.13，`environment: 'node'` | 与 Vite/TypeScript 同栈，适合优先覆盖纯逻辑、存档和校验；当前不做 DOM 测试。 |
| CSS | 原生 CSS 变量、系统字体栈、本地 SVG/PNG | 无 UI 框架、无远程字体、无 CDN，离线体积与依赖可控；后续惊悚演出可在 UI 所有权内扩展，保持对 `prefers-reduced-motion` 的可访问性设计。 |
| 持久化 | `localStorage` + 版本化 JSON 封套 | PC 浏览器本地单机、无后端即可自动存档；存档先经过严格校验，未来可替换存储适配器或增加文件导入导出。 |
| 离线 | 构建期生成 Service Worker | 不增加运行时依赖；对同源静态资源 cache-first、导航回退到 `index.html`。真实浏览器离线回归留给 QA。 |

当前刻意**没有**引入：路由、Redux/Zustand 等状态库、后端、数据库、i18n 库、CSS 框架、Electron/Tauri、PWA 更新提示库。需求出现前由架构 ADR 决策，避免底座过重。

## 3. 模块边界与依赖方向

```text
                     ┌──────────────────────────────┐
                     │ src/domain/                  │
                     │ 基础类型、核心变量、状态快照 │
                     └──────────────┬───────────────┘
                                    │ 仅类型/纯数据
            ┌───────────────────────┼────────────────────────┐
            ▼                       ▼                        ▼
┌───────────────────────┐  ┌──────────────────────┐  ┌──────────────────────┐
│ src/content/          │  │ src/engine/          │  │ src/persistence/     │
│ schema / validate /   │◄─┤ conditions / effects │  │ save / browser store │
│ compile / 占位内容包  │  │ engine 状态机        │◄─┤ 依赖 CompiledContentPack│
└──────────┬────────────┘  └──────────┬───────────┘  └──────────┬───────────┘
           └──────────────────────────┼─────────────────────────┘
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

依赖必须单向：`ui → 公共出口/规则模块`，规则和持久化**不得**导入 React、DOM 或 UI；`content` 不得导入 `engine`、`persistence` 或 UI；`domain` 不依赖上层。`src/index.ts` 是给 UI 与测试的稳定出口，以后新工作包优先经公共出口引用，不深层导入内部文件。

| 模块 | 当前文件 | 职责 | 明确不做 |
| --- | --- | --- | --- |
| 领域基础 | `src/domain/types.ts`、`src/domain/state.ts` | `VariableValue`、`RunPhase`、`EndingKind`、`ClueStatus`、核心变量/关系/线索定义、`GameState` 与克隆函数 | 不放剧情文本、不执行规则、不访问浏览器 |
| 内容契约 | `src/content/schema.ts`、`validate.ts`、`compile.ts` | 纯 JSON 可序列化的 `ContentPack`、`Condition`、`Effect`、`EndingDefinition` 等；静态与语义校验；只读编译索引 | 不执行内容、不读写文件/网络、不决定临床正确性 |
| 占位内容 | `src/content/demoPack.ts` | 一份 `satisfies ContentPack` 的开发占位包，供冒烟、测试和 UI 占位演示 | **不是正式剧情或医学内容**；正式包放 `content/packs/`，不要把它当模板写真实病例 |
| 规则引擎 | `src/engine/conditions.ts`、`effects.ts`、`engine.ts`、`errors.ts` | 条件求值、原子效果结算、开局、选项可用性、选择转换、夜班结算、结局选择、开放续夜、夜序显示 | 不读时钟/随机数/存档/环境；不抛裸字符串错误；不直接保存 |
| 存档 | `src/persistence/save.ts`、`browserSaveStore.ts` | 存档封套、全量快照校验、序列化/反序列化、存储适配器接口 | 不自动迁移、不把非法存档“修好”、不承载剧情逻辑 |
| UI/样式 | `src/ui/App.tsx`、`src/styles/base.css`、`src/main.tsx` | 占位标题页、事件与选项、HUD、结局视图、错误条、自动存档接线、生产 SW 注册 | 不自行实现数值/结局规则、不写死夜班数或分支、不直接改引擎状态 |
| 入口与静态壳 | `index.html`、`public/manifest.webmanifest`、`public/icon*`、`vite.config.ts`、`scripts/*` | 页面入口、应用清单、本地图标、构建期 SW、产物检查、图标生成 | 不引入外部脚本、样式、字体或远程 API |

## 4. 内容包 schema（`schemaVersion: 1`）

`ContentPack` 是纯 JSON 兼容对象。当前占位包用 TS 对象加 `satisfies ContentPack`，正式包计划以 JSON 文件在 `content/packs/` 管理，并在构建/校验边界解析后交给 `validateContentPack`/`compileContentPack`。类型定义以 [src/content/schema.ts](../src/content/schema.ts) 为准。

### 4.1 顶层结构

| 字段 | 说明 |
| --- | --- |
| `schemaVersion` | 必须为 `1`；不支持其他版本，不应悄悄接受未来版本。 |
| `id`、`version`、`title` | 非空字符串。存档与内容包 `id + version` 强绑定，内容改变导致旧存档不兼容时应提升 `version` 并设计迁移。 |
| `description?` | 可选简介。 |
| `entryNightId` | `nights` 中必须存在的开局夜班。 |
| `defaultNextNightId?` | 夜班自然结束且未命中结局、夜班本身也无 `nextNightId` 时的全局默认下一夜；`null` 或缺省表示不自动继续。 |
| `variables?` | 额外变量定义数组；不能重复，也不能占用保留的核心变量 id。 |
| `relationships?` | 数值关系定义数组；`initial` 必填，`min/max` 可选。 |
| `clues?` | 长期线索定义，至少 `id` 与 `label`。 |
| `initialState?` | 覆盖开局初始值：`variables`、`relationships`、`clues`；类型、边界与已声明 id 都会校验。 |
| `nights` | 夜班定义数组，至少包含一个夜班。 |
| `endings` | 结局定义数组。允许为空但会产生 `NO_ENDINGS_DECLARED` 警告，此时流程走自然续夜/开放停顿；没有“必须声明一个 final”的强制要求。 |

变量定义（判别联合 `kind`）：

- `number`：`initial` 有限数值；可选 `min`、`max`，写入时越界截断（clamp）；`min > max` 非法。
- `boolean`：仅 `eq` / `ne` 比较，不参与顺序比较，不接受 `variable.add`。
- `string`：可 `eq/ne` 及顺序比较（当前实现按 JavaScript 字符串序），可用 `variable.set` 改写；不接受 `variable.add`。
- 核心保留变量：`reputation`（声誉，占位初值 50）、`fear`（恐惧，0）、`fatigue`（疲劳，0），均为数值，默认边界 `[0, 100]`；内容包可通过 `initialState.variables` 覆盖初始值，但不能重新声明。

### 4.2 夜班、事件节点、选项

- `NightDefinition`：`id`、`title`、`order?`、`entryNodeId`、`nodes[]`、`nextNightId?`。`nextNightId` 可省略或为 `null`；如给出必须指向已声明夜班。`order` 是作者侧排序元数据，**引擎不按 `order` 自动跳转**，路线由显式夜班/结局后继决定。
- `EventNode`：`id`（在同一夜班内唯一）、`title?`、`body`、`choices[]`。节点 id 只需在所属夜班内唯一；`CompiledContentPack.nodes` 以 `nightId → nodeId → EventNode` 两级索引。
- `ChoiceDefinition`：`id`（同一节点内唯一）、`label`、`conditions?`、`outcome`。省略 `conditions` 表示恒可选；锁定选项仍可由 `getChoiceAvailability` 返回给 UI 展示，但 `applyChoice` 会再次校验，不能绕过 UI 执行。
- `OutcomeDefinition`：`nextNodeId` 为同一夜班内下一节点 id，或 `null` 表示结束本夜；`effects?` 在执行时先于节点跳转/结算按数组顺序结算。

### 4.3 条件（`Condition`）

可序列化表达式，不使用 `eval`、`Function` 或字符串脚本。校验器限制嵌套深度（32 层）。

| 形式 | 语义 |
| --- | --- |
| `{ type: 'all', conditions: [...] }` | 全部为真；空数组为 **true**。 |
| `{ type: 'any', conditions: [...] }` | 任一为真；空数组为 **false**。 |
| `{ type: 'not', condition }` | 逻辑非。 |
| `{ type: 'compare', left, operator, right }` | `left` 是 `{kind:'variable'\|'relationship'\|'derived', id}`，`right` 是 number/boolean/string 字面量；`operator` 为 `eq/ne/lt/lte/gt/gte`。两侧类型须相容；boolean 仅支持 `eq/ne`；变量/关系/派生值必须已声明。 |
| `{ type: 'clue', clueId, status? }` | 线索已发现即为真；提供 `status` 时还要求当前状态为 `open` / `confirmed` / `dismissed`。 |

派生的数值引用：`nightNumber`（当前进行中的夜班序号，等于 `nightsCompleted + 1`；选项/结局判定都在本夜完成计数前进行）、`nightsCompleted`、`loops`。引擎不使用系统时间或随机数；需要“长期”或“重复”时用这些持久计数与线索状态表达。

### 4.4 效果（`Effect`）

按声明顺序原子结算，任何一步抛错则该次转换整体不落地（引擎在克隆上操作，原状态不变）：

| 形式 | 语义 |
| --- | --- |
| `{ type:'variable.set', variableId, value }` | 类型必须匹配；数值写入按定义 min/max 截断。 |
| `{ type:'variable.add', variableId, amount }` | 仅 `number` 变量；`amount` 必须有限；结果截断。 |
| `{ type:'relationship.add', relationshipId, amount }` | 数值关系累加并按定义边界截断；不能 `set`（第 0 波无关系 set 效果）。 |
| `{ type:'clue.discover', clueId, note? }` | 首次发现：状态 `open`，`discoveredOnNight` 与 `updatedOnNight` 记为当前夜序。重复发现幂等：保留原发现夜与状态，`updatedOnNight` 刷新为当前夜序，带 `note` 时更新备注。 |
| `{ type:'clue.update', clueId, status, note? }` | 线索必须已经发现，否则抛 `CLUE_NOT_DISCOVERED`；更新状态、可选备注与 `updatedOnNight`。 |

`nightNumber` 在夜班进行中的选项效果与结局效果结算时为 `nightsCompleted + 1`。`nightsCompleted` 在每次夜班结算（无论是否命中结局、命中何种结局）后加一；`loops` 仅当被选中的结局 `kind === 'cycle'` 时加一。二者都是无符号的非负整数字段（存档校验不允许负数或非整数）。

### 4.5 结局声明（`EndingDefinition`）

| 字段 | 说明 |
| --- | --- |
| `id`、`kind`、`title` | `kind` 只能是 `final`（收束）、`open`（开放）、`cycle`（循环）。 |
| `summary?` | 结局说明文本。 |
| `conditions` | 必须匹配的条件；数组声明顺序是优先级并列时的次序依据。 |
| `priority?` | 有限数值，省略为 `0`；越大越优先。 |
| `nightId?` | 仅在该夜班结算时参与判定；省略表示任何夜班都可判定。 |
| `maxOccurrences?` | 正整数或省略；统计已记录的 `endingHistory` 次数，达到上限后不再命中（可按历史重复机制替代硬编码循环次数）。 |
| `effects?` | 仅**最终被选中**的结局，在进入下一阶段前结算一次。 |
| `nextNightId?` | `final` 必须省略或为 `null`；`cycle` 必须给出有效夜班 id；`open` 可选，缺省时按“夜班 `nextNightId` → 包 `defaultNextNightId` → `null`”回退。 |

**判定顺序与开放形态**（`finishNight`）：

1. 先用**选项效果结算后**的状态过滤所有结局：`nightId` 相符（如设置）、未超过 `maxOccurrences`、`conditions` 为真。
2. `compileContentPack` 已按 `priority` 降序、并列按 `endings` 数组声明顺序排序；第一个匹配者 `chosen` 被采用，所有匹配者的 id 记入 `matchedEndingIds`（仅 `chosen` 应用 `effects` 并写入 `endingHistory`）。
3. `final`：`phase = 'concluded'`，`night = null`，没有待续夜班；这是某个内容包分支的收束，不是引擎唯一认可的结局。
4. `open`：`phase = 'open-ended'`，`night = null`；若解析出下一夜，写入 `pendingNextNightId`，玩家通过 `continueFromOpenEnding` 主动继续；不会自动开始。若为 `null`，可停在此处或重新开始。
5. `cycle`：自动调用 `beginNight(nextNightId)`；循环计数加一，全部持久状态保留。因有 `maxOccurrences` 等条件约束，内容作者可以避免强制无限循环，让低优先级或自然开放分支接管。
6. 未命中任何结局：按夜班 `nextNightId` → 包 `defaultNextNightId` 解析；有下一夜则自动进入，否则进入 `open-ended`、`pendingNextNightId = null`。**引擎不会为了收尾硬造 `final`。**

说明：`nightsCompleted` 统计的是“累计完成的夜班次数”，`loops` 是“命中的循环结局次数”，两者含义不同；展示夜序 `getDisplayNightNumber` 在进行中取 `nightsCompleted + 1`，停顿/收束取 `nightsCompleted`。`nextNightId` 可以回到同一夜班（见占位循环）或任意已声明夜班，因此“夜班 id 数”不等于流程长度。

## 5. 运行态状态模型

`src/domain/state.ts` 的 `GameState` 是**完整、可序列化、按值快照**；引擎对旧状态只读，转换返回新对象（JSON 深克隆，当前数据规模无需结构共享）。

```ts
interface GameState {
  schemaVersion: 1;
  phase: 'in-night' | 'open-ended' | 'concluded';
  persistent: {
    variables: Record<string, number | boolean | string>;
    relationships: Record<string, number>;
    clues: Record<string, ClueRecord>; // status / discoveredOnNight / updatedOnNight / note?
    nightsCompleted: number;
    loops: number;
  };
  night: null | {
    nightId: string;
    nodeId: string;
    visitedNodeIds: string[];
    decisionsMade: number;
  };
  endingHistory: EndingRecord[];
  lastCompletion: null | {
    nightId: string; nightNumber: number;
    endingId: string | null; kind: EndingKind | null;
    matchedEndingIds: string[]; nextNightId: string | null;
  };
  pendingNextNightId: string | null;
}
```

- `persistent` 是跨夜核心：进入下一夜/循环/从开放停顿继续时保留，重新开局才重置。
- `night` 只存在于 `in-night`；停下、收束时为 `null`。`visitedNodeIds` 记录当前夜本次进入后的节点轨迹，`decisionsMade` 记录本夜成功执行的决策次数；它们不跨夜累计（在 `beginNight` 重新初始化）。当前没有“节点不可重访”规则或最大步数限制，内容作者应避免无出路环；需要限制时可后续以 ADR 加规则。
- `endingHistory` 只记录**被选中的**结局；`lastCompletion.matchedEndingIds` 则暴露所有同时满足的结局，便于 UI/调试解释优先级覆盖。自然开放停顿也写 `lastCompletion`（`endingId: null, kind: null`），但不会向 `endingHistory` 追加记录。
- `schemaVersion` 在运行态与存档封套均存在，当前只接收 1。

## 6. 端到端数据流

```text
[作者/编辑器/叙事工作包]
       │ 产出 ContentPack（占位 TS 对象 / 未来正式 JSON 包）
       ▼
validateContentPack(input) ──error──▶ 拒绝：ValidationIssue[]（含 code/path/message/severity）
       │ 通过（warning 不阻断，可被工具展示）
       ▼
compileContentPack(pack) ──▶ 只读 CompiledContentPack：nights / nodes / endings（已排序）/ endingIndex /
       │                      variables（含核心变量）/ relationships / clues
       ▼
createRun(compiled) ──▶ GameState{phase:'in-night', night:{entryNightId 的 entryNodeId,…}, persistent 初始值}
       │
       ▼
UI 查询 getCurrentNode / getChoiceAvailability ──▶ 渲染正文、选项与锁定原因（全部映射自数据）
       │ 用户点击
       ▼
applyChoice(state, compiled, choiceId)
       ├─ 校验阶段/夜班/节点/选项/条件；失败抛 GameRuleError，不修改入参
       ├─ 克隆 → 顺序 applyEffects（变量/关系/线索）
       ├─ nextNodeId 非 null → 更新当前节点、轨迹、决策数
       └─ nextNodeId 为 null → finishNight：选结局/应用结局效果/更新计数与历史/决定下一阶段
       ▼
新 GameState → React 更新界面
       ├─ createSaveEnvelope(state, compiled[, savedAt]) → serializeSave
       └─ SaveStore.save('autosave', json) → localStorage
       │
       ▼（重新打开/读档）
SaveStore.load('autosave') → parseSave(raw, compiled) → 封套校验 + validateStoredState(state, compiled)
       ├─ ok:false → 界面展示 SaveIssue，不覆盖存档
       └─ ok:true → 恢复 GameState；后续仍由同一 engine 函数推进
```

关键性质：

- **规则与渲染分离**：UI 不计算“是否满足条件”或“该选哪个结局”，只调用引擎查询/转换；所有夜班、节点、阈值、UI 标签的数值/文本来自内容包或通用界面文案。
- **转换原子性**：`applyChoice` 与 `continueFromOpenEnding` 对入参不修改；抛 `GameRuleError` 时 UI 只显示错误，不改变已显示状态，也不会写入失败存档。注意 `applyChoice` 使用克隆，因此即使失败也不会留下“结算到一半”的改动。
- **失败可见**：当前 UI 将 `GameRuleError.code` 与校验/存档错误显示在 `role="alert"` 区域；自动存档失败会提示但仍允许本次内存进度继续，后续可改为显式“未保存”徽标。
- **无随机与时钟**：同一个 `(state, compiled, choiceId)` 得到同一个结果；`savedAt` 只由 `createSaveEnvelope` 的默认参数写入封套元数据，不影响规则结果。

## 7. 存档与跨夜持久化

- **封套**：`SaveEnvelope = { format: 'night-shift-unfinished-save', schemaVersion: 1, savedAt: ISO 时间字符串, packId, packVersion, state }`。`format` 与 `schemaVersion` 错误、`packId` 或 `packVersion` 不匹配都会拒绝读取。
- **严格校验**：`validateStoredState` 检查：状态版本、阶段、当前夜（`in-night` 必须有 `night` 且指向已声明夜班/节点；其他阶段 `night === null`）、所有已声明变量/关系必须存在且类型/边界正确、不能出现未声明键、线索记录与声明一致且夜序合法（发现夜 ≥ 1、更新夜 ≥ 发现夜）、结局面板记录与命中 id 已声明、`pendingNextNightId` 与阶段一致（`concluded` 不得有待续夜）。`parseSave` 先判 `INVALID_JSON`，再校验封套并汇总状态问题；全部通过才返回 `{ok:true,envelope,state}`。
- **不迁移**：当前只接受 `schemaVersion: 1`，没有自动迁移、降级或“尽力修复”。更改存档结构/内容包版本前，必须显式提升版本并设计迁移；第 0 波不假装兼容旧版本。
- **浏览器适配器**：`createBrowserSaveStore(storage, namespace = 'night-shift-unfinished')` 只管理 `${namespace}:save:<slot>`；`listSlots` 只返回本命名空间槽并按字典序排序。核心 `save.ts` 不依赖 `window`，可在 Node 测试和未来其他存储后端复用。
- **当前 UI 策略**：启动时读取 `autosave` 是否存在但仅在用户点击读档后解析；每次成功选择/开放继续立即覆盖写 `autosave`；新开局本身不立刻写入，首次选择后才落盘。没有多槽位、手动保存、导出导入、自动迁移或跨设备同步；这些需要后续工作包在已定所有权内扩展，并在标题页明确说明覆盖/兼容行为。

## 8. 静态构建与离线应用壳

- `vite.config.ts` 设置 `base: './'`，`index.html` 用相对 `./icon.svg`、`./manifest.webmanifest` 等；产物不依赖根路径，可部署到 GitHub Pages 子路径或任意静态目录。`server.host` / `preview.host` 为 `127.0.0.1`，仅本机监听。
- 构建插件 `offlineAppShell` 在 `generateBundle` 阶段把所有非 source map、非 `sw.js` 的产物文件及 `public` 中的 manifest/图标列入 `PRECACHE_URLS`（以 `./` 开头），按文件内容计算 hash 命名 `night-shift-shell-<hash>` 缓存；`install` 预缓存并 `skipWaiting`，`activate` 只清除同前缀旧缓存并 `clients.claim`。
- `fetch` 仅拦截 GET 同源请求：导航请求回退缓存中的 `./index.html`，其余缓存优先、缺失再取网络。第三方/跨域请求不拦截；`npm run dev` 不注册 Service Worker，避免缓存开发热更新。
- **未验证范围**：`npm run verify:dist` 只验证产物层面的相对引用、预缓存列表、manifest 与前端没有未登记远程 URL 字面量；React 生产构建内嵌的 `https://react.dev/errors/` 与 XML 命名空间常量被明确列为惰性豁免，不代表网络请求。真实断网首次加载、重载后离线可玩、Service Worker 更新、多浏览器矩阵需要后续 QA 用真实浏览器验收。
- 安全与隐私：全部静态同源资源；无运行时外链、无分析脚本；本地存档不上传。UI 输出 React 文本节点，当前不对内容使用 `dangerouslySetInnerHTML`。后续若内容需要富文本/标记，须先经清洗方案 ADR，禁止直接塞原始 HTML。

## 9. 界面呈现层（当前占位）

- `src/ui/App.tsx` 是单文件占位实现：标题页（新开局/读档/错误）、事件卡、HUD、结局视图。正式 UI 工作包可拆分为组件，但应继续只通过 `src/index.ts` 使用规则 API，不在组件中复制数值阈值或结局优先级。
- HUD 由内容元数据驱动：所有数值变量（核心+自定义）渲染进度条，非数值变量显示原始值，关系渲染进度条，线索展示状态与发现/更新夜，结局档案展示历史记录；内容包 id/版本和规模用于占位调试。
- 当前只有通用 `KIND_LABELS` 与各阶段说明文字，不包含任何正式医学指导；UI 明确标注“开发占位包 · 非正式剧情”。“惊悚演出”后续应主要在 UI 层通过字体、排版、节奏、动效、环境声/音效（默认合规、可关闭、尊重减少动态偏好）实现，不改动引擎规则，不伪造医学监护仪数据作为临床建议。
- 当前状态更新流程在 React 事件处理函数中同步调用纯引擎并 `setState`；没有并发转换竞争。若未来引入异步外部队列或导入存档，必须先校验再在同一事件中替换状态，禁止两个异步转换交叉提交。

## 10. 扩展点与变更触达面

| 需求 | 改动点 | 不变量/注意 |
| --- | --- | --- |
| 新增夜班、角色、变量、关系、线索或结局条件组合 | 只改内容包（叙事工作包所有权） | 先过 `validateContentPack`；不要改引擎来适配单个剧情。正式包通过内容编目进入 UI 需架构集成。 |
| 新变量/关系/线索 | 在内容包声明并用于条件/效果 | 变量/关系/线索 id 稳定；改名等同不兼容变更，需升包版本并考虑旧存档。 |
| 新条件种类/比较值（如集合包含、计数） | `schema.ts`（类型）、`validate.ts`、`engine/conditions.ts`、测试；如需展示，同步 `compile.ts`/UI | 保持纯数据可序列化、无 `eval`；新字段对旧存档/旧包的影响需 ADR 与版本策略。 |
| 新效果种类（如关系 `set`、删除线索、开关标记） | `schema.ts`、`validate.ts`、`engine/effects.ts`、测试；存档校验若新增状态字段同步 `save.ts` | 必须在克隆上原子结算；数值 clamp；类型/未知引用有明确 `GameRuleError.code`。 |
| 新结束形态（如 unlocked/continue-on-ack） | `domain/types.ts` 的 `EndingKind`、`schema`/`validate`、`finishNight`、UI `EndingView`、存档校验与测试 | 不能静默改变 `final/open/cycle` 现有语义；优先用内容条件与 `nextNightId` 组合是否已足够。 |
| 新的持久维度（例如角色个人线、日历/班次表、结局计数） | `domain/state.ts`、`schema.ts`、引擎初始化/转换、`save.ts`、UI；通常需提升 `SAVE_SCHEMA_VERSION` 并写迁移/兼容测试 | 决定是否属于 `persistent` 或由现有变量/线索表达；慎防把单个剧情概念硬编码进核心。 |
| 随机事件/加权结果 | 新增纯函数且由存档内持久计数派生种子，或预计算在包内 | 引擎当前明确无随机；引入前需 ADR，保证回放/测试可复现、不能直接 `Math.random()` 导致读档漂移。 |
| 多内容包、章节 DLC 式扩展 | 静态内容目录（架构）、包选择 UI（UI）、存档绑定 `packId/version` 已具基础 | 同一存档不能跨不兼容包；不运行时从网络加载；正式内容编目与包选择映射由架构统一接线。 |
| 夜班编辑器/内容图检查 | 新的 `src/editor/**` 或 `scripts/content/**` 所有权内工具，调用现有 `validateContentPack` 与 `compileContentPack` | 编辑器只产出符合契约的 JSON 草稿；不复制一份校验规则；不把作者工具打进玩家运行主包（除非按需懒加载并经审查）。 |
| 新存档槽/导入导出/迁移 | `persistence/**`、UI 标题页/存档管理、测试 | 继续先校验再接受；不完整写迁移不得静默接受旧版本；导入必须当作不可信输入并限制大小。 |
| 惊悚演出、音效、可访问性 | UI/样式/`public/` 资产；素材须登记许可 | 默认尊重 `prefers-reduced-motion`，音效不自动高音量，不引入无授权素材/外部 CDN。 |
| 正式医学资料与审校台账 | 叙事/医学审校工作包的内容与审校文档；可选构建期覆盖检查属 QA/架构 | 审校是拟设立的发布门禁（尚未实现自动检查），不应绕过引擎；游戏不将占位数值包装成医学事实。见下节。 |

所有公共 API 新增或语义修改应同步：类型/实现、`src/index.ts` 导出（架构所有权）、单元测试、本文与 [decisions.md](./decisions.md)。不要用“只改测试不改实现”掩盖规则改变。

## 11. 内容生产与医学审校的集成边界

第 0 波只搭建工程接缝，不写正式医学内容。建议后续流水线：

1. **叙事产出**：叙事工作包在 `content/packs/` 写原创夜班包与必要剧情说明；只描述虚构人物/事件，不把游戏文本写成真实诊疗步骤。医学相关表述标注“待核”。
2. **医学资料与把关**：医学信息审核工作包在 `docs/medical/` 给出原则、来源记录与措辞界限，在 `content/reviews/` 维护审校台账（节点/选项/结局 id → 声明、风险标签、参考资料、状态、建议）。该工作包不直接改 `src/` 或正式剧情文件，审校意见由叙事/架构合入。
3. **构建/发布前覆盖检查**：在正式医学相关文本进入可发布包前，由 QA/架构增加离线检查，验证声明均有审校条目、没有未处理的阻断项；当前**尚未实现**该脚本。审校元数据是侧车（sidecar）文件，不进入玩家存档或运行态；不要为了审校给引擎硬编码医学规则。
4. **版本化与存档**：正式内容包 id/version 进入 `SaveEnvelope`；对已公开包做不兼容改写必须提升版本并设计存档迁移/告知，不得悄悄使旧存档失效。

这是工程与协作边界，不是对任何临床内容的认可；具体资料、审核标准与放行由医学审校工作包及主智能体决定。

## 12. 质量门禁与已知缺口

`npm run check` 是当前本地门禁（也是计划中的 CI 门禁，Node 22）：TypeScript 严格检查 → 4 个 Vitest 文件（40 用例）→ Vite 构建 → `verify:dist` 静态验证。覆盖包括：校验器对元数据/变量/关系/线索/条件/效果/图/结局/初始值的拒绝与警告；引擎跨夜自然流程、锁定选项、final/open/cycle、无结局自然开放、clamp 与线索备注、优先级并列、错误分支不变性、派生条件；存档往返、版本/内容包不匹配、字段篡改、存储命名空间；占位包冒烟。

已知缺口（不掩盖）：

- 没有 React/DOM 组件测试、浏览器端到端测试或可访问性自动审计；当前 UI 只由 `tsc` 构建与核心逻辑测试间接保障。
- 没有真实浏览器断网回归；`verify:dist` 是静态检查，不等价于离线体验验收。
- 没有多存档槽、导入导出、存档迁移自动化；没有正式内容包、编目或编辑器。
- 没有正式医学审校材料与覆盖门禁；没有部署到 GitHub Pages；GitHub Actions 尚未激活。CI 模板保存在 `docs/ci-workflow.template.yml`，当前推送凭据缺少 `workflow` 权限，需主智能体/仓库所有者授权后由 QA 接入并实际验证远端运行结果。
- 没有性能基准/大规模图压力测试；现有内容包和流程很小。若后续长流程包超过数百节点，应加编译/转换耗时与存档大小基准，再考虑索引/序列化优化。

## 13. 变更纪律

- 规则的改变与内容包 schema 改变属于架构变更，走 ADR 并更新本文、测试与版本策略；不协调就跨所有权改文件会制造并行冲突。
- 优先扩展数据契约和独立工具，而不是在组件里加 `if (nightId === ...)` 或把特定角色/病例写进引擎。
- 每一项新增能力至少配一个失败用例/边界用例和一个成功用例；涉及存档结构或内容包版本变更时，加旧版拒绝或迁移测试。
- 所有提交前运行 `npm run check`；`main` 应保持可构建、可测试、可验证产物。
