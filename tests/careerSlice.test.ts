import { describe, expect, it } from 'vitest';
import {
  CAREER_SLICE_AUTO_SLOT,
  CAREER_SLICE_SAVE_SCHEMA_VERSION,
  CAREER_SLICE_STAT_KEYS,
  CAREER_SLICE_STAT_LABELS,
  CareerSliceError,
  applyCareerSliceDelta,
  buildCareerTimeline,
  completeCareerSliceShift,
  createCareerSliceSession,
  demoCareerCatalog,
  demoCareerSlicePack,
  getCareerSliceChoiceAvailability,
  getCareerSliceEncounter,
  normalizeCareerSliceDelta,
  parseCareerSliceSave,
  resolveCareerSliceChoice,
  serializeCareerSliceSave,
  startCareerSliceShift,
  validateCareerSlicePack,
  validateCareerSliceState,
  type CareerSlicePack,
  type CareerSliceState,
  type CareerSliceStats,
  type SaveStore,
} from '../src/index';

const catalog = demoCareerCatalog;
const pack = demoCareerSlicePack;
const timeline = buildCareerTimeline(catalog);

function newState(source: CareerSlicePack = pack): CareerSliceState {
  return createCareerSliceSession(source, catalog);
}

function oneShift(packToUse: CareerSlicePack = pack, choiceId = 'check-first'): CareerSliceState {
  let state = startCareerSliceShift(newState(packToUse), packToUse, catalog);
  state = resolveCareerSliceChoice(state, packToUse, catalog, choiceId);
  return completeCareerSliceShift(state, packToUse, catalog);
}

function errorCode(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    if (error instanceof CareerSliceError) return error.code;
    throw error;
  }
  return undefined;
}

interface MutableChoice {
  id: string;
  label: string;
  outcome: string;
  effects: Record<string, unknown>;
  requires?: Record<string, unknown>;
}

interface MutablePack {
  id: string;
  version: string;
  catalogId: string;
  disclaimer: string;
  startingStats: Record<string, unknown>;
  encounters: Array<{
    id: string;
    shiftTemplateId: string;
    title: string;
    body: string;
    choices: MutableChoice[];
  }>;
}

function editablePack(): MutablePack {
  return structuredClone(pack) as unknown as MutablePack;
}

function editableState(state: CareerSliceState): Record<string, any> {
  return structuredClone(state) as unknown as Record<string, any>;
}

