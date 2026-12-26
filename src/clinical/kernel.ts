import type {
  ClinicalCatalog,
  ClinicalDispositionTargetDefinition,
  ClinicalEffectDefinition,
  ClinicalEvidenceContribution,
  ClinicalPredicate,
  ClinicalEscalationRuleDefinition,
} from '../content/clinicalSchema';
import type { ComparisonOperator } from '../content/schema';
import {
  CLINICAL_RUN_SCHEMA_VERSION,
  type ClinicalActionKind,
  type ClinicalEncounterState,
  type ClinicalEncounterStatus,
  type ClinicalEvent,
  type ClinicalEventType,
  type ClinicalHypothesisState,
  type ClinicalHypothesisStatus,
  type ClinicalRunState,
  type ClinicalTransitionErrorCode,
} from '../domain/clinical';
import { CLINICAL_TRAINING_STATE_VERSION } from '../domain/training';
import { resolveActiveTrainingContext } from './training';

/**
 * 临床 reference kernel：纯函数、确定性、分钟级。
 * 不读取系统时钟或 Math.random；相同初始状态 + 相同调用序列 = 相同结果。
 * 它仅执行内容包声明的机制，不产生疾病结论、诊断文本或治疗建议。
 */
export class ClinicalTransitionError extends Error {
  readonly code: ClinicalTransitionErrorCode;
  readonly encounterId?: string;
  readonly ruleIds?: string[];

  constructor(
    code: ClinicalTransitionErrorCode,
    message: string,
    options: { encounterId?: string; ruleIds?: string[] } = {},
  ) {
    super(message);
    this.name = 'ClinicalTransitionError';
    this.code = code;
    this.encounterId = options.encounterId;
    this.ruleIds = options.ruleIds;
  }
}

function cloneRun(state: ClinicalRunState): ClinicalRunState {
  return JSON.parse(JSON.stringify(state)) as ClinicalRunState;
}

function fail(
  code: ClinicalTransitionErrorCode,
  message: string,
  encounterId?: string,
): never {
  throw new ClinicalTransitionError(code, message, {
    ...(encounterId !== undefined ? { encounterId } : {}),
  });
}

function eventAt(
  state: ClinicalRunState,
  type: ClinicalEventType,
  encounterId?: string,
  refId?: string,
): void {
  const event: ClinicalEvent = {
    atMinute: state.clockMinute,
    type,
    ...(encounterId !== undefined ? { encounterId } : {}),
    ...(refId !== undefined ? { refId } : {}),
  };
  state.journal.push(event);
}

function nextId(state: ClinicalRunState, prefix: string): string {
  const id = `${prefix}-${state.nextSequence}`;
  state.nextSequence += 1;
  return id;
}

function requireEncounter(
  state: ClinicalRunState,
  encounterId: string,
): ClinicalEncounterState {
  const encounter = state.encounters[encounterId];
  if (!encounter) fail('ENCOUNTER_NOT_FOUND', `遭遇 "${encounterId}" 不存在。`, encounterId);
  return encounter;
}

function requireActive(
  state: ClinicalRunState,
  encounterId: string,
): ClinicalEncounterState {
  const encounter = requireEncounter(state, encounterId);
  if (encounter.status !== 'active') {
    fail('ENCOUNTER_CLOSED', `遭遇 "${encounterId}" 已结束（${encounter.status}）。`, encounterId);
  }
  return encounter;
}

function caseFor(catalog: ClinicalCatalog, encounter: ClinicalEncounterState) {
  const definition = catalog.clinicalCases.find((item) => item.id === encounter.clinicalCaseId);
  if (!definition) fail('UNKNOWN_CASE', `临床病例 "${encounter.clinicalCaseId}" 不存在。`, encounter.encounterId);
  return definition;
}

function hypothesisStatus(
  definition: { supportedAt?: number; againstAt?: number; excludedAt?: number },
  score: number,
): ClinicalHypothesisStatus {
  if (definition.supportedAt !== undefined && score >= definition.supportedAt) return 'supported';
  if (definition.excludedAt !== undefined && score <= definition.excludedAt) return 'excluded';
  if (definition.againstAt !== undefined && score <= definition.againstAt) return 'against';
  return 'considered';
}

function compare(
  left: number,
  operator: ComparisonOperator,
  right: number,
): boolean {
  switch (operator) {
    case 'eq':
      return left === right;
    case 'ne':
      return left !== right;
    case 'lt':
      return left < right;
    case 'lte':
      return left <= right;
    case 'gt':
      return left > right;
    case 'gte':
      return left >= right;
  }
}

