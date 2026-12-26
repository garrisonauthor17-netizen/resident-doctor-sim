import { describe, expect, it } from 'vitest';
import {
  VIDEO_CASE_PACK_SCHEMA_VERSION,
  VIDEO_CASE_SAVE_SLOT,
  VIDEO_CASE_SAVE_SCHEMA_VERSION,
  VIDEO_CASE_STATE_SCHEMA_VERSION,
  assertValidVideoCasePack,
  confirmVideoCaseFeedback,
  continueAfterVideoCaseReview,
  countCompletedVideoCases,
  createBrowserSaveStore,
  createVideoCaseSaveEnvelope,
  createVideoCaseState,
  demoVideoCasePack,
  getVideoCaseOptionLockReason,
  getVideoCaseStep,
  parseVideoCaseSave,
  readVideoCaseSave,
  selectVideoCaseOption,
  validateVideoCasePack,
  videoCaseOptionAllowed,
  writeVideoCaseSave,
  type SaveStore,
  type StorageLike,
  type VideoCasePack,
  type VideoCaseState,
} from '../src/index';

function clonePack(): VideoCasePack {
  return structuredClone(demoVideoCasePack);
}

function issueCodes(input: unknown): string[] {
  const result = validateVideoCasePack(input);
  expect(result.ok).toBe(false);
  return result.ok ? [] : result.issues.map((issue) => issue.code);
}

function choose(pack: VideoCasePack, state: VideoCaseState, optionId: string): VideoCaseState {
  const result = selectVideoCaseOption(pack, state, optionId);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.message);
  return result.state;
}

function memoryStorage(): { storage: StorageLike; data: Map<string, string> } {
  const data = new Map<string, string>();
  const storage: StorageLike = {
    get length() { return data.size; },
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
    key: (index) => [...data.keys()][index] ?? null,
  };
  return { storage, data };
}

function finishDemo(pack: VideoCasePack): VideoCaseState {
  let state = createVideoCaseState(pack);
  state = choose(pack, state, 'check-first');
  state = confirmVideoCaseFeedback(pack, state);
  state = choose(pack, state, 'structured-combination');
  state = confirmVideoCaseFeedback(pack, state);
  state = continueAfterVideoCaseReview(pack, state);
  state = choose(pack, state, 'recheck-changed');
  state = confirmVideoCaseFeedback(pack, state);
  state = choose(pack, state, 'pause-for-senior');
  state = confirmVideoCaseFeedback(pack, state);
  state = continueAfterVideoCaseReview(pack, state);
  return state;
}