describe('v0.10 职业主线试玩切片：示例包与静态契约', () => {
  it('示例夹具完整绑定 16 个实际轨道班次，每班遭遇有可确定的合法选择', () => {
    expect(timeline).toHaveLength(16);
    expect(timeline.filter((shift) => shift.kind === 'day')).toHaveLength(5);
    expect(timeline.filter((shift) => shift.kind === 'night')).toHaveLength(5);
    expect(validateCareerSlicePack(pack, catalog)).toEqual([]);
    expect(new Set(pack.encounters.map((encounter) => encounter.shiftTemplateId))).toEqual(
      new Set(timeline.map((shift) => shift.shiftTemplateId)),
    );
    for (const shift of timeline) {
      const encounter = getCareerSliceEncounter(pack, shift.shiftTemplateId);
      expect(encounter.choices.length).toBeGreaterThanOrEqual(2);
      expect(encounter.choices.length).toBeLessThanOrEqual(4);
      expect(encounter.title.trim().length).toBeGreaterThan(0);
      expect(encounter.body.trim().length).toBeGreaterThan(0);
      for (const choice of encounter.choices) {
        const delta = normalizeCareerSliceDelta(choice.effects);
        expect(Object.values(delta).some((value) => value !== 0)).toBe(true);
        expect(Object.keys(delta)).toEqual([...CAREER_SLICE_STAT_KEYS]);
      }
    }
  });

  it('拒绝对话/状态不合法的内容：错误定位到字段而不是静默修正', () => {
    const mismatchedCatalog = editablePack();
    mismatchedCatalog.catalogId = 'not-this-catalog';
    expect(validateCareerSlicePack(mismatchedCatalog, catalog).some((issue) => issue.path === 'catalogId')).toBe(true);

    const wrongStart = editablePack();
    wrongStart.startingStats.fatigue = 101;
    expect(validateCareerSlicePack(wrongStart, catalog).some((issue) => issue.path === 'startingStats')).toBe(true);

    const fractionalStart = editablePack();
    fractionalStart.startingStats.trust = 50.5;
    expect(validateCareerSlicePack(fractionalStart, catalog).some((issue) => issue.path === 'startingStats')).toBe(true);

    const duplicateEncounter = editablePack();
    duplicateEncounter.encounters[1]!.id = duplicateEncounter.encounters[0]!.id;
    expect(validateCareerSlicePack(duplicateEncounter, catalog).some((issue) => /重复/.test(issue.message))).toBe(true);

    const duplicateTemplate = editablePack();
    duplicateTemplate.encounters[1]!.shiftTemplateId = duplicateTemplate.encounters[0]!.shiftTemplateId;
    expect(validateCareerSlicePack(duplicateTemplate, catalog).some((issue) => /重复绑定/.test(issue.message))).toBe(true);

    const missingBinding = editablePack();
    missingBinding.encounters.pop();
    expect(validateCareerSlicePack(missingBinding, catalog).some((issue) => /没有绑定遭遇/.test(issue.message))).toBe(true);

    const tooFewChoices = editablePack();
    tooFewChoices.encounters[0]!.choices.pop();
    tooFewChoices.encounters[0]!.choices.pop();
    expect(validateCareerSlicePack(tooFewChoices, catalog).some((issue) => /2 至 4 个选择/.test(issue.message))).toBe(true);

    const duplicateChoice = editablePack();
    duplicateChoice.encounters[0]!.choices[1]!.id = duplicateChoice.encounters[0]!.choices[0]!.id;
    expect(validateCareerSlicePack(duplicateChoice, catalog).some((issue) => /选择 id/.test(issue.message) && /重复/.test(issue.message))).toBe(true);

    const unknownStat = editablePack();
    unknownStat.encounters[0]!.choices[0]!.effects = { fear: 3 };
    expect(validateCareerSlicePack(unknownStat, catalog).some((issue) => /未知状态键/.test(issue.message))).toBe(true);

    const zeroAndFraction = editablePack();
    zeroAndFraction.encounters[0]!.choices[0]!.effects = { trust: 0, fatigue: 1.5 };
    const badEffects = validateCareerSlicePack(zeroAndFraction, catalog);
    expect(badEffects.some((issue) => /整数/.test(issue.message))).toBe(true);
    expect(badEffects.some((issue) => /非零的确定性影响/.test(issue.message))).toBe(true);

    const invertedBounds = editablePack();
    invertedBounds.encounters[0]!.choices[0]!.requires = { trust: { min: 80, max: 20 } };
    expect(validateCareerSlicePack(invertedBounds, catalog).some((issue) => /下限不能高于上限/.test(issue.message))).toBe(true);

    const emptyRequired = editablePack();
    emptyRequired.encounters[0]!.choices[0]!.requires = {};
    expect(validateCareerSlicePack(emptyRequired, catalog).some((issue) => /至少要有.*门槛/.test(issue.message))).toBe(true);

    const badOneSidedBound = editablePack();
    badOneSidedBound.encounters[0]!.choices[0]!.requires = { fatigue: { max: 101 } };
    expect(validateCareerSlicePack(badOneSidedBound, catalog).some((issue) => /0..100/.test(issue.message))).toBe(true);

    const wrongVersion = editablePack();
    wrongVersion.version = '';
    wrongVersion.disclaimer = ' ';
    expect(validateCareerSlicePack(wrongVersion, catalog).map((issue) => issue.path)).toEqual(
      expect.arrayContaining(['version', 'disclaimer']),
    );
  });

  it('授权范围是选玩前提：只有规培末期的一线目录可加载切片', () => {
    const earlyCatalog = structuredClone(catalog) as unknown as Record<string, any>;
    earlyCatalog.practice.currentStageId = 'early-residency-supervised';
    expect(validateCareerSlicePack(pack, earlyCatalog as typeof catalog).some((issue) => issue.path === 'catalog.practice')).toBe(true);
    expect(() => createCareerSliceSession(pack, earlyCatalog as typeof catalog)).toThrow(CareerSliceError);
    expect(errorCode(() => createCareerSliceSession(pack, earlyCatalog as typeof catalog))).toBe('CAREER_SLICE_INVALID_PACK');
  });
});

