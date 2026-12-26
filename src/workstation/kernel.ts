import type {
  WorkstationCatalog,
  WorkstationGeneralOrderDefinition,
  WorkstationMedicationDefinition,
  WorkstationServiceDefinition,
  WorkstationTimingDefinition,
} from '../content/workstationSchema';
import {
  WORKSTATION_ACTOR_ROLES,
  WORKSTATION_CRITICAL_ALERT_KINDS,
  WORKSTATION_ORDER_DURATIONS,
  WORKSTATION_PRIORITIES,
  WORKSTATION_SCHEMA_VERSION,
  type WorkstationActor,
  type WorkstationAuditAction,
  type WorkstationCriticalAlertKind,
  type WorkstationMedicationContext,
  type WorkstationOrderDuration,
  type WorkstationOrderPayload,
  type WorkstationPriority,
  type WorkstationReadModel,
  type WorkstationRevision,
  type WorkstationSafetyAlert,
  type WorkstationSafetyOverrideRecord,
  type WorkstationState,
  type WorkstationTaskItem,
  type WorkstationTransaction,
  type WorkstationTransactionStatus,
} from '../domain/workstation';

/**
 * 医生工作站“事务层”的参考纯函数内核（v1 基线）。它不生成临床结果、
 * 不判断医学正确性，也不读取系统时钟/RNG/localStorage/React。所有命令显式传入
 * atMinute，并且只能作用于当前 state.clockMinute；未来时刻必须由 advanceWorkstationTime 推演。
 *
 * 后续维护归 ENG（WSCORE）；领域数据与目录契约由 ARCH 维护。
 */

export type WorkstationRuleErrorCode =
  | 'WORKSTATION_INVALID_COMMAND'
  | 'WORKSTATION_NOT_FOUND'
  | 'WORKSTATION_STATE_CONFLICT'
  | 'WORKSTATION_FORBIDDEN'
  | 'WORKSTATION_SELF_REVIEW'
  | 'WORKSTATION_INVALID_TRANSITION'
  | 'WORKSTATION_INVALID_CATALOG'
  | 'WORKSTATION_UNKNOWN_ITEM'
  | 'WORKSTATION_INVALID_DRAFT'
  | 'WORKSTATION_SAFETY_BLOCKED'
  | 'WORKSTATION_SAFETY_ACK_REQUIRED'
  | 'WORKSTATION_INVALID_ALERT'
  | 'WORKSTATION_CORRUPT_STATE';

export class WorkstationRuleError extends Error {
  readonly code: WorkstationRuleErrorCode;

  constructor(code: WorkstationRuleErrorCode, message: string) {
    super(message);
    this.name = 'WorkstationRuleError';
    this.code = code;
  }
}

export interface CreateWorkstationDraftInput {
  atMinute: number;
  actor: WorkstationActor;
  encounterId: string;
  payload: WorkstationOrderPayload;
  priority: WorkstationPriority;
  /** 仅软引用：建议指向同一 encounter 下已取消/待替代的旧单。 */
  replacesTransactionId?: string;
}

export interface UpdateWorkstationDraftInput {
  atMinute: number;
  actor: WorkstationActor;
  transactionId: string;
  payload: WorkstationOrderPayload;
  priority: WorkstationPriority;
  reason?: string;
}

export interface WorkstationSafetyOverrideInput {
  acknowledgedRuleIds: string[];
  reason: string;
}

export interface SubmitWorkstationTransactionInput {
  atMinute: number;
  actor: WorkstationActor;
  transactionId: string;
  /** 权限/规培桥接层附加的“需上级审核”；只能收紧，不能覆盖目录级要求。 */
  supervisorReviewRequired?: boolean;
  signatureStatementId?: string;
  medicationContext?: WorkstationMedicationContext;
  /** 仅对本次触发的 warning 规则确认；blocking 始终不可覆盖。 */
  safetyOverride?: WorkstationSafetyOverrideInput;
}

export interface ReviewWorkstationTransactionInput {
  atMinute: number;
  actor: WorkstationActor;
  transactionId: string;
  decision: 'approve' | 'return';
  comment?: string;
}

export interface CancelWorkstationTransactionInput {
  atMinute: number;
  actor: WorkstationActor;
  transactionId: string;
  reason: string;
}

export interface AcknowledgeWorkstationResultInput {
  atMinute: number;
  actor: WorkstationActor;
  transactionId: string;
  note?: string;
}

export interface RaiseWorkstationCriticalAlertInput {
  atMinute: number;
  actor: WorkstationActor;
  alertId: string;
  encounterId: string;
  transactionId?: string;
  kind: WorkstationCriticalAlertKind;
  /** 审校文案键/短代号；内核不生成医学提示语。 */
  messageKey: string;
  sourceRef?: string;
}

export interface AcknowledgeWorkstationCriticalAlertInput {
  atMinute: number;
  actor: WorkstationActor;
  alertId: string;
  note?: string;
}

type AnyWorkstationDefinition =
  | WorkstationMedicationDefinition
  | WorkstationGeneralOrderDefinition
  | WorkstationServiceDefinition;

const SYSTEM_ACTOR: WorkstationActor = { actorId: 'workstation:time', role: 'system' };
const CANCELLABLE_STATUSES: readonly WorkstationTransactionStatus[] = [
  'DRAFT',
  'PENDING_REVIEW',
  'RETURNED',
  'PENDING_EXECUTION',
  'ACTIVE',
  'PENDING_RESULT',
];

function fail(code: WorkstationRuleErrorCode, message: string): never {
  throw new WorkstationRuleError(code, message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireNonNegativeInteger(value: unknown, label: string, code: WorkstationRuleErrorCode): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    fail(code, `${label} 必须是非负整数。`);
  }
  return value;
}

