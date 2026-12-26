import type { ReactNode } from 'react';
import type { SliceAudioBinding, SliceAudioScene } from './audioContract';

/**
 * 首波可玩垂直切片 UI 的纯展示契约（独立子目录，不接入 App.tsx）。
 *
 * 设计约定：
 * - 组件不读存档、不调引擎、不生成医学结论；全部文案/数值由 props 注入。
 * - 所有夹具文本都显式标注“占位/未审校/非医学建议”，不得当作正式临床或科普内容。
 * - 类型名统一使用 Slice 前缀，避免与 domain/content 的公共契约重名。
 */

/* ───────────────────────────── A. 工作台 / HUD ───────────────────────────── */

export type SliceShiftKind = 'day' | 'night' | 'handover' | 'other';

export interface SliceIdentity {
  /** 对外工作名，默认“规培医生”。 */
  gameTitle?: string;
  /** 品牌副标，默认带 SLICE 标记。 */
  englishLabel?: string;
  /** 当前身份阶段，例如“规培最后一周”。 */
  phaseLabel: string;
  /** 下一角色/阶段，例如“即将转正 · 正式医师”。 */
  nextRoleLabel: string;
  /** 可选：角色/工号占位。 */
  physicianLabel?: string;
  /** 可选：构建/占位标签。 */
  buildLabel?: string;
}

export interface SliceShiftContext {
  departmentLabel: string;
  /** 可选：科室类别说明，例如“急诊主轴”“轮转科室（占位）”。 */
  departmentKindLabel?: string;
  /** 是否为主轴科室（急诊主轴）；仅展示，不参与规则判断。 */
  isAnchorDepartment: boolean;
  shiftLabel: string;
  /** 白班与夜班同为正式班次；样式与语义不赋予任一方低优先级。 */
  shiftKind: SliceShiftKind;
  /** 可选：覆盖默认班次标签（默认由 shiftKind 映射）。 */
  shiftKindLabel?: string;
  /** 可选：班次序号，例如“06 / 16”。 */
  indexLabel?: string;
  /** 可选：班次起止标签，例如“20:00 — 08:00（占位）”。 */
  windowLabel?: string;
}

export type SliceAuthorizationScope = 'in-scope' | 'needs-escalation' | 'pending-review';

export interface SliceAuthorizationState {
  /** in-scope=授权内一线；needs-escalation=需请示审签；pending-review=审签回传中。 */
  scope: SliceAuthorizationScope;
  /** 可选：覆盖默认状态标题。 */
  label?: string;
  /** 可选：授权边界说明。 */
  note?: string;
  /** 可选：当前待上级审签/会诊回传的数量。 */
  pendingReviewCount?: number;
}

export interface SliceLogicalClock {
  /**
   * 逻辑时钟：自本班次起点起累计的逻辑分钟，不是现实时间，也不自动流逝。
   * 组件只读显示，不自行计时。
   */
  elapsedMinutes: number;
  /** 可选：逻辑班次总分钟，用于进度条；与 elapsedMinutes 同为逻辑分钟。 */
  shiftDurationMinutes?: number;
  /** 可选：距下一次复评/回传的逻辑分钟。 */
  nextCheckInMinutes?: number | null;
  /** 可选：下一次复评/回传的说明，例如“再次复评（占位）”。 */
  nextCheckInLabel?: string;
}

export type SliceTodoStatus = 'open' | 'in-progress' | 'waiting' | 'done' | 'overdue';
export type SliceTodoPriority = 'routine' | 'time-sensitive' | 'escalated';

export interface SliceTodoItem {
  id: string;
  label: string;
  status: SliceTodoStatus;
  /** 可选：截止/复评标签，例如“T+02:55 复评”。 */
  dueLabel?: string;
  /** 可选：归属/回传来源说明。 */
  ownerLabel?: string;
  /** 可选：优先级；仅用于排序与提示，不参与规则。 */
  priority?: SliceTodoPriority;
}

export interface SliceWorkbenchProps {
  identity: SliceIdentity;
  shift: SliceShiftContext;
  authorization: SliceAuthorizationState;
  clock: SliceLogicalClock;
  todos: SliceTodoItem[];
  /** 当前阶段主区内容（病例遭遇 / 科普复盘 / 结算摘要）。 */
  children: ReactNode;
  /** 可选：再次查看科普复盘的入口 slot，渲染在 HUD 中。 */
  reopenSlot?: ReactNode;
  /** 可选：由接入方注入的 HUD 附加卡片（例如职业切片的跨班次长期状态）。 */
  hudExtra?: ReactNode;
  /** 可选：顶部退出/返回入口，由父层接管。 */
  onExit?: () => void;
  exitLabel?: string;
  /** 可选：顶部占位/审校提示文案。 */
  devNotice?: string;
  /** 可选：音频绑定（真实 useSliceAudio() 或降级实现）；省略时不渲染音频入口。 */
  audio?: SliceAudioBinding | null;
  /** 可选：当前 UI 场景，用于音频绑定场景同步与入口展示。 */
  audioScene?: SliceAudioScene;
  className?: string;
}

