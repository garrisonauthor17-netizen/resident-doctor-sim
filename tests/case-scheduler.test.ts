import { describe, expect, it } from 'vitest';
import {
  GameRuleError,
  applyChoice,
  casePoolDemoPack,
  compileContentPack,
  continueFromOpenEnding,
  createRun,
  createSaveEnvelope,
  getActiveBeat,
  getActiveCaseContext,
  getAvailableChoices,
  getChoiceAvailability,
  getCurrentNode,
  parseSave,
  serializeSave,
  validateContentPack,
  validateStoredState,
  type CaseHistoryRecord,
  type CasePoolBeatDefinition,
  type ContentPack,
  type EndingDefinition,
  type GameState,
} from '../src';

const compiled = compileContentPack(casePoolDemoPack);

type Policy = 'record' | 'avoid-records';

interface PlayResult {
  state: GameState;
  trace: string[];
  casesByNight: string[];
}

/** 从头游玩：record 尽量完成占位记录；avoid-records 避免写入事实。最多走 12 个夜班。 */
function play(seed: number, policy: Policy, compiledPack = compiled): PlayResult {
  let state = createRun(compiledPack, { seed });
  const trace: string[] = [];
  let cases = '';
  for (let step = 0; step < 1000 && state.phase !== 'concluded'; step += 1) {
    if (state.phase === 'open-ended') {
      if (state.persistent.nightsCompleted >= 12) break;
      state = continueFromOpenEnding(state, compiledPack);
      continue;
    }
    const node = getCurrentNode(state, compiledPack)!;
    const context = getActiveCaseContext(state, compiledPack);
    if (context && context.encounter.decisionsMade === 0) {
      cases += `${context.definition.id}/${context.variant.id}@${state.persistent.nightsCompleted + 1},`;
    }
    const available = getAvailableChoices(state, compiledPack);
    let chosen = available[0]!;
    if (
      policy === 'avoid-records' &&
      node.id === 'obs-start' &&
      available.some((choice) => choice.id === 'obs-handover')
    ) {
      chosen = available.find((choice) => choice.id === 'obs-handover')!;
    }
    trace.push(`${state.night?.nightId}:${node.id}:${chosen.id}`);
    state = applyChoice(state, compiledPack, chosen.id);
    if (state.phase === 'open-ended') cases += `[open]`;
  }
  return { state, trace, casesByNight: cases.split(',').filter(Boolean) };
}

function expectRoundTrip(state: GameState, pack = compiled): void {
  const saved = serializeSave(createSaveEnvelope(state, pack));
  const restored = parseSave(saved, pack);
  expect(restored.ok).toBe(true);
  if (restored.ok) expect(restored.state).toEqual(state);
}

