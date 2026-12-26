import type { ClinicalCatalog } from '../content/clinicalSchema';
import {
  CLINICAL_ENCOUNTER_STATUSES,
  CLINICAL_EVENT_TYPES,
  CLINICAL_HYPOTHESIS_STATUSES,
  CLINICAL_RUN_SCHEMA_VERSION,
  type ClinicalEncounterState,
} from '../domain/clinical';
import { CLINICAL_TRAINING_STATE_VERSION } from '../domain/training';
import { getClinicalRotationSequence } from './kernel';

export interface ClinicalStateIssue {
  code: string;
  path: string;
  message: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const isInt = (value: unknown, min = 0): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min;
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isEnum = <T extends string>(value: unknown, allowed: readonly T[]): value is T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value);

/**
 * 对存档中的临床运行态做结构与引用校验。它不执行推演，也不信任外部 JSON。
 * 校验失败时拒绝读档，避免内容包或手工篡改的存档把内核送入未定义状态。
 */
export function validateClinicalRunState(
  input: unknown,
  catalog: ClinicalCatalog,
  root = 'clinical',
): ClinicalStateIssue[] {
  const issues: ClinicalStateIssue[] = [];
  const add = (code: string, path: string, message: string): void => {
    issues.push({ code, path: `${root}.${path}`, message });
  };
  const check = (condition: boolean, code: string, path: string, message: string): void => {
    if (!condition) add(code, path, message);
  };
  if (!isRecord(input)) {
    add('INVALID_CLINICAL_STATE', '', 'clinical 运行态必须是对象。');
    return issues;
  }

  check(input.schemaVersion === CLINICAL_RUN_SCHEMA_VERSION, 'CLINICAL_STATE_VERSION', 'schemaVersion', '临床运行态版本不受支持。');
  const plan = typeof input.planId === 'string' ? catalog.scenePlans.find((item) => item.id === input.planId) : undefined;
  check(plan !== undefined, 'UNKNOWN_SCENE_PLAN', 'planId', '场景计划未在当前内容包声明。');
  check(isInt(input.clockMinute), 'INVALID_CLINICAL_STATE', 'clockMinute', 'clockMinute 必须是非负整数。');
  const clock = isInt(input.clockMinute) ? input.clockMinute : 0;
  check(isInt(input.nextSequence, 1), 'INVALID_CLINICAL_STATE', 'nextSequence', 'nextSequence 必须是 >=1 的整数。');
  const nextSequence = isInt(input.nextSequence, 1) ? input.nextSequence : 1;

  const departmentIds = new Set(catalog.departments.map((item) => item.id));
  const serviceIds = new Set(catalog.consultServices.map((item) => item.id));
  const vitalDefinitions = new Map(catalog.vitalDefinitions.map((item) => [item.id, item]));
  const caseDefinitions = new Map(catalog.clinicalCases.map((item) => [item.id, item]));

  if (plan) {
    const sequence = getClinicalRotationSequence(catalog, plan.id);
    const rotation = input.rotation;
    if (!isRecord(rotation)) {
      add('INVALID_CLINICAL_STATE', 'rotation', '缺少 rotation 运行态。');
    } else {
      const stepIndex = rotation.stepIndex;
      if (!isInt(stepIndex) || stepIndex >= sequence.length) {
        add('INVALID_CLINICAL_STATE', 'rotation.stepIndex', '轮转阶段超出场景计划范围。');
      } else {
        check(rotation.currentDepartmentId === sequence[stepIndex], 'INVALID_CLINICAL_STATE', 'rotation.currentDepartmentId', '当前轮转科室与阶段不一致。');
        check(
          Array.isArray(rotation.visitedDepartmentIds) &&
            rotation.visitedDepartmentIds.length === stepIndex + 1 &&
            sequence.slice(0, stepIndex + 1).every((id, index) => rotation.visitedDepartmentIds instanceof Array && rotation.visitedDepartmentIds[index] === id),
          'INVALID_CLINICAL_STATE',
          'rotation.visitedDepartmentIds',
          '已访问科室必须与入口至当前阶段的序列一致。',
        );
      }
    }
    if (plan.trainingPlanId !== undefined) {
      const trainingPlan = catalog.training?.plans.find(
        (item) => item.id === plan.trainingPlanId,
      );
      const training = input.training;
      if (!trainingPlan) {
        add('INVALID_CLINICAL_STATE', 'training', '场景计划绑定的培训计划未在内容包声明。');
      } else if (!isRecord(training)) {
        add('INVALID_CLINICAL_STATE', 'training', '绑定培训计划的临床运行态必须包含 training。');
      } else {
        check(
          training.schemaVersion === CLINICAL_TRAINING_STATE_VERSION,
          'CLINICAL_TRAINING_STATE_VERSION',
          'training.schemaVersion',
          '培训运行态版本不受支持。',
        );
        check(
          training.planId === trainingPlan.id,
          'INVALID_TRAINING_STATE',
          'training.planId',
          '培训运行态的计划与场景绑定不一致。',
        );
        const index = training.rotationIndex;
        if (!isInt(index) || index >= trainingPlan.rotationIds.length) {
          add('INVALID_TRAINING_STATE', 'training.rotationIndex', '培训岗位下标超出计划范围。');
        } else {
          check(
            training.currentRotationId === trainingPlan.rotationIds[index],
            'INVALID_TRAINING_STATE',
            'training.currentRotationId',
            '当前培训岗位与轮转下标不一致。',
          );
          check(
            Array.isArray(training.visitedRotationIds) &&
              training.visitedRotationIds.length === index + 1 &&
              trainingPlan.rotationIds
                .slice(0, index + 1)
                .every((id, position) =>
                  training.visitedRotationIds instanceof Array
                    ? training.visitedRotationIds[position] === id
                    : false,
                ),
            'INVALID_TRAINING_STATE',
            'training.visitedRotationIds',
            '培训岗位履历必须与计划前缀一致。',
          );
          if (isRecord(input.rotation)) {
            check(
              input.rotation.stepIndex === index,
              'INVALID_TRAINING_STATE',
              'training.rotationIndex',
              '培训岗位下标必须与场景轮转步进同步。',
            );
          }
        }
      }
    } else if (input.training !== undefined) {
      add(
        'INVALID_TRAINING_STATE',
        'training',
        '未绑定培训计划的场景运行态不应携带 training。',
      );
    }
  }

  const order = input.encounterOrder;
  const encounters = input.encounters;
  if (!Array.isArray(order) && !isRecord(encounters)) {
    add('INVALID_CLINICAL_STATE', 'encounters', 'encounterOrder 必须是数组且 encounters 必须是对象。');
    return issues;
  }
  const encounterOrder = Array.isArray(order) ? order.filter((id): id is string => typeof id === 'string') : [];
  if (!Array.isArray(order) || encounterOrder.length !== order.length || new Set(encounterOrder).size !== encounterOrder.length) {
    add('INVALID_CLINICAL_STATE', 'encounterOrder', 'encounterOrder 必须是无重复的遭遇 id 数组。');
  }
  if (!isRecord(encounters)) {
    add('INVALID_CLINICAL_STATE', 'encounters', 'encounters 必须是对象。');
    return issues;
  }
  const allIds = new Set<string>();
  const inspectId = (value: unknown, path: string): number | null => {
    if (!isText(value)) {
      add('INVALID_CLINICAL_STATE', path, '运行态 id 必须是非空字符串。');
      return null;
    }
    check(!allIds.has(value), 'DUPLICATE_CLINICAL_ID', path, `运行态 id "${value}" 重复。`);
    allIds.add(value);
    const match = /-(\d+)$/.exec(value);
    return match ? Number(match[1]) : null;
  };
  const maxSuffix = { value: 0 };
  const notePositive = (value: unknown, path: string): number | null => {
    const suffix = inspectId(value, path);
    if (suffix !== null) maxSuffix.value = Math.max(maxSuffix.value, suffix);
    return suffix;
  };
  check(Object.keys(encounters).length === encounterOrder.length && encounterOrder.every((id) => Object.prototype.hasOwnProperty.call(encounters, id)), 'INVALID_CLINICAL_STATE', 'encounters', 'encounters 与 encounterOrder 的键集合不一致。');
  // journal 与 encounters 一样是运行态的必需组成；缺失不能被当作空日志静默接受。
  check(Array.isArray(input.journal), 'INVALID_CLINICAL_STATE', 'journal', 'journal 必须是数组。');

  for (const encounterId of encounterOrder) {
    const encPath = `encounters.${encounterId}`;
    const raw = encounters[encounterId];
    if (!isRecord(raw)) {
      add('INVALID_CLINICAL_STATE', encPath, '遭遇必须是对象。');
      continue;
    }
    notePositive(raw.encounterId, `${encPath}.encounterId`);
    check(raw.encounterId === encounterId, 'INVALID_CLINICAL_STATE', `${encPath}.encounterId`, 'encounterId 必须与键名一致。');
    const definition = typeof raw.clinicalCaseId === 'string' ? caseDefinitions.get(raw.clinicalCaseId) : undefined;
    check(definition !== undefined, 'UNKNOWN_CLINICAL_CASE', `${encPath}.clinicalCaseId`, '临床病例未在当前内容包声明。');
    check(isInt(raw.startedAtMinute) && raw.startedAtMinute <= clock, 'INVALID_CLINICAL_STATE', `${encPath}.startedAtMinute`, '遭遇开始时间必须在 0..clockMinute 内。');
    check(isEnum(raw.status, CLINICAL_ENCOUNTER_STATUSES), 'INVALID_CLINICAL_STATE', `${encPath}.status`, '遭遇状态非法。');
    for (const field of ['ownerDepartmentId', 'locationDepartmentId'] as const) {
      check(typeof raw[field] === 'string' && departmentIds.has(raw[field]), 'UNKNOWN_DEPARTMENT', `${encPath}.${field}`, '科室未声明。');
    }
    for (const field of ['suspectedDepartmentIds', 'crossDepartmentTags', 'knownFindingIds', 'completedAssessmentIds', 'hypothesisOrder'] as const) {
      check(Array.isArray(raw[field]) && raw[field].every((item) => isText(item)), 'INVALID_CLINICAL_STATE', `${encPath}.${field}`, `${field} 必须是非空字符串数组。`);
    }
    if (Array.isArray(raw.suspectedDepartmentIds)) {
      raw.suspectedDepartmentIds.forEach((id, index) => check(typeof id === 'string' && departmentIds.has(id), 'UNKNOWN_DEPARTMENT', `${encPath}.suspectedDepartmentIds[${index}]`, '疑似科室未声明。'));
    }
    if (isRecord(raw.sourceCaseKey)) {
      check(isText(raw.sourceCaseKey.caseId), 'INVALID_CLINICAL_STATE', `${encPath}.sourceCaseKey.caseId`, '来源病例 id 必须是非空字符串。');
      check(raw.sourceCaseKey.variantId === undefined || isText(raw.sourceCaseKey.variantId), 'INVALID_CLINICAL_STATE', `${encPath}.sourceCaseKey.variantId`, '来源变体 id 必须是非空字符串。');
    } else if (raw.sourceCaseKey !== undefined) {
      add('INVALID_CLINICAL_STATE', `${encPath}.sourceCaseKey`, 'sourceCaseKey 必须是对象。');
    }

    const rec = raw as unknown as ClinicalEncounterState;
    if (!isRecord(rec.vitals) || !isRecord(rec.flags) || !isRecord(rec.hypotheses) || !isRecord(rec.evolution)) {
      add('INVALID_CLINICAL_STATE', encPath, 'vitals/flags/hypotheses/evolution 必须是对象。');
      continue;
    }
    for (const [vitalId, definitionVital] of vitalDefinitions) {
      const value = rec.vitals[vitalId];
      if (!isFiniteNumber(value)) {
        add('INVALID_CLINICAL_STATE', `${encPath}.vitals.${vitalId}`, '缺少体征或数值非有限。');
      } else if ((definitionVital.min !== undefined && value < definitionVital.min) || (definitionVital.max !== undefined && value > definitionVital.max)) {
        add('INVALID_CLINICAL_STATE', `${encPath}.vitals.${vitalId}`, '体征值超出定义边界。');
      }
    }
    for (const [flagId, value] of Object.entries(rec.flags)) {
      check(typeof value === 'boolean', 'INVALID_CLINICAL_STATE', `${encPath}.flags.${flagId}`, 'flag 值必须是布尔值。');
    }
    const completed = Array.isArray(rec.completedAssessmentIds) ? rec.completedAssessmentIds : [];
    check(new Set(completed).size === completed.length, 'INVALID_CLINICAL_STATE', `${encPath}.completedAssessmentIds`, '评估完成记录不可重复。');
    if (definition) {
      const assessmentIds = new Set(definition.historyAndExams.map((item) => item.id));
      completed.forEach((id, index) => check(assessmentIds.has(id), 'UNKNOWN_ASSESSMENT', `${encPath}.completedAssessmentIds[${index}]`, '评估项未在病例声明。'));
      const expectedHypotheses = definition.hypotheses.map((item) => item.id);
      check(
        rec.hypothesisOrder.length === expectedHypotheses.length &&
          expectedHypotheses.every((id, index) => rec.hypothesisOrder[index] === id) &&
          expectedHypotheses.every((id) => isRecord(rec.hypotheses[id])),
        'INVALID_CLINICAL_STATE',
        `${encPath}.hypotheses`,
        '鉴别假设运行态与病例定义不一致。',
      );
      for (const hypothesis of definition.hypotheses) {
        const state = rec.hypotheses[hypothesis.id];
        if (!isRecord(state)) continue;
        check(isFiniteNumber(state.score) && isInt(state.evidenceCount), 'INVALID_CLINICAL_STATE', `${encPath}.hypotheses.${hypothesis.id}`, '假设证据分或证据计数非法。');
        check(isEnum(state.status, CLINICAL_HYPOTHESIS_STATUSES), 'INVALID_CLINICAL_STATE', `${encPath}.hypotheses.${hypothesis.id}.status`, '假设状态非法。');
      }
      const investigations = new Map(definition.investigations.map((item) => [item.id, item]));
      const seenOrderIds = new Set<string>();
      check(Array.isArray(rec.orders), 'INVALID_CLINICAL_STATE', `${encPath}.orders`, 'orders 必须是数组。');
      for (const [index, rawOrder] of (Array.isArray(rec.orders) ? rec.orders : []).entries()) {
        const path = `${encPath}.orders[${index}]`;
        if (!isRecord(rawOrder)) {
          add('INVALID_CLINICAL_STATE', path, '检查医嘱必须是对象。');
          continue;
        }
        notePositive(rawOrder.orderId, `${path}.orderId`);
        check(!seenOrderIds.has(String(rawOrder.orderId)), 'INVALID_CLINICAL_STATE', `${path}.orderId`, '医嘱 id 重复。');
        seenOrderIds.add(String(rawOrder.orderId));
        const investigation = typeof rawOrder.investigationId === 'string' ? investigations.get(rawOrder.investigationId) : undefined;
        check(investigation !== undefined, 'UNKNOWN_INVESTIGATION', `${path}.investigationId`, '检查项未在病例声明。');
        check(isInt(rawOrder.attempt, 1), 'INVALID_CLINICAL_STATE', `${path}.attempt`, 'attempt 必须是 >=1 的整数。');
        if (investigation && isInt(rawOrder.attempt, 1)) {
          const expectedResult = investigation.resultsByAttempt[Math.min(rawOrder.attempt - 1, investigation.resultsByAttempt.length - 1)];
          check(rawOrder.resultId === expectedResult && definition.results.some((item) => item.id === expectedResult && item.status !== undefined), 'INVALID_CLINICAL_STATE', `${path}.resultId`, 'resultId 与检查项第 n 次尝试不匹配。');
          check(isInt(rawOrder.orderedAtMinute) && rawOrder.orderedAtMinute <= clock, 'INVALID_CLINICAL_STATE', `${path}.orderedAtMinute`, 'orderedAtMinute 超出 0..clockMinute。');
          if (isInt(rawOrder.orderedAtMinute)) {
            check(rawOrder.readyAtMinute === rawOrder.orderedAtMinute + investigation.resultDelayMinutes, 'INVALID_CLINICAL_STATE', `${path}.readyAtMinute`, 'readyAtMinute 与检查结果延迟不一致。');
          }
          if (rawOrder.status === 'pending') {
            check(isInt(rawOrder.readyAtMinute) && rawOrder.readyAtMinute > clock, 'INVALID_CLINICAL_STATE', `${path}.status`, '待出检查已过可读时间却未释放。');
          } else if (rawOrder.status === 'released') {
            check(isInt(rawOrder.releasedAtMinute) && rawOrder.releasedAtMinute <= clock && rawOrder.releasedAtMinute >= rawOrder.readyAtMinute, 'INVALID_CLINICAL_STATE', `${path}.releasedAtMinute`, 'releasedAtMinute 与可读时间不一致。');
          } else {
            check(rawOrder.status === 'cancelled', 'INVALID_CLINICAL_STATE', `${path}.status`, '医嘱状态非法。');
          }
        }
      }
      const seenConsultationIds = new Set<string>();
      check(Array.isArray(rec.consultations), 'INVALID_CLINICAL_STATE', `${encPath}.consultations`, 'consultations 必须是数组。');
      for (const [index, rawConsult] of (Array.isArray(rec.consultations) ? rec.consultations : []).entries()) {
        const path = `${encPath}.consultations[${index}]`;
        if (!isRecord(rawConsult)) {
          add('INVALID_CLINICAL_STATE', path, '会诊记录必须是对象。');
          continue;
        }
        notePositive(rawConsult.consultationId, `${path}.consultationId`);
        check(!seenConsultationIds.has(String(rawConsult.consultationId)), 'INVALID_CLINICAL_STATE', `${path}.consultationId`, '会诊记录 id 重复。');
        seenConsultationIds.add(String(rawConsult.consultationId));
        check(typeof rawConsult.serviceId === 'string' && serviceIds.has(rawConsult.serviceId), 'UNKNOWN_CONSULT_SERVICE', `${path}.serviceId`, '会诊服务未声明。');
        check(typeof rawConsult.responseId === 'string' && definition.consultResponses.some((item) => item.id === rawConsult.responseId && item.serviceId === rawConsult.serviceId), 'INVALID_CLINICAL_STATE', `${path}.responseId`, '会诊响应与病例/服务不匹配。');
        check(isInt(rawConsult.requestedAtMinute) && rawConsult.requestedAtMinute <= clock, 'INVALID_CLINICAL_STATE', `${path}.requestedAtMinute`, '会诊请求时间超出范围。');
        if (rawConsult.status === 'pending') {
          check(isInt(rawConsult.dueAtMinute) && rawConsult.dueAtMinute > clock, 'INVALID_CLINICAL_STATE', `${path}.status`, '待响应会诊已过截止时间却未响应。');
        } else if (rawConsult.status === 'responded') {
          check(isInt(rawConsult.respondedAtMinute) && rawConsult.respondedAtMinute <= clock && rawConsult.respondedAtMinute >= rawConsult.dueAtMinute, 'INVALID_CLINICAL_STATE', `${path}.respondedAtMinute`, '会诊响应时间非法。');
        } else {
          check(rawConsult.status === 'cancelled', 'INVALID_CLINICAL_STATE', `${path}.status`, '会诊状态非法。');
        }
      }
      const targets = new Map(definition.dispositionTargets.map((item) => [item.id, item]));
      const outcomes = new Set(definition.outcomes.map((item) => item.id));
      const seenDispositionIds = new Set<string>();
      let pendingDispositions = 0;
      check(Array.isArray(rec.dispositions), 'INVALID_CLINICAL_STATE', `${encPath}.dispositions`, 'dispositions 必须是数组。');
      for (const [index, rawDisp] of (Array.isArray(rec.dispositions) ? rec.dispositions : []).entries()) {
        const path = `${encPath}.dispositions[${index}]`;
        if (!isRecord(rawDisp)) {
          add('INVALID_CLINICAL_STATE', path, '处置请求必须是对象。');
          continue;
        }
        notePositive(rawDisp.requestId, `${path}.requestId`);
        check(!seenDispositionIds.has(String(rawDisp.requestId)), 'INVALID_CLINICAL_STATE', `${path}.requestId`, '处置请求 id 重复。');
        seenDispositionIds.add(String(rawDisp.requestId));
        const target = typeof rawDisp.targetId === 'string' ? targets.get(rawDisp.targetId) : undefined;
        check(target !== undefined, 'UNKNOWN_DISPOSITION_TARGET', `${path}.targetId`, '处置目标未在病例声明。');
        check(isInt(rawDisp.requestedAtMinute) && rawDisp.requestedAtMinute <= clock, 'INVALID_CLINICAL_STATE', `${path}.requestedAtMinute`, '处置请求时间超出范围。');
        if (rawDisp.status === 'pending') {
          pendingDispositions += 1;
          check(isInt(rawDisp.dueAtMinute) && rawDisp.dueAtMinute > clock, 'INVALID_CLINICAL_STATE', `${path}.status`, '待决处置已过决定时间却未结算。');
        } else if (rawDisp.status === 'accepted' || rawDisp.status === 'rejected') {
          check(isInt(rawDisp.resolvedAtMinute) && rawDisp.resolvedAtMinute <= clock && rawDisp.resolvedAtMinute >= rawDisp.dueAtMinute, 'INVALID_CLINICAL_STATE', `${path}.resolvedAtMinute`, '处置决定时间非法。');
          check(typeof rawDisp.outcomeId === 'string' && outcomes.has(rawDisp.outcomeId), 'UNKNOWN_OUTCOME', `${path}.outcomeId`, '处置结局未在病例声明。');
          if (target && rawDisp.status === 'accepted') {
            check(rawDisp.outcomeId === target.outcomeId, 'INVALID_CLINICAL_STATE', `${path}.outcomeId`, '接受处置的结局与目标定义不一致。');
            const expectedStatus: Record<typeof target.kind, ClinicalEncounterState['status']> = {
              admit: 'admitted', refer: 'referred', discharge: 'discharged', 'transfer-out': 'transferred-out',
            };
            check(rec.status === expectedStatus[target.kind], 'INVALID_CLINICAL_STATE', `${encPath}.status`, '已接受处置与遭遇状态不一致。');
          } else if (target && rawDisp.status === 'rejected') {
            check(rawDisp.outcomeId === target.rejectionOutcomeId, 'INVALID_CLINICAL_STATE', `${path}.outcomeId`, '拒绝处置的结局与目标定义不一致。');
          }
        } else {
          check(rawDisp.status === 'cancelled', 'INVALID_CLINICAL_STATE', `${path}.status`, '处置状态非法。');
        }
      }
      check(pendingDispositions <= 1, 'INVALID_CLINICAL_STATE', `${encPath}.dispositions`, '同一遭遇最多一个待决处置。');
      check(rec.status === 'active' || pendingDispositions === 0, 'INVALID_CLINICAL_STATE', `${encPath}.status`, '已结束遭遇不能保留待决处置。');
      const expectedEvolution = definition.evolutionRules.map((item) => item.id);
      check(
        Array.isArray(rec.evolutionOrder) &&
          rec.evolutionOrder.length === expectedEvolution.length &&
          expectedEvolution.every((id, index) => rec.evolutionOrder[index] === id) &&
          expectedEvolution.every((id) => isRecord(rec.evolution[id])),
        'INVALID_CLINICAL_STATE',
        `${encPath}.evolution`,
        '演变规则运行态与病例定义不一致。',
      );
      for (const rule of definition.evolutionRules) {
        const ruleState = rec.evolution[rule.id];
        if (!isRecord(ruleState)) continue;
        check(['pending', 'fired', 'expired'].includes(String(ruleState.status)), 'INVALID_CLINICAL_STATE', `${encPath}.evolution.${rule.id}.status`, '演变规则状态非法。');
        if (ruleState.status === 'fired') {
          check(isInt(ruleState.firedAtMinute) && ruleState.firedAtMinute <= clock, 'INVALID_CLINICAL_STATE', `${encPath}.evolution.${rule.id}.firedAtMinute`, '触发时间非法。');
          if (isInt(raw.startedAtMinute) && isInt(ruleState.firedAtMinute)) {
            check(ruleState.firedAtMinute - raw.startedAtMinute >= rule.earliestMinute && (rule.latestMinute === undefined || ruleState.firedAtMinute - raw.startedAtMinute <= rule.latestMinute), 'INVALID_CLINICAL_STATE', `${encPath}.evolution.${rule.id}.firedAtMinute`, '触发时间不在规则窗口内。');
          }
        }
      }
      if (raw.status === 'active') {
        const started = isInt(raw.startedAtMinute) ? raw.startedAtMinute : 0;
        for (const rule of definition.evolutionRules) {
          if (rule.latestMinute !== undefined) {
            const state = rec.evolution[rule.id];
            if (isRecord(state)) {
              check(ruleStateIsTimely(state, started + rule.latestMinute, clock), 'INVALID_CLINICAL_STATE', `${encPath}.evolution.${rule.id}.status`, '超过最晚时间窗后演变规则仍待决。');
            }
          }
        }
      }
    }
    check(
      rec.lastReassessmentAtMinute === null || (isInt(rec.lastReassessmentAtMinute) && rec.lastReassessmentAtMinute <= clock),
      'INVALID_CLINICAL_STATE',
      `${encPath}.lastReassessmentAtMinute`,
      '再评估时间非法。',
    );
  }
  check(nextSequence > maxSuffix.value, 'CLINICAL_SEQUENCE_MISMATCH', 'nextSequence', 'nextSequence 必须大于已使用的序号。');

  if (Array.isArray(input.journal)) {
    input.journal.forEach((rawEvent, index) => {
      const path = `journal[${index}]`;
      if (!isRecord(rawEvent)) {
        add('INVALID_CLINICAL_STATE', path, '事件必须是对象。');
        return;
      }
      check(isInt(rawEvent.atMinute) && rawEvent.atMinute <= clock, 'INVALID_CLINICAL_STATE', `${path}.atMinute`, '事件时间必须在 0..clockMinute 内。');
      check(isEnum(rawEvent.type, CLINICAL_EVENT_TYPES), 'INVALID_CLINICAL_STATE', `${path}.type`, '事件类型非法。');
      check(rawEvent.encounterId === undefined || isText(rawEvent.encounterId), 'INVALID_CLINICAL_STATE', `${path}.encounterId`, 'encounterId 必须是非空字符串。');
      check(rawEvent.refId === undefined || isText(rawEvent.refId), 'INVALID_CLINICAL_STATE', `${path}.refId`, 'refId 必须是非空字符串。');
    });
  }
  return issues;
}

function ruleStateIsTimely(state: Record<string, unknown>, latestAt: number, clock: number): boolean {
  if (state.status === 'fired' || state.status === 'expired') return true;
  if (state.status !== 'pending') return false;
  // 无 guard 的规则在窗口内必触发，因此最晚时刻后仍未触发同样不合法。
  return latestAt > clock;
}