/* ───────────────────────────── B. 病例遭遇 ───────────────────────────── */

export interface SlicePatientSummary {
  /** 患者代号/化名（应始终是占位或虚构值）。 */
  displayName: string;
  ageLabel?: string;
  sexLabel?: string;
  visitId?: string;
  locationLabel?: string;
  triageLabel?: string;
  tags?: string[];
}

/** 非患者的工作情境概要（例如职业切片中的合成班次遭遇）；只展示，不参与规则。 */
export interface SliceSituationSummary {
  /** 概要标题，例如“本班合成工作情境”。 */
  heading: string;
  /** 可选：概要先导标签，默认使用中性的合成工作情境标记。 */
  kicker?: string;
  tags?: string[];
  facts?: Array<{ label: string; value: string; mono?: boolean }>;
}

export interface SliceCaseInfoItem {
  id: string;
  label: string;
  value: string;
  /** key=关键信息；context=背景；pending=待核实。 */
  tone?: 'key' | 'context' | 'pending';
}

export interface SliceCaseUpdate {
  id: string;
  /** 逻辑时间标签，例如“T+02:40”。 */
  timeLabel: string;
  title: string;
  text: string;
  /** 是否要求复评；仅展示提示，不驱动规则。 */
  requiresReassessment?: boolean;
  /** 是否是新信息（高亮标签）。 */
  isNew?: boolean;
}

export type SliceCaseOptionKind =
  | 'first-line'
  | 'escalation'
  | 'consult'
  | 'todo'
  | 'reassess'
  | 'other';

export interface SliceCaseFeedback {
  optionId?: string;
  title: string;
  body: string;
  /** 可选：状态标签，例如“授权内 · 已记录”。 */
  statusLabel?: string;
  tags?: string[];
  /** 可选：下一步提示，例如“下次复评：T+02:55（占位）”。 */
  nextHint?: string;
}

export interface SliceCaseOption {
  id: string;
  label: string;
  description?: string;
  /** 选项类别：用于展示“授权内一线 / 请示审签 / 会诊 / 待办 / 复评”等状态。 */
  kind: SliceCaseOptionKind;
  /** 可选：覆盖默认类别标签。 */
  kindLabel?: string;
  disabled?: boolean;
  /** 禁用时必须由父层提供可读原因，组件会在按钮旁显示并关联 aria-describedby。 */
  disabledReason?: string;
  /** 选择后的反馈；未提供时由组件生成通用占位反馈。 */
  feedback?: SliceCaseFeedback;
}

export interface SliceCaseEncounterProps {
  caseTitle: string;
  /** 可选：标题上方的小标签。 */
  encounterLabel?: string;
  /**
   * 展示语域。默认 clinical-case，保留原病例/患者文案与全部既有证据；
   * work-situation 用于不含患者的职业遭遇，改用 situation 字段与中性界面标签。
   */
  presentation?: 'clinical-case' | 'work-situation';
  /** 可选：当前遭遇阶段标签，例如“接诊中”“待复评”。 */
  phaseLabel?: string;
  /** 临床病例概要；clinical-case 时必须提供。 */
  patient?: SlicePatientSummary;
  /** 工作情境概要；work-situation 时提供。 */
  situation?: SliceSituationSummary;
  chiefComplaint: string;
  /** 可选：主诉区标题，默认“主诉”。 */
  chiefComplaintLabel?: string;
  /** 可选：主诉区英文小标，默认“CHIEF CONCERN”。 */
  chiefComplaintCaption?: string;
  infoItems: SliceCaseInfoItem[];
  updates?: SliceCaseUpdate[];
  /** 当前决策提示语。 */
  prompt: string;
  options: SliceCaseOption[];
  /**
   * 受控选中项：传入时组件不维护内部选择；传 null 表示未选择。
   * 省略时由组件内部维护（非受控原型模式）。
   */
  selectedOptionId?: string | null;
  /** 选择回调：父层在此接引擎/记录选择。 */
  onSelect?: (option: SliceCaseOption) => void;
  /** 受控反馈：传入时覆盖基于 selectedOption.feedback 的默认推导；传 null 隐藏反馈内容。 */
  feedback?: SliceCaseFeedback | null;
  /** 锁定所有选项（例如引擎已应用选择并推进前）；默认不锁定，便于原型试选。 */
  locked?: boolean;
  /** 锁定且未选中时显示在选项区的说明。 */
  lockedReason?: string;
  footerNote?: string;
  className?: string;
}

