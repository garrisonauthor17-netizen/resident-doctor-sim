# 首波垂直切片 UI · 架构集成说明

> 状态：独立分支 `feat/slice-ui-01` 的可玩原型，已补可选音频设置入口、场景同步与 SFX 事件映射（真实音频引擎来自并行 PR #3，合并前独立预览自动降级）；分支交付时未接入 `App.tsx`。所有病例、科普、患者与选项内容均来自夹具，**开发占位 · 未审校 · 非医学建议**；本目录不产生、不补写、不审校任何医学或剧情内容。
>
> **整合补记（v0.11.0 / D-025）**：本文件保留为 PR #1 的原始交接说明。PR #1 最新提交 `3eaa736`（含可选音频控件与事件契约）已由架构合入 `main`，并由 `CareerSliceView.tsx` + `careerSliceAdapter.ts` + `career-slice.css` 接入真实职业切片主入口（见 `docs/architecture.md` §23、`docs/decisions.md` D-025）；`slice.css` 已挂载，`SlicePrototype` 仍是独立原型的演示容器，不是线上游戏状态机。正式入口**不传 `audio`**，因此不渲染音频设置、不调用音频接口；本仓库未合并真实音频引擎/媒体资源（PR #3 独立处理）。下文关于“独立分支/未接入/仅在临时 worktree 验证真实音频”的描述是交付时状态，整合后的归属以 `docs/ownership.md` 为准。

## 1. 交付范围与文件

本切片只新增以下路径，未修改 `App.tsx`、`EducationView.tsx`、`base.css`、`src/content/**`、`src/engine/**`、`src/domain/**`、共享文档或任何依赖。

| 路径 | 作用 |
| --- | --- |
| `src/ui/slice/types.ts` | 纯展示契约（HUD / 遭遇 / 科普复盘 / 原型 props）；`SliceWorkbenchProps` 与 `SlicePrototypeProps` 含可选 `audio`。 |
| `src/ui/slice/index.ts` | 公共出口：三个组件、`SlicePrototype`、音频控件/场景推导/SFX 工具、夹具、标签工具与全部类型。 |
| `src/ui/slice/SliceWorkbench.tsx` | A. 工作台 / HUD 外壳：身份、科室/班次、授权状态、逻辑时钟、待办、`reopenSlot`、退出入口；传入 `audio` 时在 HUD 渲染音频设置，同时传入 `audioScene` 时挂场景同步。 |
| `src/ui/slice/SliceCaseEncounter.tsx` | B. 病例遭遇：患者概要、主诉、关键信息、更新/复评提醒、选项组（禁用原因关联、漫游 tabindex、方向键）、反馈区。 |
| `src/ui/slice/SliceEducationDebrief.tsx` | C. 方案 B 病例科普与复盘：八字段默认展开、逐字段折叠、顶部/底部跳过、首次提示一次、可选收起/再次查看、Esc 跳过、非模态；新增可选 `onIntroDismiss` / `onFieldToggle` 回调供宿主触发 SFX。 |
| `src/ui/slice/SliceAudioControls.tsx` | HUD 音频入口（原生 `details`）：默认静音、显式用户手势开启/关闭、音乐/环境声/提示音三通道滑块、可见状态与 `role="status"` 反馈；未接入引擎时只读降级。 |
| `src/ui/slice/SliceAudioSceneSync.tsx` | 无 UI 的场景同步器：仅在 `scene`/绑定变化时调用 `setScene`，不启用音频、不创建媒体。 |
| `src/ui/slice/audioContract.ts` | 与 PR #3 对齐的纯类型/常量：`SliceAudioBinding`、5 个场景、16 个 SFX 键、`deriveSliceAudioScene`、`SLICE_SFX_BY_EVENT`、`SLICE_OPTION_AUDIO_EVENT`。不加载音频实现。 |
| `src/ui/slice/audioEvents.ts` | `createSliceSfxPlayer` / `useSliceSfx`：仅已启用时调用 `playSfx`，把 UI 语义事件映射到 SFX 键，相同事件 80ms 去重，只在用户动作回调调用。 |
| `src/ui/slice/previewAudioFallback.ts` | 仅独立预览用的降级音频绑定：`available:false`、永不启用/播放，音量只留在预览内存。 |
| `src/ui/slice/labels.ts` | 标签、逻辑时间格式化与待办汇总的纯函数。 |
| `src/ui/slice/fixtures.ts` | 仅演示用合成夹具（夜班急诊主线 / 白班心内科轮转），全部为占位。 |
| `src/ui/slice/slicePrototypeState.ts` | 仅演示用本地 reducer，不是游戏状态机。 |
| `src/ui/slice/SlicePrototype.tsx` | 自包含演示容器：病例 → 复盘 → 小结，HUD 与待办联动，供 Story/截图/浏览器测试。 |
| `src/ui/slice/preview.html` / `preview.tsx` / `preview.css` / `vite.preview.config.ts` | 独立预览入口与开发用预览控制台（阶段、班次、字号 100/150/200%、字体/对比度模拟）；构建时若存在 `src/audio/slice/index.ts`（PR #3）则别名接入真实 `useSliceAudio()`，否则回退到降级绑定。 |
| `src/styles/slice.css` | 自有样式，类名统一 `slice-` 前缀；含桌面/窄屏、200% 字号、reduced-motion、forced-colors 与高对比。 |
| `tests/ui/slice/**` | Vitest 单测/组件测试（含 `slice-audio.test.tsx` 19 条）与零依赖 Edge CDP 真实浏览器回归脚本（`SLICE_AUDIO_EXPECT=real` 可强制要求真实引擎）。 |
| `src/ui/slice/evidence/**` | 独立分支降级模式：17 张截图、`browser-report.json`（92/92）；`audio-real/`：在临时合并 PR #3 的 worktree 上以真实引擎运行的 21 张截图与报告（111/111）；另有单测、类型、构建日志。 |

