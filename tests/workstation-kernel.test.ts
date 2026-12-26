import { describe, expect, it } from 'vitest';
import {
  advanceWorkstationTime,
  acknowledgeWorkstationCriticalAlert,
  acknowledgeWorkstationResult,
  cancelWorkstationTransaction,
  createWorkstationDraft,
  createWorkstationState,
  evaluateMedicationSafety,
  getWorkstationReadModel,
  getWorkstationTasks,
  raiseWorkstationCriticalAlert,
  reviewWorkstationTransaction,
  submitWorkstationTransaction,
  updateWorkstationDraft,
  WorkstationRuleError,
  type WorkstationRuleErrorCode,
} from '../src/workstation/kernel';
import {
  WORKSTATION_CATALOG_SCHEMA_VERSION,
  type WorkstationCatalog,
} from '../src/content/workstationSchema';
import {
  WORKSTATION_SCHEMA_VERSION,
  type WorkstationActor,
  type WorkstationMedicationContext,
  type WorkstationOrderPayload,
  type WorkstationState,
} from '../src/domain/workstation';

/**
 * 合成测试夹具：条目名、剂量和时间只验证数据结构，不是药品说明、剂量建议或临床路径。
 * 正式目录必须来自医学审校；这里没有任何真实药品标识或患者数据。
 */
const SOURCE = {
  kind: 'original' as const,
  attribution: '工作站合成测试夹具（非医学规则）',
  license: 'CC0-1.0',
};
const CATALOG: WorkstationCatalog = {
  schemaVersion: WORKSTATION_CATALOG_SCHEMA_VERSION,
  id: 'catalog.synthetic.workstation-test',
  label: '工作站合成测试目录（占位）',
  reviewStatus: 'placeholder',
  source: SOURCE,
  vocabularies: {
    doseUnits: [{ id: 'unit.synthetic-a', label: '合成单位 A' }],
    routes: [{ id: 'route.synthetic', label: '合成途径' }],
    frequencies: [{ id: 'freq.synthetic', label: '合成频次' }],
  },
  medications: [
    {
      id: 'med.synthetic-a',
      label: '合成条目 A',
      reviewStatus: 'placeholder',
      source: SOURCE,
      reviewRequirement: 'none',
      timingByPriority: {
        routine: { executionDelayMinutes: 5, activeDurationMinutes: 60 },
        urgent: { executionDelayMinutes: 2, activeDurationMinutes: 30 },
      },
      allowedDoseUnitIds: ['unit.synthetic-a'],
      allowedRouteIds: ['route.synthetic'],
      allowedFrequencyIds: ['freq.synthetic'],
    },
    {
      id: 'med.synthetic-b',
      label: '合成条目 B',
      reviewStatus: 'placeholder',
      source: SOURCE,
      reviewRequirement: 'supervisor',
      timingByPriority: {
        routine: { executionDelayMinutes: 3, activeDurationMinutes: 30 },
        urgent: { executionDelayMinutes: 1, activeDurationMinutes: 10 },
      },
      allowedDoseUnitIds: ['unit.synthetic-a'],
      allowedRouteIds: ['route.synthetic'],
      allowedFrequencyIds: ['freq.synthetic'],
    },
  ],
  generalOrders: [
    {
      id: 'order.synthetic-temp',
      label: '合成临时医嘱',
      reviewStatus: 'placeholder',
      source: SOURCE,
      reviewRequirement: 'none',
      timingByPriority: {
        routine: { executionDelayMinutes: 2 },
        urgent: { executionDelayMinutes: 0 },
      },
    },
    {
      id: 'order.synthetic-long',
      label: '合成长期医嘱',
      reviewStatus: 'placeholder',
      source: SOURCE,
      reviewRequirement: 'none',
      timingByPriority: {
        routine: { executionDelayMinutes: 1, activeDurationMinutes: 30 },
        urgent: { executionDelayMinutes: 0 },
      },
    },
  ],
  services: [
    {
      id: 'lab.synthetic-result',
      type: 'lab',
      label: '合成检验条目',
      reviewStatus: 'placeholder',
      source: SOURCE,
      reviewRequirement: 'none',
      resultMode: 'required',
      timingByPriority: {
        routine: { executionDelayMinutes: 5, resultDelayMinutes: 30 },
        urgent: { executionDelayMinutes: 1, resultDelayMinutes: 10 },
      },
    },
    {
      id: 'imaging.synthetic-immediate',
      type: 'imaging',
      label: '合成检查条目',
      reviewStatus: 'placeholder',
      source: SOURCE,
      reviewRequirement: 'none',
      resultMode: 'none',
      timingByPriority: {
        routine: { executionDelayMinutes: 0 },
        urgent: { executionDelayMinutes: 0 },
      },
    },
    {
      id: 'consult.synthetic',
      type: 'consult',
      label: '合成会诊条目',
      reviewStatus: 'placeholder',
      source: SOURCE,
      reviewRequirement: 'supervisor',
      resultMode: 'none',
      timingByPriority: {
        routine: { executionDelayMinutes: 4 },
        urgent: { executionDelayMinutes: 1 },
      },
    },
  ],
  safetyRules: [
    {
      id: 'rule.synthetic-block',
      kind: 'allergy',
      severity: 'blocking',
      medicationIds: ['med.synthetic-a'],
      allergenIds: ['allergen.synthetic'],
      messageKey: 'fixture.block',
      reviewStatus: 'placeholder',
      source: SOURCE,
    },
    {
      id: 'rule.synthetic-warn',
      kind: 'interaction',
      severity: 'warning',
      medicationIdA: 'med.synthetic-b',
      medicationIdB: 'med.synthetic-active',
      messageKey: 'fixture.warn',
      reviewStatus: 'placeholder',
      source: SOURCE,
    },
    {
      id: 'rule.synthetic-range',
      kind: 'dose-range',
      severity: 'warning',
      medicationId: 'med.synthetic-b',
      doseUnitId: 'unit.synthetic-a',
      minDose: 1,
      maxDose: 9,
      messageKey: 'fixture.range',
      reviewStatus: 'placeholder',
      source: SOURCE,
    },
  ],
};

