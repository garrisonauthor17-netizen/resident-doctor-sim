import { describe, expect, it } from 'vitest';
import {
  ClinicalTransitionError,
  advanceClinicalRotation,
  advanceClinicalTime,
  compileContentPack,
  completeTemporaryIntervention,
  createClinicalRunState,
  createRun,
  createSaveEnvelope,
  getClinicalPermissionDecision,
  getClinicalRotationSequence,
  getTrainingNightAssignmentsForNight,
  getUnlockedClinicalCaseIds,
  getUnlockedTrainingCasePoolIds,
  parseSave,
  requestConsultation,
  resolveActiveTrainingContext,
  serializeSave,
  startClinicalEncounter,
  validateClinicalCatalog,
  validateClinicalRunState,
  validateContentPack,
  validateStoredState,
} from '../src';
import {
  packWithTrainingFixture,
  trainingCatalogFixture,
} from './clinicalFixture';

function beginTraining() {
  const catalog = trainingCatalogFixture();
  const started = startClinicalEncounter(createClinicalRunState(catalog), catalog, {
    clinicalCaseId: 'clinical-placeholder',
  });
  return { catalog, encounterId: started.encounterId, state: started.state };
}

function errorOf(run: () => unknown): ClinicalTransitionError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ClinicalTransitionError);
    return error as ClinicalTransitionError;
  }
  throw new Error('预期抛出 ClinicalTransitionError，但调用成功返回。');
}

const codesOf = (result: { code: string }[] | { issues: { code: string }[] }): string[] =>
  (Array.isArray(result) ? result : result.issues).map((issue) => issue.code);

