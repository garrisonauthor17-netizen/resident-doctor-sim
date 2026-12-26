/**
 * 医生工作站的纯数据契约：医嘱/检查/会诊等有状态事务、危急值提醒与待办读模型。
 *
 * 这是独立于 `ClinicalRunState` 的后台事务层，不是正式医学内容，也不直接产生
 * 检验数值、诊断结论或处方建议。定义来自医学审校过的内容包；接口只约束流程与留痕。
 * 当前基线尚未接入 `GameState` / `ContentPack` / UI，桥接方案见 docs/architecture.md。
 */

export const WORKSTATION_SCHEMA_VERSION = 1 as const;

/** 与临床动作配套的医嘱/申请类型；具体可用项由 WorkstationCatalog 定义。 */
export const WORKSTATION_TRANSACTION_TYPES = [
  'medication',
  'general-order',
  'lab',
  'imaging',
  'consult',
  'referral',
  'admission',
  'disposition',
] as const;
export type WorkstationTransactionType = (typeof WORKSTATION_TRANSACTION_TYPES)[number];

/** routine=常规，urgent=紧急；排序与超时由内容定义，不在界面硬编码分钟数。 */
export const WORKSTATION_PRIORITIES = ['routine', 'urgent'] as const;
export type WorkstationPriority = (typeof WORKSTATION_PRIORITIES)[number];

export const WORKSTATION_ORDER_DURATIONS = ['temporary', 'long-term'] as const;
export type WorkstationOrderDuration = (typeof WORKSTATION_ORDER_DURATIONS)[number];

/**
 * 统一事务生命周期。
 *
 * DRAFT/RETURNED → PENDING_REVIEW → PENDING_EXECUTION
 *   → ACTIVE（仅长期医嘱：执行中，跨夜保持）
 *   → PENDING_RESULT（需异步回传的检查/会诊/转诊等）→ RESULTED → COMPLETED
 *   → COMPLETED（临时医嘱或无需回传的申请）
 * 任何未完结状态可按规则 CANCELLED；已回传/已完成不可取消。
 */
export const WORKSTATION_TRANSACTION_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'RETURNED',
  'PENDING_EXECUTION',
  'ACTIVE',
  'PENDING_RESULT',
  'RESULTED',
  'COMPLETED',
  'CANCELLED',
] as const;
export type WorkstationTransactionStatus = (typeof WORKSTATION_TRANSACTION_STATUSES)[number];

export const WORKSTATION_ACTOR_ROLES = [
  'clinician',
  'supervisor',
  'service',
  'system',
] as const;
export type WorkstationActorRole = (typeof WORKSTATION_ACTOR_ROLES)[number];

/**
 * 提交动作的受信任上下文。不是身份认证：桥接层必须从会话/规培权限层构造并传入，
 * UI 不得直接伪造 `role: 'supervisor'` 或 `supervisorReviewRequired`。
 */
export interface WorkstationActor {
  actorId: string;
  role: WorkstationActorRole;
}

/** 工作台草稿的判别联合。ID 字段都必须指向内容包中已声明的条目。 */
export type WorkstationOrderPayload =
  | {
      type: 'medication';
      orderDuration: WorkstationOrderDuration;
      medicationId: string;
      /** 仅正数；单位/途径/频次必须在该药品定义的允许集合内。 */
      dose: number;
      doseUnitId: string;
      routeId: string;
      frequencyId: string;
      /** 自由文本只作为待展示的病历备注；不参与规则求值。 */
      notes?: string;
    }
  | {
      type: 'general-order';
      orderDuration: WorkstationOrderDuration;
      generalOrderId: string;
      notes?: string;
    }
  | {
      type: 'lab' | 'imaging';
      serviceId: string;
      notes?: string;
    }
  | {
      type: 'consult' | 'referral' | 'admission' | 'disposition';
      serviceId: string;
      /** 会诊问题/转诊或收治理由；非空，由主治团队或规培医生填写后提交审阅。 */
      reason: string;
    };

export interface WorkstationSignature {
  /** 内容包定义的签署声明 ID；默认 `submission`，不是法律意义的电子签名。 */
  statementId: string;
  signerId: string;
  signedAtMinute: number;
}

export type WorkstationReviewDecision = 'pending' | 'approved' | 'returned';
export type WorkstationReviewStatus = 'not-required' | 'pending' | 'approved' | 'returned';

export interface WorkstationReviewRecord {
  cycle: number;
  decision: WorkstationReviewDecision;
  submittedAtMinute: number;
  reviewerId?: string;
  decidedAtMinute?: number;
  comment?: string;
}

export interface WorkstationReviewState {
  /** 规则要求或权限层追加的上级审核。一旦要求，之后重提不会自动降级。 */
  required: boolean;
  status: WorkstationReviewStatus;
  records: WorkstationReviewRecord[];
}

export interface WorkstationSafetyAlert {
  ruleId: string;
  severity: 'warning' | 'blocking';
  /** 内容包中的提示文案 ID/短代号；可由审校文案替换，界面不自行生成医学断言。 */
  messageKey: string;
  /** 仅 warning 可确认后继续；blocking 不可覆盖。 */
  requiresOverrideReason: boolean;
}