function requireText(value: unknown, label: string, code: WorkstationRuleErrorCode): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    fail(code, `${label} 必须是非空字符串。`);
  }
  return value.trim();
}

function optionalText(value: unknown, label: string, code: WorkstationRuleErrorCode): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') fail(code, `${label} 必须是字符串。`);
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
}

function assertNow(state: WorkstationState, atMinute: number): void {
  requireNonNegativeInteger(atMinute, 'atMinute', 'WORKSTATION_INVALID_COMMAND');
  if (atMinute !== state.clockMinute) {
    fail(
      'WORKSTATION_STATE_CONFLICT',
      `命令时间 ${atMinute} 必须等于工作台当前时钟 ${state.clockMinute}；未来时刻请先调用 advanceWorkstationTime。`,
    );
  }
}

function normalizeActor(value: unknown): WorkstationActor {
  if (!isRecord(value) || typeof value.actorId !== 'string' || !(WORKSTATION_ACTOR_ROLES as readonly unknown[]).includes(value.role)) {
    fail('WORKSTATION_INVALID_COMMAND', 'actor 必须包含非空 actorId 与合法 role。');
  }
  const actorId = requireText(value.actorId, 'actor.actorId', 'WORKSTATION_INVALID_COMMAND');
  return { actorId, role: value.role as WorkstationActor['role'] };
}

function requireClinician(actor: WorkstationActor): void {
  if (actor.role !== 'clinician' && actor.role !== 'supervisor') {
    fail('WORKSTATION_FORBIDDEN', `角色 ${actor.role} 不能执行该临床工作台命令。`);
  }
}

function assertPriority(value: unknown): asserts value is WorkstationPriority {
  if (!(WORKSTATION_PRIORITIES as readonly unknown[]).includes(value)) {
    fail('WORKSTATION_INVALID_DRAFT', 'priority 必须是 routine 或 urgent。');
  }
}

function assertOrderDuration(value: unknown): asserts value is WorkstationOrderDuration {
  if (!(WORKSTATION_ORDER_DURATIONS as readonly unknown[]).includes(value)) {
    fail('WORKSTATION_INVALID_DRAFT', 'orderDuration 必须是 temporary 或 long-term。');
  }
}

function cloneState(state: WorkstationState): WorkstationState {
  return structuredClone(state);
}

function findTransactionIndex(state: WorkstationState, transactionId: unknown): number {
  const id = requireText(transactionId, 'transactionId', 'WORKSTATION_INVALID_COMMAND');
  const index = state.transactions.findIndex((transaction) => transaction.id === id);
  if (index < 0) fail('WORKSTATION_NOT_FOUND', `未找到工作台事务 ${id}。`);
  return index;
}

function appendAudit(
  state: WorkstationState,
  transaction: WorkstationTransaction,
  atMinute: number,
  actor: WorkstationActor,
  action: WorkstationAuditAction,
  fromStatus?: WorkstationTransactionStatus,
  toStatus?: WorkstationTransactionStatus,
  detail?: string,
): void {
  const event: WorkstationTransaction['audit'][number] = {
    auditId: state.nextAuditSequence,
    atMinute,
    actor,
    action,
  };
  if (fromStatus !== undefined) event.fromStatus = fromStatus;
  if (toStatus !== undefined) event.toStatus = toStatus;
  if (detail !== undefined) event.detail = detail;
  state.nextAuditSequence += 1;
  transaction.audit.push(event);
}

function clearDraftLifecycle(transaction: WorkstationTransaction): void {
  delete transaction.submittedAtMinute;
  delete transaction.executionDueAtMinute;
  delete transaction.executedAtMinute;
  delete transaction.resultDueAtMinute;
  delete transaction.resultReturnedAtMinute;
  delete transaction.completedAtMinute;
  delete transaction.plannedStopAtMinute;
  delete transaction.cancellation;
  delete transaction.signature;
  delete transaction.result;
}

function isServiceDefinition(definition: AnyWorkstationDefinition): definition is WorkstationServiceDefinition {
  return 'type' in definition;
}

function findMedication(catalog: WorkstationCatalog, id: string): WorkstationMedicationDefinition {
  const definition = catalog.medications.find((item) => item.id === id);
  if (!definition) fail('WORKSTATION_UNKNOWN_ITEM', `未知药品条目 ${id}。`);
  return definition;
}

function findGeneralOrder(catalog: WorkstationCatalog, id: string): WorkstationGeneralOrderDefinition {
  const definition = catalog.generalOrders.find((item) => item.id === id);
  if (!definition) fail('WORKSTATION_UNKNOWN_ITEM', `未知通用医嘱条目 ${id}。`);
  return definition;
}

function findService(catalog: WorkstationCatalog, id: string): WorkstationServiceDefinition {
  const definition = catalog.services.find((item) => item.id === id);
  if (!definition) fail('WORKSTATION_UNKNOWN_ITEM', `未知工作台服务条目 ${id}。`);
  return definition;
}

function assertReviewRequirement(definition: AnyWorkstationDefinition): void {
  if (definition.reviewRequirement !== 'none' && definition.reviewRequirement !== 'supervisor') {
    fail('WORKSTATION_INVALID_CATALOG', `条目 ${definition.id} 的 reviewRequirement 非法。`);
  }
}