**无新增依赖**（运行时仍仅 React 19；浏览器脚本使用 Node 内置 `WebSocket`/`fetch` 与系统 Edge）。
真实音频实现、媒体资源与其依赖不在此分支；本分支只含纯 UI 契约、控件与事件映射，由架构合并 PR #3 后在应用壳注入。

## 2. 独立预览（不改主入口）

```powershell
# 在仓库根目录
npx vite build --config src/ui/slice/vite.preview.config.ts
# 任选其一查看 dist/ui-slice-preview/preview.html：
npm run preview -- --host 127.0.0.1 --port 4173 --open /ui-slice-preview/preview.html
# 或真实浏览器回归 + 截图（会重新自建静态服务器并生成 evidence/）
node tests/ui/slice/browser-check.mjs
```

当前分支**尚未包含** `src/audio/slice/**`（音频在并行 PR #3）。独立构建/回归走降级绑定，面板如实显示「音频未接入」，开关与滑块禁用，绝不创建或播放媒体；场景枚举仍随班次/阶段同步，供接入验证。

```powershell
# 真实引擎冒烟（只在已合并 PR #3 的临时 worktree 中执行；本次验证目录 D:/resident_ui_audio_check，非交付分支）
$env:SLICE_AUDIO_EXPECT = 'real'
node tests/ui/slice/browser-check.mjs
```

真实模式中，脚本要求渲染出的音频绑定 `available !== false`，否则相关断言立即失败；它会真实点击「开启声音」、键盘调音乐音量并验证 `localStorage`、检查引擎收到的播放请求、场景切换、SFX 仅一次触发等。验证证据保存在 `src/ui/slice/evidence/audio-real/`，根 `evidence/browser-report.json` 仍是独立分支的降级模式报告。

预览控制台仅开发使用：可切换「遭遇 / 科普复盘 / 已跳过·小结」、夜班急诊 / 白班心内科、粗衬线正文 / 高对比、字号 150% / 200%。`?bar=0` 隐藏预览条；`?state=<JSON>` 预设阶段/班次/选择等（见 `preview.tsx`）。正式接入时不要挂载 `SlicePrototype`、`preview.tsx` 或引入 `preview.css`。

## 3. 组件与挂载位置

建议在正式 `App.tsx`（由架构改动）中按游戏阶段挂一个 `SliceWorkbench`，主区切换遭遇/复盘/结算：