export interface WorkstationSafetyOverrideRecord {
  ruleIds: string[];
  reason: string;
  by: string;
  atMinute: number;
}

export interface WorkstationSafetySummary {
  alerts: WorkstationSafetyAlert[];
  overrides: WorkstationSafetyOverrideRecord[];
}

export interface WorkstationRevision {
  revision: number;
  editedAtMinute: number;
  actor: WorkstationActor;
  previousPayload: WorkstationOrderPayload;
  previousPriority: WorkstationPriority;
  reason?: string;
}

export type WorkstationAuditAction =
  | 'created'
  | 'draft-updated'
  | 'submitted'
  | 'review-approved'
  | 'review-returned'
  | 'executed'
  | 'activated'
  | 'result-returned'
  | 'completed'
  | 'cancelled';

export interface WorkstationAuditEvent {
  auditId: number;
  atMinute: number;
  actor: WorkstationActor;
  action: WorkstationAuditAction;
  fromStatus?: WorkstationTransactionStatus;
  toStatus?: WorkstationTransactionStatus;
  detail?: string;
}

export interface WorkstationCancellation {
  kind: 'cancel' | 'stop';
  reason: string;
  by: string;
  atMinute: number;
  fromStatus: WorkstationTransactionStatus;
}

export interface WorkstationResult {
  /** 仅证明回传时点已到；具体数值/意见/接收条件留在临床状态或结果适配器。 */
  returnedAtMinute: number;
  resultRef?: string;
  acknowledgedBy?: string;
  acknowledgedAtMinute?: number;
  acknowledgementNote?: string;
}

export interface WorkstationTransaction {
  id: string;
  sequence: number;
  encounterId: string;
  payload: WorkstationOrderPayload;
  priority: WorkstationPriority;
  status: WorkstationTransactionStatus;
  createdAtMinute: number;
  updatedAtMinute: number;
  submittedAtMinute?: number;
  /** 授权后计划执行完成/长期医嘱生效的时刻。 */
  executionDueAtMinute?: number;
  executedAtMinute?: number;
  /** 从执行完成起计算的回传时刻；未回传前保持不变。 */
  resultDueAtMinute?: number;
  resultReturnedAtMinute?: number;
  completedAtMinute?: number;
  /** 长期医嘱计划停止时刻；未设则保持 ACTIVE，直到医生停止。 */
  plannedStopAtMinute?: number;
  cancellation?: WorkstationCancellation;
  signature?: WorkstationSignature;
  review: WorkstationReviewState;
  safety: WorkstationSafetySummary;
  result?: WorkstationResult;
  revisions: WorkstationRevision[];
  audit: WorkstationAuditEvent[];
  /** 可选软引用：已提交后需要修改时，用“停用/取消旧单 + 新草案”保留完整链路。 */
  replacesTransactionId?: string;
}

export const WORKSTATION_CRITICAL_ALERT_KINDS = [
  'critical-result',
  'clinical-deterioration',
] as const;
export type WorkstationCriticalAlertKind = (typeof WORKSTATION_CRITICAL_ALERT_KINDS)[number];

/**
 * 危急值/病情恶化提醒。是否危急只能由临床内核/审校过的结果规则产生，
 * 不能由优先级、颜色或 UI 自行推断；`messageKey` 指向内容包审校文案。
 */
export interface WorkstationCriticalAlert {
  id: string;
  encounterId: string;
  transactionId?: string;
  kind: WorkstationCriticalAlertKind;
  messageKey: string;
  sourceRef?: string;
  raisedAtMinute: number;
  acknowledged?: {
    by: string;
    atMinute: number;
    note?: string;
  };
}

/**
 * 可序列化、可跨夜保存的工作台状态。只含数据，可原样 JSON 往返与确定性重放。
 * 当前为独立状态；尚未并入 GameState / SaveEnvelope。
 */
export interface WorkstationState {
  schemaVersion: typeof WORKSTATION_SCHEMA_VERSION;
  clockMinute: number;
  nextSequence: number;
  nextAuditSequence: number;
  transactions: WorkstationTransaction[];
  criticalAlerts: WorkstationCriticalAlert[];
}

/** 上游临床结果要带入药物安全评估的只读摘要；实际过敏/用药事实由病例与审校提供。 */
export interface WorkstationMedicationContext {
  allergenIds?: string[];
  activeMedicationIds?: string[];
}

export type WorkstationTaskKind =
  | 'draft'
  | 'returned'
  | 'awaiting-review'
  | 'awaiting-execution'
  | 'awaiting-result'
  | 'result-unacknowledged'
  | 'critical-alert';

/** 由状态纯函数派生的待办读模型；不持久化第二份派生态，避免读档后不一致。 */
export interface WorkstationTaskItem {
  id: string;
  kind: WorkstationTaskKind;
  priority: 'routine' | 'urgent' | 'critical';
  encounterId: string;
  transactionId?: string;
  alertId?: string;
  dueAtMinute?: number;
  overdue: boolean;
  messageKey: string;
}

/** 工作台界面消费的投影；正式文案、按钮可用性仍由 UI + 桥接权限层决定。 */
export interface WorkstationReadModel {
  clockMinute: number;
  tasks: WorkstationTaskItem[];
  unacknowledgedCriticalAlertCount: number;
}