describe('D-029 首切片：可插拔视频病例包契约与校验', () => {
  it('内置合成夹具通过严格校验：两例、可玩步骤、统一难度枚举、全部选项带结构化决策', () => {
    expect(validateVideoCasePack(demoVideoCasePack)).toEqual({ ok: true, value: demoVideoCasePack, issues: [] });
    expect(demoVideoCasePack.schemaVersion).toBe(VIDEO_CASE_PACK_SCHEMA_VERSION);
    expect(demoVideoCasePack.cases).toHaveLength(2);
    expect(demoVideoCasePack.cases.map((item) => item.difficultyTier)).toEqual(['standard', 'hard']);
    expect(demoVideoCasePack.reviewStatus).toBe('placeholder');
    expect(demoVideoCasePack.source).toMatchObject({ kind: 'synthetic-fixture' });
    expect(demoVideoCasePack.source.seriesId).toBeUndefined();
    expect(demoVideoCasePack.source.episodeRef).toBeUndefined();
    expect(demoVideoCasePack.source.citation).toContain('合成');
    expect(demoVideoCasePack.cases.every((item) => item.reviewStatus === 'placeholder')).toBe(true);
    expect(demoVideoCasePack.cases.every((item) => item.steps.length >= 2)).toBe(true);
    expect(demoVideoCasePack.cases.flatMap((item) => item.steps.flatMap((step) => step.options)).every((option) => option.decision.sequence.length > 0)).toBe(true);
    expect(demoVideoCasePack.cases[0]!.steps[1]!.options[0]!.decision.intent).toBe('medication-order');
    expect(demoVideoCasePack.cases[1]!.steps[1]!.options[0]!.decision.intent).toBe('therapy-adjustment');
  });

  it('拒绝错误的包结构、schema、版本、难度与未知字段', () => {
    const wrongType = clonePack() as any;
    wrongType.schemaVersion = 2;
    expect(issueCodes(wrongType)).toContain('pack.schema');
    const noId = clonePack() as any;
    delete noId.id;
    expect(issueCodes(noId)).toContain('pack.id');
    const noTitle = clonePack() as any;
    noTitle.title = ' ';
    expect(issueCodes(noTitle)).toContain('pack.title');
    const badVersion = clonePack() as any;
    badVersion.version = 'v1';
    expect(issueCodes(badVersion)).toContain('pack.version');
    const extra = clonePack() as any;
    extra.surprise = true;
    expect(issueCodes(extra)).toContain('pack.unknown-key');
    const difficulty = clonePack() as any;
    difficulty.cases[0].difficultyTier = 'impossible';
    expect(issueCodes(difficulty)).toContain('case.difficulty');
    const review = clonePack() as any;
    review.reviewStatus = 'self-approved';
    expect(issueCodes(review)).toContain('pack.review-status');
    expect(() => assertValidVideoCasePack(extra)).toThrow('pack.surprise');
  });

  it('难度沿用统一枚举并要求显式标注；新切片的每个选项必须带结构化决策', () => {
    const asAny = clonePack() as any;
    asAny.cases[0].difficultyTier = 'expert';
    expect(validateVideoCasePack(asAny).ok).toBe(true);
    delete asAny.cases[0].difficultyTier;
    expect(issueCodes(asAny)).toContain('case.difficulty');
    expect((demoVideoCasePack.cases[0] as unknown as Record<string, unknown>).steps).toBeDefined();
    // 新切片字段为独立 VideoCasePack；不修改旧 ContentPack 的 CaseDifficultyTier 标签机制。
    const missingDecision = clonePack() as any;
    delete missingDecision.cases[0].steps[0].options[0].decision;
    expect(issueCodes(missingDecision)).toContain('option.decision-invalid');
  });

  it('来源门槛：视频改编必须有系列与集数定位；approved 必须有审核记录；合成夹具不伪托视频', () => {
    const video = clonePack() as any;
    video.source.kind = 'video-adaptation';
    video.source.citation = '某授权视频第 1 集 00:12:30–00:14:00';
    expect(issueCodes(video)).toEqual(expect.arrayContaining(['source.series-required', 'source.episode-required']));
    video.source.seriesId = 'AUTHORIZED-SERIES-ID';
    video.source.episodeRef = 'S01E01 00:12:30–00:14:00';
    expect(validateVideoCasePack(video).ok).toBe(true);
    const approved = structuredClone(video);
    approved.reviewStatus = 'approved';
    expect(issueCodes(approved)).toContain('source.reviewed-required');
    approved.source.reviewedBy = 'MED-REVIEW-RECORD-001';
    expect(validateVideoCasePack(approved).ok).toBe(true);
    const forged = clonePack() as any;
    forged.source.seriesId = 'fake-series';
    expect(issueCodes(forged)).toContain('source.fixture-not-video');
    const original = clonePack() as any;
    original.source = { kind: 'original', citation: '作者原创合成病例，参考记录待审校补充' };
    expect(validateVideoCasePack(original).ok).toBe(true);
    const citation = clonePack() as any;
    citation.source.citation = '';
    expect(issueCodes(citation)).toContain('source.citation');
  });

  it('权限与初始状态完整：授予的权限必须已声明；初始值必须为三项 0–100 整数', () => {
    const unknown = clonePack() as any;
    unknown.actor.grantedPermissionIds.push('not-declared');
    expect(issueCodes(unknown)).toContain('actor.grant-unknown');
    const duplicateGrant = clonePack() as any;
    duplicateGrant.actor.grantedPermissionIds.push('first-line-routine');
    expect(issueCodes(duplicateGrant)).toContain('actor.grant-duplicate');
    const duplicatePermission = clonePack() as any;
    duplicatePermission.permissions.push({ ...duplicatePermission.permissions[0] });
    expect(issueCodes(duplicatePermission)).toContain('permission.duplicate');
    for (const bad of [-1, 101, 50.5, Number.NaN, '50', null]) {
      const stats = clonePack() as any;
      stats.initialStats.fatigue = bad;
      expect(issueCodes(stats)).toContain('stats.value');
    }
    const missing = clonePack() as any;
    delete missing.initialStats.trust;
    expect(issueCodes(missing)).toContain('stats.value');
    const extra = clonePack() as any;
    extra.initialStats.hope = 10;
    expect(issueCodes(extra)).toContain('stats.unknown');
  });

  it('拒绝病例/步骤/选项标识重复、未知权限引用、无效选项类别与无效效果', () => {
    const duplicateCase = clonePack();
    duplicateCase.cases[1]!.id = duplicateCase.cases[0]!.id;
    expect(issueCodes(duplicateCase)).toContain('case.duplicate');
    const duplicateStep = clonePack();
    duplicateStep.cases[0]!.steps[1]!.id = duplicateStep.cases[0]!.steps[0]!.id;
    expect(issueCodes(duplicateStep)).toContain('step.duplicate');
    const duplicateOption = clonePack();
    duplicateOption.cases[0]!.steps[0]!.options[1]!.id = duplicateOption.cases[0]!.steps[0]!.options[0]!.id;
    expect(issueCodes(duplicateOption)).toContain('option.duplicate');
    const badPermission = clonePack();
    badPermission.cases[0]!.steps[1]!.options[2]!.requiredPermissions = ['ghost-permission'];
    expect(issueCodes(badPermission)).toContain('option.permission-unknown');
    const badKind = clonePack() as any;
    badKind.cases[0].steps[0].options[0].kind = 'miracle';
    expect(issueCodes(badKind)).toContain('option.kind');
    const badEffect = clonePack() as any;
    badEffect.cases[0].steps[0].options[0].outcome.effects.safety = 101;
    expect(issueCodes(badEffect)).toContain('outcome.effect-value');
    const unknownEffect = clonePack() as any;
    unknownEffect.cases[0].steps[0].options[0].outcome.effects.serenity = 2;
    expect(issueCodes(unknownEffect)).toContain('outcome.effect-key');
    const invalidDecision = clonePack() as any;
    invalidDecision.cases[0].steps[0].options[0].decision.drugs[0] = { drug: '占位', dose: { amount: 0, unit: '占位单位' }, route: '占位途径', release: '占位剂型', order: 1, atMinute: 0 };
    expect(issueCodes(invalidDecision)).toContain('option.decision-invalid');
    const fewOptions = clonePack();
    fewOptions.cases[0]!.steps[0]!.options = fewOptions.cases[0]!.steps[0]!.options.slice(0, 1);
    expect(issueCodes(fewOptions)).toContain('step.options');
    const noObservations = clonePack();
    noObservations.cases[0]!.steps[0]!.observations = [];
    expect(issueCodes(noObservations)).toContain('step.observations');
  });
});