/* ───────────────────────────── C. 病例科普复盘（方案 B） ───────────────────────────── */

/** 与现有 CaseEducationDefinition.review_status 对齐的只读状态。 */
export type SliceReviewStatus = 'placeholder' | 'draft' | 'in-review' | 'approved';

/** 科普复盘的八个字段标识（顺序与 SLICE_EDUCATION_FIELDS 一致）。 */
export type SliceEducationFieldId =
  | 'diagnosis_plain'
  | 'red_flags'
  | 'pitfalls'
  | 'reasoning'
  | 'seek_care_now'
  | 'curiosities'
  | 'source_refs'
  | 'scope_disclaimer';

export interface SliceEducationSourceRef {
  id: string;
  citation: string;
  locator?: string;
}

/**
 * 八字段科普内容，字段名与现有 CaseEducationDefinition 保持一致，便于架构直接映射。
 * 内容由 props 注入；组件不校验医学正确性、不补写科普、不标注任何内容为已审校。
 */
export interface SliceEducationContent {
  /** 可选小标题（不计入八字段）。 */
  title?: string;
  /** 八字段之一：通俗解读。 */
  diagnosis_plain: string;
  /** 八字段之一：需要留意的信号。 */
  red_flags: string[];
  /** 八字段之一：常见误区。 */
  pitfalls: string[];
  /** 八字段之一：复盘思路。 */
  reasoning: string[];
  /** 八字段之一：何时应及时求助。 */
  seek_care_now: string;
  /** 八字段之一：适用范围与边界。 */
  scope_disclaimer: string;
  /** 八字段之一：可选冷知识（省略/空数组时仍渲染栏目并给出占位说明）。 */
  curiosities?: string[];
  /** 八字段之一：参考来源；空数组时显示“尚未登记来源”。 */
  source_refs: SliceEducationSourceRef[];
  review_status: SliceReviewStatus;
}

export interface SliceEducationDebriefProps {
  education: SliceEducationContent;
  /**
   * 展示语域。case=原病例科普复盘，默认值，保持原证据与所有文案；
   * shift=班次复盘（可承载非患者的合成占位内容，不称为正式科普）。
   */
  framing?: 'case' | 'shift';
  /** 可选：对应病例标题（展示追溯信息，不参与审校状态判断）。 */
  caseTitle?: string;
  /** 可选：上下文标签，例如“第 1 夜 · 占位病例 01”。 */
  contextLabel?: string;
  /**
   * 首次提示是否已经展示过。false/省略时，本次挂载首次渲染显示提示；
   * 用户点击“知道了”或任意流程动作后，组件调用 onIntroSeen，由父层持久化。
   */
  introSeen?: boolean;
  onIntroSeen?: () => void;
  /** 可选：用户单独点“知道了”关闭首次提示时触发（跳过/收起不会触发）。 */
  onIntroDismiss?: () => void;
  /** 可选：用户展开或收起某个科普字段后触发；expanded 为该字段切换后的状态。 */
  onFieldToggle?: (fieldId: SliceEducationFieldId, expanded: boolean) => void;
  /** 跳过科普并继续。父层负责推进流程；组件不自行推进。 */
  onSkip: () => void;
  /** 可选：跳过按钮文案，默认“跳过科普，继续”。 */
  skipLabel?: string;
  /** 可选：收起整条复盘（父层改为展示 reopenSlot）；不传则不渲染收起按钮。 */
  onCollapse?: () => void;
  collapseLabel?: string;
  className?: string;
}

/* ───────────────────────────── 夹具 / 原型 ───────────────────────────── */

export type SlicePrototypePhase = 'encounter' | 'debrief' | 'closed';

export interface SlicePrototypeProps {
  initialPhase?: SlicePrototypePhase;
  initialShiftKind?: 'day' | 'night';
  /** 原型可直接指定已选项，用于截图/调试；默认未选择。 */
  initialSelectedOptionId?: string | null;
  /** 可选：音频绑定；预览由 useSliceAudio() 注入，缺省时原型不显示音频入口。 */
  audio?: SliceAudioBinding | null;
  className?: string;
}