/** 对单个遭遇求值；consult 在该遭遇存在已响应的对应服务时为真。 */
export function evaluateClinicalPredicate(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  encounterId: string,
  predicate: ClinicalPredicate,
): boolean {
  const encounter = requireEncounter(state, encounterId);
  switch (predicate.type) {
    case 'all':
      return predicate.conditions.every((child) =>
        evaluateClinicalPredicate(state, catalog, encounterId, child),
      );
    case 'any':
      return predicate.conditions.some((child) =>
        evaluateClinicalPredicate(state, catalog, encounterId, child),
      );
    case 'not':
      return !evaluateClinicalPredicate(state, catalog, encounterId, predicate.condition);
    case 'flag':
      return (encounter.flags[predicate.flagId] ?? false) === (predicate.value ?? true);
    case 'finding':
      return encounter.knownFindingIds.includes(predicate.findingId);
    case 'vital': {
      const value = encounter.vitals[predicate.vitalId];
      if (value === undefined) {
        fail('INVALID_CLINICAL_STATE', `生命体征 "${predicate.vitalId}" 缺少运行态数值。`, encounterId);
      }
      return compare(value, predicate.operator, predicate.value);
    }
    case 'hypothesis':
      return encounter.hypotheses[predicate.hypothesisId]?.status === predicate.status;
    case 'consult':
      return encounter.consultations.some(
        (consultation) =>
          consultation.serviceId === predicate.serviceId && consultation.status === 'responded',
      );
  }
}

function applyEffects(
  catalog: ClinicalCatalog,
  encounter: ClinicalEncounterState,
  effects: ClinicalEffectDefinition[],
): void {
  for (const effect of effects) {
    if (effect.type === 'flag.set') {
      encounter.flags[effect.flagId] = effect.value;
      continue;
    }
    const definition = catalog.vitalDefinitions.find((item) => item.id === effect.vitalId);
    if (!definition) {
      fail('INVALID_CLINICAL_STATE', `生命体征 "${effect.vitalId}" 未声明。`, encounter.encounterId);
    }
    const current = encounter.vitals[effect.vitalId];
    if (current === undefined) {
      fail('INVALID_CLINICAL_STATE', `生命体征 "${effect.vitalId}" 缺少运行态数值。`, encounter.encounterId);
    }
    let value = effect.type === 'vital.add' ? current + effect.amount : effect.value;
    if (!Number.isFinite(value)) {
      fail('INVALID_CLINICAL_STATE', `生命体征 "${effect.vitalId}" 计算结果不是有限数值。`, encounter.encounterId);
    }
    if (definition.min !== undefined) value = Math.max(definition.min, value);
    if (definition.max !== undefined) value = Math.min(definition.max, value);
    encounter.vitals[effect.vitalId] = value;
  }
}

function applyEvidence(
  catalog: ClinicalCatalog,
  state: ClinicalRunState,
  encounter: ClinicalEncounterState,
  contributions: ClinicalEvidenceContribution[],
): void {
  const definition = caseFor(catalog, encounter);
  for (const contribution of contributions) {
    const hypothesis = encounter.hypotheses[contribution.hypothesisId];
    const hypothesisDefinition = definition.hypotheses.find(
      (item) => item.id === contribution.hypothesisId,
    );
    if (!hypothesis || !hypothesisDefinition) {
      fail('INVALID_CLINICAL_STATE', `假设 "${contribution.hypothesisId}" 缺少定义或运行态。`, encounter.encounterId);
    }
    hypothesis.score += contribution.weight;
    hypothesis.evidenceCount += 1;
    hypothesis.status = hypothesisStatus(hypothesisDefinition, hypothesis.score);
    eventAt(state, 'hypothesis-updated', encounter.encounterId, hypothesis.hypothesisId);
  }
}

export type ClinicalPermissionRestriction =
  | 'role'
  | 'training-stage'
  | 'training-rotation';

export interface ClinicalPermissionDecision {
  allowed: boolean;
  reason: 'allowed' | 'missing-base-permission' | 'mandatory-escalation-required';
  unmetRuleIds: string[];
  requiredConsultServiceIds: string[];
  /** 解除未满足规则需要联络的上级/带教 id；仅当前岗位培训规则贡献，去重保序。 */
  requiredSupervisorIds: string[];
  /** 有效动作白名单来自角色、培训阶段或当前岗位中的哪一层。 */
  restrictedBy?: ClinicalPermissionRestriction;
  /** 当前生效的培训岗位；未绑定培训计划时省略。 */
  activeTrainingRotationId?: string;
}