function readTiming(definition: AnyWorkstationDefinition, priority: WorkstationPriority): WorkstationTimingDefinition {
  assertReviewRequirement(definition);
  const timing = definition.timingByPriority?.[priority];
  if (!timing) fail('WORKSTATION_INVALID_CATALOG', `条目 ${definition.id} 缺少 ${priority} 时间配置。`);
  const normalized: WorkstationTimingDefinition = {
    executionDelayMinutes: requireNonNegativeInteger(
      timing.executionDelayMinutes,
      `${definition.id}.${priority}.executionDelayMinutes`,
      'WORKSTATION_INVALID_CATALOG',
    ),
  };
  if (timing.resultDelayMinutes !== undefined) {
    normalized.resultDelayMinutes = requireNonNegativeInteger(
      timing.resultDelayMinutes,
      `${definition.id}.${priority}.resultDelayMinutes`,
      'WORKSTATION_INVALID_CATALOG',
    );
  }
  if (timing.activeDurationMinutes !== undefined) {
    normalized.activeDurationMinutes = requireNonNegativeInteger(
      timing.activeDurationMinutes,
      `${definition.id}.${priority}.activeDurationMinutes`,
      'WORKSTATION_INVALID_CATALOG',
    );
  }
  if (isServiceDefinition(definition) && definition.resultMode === 'required' && normalized.resultDelayMinutes === undefined) {
    fail('WORKSTATION_INVALID_CATALOG', `需回传条目 ${definition.id} 缺少 ${priority}.resultDelayMinutes。`);
  }
  return normalized;
}

function validateVocabulary(catalog: WorkstationCatalog, kind: 'doseUnits' | 'routes' | 'frequencies', id: string): string {
  const vocabulary = catalog.vocabularies?.[kind];
  if (!Array.isArray(vocabulary) || !vocabulary.some((item) => item.id === id)) {
    fail('WORKSTATION_UNKNOWN_ITEM', `未知的 ${kind} 条目 ${id}。`);
  }
  return id;
}

/**
 * 校验草稿字段引用与结构。错误信息只含字段名/ID，不把自由文本或患者隐私写进日志。
 * 成功返回对应目录定义与优先级时间盒（供提交使用）。
 */
function validateDraft(
  catalog: WorkstationCatalog,
  payload: unknown,
  priority: WorkstationPriority,
): { definition: AnyWorkstationDefinition; timing: WorkstationTimingDefinition } {
  assertPriority(priority);
  if (!isRecord(payload)) fail('WORKSTATION_INVALID_DRAFT', 'payload 必须是对象。');
  const value = payload as unknown as WorkstationOrderPayload;
  const kind = (value as { type?: unknown }).type;
  if (kind === 'medication') {
    const draft = value as Extract<WorkstationOrderPayload, { type: 'medication' }>;
    assertOrderDuration(draft.orderDuration);
    const definition = findMedication(catalog, requireText(draft.medicationId, 'medicationId', 'WORKSTATION_INVALID_DRAFT'));
    if (typeof draft.dose !== 'number' || !Number.isFinite(draft.dose) || draft.dose <= 0) {
      fail('WORKSTATION_INVALID_DRAFT', 'dose 必须是有限正数。');
    }
    const doseUnitId = requireText(draft.doseUnitId, 'doseUnitId', 'WORKSTATION_INVALID_DRAFT');
    const routeId = requireText(draft.routeId, 'routeId', 'WORKSTATION_INVALID_DRAFT');
    const frequencyId = requireText(draft.frequencyId, 'frequencyId', 'WORKSTATION_INVALID_DRAFT');
    validateVocabulary(catalog, 'doseUnits', doseUnitId);
    validateVocabulary(catalog, 'routes', routeId);
    validateVocabulary(catalog, 'frequencies', frequencyId);
    if (!definition.allowedDoseUnitIds.includes(doseUnitId)) {
      fail('WORKSTATION_INVALID_DRAFT', `条目 ${definition.id} 不允许剂量单位 ${doseUnitId}。`);
    }
    if (!definition.allowedRouteIds.includes(routeId)) {
      fail('WORKSTATION_INVALID_DRAFT', `条目 ${definition.id} 不允许途径 ${routeId}。`);
    }
    if (!definition.allowedFrequencyIds.includes(frequencyId)) {
      fail('WORKSTATION_INVALID_DRAFT', `条目 ${definition.id} 不允许频次 ${frequencyId}。`);
    }
    optionalText(draft.notes, 'notes', 'WORKSTATION_INVALID_DRAFT');
    return { definition, timing: readTiming(definition, priority) };
  }
  if (kind === 'general-order') {
    const draft = value as Extract<WorkstationOrderPayload, { type: 'general-order' }>;
    assertOrderDuration(draft.orderDuration);
    const definition = findGeneralOrder(catalog, requireText(draft.generalOrderId, 'generalOrderId', 'WORKSTATION_INVALID_DRAFT'));
    optionalText(draft.notes, 'notes', 'WORKSTATION_INVALID_DRAFT');
    return { definition, timing: readTiming(definition, priority) };
  }
  if (kind === 'lab' || kind === 'imaging') {
    const draft = value as Extract<WorkstationOrderPayload, { type: 'lab' | 'imaging' }>;
    const definition = findService(catalog, requireText(draft.serviceId, 'serviceId', 'WORKSTATION_INVALID_DRAFT'));
    if (definition.type !== kind) {
      fail('WORKSTATION_INVALID_DRAFT', `服务条目 ${definition.id} 的类型是 ${definition.type}，不能作为 ${kind} 提交。`);
    }
    optionalText(draft.notes, 'notes', 'WORKSTATION_INVALID_DRAFT');
    return { definition, timing: readTiming(definition, priority) };
  }
  if (kind === 'consult' || kind === 'referral' || kind === 'admission' || kind === 'disposition') {
    const draft = value as Extract<WorkstationOrderPayload, { type: 'consult' | 'referral' | 'admission' | 'disposition' }>;
    const definition = findService(catalog, requireText(draft.serviceId, 'serviceId', 'WORKSTATION_INVALID_DRAFT'));
    if (definition.type !== kind) {
      fail('WORKSTATION_INVALID_DRAFT', `服务条目 ${definition.id} 的类型是 ${definition.type}，不能作为 ${kind} 提交。`);
    }
    requireText(draft.reason, 'reason', 'WORKSTATION_INVALID_DRAFT');
    return { definition, timing: readTiming(definition, priority) };
  }
  fail('WORKSTATION_INVALID_DRAFT', '未知的工作台草稿类型。');
}