const NURSE: WorkstationActor = { actorId: 'actor.resident', role: 'clinician' };
const SUPERVISOR: WorkstationActor = { actorId: 'actor.supervisor', role: 'supervisor' };
const OTHER_SUPERVISOR: WorkstationActor = { actorId: 'actor.supervisor-2', role: 'supervisor' };
const SYSTEM: WorkstationActor = { actorId: 'actor.system', role: 'system' };

const MED_A = (dose = 2, orderDuration: 'temporary' | 'long-term' = 'long-term'): Extract<WorkstationOrderPayload, { type: 'medication' }> => ({
  type: 'medication',
  orderDuration,
  medicationId: 'med.synthetic-a',
  dose,
  doseUnitId: 'unit.synthetic-a',
  routeId: 'route.synthetic',
  frequencyId: 'freq.synthetic',
});
const MED_B = (dose = 5): Extract<WorkstationOrderPayload, { type: 'medication' }> => ({
  type: 'medication',
  orderDuration: 'temporary',
  medicationId: 'med.synthetic-b',
  dose,
  doseUnitId: 'unit.synthetic-a',
  routeId: 'route.synthetic',
  frequencyId: 'freq.synthetic',
});
const LAB = (): WorkstationOrderPayload => ({ type: 'lab', serviceId: 'lab.synthetic-result' });
const CONSULT = (): WorkstationOrderPayload => ({
  type: 'consult',
  serviceId: 'consult.synthetic',
  reason: '合成测试理由，非临床建议',
});

function draft(state: WorkstationState, payload: WorkstationOrderPayload, atMinute = state.clockMinute, priority: 'routine' | 'urgent' = 'routine'): WorkstationState {
  return createWorkstationDraft(state, CATALOG, {
    atMinute,
    actor: NURSE,
    encounterId: 'encounter.synthetic-1',
    payload,
    priority,
  });
}

function submit(state: WorkstationState, transactionId: string, atMinute = state.clockMinute, context?: WorkstationMedicationContext): WorkstationState {
  return submitWorkstationTransaction(state, CATALOG, { atMinute, actor: NURSE, transactionId, medicationContext: context });
}