```tsx
import {
  SliceWorkbench,
  SliceCaseEncounter,
  SliceEducationDebrief,
  deriveSliceAudioScene,
  SLICE_OPTION_AUDIO_EVENT,
  useSliceSfx,
  canSelectSliceOption,
} from './ui/slice';
import type { SliceCaseOption, SlicePrototypePhase } from './ui/slice';
import { useSliceAudio } from './audio/slice'; // PR #3（src/audio/slice/index.ts）合并后可用
import './styles/slice.css'; // 放在 base.css 之后（样式作用域 .slice-shell / .slice-*）

const audio = useSliceAudio(); // 默认静音；真实状态由音频模块单例提供
const playSfx = useSliceSfx(audio); // 仅在 enabled 且为用户动作时真正调用 playSfx
const audioScene = deriveSliceAudioScene({
  phase: slicePhase, // 由架构把正式阶段投影为 'encounter' | 'debrief' | 'closed'
  shift,
  authorization,
});

<SliceWorkbench
  identity={identity}
  shift={shift}
  authorization={authorization}
  clock={clock}
  todos={todos}
  audio={audio}
  audioScene={audioScene}
  devNotice="开发占位 · 未审校 · 非医学建议"
  reopenSlot={
    reviewSeen && phase !== 'debrief' ? (
      <button
        type="button"
        className="slice-reopen"
        onClick={() => {
          playSfx('debrief.reopen');
          openReview();
        }}
      >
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
      onSelect={(option: SliceCaseOption) => {
        if (!canSelectSliceOption(option, selectedOptionId)) return;
        playSfx(SLICE_OPTION_AUDIO_EVENT[option.kind]);
        engine.choose(option.id);
      }}
    />
  ) : null}

  {phase === 'debrief' ? ( // 病例结束后默认进入此阶段，不渲染成不可关闭的 modal
    <SliceEducationDebrief
      education={education}
      caseTitle={caseTitle}
      contextLabel={contextLabel}
      introSeen={introSeen}
      onIntroSeen={() => saveIntroSeen()}
      onIntroDismiss={() => playSfx('debrief.intro-dismiss')}
      onFieldToggle={() => playSfx('debrief.field-toggle')}
      onSkip={() => {
        playSfx('debrief.skip');
        engine.continueAfterCase();
      }}
      onCollapse={
        reviewSeen
          ? () => {
              playSfx('debrief.collapse');
              engine.continueAfterCase();
            }
          : undefined
      }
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

### 3.1 音频接线（与 `resident-audio-dev` PR #3 对齐）

- **依赖注入，不在 UI 里 `import` 音频控制器**：切片只声明 `SliceAudioBinding` 结构契约。PR #3 的 `useSliceAudio()` 返回值（`src/audio/slice/index.ts` 导出）可直接作为 `audio` 传入；UI 组件不直接引用音频模块，也不新增依赖。架构合并 PR #3 后，把同一个绑定传给 `SliceWorkbench audio`（或只让 `SlicePrototype audio={audio}`，其内部已用 `useSliceAudio` 注入演示入口）。
- **HUD 的音频入口**：`SliceWorkbench` 仅在 `audio` 非空时渲染 `<SliceAudioControls audio={audio} scene={audioScene} />`；仅当 `audio` 与 `audioScene` 同时传入时才挂 `<SliceAudioSceneSync>`。原生 `<details>` 默认收起，不遮挡主内容、不抢占焦点、不是 modal；summary 显示「声音 / 音频设置 / 默认静音｜声音已开启｜音频未接入」。`SliceWorkbench` 的 Tab 顺序为「reopenSlot（若有）→ 原生 details summary」，所以放有 reopen 按钮时，它成为音频入口前一个可聚焦项。
- **默认静音与首次手势**：不传 `audio` 时不渲染入口、不播放；传入真实绑定时初始 `enabled=false`。只有玩家真实点击「开启声音/关闭声音」按钮的 `onClick` 才调用 `audio.toggleFromUserGesture()`（既开启也关闭）；组件没有 `useEffect` 自动 `enable`，没有定时器/隐藏元素触发。`audio.error` 只显示非焦虑短句，不弹 modal。`available:false`（降级绑定）时按钮不渲染、三滑块 `disabled`、`details` 内容说明不会播放；`available` 省略按真实可用处理。
- **三通道音量**：音乐 `music`、环境声 `ambience`、提示音 `sfx`，`input[type=range] min=0 max=1 step=0.01`，`aria-label="音乐音量|环境声音量|提示音音量"`，同步 `aria-valuetext="NN%"` 与可见百分比。`onChange` 调 `audio.setVolume(channel, Number(value))`；UI 自身不写存档、不创建媒体。真实音量偏好持久化、`AudioContext` 与媒体生命周期归 PR #3。
- **可见/读屏反馈**：面板内状态条 `role="status" aria-live="polite" aria-atomic="true"`，覆盖「默认静音…」「声音已开启，当前场景：…」「声音已关闭，音量偏好已保留。」「声音暂时未能播放…」；`summary` 在面板收起时也显示当前总状态。测试注意：收起 `<details>` 时状态条虽在 DOM 中但不可见，要验证可见文案须先展开面板（真实模式脚本正是如此）。
- **场景同步**：`deriveSliceAudioScene({ phase, shift, authorization })` 是纯函数，`SliceAudioSceneSync` 只在 `scene` 或绑定变化时由 effect 调 `audio.setScene(scene)`；不调用 `enable`、不创建媒体，静音期间切场景合法，下次开启播最新场景。规则顺序：

  | 条件（先匹配者生效） | 场景 |
  | --- | --- |
  | `phase === 'debrief'` | `debrief` |
  | `phase === 'closed'` | `ending` |
  | `authorization.scope !== 'in-scope'` | `risk-tightening` |
  | `shift.shiftKind === 'day'` | `day-shift` |
  | `shift.shiftKind === 'night'` 且 `shift.isAnchorDepartment` | `risk-tightening` |
  | `shift.shiftKind === 'night'` 非主轴 | `night-quiet` |
  | `shift.shiftKind === 'handover'` | `debrief` |
  | 其余（`shiftKind === 'other'`） | `night-quiet` |

  这是 UI 呈现规则，不是临床/评分判断；若正式流程阶段多于 `encounter|debrief|closed`，由架构投影或自行计算 `audioScene` 后传入。`closed → ending`、`handover → debrief`、`night 非主轴 → night-quiet` 建议产品/音频确认（见 §5）。
- **SFX 事件映射**：`useSliceSfx(audio)` 返回稳定的 `playSfx(event: SliceUiAudioEvent): boolean`；仅当 `audio.enabled` 时调用 `audio.playSfx(SLICE_SFX_BY_EVENT[event])`，只有引擎真正受理（返回 `true`）后才记录去重状态；同一事件 80ms 内再次触发会被忽略，不同事件互不影响。**只能在按钮点击/键盘激活/选择等用户动作回调里调用，不可在 render 或 effect 中调用**。`SliceCaseEncounter` 与 `SliceEducationDebrief` 是纯展示组件，自身不播放声音；由宿主回调（参考 `SlicePrototype.tsx:194-244`）调用：

  | 宿主/界面事件 | `playSfx` 事件 | 实际 SFX 键 | 本次原型接线位置 |
  | --- | --- | --- | --- |
  | 选择「授权内一线」/「其他」 | `SLICE_OPTION_AUDIO_EVENT['first-line' / 'other']` | `confirm` | `SliceCaseEncounter.onSelect`（先通过 `canSelectSliceOption`，仅一次） |
  | 选择「请示审签」/「会诊」 | `SLICE_OPTION_AUDIO_EVENT.escalation` / `.consult` | `consult-request` | 同上 |
  | 选择「待办」 | `SLICE_OPTION_AUDIO_EVENT.todo` | `notice` | 同上 |
  | 选择「复评」 | `SLICE_OPTION_AUDIO_EVENT.reassess` | `check-result` | 同上（当前夹具禁用，引擎放开后生效） |
  | 结束本例进入复盘 / 再次查看 | `encounter.finish` / `debrief.reopen` | `review-enter` | `SlicePrototype` 结束按钮、HUD reopen、小结内 reopen |
  | 跳过或底部「继续」 | `debrief.skip` | `review-complete` | `SliceEducationDebrief.onSkip` 外层包装 |
  | 「收起复盘」 | `debrief.collapse` | `cancel` | `onCollapse` 外层包装 |
  | 展开/收起某个科普字段 | `debrief.field-toggle` | `page-turn` | `onFieldToggle` 包装（当前原型每次切换触发一次） |
  | 「知道了」关闭首次提示 | `debrief.intro-dismiss` | `notice` | `onIntroDismiss` 包装（跳过时由组件自动记已提示，不额外触发 notice） |
  | 「重新开始演示」 | `prototype.restart` | `cancel` | 仅演示容器 |
  | 架构其他通用操作 | `ui.select`、`ui.confirm`、`ui.cancel`、`ui.notice`、`ui.page-turn`、`ui.time-advance`、`ui.check-result`、`ui.consult-request`、`ui.receipt-ack`、`ui.handover-complete`、`ui.clue-noticed`、`ui.reassess-reminder`、`ui.unavailable`、`ui.time-window`、`ui.review-enter`、`ui.review-complete` | 同名 16 个 SFX 键 | 由架构宿主在对应真实动作处调用 `playSfx`；UI 不自动触发 |

- **重复触发防线**：① 原生 `disabled` 按钮与 `SliceCaseEncounter` 的 `canSelectSliceOption` 保证已锁定/禁用选项不会再回调；② `SlicePrototype` 只在回调里调用一次 `playSfx`，不在渲染/effect 中；③ `useSliceSfx` 80ms 同事件去重；④ `SliceAudioSceneSync` 只 `setScene`，不播 SFX。架构合并时请让整个切片流程共享一个 `useSliceSfx` 实例，不要每个小组件各建一个。
- **动效与减少动态**：音频设置面板没有自定义动画；全局 `@media (prefers-reduced-motion: reduce)` 将过渡/动画降至 `0.00001s` 并取消非必要 transform/scroll 动效。音量/启停状态从不由动画或声音单独表达，始终有可见文本、原生控件状态和 ARIA；`slice-audio` 与 reduced-motion 互斥逻辑不存在（不因减少动效禁用音频，也不因开声音绕过动效偏好）。
- **降级行为**：`audio` 省略/`null` → 不渲染入口、无播放；传入 `available:false` 的绑定（独立预览的 `previewAudioFallback.ts`）→ 仍显示面板与三滑块但全禁用并明确「音频未接入」。`preview.tsx` 通过构建别名 `@slice-audio-runtime` 选择真实 `useSliceAudio`（仓库里存在 `src/audio/slice/index.ts` 时）或此降级绑定。正式应用不应引入 `previewAudioFallback.ts`；没有真实引擎时直接不传 `audio` 即可。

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
  audio?: SliceAudioBinding | null; // 省略/null：不渲染音频入口
  audioScene?: SliceAudioScene;       // 仅与 audio 同时传入时执行场景同步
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
| `audio` | `SliceAudioBinding \| null`（见 §4.4） | 传 PR #3 的 `useSliceAudio()` 返回值；默认静音、真实启停/音量/场景/提示音全由该绑定处理。省略或 `null` 不渲染音频入口，不创建任何音频对象。 |
| `audioScene` | `SliceAudioScene`（可选） | 通常由 `deriveSliceAudioScene` 得出。仅在 `audio` 与 `audioScene` 均有值时挂同步器，在场景/绑定变化时调用 `audio.setScene`。 |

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
  onIntroDismiss?: () => void; // 仅“知道了”触发，供宿主播 notice；关闭提示本身仍由组件完成
  onFieldToggle?: (fieldId: SliceEducationFieldId, expanded: boolean) => void; // 每次展开/收起字段后触发
  className?: string;
}
```