describe('v0.10 职业主线试玩切片：确定性结算与跨班次状态', () => {
  it('开始班次不推进逻辑时钟；选择立即结算但尚未完成；确认复盘才写入历史', () => {
    const initial = newState();
    expect(initial).toMatchObject({
      schemaVersion: 1,
      packId: pack.id,
      packVersion: pack.version,
      phase: 'between-shifts',
      pendingChoiceId: null,
      history: [],
      stats: { trust: 50, reputation: 50, fatigue: 20 },
    });
    expect(initial.career.activeShift).toBeNull();
    expect(validateCareerSliceState(initial, pack, catalog)).toEqual([]);

    const started = startCareerSliceShift(initial, pack, catalog);
    expect(started.phase).toBe('decision');
    expect(started.career.activeShift).toMatchObject({ shiftIndex: 0, startedAtMinute: 0 });
    expect(started.career.logicalMinute).toBe(0);
    expect(validateCareerSliceState(started, pack, catalog)).toEqual([]);

    const resolved = resolveCareerSliceChoice(started, pack, catalog, 'check-first');
    expect(resolved.phase).toBe('debrief');
    expect(resolved.pendingChoiceId).toBe('check-first');
    expect(resolved.stats).toEqual({ trust: 52, reputation: 51, fatigue: 23 });
    expect(resolved.history).toEqual([]);
    expect(resolved.career.completedShifts).toBe(0);
    expect(resolved.career.logicalMinute).toBe(0);
    expect(validateCareerSliceState(resolved, pack, catalog)).toEqual([]);

    const finished = completeCareerSliceShift(resolved, pack, catalog);
    expect(finished.phase).toBe('between-shifts');
    expect(finished.pendingChoiceId).toBeNull();
    expect(finished.stats).toEqual(resolved.stats);
    expect(finished.career.activeShift).toBeNull();
    expect(finished.career.completedShifts).toBe(1);
    expect(finished.career.nextShiftIndex).toBe(1);
    expect(finished.career.logicalMinute).toBe(timeline[0]!.endMinute);
    expect(finished.career.completedByKind.day).toBe(1);
    expect(finished.history).toEqual([
      {
        shiftIndex: 0,
        shiftTemplateId: 'er-day',
        encounterId: 'slice-er-day-first-notes',
        choiceId: 'check-first',
        delta: { trust: 2, reputation: 1, fatigue: 3 },
        statsAfter: { trust: 52, reputation: 51, fatigue: 23 },
      },
    ]);
    expect(validateCareerSliceState(finished, pack, catalog)).toEqual([]);
  });

  it('完整走完 16 班：白班夜班同样计数，历史可重放，末班进入开放原型终点', () => {
    let state = newState();
    let expected: CareerSliceStats = { ...state.stats };
    for (let index = 0; index < timeline.length; index += 1) {
      const before = JSON.stringify(state);
      state = startCareerSliceShift(state, pack, catalog);
      expect(state.phase).toBe('decision');
      expect(state.career.activeShift?.shiftIndex).toBe(index);
      const shift = timeline[index]!;
      const encounter = getCareerSliceEncounter(pack, shift.shiftTemplateId);
      const choice = encounter.choices.find((candidate) => getCareerSliceChoiceAvailability(state.stats, candidate).available)!;
      expect(choice).toBeDefined();
      state = resolveCareerSliceChoice(state, pack, catalog, choice.id);
      expect(state.phase).toBe('debrief');
      expected = applyCareerSliceDelta(expected, choice.effects);
      expect(state.stats).toEqual(expected);
      expect(validateCareerSliceState(state, pack, catalog)).toEqual([]);
      state = completeCareerSliceShift(state, pack, catalog);
      expect(state.history).toHaveLength(index + 1);
      expect(state.history[index]).toMatchObject({
        shiftIndex: index,
        encounterId: encounter.id,
        choiceId: choice.id,
        statsAfter: expected,
      });
      expect(validateCareerSliceState(state, pack, catalog)).toEqual([]);
      expect(JSON.parse(JSON.stringify(state))).toEqual(state);
      expect(JSON.stringify(state)).not.toBe(before);
    }
    expect(state.phase).toBe('finished');
    expect(state.career.activeShift).toBeNull();
    expect(state.career.completedShifts).toBe(16);
    expect(state.career.nextShiftIndex).toBe(16);
    expect(state.career.completedByKind.day).toBe(5);
    expect(state.career.completedByKind.night).toBe(5);
    expect(state.career.completedByDepartment.emergency).toBe(6);
    expect(state.career.logicalMinute).toBe(timeline.at(-1)!.endMinute);
    expect(state.stats).toEqual({ trust: 83, reputation: 68, fatigue: 79 });
    expect(state.history.map((record) => record.choiceId)).toEqual([
      'check-first', 'document-and-pair', 'write-clearly', 'check-first',
      'document-and-pair', 'write-clearly', 'checklist', 'verify-and-ask',
      'trace-original', 'triage-and-finish', 'plain-next-step', 'admit-unsure',
      'batch-check', 'inform-delay', 'scope-and-handover', 'scope-and-handover',
    ]);
    expect(errorCode(() => startCareerSliceShift(state, pack, catalog))).toBe('CAREER_SLICE_INVALID_PHASE');
    expect(errorCode(() => resolveCareerSliceChoice(state, pack, catalog, 'check-first'))).toBe('CAREER_SLICE_INVALID_PHASE');
    expect(errorCode(() => completeCareerSliceShift(state, pack, catalog))).toBe('CAREER_SLICE_INVALID_PHASE');
  });

  it('同一输入序列完全可重复且不修改输入对象', () => {
    let first = newState();
    let second = newState();
    const snapshots = [structuredClone(first), structuredClone(second)];
    for (const choiceId of ['ask-senior', 'breathe-then-continue']) {
      first = startCareerSliceShift(first, pack, catalog);
      second = startCareerSliceShift(second, pack, catalog);
      expect(first).toEqual(second);
      first = resolveCareerSliceChoice(first, pack, catalog, choiceId);
      second = resolveCareerSliceChoice(second, pack, catalog, choiceId);
      expect(first).toEqual(second);
      first = completeCareerSliceShift(first, pack, catalog);
      second = completeCareerSliceShift(second, pack, catalog);
      expect(first).toEqual(second);
      snapshots.push(structuredClone(first), structuredClone(second));
    }
    expect(first.stats).toEqual({ trust: 54, reputation: 49, fatigue: 18 });
    expect(snapshots[0]).toEqual(newState());
    // 前一步的归档不会被后来的推进改写。
    expect(snapshots[2]!.career.completedShifts).toBe(1);
    expect(snapshots[2]!.phase).toBe('between-shifts');
    expect(first.career.completedShifts).toBe(2);
  });

  it('增量是确定的整数平移，超出 0..100 时截断并回写历史快照', () => {
    const original: CareerSliceStats = { trust: 0, reputation: 100, fatigue: 99 };
    const delta = { trust: 10, reputation: 5, fatigue: 9 };
    expect(applyCareerSliceDelta(original, delta)).toEqual({ trust: 10, reputation: 100, fatigue: 100 });
    expect(original).toEqual({ trust: 0, reputation: 100, fatigue: 99 });
    expect(applyCareerSliceDelta({ trust: 4, reputation: 2, fatigue: 0 }, { trust: -10, reputation: -3, fatigue: -1 })).toEqual({
      trust: 0, reputation: 0, fatigue: 0,
    });
    expect(normalizeCareerSliceDelta({ trust: 3 })).toEqual({ trust: 3, reputation: 0, fatigue: 0 });

    const edgePack = editablePack();
    edgePack.startingStats = { trust: 99, reputation: 0, fatigue: 98 };
    const state = oneShift(edgePack as unknown as CareerSlicePack, 'check-first');
    expect(state.stats).toEqual({ trust: 100, reputation: 1, fatigue: 100 });
    expect(state.history[0]!.delta).toEqual({ trust: 2, reputation: 1, fatigue: 3 });
    expect(state.history[0]!.statsAfter).toEqual({ trust: 100, reputation: 1, fatigue: 100 });
    expect(validateCareerSliceState(state, edgePack as unknown as CareerSlicePack, catalog)).toEqual([]);
  });
});