function expectRuleError(action: () => unknown, code: WorkstationRuleErrorCode): void {
  let thrown: unknown;
  try {
    action();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(WorkstationRuleError);
  expect((thrown as WorkstationRuleError).code).toBe(code);
}

describe('工作站事务内核（v1 合成夹具）', () => {
  it('草稿→提交→执行→长期医嘱到点结束，且审计/修订不改原状态', () => {
    const initial = createWorkstationState(0);
    const before = JSON.stringify(initial);
    const created = draft(initial, MED_A(2, 'long-term'));
    expect(JSON.stringify(initial)).toBe(before);
    expect(created.schemaVersion).toBe(WORKSTATION_SCHEMA_VERSION);
    expect(created.transactions).toHaveLength(1);
    expect(created.transactions[0]).toMatchObject({ id: 'ws-0001', sequence: 1, status: 'DRAFT', encounterId: 'encounter.synthetic-1' });
    expect(created.transactions[0]!.signature).toBeUndefined();

    const submitted = submit(created, 'ws-0001');
    expect(created.transactions[0]!.status).toBe('DRAFT');
    expect(submitted.transactions[0]).toMatchObject({
      status: 'PENDING_EXECUTION',
      submittedAtMinute: 0,
      executionDueAtMinute: 5,
      signature: { statementId: 'submission', signerId: 'actor.resident', signedAtMinute: 0 },
      review: { required: false, status: 'not-required', records: [] },
    });

    expectRuleError(() => updateWorkstationDraft(submitted, CATALOG, {
      atMinute: 0,
      actor: NURSE,
      transactionId: 'ws-0001',
      payload: MED_A(3),
      priority: 'routine',
    }), 'WORKSTATION_INVALID_TRANSITION');

    const waiting = advanceWorkstationTime(submitted, CATALOG, 4);
    expect(waiting.clockMinute).toBe(4);
    expect(waiting.transactions[0]!.status).toBe('PENDING_EXECUTION');
    const active = advanceWorkstationTime(waiting, CATALOG, 5);
    expect(active.transactions[0]).toMatchObject({ status: 'ACTIVE', executedAtMinute: 5, plannedStopAtMinute: 65 });
    expect(active.transactions[0]!.completedAtMinute).toBeUndefined();
    expect(getWorkstationTasks(active)).toEqual([]);

    const stopped = cancelWorkstationTransaction(active, { atMinute: 5, actor: NURSE, transactionId: 'ws-0001', reason: 'synthetic stop reason' });
    expect(stopped.transactions[0]).toMatchObject({
      status: 'CANCELLED',
      cancellation: { kind: 'stop', fromStatus: 'ACTIVE', reason: 'synthetic stop reason', by: 'actor.resident', atMinute: 5 },
    });
    expect(stopped.transactions[0]!.audit.at(-1)).toMatchObject({ action: 'cancelled', fromStatus: 'ACTIVE', toStatus: 'CANCELLED' });
    expect(advanceWorkstationTime(stopped, CATALOG, 500).transactions[0]!.status).toBe('CANCELLED');
  });

  it('不同优先级读取各自时间盒，支持跨夜和零延迟事件在同一分钟级联', () => {
    let state = draft(createWorkstationState(1435), MED_A(2, 'long-term'), 1435, 'urgent');
    state = submit(state, 'ws-0001', 1435);
    expect(state.transactions[0]!.executionDueAtMinute).toBe(1437);
    state = advanceWorkstationTime(state, CATALOG, 1437);
    expect(state.transactions[0]).toMatchObject({ status: 'ACTIVE', plannedStopAtMinute: 1467 });
    state = advanceWorkstationTime(state, CATALOG, 1468);
    expect(state.transactions[0]).toMatchObject({ status: 'COMPLETED', completedAtMinute: 1467 });
    expect(state.transactions[0]!.audit.map((event) => event.action)).toEqual(['created', 'submitted', 'activated', 'completed']);
    expect(state.clockMinute).toBe(1468);

    let zero = createWorkstationState(2880);
    zero = draft(zero, { type: 'imaging', serviceId: 'imaging.synthetic-immediate' }, 2880);
    zero = submit(zero, 'ws-0001', 2880);
    const advanced = advanceWorkstationTime(zero, CATALOG, 2881);
    expect(advanced.transactions[0]).toMatchObject({ status: 'COMPLETED', executedAtMinute: 2880, completedAtMinute: 2880 });
    expect(advanced.clockMinute).toBe(2881);
    expectRuleError(() => advanceWorkstationTime(advanced, CATALOG, 2880), 'WORKSTATION_INVALID_COMMAND');
  });

  it('检验异步回传：到执行时刻才排结果，到结果时刻只有回传标记，必须显式确认才完成', () => {
    let state = draft(createWorkstationState(600), LAB(), 600);
    state = submit(state, 'ws-0001', 600);
    expect(state.transactions[0]).toMatchObject({ status: 'PENDING_EXECUTION', executionDueAtMinute: 605 });
    expect(state.transactions[0]!.resultDueAtMinute).toBeUndefined();
    state = advanceWorkstationTime(state, CATALOG, 604);
    expect(state.transactions[0]!.status).toBe('PENDING_EXECUTION');
    state = advanceWorkstationTime(state, CATALOG, 605);
    expect(state.transactions[0]).toMatchObject({ status: 'PENDING_RESULT', executedAtMinute: 605, resultDueAtMinute: 635 });
    expect(state.transactions[0]!.result).toBeUndefined();
    expect(getWorkstationTasks(state)).toMatchObject([{ kind: 'awaiting-result', dueAtMinute: 635, priority: 'routine' }]);

    state = advanceWorkstationTime(state, CATALOG, 634);
    expect(state.transactions[0]!.status).toBe('PENDING_RESULT');
    state = advanceWorkstationTime(state, CATALOG, 635);
    expect(state.transactions[0]).toMatchObject({ status: 'RESULTED', resultReturnedAtMinute: 635, result: { returnedAtMinute: 635 } });
    expect(state.transactions[0]!.result?.resultRef).toBeUndefined();
    expect(state.transactions[0]!.completedAtMinute).toBeUndefined();
    expect(getWorkstationTasks(state)).toMatchObject([{ kind: 'result-unacknowledged' }]);

    const afterNight = advanceWorkstationTime(state, CATALOG, 2100);
    expect(afterNight.transactions[0]!.status).toBe('RESULTED');
    expect(afterNight.clockMinute).toBe(2100);
    expect(afterNight.transactions[0]!.result).toEqual({ returnedAtMinute: 635 });
  });

  it('结果确认需匹配时钟；确认后的返回引用不被内核伪造，且重复确认被拒绝', () => {
    let state = draft(createWorkstationState(0), LAB());
    state = submit(state, 'ws-0001');
    state = advanceWorkstationTime(state, CATALOG, 35);
    expect(state.transactions[0]!.status).toBe('RESULTED');
    expectRuleError(
      () => acknowledgeWorkstationResult(state, { atMinute: 36, actor: NURSE, transactionId: 'ws-0001' }),
      'WORKSTATION_STATE_CONFLICT',
    );
    const completed = acknowledgeWorkstationResult(state, { atMinute: 35, actor: NURSE, transactionId: 'ws-0001', note: 'synthetic note' });
    expect(completed.transactions[0]).toMatchObject({
      status: 'COMPLETED',
      completedAtMinute: 35,
      result: { returnedAtMinute: 35, acknowledgedBy: 'actor.resident', acknowledgedAtMinute: 35, acknowledgementNote: 'synthetic note' },
    });
    expect(completed.transactions[0]!.result?.resultRef).toBeUndefined();
    expect(state.transactions[0]!.status).toBe('RESULTED');
    expectRuleError(() => acknowledgeWorkstationResult(completed, { atMinute: 35, actor: NURSE, transactionId: 'ws-0001' }), 'WORKSTATION_INVALID_TRANSITION');
  });

  it('上级审核：草稿不可擅自签，提交人不能自审；退回可修订重提，批准后按新签时刻排执行', () => {
    let state = draft(createWorkstationState(10), MED_B(5), 10);
    state = submit(state, 'ws-0001', 10);
    expect(state.transactions[0]).toMatchObject({
      status: 'PENDING_REVIEW',
      review: { required: true, status: 'pending', records: [{ cycle: 1, decision: 'pending', submittedAtMinute: 10 }] },
      signature: { signerId: 'actor.resident', signedAtMinute: 10 },
    });
    expect(state.transactions[0]!.executionDueAtMinute).toBeUndefined();
    expect(getWorkstationTasks(state)).toMatchObject([{ kind: 'awaiting-review', priority: 'routine' }]);

    const selfReviewer: WorkstationActor = { actorId: 'actor.resident', role: 'supervisor' };
    expectRuleError(
      () => reviewWorkstationTransaction(state, CATALOG, { atMinute: 10, actor: selfReviewer, transactionId: 'ws-0001', decision: 'approve' }),
      'WORKSTATION_SELF_REVIEW',
    );
    expectRuleError(
      () => reviewWorkstationTransaction(state, CATALOG, { atMinute: 10, actor: NURSE, transactionId: 'ws-0001', decision: 'approve' }),
      'WORKSTATION_FORBIDDEN',
    );
    const at12 = advanceWorkstationTime(state, CATALOG, 12);
    const returned = reviewWorkstationTransaction(at12, CATALOG, {
      atMinute: 12,
      actor: SUPERVISOR,
      transactionId: 'ws-0001',
      decision: 'return',
      comment: 'synthetic revision request',
    });
    expect(returned.transactions[0]).toMatchObject({
      status: 'RETURNED',
      review: { required: true, status: 'returned', records: [{ cycle: 1, decision: 'returned', reviewerId: 'actor.supervisor', decidedAtMinute: 12, comment: 'synthetic revision request' }] },
    });
    expect(returned.transactions[0]!.executionDueAtMinute).toBeUndefined();
    expect(getWorkstationTasks(returned)).toMatchObject([{ kind: 'returned' }]);

    const at13 = advanceWorkstationTime(returned, CATALOG, 13);
    const revised = updateWorkstationDraft(at13, CATALOG, {
      atMinute: 13,
      actor: NURSE,
      transactionId: 'ws-0001',
      payload: { ...MED_B(4), orderDuration: 'long-term' },
      priority: 'urgent',
      reason: 'synthetic revision',
    });
    expect(revised.transactions[0]).toMatchObject({
      status: 'DRAFT',
      priority: 'urgent',
      review: { required: true, status: 'returned' },
      revisions: [{ revision: 1, editedAtMinute: 13, actor: NURSE, previousPriority: 'routine', reason: 'synthetic revision' }],
    });
    expect(revised.transactions[0]!.revisions[0]!.previousPayload).toEqual(MED_B(5));
    expect(revised.transactions[0]!.signature).toBeUndefined();
    expect(state.transactions[0]!.status).toBe('PENDING_REVIEW');

    const at14 = advanceWorkstationTime(revised, CATALOG, 14);
    const resubmitted = submit(at14, 'ws-0001', 14);
    expect(resubmitted.transactions[0]).toMatchObject({
      status: 'PENDING_REVIEW',
      submittedAtMinute: 14,
      signature: { signerId: 'actor.resident', signedAtMinute: 14 },
      review: { required: true, status: 'pending', records: [{ cycle: 1, decision: 'returned' }, { cycle: 2, decision: 'pending', submittedAtMinute: 14 }] },
    });
    const at15 = advanceWorkstationTime(resubmitted, CATALOG, 15);
    const approved = reviewWorkstationTransaction(at15, CATALOG, {
      atMinute: 15,
      actor: OTHER_SUPERVISOR,
      transactionId: 'ws-0001',
      decision: 'approve',
    });
    expect(approved.transactions[0]).toMatchObject({
      status: 'PENDING_EXECUTION',
      executionDueAtMinute: 16,
      review: { required: true, status: 'approved', records: [{ cycle: 1, decision: 'returned' }, { cycle: 2, decision: 'approved', reviewerId: 'actor.supervisor-2', decidedAtMinute: 15 }] },
    });
    const at16 = advanceWorkstationTime(approved, CATALOG, 16);
    expect(at16.transactions[0]!.status).toBe('ACTIVE');
    expectRuleError(
      () => reviewWorkstationTransaction(at16, CATALOG, { atMinute: 16, actor: SUPERVISOR, transactionId: 'ws-0001', decision: 'approve' }),
      'WORKSTATION_INVALID_TRANSITION',
    );
  });

  it('权限层可追加审核、不能绕过目录审核；取消/停止需要理由并保留历史', () => {
    let state = draft(createWorkstationState(20), LAB(), 20);
    state = submitWorkstationTransaction(state, CATALOG, {
      atMinute: 20,
      actor: NURSE,
      transactionId: 'ws-0001',
      supervisorReviewRequired: true,
      signatureStatementId: 'fixture.trainee-statement',
    });
    expect(state.transactions[0]).toMatchObject({
      status: 'PENDING_REVIEW',
      signature: { statementId: 'fixture.trainee-statement' },
      review: { required: true, status: 'pending' },
    });
    expectRuleError(
      () => cancelWorkstationTransaction(state, { atMinute: 20, actor: NURSE, transactionId: 'ws-0001', reason: '   ' }),
      'WORKSTATION_INVALID_COMMAND',
    );
    const at21 = advanceWorkstationTime(state, CATALOG, 21);
    const cancelled = cancelWorkstationTransaction(at21, { atMinute: 21, actor: NURSE, transactionId: 'ws-0001', reason: 'synthetic cancel' });
    expect(cancelled.transactions[0]).toMatchObject({
      status: 'CANCELLED',
      cancellation: { kind: 'cancel', fromStatus: 'PENDING_REVIEW', reason: 'synthetic cancel' },
    });
    expect(cancelled.transactions[0]!.review.records).toEqual([{ cycle: 1, decision: 'pending', submittedAtMinute: 20 }]);
    expectRuleError(() => reviewWorkstationTransaction(cancelled, CATALOG, { atMinute: 21, actor: SUPERVISOR, transactionId: 'ws-0001', decision: 'approve' }), 'WORKSTATION_INVALID_TRANSITION');
    expect(advanceWorkstationTime(cancelled, CATALOG, 500).transactions[0]!.status).toBe('CANCELLED');

    let consult = draft(createWorkstationState(0), CONSULT());
    consult = submitWorkstationTransaction(consult, CATALOG, {
      atMinute: 0,
      actor: NURSE,
      transactionId: 'ws-0001',
      supervisorReviewRequired: false,
    });
    expect(consult.transactions[0]!.status).toBe('PENDING_REVIEW');
    expect(consult.transactions[0]!.review.required).toBe(true);
  });

  it('安全规则：blocking 不可覆盖；warning 必须逐条确认且有理由，确认内容与告警入审计链', () => {
    const checkOnly = draft(createWorkstationState(30), MED_A(2), 30);
    expect(evaluateMedicationSafety(CATALOG, checkOnly.transactions[0]!.payload, { allergenIds: ['allergen.synthetic'] })).toMatchObject([
      { ruleId: 'rule.synthetic-block', severity: 'blocking', requiresOverrideReason: false },
    ]);
    expectRuleError(
      () => submit(checkOnly, 'ws-0001', 30, { allergenIds: ['allergen.synthetic'] }),
      'WORKSTATION_SAFETY_BLOCKED',
    );
    expect(evaluateMedicationSafety(CATALOG, checkOnly.transactions[0]!.payload)).toEqual([]);
    expectRuleError(
      () => submitWorkstationTransaction(checkOnly, CATALOG, {
        atMinute: 30,
        actor: NURSE,
        transactionId: 'ws-0001',
        medicationContext: { allergenIds: ['allergen.synthetic'] },
        safetyOverride: { acknowledgedRuleIds: ['rule.synthetic-block'], reason: 'synthetic override attempt' },
      }),
      'WORKSTATION_SAFETY_BLOCKED',
    );

    const warns = draft(createWorkstationState(40), MED_B(12), 40);
    const context = { activeMedicationIds: ['med.synthetic-active'] };
    expect(evaluateMedicationSafety(CATALOG, warns.transactions[0]!.payload, context).map((alert) => alert.ruleId)).toEqual([
      'rule.synthetic-warn',
      'rule.synthetic-range',
    ]);
    for (const override of [
      undefined,
      { acknowledgedRuleIds: ['rule.synthetic-warn'], reason: 'synthetic' },
      { acknowledgedRuleIds: ['rule.synthetic-warn', 'rule.synthetic-range'], reason: '   ' },
    ]) {
      expectRuleError(
        () => submitWorkstationTransaction(warns, CATALOG, { atMinute: 40, actor: NURSE, transactionId: 'ws-0001', medicationContext: context, ...(override ? { safetyOverride: override } : {}) }),
        'WORKSTATION_SAFETY_ACK_REQUIRED',
      );
    }
    const submitted = submitWorkstationTransaction(warns, CATALOG, {
      atMinute: 40,
      actor: NURSE,
      transactionId: 'ws-0001',
      medicationContext: context,
      safetyOverride: { acknowledgedRuleIds: ['rule.synthetic-warn', 'rule.synthetic-range'], reason: 'synthetic documented reason' },
    });
    expect(submitted.transactions[0]!.safety).toEqual({
      alerts: [
        { ruleId: 'rule.synthetic-warn', severity: 'warning', messageKey: 'fixture.warn', requiresOverrideReason: true },
        { ruleId: 'rule.synthetic-range', severity: 'warning', messageKey: 'fixture.range', requiresOverrideReason: true },
      ],
      overrides: [{ ruleIds: ['rule.synthetic-warn', 'rule.synthetic-range'], reason: 'synthetic documented reason', by: 'actor.resident', atMinute: 40 }],
    });
    expect(submitted.transactions[0]!.status).toBe('PENDING_REVIEW');
    expect(getWorkstationTasks(submitted).map((task) => task.kind)).toContain('awaiting-review');
  });

  it('目录引用/字段校验：未知条目、类型错配、非法剂量/时间均在状态外被拒绝', () => {
    const initial = createWorkstationState(0);
    const badPayloads: unknown[] = [
      { type: 'unknown' },
      { ...MED_A(), medicationId: 'missing' },
      { ...MED_A(), dose: 0 },
      { ...MED_A(), dose: Number.POSITIVE_INFINITY },
      { ...MED_A(), doseUnitId: 'unit.missing' },
      { ...MED_A(), routeId: 'route.missing' },
      { ...MED_A(), frequencyId: 'freq.missing' },
      { ...LAB(), serviceId: 'imaging.synthetic-immediate' },
      { ...CONSULT(), reason: '  ' },
    ];
    for (const payload of badPayloads) {
      let error: unknown;
      try {
        createWorkstationDraft(initial, CATALOG, { atMinute: 0, actor: NURSE, encounterId: 'encounter.synthetic-1', payload: payload as WorkstationOrderPayload, priority: 'routine' });
      } catch (caught) {
        error = caught;
      }
      expect(error).toBeInstanceOf(WorkstationRuleError);
    }
    expect(initial.transactions).toEqual([]);

    const missingTiming = structuredClone(CATALOG);
    delete (missingTiming.medications[0]!.timingByPriority as Partial<typeof missingTiming.medications[0]['timingByPriority']>).urgent;
    const validDraft = draft(initial, MED_A(), 0, 'urgent');
    expectRuleError(
      () => submitWorkstationTransaction(validDraft, missingTiming, { atMinute: 0, actor: NURSE, transactionId: 'ws-0001' }),
      'WORKSTATION_INVALID_CATALOG',
    );
    expectRuleError(
      () => createWorkstationDraft(initial, missingTiming, { atMinute: 0, actor: NURSE, encounterId: 'encounter.synthetic-1', payload: MED_A(), priority: 'urgent' }),
      'WORKSTATION_INVALID_CATALOG',
    );
    const negativeTiming = structuredClone(CATALOG);
    negativeTiming.services[0]!.timingByPriority.routine.resultDelayMinutes = -1;
    expectRuleError(() => draftWithCatalog(initial, negativeTiming, LAB()), 'WORKSTATION_INVALID_CATALOG');
    const missingResultDelay = structuredClone(CATALOG);
    delete missingResultDelay.services[0]!.timingByPriority.routine.resultDelayMinutes;
    expectRuleError(() => draftWithCatalog(initial, missingResultDelay, LAB()), 'WORKSTATION_INVALID_CATALOG');
    expectRuleError(() => createWorkstationState(-1), 'WORKSTATION_INVALID_COMMAND');
  });

  it('危急值提醒：临床角色不可伪造，系统/服务可触发，待办置顶且确认后消失', () => {
    let state = draft(createWorkstationState(700), LAB(), 700);
    state = submit(state, 'ws-0001', 700);
    const alertInput = {
      atMinute: 700,
      alertId: 'alert.synthetic-1',
      encounterId: 'encounter.synthetic-1',
      transactionId: 'ws-0001',
      kind: 'critical-result' as const,
      messageKey: 'fixture.alert',
    };
    expectRuleError(() => raiseWorkstationCriticalAlert(state, { ...alertInput, actor: NURSE }), 'WORKSTATION_FORBIDDEN');
    expectRuleError(() => raiseWorkstationCriticalAlert(state, { ...alertInput, actor: SYSTEM, messageKey: '  ' }), 'WORKSTATION_INVALID_ALERT');
    expectRuleError(() => raiseWorkstationCriticalAlert(state, { ...alertInput, actor: SYSTEM, transactionId: 'missing' }), 'WORKSTATION_INVALID_ALERT');

    const alerted = raiseWorkstationCriticalAlert(state, { ...alertInput, actor: SYSTEM, sourceRef: 'clinical-rule.synthetic' });
    expect(state.criticalAlerts).toEqual([]);
    expect(alerted.criticalAlerts).toEqual([{
      id: 'alert.synthetic-1',
      encounterId: 'encounter.synthetic-1',
      transactionId: 'ws-0001',
      kind: 'critical-result',
      messageKey: 'fixture.alert',
      sourceRef: 'clinical-rule.synthetic',
      raisedAtMinute: 700,
    }]);
    expectRuleError(() => raiseWorkstationCriticalAlert(alerted, { ...alertInput, actor: SYSTEM }), 'WORKSTATION_INVALID_ALERT');
    const tasks = getWorkstationTasks(alerted);
    expect(tasks[0]).toEqual({
      id: 'alert:alert.synthetic-1',
      kind: 'critical-alert',
      priority: 'critical',
      encounterId: 'encounter.synthetic-1',
      alertId: 'alert.synthetic-1',
      transactionId: 'ws-0001',
      overdue: false,
      messageKey: 'fixture.alert',
    });
    expect(getWorkstationReadModel(alerted).unacknowledgedCriticalAlertCount).toBe(1);
    expectRuleError(() => acknowledgeWorkstationCriticalAlert(alerted, { atMinute: 700, actor: SYSTEM, alertId: 'alert.synthetic-1' }), 'WORKSTATION_FORBIDDEN');
    expectRuleError(() => acknowledgeWorkstationCriticalAlert(alerted, { atMinute: 701, actor: NURSE, alertId: 'alert.synthetic-1' }), 'WORKSTATION_STATE_CONFLICT');
    const acknowledged = acknowledgeWorkstationCriticalAlert(alerted, { atMinute: 700, actor: NURSE, alertId: 'alert.synthetic-1', note: 'synthetic readback' });
    expect(acknowledged.criticalAlerts[0]!.acknowledged).toEqual({ by: 'actor.resident', atMinute: 700, note: 'synthetic readback' });
    expect(getWorkstationReadModel(acknowledged).unacknowledgedCriticalAlertCount).toBe(0);
    expect(getWorkstationTasks(acknowledged).some((task) => task.kind === 'critical-alert')).toBe(false);
    expectRuleError(() => acknowledgeWorkstationCriticalAlert(acknowledged, { atMinute: 700, actor: NURSE, alertId: 'alert.synthetic-1' }), 'WORKSTATION_INVALID_ALERT');
    expect(alerted.criticalAlerts[0]!.acknowledged).toBeUndefined();
  });

  it('修改草稿与取消+软引用替代都留痕；同分钟按到期/事件优先级/序号确定性结算', () => {
    let state = draft(createWorkstationState(0), MED_A(2, 'temporary'));
    const edited = updateWorkstationDraft(state, CATALOG, {
      atMinute: 0,
      actor: NURSE,
      transactionId: 'ws-0001',
      payload: MED_A(3, 'temporary'),
      priority: 'urgent',
      reason: 'synthetic edit',
    });
    expect(state.transactions[0]).toMatchObject({ priority: 'routine', payload: { ...MED_A(2, 'temporary') } });
    expect(edited.transactions[0]).toMatchObject({
      status: 'DRAFT',
      priority: 'urgent',
      revisions: [{ revision: 1, previousPriority: 'routine', previousPayload: MED_A(2, 'temporary'), reason: 'synthetic edit' }],
    });
    expectRuleError(() => updateWorkstationDraft(edited, CATALOG, {
      atMinute: 0,
      actor: NURSE,
      transactionId: 'ws-0001',
      payload: MED_A(3, 'temporary'),
      priority: 'urgent',
    }), 'WORKSTATION_INVALID_DRAFT');

    // 事务 1 取消并由事务 2 替代；事务 2 为即将到期的检验；事务 3 为会在同一分钟到期的新检验。
    const at1 = advanceWorkstationTime(edited, CATALOG, 1);
    const cancelled = cancelWorkstationTransaction(at1, { atMinute: 1, actor: NURSE, transactionId: 'ws-0001', reason: 'synthetic replacement' });
    let replaced = createWorkstationDraft(cancelled, CATALOG, {
      atMinute: 1,
      actor: NURSE,
      encounterId: 'encounter.synthetic-1',
      payload: LAB(),
      priority: 'routine',
      replacesTransactionId: 'ws-0001',
    });
    expect(replaced.transactions[1]).toMatchObject({ id: 'ws-0002', replacesTransactionId: 'ws-0001', status: 'DRAFT' });
    expect(replaced.transactions[0]).toMatchObject({ status: 'CANCELLED', cancellation: { kind: 'cancel', reason: 'synthetic replacement' } });
    replaced = submit(replaced, 'ws-0002', 1);
    replaced = draft(replaced, LAB(), 1, 'urgent');
    replaced = submit(replaced, 'ws-0003', 1);
    // ws-0002: execute@6, result@36；ws-0003: execute@2, result@12。推进至36，最后事件应为 ws-0002 的结果回传。
    const later = advanceWorkstationTime(replaced, CATALOG, 36);
    expect(later.transactions.find((item) => item.id === 'ws-0002')!.status).toBe('RESULTED');
    expect(later.transactions.find((item) => item.id === 'ws-0003')!).toMatchObject({ status: 'RESULTED', resultReturnedAtMinute: 12 });
    const returnedEvents = later.transactions
      .flatMap((transaction) => transaction.audit.filter((event) => event.toStatus === 'RESULTED').map((event) => ({ id: transaction.id, atMinute: event.atMinute })))
      .sort((a, b) => a.atMinute - b.atMinute);
    expect(returnedEvents).toEqual([{ id: 'ws-0003', atMinute: 12 }, { id: 'ws-0002', atMinute: 36 }]);
    expectRuleError(() => createWorkstationDraft(replaced, CATALOG, {
      atMinute: 1,
      actor: NURSE,
      encounterId: 'encounter.synthetic-other',
      payload: MED_A(),
      priority: 'routine',
      replacesTransactionId: 'ws-0001',
    }), 'WORKSTATION_INVALID_DRAFT');
  });

  it('待办派生：草稿/待审核/待执行/待回传/回传未确认按危急>紧急>常规排序，逾期只以派生标志表示', () => {
    let state = draft(createWorkstationState(100), MED_A(2, 'temporary'));
    state = draft(state, LAB(), 100, 'urgent');
    state = submit(state, 'ws-0002', 100);
    // 时钟推进到 106：urgent 检验执行于101→结果到期111；临时常规用药执行于105→完成；草稿仍在。
    state = advanceWorkstationTime(state, CATALOG, 106);
    expect(getWorkstationTasks(state)).toMatchObject([
      { kind: 'awaiting-result', priority: 'urgent', transactionId: 'ws-0002', dueAtMinute: 111, overdue: false },
      { kind: 'draft', priority: 'routine', transactionId: 'ws-0001' },
    ]);
    // 同一时刻保持 awaiting-result，验证逾期是读模型派生值而与状态时钟差有关由状态机保证不会停留到 due 之后。
    state = advanceWorkstationTime(state, CATALOG, 111);
    expect(getWorkstationTasks(state)).toMatchObject([
      { kind: 'result-unacknowledged', priority: 'urgent', transactionId: 'ws-0002', overdue: false },
      { kind: 'draft', priority: 'routine', transactionId: 'ws-0001', overdue: false },
    ]);
    const withAlert = raiseWorkstationCriticalAlert(state, {
      atMinute: 111,
      actor: SYSTEM,
      alertId: 'alert.synthetic-2',
      encounterId: 'encounter.synthetic-1',
      kind: 'clinical-deterioration',
      messageKey: 'fixture.alert',
    });
    expect(getWorkstationTasks(withAlert).map((task) => task.kind)).toEqual(['critical-alert', 'result-unacknowledged', 'draft']);
    // 对刻意构造的旧状态验证 overdue 是派生值而不是写入数据。
    const stale = structuredClone(state);
    stale.clockMinute = 112;
    expect(getWorkstationTasks(stale)[0]).toMatchObject({ kind: 'result-unacknowledged', overdue: false });
    stale.transactions[1]!.status = 'PENDING_EXECUTION';
    stale.transactions[1]!.executionDueAtMinute = 105;
    expect(getWorkstationTasks(stale).find((task) => task.transactionId === 'ws-0002')).toMatchObject({ kind: 'awaiting-execution', overdue: true });
  });
});

function draftWithCatalog(state: WorkstationState, catalog: WorkstationCatalog, payload: WorkstationOrderPayload): WorkstationState {
  return createWorkstationDraft(state, catalog, {
    atMinute: state.clockMinute,
    actor: NURSE,
    encounterId: 'encounter.synthetic-1',
    payload,
    priority: 'routine',
  });
}
