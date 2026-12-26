import type { CaseDifficultyTier, ReviewStatus } from '../content/schema';
import type { VideoCaseDecisionSpec } from '../decisions/types';

/**
 * D-029 视频病例首切片：可插拔的多病例包、遭遇步骤与长期状态。
 * 每个病例是一个独立内容单元；同一包内按顺序推进，状态跨病例保留。
 * 包、患者、选项与结果都是作者数据；工程不生成医学结论或随机惩罚。
 */
export const VIDEO_CASE_PACK_SCHEMA_VERSION = 1 as const;
export const VIDEO_CASE_STATE_SCHEMA_VERSION = 1 as const;
export const VIDEO_CASE_SAVE_SCHEMA_VERSION = 1 as const;
export const VIDEO_CASE_STAT_KEYS = ['safety', 'trust', 'fatigue'] as const;
export type VideoCaseStatKey = (typeof VIDEO_CASE_STAT_KEYS)[number];
export type VideoCaseStats = Record<VideoCaseStatKey, number>;

export const VIDEO_CASE_STAT_LABELS: Readonly<Record<VideoCaseStatKey, string>> = {
  safety: '处置安全',
  trust: '团队信任',
  fatigue: '疲劳',
};

export const VIDEO_CASE_STAT_HINTS: Readonly<Record<VideoCaseStatKey, string>> = {
  safety: '合成夹具中衡量本班处置余量的 0–100 数值；由所选方案确定性改变。',
  trust: '同组协作意愿的 0–100 数值；由所选方案确定性改变。',
  fatigue: '跨病例累积的消耗数值；部分选择会增加疲劳。',
};

export const VIDEO_CASE_SOURCE_KINDS = ['original', 'video-adaptation', 'synthetic-fixture'] as const;
export type VideoCaseSourceKind = (typeof VIDEO_CASE_SOURCE_KINDS)[number];

/**
 * 视频改编包必须写明可回溯的系列与集数定位；审校字段只做完整性门槛，
 * 不代表工程或模型已经完成医学审核。合成夹具不计入改编内容。
 */
export interface VideoCaseSource {
  kind: VideoCaseSourceKind;
  /** video-adaptation 必填；original 可选参考编号；synthetic-fixture 不使用。 */
  seriesId?: string;
  /** video-adaptation 必填；由内容人员填写，可定位到集/片段/时间码。 */
  episodeRef?: string;
  citation: string;
  /** 改编取舍、与原始素材的距离等作者说明。 */
  adaptationNote?: string;
  /** approved 时必填的审核记录标识（不是姓名也可，但须可追溯）。 */
  reviewedBy?: string;
}

export interface VideoCasePermission {
  id: string;
  label: string;
  description?: string;
}

export interface VideoCaseActor {
  roleLabel: string;
  /** 当前角色被授予的权限 id；只为 UI 与服务端式内核校验提供数据。 */
  grantedPermissionIds: string[];
}

export interface VideoCasePatient {
  displayName: string;
  ageLabel: string;
  sexLabel: string;
  visitId: string;
  locationLabel: string;
  triageLabel?: string;
  tags?: string[];
}

export interface VideoCaseObservation {
  id: string;
  label: string;
  value: string;
  tone?: 'key' | 'context' | 'pending';
}

export interface VideoCaseUpdate {
  id: string;
  title: string;
  text: string;
  tone?: 'reassess' | 'routine';
}

export interface VideoCaseOutcome {
  title: string;
  detail: string;
  /** 相对当前长期状态的确定性改变；内核应用后夹取到 [0,100]。 */
  effects: Partial<VideoCaseStats>;
  tags?: string[];
  statusLabel?: string;
  nextHint?: string;
}

export interface VideoCaseOption {
  id: string;
  /** 展示类别：沿用 SliceCaseEncounter 的选项语义。 */
  kind: 'first-line' | 'escalation' | 'consult' | 'todo' | 'reassess' | 'other';
  kindLabel?: string;
  label: string;
  description?: string;
  actionLabel?: string;
  /** 空数组或缺省表示不受专门权限限制（例如请示/复评）。 */
  requiredPermissions?: string[];
  decision: VideoCaseDecisionSpec;
  outcome: VideoCaseOutcome;
  /** 本次选择推进的逻辑分钟，默认 0；不自动流逝。 */
  timeCostMinutes?: number;
}

export interface VideoCaseStep {
  id: string;
  title: string;
  situation: string;
  /** 面向玩家的即时提示（可选的作者文案）。 */
  prompt: string;
  observations: VideoCaseObservation[];
  updates?: VideoCaseUpdate[];
  options: VideoCaseOption[];
}

export interface VideoCaseDefinition {
  id: string;
  title: string;
  /** 可选副标，例如“合成夹具 · 非视频改编”。 */
  subtitle?: string;
  /** 使用统一难度层级枚举；本波只作标签展示，不参与倍率或随机惩罚。 */
  difficultyTier: CaseDifficultyTier;
  reviewStatus: ReviewStatus;
  tags?: string[];
  patient: VideoCasePatient;
  steps: VideoCaseStep[];
}

export interface VideoCasePack {
  schemaVersion: typeof VIDEO_CASE_PACK_SCHEMA_VERSION;
  id: string;
  version: string;
  title: string;
  subtitle?: string;
  description?: string;
  reviewStatus: ReviewStatus;
  source: VideoCaseSource;
  actor: VideoCaseActor;
  permissions: VideoCasePermission[];
  initialStats: VideoCaseStats;
  cases: VideoCaseDefinition[];
}

export interface VideoCaseIssue {
  code: string;
  path: string;
  message: string;
}

export type VideoCaseValidationResult<T> =
  | { ok: true; value: T; issues: [] }
  | { ok: false; issues: VideoCaseIssue[] };

export type VideoCasePhase = 'decision' | 'feedback' | 'case-review' | 'finished';
export const VIDEO_CASE_PHASES: readonly VideoCasePhase[] = ['decision', 'feedback', 'case-review', 'finished'];

/** 已作出并结算的选择。pending 保存最近一次、等待玩家确认的结果。 */
export interface VideoCaseHistoryEntry {
  caseIndex: number;
  caseId: string;
  caseTitle: string;
  stepIndex: number;
  stepId: string;
  stepTitle: string;
  optionId: string;
  optionLabel: string;
  intent: VideoCaseDecisionSpec['intent'];
  outcomeTitle: string;
  effects: Partial<VideoCaseStats>;
  delta: Partial<VideoCaseStats>;
  statsBefore: VideoCaseStats;
  statsAfter: VideoCaseStats;
  timeCostMinutes: number;
  decidedAtMinute: number;
}

export interface VideoCaseState {
  schemaVersion: typeof VIDEO_CASE_STATE_SCHEMA_VERSION;
  packId: string;
  packVersion: string;
  phase: VideoCasePhase;
  caseIndex: number;
  stepIndex: number;
  stats: VideoCaseStats;
  elapsedMinutes: number;
  history: VideoCaseHistoryEntry[];
  pending: VideoCaseHistoryEntry | null;
}

export interface VideoCaseSaveEnvelope {
  schemaVersion: typeof VIDEO_CASE_SAVE_SCHEMA_VERSION;
  packId: string;
  packVersion: string;
  savedAt: string;
  state: VideoCaseState;
}
