# 首波垂直切片 UI · 架构集成说明

> 状态：独立分支 `feat/slice-ui-01` 的可玩原型，未接入 `App.tsx`。所有病例、科普、患者与选项内容均来自夹具，**开发占位 · 未审校 · 非医学建议**；本目录不产生、不补写、不审校任何医学或剧情内容。
>
> **整合补记（v0.10.1 / D-025）**：本文件保留为 PR #1 的原始交接说明。PR 已合入 `main`，并已由 `CareerSliceView.tsx` + `careerSliceAdapter.ts` 接入真实职业切片主入口（见 `docs/architecture.md` §23、`docs/decisions.md` D-025）；`slice.css` 已挂载，`SlicePrototype` 仍是独立原型的演示容器，不是线上游戏状态机。下文关于“独立分支/未接入”的描述是交付时状态，整合后的归属以 `docs/ownership.md` §12 为准。

## 1. 交付范围与文件

本切片只新增以下路径，未修改 `App.tsx`、`EducationView.tsx`、`base.css`、`src/content/**`、`src/engine/**`、`src/domain/**`、共享文档或任何依赖。

| 路径 | 作用 |
| --- | --- |
| `src/ui/slice/types.ts` | 纯展示契约（HUD / 遭遇 / 科普复盘 / 原型 props）。 |
| `src/ui/slice/index.ts` | 公共出口：三个组件、`SlicePrototype`、夹具、标签工具与全部类型。 |
| `src/ui/slice/SliceWorkbench.tsx` | A. 工作台 / HUD 外壳：身份、科室/班次、授权状态、逻辑时钟、待办、`reopenSlot`、退出入口。 |
| `src/ui/slice/SliceCaseEncounter.tsx` | B. 病例遭遇：患者概要、主诉、关键信息、更新/复评提醒、选项组（禁用原因关联、漫游 tabindex、方向键）、反馈区。 |
| `src/ui/slice/SliceEducationDebrief.tsx` | C. 方案 B 病例科普与复盘：八字段默认展开、逐字段折叠、顶部/底部跳过、首次提示一次、可选收起/再次查看、Esc 跳过、非模态。 |
| `src/ui/slice/labels.ts` | 标签、逻辑时间格式化与待办汇总的纯函数。 |
| `src/ui/slice/fixtures.ts` | 仅演示用合成夹具（夜班急诊主线 / 白班心内科轮转），全部为占位。 |
| `src/ui/slice/slicePrototypeState.ts` | 仅演示用本地 reducer，不是游戏状态机。 |
| `src/ui/slice/SlicePrototype.tsx` | 自包含演示容器：病例 → 复盘 → 小结，HUD 与待办联动，供 Story/截图/浏览器测试。 |
| `src/ui/slice/preview.html` / `preview.tsx` / `preview.css` / `vite.preview.config.ts` | 独立预览入口与开发用预览控制台（阶段、班次、字号 100/150/200%、字体/对比度模拟）。 |
| `src/styles/slice.css` | 自有样式，类名统一 `slice-` 前缀；含桌面/窄屏、200% 字号、reduced-motion、forced-colors 与高对比。 |
| `tests/ui/slice/**` | Vitest 单测/组件测试与零依赖 Edge CDP 真实浏览器回归脚本。 |
| `src/ui/slice/evidence/**` | 真实浏览器 14 张截图与 `browser-report.json`。 |

**无新增依赖**（运行时仍仅 React 19；浏览器脚本使用 Node 内置 `WebSocket`/`fetch` 与系统 Edge）。

## 2. 独立预览（不改主入口）

```powershell
# 在仓库根目录
npx vite build --config src/ui/slice/vite.preview.config.ts
# 任选其一查看 dist/ui-slice-preview/preview.html：
npm run preview -- --host 127.0.0.1 --port 4173 --open /ui-slice-preview/preview.html
# 或真实浏览器回归 + 截图（会重新自建静态服务器并生成 evidence/）
node tests/ui/slice/browser-check.mjs
```

预览控制台仅开发使用：可切换「遭遇 / 科普复盘 / 已跳过·小结」、夜班急诊 / 白班心内科、粗衬线正文 / 高对比、字号 150% / 200%。`?bar=0` 隐藏预览条；`?state=<JSON>` 预设阶段/班次/选择等（见 `preview.tsx`）。正式接入时不要挂载 `SlicePrototype`、`preview.tsx` 或引入 `preview.css`。

## 3. 组件与挂载位置