function permissionDecisionInternal(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  encounterId: string,
  actionKind: ClinicalActionKind,
): ClinicalPermissionDecision {
  const encounter = requireEncounter(state, encounterId);
  const trainingContext = resolveActiveTrainingContext(state, catalog);
  if ((catalog.training !== undefined || state.training !== undefined) && !trainingContext) {
    fail(
      'INVALID_CLINICAL_STATE',
      '培训目录或运行态不完整，无法确定当前轮转岗位与权限。',
      encounterId,
    );
  }
  const activeTrainingRotationId = trainingContext?.rotation.id;
  const role = catalog.roles.find((item) => item.id === catalog.permissionPolicy.playerRoleId);
  let restrictedBy: ClinicalPermissionRestriction | undefined;
  if (!role?.permissions.includes(actionKind)) {
    restrictedBy = 'role';
  } else if (trainingContext && !trainingContext.stage.permittedActionKinds.includes(actionKind)) {
    restrictedBy = 'training-stage';
  } else if (
    trainingContext &&
    !trainingContext.rotation.permittedActionKinds.includes(actionKind)
  ) {
    restrictedBy = 'training-rotation';
  }
  if (restrictedBy !== undefined) {
    return {
      allowed: false,
      reason: 'missing-base-permission',
      unmetRuleIds: [],
      requiredConsultServiceIds: [],
      requiredSupervisorIds: [],
      restrictedBy,
      ...(activeTrainingRotationId !== undefined ? { activeTrainingRotationId } : {}),
    };
  }
  const applicableRules: {
    rule: ClinicalEscalationRuleDefinition;
    supervisorId?: string;
  }[] = catalog.permissionPolicy.mandatoryEscalations.map((rule) => ({ rule }));
  if (trainingContext) {
    for (const rule of trainingContext.rotation.escalationRules) {
      applicableRules.push({ rule, supervisorId: rule.supervisorId });
    }
  }
  const unmetRuleIds: string[] = [];
  const requiredConsultServiceIds: string[] = [];
  const requiredSupervisorIds: string[] = [];
  for (const { rule, supervisorId } of applicableRules) {
    if (!rule.actionKinds.includes(actionKind)) continue;
    if (
      rule.when !== undefined &&
      !evaluateClinicalPredicate(state, catalog, encounterId, rule.when)
    ) {
      continue;
    }
    const satisfied = encounter.consultations.some((consultation) => {
      if (
        consultation.status !== 'responded' ||
        consultation.serviceId !== rule.requiredConsultServiceId
      ) {
        return false;
      }
      const response = caseFor(catalog, encounter).consultResponses.find(
        (item) => item.id === consultation.responseId,
      );
      return response?.grantsActionKinds?.includes(actionKind) === true;
    });
    if (!satisfied) {
      unmetRuleIds.push(rule.id);
      if (!requiredConsultServiceIds.includes(rule.requiredConsultServiceId)) {
        requiredConsultServiceIds.push(rule.requiredConsultServiceId);
      }
      if (supervisorId !== undefined && !requiredSupervisorIds.includes(supervisorId)) {
        requiredSupervisorIds.push(supervisorId);
      }
    }
  }
  if (unmetRuleIds.length > 0) {
    return {
      allowed: false,
      reason: 'mandatory-escalation-required',
      unmetRuleIds,
      requiredConsultServiceIds,
      requiredSupervisorIds,
      ...(activeTrainingRotationId !== undefined ? { activeTrainingRotationId } : {}),
    };
  }
  return {
    allowed: true,
    reason: 'allowed',
    unmetRuleIds: [],
    requiredConsultServiceIds: [],
    requiredSupervisorIds: [],
    ...(activeTrainingRotationId !== undefined ? { activeTrainingRotationId } : {}),
  };
}

/**
 * 只读权限判定：角色基础白名单 + 适用中的强制会诊规则。
 * 会诊响应仅能解除强制会诊；缺失的基础权限不会被任何响应补齐。
 */
export function getClinicalPermissionDecision(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  encounterId: string,
  actionKind: ClinicalActionKind,
): ClinicalPermissionDecision {
  return permissionDecisionInternal(state, catalog, encounterId, actionKind);
}

function assertPermission(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  encounterId: string,
  actionKind: ClinicalActionKind,
): void {
  const decision = permissionDecisionInternal(state, catalog, encounterId, actionKind);
  if (decision.allowed) return;
  if (decision.reason === 'missing-base-permission') {
    const scope =
      decision.restrictedBy === 'training-stage'
        ? '当前培训阶段'
        : decision.restrictedBy === 'training-rotation'
          ? '当前轮转岗位'
          : '主角角色';
    fail('PERMISSION_DENIED', `${scope}没有 "${actionKind}" 的基础权限。`, encounterId);
  }
  const supervisors =
    decision.requiredSupervisorIds.length > 0
      ? `；需联络上级/带教：${decision.requiredSupervisorIds.join(', ')}`
      : '';
  throw new ClinicalTransitionError(
    'MANDATORY_ESCALATION_REQUIRED',
    `动作 "${actionKind}" 需要先完成会诊：${decision.unmetRuleIds.join(', ')}${supervisors}。`,
    { encounterId, ruleIds: decision.unmetRuleIds },
  );
}

function cancelPendingOnClose(
  state: ClinicalRunState,
  encounter: ClinicalEncounterState,
  closingRequestId: string,
): void {
  for (const order of encounter.orders) {
    if (order.status === 'pending') order.status = 'cancelled';
  }
  for (const consultation of encounter.consultations) {
    if (consultation.status === 'pending') consultation.status = 'cancelled';
  }
  for (const disposition of encounter.dispositions) {
    if (disposition.status === 'pending' && disposition.requestId !== closingRequestId) {
      disposition.status = 'cancelled';
      eventAt(state, 'disposition-cancelled', encounter.encounterId, disposition.requestId);
    }
  }
}

function acceptedStatus(kind: ClinicalDispositionTargetDefinition['kind']): ClinicalEncounterStatus {
  switch (kind) {
    case 'admit':
      return 'admitted';
    case 'refer':
      return 'referred';
    case 'discharge':
      return 'discharged';
    case 'transfer-out':
      return 'transferred-out';
  }
}