- **直接映射**：`SliceEducationContent` 与 `src/content/schema.ts` 的 `CaseEducationDefinition` 结构一致（含 `EducationSourceReference → SliceEducationSourceRef` 与 `ReviewStatus` 四态）。如果架构继续以 `CaseEducationDefinition` 作为内容契约，可直接 `education={caseDef.education}`（以架构最终类型为准）；无需内容侧改字段名。
- 八字段固定顺序：01 通俗解读 `diagnosis_plain`、02 需要留意的信号 `red_flags`、03 常见误区 `pitfalls`、04 复盘思路 `reasoning`、05 何时应及时求助 `seek_care_now`、06 延伸一点 · 冷知识 `curiosities`、07 参考来源 `source_refs`、08 适用范围与边界 `scope_disclaimer`。字段名和既有 `CaseEducationDefinition` 完全一致；`title` 只替换标题，不计入八字段。数组空值/缺省仍渲染对应栏目并显示中性占位句。
- **审校状态**：只读 `education.review_status` 并展示相应徽标/说明，不修改、不推导、不把任何内容标成通过审校。夹具固定 `placeholder`，测试也断言占位夹具绝不显示「已标记审校通过」；本次交付**没有提供任何正式科普内容**。
- **交互**：默认八字段全展开；每个字段是原生 `<button aria-expanded aria-controls>`，点击或 Enter/Space 折叠该字段。顶部主按钮「跳过科普，继续」、底部主按钮「继续（不强制阅读）」、Escape 均触发 `onSkip`；可选「收起复盘」触发 `onCollapse`。根 `<article tabIndex={-1}>` 挂载即获焦，`aria-labelledby` 指向标题，审校提醒为 `role="note"` 并被 `aria-describedby` 关联。首次提示为普通 `role="note"` 条，不阻断 Tab 或点击；「知道了」只关提示并把焦点交给首字段。
- **回调归属**：`SliceEducationDebrief` 自身仍为纯展示组件，不接收 `audio`、不播声音。`onIntroDismiss` 只在「知道了」时调用（通过顶部/底部跳过或 Esc 时只记 `onIntroSeen`，不触发）；`onFieldToggle` 在每次字段切换后调用，参数为字段 id 与新的展开态。宿主用这两个回调触发 SFX（示例见 §3）。