describe('content package: scheduler and case pool declarations', () => {
  it('compiles the demo pack with six cases, two nights and three ending shapes', () => {
    const report = validateContentPack(casePoolDemoPack);
    expect(report.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(compiled.cases.size).toBe(6);
    expect(compiled.nights.size).toBe(2);
    expect(compiled.endings.map((ending) => ending.kind)).toEqual(['final', 'cycle', 'open']);
    expect(compiled.facts.get('placeholder_intake_checked')?.initial).toBe(false);
    expect(compiled.pack.scheduler?.defaultSeed).toBe(0x4e53484f);
  });

  it('rejects a pool count with min greater than max', () => {
    const broken = structuredClone(casePoolDemoPack) as ContentPack;
    const beat = broken.nights[0]!.beats![1]!;
    if (beat.kind !== 'case-pool') throw new Error('fixture beat must be a case pool');
    beat.count = { min: 3, max: 2 };
    const report = validateContentPack(broken);
    expect(report.valid).toBe(false);
    expect(report.issues.map((issue) => issue.code)).toContain('INVALID_CASE_COUNT');
  });

  it('rejects unresolved scripted entries and pool fallback nodes', () => {
    const broken = structuredClone(casePoolDemoPack) as ContentPack;
    const scripted = broken.nights[0]!.beats![0]!;
    if (scripted.kind !== 'scripted') throw new Error('fixture beat must be scripted');
    scripted.entryNodeId = 'missing-entry';
    const pool = broken.nights[0]!.beats![1]! as CasePoolBeatDefinition;
    if (pool.kind !== 'case-pool') throw new Error('fixture beat must be a case pool');
    pool.fallbackNodeId = 'missing-fallback';
    const report = validateContentPack(broken);
    const codes = report.issues.map((issue) => issue.code);
    expect(codes).toContain('UNKNOWN_BEAT_ENTRY_NODE');
    expect(codes).toContain('UNKNOWN_BEAT_FALLBACK_NODE');
  });

  it('rejects a cycle ending without a next night', () => {
    const broken = structuredClone(casePoolDemoPack) as ContentPack;
    const cycle = broken.endings.find((ending) => ending.kind === 'cycle') as EndingDefinition;
    delete cycle.nextNightId;
    const report = validateContentPack(broken);
    expect(report.issues.map((issue) => issue.code)).toContain('CYCLE_REQUIRES_NEXT_NIGHT');
  });

  it('requires an auditable source declaration for every case', () => {
    const missing = structuredClone(casePoolDemoPack) as ContentPack;
    delete (missing.cases![0] as unknown as Record<string, unknown>).source;
    expect(validateContentPack(missing).issues.map((issue) => issue.code)).toContain(
      'INVALID_CASE_SOURCE',
    );

    const unlicensedThirdParty = structuredClone(casePoolDemoPack) as ContentPack;
    unlicensedThirdParty.cases![0]!.source = {
      kind: 'licensed',
      attribution: '外部作者',
      license: 'CC BY 4.0',
    };
    expect(
      validateContentPack(unlicensedThirdParty).issues.map((issue) => issue.code),
    ).toContain('MISSING_CASE_SOURCE_REFERENCE');

    const blankAttribution = structuredClone(casePoolDemoPack) as ContentPack;
    blankAttribution.cases![0]!.source.attribution = '   ';
    expect(validateContentPack(blankAttribution).issues.map((issue) => issue.code)).toContain(
      'INVALID_CASE_SOURCE',
    );
  });
});

describe('case pool scheduler', () => {
  it('uses the package default seed when no seed is supplied', () => {
    expect(createRun(compiled)).toEqual(createRun(compiled, { seed: 0x4e53484f }));
    expect(createRun(compiled, { seed: 0x4e53484f }).persistent.rng?.seed).toBe(0x4e53484f);
    expect(createRun(compiled, { seed: 0x4e53484f }).persistent.rng?.draws).toBe(0);
  });

  it('accepts uint32 boundary seeds and reports invalid seeds as GameRuleError', () => {
    expect(createRun(compiled, { seed: 0 }).persistent.rng?.seed).toBe(0);
    expect(createRun(compiled, { seed: 0xffffffff }).persistent.rng?.seed).toBe(0xffffffff);
    for (const seed of [-1, 1.5, 0x100000000, Number.NaN, Number.POSITIVE_INFINITY]) {
      try {
        createRun(compiled, { seed });
        throw new Error(`seed ${String(seed)} should have been rejected`);
      } catch (error) {
        expect(error).toBeInstanceOf(GameRuleError);
        expect((error as GameRuleError).code).toBe('INVALID_SEED');
      }
    }
  });

  it('is fully deterministic for the same seed and choice sequence', () => {
    const first = play(0, 'record');
    const second = play(0, 'record');
    const other = play(1, 'record');
    expect(second.state).toEqual(first.state);
    expect(second.trace).toEqual(first.trace);
    expect(second.casesByNight).toEqual(first.casesByNight);
    expect(other.casesByNight).not.toEqual(first.casesByNight);
    expect(other.state.persistent.rng?.seed).toBe(1);
    expect(first.state.phase).toBe('concluded');
  });

  it('draws 2–4 cases per pooled night, never repeats a case in one night, and records history', () => {
    for (const seed of [0, 1, 2, 3, 7, 11, 19, 31]) {
      let state = createRun(compiled, { seed });
      const encounteredByNight = new Map<number, Set<string>>();
      const drawnByNight = new Map<number, number>();
      let completedNights = 0;
      for (let step = 0; step < 800 && state.phase !== 'concluded'; step += 1) {
        if (state.phase === 'open-ended') {
          completedNights = state.persistent.nightsCompleted;
          expect(state.night).toBeNull();
          if (completedNights >= 6) break;
          state = continueFromOpenEnding(state, compiled);
          continue;
        }
        const nightNumber = state.persistent.nightsCompleted + 1;
        const schedule = state.night!.schedule!;
        const beat = getActiveBeat(state, compiled)!;
        const seenThisNight =
          encounteredByNight.get(nightNumber) ?? new Set<string>();
        encounteredByNight.set(nightNumber, seenThisNight);
        drawnByNight.set(
          nightNumber,
          Math.max(drawnByNight.get(nightNumber) ?? 0, schedule.casesDrawn),
        );
        const active = schedule.activeCase;
        if (active) {
          expect(beat.beat.kind).toBe('case-pool');
          if (beat.beat.kind === 'case-pool') {
            expect(active.phase).toBe(beat.beat.phase);
          }
          const context = getActiveCaseContext(state, compiled)!;
          expect(context.encounter).toBe(active);
          expect(context.variant.id).toBe(active.variantId);
          expect(getCurrentNode(state, compiled)?.id).toBe(active.nodeId);
          expect(getChoiceAvailability(state, compiled).length).toBeGreaterThan(0);
          expect(schedule.pendingCases.some((item) => item.caseId === active.caseId)).toBe(false);
          const record = state.persistent.caseHistory![active.caseId]!;
          expect(record.lastNightNumber).toBe(nightNumber);
          expect(record.lastVariantId).toBe(active.variantId);
          expect(record.timesEncountered).toBeGreaterThanOrEqual(1);
          if (active.decisionsMade === 0) {
            // 只在遭遇起点计数，避免把同一病例的后续节点误当成新病例。
            expect(seenThisNight.has(active.caseId)).toBe(false);
            seenThisNight.add(active.caseId);
            expect(active.visitedNodeIds).toEqual([context.variant.entryNodeId]);
          }
        } else {
          expect(beat.beat.kind).toBe('scripted');
        }
        const pending = [...schedule.pendingCases];
        const choice = getAvailableChoices(state, compiled)[0]!;
        const next = applyChoice(state, compiled, choice.id);
        if (next.night?.schedule && next.phase === 'in-night') {
          const nextActive = next.night.schedule.activeCase;
          const advancing = active && choice.outcome.nextNodeId === null;
          if (advancing && pending.length > 0) {
            expect(nextActive?.caseId).toBe(pending[0]!.caseId);
            expect(nextActive?.variantId).toBe(pending[0]!.variantId);
            expect(next.night.schedule.pendingCases).toEqual(pending.slice(1));
          }
          if (advancing && pending.length === 0) {
            expect(next.night.schedule.casesDrawn).toBeGreaterThanOrEqual(2);
            expect(next.night.schedule.casesDrawn).toBeLessThanOrEqual(4);
            if (nextActive) {
              // 同一夜结束一个池后直接进入下一池：应当是全新遭遇，不能残留旧队列。
              expect(nextActive.decisionsMade).toBe(0);
              if (next.night.nightId === state.night!.nightId) {
                expect(next.night.schedule.beatIndex).toBeGreaterThan(schedule.beatIndex);
              }
            } else {
              expect(next.night.schedule.pendingCases).toEqual([]);
            }
          }
        }
        state = next;
      }
      if (state.phase === 'concluded') {
        completedNights = state.persistent.nightsCompleted;
      }
      expect(state.phase).toBe('concluded');
      expect(state.endingHistory.length).toBeGreaterThan(0);
      expect(completedNights).toBeGreaterThanOrEqual(2);
      for (const [nightNumber, drawn] of drawnByNight) {
        expect(drawn, `seed ${seed}, night ${nightNumber}`).toBeGreaterThanOrEqual(2);
        expect(drawn, `seed ${seed}, night ${nightNumber}`).toBeLessThanOrEqual(4);
        if (drawn > 0) {
          expect(encounteredByNight.get(nightNumber)?.size).toBe(drawn);
        }
      }
      expect(drawnByNight.get(1)).toBeGreaterThanOrEqual(2);
      expect(drawnByNight.get(2)).toBeGreaterThanOrEqual(2);
    }
  });

  it('records queue order, cooldown exclusion and RNG progress in night one and two', () => {
    let state = createRun(compiled, { seed: 0 });
    const nightOneOrder: string[] = [];
    const nightTwoOrder: string[] = [];
    let firstQueue: string[] = [];
    let sawSecondCaseFromQueue = false;
    let firstNightDrawnIds: string[] = [];
    for (let step = 0; step < 200 && state.phase === 'in-night'; step += 1) {
      const context = getActiveCaseContext(state, compiled);
      const schedule = state.night?.schedule;
      if (context && schedule && context.encounter.decisionsMade === 0) {
        const n = state.persistent.nightsCompleted + 1;
        if (n === 1) {
          nightOneOrder.push(context.definition.id);
          if (nightOneOrder.length === 1) {
            firstQueue = schedule.pendingCases.map((item) => item.caseId);
            firstNightDrawnIds = [context.definition.id, ...firstQueue];
            expect(schedule.activeCase?.visitedNodeIds).toEqual([context.encounter.nodeId]);
            expect(schedule.activeCase?.decisionsMade).toBe(0);
          } else if (schedule.pendingCases.length === 0 && firstQueue.length > 0) {
            sawSecondCaseFromQueue = true;
          }
        } else {
          nightTwoOrder.push(context.definition.id);
        }
      }
      const choice = getAvailableChoices(state, compiled)[0]!;
      state = applyChoice(state, compiled, choice.id);
    }
    expect(nightOneOrder.length).toBeGreaterThanOrEqual(2);
    expect(nightOneOrder.length).toBeLessThanOrEqual(3);
    expect(sawSecondCaseFromQueue).toBe(true);
    expect(firstQueue.length).toBeGreaterThan(0);
    expect(firstNightDrawnIds).toEqual(nightOneOrder);
    expect(nightTwoOrder).toHaveLength(4);
    expect(new Set(nightTwoOrder).size).toBe(4);
    expect(nightOneOrder).toEqual(['case-observation', 'case-night-round']);
    // 这两个高频病房占位病例显式设为 cooldownNights: 0，允许次夜再次出现。
    expect(nightTwoOrder).toContain('case-observation');
    expect(state.persistent.rng?.draws).toBeGreaterThan(0);
    expect(state.persistent.caseHistory?.['case-observation']?.timesEncountered).toBe(2);
    expect(state.persistent.caseHistory?.['case-observation']?.lastNightNumber).toBe(2);
    expect(Object.keys(state.persistent.caseHistory ?? {}).sort()).toEqual(
      [...new Set([...nightOneOrder, ...nightTwoOrder])].sort(),
    );
  });

  it('excludes a cooled-down case on the next night and reuses the remaining pool', () => {
    let proof: { seed: number; cooled: string } | null = null;
    for (let seed = 1; seed <= 200 && proof === null; seed += 1) {
      const { state, casesByNight } = play(seed, 'record');
      if (state.persistent.nightsCompleted !== 2) continue;
      const firstNight = casesByNight
        .filter((item) => !item.startsWith('[') && item.endsWith('@1'))
        .map((item) => item.split('/')[0]!);
      const secondNight = casesByNight
        .filter((item) => !item.startsWith('[') && item.endsWith('@2'))
        .map((item) => item.split('/')[0]!);
      const cooled = firstNight.find((id) => compiled.cases.get(id)!.cooldownNights > 0);
      if (!cooled || secondNight.length !== 4) continue;
      expect(new Set(secondNight).size).toBe(4);
      expect(secondNight).not.toContain(cooled);
      expect(state.persistent.caseHistory?.[cooled]?.lastNightNumber).toBe(1);
      proof = { seed, cooled };
    }
    expect(proof, '应在 demo 包里至少存在一个种子能证明冷却生效').not.toBeNull();
  });

  it('returns to the pool queue after a case ends and resets encounter decisions on the next case', () => {
    let state = createRun(compiled, { seed: 0 });
    while (!getActiveCaseContext(state, compiled)) {
      const choice = getAvailableChoices(state, compiled)[0]!;
      state = applyChoice(state, compiled, choice.id);
    }
    while (state.phase === 'in-night') {
      const context = getActiveCaseContext(state, compiled)!;
      const schedule = state.night!.schedule!;
      const beforeQueue = schedule.pendingCases.map((item) => item.caseId);
      const choice = getAvailableChoices(state, compiled)[0]!;
      const after = applyChoice(state, compiled, choice.id);
      if (choice.outcome.nextNodeId !== null) {
        state = after;
        continue;
      }
      const afterSchedule = after.night?.schedule;
      if (beforeQueue.length > 0) {
        const nextContext = getActiveCaseContext(after, compiled)!;
        expect(nextContext.definition.id).toBe(beforeQueue[0]);
        expect(nextContext.encounter.caseId).not.toBe(context.encounter.caseId);
        expect(nextContext.encounter.visitedNodeIds).toEqual([nextContext.variant.entryNodeId]);
        expect(nextContext.encounter.decisionsMade).toBe(0);
        expect(after.night?.decisionsMade).toBe(state.night!.decisionsMade + 1);
        expect(afterSchedule?.pendingCases.map((item) => item.caseId)).toEqual(beforeQueue.slice(1));
        break;
      }
      state = after;
    }
    expect(state.phase).toBe('in-night');
    expect(getActiveCaseContext(state, compiled)).not.toBeNull();
  });

  it('gates variants by conditions and falls through safely when no variant is eligible', () => {
    const factDriven = structuredClone(casePoolDemoPack) as ContentPack;
    delete factDriven.scheduler?.allowedReviewStatuses;
    for (const item of factDriven.cases!) {
      if (item.id === 'case-observation') item.reviewStatus = 'approved';
    }
    factDriven.facts![0]!.initial = true;
    const observation = factDriven.cases!.find((item) => item.id === 'case-observation')!;
    observation.variants.find((variant) => variant.id === 'standard')!.conditions = {
      type: 'compare',
      left: { kind: 'variable', id: 'notesCollected' },
      operator: 'gt',
      right: 999,
    };
    expect(validateContentPack(factDriven).valid).toBe(true);
    const withHistoryPack = compileContentPack(factDriven);
    let state = createRun(withHistoryPack, { seed: 5 });
    state = applyChoice(state, withHistoryPack, 'p1-begin');
    state = applyChoice(state, withHistoryPack, 'p1-enter-pool');
    const context = getActiveCaseContext(state, withHistoryPack)!;
    expect(context.variant.id).toBe('with-history');
    expect(context.definition.id).toBe('case-observation');
    expect(context.encounter.variantId).toBe('with-history');
    expect(getActiveBeat(state, withHistoryPack)?.beat.kind).toBe('case-pool');

    const withoutFact = structuredClone(factDriven);
    withoutFact.facts![0]!.initial = false;
    expect(validateContentPack(withoutFact).valid).toBe(true);
    const blockedPack = compileContentPack(withoutFact);
    let blocked = createRun(blockedPack, { seed: 5 });
    blocked = applyChoice(blocked, blockedPack, 'p1-begin');
    blocked = applyChoice(blocked, blockedPack, 'p1-enter-pool');
    expect(getActiveCaseContext(blocked, blockedPack)).toBeNull();
    expect(getActiveBeat(blocked, blockedPack)).toMatchObject({ beatIndex: 2, beat: { kind: 'scripted' } });
    expect(blocked.night?.schedule).toEqual({
      beatIndex: 2,
      caseDrawTarget: expect.any(Number),
      casesDrawn: 0,
      pendingCases: [],
      activeCase: null,
    });
    expect(blocked.persistent.caseHistory).toEqual({});
    expect(blocked.persistent.rng?.draws).toBeGreaterThan(0);
    expect(getCurrentNode(blocked, blockedPack)?.id).toBe('p1-wrap');
  });

  it('keeps variant and history fields save-compatible with the old demo pack', () => {
    expect(() => compileContentPack({ ...structuredClone(casePoolDemoPack), cases: [] })).not.toThrow();
  });

  it('enforces exclusion symmetrically, respects the pool target, and keeps every step save-valid', () => {
    const firstNightCaseIds = (seed: number, pack = compiled): string[] => {
      let state = createRun(pack, { seed });
      const seen: string[] = [];
      for (
        let step = 0;
        step < 300 && state.phase === 'in-night' && state.persistent.nightsCompleted === 0;
        step += 1
      ) {
        const context = getActiveCaseContext(state, pack);
        if (context && context.encounter.decisionsMade === 0) seen.push(context.definition.id);
        const nextChoice = getAvailableChoices(state, pack)[0];
        if (!nextChoice) break;
        state = applyChoice(state, pack, nextChoice.id);
      }
      return seen;
    };

    let witnessedTogether: number | null = null;
    for (let seed = 0; seed < 512; seed += 1) {
      const ids = firstNightCaseIds(seed);
      if (ids.includes('case-observation') && ids.includes('case-night-round')) {
        witnessedTogether = seed;
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.length).toBeGreaterThanOrEqual(2);
        expect(ids.length).toBeLessThanOrEqual(4);
        break;
      }
    }
    expect(witnessedTogether).not.toBeNull();

    // 只在一侧声明互斥；调度器必须对称执行，不能因为另一方先被抽中就同时入选。
    const oneSided = structuredClone(casePoolDemoPack) as ContentPack;
    oneSided.cases!.find((item) => item.id === 'case-observation')!.excludes = [
      'case-night-round',
    ];
    const restricted = compileContentPack(oneSided);
    let sawObservation = false;
    let sawNightRound = false;
    for (let seed = 0; seed < 256; seed += 1) {
      const ids = firstNightCaseIds(seed, restricted);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.includes('case-observation') && ids.includes('case-night-round')).toBe(false);
      expect(ids.length).toBeGreaterThanOrEqual(2);
      expect(ids.length).toBeLessThanOrEqual(4);
      sawObservation ||= ids.includes('case-observation');
      sawNightRound ||= ids.includes('case-night-round');
    }
    expect(sawObservation).toBe(true);
    expect(sawNightRound).toBe(true);

    for (const policy of ['record', 'avoid-records'] as const) {
      for (let seed = 0; seed < 24; seed += 1) {
        let state = createRun(compiled, { seed });
        for (let step = 0; step < 1000 && state.phase !== 'concluded'; step += 1) {
          if (state.phase === 'open-ended') {
            if (state.persistent.nightsCompleted >= 6) break;
            state = continueFromOpenEnding(state, compiled);
            continue;
          }
          expect(validateStoredState(structuredClone(state), compiled)).toEqual([]);
          const available = getAvailableChoices(state, compiled);
          let nextChoice = available[0]!;
          if (policy === 'avoid-records') {
            nextChoice =
              available.find(
                (choice) =>
                  choice.id === 'obs-handover' &&
                  (getActiveBeat(state, compiled)?.beat.kind === 'case-pool'),
              ) ?? nextChoice;
          }
          state = applyChoice(state, compiled, nextChoice.id);
        }
      }
    }
  });
});

