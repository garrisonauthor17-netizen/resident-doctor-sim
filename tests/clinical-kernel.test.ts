import { describe, expect, it } from 'vitest';
import {
  ClinicalTransitionError,
  advanceClinicalRotation,
  advanceClinicalTime,
  completeTemporaryIntervention,
  compileContentPack,
  createClinicalRunState,
  createRun,
  createSaveEnvelope,
  getClinicalPermissionDecision,
  getClinicalRotationSequence,
  orderInvestigation,
  parseSave,
  performAssessment,
  performReassessment,
  requestConsultation,
  requestDisposition,
  serializeSave,
  startClinicalEncounter,
  validateClinicalCatalog,
  validateClinicalRunState,
  validateStoredState,
  type ClinicalCatalog,
  type ClinicalRunState,
} from '../src';
import { clinicalCatalogFixture, packWithClinicalFixture } from './clinicalFixture';

function begin(catalog: ClinicalCatalog = clinicalCatalogFixture()) {
  const started = startClinicalEncounter(createClinicalRunState(catalog), catalog, {
    clinicalCaseId: 'clinical-placeholder',
  });
  return { catalog, encounterId: started.encounterId, state: started.state };
}

function transitionError(run: () => unknown): ClinicalTransitionError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ClinicalTransitionError);
    return error as ClinicalTransitionError;
  }
  throw new Error('预期抛出 ClinicalTransitionError，但调用成功返回。');
}