describe('D-029 首切片：权限、确定性结算与跨病例长期状态', () => {
  it('新档只从内容包初始化三项长期状态；创建不合法包会抛出可读校验错误', () => {
    const state = createVideoCaseState(demoVideoCasePack);
    expect(state).toEqual({
      schemaVersion: VIDEO_CASE_STATE_SCHEMA_VERSION,
      packId: demoVideoCasePack.id,
      packVersion: demoVideoCasePack.version,
      phase: 'decision',
      caseIndex: 0,
      stepIndex: 0,
      stats: { safety: 62, trust: 58, fatigue: 24 },
      elapsedMinutes: 0,
      history: [],
      pending: null,
    });
    expect(getVideoCaseStep(demoVideoCasePack, state)?.id).toBe('orient');
    const invalid = clonePack() as any;
    invalid.cases[0].difficultyTier = 'nightmare';
    expect(() => createVideoCaseState(invalid)).toThrow('difficultyTier');
  });

  it('选择产生不可变的新状态：记录差值、夹取、逻辑时间和 pending；等待复盘时拒绝重复提交', () => {
    const original = createVideoCaseState(demoVideoCasePack);
    const snapshot = structuredClone(original);
    const result = selectVideoCaseOption(demoVideoCasePack, original, 'check-first');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(original).toEqual(snapshot);
    expect(result.state).not.toBe(original);
    expect(result.state).toMatchObject({
      phase: 'feedback',
      caseIndex: 0,
      stepIndex: 0,
      stats: { safety: 68, trust: 61, fatigue: 26 },
      elapsedMinutes: 10,
    });
    expect(result.state.history).toHaveLength(1);
    expect(result.state.pending).toEqual(result.entry);
    expect(result.entry).toMatchObject({
      caseIndex: 0,
      caseId: 'fixture-ordering',
      stepIndex: 0,
      stepId: 'orient',
      optionId: 'check-first',
      optionLabel: '先逐项核对，再安排两项占位任务的先后',
      intent: 'other',
      outcomeTitle: '核对让后面的每一步更清楚',
      effects: { safety: 6, trust: 3, fatigue: 2 },
      delta: { safety: 6, trust: 3, fatigue: 2 },
      statsBefore: { safety: 62, trust: 58, fatigue: 24 },
      statsAfter: { safety: 68, trust: 61, fatigue: 26 },
      timeCostMinutes: 10,
      decidedAtMinute: 0,
    });
    expect(result.entry.statsAfter).toEqual(result.state.stats);
    const duplicate = selectVideoCaseOption(demoVideoCasePack, result.state, 'rush-visible');
    expect(duplicate).toMatchObject({ ok: false, code: 'phase' });
    expect(result.state.history).toHaveLength(1);
    expect(() => confirmVideoCaseFeedback(demoVideoCasePack, original)).toThrow('等待确认');
  });

  it('确认只推进阶段；同病例下一步、病例复盘、跨病例与终点按顺序推进并保留状态', () => {
    const firstChoice = choose(demoVideoCasePack, createVideoCaseState(demoVideoCasePack), 'check-first');
    const secondStep = confirmVideoCaseFeedback(demoVideoCasePack, firstChoice);
    expect(secondStep).toMatchObject({ phase: 'decision', caseIndex: 0, stepIndex: 1, pending: null, elapsedMinutes: 10, stats: { safety: 68, trust: 61, fatigue: 26 } });
    expect(getVideoCaseStep(demoVideoCasePack, secondStep)?.id).toBe('combination-plan');
    expect(getVideoCaseStep(demoVideoCasePack, firstChoice)?.id).toBe('orient');
    expect(countCompletedVideoCases(secondStep)).toBe(0);

    const secondChoice = choose(demoVideoCasePack, secondStep, 'structured-combination');
    expect(secondChoice.stats).toEqual({ safety: 75, trust: 64, fatigue: 30 });
    expect(secondChoice.elapsedMinutes).toBe(30);
    expect(secondChoice.history).toHaveLength(2);
    expect(secondChoice.history[1]).toMatchObject({ stepIndex: 1, optionId: 'structured-combination', intent: 'medication-order', decidedAtMinute: 10, timeCostMinutes: 20 });
    const reviewFirst = confirmVideoCaseFeedback(demoVideoCasePack, secondChoice);
    expect(reviewFirst).toMatchObject({ phase: 'case-review', caseIndex: 0, stepIndex: 1, pending: null, elapsedMinutes: 30, stats: { safety: 75, trust: 64, fatigue: 30 } });
    expect(countCompletedVideoCases(reviewFirst)).toBe(0);
    expect(selectVideoCaseOption(demoVideoCasePack, reviewFirst, 'any')).toMatchObject({ ok: false, code: 'phase' });
    expect(() => confirmVideoCaseFeedback(demoVideoCasePack, reviewFirst)).toThrow('等待确认');
    expect(() => continueAfterVideoCaseReview(demoVideoCasePack, secondChoice)).toThrow('病例复盘');

    const nextCase = continueAfterVideoCaseReview(demoVideoCasePack, reviewFirst);
    expect(nextCase).toMatchObject({ phase: 'decision', caseIndex: 1, stepIndex: 0, elapsedMinutes: 30, stats: { safety: 75, trust: 64, fatigue: 30 }, pending: null });
    expect(nextCase.history).toHaveLength(2);
    expect(countCompletedVideoCases(nextCase)).toBe(1);
    const thirdChoice = choose(demoVideoCasePack, nextCase, 'recheck-changed');
    expect(thirdChoice.stats).toEqual({ safety: 79, trust: 66, fatigue: 33 });
    expect(thirdChoice.elapsedMinutes).toBe(42);
    expect(thirdChoice.history[2]).toMatchObject({ caseId: 'fixture-change-reassess', stepIndex: 0, decidedAtMinute: 30, timeCostMinutes: 12 });
    const fourthStep = confirmVideoCaseFeedback(demoVideoCasePack, thirdChoice);
    const fourthChoice = choose(demoVideoCasePack, fourthStep, 'pause-for-senior');
    expect(fourthChoice.stats).toEqual({ safety: 83, trust: 68, fatigue: 36 });
    expect(fourthChoice.elapsedMinutes).toBe(50);
    expect(fourthChoice.history).toHaveLength(4);
    const reviewSecond = confirmVideoCaseFeedback(demoVideoCasePack, fourthChoice);
    expect(reviewSecond).toMatchObject({ phase: 'case-review', caseIndex: 1, stepIndex: 1, elapsedMinutes: 50 });
    const finished = continueAfterVideoCaseReview(demoVideoCasePack, reviewSecond);
    expect(finished).toMatchObject({ phase: 'finished', caseIndex: 1, stepIndex: 1, elapsedMinutes: 50, stats: { safety: 83, trust: 68, fatigue: 36 }, pending: null });
    expect(finished.history).toHaveLength(4);
    expect(countCompletedVideoCases(finished)).toBe(2);
    expect(selectVideoCaseOption(demoVideoCasePack, finished, 'any')).toMatchObject({ ok: false, code: 'phase' });
    expect(() => confirmVideoCaseFeedback(demoVideoCasePack, finished)).toThrow('等待确认');
    expect(() => continueAfterVideoCaseReview(demoVideoCasePack, finished)).toThrow('病例复盘');
    expect(finishDemo(demoVideoCasePack)).toEqual(finished);
  });

  it('效果夹取到 0–100，delta 记录实际变化而非原始声明值', () => {
    const high = clonePack();
    high.initialStats.safety = 98;
    let state = choose(high, createVideoCaseState(high), 'check-first');
    expect(state.stats.safety).toBe(100);
    expect(state.history[0]!.effects.safety).toBe(6);
    expect(state.history[0]!.delta.safety).toBe(2);
    expect(state.history[0]!.statsBefore.safety).toBe(98);
    expect(state.history[0]!.statsAfter.safety).toBe(100);

    const lower = clonePack();
    lower.initialStats.trust = 0;
    // 先选择一个不改变 trust 的起手，再用下一步的 −2 效果验证下界夹取。
    lower.cases[0]!.steps[0]!.options[0]!.outcome.effects.trust = 0;
    expect(validateVideoCasePack(lower).ok).toBe(true);
    let atFloor = choose(lower, createVideoCaseState(lower), 'check-first');
    expect(atFloor.stats.trust).toBe(0);
    atFloor = confirmVideoCaseFeedback(lower, atFloor);
    atFloor = choose(lower, atFloor, 'skip-recheck');
    expect(atFloor.stats.trust).toBe(0);
    expect(atFloor.history[1]!.delta.trust).toBe(0);
    expect(atFloor.history[1]!.effects.trust).toBe(-2);
  });

  it('权限由内容包授予列表决定：缺权限前端不可选且直接调用内核也被拒绝；显式授予后才可选', () => {
    let state = createVideoCaseState(demoVideoCasePack);
    state = confirmVideoCaseFeedback(demoVideoCasePack, choose(demoVideoCasePack, state, 'check-first'));
    const restricted = demoVideoCasePack.cases[0]!.steps[1]!.options[2]!;
    expect(restricted.id).toBe('restricted-plan');
    expect(videoCaseOptionAllowed(demoVideoCasePack, restricted)).toBe(false);
    expect(getVideoCaseOptionLockReason(demoVideoCasePack, restricted)).toContain('受限占位方案（未授予）');
    expect(getVideoCaseOptionLockReason(demoVideoCasePack, demoVideoCasePack.cases[0]!.steps[1]!.options[0]!)).toBeUndefined();
    const beforeDenied = structuredClone(state);
    const denied = selectVideoCaseOption(demoVideoCasePack, state, restricted.id);
    expect(denied).toMatchObject({ ok: false, code: 'permission' });
    expect(Object.prototype.hasOwnProperty.call(denied, 'state')).toBe(false);
    expect(state).toEqual(beforeDenied);
    const permittedPack = clonePack();
    permittedPack.actor.grantedPermissionIds.push('restricted-demo-protocol');
    expect(videoCaseOptionAllowed(permittedPack, restricted)).toBe(true);
    const allowed = selectVideoCaseOption(permittedPack, state, restricted.id);
    expect(allowed.ok).toBe(true);
    if (allowed.ok) expect(allowed.state.stats).toEqual({ safety: 58, trust: 56, fatigue: 27 });
  });

  it('相同选择序列得到完全相同结果；难度仅标签，不影响结算、权限或随机（无随机）', () => {
    const first = finishDemo(demoVideoCasePack);
    const second = finishDemo(demoVideoCasePack);
    expect(second).toEqual(first);
    const harder = clonePack();
    harder.cases[0]!.difficultyTier = 'expert';
    harder.cases[1]!.difficultyTier = 'standard';
    expect(finishDemo(harder)).toEqual(first);
    const changedOutcomes = clonePack();
    changedOutcomes.cases[0]!.steps[0]!.options[0]!.outcome.effects = { safety: 1, trust: 1, fatigue: 1 };
    expect(validateVideoCasePack(changedOutcomes).ok).toBe(true);
    expect(finishDemo(changedOutcomes).stats).not.toEqual(first.stats);
  });
});