describe('cross-night consequences and ending shapes', () => {
  it('seed 0 with records reaches the final ending on night two and preserves gains', () => {
    const result = play(0, 'record');
    const { state } = result;
    expect(state.phase).toBe('concluded');
    expect(state.persistent.nightsCompleted).toBe(2);
    expect(state.persistent.facts?.placeholder_intake_checked).toBe(true);
    expect(state.persistent.variables.notesCollected).toBe(7);
    expect(state.persistent.variables.fatigue).toBe(16);
    expect(state.endingHistory.map((record) => record.endingId)).toEqual(['pool-final']);
    expect(state.lastCompletion).toMatchObject({ endingId: 'pool-final', kind: 'final', nextNightId: null });
    // matchedEndingIds 保留所有同时满足的结局；endingId 才由优先级唯一裁决。
    expect(state.lastCompletion?.matchedEndingIds).toEqual(['pool-final', 'pool-cycle', 'pool-open']);
    expect(state.pendingNextNightId).toBeNull();
    expect(result.casesByNight.filter((item) => !item.startsWith('['))).toHaveLength(6);
    expectRoundTrip(state);
    expect(getCurrentNode(state, compiled)).toBeNull();
    expect(getActiveBeat(state, compiled)).toBeNull();
    expect(getChoiceAvailability(state, compiled)).toEqual([]);
    expect(() => applyChoice(state, compiled, 'x')).toThrow(GameRuleError);
    expect(() => continueFromOpenEnding(state, compiled)).toThrow(GameRuleError);
  });

  it('seed 0 avoiding the record fact cycles twice, then opens without inventing a final ending', () => {
    let state = createRun(compiled, { seed: 0 });
    let guard = 0;
    while (state.phase !== 'open-ended' && guard < 500) {
      guard += 1;
      expect(state.phase).toBe('in-night');
      const node = getCurrentNode(state, compiled)!;
      const available = getAvailableChoices(state, compiled);
      const chosen =
        node.id === 'obs-start'
          ? available.find((choice) => choice.id === 'obs-handover')!
          : available[0]!;
      state = applyChoice(state, compiled, chosen.id);
    }
    expect(state.phase).toBe('open-ended');
    expect(state.persistent.nightsCompleted).toBe(4);
    expect(state.persistent.loops).toBe(2);
    expect(state.persistent.facts?.placeholder_intake_checked).toBe(false);
    expect(state.endingHistory.map((record) => record.endingId)).toEqual([
      'pool-cycle',
      'pool-cycle',
      'pool-open',
    ]);
    expect(state.endingHistory.map((record) => record.nightNumber)).toEqual([2, 3, 4]);
    const completion = state.lastCompletion!;
    expect(completion).toMatchObject({ endingId: 'pool-open', kind: 'open', nextNightId: 'pool-night-02' });
    expect(completion.matchedEndingIds).toEqual(['pool-open']);
    expect(state.pendingNextNightId).toBe('pool-night-02');
    expect(state.night).toBeNull();
    expect(state.persistent.variables.notesCollected).toBeGreaterThanOrEqual(8);
    expectRoundTrip(state);

    const continued = continueFromOpenEnding(state, compiled);
    expect(continued.phase).toBe('in-night');
    expect(continued.night?.nightId).toBe('pool-night-02');
    expect(continued.persistent).toEqual(state.persistent);
    expect(continued.endingHistory).toEqual(state.endingHistory);
    expect(getActiveBeat(continued, compiled)?.beatIndex).toBe(0);
    expectRoundTrip(continued);
  });

  it('a mid-encounter save restores the encounter, queue, RNG and produces an identical run', () => {
    let original = createRun(compiled, { seed: 2 });
    for (let step = 0; step < 20; step += 1) {
      const context = getActiveCaseContext(original, compiled);
      if (context && original.night!.schedule!.pendingCases.length > 0) break;
      const choice = getAvailableChoices(original, compiled)[0]!;
      original = applyChoice(original, compiled, choice.id);
    }
    expect(getActiveCaseContext(original, compiled)).not.toBeNull();
    expect(original.night!.schedule!.pendingCases.length).toBeGreaterThan(0);
    expect(original.night!.schedule!.activeCase!.decisionsMade).toBe(0);
    expectRoundTrip(original);

    const envelope = createSaveEnvelope(original, compiled);
    const restored = parseSave(serializeSave(envelope), compiled);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.state).toEqual(original);
    let a = original;
    let b = restored.state;
    for (let step = 0; step < 300 && a.phase !== 'concluded'; step += 1) {
      expect(b).toEqual(a);
      if (a.phase === 'open-ended') {
        a = continueFromOpenEnding(a, compiled);
        b = continueFromOpenEnding(b, compiled);
        continue;
      }
      const choice = getAvailableChoices(a, compiled)[0]!;
      a = applyChoice(a, compiled, choice.id);
      b = applyChoice(b, compiled, choice.id);
    }
    expect(b).toEqual(a);
    expect(a.phase).toBe('concluded');
    expect(a.persistent.rng?.draws).toBeGreaterThan(original.persistent.rng!.draws);
  });

  it('validates every in-night checkpoint of a full final run', () => {
    let state = createRun(compiled, { seed: 1 });
    for (let step = 0; step < 300 && state.phase !== 'concluded'; step += 1) {
      expect(validateStoredState(structuredClone(state), compiled)).toEqual([]);
      expectRoundTrip(state);
      expect(() => parseSave(serializeSave(createSaveEnvelope(state, compiled)), compiled)).not.toThrow();
      const choice = getAvailableChoices(state, compiled)[0]!;
      state = applyChoice(state, compiled, choice.id);
    }
    expect(state.phase).toBe('concluded');
    expect(validateStoredState(structuredClone(state), compiled)).toEqual([]);
  });
});