function resolveDisposition(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  encounter: ClinicalEncounterState,
  requestId: string,
  atMinute: number,
): void {
  const request = encounter.dispositions.find((item) => item.requestId === requestId);
  if (!request || request.status !== 'pending' || encounter.status !== 'active') return;
  const target = caseFor(catalog, encounter).dispositionTargets.find(
    (item) => item.id === request.targetId,
  );
  if (!target) {
    fail('INVALID_CLINICAL_STATE', `处置目标 "${request.targetId}" 不存在。`, encounter.encounterId);
  }
  const consulted =
    target.requiredConsultServiceId === undefined ||
    encounter.consultations.some(
      (item) =>
        item.serviceId === target.requiredConsultServiceId && item.status === 'responded',
    );
  const accepted =
    consulted &&
    (target.acceptance === undefined ||
      evaluateClinicalPredicate(state, catalog, encounter.encounterId, target.acceptance));

  if (!accepted) {
    request.status = 'rejected';
    request.resolvedAtMinute = atMinute;
    if (target.rejectionOutcomeId !== undefined) {
      request.outcomeId = target.rejectionOutcomeId;
    }
    eventAt(state, 'disposition-rejected', encounter.encounterId, request.requestId);
    return;
  }

  request.status = 'accepted';
  request.resolvedAtMinute = atMinute;
  request.outcomeId = target.outcomeId;
  encounter.status = acceptedStatus(target.kind);
  if (target.kind !== 'discharge') {
    if (!target.targetDepartmentId) {
      fail('INVALID_CLINICAL_STATE', `处置目标 "${target.id}" 缺少目标科室。`, encounter.encounterId);
    }
    encounter.ownerDepartmentId = target.targetDepartmentId;
    encounter.locationDepartmentId = target.targetDepartmentId;
  }
  eventAt(state, 'disposition-accepted', encounter.encounterId, request.requestId);
  cancelPendingOnClose(state, encounter, request.requestId);
}

function processScheduledDue(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  atMinute: number,
): void {
  for (const encounterId of state.encounterOrder) {
    const encounter = state.encounters[encounterId];
    if (!encounter || encounter.status !== 'active') continue;

    for (const order of encounter.orders) {
      if (order.status !== 'pending' || order.readyAtMinute > atMinute) continue;
      const result = caseFor(catalog, encounter).results.find(
        (item) => item.id === order.resultId,
      );
      if (!result) {
        fail('UNKNOWN_RESULT', `检查结果 "${order.resultId}" 不存在。`, encounterId);
      }
      order.status = 'released';
      order.releasedAtMinute = atMinute;
      eventAt(state, 'investigation-resulted', encounterId, order.orderId);
      applyEvidence(catalog, state, encounter, result.evidence);
    }

    for (const consultation of encounter.consultations) {
      if (consultation.status !== 'pending' || consultation.dueAtMinute > atMinute) continue;
      const response = caseFor(catalog, encounter).consultResponses.find(
        (item) => item.id === consultation.responseId,
      );
      if (!response) {
        fail('INVALID_CLINICAL_STATE', `会诊响应 "${consultation.responseId}" 不存在。`, encounterId);
      }
      consultation.status = 'responded';
      consultation.respondedAtMinute = atMinute;
      eventAt(state, 'consult-responded', encounterId, consultation.consultationId);
      applyEvidence(catalog, state, encounter, response.evidence);
    }

    for (const disposition of encounter.dispositions) {
      if (disposition.status !== 'pending' || disposition.dueAtMinute > atMinute) continue;
      resolveDisposition(state, catalog, encounter, disposition.requestId, atMinute);
      if (encounter.status !== 'active') break;
    }
  }
}

function processEvolution(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  atMinute: number,
): void {
  let fired = true;
  while (fired) {
    fired = false;
    for (const encounterId of state.encounterOrder) {
      const encounter = state.encounters[encounterId];
      if (!encounter || encounter.status !== 'active') continue;
      const definition = caseFor(catalog, encounter);
      for (const ruleId of encounter.evolutionOrder) {
        const ruleState = encounter.evolution[ruleId];
        const rule = definition.evolutionRules.find((item) => item.id === ruleId);
        if (!rule || !ruleState) {
          fail('INVALID_CLINICAL_STATE', `演变规则 "${ruleId}" 缺少定义或运行态。`, encounterId);
        }
        if (ruleState.status !== 'pending') continue;
        const windowStart = encounter.startedAtMinute + rule.earliestMinute;
        if (atMinute < windowStart) continue;
        const windowEnd =
          rule.latestMinute !== undefined
            ? encounter.startedAtMinute + rule.latestMinute
            : undefined;
        if (windowEnd !== undefined && atMinute > windowEnd) continue;
        const eligible =
          rule.when === undefined ||
          evaluateClinicalPredicate(state, catalog, encounterId, rule.when);
        if (!eligible) continue;
        ruleState.status = 'fired';
        ruleState.firedAtMinute = atMinute;
        eventAt(state, 'evolution-fired', encounterId, ruleId);
        applyEffects(catalog, encounter, rule.effects);
        fired = true;
      }
    }
  }

  for (const encounterId of state.encounterOrder) {
    const encounter = state.encounters[encounterId];
    if (!encounter || encounter.status !== 'active') continue;
    const definition = caseFor(catalog, encounter);
    for (const ruleId of encounter.evolutionOrder) {
      const ruleState = encounter.evolution[ruleId];
      const rule = definition.evolutionRules.find((item) => item.id === ruleId);
      if (!rule || !ruleState || ruleState.status !== 'pending') continue;
      if (
        rule.latestMinute !== undefined &&
        atMinute >= encounter.startedAtMinute + rule.latestMinute
      ) {
        ruleState.status = 'expired';
        eventAt(state, 'evolution-expired', encounterId, ruleId);
      }
    }
  }
}