export function createWorkstationState(initialClockMinute = 0): WorkstationState {
  return {
    schemaVersion: WORKSTATION_SCHEMA_VERSION,
    clockMinute: requireNonNegativeInteger(initialClockMinute, 'initialClockMinute', 'WORKSTATION_INVALID_COMMAND'),
    nextSequence: 1,
    nextAuditSequence: 1,
    transactions: [],
    criticalAlerts: [],
  };
}

/** 确定性事务 ID；便于回放和 UI 在提交前定位下一条记录。 */
export function workstationTransactionId(sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) fail('WORKSTATION_INVALID_COMMAND', 'sequence 必须是正整数。');
  return `ws-${String(sequence).padStart(4, '0')}`;
}

/**
 * 以确定顺序评估 V1 用药安全规则。实际规则内容必须来自审校后的目录；
 * 这里只做占位规则语言的机械匹配，不解释临床意义。
 */
export function evaluateMedicationSafety(
  catalog: WorkstationCatalog,
  payload: WorkstationOrderPayload,
  context: WorkstationMedicationContext = {},
): WorkstationSafetyAlert[] {
  if (!isRecord(payload) || payload.type !== 'medication') return [];
  const draft = payload as Extract<WorkstationOrderPayload, { type: 'medication' }>;
  const allergens = new Set(Array.isArray(context.allergenIds) ? context.allergenIds : []);
  const active = new Set(Array.isArray(context.activeMedicationIds) ? context.activeMedicationIds : []);
  const alerts: WorkstationSafetyAlert[] = [];
  for (const rule of catalog.safetyRules) {
    let matched = false;
    if (rule.kind === 'allergy') {
      matched =
        Array.isArray(rule.medicationIds) &&
        rule.medicationIds.includes(draft.medicationId) &&
        Array.isArray(rule.allergenIds) &&
        rule.allergenIds.some((id) => allergens.has(id));
    } else if (rule.kind === 'interaction') {
      matched =
        (rule.medicationIdA === draft.medicationId && active.has(rule.medicationIdB)) ||
        (rule.medicationIdB === draft.medicationId && active.has(rule.medicationIdA));
    } else if (rule.kind === 'dose-range') {
      const belowMin = rule.minDose !== undefined && draft.dose < rule.minDose;
      const aboveMax = rule.maxDose !== undefined && draft.dose > rule.maxDose;
      matched =
        rule.medicationId === draft.medicationId &&
        rule.doseUnitId === draft.doseUnitId &&
        (rule.routeId === undefined || rule.routeId === draft.routeId) &&
        (belowMin || aboveMax);
    }
    if (matched) {
      alerts.push({
        ruleId: rule.id,
        severity: rule.severity,
        messageKey: rule.messageKey,
        requiresOverrideReason: rule.severity === 'warning',
      });
    }
  }
  return alerts;
}

export function createWorkstationDraft(state: WorkstationState, catalog: WorkstationCatalog, input: CreateWorkstationDraftInput): WorkstationState {
  const actor = normalizeActor(input.actor);
  requireClinician(actor);
  assertNow(state, input.atMinute);
  const encounterId = requireText(input.encounterId, 'encounterId', 'WORKSTATION_INVALID_DRAFT');
  validateDraft(catalog, input.payload, input.priority);
  let replacesTransactionId: string | undefined;
  if (input.replacesTransactionId !== undefined) {
    replacesTransactionId = requireText(input.replacesTransactionId, 'replacesTransactionId', 'WORKSTATION_INVALID_DRAFT');
    const replaced = state.transactions.find((transaction) => transaction.id === replacesTransactionId);
    if (!replaced || replaced.encounterId !== encounterId) {
      fail('WORKSTATION_INVALID_DRAFT', 'replacesTransactionId 必须指向同一 encounter 下已存在的事务。');
    }
  }

  const next = cloneState(state);
  const sequence = next.nextSequence;
  const id = workstationTransactionId(sequence);
  next.nextSequence = sequence + 1;
  const transaction: WorkstationTransaction = {
    id,
    sequence,
    encounterId,
    payload: structuredClone(input.payload),
    priority: input.priority,
    status: 'DRAFT',
    createdAtMinute: input.atMinute,
    updatedAtMinute: input.atMinute,
    review: { required: false, status: 'not-required', records: [] },
    safety: { alerts: [], overrides: [] },
    revisions: [],
    audit: [],
  };
  if (replacesTransactionId !== undefined) transaction.replacesTransactionId = replacesTransactionId;
  appendAudit(next, transaction, input.atMinute, actor, 'created', undefined, 'DRAFT');
  next.transactions.push(transaction);
  return next;
}