建议在正式 `App.tsx`（由架构改动）中按游戏阶段挂一个 `SliceWorkbench`，主区切换遭遇/复盘/结算：

```tsx
import {
  SliceWorkbench,
  SliceCaseEncounter,
  SliceEducationDebrief,
} from './ui/slice';
import type { SliceCaseOption, SliceEducationContent } from './ui/slice';
import './styles/slice.css'; // 放在 base.css 之后（样式作用域 .slice-shell / .slice-*）

<SliceWorkbench
  identity={identity}
  shift={shift}
  authorization={authorization}
  clock={clock}
  todos={todos}
  devNotice="开发占位 · 未审校 · 非医学建议"
  reopenSlot={
    reviewSeen && phase !== 'debrief' ? (
      <button type="button" className="slice-reopen" onClick={openReview}>
        ↺ 再次查看病例科普与复盘
      </button>
    ) : undefined
  }
>
  {phase === 'encounter' ? (
    <SliceCaseEncounter
      {...encounterView}
      selectedOptionId={selectedOptionId}
      feedback={feedback}
      locked={selectionPendingAdvance}
      onSelect={(option: SliceCaseOption) => engine.choose(option.id)}
    />
  ) : null}

  {phase === 'debrief' ? ( // 病例结束后默认进入此阶段，不渲染成不可关闭的 modal
    <SliceEducationDebrief
      education={education}
      caseTitle={caseTitle}
      contextLabel={contextLabel}
      introSeen={introSeen}
      onIntroSeen={() => saveIntroSeen()}
      onSkip={() => engine.continueAfterCase()}
      onCollapse={reviewSeen ? () => engine.continueAfterCase() : undefined}
    />
  ) : null}
</SliceWorkbench>
```

- **只挂载当前活跃阶段的 `SliceEducationDebrief`**。它在挂载时把焦点移到复盘 `<article>`，并在 `window` 上监听 Escape 跳过；多个实例同时挂载会重复响应 Escape。
- 复盘不是 `role="dialog"`、没有遮罩、不锁滚动/焦点；主区其它内容与 HUD 保持可访问。`onSkip` 由父层推进流程（结算/下一遭遇），组件自身不推进引擎。
- `onSkip` 是显眼主按钮（顶部与底部各一），`Esc` 等价；`onCollapse` 可选，传入时额外渲染「收起复盘」。组件在任何退出/收起动作前都会调用一次 `onIntroSeen`（若当前提示仍可见），提示本地立即隐藏，不需要等父层状态回写。
- 首次提示：`introSeen` 为 `false`/省略时显示；父层收到 `onIntroSeen` 后应持久化「已提示」（独立于是否读完），以后传入 `true` 或重新挂载时不再显示。点击「知道了」后焦点自动落到第一个字段开关（`diagnosis_plain`），不会掉回 `body`。
- 若父层在复盘卸载后展示结算，请像 `SlicePrototype` 一样把焦点移到结算标题（`tabIndex={-1}` + `ref.focus()`），避免焦点丢失；`SlicePrototype.tsx:119-128` 有参考实现。
- `reopenSlot` 由父层决定何时出现和点击后去向；`SlicePrototype.tsx:137-169` 只在 `introSeen && phase !== 'debrief'` 时展示示例入口。首次提示已出现后即可显示入口；若产品要求首次直接跳过也能再次查看，请以父层持久化的 `introSeen` 为准。`SlicePrototype` 的小结页还提供内联「再次查看科普复盘」按钮作为第二个示例。
- HUD 的 `onExit`/`exitLabel` 为可选顶部退出入口；不传不渲染。`devNotice` 可选，未审校夹具建议传入占位/审校状态提示。

## 4. Props 与数据形状

所有类型都在 `src/ui/slice/types.ts`，可从 `src/ui/slice` 直接导入。组件均为受控展示层：不读存档、不调引擎、不校验医学正确性。

### 4.1 `SliceWorkbench` — A. 工作台/HUD

```ts
interface SliceWorkbenchProps {
  identity: SliceIdentity;
  shift: SliceShiftContext;
  authorization: SliceAuthorizationState;
  clock: SliceLogicalClock;
  todos: SliceTodoItem[];
  children: ReactNode;
  reopenSlot?: ReactNode;
  onExit?: () => void;
  exitLabel?: string;
  devNotice?: string;
  className?: string;
}
```

