/**
 * 临床模拟的运行时契约（纯数据，可 JSON 往返）。
 * 这里只定义机制，不内置疾病、阈值、药品或处置结论；这些全部来自审校后的内容包。
 */
import type { ClinicalTrainingState } from './training';

export const CLINICAL_ACTION_KINDS = [
  'assessment.perform',
  'investigation.order',
  'intervention.temporary',
  'reassessment.perform',
  'consult.request',
  'disposition.request',
] as const;
export type ClinicalActionKind = (typeof CLINICAL_ACTION_KINDS)[number];

/** 结果状态不是诊断结论；audit 字段由内容作者填写，不进入常规 HUD。 */
export const CLINICAL_RESULT_STATUSES = ['positive', 'negative', 'indeterminate'] as const;
export type ClinicalResultStatus = (typeof CLINICAL_RESULT_STATUSES)[number];

export const CLINICAL_RESULT_AUDITS = [
  'true-positive',
  'true-negative',
  'false-positive',
  'false-negative',
  'uncertain',
  'not-applicable',
] as const;
export type ClinicalResultAudit = (typeof CLINICAL_RESULT_AUDITS)[number];

export const CLINICAL_HYPOTHESIS_STATUSES = [
  'considered',
  'supported',
  'against',
  'excluded',
] as const;
export type ClinicalHypothesisStatus = (typeof CLINICAL_HYPOTHESIS_STATUSES)[number];

export const CLINICAL_DISPOSITION_KINDS = [
  'admit',
  'refer',
  'discharge',
  'transfer-out',
] as const;
export type ClinicalDispositionKind = (typeof CLINICAL_DISPOSITION_KINDS)[number];

export const CLINICAL_ENCOUNTER_STATUSES = [
  'active',
  'admitted',
  'referred',
  'discharged',
  'transferred-out',
] as const;
export type ClinicalEncounterStatus = (typeof CLINICAL_ENCOUNTER_STATUSES)[number];

export interface ClinicalHypothesisState {
  hypothesisId: string;
  /** 证据分总和，不是经过校准的概率。 */
  score: number;
  status: ClinicalHypothesisStatus;
  evidenceCount: number;
}

export interface ClinicalInvestigationOrderState {
  orderId: string;
  investigationId: string;
  /** 从 1 开始；复检时增加，决定取 resultsByAttempt 的哪一项。 */
  attempt: number;
  resultId: string;
  orderedAtMinute: number;
  /** orderedAtMinute + durationMinutes + resultDelayMinutes。 */
  readyAtMinute: number;
  status: 'pending' | 'released' | 'cancelled';
  releasedAtMinute?: number;
}

export interface ClinicalConsultationState {
  consultationId: string;
  serviceId: string;
  responseId: string;
  requestedAtMinute: number;
  dueAtMinute: number;
  status: 'pending' | 'responded' | 'cancelled';
  respondedAtMinute?: number;
}

export interface ClinicalDispositionRequestState {
  requestId: string;
  targetId: string;
  requestedAtMinute: number;
  dueAtMinute: number;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  resolvedAtMinute?: number;
  /** 仅 resolved 状态存在；指向内容包中的 outcomeId。 */
  outcomeId?: string;
}

export interface ClinicalEvolutionRuleState {
  status: 'pending' | 'fired' | 'expired';
  /** 相对遭遇开始时间的分钟数，仅在 fired 时存在。 */
  firedAtMinute?: number;
}

export const CLINICAL_EVENT_TYPES = [
  'encounter-started',
  'rotation-advanced',
  'assessment-completed',
  'investigation-ordered',
  'investigation-resulted',
  'hypothesis-updated',
  'consult-requested',
  'consult-responded',
  'intervention-completed',
  'reassessment-completed',
  'evolution-fired',
  'evolution-expired',
  'disposition-requested',
  'disposition-accepted',
  'disposition-rejected',
  'disposition-cancelled',
] as const;
export type ClinicalEventType = (typeof CLINICAL_EVENT_TYPES)[number];