### 4.4 音频控件与事件契约（`audioContract.ts`）

```ts
type SliceAudioChannel = 'music' | 'ambience' | 'sfx';
type SliceAudioScene = 'day-shift' | 'risk-tightening' | 'debrief' | 'ending' | 'night-quiet';
type SliceSfxId = 'select' | 'confirm' | 'cancel' | 'notice' | 'page-turn' | 'time-advance'
  | 'check-result' | 'consult-request' | 'receipt-ack' | 'handover-complete' | 'clue-noticed'
  | 'reassess-reminder' | 'unavailable' | 'time-window' | 'review-enter' | 'review-complete';

interface SliceAudioBinding {
  readonly enabled: boolean;          // 初始/关闭后均为 false；仅 toggleFromUserGesture/真实手势可改变
  readonly scene: SliceAudioScene;
  readonly volumes: Readonly<Record<SliceAudioChannel, number>>; // 0..1
  readonly error: string | null;
  readonly available?: boolean;       // 省略按真实引擎处理；false 为只读降级
  readonly controller?: unknown;
  enableFromUserGesture: () => void;
  disable: () => void;
  toggleFromUserGesture: () => boolean;
  setScene: (scene: SliceAudioScene) => void;
  setVolume: (channel: SliceAudioChannel, value: number) => void;
  playSfx: (sfxId: SliceSfxId) => boolean;
}
```