describe('规培轮转接口基座（占位夹具）', () => {
  it('内容包可编译，初始化同步临床轮转与培训岗位，旧无培训包保持兼容', () => {
    const catalog = trainingCatalogFixture();
    expect(validateClinicalCatalog(catalog)).toEqual([]);
    const pack = packWithTrainingFixture();
    // 通用 fixture 为聚焦临床契约未声明 endings；培训字段本身不应新增任何问题。
    expect(codesOf(validateContentPack(pack)).filter((code) => code !== 'NO_ENDINGS_DECLARED')).toEqual(
      [],
    );
    const compiled = compileContentPack(pack);
    expect(compiled.clinical?.training?.entryPlanId).toBe('plan-placeholder-training');

    const state = createClinicalRunState(catalog);
    expect(state.training).toEqual({
      schemaVersion: 1,
      planId: 'plan-placeholder-training',
      rotationIndex: 0,
      currentRotationId: 'rotation-ward-a',
      visitedRotationIds: ['rotation-ward-a'],
    });
    expect(state.rotation).toEqual({
      stepIndex: 0,
      currentDepartmentId: 'dept-ward-a',
      visitedDepartmentIds: ['dept-ward-a'],
    });
    expect(getClinicalRotationSequence(catalog, 'plan-training')).toEqual([
      'dept-ward-a',
      'dept-ed',
      'dept-specialist',
    ]);
    expect(resolveActiveTrainingContext(state, catalog)?.stage.id).toBe('stage-observing');
    expect(validateClinicalRunState(state, catalog)).toEqual([]);

    // 旧式无培训目录的内容包不产生 training 字段，仍然通过原校验路径。
    const legacyClinical = structuredClone(catalog);
    delete legacyClinical.training;
    for (const plan of legacyClinical.scenePlans) {
      if (plan.trainingPlanId) {
        delete plan.trainingPlanId;
        plan.rotationDepartmentIds = ['dept-ward-a', 'dept-ed', 'dept-specialist'];
      }
    }
    expect(validateClinicalCatalog(legacyClinical)).toEqual([]);
    const compiledLegacy = compileContentPack({
      ...pack,
      id: 'test-legacy-compatible',
      clinical: legacyClinical,
    });
    const legacyRun = createRun(compiledLegacy, { seed: 20261226 });
    expect(legacyRun.clinical).toBeDefined();
    expect('training' in legacyRun.clinical!).toBe(false);
    expect(validateStoredState(legacyRun, compiledLegacy)).toEqual([]);
  });

  it('有效动作取角色、阶段、当前岗位的交集；会诊响应不能补齐被收紧的权限', () => {
    let { catalog, state, encounterId } = beginTraining();
    const blockedByStage = getClinicalPermissionDecision(
      state,
      catalog,
      encounterId,
      'intervention.temporary',
    );
    expect(blockedByStage).toMatchObject({
      allowed: false,
      reason: 'missing-base-permission',
      restrictedBy: 'training-stage',
      activeTrainingRotationId: 'rotation-ward-a',
    });
    expect(blockedByStage.requiredSupervisorIds).toEqual([]);
    expect(
      errorOf(() =>
        completeTemporaryIntervention(state, catalog, encounterId, 'supportive-placeholder'),
      ).code,
    ).toBe('PERMISSION_DENIED');

    // 观察站先请求并等到会诊响应；响应授予 disposition/temporary，但阶段仍禁止临时处置。
    state = requestConsultation(state, catalog, encounterId, 'specialist-service');
    expect(
      getClinicalPermissionDecision(state, catalog, encounterId, 'intervention.temporary').allowed,
    ).toBe(false);
    state = advanceClinicalTime(state, catalog, 8);
    const encounter = state.encounters[encounterId]!;
    expect(encounter.consultations[0]!.status).toBe('responded');
    expect(
      getClinicalPermissionDecision(state, catalog, encounterId, 'intervention.temporary'),
    ).toMatchObject({
      allowed: false,
      reason: 'missing-base-permission',
      restrictedBy: 'training-stage',
    });
    expect(
      getClinicalPermissionDecision(state, catalog, encounterId, 'disposition.request'),
    ).toMatchObject({
      allowed: false,
      reason: 'missing-base-permission',
      restrictedBy: 'training-stage',
    });

    // 入口跟班岗位：阶段已允许全部，但岗位白名单没有处置动作 → 岗位收紧。
    state = advanceClinicalRotation(state, catalog);
    expect(state.training).toMatchObject({
      rotationIndex: 1,
      currentRotationId: 'rotation-ed',
      visitedRotationIds: ['rotation-ward-a', 'rotation-ed'],
    });
    expect(state.rotation.currentDepartmentId).toBe('dept-ed');
    expect(
      getClinicalPermissionDecision(state, catalog, encounterId, 'disposition.request'),
    ).toMatchObject({
      allowed: false,
      reason: 'missing-base-permission',
      restrictedBy: 'training-rotation',
      activeTrainingRotationId: 'rotation-ed',
    });
    // 到专科后，观察阶段的会诊响应仍有效；此时岗位、阶段和角色均允许处置。
    state = advanceClinicalRotation(state, catalog);
    expect(validateClinicalRunState(state, catalog)).toEqual([]);
    expect(
      getClinicalPermissionDecision(state, catalog, encounterId, 'disposition.request'),
    ).toMatchObject({
      allowed: true,
      reason: 'allowed',
      activeTrainingRotationId: 'rotation-specialist',
    });
  });

  it('当前岗位的强制请示规则随轮转启用，会诊等待按分钟结算并返回责任带教', () => {
    let { catalog, state, encounterId } = beginTraining();
    state = advanceClinicalRotation(state, catalog);

    // 入口跟班阶段尚未启用专科岗位规则：临时处置可直接执行（这里只读判定，不改变夹具状态）。
    expect(
      getClinicalPermissionDecision(state, catalog, encounterId, 'intervention.temporary'),
    ).toMatchObject({
      allowed: true,
      unmetRuleIds: [],
      requiredSupervisorIds: [],
      activeTrainingRotationId: 'rotation-ed',
    });

    state = advanceClinicalRotation(state, catalog);
    const blocked = getClinicalPermissionDecision(
      state,
      catalog,
      encounterId,
      'intervention.temporary',
    );
    expect(blocked).toMatchObject({
      allowed: false,
      reason: 'mandatory-escalation-required',
      requiredConsultServiceIds: ['specialist-service'],
      requiredSupervisorIds: ['supervisor-b'],
      activeTrainingRotationId: 'rotation-specialist',
    });
    expect(blocked.unmetRuleIds).toEqual(['training-rule-placeholder']);
    const denied = errorOf(() =>
      completeTemporaryIntervention(state, catalog, encounterId, 'supportive-placeholder'),
    );
    expect(denied.code).toBe('MANDATORY_ESCALATION_REQUIRED');
    expect(denied.ruleIds).toEqual(['training-rule-placeholder']);

    state = requestConsultation(state, catalog, encounterId, 'specialist-service');
    expect(state.clockMinute).toBe(0);
    state = advanceClinicalTime(state, catalog, 7);
    expect(state.encounters[encounterId]!.consultations[0]).toMatchObject({
      status: 'pending',
      dueAtMinute: 8,
    });
    expect(
      getClinicalPermissionDecision(state, catalog, encounterId, 'intervention.temporary').allowed,
    ).toBe(false);

    state = advanceClinicalTime(state, catalog, 8);
    expect(state.encounters[encounterId]!.consultations[0]).toMatchObject({
      status: 'responded',
      respondedAtMinute: 8,
    });
    expect(
      getClinicalPermissionDecision(state, catalog, encounterId, 'intervention.temporary'),
    ).toMatchObject({
      allowed: true,
      reason: 'allowed',
      unmetRuleIds: [],
      requiredConsultServiceIds: [],
      requiredSupervisorIds: [],
      activeTrainingRotationId: 'rotation-specialist',
    });
    state = completeTemporaryIntervention(state, catalog, encounterId, 'supportive-placeholder');
    expect(state.clockMinute).toBe(11);
    expect(state.encounters[encounterId]!.flags['trigger']).toBe(true);
    // 同一响应同时满足全局处置规则；专科岗位的临时处置规则也已解除。
    expect(
      getClinicalPermissionDecision(state, catalog, encounterId, 'disposition.request'),
    ).toMatchObject({ allowed: true, requiredSupervisorIds: [] });

    // 轮转推进不移动现有患者；到达末尾后拒绝再推进，且不改写输入状态。
    expect(state.encounters[encounterId]!.locationDepartmentId).toBe('dept-ward-a');
    expect(errorOf(() => advanceClinicalRotation(state, catalog)).code).toBe('ROTATION_AT_END');
    expect(state.training!.rotationIndex).toBe(2);
  });

  it('按岗位解锁培训池与临床病例，夜班绑定只返回元数据且无匹配时为空', () => {
    let { catalog, state } = beginTraining();
    expect(getUnlockedTrainingCasePoolIds(state, catalog)).toEqual(['pool-ward-a']);
    expect(getUnlockedClinicalCaseIds(state, catalog)).toEqual(['clinical-placeholder']);
    expect(getTrainingNightAssignmentsForNight(catalog, 'n1')).toEqual([
      { assignmentId: 'assignment-n1', planIds: ['plan-placeholder-training'] },
    ]);
    expect(getTrainingNightAssignmentsForNight(catalog, 'n-unbound')).toEqual([]);

    state = advanceClinicalRotation(state, catalog);
    expect(getUnlockedTrainingCasePoolIds(state, catalog)).toEqual([]);
    expect(getUnlockedClinicalCaseIds(state, catalog)).toEqual([]);
    state = advanceClinicalRotation(state, catalog);
    expect(getUnlockedTrainingCasePoolIds(state, catalog)).toEqual(['pool-specialist']);
    expect(getUnlockedClinicalCaseIds(state, catalog)).toEqual(['clinical-placeholder']);
  });

  it('培训运行态随未完成夜班一起入档；缺失或与场景轮转不同步的 training 会被拒绝', () => {
    const compiled = compileContentPack(packWithTrainingFixture());
    let game = createRun(compiled, { seed: 20261226 });
    const catalog = compiled.clinical!;
    let clinical = advanceClinicalRotation(game.clinical!, catalog);
    const started = startClinicalEncounter(clinical, catalog, {
      clinicalCaseId: 'clinical-placeholder',
    });
    clinical = started.state;
    game = { ...game, clinical };

    expect(validateStoredState(game, compiled)).toEqual([]);
    const raw = serializeSave(
      createSaveEnvelope(game, compiled, new Date('2026-12-26T15:40:00.000Z')),
    );
    const parsed = parseSave(raw, compiled);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw new Error('存档解析应成功');
    expect(parsed.state.clinical!.training).toEqual({
      schemaVersion: 1,
      planId: 'plan-placeholder-training',
      rotationIndex: 1,
      currentRotationId: 'rotation-ed',
      visitedRotationIds: ['rotation-ward-a', 'rotation-ed'],
    });
    expect(parsed.state.clinical!.rotation.currentDepartmentId).toBe('dept-ed');

    const missing = structuredClone(game);
    delete missing.clinical!.training;
    expect(codesOf(validateClinicalRunState(missing.clinical, catalog))).toContain(
      'INVALID_CLINICAL_STATE',
    );
    expect(codesOf(validateStoredState(missing, compiled))).toContain('INVALID_CLINICAL_STATE');

    const desynced = structuredClone(game);
    desynced.clinical!.training!.rotationIndex = 0;
    desynced.clinical!.training!.currentRotationId = 'rotation-ward-a';
    desynced.clinical!.training!.visitedRotationIds = ['rotation-ward-a'];
    expect(codesOf(validateClinicalRunState(desynced.clinical, catalog))).toContain(
      'INVALID_TRAINING_STATE',
    );
  });

  it('静态校验拒绝越权、未知池、不可排班的岗位规则、入口不匹配与未知夜班', () => {
    const exceededStage = structuredClone(trainingCatalogFixture());
    exceededStage.training!.rotations[0]!.permittedActionKinds.push('disposition.request');
    expect(codesOf(validateClinicalCatalog(exceededStage))).toContain(
      'TRAINING_PERMISSION_EXCEEDS_STAGE',
    );

    const exceededRole = structuredClone(trainingCatalogFixture());
    exceededRole.roles[0]!.permissions = exceededRole.roles[0]!.permissions.filter(
      (permission) => permission !== 'disposition.request',
    );
    expect(codesOf(validateClinicalCatalog(exceededRole))).toContain(
      'TRAINING_PERMISSION_EXCEEDS_ROLE',
    );

    const unknownPool = structuredClone(trainingCatalogFixture());
    unknownPool.training!.rotations[0]!.unlockedCasePoolIds.push('pool-does-not-exist');
    unknownPool.training!.casePools[0]!.clinicalCaseIds.push('case-does-not-exist');
    const poolCodes = codesOf(validateClinicalCatalog(unknownPool));
    expect(poolCodes).toContain('UNKNOWN_TRAINING_CASE_POOL');
    expect(poolCodes).toContain('UNKNOWN_CLINICAL_CASE');

    const outsideRotation = structuredClone(trainingCatalogFixture());
    outsideRotation.training!.rotations[2]!.permittedActionKinds =
      outsideRotation.training!.rotations[2]!.permittedActionKinds.filter(
        (kind) => kind !== 'intervention.temporary',
      );
    expect(codesOf(validateClinicalCatalog(outsideRotation))).toContain(
      'TRAINING_ESCALATION_OUTSIDE_ROTATION',
    );

    const unavailable = structuredClone(trainingCatalogFixture());
    unavailable.consultServices[0]!.availabilityWindows = [];
    expect(codesOf(validateClinicalCatalog(unavailable))).toContain(
      'UNSATISFIABLE_TRAINING_ESCALATION',
    );

    const outsideCaseGrant = structuredClone(trainingCatalogFixture());
    outsideCaseGrant.clinicalCases[0]!.consultResponses[0]!.grantsActionKinds = [
      'disposition.request',
    ];
    expect(codesOf(validateClinicalCatalog(outsideCaseGrant))).toContain(
      'UNSATISFIABLE_TRAINING_ESCALATION',
    );

    const wrongSupervisor = structuredClone(trainingCatalogFixture());
    wrongSupervisor.training!.rotations[2]!.escalationRules[0]!.supervisorId =
      'supervisor-not-listed';
    expect(codesOf(validateClinicalCatalog(wrongSupervisor))).toContain(
      'UNKNOWN_TRAINING_SUPERVISOR',
    );
    const supervisorOutsideRotation = structuredClone(trainingCatalogFixture());
    supervisorOutsideRotation.training!.rotations[2]!.supervisorIds = ['supervisor-b'];
    supervisorOutsideRotation.training!.rotations[2]!.escalationRules[0]!.supervisorId =
      'supervisor-a';
    expect(codesOf(validateClinicalCatalog(supervisorOutsideRotation))).toContain(
      'TRAINING_ESCALATION_SUPERVISOR_NOT_IN_ROTATION',
    );

    const mismatchedEntry = structuredClone(trainingCatalogFixture());
    mismatchedEntry.scenePlans.find((plan) => plan.id === 'plan-training')!.entryDepartmentId =
      'dept-ed';
    expect(codesOf(validateClinicalCatalog(mismatchedEntry))).toContain(
      'TRAINING_PLAN_DEPARTMENT_MISMATCH',
    );
    mismatchedEntry.scenePlans.find((plan) => plan.id === 'plan-training')!.entryDepartmentId =
      'dept-ward-a';
    mismatchedEntry.scenePlans.find((plan) => plan.id === 'plan-training')!.rotationDepartmentIds =
      ['dept-ward-a', 'dept-specialist', 'dept-ed'];
    expect(codesOf(validateClinicalCatalog(mismatchedEntry))).toContain(
      'TRAINING_PLAN_DEPARTMENT_MISMATCH',
    );

    const pack = structuredClone(packWithTrainingFixture());
    const trainingPackClinical = pack.clinical!;
    trainingPackClinical.training!.nightAssignments[0]!.nightIds.push('n404');
    expect(codesOf(validateContentPack(pack))).toContain('UNKNOWN_NIGHT');

    const unboundEntry = structuredClone(packWithTrainingFixture());
    delete unboundEntry.clinical!.scenePlans.find((plan) => plan.id === 'plan-training')!
      .trainingPlanId;
    expect(codesOf(validateContentPack(unboundEntry))).toContain('TRAINING_ENTRY_PLAN_MISMATCH');
  });
});