| Prop | 形状 / 取值 | 来源建议（架构填充） |
| --- | --- | --- |
| `identity` | `{ phaseLabel, nextRoleLabel, gameTitle?, englishLabel?, physicianLabel?, buildLabel? }` | 职业阶段/角色档案；切片夹具为「规培最后一周 → 即将转正 · 正式医师」。 |
| `shift` | `{ departmentLabel, isAnchorDepartment, shiftLabel, shiftKind: 'day'\|'night'\|'handover'\|'other', departmentKindLabel?, shiftKindLabel?, indexLabel?, windowLabel? }` | 当前排班 + 当前遭遇科室。`isAnchorDepartment` 仅决定是否显示「急诊主轴」标签，不参与规则。白班/夜班使用同一卡片层级，不按班次降权。 |
| `authorization` | `{ scope: 'in-scope'\|'needs-escalation'\|'pending-review', label?, note?, pendingReviewCount? }` | 引擎授权快照。HUD 同时展示「授权内一线」「需请示审签」两档作为授权标尺，并高亮/标记当前态；`pending-review` 高亮于审签态并显示「待回传」。`pendingReviewCount` 为当前待回传数量（非总计）。 |
| `clock` | `{ elapsedMinutes, shiftDurationMinutes?, nextCheckInMinutes?, nextCheckInLabel? }` | 引擎逻辑时钟。只读：显示 `T+HH:MM`，不自行计时、不调用真实时间；`nextCheckInMinutes` 为 `null`/省略时隐藏「距下一次」行。 |
| `todos` | `SliceTodoItem[]`，每项 `{ id, label, status: 'open'\|'in-progress'\|'waiting'\|'done'\|'overdue', dueLabel?, ownerLabel?, priority? }` | 引擎待办列表。HUD 自动汇总未完成数、等待回传数、已完成数并排序/截断展示；摘要与主列表均渲染。 |
| `reopenSlot` | `ReactNode` | 由架构层放再次查看按钮；切片样式提供 `.slice-reopen` 可直接复用（见 `SlicePrototype.tsx:151-168`）。 |
| `onExit` / `exitLabel` | 可选回调和文案 | 返回标题/退出当前切片。 |

### 4.2 `SliceCaseEncounter` — B. 病例遭遇

```ts
interface SliceCaseEncounterProps {
  caseTitle: string;
  encounterLabel?: string;
  phaseLabel?: string;
  patient: SlicePatientSummary;
  chiefComplaint: string;
  chiefComplaintLabel?: string;
  infoItems: SliceCaseInfoItem[];
  updates?: SliceCaseUpdate[];
  prompt: string;
  options: SliceCaseOption[];
  selectedOptionId?: string | null; // 传入即受控；省略为未受控原型模式
  onSelect?: (option: SliceCaseOption) => void;
  feedback?: SliceCaseFeedback | null; // 传入覆盖推导；null 隐藏已选反馈
  locked?: boolean;
  lockedReason?: string;
  footerNote?: string;
  className?: string;
}
```

| 数据 | 形状 / 说明 |
| --- | --- |
| `patient` | `{ displayName, ageLabel?, sexLabel?, visitId?, locationLabel?, triageLabel?, tags? }`。所有值由病例夹具/引擎提供，应为合成或占位信息。 |
| `infoItems[]` | `{ id, label, value, tone?: 'key'\|'context'\|'pending' }`；`key` 关键 / `context` 背景 / `pending` 待核实。 |
| `updates[]` | `{ id, timeLabel, title, text, requiresReassessment?, isNew? }`。信息更新与「复评/回传」提示均展示；`requiresReassessment` 标「需复评」，区块右上汇总「N 条更新需复评」。 |
| `options[]` | `{ id, label, description?, kind: 'first-line'\|'escalation'\|'consult'\|'todo'\|'reassess'\|'other', kindLabel?, disabled?, disabledReason?, feedback? }`。`kind` 决定默认类别徽标（授权内一线/请示审签/会诊/待办/复评）。 |
| 禁用 | `disabled: true` 的按钮原生 `disabled`，不可聚焦不可点击；`disabledReason` 显示在选项区底部并写入按钮 `aria-describedby`。**业务上为何禁用（如逻辑时钟未到复评点）必须由父层在 `disabledReason` 给出，组件不做时间判断。** |
| 选择 | 受控时父层传 `selectedOptionId`；组件只对可用的未选项调用 `onSelect(option)`。受控模式不会自行更改选中值，`locked` 用于引擎已应用/推进中时锁住全部选项（或仅靠 `selectedOptionId != null` 由父层控制）。未传 `selectedOptionId` 时组件内部维护选择，仅供原型/Story 使用。 |
| 反馈 | `feedback = { optionId?, title, body, statusLabel?, tags?, nextHint? }`。父层传 `feedback` 时优先展示；否则选择后展示该选项的 `feedback`；再否则显示组件生成的通用占位反馈。反馈区为 `role="status" aria-live="polite"`；未选时显示中性占位句，不自动播报。 |
| 信息更新 | `updates` 数据变化时，新增/更新的条目按 key 重新渲染，不强制抢焦点；无 toast、无定时器。 |