- 该接口只覆盖 UI 实际用到的结构字段，与 PR #3 的 `SliceAudioReactBindings` 形状兼容，无须适配器即可赋值。`previewAudioFallback.ts` 的实现另有 `available:false`，所有动作都是 no-op、返回 `false`，仅内存保留音量用于展示。
- `SliceAudioControls` 是一个具名导出组件，props 为 `{ audio: SliceAudioBinding; scene?: SliceAudioScene; className?: string }`。传入 `scene` 时把它作为目标场景显示并交给同步器；面板的场景文案与 `deriveSliceAudioScene` 一致。
- `SliceAudioSceneSync` props 为 `{ audio: SliceAudioBinding; scene: SliceAudioScene }`，无 DOM，仅 effect 调 `setScene`；任何业务挂载都应保留它，使静音期间切换的章节在首次开启时是正确的场景。
- `SLICE_SFX_BY_EVENT` 有 16 个 `ui.*` 通用事件及 12 个切片动作事件（选项 6 类、结束/跳过/收起/重看/翻页/关提示、原型重启）；`SLICE_OPTION_AUDIO_EVENT` 把 `SliceCaseOptionKind` 映射到前 6 个。`useSliceSfx(audio)` 默认同事件 80ms 去重，返回稳定回调：同一语义事件在 80ms 内重复触发只受理一次；不同语义事件即便落到同一个 SFX 键也各自只检查自己的时间戳（例如 `option.escalation` 与 `option.consult` 都映射 `consult-request`，连续点击仍会各播一次）。若正式版要求按键级绝对单次，需要再把宿主动作串行化/加业务互斥，或直接调用 `createSliceSfxPlayer` 自定义 `dedupeWindowMs`。

## 5. 未决接口 / 架构需决定或补齐的依赖