export function updateWorkstationDraft(state: WorkstationState, catalog: WorkstationCatalog, input: UpdateWorkstationDraftInput): WorkstationState {
  const actor = normalizeActor(input.actor);
  requireClinician(actor);
  assertNow(state, input.atMinute);
  const index = findTransactionIndex(state, input.transactionId);
  const original = state.transactions[index]!;
  if (original.status !== 'DRAFT' && original.status !== 'RETURNED') {
    fail('WORKSTATION_INVALID_TRANSITION', '只有 DRAFT 或 RETURNED 事务可以修改；已提交/执行的事务须取消并另开替代单以留痕。');
  }
  validateDraft(catalog, input.payload, input.priority);
  if (JSON.stringify(original.payload) === JSON.stringify(input.payload) && original.priority === input.priority) {
    fail('WORKSTATION_INVALID_DRAFT', '草稿修改没有任何字段变化。');
  }
  const reason = optionalText(input.reason, 'reason', 'WORKSTATION_INVALID_COMMAND');
  const next = cloneState(state);
  const transaction = next.transactions[index]!;
  const fromStatus = transaction.status;
  const revision: WorkstationRevision = {
    revision: transaction.revisions.length + 1,
    editedAtMinute: input.atMinute,
    actor,
    previousPayload: transaction.payload,
    previousPriority: transaction.priority,
  };
  if (reason !== undefined) revision.reason = reason;
  transaction.revisions.push(revision);
  transaction.payload = structuredClone(input.payload);
  transaction.priority = input.priority;
  clearDraftLifecycle(transaction);
  transaction.status = 'DRAFT';
  transaction.updatedAtMinute = input.atMinute;
  transaction.safety = { alerts: [], overrides: [] };
  transaction.review.status = transaction.review.required ? 'returned' : 'not-required';
  appendAudit(next, transaction, input.atMinute, actor, 'draft-updated', fromStatus, 'DRAFT', 'draft-revised');
  return next;
}

export function submitWorkstationTransaction(
  state: WorkstationState,
  catalog: WorkstationCatalog,
  input: SubmitWorkstationTransactionInput,
): WorkstationState {
  const actor = normalizeActor(input.actor);
  requireClinician(actor);
  assertNow(state, input.atMinute);
  if (input.supervisorReviewRequired !== undefined && typeof input.supervisorReviewRequired !== 'boolean') {
    fail('WORKSTATION_INVALID_COMMAND', 'supervisorReviewRequired 必须是布尔值。');
  }
  const index = findTransactionIndex(state, input.transactionId);
  const original = state.transactions[index]!;
  if (original.status !== 'DRAFT' && original.status !== 'RETURNED') {
    fail('WORKSTATION_INVALID_TRANSITION', '只有 DRAFT 或 RETURNED 事务可以提交。');
  }
  const { definition, timing } = validateDraft(catalog, original.payload, original.priority);

  let safety: WorkstationTransaction['safety'] = { alerts: [], overrides: [] };
  if (original.payload.type === 'medication') {
    const alerts = evaluateMedicationSafety(catalog, original.payload, input.medicationContext ?? {});
    const blocking = alerts.filter((alert) => alert.severity === 'blocking');
    if (blocking.length > 0) {
      fail('WORKSTATION_SAFETY_BLOCKED', `存在阻断性安全提示：${blocking.map((alert) => alert.ruleId).join(', ')}；修正草稿后才能提交。`);
    }
    const warnings = alerts.filter((alert) => alert.severity === 'warning');
    let overrides: WorkstationSafetyOverrideRecord[] = [];
    if (warnings.length > 0) {
      const override = input.safetyOverride;
      const acknowledged = Array.isArray(override?.acknowledgedRuleIds) ? override.acknowledgedRuleIds : [];
      const reason = typeof override?.reason === 'string' ? override.reason.trim() : '';
      if (reason.length === 0 || warnings.some((alert) => !acknowledged.includes(alert.ruleId))) {
        fail('WORKSTATION_SAFETY_ACK_REQUIRED', `警告性安全提示需要逐项确认并填写理由：${warnings.map((alert) => alert.ruleId).join(', ')}。`);
      }
      overrides = [{ ruleIds: warnings.map((alert) => alert.ruleId), reason, by: actor.actorId, atMinute: input.atMinute }];
    }
    safety = { alerts, overrides };
  }

  let signatureStatementId = 'submission';
  if (input.signatureStatementId !== undefined) {
    if (typeof input.signatureStatementId !== 'string' || input.signatureStatementId.trim().length === 0) {
      fail('WORKSTATION_INVALID_COMMAND', 'signatureStatementId 必须是非空字符串。');
    }
    signatureStatementId = input.signatureStatementId.trim();
  }

  const next = cloneState(state);
  const transaction = next.transactions[index]!;
  const fromStatus = transaction.status;
  delete transaction.executionDueAtMinute;
  delete transaction.executedAtMinute;
  delete transaction.resultDueAtMinute;
  delete transaction.resultReturnedAtMinute;
  delete transaction.completedAtMinute;
  delete transaction.plannedStopAtMinute;
  delete transaction.result;
  delete transaction.cancellation;
  transaction.safety = safety;
  transaction.signature = { statementId: signatureStatementId, signerId: actor.actorId, signedAtMinute: input.atMinute };
  transaction.submittedAtMinute = input.atMinute;
  transaction.updatedAtMinute = input.atMinute;
  const required = transaction.review.required || definition.reviewRequirement === 'supervisor' || input.supervisorReviewRequired === true;
  transaction.review.required = required;
  if (required) {
    transaction.status = 'PENDING_REVIEW';
    transaction.review.status = 'pending';
    transaction.review.records.push({
      cycle: transaction.review.records.length + 1,
      decision: 'pending',
      submittedAtMinute: input.atMinute,
    });
    appendAudit(next, transaction, input.atMinute, actor, 'submitted', fromStatus, 'PENDING_REVIEW', 'supervisor-review-required');
  } else {
    transaction.status = 'PENDING_EXECUTION';
    transaction.review.status = 'not-required';
    transaction.executionDueAtMinute = input.atMinute + timing.executionDelayMinutes;
    appendAudit(next, transaction, input.atMinute, actor, 'submitted', fromStatus, 'PENDING_EXECUTION', 'authorized-for-execution');
  }
  return next;
}