### 4.3 `SliceEducationDebrief` — C. 方案 B 科普与复盘

```ts
interface SliceEducationContent { // 与现有 CaseEducationDefinition 八字段同名同形
  title?: string;
  diagnosis_plain: string;
  red_flags: string[];
  pitfalls: string[];
  reasoning: string[];
  seek_care_now: string;
  scope_disclaimer: string;
  curiosities?: string[];
  source_refs: SliceEducationSourceRef[];
  review_status: 'placeholder' | 'draft' | 'in-review' | 'approved';
}
interface SliceEducationDebriefProps {
  education: SliceEducationContent;
  caseTitle?: string;
  contextLabel?: string;
  introSeen?: boolean;
  onIntroSeen?: () => void;
  onSkip: () => void;
  skipLabel?: string;
  onCollapse?: () => void;
  collapseLabel?: string;
  className?: string;
}
```

- **直接映射**：`SliceEducationContent` 与 `src/content/schema.ts` 的 `CaseEducationDefinition` 结构一致（含 `EducationSourceReference → SliceEducationSourceRef` 与 `ReviewStatus` 四态）。如果架构继续以 `CaseEducationDefinition` 作为内容契约，可直接 `education={caseDef.education}`（以架构最终类型为准）；无需内容侧改字段名。
- 八字段固定顺序：01 通俗解读 `diagnosis_plain`、02 需要留意的信号 `red_flags`、03 常见误区 `pitfalls`、04 复盘思路 `reasoning`、05 何时应及时求助 `seek_care_now`、06 延伸一点 · 冷知识 `curiosities`、07 参考来源 `source_refs`、08 适用范围与边界 `scope_disclaimer`。字段名和既有 `CaseEducationDefinition` 完全一致；`title` 只替换标题，不计入八字段。数组空值/缺省仍渲染对应栏目并显示中性占位句。
- **审校状态**：只读 `education.review_status` 并展示相应徽标/说明，不修改、不推导、不把任何内容标成通过审校。夹具固定 `placeholder`，测试也断言占位夹具绝不显示「已标记审校通过」；本次交付**没有提供任何正式科普内容**。
- **交互**：默认八字段全展开；每个字段是原生 `<button aria-expanded aria-controls>`，点击或 Enter/Space 折叠该字段。顶部主按钮「跳过科普，继续」、底部主按钮「继续（不强制阅读）」、Escape 均触发 `onSkip`；可选「收起复盘」触发 `onCollapse`。根 `<article tabIndex={-1}>` 挂载即获焦，`aria-labelledby` 指向标题，审校提醒为 `role="note"` 并被 `aria-describedby` 关联。首次提示为普通 `role="note"` 条，不阻断 Tab 或点击；「知道了」只关提示并把焦点交给首字段。

## 5. 未决接口 / 架构需决定或补齐的依赖