describe('临床 reference kernel：占位机制夹具', () => {
  it('病史/查体耗时并更新证据；检查延迟释放，复检才得到第二次结果', () => {
    let { catalog, state, encounterId } = begin();
    expect(state.clockMinute).toBe(0);

    state = performAssessment(state, catalog, encounterId, 'history-placeholder');
    let encounter = state.encounters[encounterId]!;
    expect(state.clockMinute).toBe(5);
    expect(encounter.completedAssessmentIds).toEqual(['history-placeholder']);
    expect(encounter.knownFindingIds).toContain('finding-history');
    expect(encounter.hypotheses['hyp-a']).toMatchObject({ score: 2, status: 'considered', evidenceCount: 1 });
    expect(encounter.hypotheses['hyp-b']).toMatchObject({ score: 1, status: 'considered', evidenceCount: 1 });

    state = performAssessment(state, catalog, encounterId, 'exam-placeholder');
    encounter = state.encounters[encounterId]!;
    expect(state.clockMinute).toBe(9);
    expect(encounter.knownFindingIds).toEqual(expect.arrayContaining(['finding-exam', 'finding-history']));
    expect(encounter.hypotheses['hyp-a']).toMatchObject({ score: 3, status: 'considered', evidenceCount: 2 });

    // 开立第一份检查：项目耗时 1 分钟，报告再延迟 4 分钟。
    state = orderInvestigation(state, catalog, encounterId, 'lab-repeat');
    encounter = state.encounters[encounterId]!;
    expect(state.clockMinute).toBe(10);
    expect(encounter.orders[0]).toMatchObject({
      investigationId: 'lab-repeat',
      attempt: 1,
      resultId: 'result-negative',
      orderedAtMinute: 10,
      readyAtMinute: 14,
      status: 'pending',
    });
    expect(encounter.hypotheses['hyp-a']!.score).toBe(3);

    // 13 分钟时尚未出报告；到 14 分钟才释放，且结果虽为 negative，审计标记为假阴性。
    state = advanceClinicalTime(state, catalog, 13);
    encounter = state.encounters[encounterId]!;
    expect(encounter.orders[0]!.status).toBe('pending');
    expect(encounter.hypotheses['hyp-a']!.evidenceCount).toBe(2);
    state = advanceClinicalTime(state, catalog, 14);
    encounter = state.encounters[encounterId]!;
    expect(encounter.orders[0]).toMatchObject({ status: 'released', releasedAtMinute: 14 });
    expect(encounter.hypotheses['hyp-a']).toMatchObject({ score: 2, status: 'considered', evidenceCount: 3 });
    expect(state.journal.filter((event) => event.type === 'investigation-resulted')).toHaveLength(1);

    // 复检：第二次尝试绑定 result-positive，并再次经历执行耗时 + 报告延迟。
    state = orderInvestigation(state, catalog, encounterId, 'lab-repeat');
    expect(state.clockMinute).toBe(15);
    expect(state.encounters[encounterId]!.orders[1]).toMatchObject({
      attempt: 2,
      resultId: 'result-positive',
      orderedAtMinute: 15,
      readyAtMinute: 19,
      status: 'pending',
    });
    state = advanceClinicalTime(state, catalog, 18);
    expect(state.encounters[encounterId]!.hypotheses['hyp-a']!.score).toBe(2);
    state = advanceClinicalTime(state, catalog, 19);
    encounter = state.encounters[encounterId]!;
    expect(encounter.orders[1]).toMatchObject({ status: 'released', releasedAtMinute: 19 });
    expect(encounter.hypotheses['hyp-a']).toMatchObject({ score: 5, status: 'supported', evidenceCount: 4 });

    // 不允许复检的项目在开立第一次后再次开立必须被拒绝。
    state = orderInvestigation(state, catalog, encounterId, 'lab-other');
    state = advanceClinicalTime(state, catalog, 23);
    expect(state.encounters[encounterId]!.orders[2]).toMatchObject({
      resultId: 'result-uncertain',
      status: 'released',
      releasedAtMinute: 22,
    });
    expect(state.clockMinute).toBe(23);
    expect(state.encounters[encounterId]!.hypotheses['hyp-b']).toMatchObject({ score: 3, status: 'supported' });
    expect(() => orderInvestigation(state, catalog, encounterId, 'lab-other')).toThrowError(
      expect.objectContaining({ code: 'INVESTIGATION_NOT_REPEATABLE' }),
    );
  });

  it('证据结论是内容包阈值驱动的，kernel 不自动宣布病名或治愈', () => {
    let { catalog, state, encounterId } = begin();
    state = performAssessment(state, catalog, encounterId, 'history-placeholder');
    state = performAssessment(state, catalog, encounterId, 'exam-placeholder');
    // 即便分数已高，也没有“诊断/治愈”字段被 kernel 自动写入结局。
    expect(state.encounters[encounterId]!.status).toBe('active');
    expect(state.encounters[encounterId]!.hypotheses['hyp-a']!.status).toBe('considered');
    expect(state.encounters[encounterId]!.dispositions).toEqual([]);
  });

  it('会诊有可用性导致的等待期；响应前不能执行受强制会诊约束的处置', () => {
    let { catalog, state, encounterId } = begin();
    expect(getClinicalPermissionDecision(state, catalog, encounterId, 'disposition.request')).toMatchObject({
      allowed: false,
      reason: 'mandatory-escalation-required',
      unmetRuleIds: ['esc-placeholder'],
      requiredConsultServiceIds: ['specialist-service'],
    });
    const denied = transitionError(() => requestDisposition(state, catalog, encounterId, 'target-ward-a'));
    expect(denied.code).toBe('MANDATORY_ESCALATION_REQUIRED');
    expect(denied.ruleIds).toEqual(['esc-placeholder']);
    expect(state.encounters[encounterId]!.dispositions).toHaveLength(0);
    expect(state.clockMinute).toBe(0);

    state = requestConsultation(state, catalog, encounterId, 'specialist-service');
    expect(state.clockMinute).toBe(0);
    expect(state.encounters[encounterId]!.consultations[0]).toMatchObject({
      serviceId: 'specialist-service',
      status: 'pending',
      requestedAtMinute: 0,
      dueAtMinute: 8,
    });
    state = advanceClinicalTime(state, catalog, 7);
    expect(state.encounters[encounterId]!.consultations[0]!.status).toBe('pending');
    expect(getClinicalPermissionDecision(state, catalog, encounterId, 'disposition.request').allowed).toBe(false);
    expect(state.encounters[encounterId]!.hypotheses['hyp-b']!.score).toBe(0);

    state = advanceClinicalTime(state, catalog, 8);
    expect(state.encounters[encounterId]!.consultations[0]).toMatchObject({
      status: 'responded',
      respondedAtMinute: 8,
    });
    expect(state.encounters[encounterId]!.hypotheses['hyp-b']).toMatchObject({ score: 2, status: 'supported' });
    expect(getClinicalPermissionDecision(state, catalog, encounterId, 'disposition.request')).toMatchObject({
      allowed: true,
      reason: 'allowed',
    });
    expect(() => requestConsultation(state, catalog, encounterId, 'specialist-service')).toThrowError(
      expect.objectContaining({ code: 'CONSULT_ALREADY_REQUESTED' }),
    );
  });

  it('收治请求等待决定时间，在到期时用当时状态判定；接收后转科并关闭遭遇', () => {
    let { catalog, state, encounterId } = begin();
    state = requestConsultation(state, catalog, encounterId, 'specialist-service');
    state = advanceClinicalTime(state, catalog, 8);
    state = completeTemporaryIntervention(state, catalog, encounterId, 'supportive-placeholder');
    expect(state.clockMinute).toBe(11);
    expect(state.encounters[encounterId]!.flags['trigger']).toBe(true);
    expect(state.encounters[encounterId]!.vitals['marker']).toBe(50);

    state = requestDisposition(state, catalog, encounterId, 'target-ward-a');
    let encounter = state.encounters[encounterId]!;
    expect(encounter.status).toBe('active');
    expect(encounter.dispositions[0]).toMatchObject({
      targetId: 'target-ward-a',
      requestedAtMinute: 11,
      dueAtMinute: 18,
      status: 'pending',
    });
    // 待决期间再次提出处置被拒绝，且不会叠加第二个请求。
    expect(() => requestDisposition(state, catalog, encounterId, 'target-ward-a')).toThrowError(
      expect.objectContaining({ code: 'DISPOSITION_PENDING' }),
    );
    state = advanceClinicalTime(state, catalog, 17);
    expect(state.encounters[encounterId]!.status).toBe('active');
    expect(state.clockMinute).toBe(17);
    state = advanceClinicalTime(state, catalog, 18);
    encounter = state.encounters[encounterId]!;
    expect(encounter.dispositions[0]).toMatchObject({
      status: 'accepted',
      resolvedAtMinute: 18,
      outcomeId: 'outcome-admit',
    });
    expect(encounter.status).toBe('admitted');
    expect(encounter.ownerDepartmentId).toBe('dept-ward-a');
    expect(encounter.locationDepartmentId).toBe('dept-ward-a');
    expect(encounter.evolution['delayed-change']).toEqual({ status: 'pending' });
    expect(state.journal.some((event) => event.type === 'disposition-accepted' && event.atMinute === 18)).toBe(true);
    // 遭遇关闭后，只有待决医嘱会被取消；已关闭的遭遇不再接受新的临床动作。
    expect(() => performAssessment(state, catalog, encounterId, 'history-placeholder')).toThrowError(
      expect.objectContaining({ code: 'ENCOUNTER_CLOSED' }),
    );
  });

  it('待决收治在到期时复核状态：未达接收条件先拒绝，之后病情变化可令后续请求被拒', () => {
    let { catalog, state, encounterId } = begin();
    state = requestConsultation(state, catalog, encounterId, 'specialist-service');
    state = advanceClinicalTime(state, catalog, 8);
    state = requestDisposition(state, catalog, encounterId, 'target-ward-a');
    state = advanceClinicalTime(state, catalog, 14);
    expect(state.encounters[encounterId]!.dispositions[0]).toMatchObject({ status: 'pending' });
    expect(state.clockMinute).toBe(14);
    state = advanceClinicalTime(state, catalog, 15);
    let encounter = state.encounters[encounterId]!;
    expect(encounter.dispositions[0]).toMatchObject({
      status: 'rejected',
      resolvedAtMinute: 15,
      outcomeId: 'outcome-reject',
    });
    expect(encounter.status).toBe('active');

    // trigger 由稍后的临时处置写入；未到 20 分钟前，延迟演变规则仍保持待决。
    state = completeTemporaryIntervention(state, catalog, encounterId, 'supportive-placeholder');
    expect(state.clockMinute).toBe(18);
    expect(state.encounters[encounterId]!.vitals['marker']).toBe(50);
    expect(state.encounters[encounterId]!.flags['trigger']).toBe(true);
    expect(state.encounters[encounterId]!.evolution['delayed-change']).toEqual({ status: 'pending' });

    state = requestDisposition(state, catalog, encounterId, 'target-ward-a');
    expect(state.encounters[encounterId]!.dispositions[1]).toMatchObject({
      requestedAtMinute: 18,
      dueAtMinute: 25,
      status: 'pending',
    });
    state = advanceClinicalTime(state, catalog, 24);
    encounter = state.encounters[encounterId]!;
    expect(encounter.evolution['delayed-change']).toMatchObject({ status: 'fired', firedAtMinute: 20 });
    expect(encounter.vitals['marker']).toBe(20);
    expect(encounter.flags['deteriorated']).toBe(true);
    // 到 24 分钟时处置仍未到期，不会因为 20 分钟时的状态变化提前被拒。
    expect(encounter.dispositions[1]!.status).toBe('pending');
    expect(encounter.status).toBe('active');
    state = advanceClinicalTime(state, catalog, 25);
    encounter = state.encounters[encounterId]!;
    expect(encounter.dispositions[1]).toMatchObject({
      status: 'rejected',
      resolvedAtMinute: 25,
      outcomeId: 'outcome-reject',
    });
    expect(encounter.status).toBe('active');
  });

  it('占位演变规则只在窗口内命中；超过最晚时间即过期', () => {
    let { catalog, state, encounterId } = begin();
    state = completeTemporaryIntervention(state, catalog, encounterId, 'supportive-placeholder');
    expect(state.clockMinute).toBe(3);
    expect(state.encounters[encounterId]!.vitals['marker']).toBe(50);
    expect(state.encounters[encounterId]!.flags['trigger']).toBe(true);
    state = advanceClinicalTime(state, catalog, 19);
    let encounter = state.encounters[encounterId]!;
    expect(encounter.vitals['marker']).toBe(50);
    expect(encounter.evolution['expires-placeholder']).toMatchObject({ status: 'expired' });
    expect(encounter.evolution['delayed-change']).toMatchObject({ status: 'pending' });
    expect(state.journal.filter((event) => event.type === 'evolution-expired').map((event) => event.refId)).toEqual([
      'expires-placeholder',
    ]);

    state = advanceClinicalTime(state, catalog, 20);
    encounter = state.encounters[encounterId]!;
    expect(state.clockMinute).toBe(20);
    expect(encounter.evolution['delayed-change']).toMatchObject({ status: 'fired', firedAtMinute: 20 });
    expect(encounter.vitals['marker']).toBe(20);
    expect(encounter.flags['deteriorated']).toBe(true);
    expect(state.journal.find((event) => event.type === 'evolution-fired' && event.refId === 'delayed-change')?.atMinute).toBe(20);
  });

  it('没有触发条件的受控演变到最晚时间即过期，不执行效果', () => {
    let { catalog, state, encounterId } = begin();
    state = advanceClinicalTime(state, catalog, 29);
    let encounter = state.encounters[encounterId]!;
    expect(encounter.evolution['delayed-change']).toEqual({ status: 'pending' });
    expect(encounter.vitals['marker']).toBe(40);
    state = advanceClinicalTime(state, catalog, 30);
    encounter = state.encounters[encounterId]!;
    expect(encounter.evolution['delayed-change']).toEqual({ status: 'expired' });
    expect(encounter.vitals['marker']).toBe(40);
    expect(encounter.flags['deteriorated']).toBe(false);
  });
});