export function reviewWorkstationTransaction(
  state: WorkstationState,
  catalog: WorkstationCatalog,
  input: ReviewWorkstationTransactionInput,
): WorkstationState {
  const actor = normalizeActor(input.actor);
  if (actor.role !== 'supervisor') {
    fail('WORKSTATION_FORBIDDEN', '只有 supervisor 角色可以审核事务。');
  }
  assertNow(state, input.atMinute);
  if (input.decision !== 'approve' && input.decision !== 'return') {
    fail('WORKSTATION_INVALID_COMMAND', 'decision 必须是 approve 或 return。');
  }
  const comment = optionalText(input.comment, 'comment', 'WORKSTATION_INVALID_COMMAND');
  const index = findTransactionIndex(state, input.transactionId);
  const original = state.transactions[index]!;
  if (original.status !== 'PENDING_REVIEW') {
    fail('WORKSTATION_INVALID_TRANSITION', '只有 PENDING_REVIEW 事务可以审核。');
  }
  if (!original.signature) fail('WORKSTATION_CORRUPT_STATE', '待审核事务缺少签名记录。');
  if (original.signature.signerId === actor.actorId) {
    fail('WORKSTATION_SELF_REVIEW', '提交人不能审核自己的事务。');
  }
  const { timing } = validateDraft(catalog, original.payload, original.priority);
  const next = cloneState(state);
  const transaction = next.transactions[index]!;
  const record = transaction.review.records[transaction.review.records.length - 1];
  if (!record || record.decision !== 'pending') fail('WORKSTATION_CORRUPT_STATE', '待审核事务缺少本轮 pending 审核记录。');
  record.decision = input.decision === 'approve' ? 'approved' : 'returned';
  record.reviewerId = actor.actorId;
  record.decidedAtMinute = input.atMinute;
  if (comment !== undefined) record.comment = comment;
  transaction.updatedAtMinute = input.atMinute;
  if (input.decision === 'approve') {
    transaction.review.status = 'approved';
    transaction.status = 'PENDING_EXECUTION';
    transaction.executionDueAtMinute = input.atMinute + timing.executionDelayMinutes;
    appendAudit(next, transaction, input.atMinute, actor, 'review-approved', 'PENDING_REVIEW', 'PENDING_EXECUTION', 'supervisor-approved');
  } else {
    transaction.review.status = 'returned';
    transaction.status = 'RETURNED';
    delete transaction.executionDueAtMinute;
    appendAudit(next, transaction, input.atMinute, actor, 'review-returned', 'PENDING_REVIEW', 'RETURNED', 'supervisor-returned');
  }
  return next;
}

export function cancelWorkstationTransaction(
  state: WorkstationState,
  input: CancelWorkstationTransactionInput,
): WorkstationState {
  const actor = normalizeActor(input.actor);
  requireClinician(actor);
  assertNow(state, input.atMinute);
  const reason = requireText(input.reason, 'reason', 'WORKSTATION_INVALID_COMMAND');
  const index = findTransactionIndex(state, input.transactionId);
  const original = state.transactions[index]!;
  if (!CANCELLABLE_STATUSES.includes(original.status)) {
    fail('WORKSTATION_INVALID_TRANSITION', `状态 ${original.status} 不可取消或停止。`);
  }
  const next = cloneState(state);
  const transaction = next.transactions[index]!;
  const fromStatus = transaction.status;
  const kind = fromStatus === 'ACTIVE' ? 'stop' : 'cancel';
  transaction.status = 'CANCELLED';
  transaction.updatedAtMinute = input.atMinute;
  transaction.cancellation = { kind, reason, by: actor.actorId, atMinute: input.atMinute, fromStatus };
  appendAudit(next, transaction, input.atMinute, actor, 'cancelled', fromStatus, 'CANCELLED', kind === 'stop' ? 'long-term-order-stopped' : 'cancelled');
  return next;
}

/**
 * 把时钟推进到 toMinute（可跨夜），按 (到期时刻, 事件次序, 事务序号) 依序处理所有到期事件。
 * 事件次序：执行(0) → 长期医嘱自然完成(1) → 回传(2)。同一分钟新产生的到期事件在下一轮循环处理，
 * 因此零延迟回传/零时长长期医嘱仍会在同一分钟完成，不依赖调用方额外推进。
 */