describe('v0.10 职业主线试玩切片：门槛是确定性状态条件', () => {
  it('min/max 均为闭区间，可同时给出多条未满足原因', () => {
    const choice = {
      id: 'probe', label: '占位', outcome: '占位',
      effects: { trust: 1 }, requires: { trust: { min: 55 }, fatigue: { max: 60 } },
    };
    expect(getCareerSliceChoiceAvailability({ trust: 55, reputation: 0, fatigue: 60 }, choice)).toEqual({ available: true, unmet: [] });
    expect(getCareerSliceChoiceAvailability({ trust: 54, reputation: 0, fatigue: 60 }, choice)).toEqual({
      available: false, unmet: [`${CAREER_SLICE_STAT_LABELS.trust}至少需要 55`],
    });
    expect(getCareerSliceChoiceAvailability({ trust: 54, reputation: 0, fatigue: 61 }, choice)).toEqual({
      available: false,
      unmet: [`${CAREER_SLICE_STAT_LABELS.trust}至少需要 55`, `${CAREER_SLICE_STAT_LABELS.fatigue}不能超过 60`],
    });
  });

  it('示例门槛：连续协作可望解锁团队发声，疲劳过高时禁止硬撑且状态不被改写', () => {
    let tired = newState(pack);
    expect(getCareerSliceChoiceAvailability({ trust: 50, reputation: 50, fatigue: 61 }, getCareerSliceEncounter(pack, 'er-night').choices.find((choice) => choice.id === 'carry-alone')!)).toMatchObject({
      available: false,
    });

    // 用修改了初始疲劳的合法夹具走到第二班：不再伪造运行中的状态。
    const tiredPack = editablePack();
    tiredPack.startingStats.fatigue = 58;
    tired = createCareerSliceSession(tiredPack as unknown as CareerSlicePack, catalog);
    tired = startCareerSliceShift(tired, tiredPack as unknown as CareerSlicePack, catalog);
    tired = resolveCareerSliceChoice(tired, tiredPack as unknown as CareerSlicePack, catalog, 'visible-first');
    expect(tired.stats.fatigue).toBe(62);
    expect(errorCode(() => completeCareerSliceShift(tired, pack, catalog))).toBe('CAREER_SLICE_INVALID_STATE');
    tired = completeCareerSliceShift(tired, tiredPack as unknown as CareerSlicePack, catalog);
    tired = startCareerSliceShift(tired, tiredPack as unknown as CareerSlicePack, catalog);
    const encounter = getCareerSliceEncounter(pack, 'er-night');
    const carry = encounter.choices.find((choice) => choice.id === 'carry-alone')!;
    expect(getCareerSliceChoiceAvailability(tired.stats, carry)).toEqual({ available: false, unmet: ['疲劳不能超过 60'] });
    const before = structuredClone(tired);
    expect(errorCode(() => resolveCareerSliceChoice(tired, tiredPack as unknown as CareerSlicePack, catalog, 'carry-alone'))).toBe('CAREER_SLICE_CHOICE_LOCKED');
    expect(tired).toEqual(before);
    tired = resolveCareerSliceChoice(tired, tiredPack as unknown as CareerSlicePack, catalog, 'breathe-then-continue');
    expect(tired.stats).toEqual({ trust: 50, reputation: 51, fatigue: 59 });
    expect(validateCareerSliceState(tired, tiredPack as unknown as CareerSlicePack, catalog)).toEqual([]);

    const steady = oneShift(pack, 'ask-senior');
    const steadyTwo = completeCareerSliceShift(resolveCareerSliceChoice(startCareerSliceShift(steady, pack, catalog), pack, catalog, 'document-and-pair'), pack, catalog);
    expect(steadyTwo.stats.trust).toBe(55);
    const teamVoice = getCareerSliceEncounter(pack, 'er-handover').choices.find((choice) => choice.id === 'team-voice')!;
    expect(getCareerSliceChoiceAvailability(steadyTwo.stats, teamVoice)).toEqual({ available: true, unmet: [] });
    const lessTrust = oneShift(pack, 'check-first');
    const lessTwo = completeCareerSliceShift(resolveCareerSliceChoice(startCareerSliceShift(lessTrust, pack, catalog), pack, catalog, 'document-and-pair'), pack, catalog);
    expect(lessTwo.stats.trust).toBe(54);
    expect(getCareerSliceChoiceAvailability(lessTwo.stats, teamVoice).available).toBe(false);
  });

  it('非法选择、重复提交和阶段错位均被拒绝，且保留调用前状态', () => {
    const between = newState();
    expect(errorCode(() => resolveCareerSliceChoice(between, pack, catalog, 'check-first'))).toBe('CAREER_SLICE_INVALID_PHASE');
    expect(errorCode(() => completeCareerSliceShift(between, pack, catalog))).toBe('CAREER_SLICE_INVALID_PHASE');

    const decision = startCareerSliceShift(between, pack, catalog);
    const snapshot = structuredClone(decision);
    expect(errorCode(() => startCareerSliceShift(decision, pack, catalog))).toBe('CAREER_SLICE_INVALID_PHASE');
    expect(errorCode(() => resolveCareerSliceChoice(decision, pack, catalog, 'no-such-choice'))).toBe('CAREER_SLICE_INVALID_CHOICE');
    expect(errorCode(() => completeCareerSliceShift(decision, pack, catalog))).toBe('CAREER_SLICE_INVALID_PHASE');
    expect(decision).toEqual(snapshot);

    const debrief = resolveCareerSliceChoice(decision, pack, catalog, 'ask-senior');
    expect(errorCode(() => resolveCareerSliceChoice(debrief, pack, catalog, 'visible-first'))).toBe('CAREER_SLICE_INVALID_PHASE');
    expect(errorCode(() => startCareerSliceShift(debrief, pack, catalog))).toBe('CAREER_SLICE_INVALID_PHASE');
  });
});