/** 审计日志，和业务状态一起入档；refId 的含义按 type 在架构文档中约定。 */
export interface ClinicalEvent {
  atMinute: number;
  type: ClinicalEventType;
  encounterId?: string;
  refId?: string;
}

export interface ClinicalEncounterState {
  encounterId: string;
  clinicalCaseId: string;
  /** 若由随机病例池的 CaseDefinition 启动，记录其 id 与 variantId。 */
  sourceCaseKey?: { caseId: string; variantId?: string };
  startedAtMinute: number;
  status: ClinicalEncounterStatus;
  /** 医疗/行政归属科室与患者当前所在科室分离，支持“急诊首诊、专科收治”。 */
  ownerDepartmentId: string;
  locationDepartmentId: string;
  suspectedDepartmentIds: string[];
  crossDepartmentTags: string[];
  vitals: Record<string, number>;
  flags: Record<string, boolean>;
  knownFindingIds: string[];
  completedAssessmentIds: string[];
  hypothesisOrder: string[];
  hypotheses: Record<string, ClinicalHypothesisState>;
  orders: ClinicalInvestigationOrderState[];
  consultations: ClinicalConsultationState[];
  dispositions: ClinicalDispositionRequestState[];
  evolutionOrder: string[];
  evolution: Record<string, ClinicalEvolutionRuleState>;
  lastReassessmentAtMinute: number | null;
}

export const CLINICAL_RUN_SCHEMA_VERSION = 1 as const;

/**
 * 放在 GameState.clinical 中跨夜持久化。
 * 时钟以本次游戏开始的模拟分钟计，不读取系统时间；读档后从保存值继续。
 */
export interface ClinicalRunState {
  schemaVersion: typeof CLINICAL_RUN_SCHEMA_VERSION;
  planId: string;
  clockMinute: number;
  /** 生成 encounter/order/consult/disposition id 的单调递增序列。 */
  nextSequence: number;
  /** 主角当前所在的场景计划阶段；推进轮转不会搬动已开始的病人。 */
  rotation: ClinicalRotationState;
  /** v0.4：仅当场景计划绑定 trainingPlanId 时存在，与 rotation 同步推进。 */
  training?: ClinicalTrainingState;
  encounterOrder: string[];
  encounters: Record<string, ClinicalEncounterState>;
  journal: ClinicalEvent[];
}

export interface ClinicalRotationState {
  /** 0 表示 plan.entryDepartmentId；n>=1 表示 rotationDepartmentIds[n - 1]。 */
  stepIndex: number;
  currentDepartmentId: string;
  /** 按到达顺序记录；用于长线和 UI 展示，而不是限制重复访问。 */
  visitedDepartmentIds: string[];
}

export const CLINICAL_TRANSITION_ERROR_CODES = [
  'INVALID_CLINICAL_STATE',
  'UNKNOWN_CASE',
  'UNKNOWN_ASSESSMENT',
  'UNKNOWN_INVESTIGATION',
  'UNKNOWN_RESULT',
  'UNKNOWN_INTERVENTION',
  'UNKNOWN_HYPOTHESIS',
  'UNKNOWN_CONSULT_SERVICE',
  'UNKNOWN_DISPOSITION_TARGET',
  'UNKNOWN_OUTCOME',
  'UNKNOWN_DEPARTMENT',
  'UNKNOWN_SCENE_PLAN',
  'ROTATION_AT_END',
  'ENCOUNTER_NOT_FOUND',
  'ENCOUNTER_CLOSED',
  'ASSESSMENT_ALREADY_COMPLETED',
  'INVESTIGATION_NOT_REPEATABLE',
  'MAX_ORDERS_REACHED',
  'CONSULT_ALREADY_REQUESTED',
  'CONSULT_UNAVAILABLE',
  'DISPOSITION_PENDING',
  'PERMISSION_DENIED',
  'MANDATORY_ESCALATION_REQUIRED',
  'INVALID_TIME',
] as const;
export type ClinicalTransitionErrorCode = (typeof CLINICAL_TRANSITION_ERROR_CODES)[number];