export function advanceWorkstationTime(
  state: WorkstationState,
  catalog: WorkstationCatalog,
  toMinute: number,
): WorkstationState {
  requireNonNegativeInteger(toMinute, 'toMinute', 'WORKSTATION_INVALID_COMMAND');
  if (toMinute < state.clockMinute) {
    fail('WORKSTATION_INVALID_COMMAND', `不能把工作台时钟从 ${state.clockMinute} 回拨到 ${toMinute}。`);
  }
  if (toMinute === state.clockMinute) return state;
  const floor = state.clockMinute;
  const next = cloneState(state);

  while (true) {
    let best: { atMinute: number; rank: number; sequence: number; index: number; event: 'execute' | 'complete-active' | 'result' } | undefined;
    for (let index = 0; index < next.transactions.length; index += 1) {
      const transaction = next.transactions[index]!;
      const events: Array<{ atMinute: number | undefined; rank: number; event: 'execute' | 'complete-active' | 'result' }> = [];
      if (transaction.status === 'PENDING_EXECUTION') {
        events.push({ atMinute: transaction.executionDueAtMinute, rank: 0, event: 'execute' });
      } else if (transaction.status === 'ACTIVE' && transaction.plannedStopAtMinute !== undefined) {
        events.push({ atMinute: transaction.plannedStopAtMinute, rank: 1, event: 'complete-active' });
      } else if (transaction.status === 'PENDING_RESULT') {
        events.push({ atMinute: transaction.resultDueAtMinute, rank: 2, event: 'result' });
      }
      for (const candidate of events) {
        if (candidate.atMinute === undefined) {
          fail('WORKSTATION_CORRUPT_STATE', `事务 ${transaction.id} 在状态 ${transaction.status} 缺少到期时刻。`);
        }
        if (!Number.isInteger(candidate.atMinute) || candidate.atMinute < floor) {
          fail('WORKSTATION_CORRUPT_STATE', `事务 ${transaction.id} 的到期时刻 ${candidate.atMinute} 非法或早于当前时钟。`);
        }
        if (candidate.atMinute > toMinute) continue;
        if (
          best === undefined ||
          candidate.atMinute < best.atMinute ||
          (candidate.atMinute === best.atMinute && candidate.rank < best.rank) ||
          (candidate.atMinute === best.atMinute && candidate.rank === best.rank && transaction.sequence < best.sequence)
        ) {
          best = { atMinute: candidate.atMinute, rank: candidate.rank, sequence: transaction.sequence, index, event: candidate.event };
        }
      }
    }
    if (best === undefined) break;
    const transaction = next.transactions[best.index]!;
    const now = best.atMinute;
    if (best.event === 'execute') {
      const { definition, timing } = validateDraft(catalog, transaction.payload, transaction.priority);
      const fromStatus = transaction.status;
      transaction.executedAtMinute = now;
      transaction.updatedAtMinute = now;
      if (transaction.payload.type === 'medication' || transaction.payload.type === 'general-order') {
        const duration = transaction.payload.orderDuration;
        if (duration === 'long-term') {
          transaction.status = 'ACTIVE';
          if (timing.activeDurationMinutes !== undefined) transaction.plannedStopAtMinute = now + timing.activeDurationMinutes;
          appendAudit(next, transaction, now, SYSTEM_ACTOR, 'activated', fromStatus, 'ACTIVE', 'long-term-order-activated');
        } else {
          transaction.status = 'COMPLETED';
          transaction.completedAtMinute = now;
          appendAudit(next, transaction, now, SYSTEM_ACTOR, 'completed', fromStatus, 'COMPLETED', 'execution-completed');
        }
      } else if (definition && isServiceDefinition(definition) && definition.resultMode === 'required') {
        const delay = timing.resultDelayMinutes;
        if (delay === undefined) fail('WORKSTATION_INVALID_CATALOG', `需回传条目 ${definition.id} 缺少 resultDelayMinutes。`);
        transaction.status = 'PENDING_RESULT';
        transaction.resultDueAtMinute = now + delay;
        appendAudit(next, transaction, now, SYSTEM_ACTOR, 'executed', fromStatus, 'PENDING_RESULT', 'awaiting-return');
      } else {
        transaction.status = 'COMPLETED';
        transaction.completedAtMinute = now;
        appendAudit(next, transaction, now, SYSTEM_ACTOR, 'completed', fromStatus, 'COMPLETED', 'execution-completed');
      }
    } else if (best.event === 'complete-active') {
      const fromStatus = transaction.status;
      transaction.status = 'COMPLETED';
      transaction.completedAtMinute = now;
      transaction.updatedAtMinute = now;
      appendAudit(next, transaction, now, SYSTEM_ACTOR, 'completed', fromStatus, 'COMPLETED', 'active-course-completed');
    } else {
      const fromStatus = transaction.status;
      transaction.status = 'RESULTED';
      transaction.resultReturnedAtMinute = now;
      transaction.result = { returnedAtMinute: now };
      transaction.updatedAtMinute = now;
      appendAudit(next, transaction, now, SYSTEM_ACTOR, 'result-returned', fromStatus, 'RESULTED', 'return-window-reached');
    }
  }
  next.clockMinute = toMinute;
  return next;
}

export function acknowledgeWorkstationResult(
  state: WorkstationState,
  input: AcknowledgeWorkstationResultInput,
): WorkstationState {
  const actor = normalizeActor(input.actor);
  requireClinician(actor);
  assertNow(state, input.atMinute);
  const note = optionalText(input.note, 'note', 'WORKSTATION_INVALID_COMMAND');
  const index = findTransactionIndex(state, input.transactionId);
  const original = state.transactions[index]!;
  if (original.status !== 'RESULTED' || !original.result) {
    fail('WORKSTATION_INVALID_TRANSITION', '只有 RESULTED 且已有回传标记的事务可以确认结果。');
  }
  const next = cloneState(state);
  const transaction = next.transactions[index]!;
  transaction.status = 'COMPLETED';
  transaction.completedAtMinute = input.atMinute;
  transaction.updatedAtMinute = input.atMinute;
  if (transaction.result) {
    transaction.result.acknowledgedBy = actor.actorId;
    transaction.result.acknowledgedAtMinute = input.atMinute;
    if (note !== undefined) transaction.result.acknowledgementNote = note;
  }
  appendAudit(next, transaction, input.atMinute, actor, 'completed', 'RESULTED', 'COMPLETED', 'result-acknowledged');
  return next;
}