1. **持久化归属**：`introSeen`、`reviewOutcome`（skipped/collapsed）与再次查看状态需进入正式存档/流程状态；切片只给回调与本地 reducer 参考，不写 localStorage、不读存档。建议字段：`educationIntroSeen: boolean`、`lastDebriefOutcome?: 'skipped' | 'collapsed' | 'completed'`、`debriefAvailable: boolean`。
2. **引擎事件形状**：`onSelect(option)` 目前回传完整 `SliceCaseOption`（含展示文案）。架构需提供从引擎选项到 `SliceCaseOption` 的适配层，并定义选择后结果→`feedback`、新授权→`authorization`、新待办→`todos`、逻辑时钟推进→`clock` 的更新契约；切片不模拟这些规则。
3. **方案 B 与现有「必读旁白」说明的协调**：当前共享 schema 注释写的是必读旁白，而本切片按主人选定的方案 B 实现「病例结束后默认展示、允许跳过、首次提示一次、可再次查看」。需要架构/内容侧确认正式流程以方案 B 为准（以及 `EducationView` 是否保留为查阅页或后续合并），本切片未改共享契约或文档。
4. **再次查看入口的落地位置**：切片提供 `reopenSlot`（HUD）和小结内联入口两种原型。正式版由架构决定保留哪一个/两个都保留、何时显示（建议 `introSeen && phase !== 'debrief'`），以及「再次查看」是否允许在遭遇中途出现。
5. **病例结束时序**：正式版在什么事件后进入 `debrief`（选项提交后立即、或结算预览后）由引擎/叙事流程决定；`SlicePrototype` 使用「结束本例，查看科普复盘」按钮演示，不替代正式时序。进入后默认焦点由复盘接管；离开复盘后的焦点目标（结算标题/下一遭遇标题）需由架构容器实现。
6. **内容接入与审校标识**：需把内容包 `CaseEducationDefinition` 经现有校验后传入；`review_status` 只能来自内容数据。正式科普、患者/主诉、选项与反馈均为待注入内容，未审校；本次不提供医学结论。
7. **窄屏 HUD 位置**：现有样式在窄屏将主区置于 HUD 之前（优先病例/阅读），HUD 为单列堆叠于后。若正式版希望移动端固定底栏/抽屉入口，需要架构另定导航与滚动策略；当前原型无固定浮层。
8. **主导入样式**：正式接入需在共享入口引入 `src/styles/slice.css`（排在 `base.css` 之后）。令牌/基础样式均沿用现有色板；如需并入全局 theme token，由样式负责人统一，切片不修改 `base.css`。
9. **音频实现依赖**：本分支不复制音频控制器与资源；需架构先合并 PR #3（或确认其最终导出路径仍为 `src/audio/slice`、`useSliceAudio` 返回形状不变）再把绑定传给 `SliceWorkbench`。合并前独立预览使用降级绑定，应用壳不传 `audio` 即可零音频行为。若架构想直接使用现有 `AudioSettings` 面板代替切片面板，可只保留 `SliceAudioSceneSync`/`useSliceSfx`，但需保证其按钮的 `onClick` 走首次手势开启。
10. **场景映射待产品/音频确认**：切片暂定 `closed → ending`、`handover → debrief`、夜班主轴急诊 `risk-tightening`、夜班非主轴 `night-quiet`、非 `in-scope` 授权优先 `risk-tightening`（在 `day` 之前）。其中 `other` 与 `handover` 是否应走专属场景、授权 `pending-review` 是否与 `needs-escalation` 同用风险收紧，需要音频/叙事共同确认；如调整，只改 `deriveSliceAudioScene` 与测试。
11. **SFX 业务语义待确认**：`debrief.field-toggle → page-turn`、`debrief.intro-dismiss → notice`、`option.reassess → check-result`、`option.todo → notice`、`debrief.collapse → cancel` 为按语义先占的映射，未与音频逐条签收。配置型事件（检查结果、时间窗、交接完成、线索发现、复评提醒、不可用）由架构在真实业务动作发生时触发，切片原型只暴露键表；不要把通用键理解成临床规则。
12. **同帧 SFX 归属与聚焦**：正式宿主应像参考示例一样在 `onSelect` 中先做 `canSelectSliceOption` 再播一次；若引擎层也会播同一 SFX，需要二者只保留一处或共用 `useSliceSfx` 去重。重复查看/跳过后再返回遭遇时，`SliceCaseEncounter` 的受控状态与 `locked` 仍由引擎决定。
13. **减少动效偏好**：音频偏好与 `prefers-reduced-motion` 独立；当前需求按「尊重」处理为不阻塞音频功能、同时 UI 过渡/非必要动画已禁用。若产品希望减少动效时默认不自动起环境声，需要音频模块支持，非本切片改动画即可决定。

## 6. 已执行验证与证据