describe('权限、轮转与跨夜存档衔接', () => {
  it('角色基础权限之外的扩张不会把缺失权限“授予”出来', () => {
    const catalog = structuredClone(clinicalCatalogFixture());
    catalog.roles[0]!.permissions = catalog.roles[0]!.permissions.filter((kind) => kind !== 'investigation.order');
    const { state, encounterId } = begin(catalog);
    expect(getClinicalPermissionDecision(state, catalog, encounterId, 'investigation.order')).toMatchObject({
      allowed: false,
      reason: 'missing-base-permission',
    });
    const error = transitionError(() => orderInvestigation(state, catalog, encounterId, 'lab-repeat'));
    expect(error.code).toBe('PERMISSION_DENIED');
    expect(state.clockMinute).toBe(0);
    expect(state.encounters[encounterId]!.orders).toHaveLength(0);
  });

  it('急诊首诊与轮转计划可按顺序推进；不会自动搬动已开始的病人', () => {
    const emergency = clinicalCatalogFixture();
    expect(getClinicalRotationSequence(emergency, 'plan-ed')).toEqual(['dept-ed']);
    expect(() => advanceClinicalRotation(createClinicalRunState(emergency), emergency)).toThrowError(
      expect.objectContaining({ code: 'ROTATION_AT_END' }),
    );

    const rotating = structuredClone(clinicalCatalogFixture());
    rotating.entryScenePlanId = 'plan-rotation';
    expect(getClinicalRotationSequence(rotating, 'plan-rotation')).toEqual([
      'dept-ed',
      'dept-ward-a',
      'dept-ward-b',
    ]);
    let state = createClinicalRunState(rotating);
    expect(state.rotation).toEqual({ stepIndex: 0, currentDepartmentId: 'dept-ed', visitedDepartmentIds: ['dept-ed'] });
    const first = startClinicalEncounter(state, rotating, { clinicalCaseId: 'clinical-placeholder' });
    state = first.state;
    expect(state.encounters[first.encounterId]!.locationDepartmentId).toBe('dept-ed');
    state = advanceClinicalRotation(state, rotating);
    state = advanceClinicalRotation(state, rotating);
    expect(state.rotation).toEqual({
      stepIndex: 2,
      currentDepartmentId: 'dept-ward-b',
      visitedDepartmentIds: ['dept-ed', 'dept-ward-a', 'dept-ward-b'],
    });
    expect(state.clockMinute).toBe(0);
    expect(state.encounters[first.encounterId]!.locationDepartmentId).toBe('dept-ed');
    const second = startClinicalEncounter(state, rotating, { clinicalCaseId: 'clinical-placeholder' });
    expect(second.state.encounters[second.encounterId]!.locationDepartmentId).toBe('dept-ward-b');
    expect(second.encounterId).not.toBe(first.encounterId);
    expect(() => advanceClinicalRotation(second.state, rotating)).toThrowError(
      expect.objectContaining({ code: 'ROTATION_AT_END' }),
    );
  });

  it('未完成的主夜班与临床运行态一起保存、校验并往返读档', () => {
    const compiled = compileContentPack(packWithClinicalFixture());
    let game = createRun(compiled, { seed: 20261226 });
    const initialClinical = game.clinical!;
    expect(initialClinical.planId).toBe('plan-ed');
    expect(initialClinical.clockMinute).toBe(0);
    expect(initialClinical.encounterOrder).toEqual([]);
    expect(validateClinicalRunState(initialClinical, compiled.clinical!)).toEqual([]);
    // clear 在夜班开始前不保存；此处只验证 createRun 已初始化临床目录对应运行态。
    expect(game.persistent.nightsCompleted).toBe(0);
    expect(game.phase).toBe('in-night');

    const begun = startClinicalEncounter(initialClinical, compiled.clinical!, {
      clinicalCaseId: 'clinical-placeholder',
      sourceCaseKey: { caseId: 'pool-placeholder', variantId: 'v1' },
    });
    let clinical = orderInvestigation(begun.state, compiled.clinical!, begun.encounterId, 'lab-repeat');
    clinical = performReassessment(clinical, compiled.clinical!, begun.encounterId);
    clinical = requestConsultation(clinical, compiled.clinical!, begun.encounterId, 'specialist-service');
    game = { ...game, clinical };

    expect(validateStoredState(game, compiled)).toEqual([]);
    const raw = serializeSave(createSaveEnvelope(game, compiled, new Date('2026-12-26T15:00:00.000Z')));
    const parsed = parseSave(raw, compiled);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw new Error('存档解析应成功');
    expect(parsed.state.clinical).toEqual(clinical);
    expect(parsed.state.persistent.nightsCompleted).toBe(0);
    // 复评在 6 分钟完成（5 分钟时检查报告已释放）；会诊于 6 分钟请求、14 分钟到期，读档时仍等待响应。
    expect(parsed.state.clinical!.encounters[begun.encounterId]!.consultations[0]!.status).toBe('pending');
    expect(parsed.state.clinical!.encounters[begun.encounterId]!.consultations[0]!.dueAtMinute).toBe(14);
    expect(parsed.state.clinical!.encounters[begun.encounterId]!.lastReassessmentAtMinute).toBe(6);
    expect(parsed.state.clinical!.encounters[begun.encounterId]!.orders[0]!.status).toBe('released');

    const tampered = structuredClone(game);
    tampered.clinical = undefined as unknown as ClinicalRunState;
    expect(validateStoredState(tampered, compiled).map((issue) => issue.code)).toContain('MISSING_CLINICAL_STATE');
    const withoutClinical = structuredClone(compiled.pack);
    delete withoutClinical.clinical;
    for (const caseDefinition of withoutClinical.cases ?? []) delete caseDefinition.clinicalCaseId;
    const noClinicalPack = compileContentPack(withoutClinical);
    const stray = structuredClone(game);
    expect(validateStoredState(stray, noClinicalPack).map((issue) => issue.code)).toContain('UNKNOWN_CLINICAL_STATE');
  });

  it('同一夜可同时持有多个科室的遭遇；共享时钟推进时各自到期事件独立结算', () => {
    const catalog = clinicalCatalogFixture();
    let state = createClinicalRunState(catalog);
    const first = startClinicalEncounter(state, catalog, { clinicalCaseId: 'clinical-placeholder' });
    state = first.state;
    const second = startClinicalEncounter(state, catalog, {
      clinicalCaseId: 'clinical-placeholder',
      locationDepartmentId: 'dept-ward-b',
    });
    state = second.state;
    expect(state.encounterOrder).toEqual([first.encounterId, second.encounterId]);
    expect(state.encounters[first.encounterId]).toMatchObject({
      ownerDepartmentId: 'dept-ward-a',
      locationDepartmentId: 'dept-ed',
      status: 'active',
    });
    expect(state.encounters[second.encounterId]).toMatchObject({
      ownerDepartmentId: 'dept-ward-a',
      locationDepartmentId: 'dept-ward-b',
      status: 'active',
    });

    // 只对第二例采集病史：耗时推进全局时钟，但证据只更新该遭遇。
    state = performAssessment(state, catalog, second.encounterId, 'history-placeholder');
    expect(state.clockMinute).toBe(5);
    expect(state.encounters[second.encounterId]!.hypotheses['hyp-a']).toMatchObject({ score: 2, evidenceCount: 1 });
    expect(state.encounters[first.encounterId]!.hypotheses['hyp-a']).toMatchObject({ score: 0, evidenceCount: 0 });

    state = orderInvestigation(state, catalog, second.encounterId, 'lab-other');
    state = requestConsultation(state, catalog, first.encounterId, 'specialist-service');
    expect(state.clockMinute).toBe(5);
    expect(state.encounters[second.encounterId]!.orders[0]).toMatchObject({ status: 'pending', readyAtMinute: 8 });
    expect(state.encounters[first.encounterId]!.consultations[0]).toMatchObject({ status: 'pending', dueAtMinute: 13 });

    // 到 8 分钟：第二例的检查先释放；两例的不可触发演变规则仍在窗口内，不提前过期。
    state = advanceClinicalTime(state, catalog, 8);
    expect(state.encounters[second.encounterId]!.orders[0]!.status).toBe('released');
    expect(state.encounters[second.encounterId]!.hypotheses['hyp-b']).toMatchObject({ score: 3, evidenceCount: 2 });
    expect(state.encounters[first.encounterId]!.hypotheses['hyp-b']).toMatchObject({ score: 0, evidenceCount: 0 });
    expect(state.encounters[first.encounterId]!.evolution['expires-placeholder']!.status).toBe('pending');
    expect(state.encounters[second.encounterId]!.evolution['expires-placeholder']!.status).toBe('pending');

    // 到 13 分钟：第一例会诊响应更新其证据，两例未触发的限时规则各自过期。
    state = advanceClinicalTime(state, catalog, 13);
    expect(state.encounters[first.encounterId]!.consultations[0]!.status).toBe('responded');
    expect(state.encounters[first.encounterId]!.hypotheses['hyp-b']).toMatchObject({ score: 2, evidenceCount: 1 });
    expect(state.encounters[first.encounterId]!.evolution['expires-placeholder']!.status).toBe('expired');
    expect(state.encounters[second.encounterId]!.evolution['expires-placeholder']!.status).toBe('expired');
    expect(validateClinicalRunState(state, catalog)).toEqual([]);
  });

  it('内容校验拒绝无法满足的强制会诊规则与非整数证据权重', () => {
    const valid = clinicalCatalogFixture();
    expect(validateClinicalCatalog(valid).filter((issue) => issue.code === 'UNSATISFIABLE_ESCALATION')).toEqual([]);

    const ungranted = structuredClone(valid);
    delete ungranted.clinicalCases[0]!.consultResponses[0]!.grantsActionKinds;
    const issues = validateClinicalCatalog(ungranted);
    expect(issues).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: 'UNSATISFIABLE_ESCALATION',
        path: 'clinical.clinicalCases[0]',
      }),
    ]));

    const missingService = structuredClone(valid);
    missingService.clinicalCases[0]!.consultResponses[0]!.serviceId = 'other-service';
    expect(validateClinicalCatalog(missingService).map((issue) => issue.code)).toContain('UNSATISFIABLE_ESCALATION');

    const noWindow = structuredClone(valid);
    noWindow.consultServices[0]!.availabilityWindows = [];
    expect(validateClinicalCatalog(noWindow)).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: 'UNSATISFIABLE_ESCALATION',
        path: 'clinical.permissionPolicy.mandatoryEscalations[0]',
      }),
    ]));
    const tooShort = structuredClone(valid);
    tooShort.consultServices[0]!.availabilityWindows = [{ startMinute: 0, endMinute: 5 }];
    expect(validateClinicalCatalog(tooShort).map((issue) => issue.code)).toContain('UNSATISFIABLE_ESCALATION');

    const fractional = structuredClone(valid);
    fractional.clinicalCases[0]!.historyAndExams[0]!.evidence[0]!.weight = 0.5;
    expect(validateClinicalCatalog(fractional)).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'INVALID_EVIDENCE', path: 'clinical.clinicalCases[0].historyAndExams[0].evidence[0].weight' }),
    ]));
  });

  it('存档校验器能定位被篡改的临床运行态，不依赖把非法值强转成类型', () => {
    const compiled = compileContentPack(packWithClinicalFixture());
    let game = createRun(compiled, { seed: 7 });
    const begun = startClinicalEncounter(game.clinical!, compiled.clinical!, { clinicalCaseId: 'clinical-placeholder' });
    game = { ...game, clinical: begun.state };
    const tampered = structuredClone(game) as unknown as { clinical: { clockMinute: number; encounters: Record<string, { vitals: Record<string, number> }> } };
    tampered.clinical.clockMinute = -1;
    tampered.clinical.encounters[begun.encounterId]!.vitals['marker'] = 101;
    const errors = validateStoredState(tampered, compiled);
    expect(errors.length).toBeGreaterThanOrEqual(2);
    expect(errors.every((issue) => issue.path.includes('clinical'))).toBe(true);

    const withoutJournal = structuredClone(game) as unknown as { clinical: { journal?: unknown } };
    delete withoutJournal.clinical.journal;
    expect(validateStoredState(withoutJournal, compiled)).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'INVALID_CLINICAL_STATE', path: 'state.clinical.journal' }),
    ]));
  });
});