export function raiseWorkstationCriticalAlert(state: WorkstationState, input: RaiseWorkstationCriticalAlertInput): WorkstationState {
  const actor = normalizeActor(input.actor);
  if (actor.role !== 'system' && actor.role !== 'service') {
    fail('WORKSTATION_FORBIDDEN', '危急值/恶化提醒只能由 clinical kernel 或 service/system 适配器触发。');
  }
  assertNow(state, input.atMinute);
  const alertId = requireText(input.alertId, 'alertId', 'WORKSTATION_INVALID_COMMAND');
  if (state.criticalAlerts.some((alert) => alert.id === alertId)) {
    fail('WORKSTATION_INVALID_ALERT', `危急值提醒 ${alertId} 已存在。`);
  }
  const encounterId = requireText(input.encounterId, 'encounterId', 'WORKSTATION_INVALID_ALERT');
  if (!(WORKSTATION_CRITICAL_ALERT_KINDS as readonly unknown[]).includes(input.kind)) {
    fail('WORKSTATION_INVALID_ALERT', '危急值提醒 kind 非法。');
  }
  const messageKey = requireText(input.messageKey, 'messageKey', 'WORKSTATION_INVALID_ALERT');
  let transactionId: string | undefined;
  if (input.transactionId !== undefined) {
    transactionId = requireText(input.transactionId, 'transactionId', 'WORKSTATION_INVALID_ALERT');
    const transaction = state.transactions.find((item) => item.id === transactionId);
    if (!transaction || transaction.encounterId !== encounterId) {
      fail('WORKSTATION_INVALID_ALERT', '危急值提醒的 transactionId 必须指向同一 encounter 的已有事务。');
    }
  }
  let sourceRef: string | undefined;
  if (input.sourceRef !== undefined) sourceRef = requireText(input.sourceRef, 'sourceRef', 'WORKSTATION_INVALID_ALERT');
  const next = cloneState(state);
  const alert = {
    id: alertId,
    encounterId,
    kind: input.kind,
    messageKey,
    raisedAtMinute: input.atMinute,
  } as WorkstationState['criticalAlerts'][number];
  if (transactionId !== undefined) alert.transactionId = transactionId;
  if (sourceRef !== undefined) alert.sourceRef = sourceRef;
  next.criticalAlerts.push(alert);
  return next;
}

export function acknowledgeWorkstationCriticalAlert(
  state: WorkstationState,
  input: AcknowledgeWorkstationCriticalAlertInput,
): WorkstationState {
  const actor = normalizeActor(input.actor);
  requireClinician(actor);
  assertNow(state, input.atMinute);
  const alertId = requireText(input.alertId, 'alertId', 'WORKSTATION_INVALID_COMMAND');
  const note = optionalText(input.note, 'note', 'WORKSTATION_INVALID_COMMAND');
  const original = state.criticalAlerts.find((alert) => alert.id === alertId);
  if (!original) fail('WORKSTATION_NOT_FOUND', `未找到危急值提醒 ${alertId}。`);
  if (original.acknowledged) fail('WORKSTATION_INVALID_ALERT', `危急值提醒 ${alertId} 已确认，不能重复确认。`);
  const next = cloneState(state);
  const alert = next.criticalAlerts.find((item) => item.id === alertId);
  if (!alert) fail('WORKSTATION_CORRUPT_STATE', `克隆后丢失危急值提醒 ${alertId}。`);
  alert.acknowledged = { by: actor.actorId, atMinute: input.atMinute };
  if (note !== undefined) alert.acknowledged.note = note;
  return next;
}

function compareTaskIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * 从当前状态派生待办列表（不修改 state）：草稿、退回、待审核、待执行、待回传、
 * 已回传未确认与未确认危急值提醒。排序：critical > urgent > routine，再按到期时刻、ID。
 */
export function getWorkstationTasks(state: WorkstationState): WorkstationTaskItem[] {
  const tasks: WorkstationTaskItem[] = [];
  const addTransactionTask = (
    transaction: WorkstationTransaction,
    kind: WorkstationTaskItem['kind'],
    dueAtMinute?: number,
  ): void => {
    const task: WorkstationTaskItem = {
      id: `${transaction.id}:${kind}`,
      kind,
      priority: transaction.priority,
      encounterId: transaction.encounterId,
      transactionId: transaction.id,
      overdue: dueAtMinute !== undefined && dueAtMinute < state.clockMinute,
      messageKey: `workstation.task.${kind}`,
    };
    if (dueAtMinute !== undefined) task.dueAtMinute = dueAtMinute;
    tasks.push(task);
  };
  for (const transaction of state.transactions) {
    switch (transaction.status) {
      case 'DRAFT':
        addTransactionTask(transaction, 'draft');
        break;
      case 'RETURNED':
        addTransactionTask(transaction, 'returned');
        break;
      case 'PENDING_REVIEW':
        addTransactionTask(transaction, 'awaiting-review');
        break;
      case 'PENDING_EXECUTION':
        addTransactionTask(transaction, 'awaiting-execution', transaction.executionDueAtMinute);
        break;
      case 'PENDING_RESULT':
        addTransactionTask(transaction, 'awaiting-result', transaction.resultDueAtMinute);
        break;
      case 'RESULTED':
        addTransactionTask(transaction, 'result-unacknowledged');
        break;
      default:
        break;
    }
  }
  for (const alert of state.criticalAlerts) {
    if (alert.acknowledged) continue;
    const task: WorkstationTaskItem = {
      id: `alert:${alert.id}`,
      kind: 'critical-alert',
      priority: 'critical',
      encounterId: alert.encounterId,
      alertId: alert.id,
      overdue: false,
      messageKey: alert.messageKey,
    };
    if (alert.transactionId !== undefined) task.transactionId = alert.transactionId;
    tasks.push(task);
  }
  const priorityRank = { critical: 0, urgent: 1, routine: 2 } as const;
  tasks.sort((a, b) => {
    const byRank = priorityRank[a.priority] - priorityRank[b.priority];
    if (byRank !== 0) return byRank;
    const byDue = (a.dueAtMinute ?? Number.POSITIVE_INFINITY) - (b.dueAtMinute ?? Number.POSITIVE_INFINITY);
    if (byDue !== 0) return byDue;
    return compareTaskIds(a.id, b.id);
  });
  return tasks;
}

export function getWorkstationReadModel(state: WorkstationState): WorkstationReadModel {
  return {
    clockMinute: state.clockMinute,
    tasks: getWorkstationTasks(state),
    unacknowledgedCriticalAlertCount: state.criticalAlerts.filter((alert) => !alert.acknowledged).length,
  };
}