- `npx vitest run src/ui/slice tests/ui/slice`：5 个文件、49 条切片单测/组件测试全部通过（`slice-state` 10、`slice-encounter` 5、`slice-education` 6、`slice-workbench` 9、**`slice-audio` 19**）。
- `npm test`：16 个测试文件、**207 条测试全部通过**（含项目原有内容/引擎测试与新增音频 UI 测试），结果保存于 `src/ui/slice/evidence/audio-full-test.txt`。
- `npx tsc --noEmit -p tsconfig.json`、`npm run build`、预览构建均退出 0（`audio-typecheck.txt` / `audio-app-build.txt` / `audio-preview-build.txt`）；主构建 CSS 26.04 kB、JS 363.80 kB（gzip 108.63 kB），与音频接入前一致，未改 `App.tsx` 或共享源码。
- **独立分支降级模式** `node tests/ui/slice/browser-check.mjs`：真实 Microsoft Edge headless（CDP，非 jsdom/非 SSR），**92/92 检查通过、17 张截图、0 console 错误**。报告为 `src/ui/slice/evidence/browser-report.json` 与 `audio-browser-report-fallback.json`。降级环境没有音频控制器，面板/滑块存在但禁用、无任何播放；其余 UI 与键盘链路与原 79 项一致。
- **真实音频模块冒烟**（临时 worktree 合并 PR #3，`SLICE_AUDIO_EXPECT=real`）：**111/111 检查通过、21 张截图、0 console 错误**，报告与截图在 `src/ui/slice/evidence/audio-real/`。实测默认静音无播放、玩家手势开启/关闭/重开、三滑块键盘调节（音乐 0.60 → 0.61）、`aria-valuetext` 与可见百分比、音量写入 `localStorage`（`resident-doctor.audio.slice01.v1`）后刷新保留且仍默认静音、真实 `playSfx` 接收 `consult-request`/`review-enter`/`notice`/`page-turn` 各一次无重复、risk-tightening/debrief/ending/day-shift 实际切曲、白班与复盘夹具切换、390px 与 200% 字号无横向溢出、预览控制台操作。
- 原首版交付证据保留：首轮 `npm run check` 退出 0，79/79 检查、14 张截图；截图 `01`–`14` 的编号与首版一致并新增 `audio-*`：
  - `01` 夜班遭遇桌面；`02` 选择「请示审签」后反馈、HUD 联动与结束入口；`03` 首次复盘；`04` 键盘焦点在显眼跳过按钮；`05`/`06` 跳过/收起后小结及 HUD 再次查看入口；`07` 白班心内科轮转；`08` 390px 窄屏遭遇；`09` 390px 首次复盘；`10` 390px 小结；`11` 200% 字号遭遇；`12` 200% 字号复盘；`13` 720 CSS px / DPR2 浏览器 200% 等效遭遇；`14` 预览控制台。
  - 覆盖：HUD 信息与授权切换、5 选项禁用/选择、禁用原因、反馈活区、纯键盘 Tab/方向键/Enter/Space/Esc 全链路、禁用项不可达且焦点环可见、提示只出现一次与焦点交接、再查看无提示、八字段独立折叠、窄屏 390px 无横向溢出且跳过按钮首屏可达、字号 200% 与浏览器等效 200% 无横向溢出、`prefers-reduced-motion` 关闭过渡/动画且键盘仍可用。
  - 音频新增截图：降级模式 `audio-01-fallback-desktop`（音频未接入、控件禁用）、`audio-05-narrow-390`、`audio-06-zoom200`；真实模式 `audio-02-muted-expanded`（默认静音展开）、`audio-03-enabled-risk-desktop`（首次手势开启、场景风险收紧）、`audio-04-escalation-sfx-desktop`（请示审签后 HUD 变为需请示审签/待回传与 SFX 一次）、`audio-05-narrow-390`、`audio-06-zoom200`、`audio-07-preview-day-enabled-desktop`（白班心内科已开启、音乐 61%、场景白班日常）、`audio-08-preview-debrief-enabled`（复盘场景）。真实证据的 `audio-real/` 目录不混入独立分支构建，供架构核对 PR #3 合并效果。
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

# 仅在已合并 PR #3 的 worktree（如 D:/resident_ui_audio_check）执行真实引擎模式
$env:SLICE_AUDIO_EXPECT = 'real'
node tests/ui/slice/browser-check.mjs
```

证据文件：`src/ui/slice/evidence/browser-report.json`（独立分支降级模式；环境、UA、viewport、每项检查明细与计数）；`src/ui/slice/evidence/audio-real/browser-report.json`（临时合并 PR #3 的真实音频模式）。单测文件在 `tests/ui/slice/*.test.ts(x)`；浏览器回归脚本在 `tests/ui/slice/browser-check.mjs`（零依赖，使用系统 Edge headless）。