function nextMilestone(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  targetMinute: number,
): number | null {
  let next: number | null = null;
  const consider = (candidate: number): void => {
    if (candidate > state.clockMinute && candidate <= targetMinute) {
      if (next === null || candidate < next) next = candidate;
    }
  };
  for (const encounterId of state.encounterOrder) {
    const encounter = state.encounters[encounterId];
    if (!encounter || encounter.status !== 'active') continue;
    for (const order of encounter.orders) {
      if (order.status === 'pending') consider(order.readyAtMinute);
    }
    for (const consultation of encounter.consultations) {
      if (consultation.status === 'pending') consider(consultation.dueAtMinute);
    }
    for (const disposition of encounter.dispositions) {
      if (disposition.status === 'pending') consider(disposition.dueAtMinute);
    }
    const definition = caseFor(catalog, encounter);
    for (const ruleId of encounter.evolutionOrder) {
      const ruleState = encounter.evolution[ruleId];
      const rule = definition.evolutionRules.find((item) => item.id === ruleId);
      if (!rule || !ruleState || ruleState.status !== 'pending') continue;
      consider(encounter.startedAtMinute + rule.earliestMinute);
      if (rule.latestMinute !== undefined) {
        consider(encounter.startedAtMinute + rule.latestMinute);
      }
    }
  }
  return next;
}

/**
 * 将临床时钟确定性推进到 targetMinute，并按时间释放检查结果、会诊响应、
 * 处置决定，再结算恶化规则。不推进主夜班/叙事时钟，也不修改传入的 state。
 */
export function advanceClinicalTime(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  targetMinute: number,
): ClinicalRunState {
  if (!Number.isInteger(targetMinute) || targetMinute < state.clockMinute) {
    fail('INVALID_TIME', `目标临床时间 ${String(targetMinute)} 必须是 >= ${state.clockMinute} 的整数。`);
  }
  const draft = cloneRun(state);
  if (targetMinute === draft.clockMinute) return draft;
  let next = nextMilestone(draft, catalog, targetMinute);
  while (next !== null) {
    draft.clockMinute = next;
    processScheduledDue(draft, catalog, next);
    processEvolution(draft, catalog, next);
    next = nextMilestone(draft, catalog, targetMinute);
  }
  draft.clockMinute = targetMinute;
  processScheduledDue(draft, catalog, targetMinute);
  processEvolution(draft, catalog, targetMinute);
  return draft;
}

export function createClinicalRunState(catalog: ClinicalCatalog): ClinicalRunState {
  const plan = catalog.scenePlans.find((item) => item.id === catalog.entryScenePlanId);
  if (!plan) fail('UNKNOWN_SCENE_PLAN', `入口场景计划 "${catalog.entryScenePlanId}" 不存在。`);
  const trainingPlan = plan.trainingPlanId
    ? catalog.training?.plans.find((item) => item.id === plan.trainingPlanId)
    : undefined;
  if (plan.trainingPlanId !== undefined && !trainingPlan) {
    fail('INVALID_CLINICAL_STATE', `培训计划 "${plan.trainingPlanId}" 不存在，无法初始化临床运行态。`);
  }
  if (catalog.training !== undefined && !trainingPlan) {
    fail(
      'INVALID_CLINICAL_STATE',
      '内容包声明了 training；入口场景计划必须绑定有效的 trainingPlanId。',
    );
  }
  const firstTrainingRotationId = trainingPlan?.rotationIds[0];
  if (trainingPlan && firstTrainingRotationId === undefined) {
    fail('INVALID_CLINICAL_STATE', `培训计划 "${trainingPlan.id}" 至少需要一个轮转岗位。`);
  }
  return {
    schemaVersion: CLINICAL_RUN_SCHEMA_VERSION,
    planId: plan.id,
    clockMinute: 0,
    nextSequence: 1,
    rotation: {
      stepIndex: 0,
      currentDepartmentId: plan.entryDepartmentId,
      visitedDepartmentIds: [plan.entryDepartmentId],
    },
    ...(trainingPlan && firstTrainingRotationId !== undefined
      ? {
          training: {
            schemaVersion: CLINICAL_TRAINING_STATE_VERSION,
            planId: trainingPlan.id,
            rotationIndex: 0,
            currentRotationId: firstTrainingRotationId,
            visitedRotationIds: [firstTrainingRotationId],
          },
        }
      : {}),
    encounterOrder: [],
    encounters: {},
    journal: [],
  };
}