describe('v0.10 职业主线试玩切片：运行态与独立存档校验', () => {
  it('篡改当前数值、历史、待确认选择、阶段或排班时钟都会被拒绝', () => {
    const debrief = resolveCareerSliceChoice(startCareerSliceShift(newState(), pack, catalog), pack, catalog, 'check-first');
    expect(validateCareerSliceState(debrief, pack, catalog)).toEqual([]);

    const changedStats = editableState(debrief);
    changedStats.stats.trust = 99;
    expect(validateCareerSliceState(changedStats, pack, catalog).some((issue) => issue.path === 'state.stats')).toBe(true);

    const wrongPending = editableState(debrief);
    wrongPending.pendingChoiceId = 'document-and-pair';
    expect(validateCareerSliceState(wrongPending, pack, catalog).some((issue) => issue.path === 'state.pendingChoiceId')).toBe(true);

    const missingPending = editableState(debrief);
    missingPending.pendingChoiceId = null;
    expect(validateCareerSliceState(missingPending, pack, catalog).some((issue) => issue.path === 'state.pendingChoiceId')).toBe(true);

    const wrongPhase = editableState(debrief);
    wrongPhase.phase = 'finished';
    wrongPhase.pendingChoiceId = null;
    expect(validateCareerSliceState(wrongPhase, pack, catalog).some((issue) => issue.path === 'state.phase')).toBe(true);

    const activeBetween = editableState(debrief);
    activeBetween.phase = 'between-shifts';
    activeBetween.pendingChoiceId = null;
    expect(validateCareerSliceState(activeBetween, pack, catalog).some((issue) => issue.path === 'state.phase')).toBe(true);

    const completed = completeCareerSliceShift(debrief, pack, catalog);
    expect(validateCareerSliceState(completed, pack, catalog)).toEqual([]);

    const forgedDelta = editableState(completed);
    forgedDelta.history[0].delta.trust = 99;
    expect(validateCareerSliceState(forgedDelta, pack, catalog).some((issue) => issue.path === 'state.history[0].delta')).toBe(true);

    const forgedSnapshot = editableState(completed);
    forgedSnapshot.history[0].statsAfter.trust = 99;
    expect(validateCareerSliceState(forgedSnapshot, pack, catalog).some((issue) => issue.path === 'state.history[0].statsAfter')).toBe(true);

    const forgedCarrier = editableState(completed);
    forgedCarrier.history[0].choiceId = 'document-and-pair';
    expect(validateCareerSliceState(forgedCarrier, pack, catalog).some((issue) => issue.path === 'state.history[0]')).toBe(true);

    const rewoundClock = editableState(completed);
    rewoundClock.career.logicalMinute = 1;
    expect(validateCareerSliceState(rewoundClock, pack, catalog).some((issue) => issue.path === 'state.career')).toBe(true);

    const wrongVersion = editableState(completed);
    wrongVersion.schemaVersion = 2;
    wrongVersion.packVersion = '9.9.9';
    expect(validateCareerSliceState(wrongVersion, pack, catalog).filter((issue) => issue.code === 'CAREER_SLICE_INVALID_STATE').map((issue) => issue.path)).toEqual(
      expect.arrayContaining(['state.schemaVersion', 'state.packId']),
    );

    const notObject = validateCareerSliceState([], pack, catalog);
    expect(notObject).not.toEqual([]);
    expect(notObject[0]!.code).toBe('CAREER_SLICE_INVALID_STATE');
  });

  it('进行中的选择可独立存档并无损续玩，复盘未确认时时钟不前进', () => {
    const pending = resolveCareerSliceChoice(startCareerSliceShift(newState(), pack, catalog), pack, catalog, 'ask-senior');
    const raw = serializeCareerSliceSave(pending, pack, catalog);
    expect(JSON.parse(raw)).toMatchObject({
      schemaVersion: CAREER_SLICE_SAVE_SCHEMA_VERSION,
      packId: pack.id,
      packVersion: '1.0.0',
      state: { phase: 'debrief', pendingChoiceId: 'ask-senior', stats: { trust: 53, reputation: 50, fatigue: 21 } },
    });
    const parsed = parseCareerSliceSave(raw, pack, catalog);
    expect(parsed).toEqual({ ok: true, state: pending });
    if (!parsed.ok) throw new Error('expected valid parse');
    expect(parsed.state.career.logicalMinute).toBe(0);
    const completed = completeCareerSliceShift(parsed.state, pack, catalog);
    expect(completed.phase).toBe('between-shifts');
    expect(completed.career.logicalMinute).toBe(timeline[0]!.endMinute);
    expect(parseCareerSliceSave(serializeCareerSliceSave(completed, pack, catalog), pack, catalog)).toEqual({ ok: true, state: completed });

    const finished = (() => {
      let state = newState();
      for (let index = 0; index < timeline.length; index += 1) {
        state = startCareerSliceShift(state, pack, catalog);
        const current = timeline[index]!;
        const encounter = getCareerSliceEncounter(pack, current.shiftTemplateId);
        const choice = encounter.choices.find((candidate) => getCareerSliceChoiceAvailability(state.stats, candidate).available)!;
        state = completeCareerSliceShift(resolveCareerSliceChoice(state, pack, catalog, choice.id), pack, catalog);
      }
      return state;
    })();
    expect(parseCareerSliceSave(serializeCareerSliceSave(finished, pack, catalog), pack, catalog)).toEqual({ ok: true, state: finished });
  });

  it('JSON、信封版本、内容包版本与篡改运行态在写入/读取边界都被拒绝', () => {
    const pending = resolveCareerSliceChoice(startCareerSliceShift(newState(), pack, catalog), pack, catalog, 'check-first');
    const raw = serializeCareerSliceSave(pending, pack, catalog);
    const envelope = JSON.parse(raw) as Record<string, any>;

    expect(parseCareerSliceSave('{broken', pack, catalog)).toEqual({
      ok: false,
      errors: [expect.objectContaining({ code: 'CAREER_SLICE_SAVE_INVALID_JSON', path: 'save' })],
    });
    expect(parseCareerSliceSave('[]', pack, catalog)).toEqual({
      ok: false,
      errors: [expect.objectContaining({ code: 'CAREER_SLICE_INVALID_SAVE', path: 'save' })],
    });
    expect(parseCareerSliceSave(JSON.stringify({ ...envelope, schemaVersion: 2 }), pack, catalog)).toEqual({
      ok: false,
      errors: expect.arrayContaining([expect.objectContaining({ code: 'CAREER_SLICE_SAVE_VERSION_MISMATCH' })]),
    });
    expect(parseCareerSliceSave(JSON.stringify({ ...envelope, packId: 'other-pack' }), pack, catalog)).toEqual({
      ok: false,
      errors: expect.arrayContaining([expect.objectContaining({ code: 'CAREER_SLICE_PACK_MISMATCH' })]),
    });
    const nextVersion = structuredClone(pack) as unknown as Record<string, any>;
    nextVersion.version = '1.1.0';
    expect(parseCareerSliceSave(raw, nextVersion as unknown as CareerSlicePack, catalog)).toEqual({
      ok: false,
      errors: expect.arrayContaining([expect.objectContaining({ code: 'CAREER_SLICE_PACK_MISMATCH' })]),
    });
    const tampered = structuredClone(envelope);
    tampered.state.stats.fatigue = 0;
    const tamperedResult = parseCareerSliceSave(JSON.stringify(tampered), pack, catalog);
    expect(tamperedResult.ok).toBe(false);
    if (!tamperedResult.ok) {
      expect(tamperedResult.errors).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'CAREER_SLICE_INVALID_STATE', path: 'state.stats' })]));
    }
    expect(errorCode(() => serializeCareerSliceSave(tampered.state, pack, catalog))).toBe('CAREER_SLICE_INVALID_STATE');
    expect(errorCode(() => serializeCareerSliceSave(null as unknown as CareerSliceState, pack, catalog))).toBe('CAREER_SLICE_INVALID_STATE');
  });

  it('职业切片使用独立自动存档槽，不覆盖旧夜班兼容存档', () => {
    const legacySlot = 'autosave';
    expect(CAREER_SLICE_AUTO_SLOT).not.toBe(legacySlot);
    const values = new Map<string, string>([[legacySlot, 'legacy-compat-save']]);
    const store: SaveStore = {
      listSlots: () => [...values.keys()],
      load: (slot) => values.get(slot) ?? null,
      save: (slot, value) => { values.set(slot, value); },
      remove: (slot) => { values.delete(slot); },
    };
    const state = oneShift();
    store.save(CAREER_SLICE_AUTO_SLOT, serializeCareerSliceSave(state, pack, catalog));
    expect(values.get(legacySlot)).toBe('legacy-compat-save');
    expect(parseCareerSliceSave(store.load(CAREER_SLICE_AUTO_SLOT)!, pack, catalog)).toEqual({ ok: true, state });
  });
});