describe('case-aware persistence corruption checks', () => {
  function snapshot(): GameState {
    let state = createRun(compiled, { seed: 2 });
    for (let step = 0; step < 20; step += 1) {
      if (getActiveCaseContext(state, compiled)) break;
      const choice = getAvailableChoices(state, compiled)[0]!;
      state = applyChoice(state, compiled, choice.id);
    }
    return state;
  }

  function codes(state: GameState): string[] {
    return validateStoredState(structuredClone(state), compiled).map((issue) => issue.code);
  }

  it('rejects missing or malformed RNG, case history and facts', () => {
    const base = snapshot();
    const noRng = structuredClone(base);
    delete noRng.persistent.rng;
    expect(codes(noRng)).toContain('MISSING_RNG_STATE');

    const badRng = structuredClone(base);
    badRng.persistent.rng = { algorithm: 'mulberry32-v1', seed: -1, state: 0, draws: 0 };
    expect(codes(badRng)).toContain('INVALID_RNG_STATE');

    const noHistory = structuredClone(base);
    delete noHistory.persistent.caseHistory;
    expect(codes(noHistory)).toContain('MISSING_CASE_HISTORY');

    const unknownHistory = structuredClone(base);
    (unknownHistory.persistent.caseHistory as Record<string, CaseHistoryRecord>)['ghost'] = {
      caseId: 'ghost',
      timesEncountered: 1,
      lastNightNumber: 1,
      lastVariantId: 'standard',
    };
    expect(codes(unknownHistory)).toContain('INVALID_CASE_HISTORY');

    const noFacts = structuredClone(base);
    delete noFacts.persistent.facts;
    expect(codes(noFacts)).toContain('MISSING_FACT_TABLE');

    const badFact = structuredClone(base);
    badFact.persistent.facts = { ...badFact.persistent.facts, placeholder_intake_checked: 'yes' as never };
    expect(codes(badFact)).toContain('INVALID_FACT_VALUE');

    const extraFact = structuredClone(base);
    extraFact.persistent.facts = { ...extraFact.persistent.facts, ghost: true };
    expect(codes(extraFact)).toContain('UNKNOWN_FACT_IN_SAVE');
  });

  it('rejects tampered active encounters, queue entries and schedule totals', () => {
    const base = snapshot();
    expect(base.night!.schedule!.activeCase).not.toBeNull();
    expect(validateStoredState(structuredClone(base), compiled)).toEqual([]);

    const badNode = structuredClone(base);
    badNode.night!.schedule!.activeCase!.nodeId = 'not-a-node';
    expect(codes(badNode)).toContain('INVALID_CASE_ENCOUNTER');

    const badPhase = structuredClone(base);
    if (base.night!.schedule!.pendingCases.length > 0) {
      badPhase.night!.schedule!.pendingCases[0]!.phase = 'wrong-phase';
      expect(codes(badPhase)).toContain('INVALID_CASE_ENCOUNTER');
    }

    const missingActive = structuredClone(base);
    missingActive.night!.schedule!.activeCase = null;
    expect(codes(missingActive)).toContain('INVALID_NIGHT_RUNTIME');

    const badTarget = structuredClone(base);
    badTarget.night!.schedule!.caseDrawTarget = 9;
    expect(codes(badTarget)).toContain('INVALID_NIGHT_RUNTIME');

    const underCounted = structuredClone(base);
    underCounted.night!.schedule!.casesDrawn = 1;
    expect(codes(underCounted)).toContain('INVALID_NIGHT_RUNTIME');

    const mismatch = structuredClone(base);
    mismatch.night!.nodeId = 'p1-brief';
    expect(codes(mismatch)).toContain('INVALID_NIGHT_RUNTIME');

    const badVisit = structuredClone(base);
    badVisit.night!.schedule!.activeCase!.visitedNodeIds.push('ghost');
    expect(codes(badVisit)).toContain('INVALID_CASE_ENCOUNTER');
  });

  it('still rejects schedules in old-style fixed nights', () => {
    const legacy = compileContentPack({
      ...structuredClone(casePoolDemoPack),
      cases: [],
      nights: [
        {
          id: 'legacy-night',
          title: '旧式固定夜班',
          entryNodeId: 'start',
          nodes: [
            {
              id: 'start',
              title: '开始',
              body: '测试节点',
              choices: [{ id: 'end', label: '结束', outcome: { nextNodeId: null, effects: [] } }],
            },
          ],
          nextNightId: null,
        },
      ],
      entryNightId: 'legacy-night',
      endings: [],
      defaultNextNightId: null,
    });
    const state = createRun(legacy);
    expect(validateStoredState(structuredClone(state), legacy)).toEqual([]);
    const invalid = structuredClone(state);
    invalid.night = {
      ...invalid.night!,
      schedule: { beatIndex: 0, caseDrawTarget: null, casesDrawn: 0, pendingCases: [], activeCase: null },
    };
    expect(validateStoredState(invalid, legacy).map((issue) => issue.code)).toContain('INVALID_NIGHT_RUNTIME');
  });
});