describe('D-029 首切片：独立严格存档与版本隔离', () => {
  it('独立槽位往返：待选/结果/复盘/终局都能读回同样状态；其他槽位不被读写', () => {
    const { storage, data } = memoryStorage();
    const store: SaveStore = createBrowserSaveStore(storage, 'night-shift-unfinished');
    data.set('night-shift-unfinished:save:auto', 'legacy-career-or-night-data');
    data.set('unrelated-key', 'keep');
    expect(readVideoCaseSave(store, demoVideoCasePack)).toEqual({ status: 'empty' });

    let state = createVideoCaseState(demoVideoCasePack);
    const states: VideoCaseState[] = [state];
    writeVideoCaseSave(store, state);
    expect(readVideoCaseSave(store, demoVideoCasePack)).toMatchObject({ status: 'loaded', state });
    state = choose(demoVideoCasePack, state, 'check-first');
    writeVideoCaseSave(store, state);
    states.push(state);
    expect(readVideoCaseSave(store, demoVideoCasePack)).toMatchObject({ status: 'loaded', state });
    state = confirmVideoCaseFeedback(demoVideoCasePack, state);
    writeVideoCaseSave(store, state);
    states.push(state);
    expect(readVideoCaseSave(store, demoVideoCasePack)).toMatchObject({ status: 'loaded', state });
    state = choose(demoVideoCasePack, state, 'structured-combination');
    writeVideoCaseSave(store, state);
    states.push(state);
    expect(readVideoCaseSave(store, demoVideoCasePack)).toMatchObject({ status: 'loaded', state });
    state = confirmVideoCaseFeedback(demoVideoCasePack, state);
    writeVideoCaseSave(store, state);
    states.push(state);
    expect(readVideoCaseSave(store, demoVideoCasePack)).toMatchObject({ status: 'loaded', state });
    state = continueAfterVideoCaseReview(demoVideoCasePack, state);
    writeVideoCaseSave(store, state);
    states.push(state);
    expect(readVideoCaseSave(store, demoVideoCasePack)).toMatchObject({ status: 'loaded', state });

    const raw = data.get(`night-shift-unfinished:save:${VIDEO_CASE_SAVE_SLOT}`);
    expect(raw).toBeDefined();
    const envelope = JSON.parse(raw!);
    expect(envelope).toMatchObject({ schemaVersion: VIDEO_CASE_SAVE_SCHEMA_VERSION, packId: demoVideoCasePack.id, packVersion: demoVideoCasePack.version });
    expect(envelope.state).toEqual(state);
    expect(typeof envelope.savedAt).toBe('string');
    expect(Number.isNaN(Date.parse(envelope.savedAt))).toBe(false);
    expect(data.get('night-shift-unfinished:save:auto')).toBe('legacy-career-or-night-data');
    expect(data.get('unrelated-key')).toBe('keep');
    expect(states).toHaveLength(6);

    const finished = finishDemo(demoVideoCasePack);
    writeVideoCaseSave(store, finished);
    expect(readVideoCaseSave(store, demoVideoCasePack)).toMatchObject({ status: 'loaded', state: finished });
  });

  it('拒绝并保留无效 JSON，不以初始状态覆盖原档', () => {
    const { storage, data } = memoryStorage();
    const store = createBrowserSaveStore(storage, 'night-shift-unfinished');
    const slotKey = `night-shift-unfinished:save:${VIDEO_CASE_SAVE_SLOT}`;
    data.set(slotKey, '{broken json');
    const result = readVideoCaseSave(store, demoVideoCasePack);
    expect(result).toMatchObject({ status: 'invalid' });
    expect(result.status === 'invalid' && result.issues[0]).toMatchObject({ code: 'save.json' });
    expect(data.get(slotKey)).toBe('{broken json');
  });

  it('存档结构拒绝非对象、错误版本、其他包与无效时间', () => {
    const envelope = createVideoCaseSaveEnvelope(createVideoCaseState(demoVideoCasePack), '2026-12-26T12:00:00.000Z');
    expect(parseVideoCaseSave(envelope, demoVideoCasePack)).toMatchObject({ ok: true });
    for (const bad of [null, [], 'text', 1]) expect(parseVideoCaseSave(bad, demoVideoCasePack).ok).toBe(false);
    expect(parseVideoCaseSave({ ...envelope, schemaVersion: 99 }, demoVideoCasePack).ok).toBe(false);
    expect(parseVideoCaseSave({ ...envelope, packId: 'another-pack' }, demoVideoCasePack).ok).toBe(false);
    const version = structuredClone(envelope);
    version.state.packVersion = '9.9.9';
    version.packVersion = '9.9.9';
    const versionResult = parseVideoCaseSave(version, demoVideoCasePack);
    expect(versionResult.ok).toBe(false);
    if (!versionResult.ok) expect(versionResult.issues.map((issue) => issue.code)).toEqual(expect.arrayContaining(['save.pack-version', 'state.pack']));
    expect(parseVideoCaseSave({ ...envelope, savedAt: 'not-a-date' }, demoVideoCasePack).ok).toBe(false);
    const state = structuredClone(envelope);
    (state.state as any).schemaVersion = 2;
    expect(parseVideoCaseSave(state, demoVideoCasePack).ok).toBe(false);
    expect(parseVideoCaseSave({ ...envelope, state: null }, demoVideoCasePack).ok).toBe(false);
    expect(parseVideoCaseSave({ ...envelope, state: { ...envelope.state, phase: 'nightmare' } }, demoVideoCasePack).ok).toBe(false);
    expect(parseVideoCaseSave({ ...envelope, state: { ...envelope.state, history: 'nope' } }, demoVideoCasePack).ok).toBe(false);
  });

  it('重放检测 stats、elapsed、阶段、内容包版本与历史条目篡改', () => {
    const pack = demoVideoCasePack;
    const state = choose(pack, createVideoCaseState(pack), 'check-first');
    const envelope = createVideoCaseSaveEnvelope(state, '2026-12-26T12:00:00.000Z');
    const cases: Array<[string, (copy: any) => void, string]> = [
      ['stats 被改', (copy) => { copy.state.stats.safety = 69; }, 'state.state-mismatch'],
      ['elapsed 被改', (copy) => { copy.state.elapsedMinutes = 999; }, 'state.state-mismatch'],
      ['直接跳到终局', (copy) => { copy.state.phase = 'finished'; }, 'state.state-mismatch'],
      ['跳过 pending 复盘', (copy) => { copy.state.pending = null; copy.state.phase = 'decision'; }, 'state.state-mismatch'],
      ['历史 effects 被改', (copy) => { copy.state.history[0].effects.safety = 99; }, 'state.history-mismatch'],
      ['历史 delta 被改', (copy) => { copy.state.history[0].delta.safety = 99; }, 'state.history-mismatch'],
      ['历史 optionLabel 被改', (copy) => { copy.state.history[0].optionLabel = '别的选项'; }, 'state.history-mismatch'],
      ['历史多出一条', (copy) => { copy.state.history.push({ ...copy.state.history[0] }); }, 'state.history-replay'],
      ['非法 optionId', (copy) => { copy.state.history[0].optionId = 'does-not-exist'; }, 'state.history-replay'],
      ['历史缺 optionId', (copy) => { copy.state.pending.optionId = undefined; copy.state.history[0].optionId = null; }, 'state.history-entry'],
      ['额外字段', (copy) => { copy.state.debug = true; }, 'state.state-mismatch'],
    ];
    for (const [, mutate, code] of cases) {
      const copy = structuredClone(envelope);
      mutate(copy);
      const result = parseVideoCaseSave(copy, pack);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.issues.map((issue) => issue.code)).toContain(code);
    }
    const changedPack = clonePack();
    changedPack.version = '0.2.0';
    expect(parseVideoCaseSave(envelope, changedPack).ok).toBe(false);
  });

  it('直接伪造受限选项的历史不能通过读档；未授予权限的包无法重放该历史', () => {
    const pack = demoVideoCasePack;
    let state = choose(pack, createVideoCaseState(pack), 'check-first');
    state = confirmVideoCaseFeedback(pack, state);
    const forgedOption = pack.cases[0]!.steps[1]!.options[2]!;
    const forgedEntry = {
      caseIndex: 0,
      caseId: pack.cases[0]!.id,
      caseTitle: pack.cases[0]!.title,
      stepIndex: 1,
      stepId: pack.cases[0]!.steps[1]!.id,
      stepTitle: pack.cases[0]!.steps[1]!.title,
      optionId: forgedOption.id,
      optionLabel: forgedOption.label,
      intent: forgedOption.decision.intent,
      outcomeTitle: forgedOption.outcome.title,
      effects: forgedOption.outcome.effects,
      delta: forgedOption.outcome.effects,
      statsBefore: state.stats,
      statsAfter: forgedOption.outcome.effects,
      timeCostMinutes: 15,
      decidedAtMinute: 10,
    };
    const forged = {
      ...createVideoCaseSaveEnvelope(state, '2026-12-26T12:00:00.000Z'),
      state: {
        ...state,
        phase: 'feedback',
        stats: { safety: 94, trust: 22, fatigue: 40 },
        elapsedMinutes: 25,
        history: [...state.history, forgedEntry],
        pending: forgedEntry,
      },
    };
    const result = parseVideoCaseSave(forged, pack);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0]!.message).toContain('当前授权未包含');
    expect(forgedOption.outcome.title).toBe('正常情况下不会发生的结果');
  });
});