/** 场景计划按“入口科室 → rotationDepartmentIds 顺序”展开；首项始终是入口科室。 */
export function getClinicalRotationSequence(
  catalog: ClinicalCatalog,
  planId: string,
): string[] {
  const plan = catalog.scenePlans.find((item) => item.id === planId);
  if (!plan) fail('UNKNOWN_SCENE_PLAN', `场景计划 "${planId}" 不存在。`);
  if (plan.trainingPlanId !== undefined) {
    const trainingPlan = catalog.training?.plans.find((item) => item.id === plan.trainingPlanId);
    if (!trainingPlan) {
      fail('INVALID_CLINICAL_STATE', `培训计划 "${plan.trainingPlanId}" 不存在。`);
    }
    return trainingPlan.rotationIds.map((rotationId) => {
      const rotation = catalog.training?.rotations.find((item) => item.id === rotationId);
      if (!rotation) {
        fail('INVALID_CLINICAL_STATE', `培训岗位 "${rotationId}" 不存在。`);
      }
      return rotation.departmentId;
    });
  }
  return [plan.entryDepartmentId, ...(plan.rotationDepartmentIds ?? [])];
}

/**
 * 推进主角的场景阶段。只是运行态切换，不会自动迁移已开始病人的位置，
 * 也不会让临床时钟或待决检查/会诊提前到期。用于夜班调度器安排轮转。
 */
export function advanceClinicalRotation(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
): ClinicalRunState {
  const sequence = getClinicalRotationSequence(catalog, state.planId);
  if (state.rotation.stepIndex + 1 >= sequence.length) {
    fail('ROTATION_AT_END', '当前场景计划没有下一轮转科室。');
  }
  const next = cloneRun(state);
  next.rotation.stepIndex += 1;
  const nextDepartment = sequence[next.rotation.stepIndex];
  if (nextDepartment === undefined) fail('ROTATION_AT_END', '当前场景计划没有下一轮转科室。');
  next.rotation.currentDepartmentId = nextDepartment;
  next.rotation.visitedDepartmentIds.push(next.rotation.currentDepartmentId);
  if (next.training) {
    const trainingPlan = catalog.training?.plans.find((item) => item.id === next.training?.planId);
    const nextTrainingRotationId = trainingPlan?.rotationIds[next.rotation.stepIndex];
    if (!trainingPlan || nextTrainingRotationId === undefined) {
      fail('INVALID_CLINICAL_STATE', '培训计划与场景轮转顺序不同步，无法推进培训状态。');
    }
    next.training = {
      ...next.training,
      rotationIndex: next.rotation.stepIndex,
      currentRotationId: nextTrainingRotationId,
      visitedRotationIds: [...next.training.visitedRotationIds, nextTrainingRotationId],
    };
  } else if (catalog.training !== undefined) {
    fail('INVALID_CLINICAL_STATE', '存在培训目录，但当前临床运行态缺少 training 状态。');
  }
  eventAt(next, 'rotation-advanced', undefined, next.rotation.currentDepartmentId);
  return next;
}

export interface StartClinicalEncounterInput {
  clinicalCaseId: string;
  sourceCaseKey?: { caseId: string; variantId?: string };
  /** 可显式覆盖初始所在科室，用于夜班调度器/轮转计划接管入口。 */
  locationDepartmentId?: string;
}