1. **持久化归属**：`introSeen`、`reviewOutcome`（skipped/collapsed）与再次查看状态需进入正式存档/流程状态；切片只给回调与本地 reducer 参考，不写 localStorage、不读存档。建议字段：`educationIntroSeen: boolean`、`lastDebriefOutcome?: 'skipped' | 'collapsed' | 'completed'`、`debriefAvailable: boolean`。
2. **引擎事件形状**：`onSelect(option)` 目前回传完整 `SliceCaseOption`（含展示文案）。架构需提供从引擎选项到 `SliceCaseOption` 的适配层，并定义选择后结果→`feedback`、新授权→`authorization`、新待办→`todos`、逻辑时钟推进→`clock` 的更新契约；切片不模拟这些规则。
3. **方案 B 与现有「必读旁白」说明的协调**：当前共享 schema 注释写的是必读旁白，而本切片按主人选定的方案 B 实现「病例结束后默认展示、允许跳过、首次提示一次、可再次查看」。需要架构/内容侧确认正式流程以方案 B 为准（以及 `EducationView` 是否保留为查阅页或后续合并），本切片未改共享契约或文档。
4. **再次查看入口的落地位置**：切片提供 `reopenSlot`（HUD）和小结内联入口两种原型。正式版由架构决定保留哪一个/两个都保留、何时显示（建议 `introSeen && phase !== 'debrief'`），以及「再次查看」是否允许在遭遇中途出现。
5. **病例结束时序**：正式版在什么事件后进入 `debrief`（选项提交后立即、或结算预览后）由引擎/叙事流程决定；`SlicePrototype` 使用「结束本例，查看科普复盘」按钮演示，不替代正式时序。进入后默认焦点由复盘接管；离开复盘后的焦点目标（结算标题/下一遭遇标题）需由架构容器实现。
6. **内容接入与审校标识**：需把内容包 `CaseEducationDefinition` 经现有校验后传入；`review_status` 只能来自内容数据。正式科普、患者/主诉、选项与反馈均为待注入内容，未审校；本次不提供医学结论。
7. **窄屏 HUD 位置**：现有样式在窄屏将主区置于 HUD 之前（优先病例/阅读），HUD 为单列堆叠于后。若正式版希望移动端固定底栏/抽屉入口，需要架构另定导航与滚动策略；当前原型无固定浮层。
8. **主导入样式**：正式接入需在共享入口引入 `src/styles/slice.css`（排在 `base.css` 之后）。令牌/基础样式均沿用现有色板；如需并入全局 theme token，由样式负责人统一，切片不修改 `base.css`。

## 6. 已执行验证与证据

- `npx vitest run tests/ui/slice`：4 个文件、30 条切片单测/组件测试全部通过（`slice-state` 10、`slice-encounter` 5、`slice-education` 6、`slice-workbench` 9）。
- `npm test`：15 个测试文件、188 条测试全部通过（含项目原有 158 条）。
- `npm run check`（`typecheck` → 全量 `vitest` → `vite build` → `verify:dist`）：退出码 0；主构建 `dist/index.html` 1.07 kB、CSS 26.04 kB、JS 363.80 kB（gzip 108.63 kB），`verify:dist` 预缓存 7 项全部存在且非空、入口引用 6 个同源相对资源、未发现外部脚本/样式/图标。
- `node tests/ui/slice/browser-check.mjs`：真实 Microsoft Edge headless（CDP，非 jsdom/非 SSR），**79/79 检查通过、14 张截图、0 console 错误**。报告在 `src/ui/slice/evidence/browser-report.json`，截图 `01`–`14`：
  - `01` 夜班遭遇桌面；`02` 选择「请示审签」后反馈、HUD 联动与结束入口；`03` 首次复盘；`04` 键盘焦点在显眼跳过按钮；`05`/`06` 跳过/收起后小结及 HUD 再次查看入口；`07` 白班心内科轮转；`08` 390px 窄屏遭遇；`09` 390px 首次复盘；`10` 390px 小结；`11` 200% 字号遭遇；`12` 200% 字号复盘；`13` 720 CSS px / DPR2 浏览器 200% 等效遭遇；`14` 预览控制台。
  - 覆盖：HUD 信息与授权切换、5 选项禁用/选择、禁用原因、反馈活区、纯键盘 Tab/方向键/Enter/Space/Esc 全链路、禁用项不可达且焦点环可见、提示只出现一次与焦点交接、再查看无提示、八字段独立折叠、窄屏 390px 无横向溢出且跳过按钮首屏可达、字号 200% 与浏览器等效 200% 无横向溢出、`prefers-reduced-motion` 关闭过渡/动画且键盘仍可用。
- 真实浏览器限制说明：Edge 无头模式验证 DOM/计算样式/键盘/真实点击与截图，不替代人工读屏软件（NVDA/VoiceOver）与真实操作系统 200% 显示缩放验收；语义（landmark、`aria-expanded`、`aria-controls`、`aria-live`、`aria-describedby`、焦点顺序）已由自动化断言覆盖。

## 7. 复现与自检命令

```powershell
npm run typecheck
npx vitest run tests/ui/slice
npm test
npm run build
npm run verify:dist
npx vite build --config src/ui/slice/vite.preview.config.ts
node tests/ui/slice/browser-check.mjs
```

证据文件：`src/ui/slice/evidence/browser-report.json`（环境、UA、viewport、每项检查明细与计数）；单测文件在 `tests/ui/slice/*.test.ts(x)`；浏览器回归脚本在 `tests/ui/slice/browser-check.mjs`。