/** 在给定运行态开始一个新的临床遭遇；支持同一运行态中多个遭遇并存。 */
export function startClinicalEncounter(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  input: StartClinicalEncounterInput,
): { state: ClinicalRunState; encounterId: string } {
  const definition = catalog.clinicalCases.find((item) => item.id === input.clinicalCaseId);
  if (!definition) fail('UNKNOWN_CASE', `临床病例 "${input.clinicalCaseId}" 不存在。`);
  const plan = catalog.scenePlans.find((item) => item.id === state.planId);
  if (!plan) fail('INVALID_CLINICAL_STATE', `场景计划 "${state.planId}" 不存在。`);
  const location =
    input.locationDepartmentId ??
    definition.initialLocationDepartmentId ??
    (plan.kind === 'emergency-first-contact'
      ? plan.entryDepartmentId
      : state.rotation.currentDepartmentId);
  if (!catalog.departments.some((item) => item.id === location)) {
    fail('UNKNOWN_DEPARTMENT', `初始科室 "${location}" 不存在。`);
  }
  const draft = cloneRun(state);
  const encounterId = nextId(draft, 'enc');
  const vitals: Record<string, number> = {};
  for (const vital of catalog.vitalDefinitions) vitals[vital.id] = vital.initial;
  for (const [id, value] of Object.entries(definition.initialVitals ?? {})) vitals[id] = value;
  const hypotheses: Record<string, ClinicalHypothesisState> = {};
  for (const hypothesis of definition.hypotheses) {
    const score = hypothesis.initialScore ?? 0;
    hypotheses[hypothesis.id] = {
      hypothesisId: hypothesis.id,
      score,
      status: hypothesisStatus(hypothesis, score),
      evidenceCount: 0,
    };
  }
  const evolution: ClinicalEncounterState['evolution'] = {};
  for (const rule of definition.evolutionRules) evolution[rule.id] = { status: 'pending' };
  const encounter: ClinicalEncounterState = {
    encounterId,
    clinicalCaseId: definition.id,
    ...(input.sourceCaseKey !== undefined
      ? {
          sourceCaseKey: {
            caseId: input.sourceCaseKey.caseId,
            ...(input.sourceCaseKey.variantId !== undefined
              ? { variantId: input.sourceCaseKey.variantId }
              : {}),
          },
        }
      : {}),
    startedAtMinute: draft.clockMinute,
    status: 'active',
    ownerDepartmentId: definition.ownerDepartmentId,
    locationDepartmentId: location,
    suspectedDepartmentIds: [
      ...(definition.suspectedDepartmentIds ?? [definition.ownerDepartmentId]),
    ],
    crossDepartmentTags: [...(definition.crossDepartmentTags ?? [])],
    vitals,
    flags: { ...(definition.initialFlags ?? {}) },
    knownFindingIds: [...(definition.initialFindingIds ?? [])],
    completedAssessmentIds: [],
    hypothesisOrder: definition.hypotheses.map((item) => item.id),
    hypotheses,
    orders: [],
    consultations: [],
    dispositions: [],
    evolutionOrder: definition.evolutionRules.map((item) => item.id),
    evolution,
    lastReassessmentAtMinute: null,
  };
  draft.encounterOrder.push(encounterId);
  draft.encounters[encounterId] = encounter;
  eventAt(draft, 'encounter-started', encounterId, definition.id);
  return { state: draft, encounterId };
}

/** 完成一次病史采集或查体：耗时、追加所见、按内容包证据更新鉴别假设。 */
export function performAssessment(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  encounterId: string,
  assessmentId: string,
): ClinicalRunState {
  const encounter = requireActive(state, encounterId);
  const definition = caseFor(catalog, encounter);
  const assessment = definition.historyAndExams.find((item) => item.id === assessmentId);
  if (!assessment) fail('UNKNOWN_ASSESSMENT', `评估项 "${assessmentId}" 不存在。`, encounterId);
  if (encounter.completedAssessmentIds.includes(assessmentId)) {
    fail('ASSESSMENT_ALREADY_COMPLETED', `评估项 "${assessmentId}" 已完成。`, encounterId);
  }
  assertPermission(state, catalog, encounterId, 'assessment.perform');
  const next = advanceClinicalTime(state, catalog, state.clockMinute + assessment.durationMinutes);
  const draft = requireActive(next, encounterId);
  for (const finding of assessment.findings) {
    if (!draft.knownFindingIds.includes(finding)) draft.knownFindingIds.push(finding);
  }
  draft.completedAssessmentIds.push(assessmentId);
  eventAt(next, 'assessment-completed', encounterId, assessmentId);
  applyEvidence(catalog, next, draft, assessment.evidence);
  return next;
}

/** 开立一次检查；耗时与报告延迟均来自定义，结果由第 n 次尝试决定，不掷骰。 */
export function orderInvestigation(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  encounterId: string,
  investigationId: string,
): ClinicalRunState {
  const encounter = requireActive(state, encounterId);
  const definition = caseFor(catalog, encounter);
  const investigation = definition.investigations.find((item) => item.id === investigationId);
  if (!investigation) fail('UNKNOWN_INVESTIGATION', `检查项 "${investigationId}" 不存在。`, encounterId);
  const previousCount = encounter.orders.filter(
    (item) => item.investigationId === investigationId,
  ).length;
  if (previousCount > 0 && !investigation.allowsRepeat) {
    fail('INVESTIGATION_NOT_REPEATABLE', `检查项 "${investigationId}" 不允许复检。`, encounterId);
  }
  if (
    investigation.maxOrdersPerEncounter !== undefined &&
    previousCount >= investigation.maxOrdersPerEncounter
  ) {
    fail('MAX_ORDERS_REACHED', `检查项 "${investigationId}" 已达到开立上限。`, encounterId);
  }
  const resultId = investigation.resultsByAttempt[
    Math.min(previousCount, investigation.resultsByAttempt.length - 1)
  ];
  if (resultId === undefined) {
    fail('INVALID_CLINICAL_STATE', `检查项 "${investigationId}" 没有可用结果。`, encounterId);
  }
  assertPermission(state, catalog, encounterId, 'investigation.order');
  const next = advanceClinicalTime(state, catalog, state.clockMinute + investigation.durationMinutes);
  const draft = requireActive(next, encounterId);
  const orderId = nextId(next, 'ord');
  draft.orders.push({
    orderId,
    investigationId,
    attempt: previousCount + 1,
    resultId,
    orderedAtMinute: next.clockMinute,
    readyAtMinute: next.clockMinute + investigation.resultDelayMinutes,
    status: 'pending',
  });
  eventAt(next, 'investigation-ordered', encounterId, orderId);
  return next;
}

/** 完成一项内容包声明的临时处置；只结算机制效果，不自动诊断或宣布治愈。 */
export function completeTemporaryIntervention(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  encounterId: string,
  interventionId: string,
): ClinicalRunState {
  const encounter = requireActive(state, encounterId);
  const definition = caseFor(catalog, encounter);
  const intervention = definition.interventions.find((item) => item.id === interventionId);
  if (!intervention) fail('UNKNOWN_INTERVENTION', `临时处置 "${interventionId}" 不存在。`, encounterId);
  assertPermission(state, catalog, encounterId, 'intervention.temporary');
  const next = advanceClinicalTime(state, catalog, state.clockMinute + intervention.durationMinutes);
  const draft = requireActive(next, encounterId);
  applyEffects(catalog, draft, intervention.effects);
  eventAt(next, 'intervention-completed', encounterId, interventionId);
  return next;
}

/** 再评估会推进时间并触发到期事件/演变规则，但不凭空给出诊断结论。 */
export function performReassessment(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  encounterId: string,
): ClinicalRunState {
  requireActive(state, encounterId);
  const plan = catalog.scenePlans.find((item) => item.id === state.planId);
  if (!plan) fail('INVALID_CLINICAL_STATE', `场景计划 "${state.planId}" 不存在。`, encounterId);
  assertPermission(state, catalog, encounterId, 'reassessment.perform');
  const next = advanceClinicalTime(state, catalog, state.clockMinute + plan.reassessmentMinutes);
  const draft = requireActive(next, encounterId);
  draft.lastReassessmentAtMinute = next.clockMinute;
  eventAt(next, 'reassessment-completed', encounterId);
  return next;
}

/** 按会诊服务可用时段确定最早可受理的响应时间；无可用时段返回 CONSULT_UNAVAILABLE。 */
export function requestConsultation(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  encounterId: string,
  serviceId: string,
): ClinicalRunState {
  const encounter = requireActive(state, encounterId);
  const service = catalog.consultServices.find((item) => item.id === serviceId);
  if (!service) fail('UNKNOWN_CONSULT_SERVICE', `会诊服务 "${serviceId}" 不存在。`, encounterId);
  if (encounter.consultations.some((item) => item.serviceId === serviceId && item.status !== 'cancelled')) {
    fail('CONSULT_ALREADY_REQUESTED', `会诊服务 "${serviceId}" 已请求过。`, encounterId);
  }
  const response = caseFor(catalog, encounter).consultResponses.find(
    (item) => item.serviceId === serviceId,
  );
  if (!response) {
    fail('INVALID_CLINICAL_STATE', `临床病例 "${encounter.clinicalCaseId}" 缺少会诊服务 "${serviceId}" 的响应内容。`, encounterId);
  }
  let chosenDue: number | null = null;
  const windows = [...service.availabilityWindows].sort(
    (left, right) => left.startMinute - right.startMinute || left.endMinute - right.endMinute,
  );
  for (const window of windows) {
    const start = Math.max(state.clockMinute, window.startMinute);
    const due = start + service.responseTimeMinutes;
    if (due <= window.endMinute && (chosenDue === null || due < chosenDue)) {
      chosenDue = due;
    }
  }
  if (chosenDue === null) {
    fail('CONSULT_UNAVAILABLE', `会诊服务 "${serviceId}" 在当前及后续可用时段内无法受理。`, encounterId);
  }
  assertPermission(state, catalog, encounterId, 'consult.request');
  const next = cloneRun(state);
  const draft = requireEncounter(next, encounterId);
  const consultationId = nextId(next, 'cons');
  draft.consultations.push({
    consultationId,
    serviceId,
    responseId: response.id,
    requestedAtMinute: next.clockMinute,
    dueAtMinute: chosenDue,
    status: 'pending',
  });
  eventAt(next, 'consult-requested', encounterId, consultationId);
  return next;
}

/**
 * 提出收治/转诊/出院/转出请求，不立即生效；到 dueAt 时按当时状态判定接收条件。
 * 同一遭遇同时只允许一个待决处置请求。
 */
export function requestDisposition(
  state: ClinicalRunState,
  catalog: ClinicalCatalog,
  encounterId: string,
  targetId: string,
): ClinicalRunState {
  const encounter = requireActive(state, encounterId);
  const target = caseFor(catalog, encounter).dispositionTargets.find((item) => item.id === targetId);
  if (!target) fail('UNKNOWN_DISPOSITION_TARGET', `处置目标 "${targetId}" 不存在。`, encounterId);
  if (encounter.dispositions.some((item) => item.status === 'pending')) {
    fail('DISPOSITION_PENDING', '该遭遇已有待决定的处置请求。', encounterId);
  }
  assertPermission(state, catalog, encounterId, 'disposition.request');
  const next = cloneRun(state);
  const draft = requireEncounter(next, encounterId);
  const requestId = nextId(next, 'disp');
  draft.dispositions.push({
    requestId,
    targetId,
    requestedAtMinute: next.clockMinute,
    dueAtMinute: next.clockMinute + target.decisionDelayMinutes,
    status: 'pending',
  });
  eventAt(next, 'disposition-requested', encounterId, requestId);
  return next;
}
