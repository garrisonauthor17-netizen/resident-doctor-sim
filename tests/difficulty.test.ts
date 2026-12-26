import { describe, expect, it } from 'vitest';
import {
  CASE_DIFFICULTIES,
  CASE_DIFFICULTY_TIERS,
  applyChoice,
  casePoolDemoPack,
  compileContentPack,
  createRun,
  deriveCaseDifficultyTier,
  getActiveCaseContext,
  getAvailableChoices,
  getCaseDifficultyTier,
  validateContentPack,
  type CaseDifficulty,
  type CaseDifficultyTier,
  type CasePoolBeatDefinition,
  type CasePoolFilters,
  type CompiledContentPack,
  type ContentPack,
  type SchedulerWeights,
} from '../src';

/** 仅用于测试的合成夹具：不引入真实病例或医学术语。 */
const demoCompiled = compileContentPack(casePoolDemoPack);

function cloneDemo(): ContentPack {
  return structuredClone(casePoolDemoPack) as ContentPack;
}

function firstPoolBeat(pack: ContentPack): CasePoolBeatDefinition {
  const beat = pack.nights[0]?.beats?.find((item) => item.kind === 'case-pool');
  if (!beat || beat.kind !== 'case-pool') throw new Error('fixture 缺少第一夜病例池');
  return beat;
}

interface FirstPoolResult {
  history: string[];
  firstId: string;
  firstTier: CaseDifficultyTier;
}

/** 推进到第一夜首次进入病例池：history 是本次整池抽出的全部病例。 */
function firstPool(compiled: CompiledContentPack, seed: number): FirstPoolResult {
  let state = createRun(compiled, { seed });
  for (let step = 0; step < 40; step += 1) {
    const active = getActiveCaseContext(state, compiled);
    if (active) {
      return {
        history: Object.keys(state.persistent.caseHistory ?? {}).sort(),
        firstId: active.definition.id,
        firstTier: getCaseDifficultyTier(active.definition),
      };
    }
    const choice = getAvailableChoices(state, compiled)[0];
    if (!choice) throw new Error('fixture 意外停在无可选节点的位置');
    state = applyChoice(state, compiled, choice.id);
  }
  throw new Error('fixture 未能在限定步数内进入病例池');
}

function issueFor(
  pack: ContentPack,
  code: string,
): { severity: string; code: string; path: string } | undefined {
  return validateContentPack(pack).issues.find(
    (issue) => issue.severity === 'error' && issue.code === code,
  );
}

/** 两个 expert 夹具、其余四个 standard；只改合成元数据，不改节点/选项。 */
function twoExpertPack(): ContentPack {
  const pack = cloneDemo();
  const consult = pack.cases?.find((item) => item.id === 'case-consult');
  const urgent = pack.cases?.find((item) => item.id === 'case-urgent-call');
  if (!consult || !urgent) throw new Error('fixture 病例缺失');
  consult.difficulty = 5;
  // 一个保持省略，验证旧式未显式标注的病例同样能被层级筛选与加权。
  delete consult.difficultyTier;
  urgent.difficulty = 5;
  urgent.difficultyTier = 'expert';
  return pack;
}

describe('D-021 难度层级：标注、向后兼容与校验', () => {
  it('五档数值难度映射到三档层级，显式标注优先', () => {
    expect(CASE_DIFFICULTY_TIERS).toEqual(['standard', 'hard', 'expert']);
    expect(CASE_DIFFICULTIES).toEqual([1, 2, 3, 4, 5]);
    expect(CASE_DIFFICULTIES.map((value) => deriveCaseDifficultyTier(value))).toEqual([
      'standard',
      'standard',
      'hard',
      'hard',
      'expert',
    ]);
    expect(getCaseDifficultyTier({ difficulty: 2 })).toBe('standard');
    expect(getCaseDifficultyTier({ difficulty: 2, difficultyTier: 'expert' })).toBe('expert');
  });

  it('演示占位包用显式标签通过校验，仍保留既有数值难度与三因子权重', () => {
    expect(validateContentPack(casePoolDemoPack).valid).toBe(true);
    expect(demoCompiled.pack.scheduler?.weights).toEqual({
      severity: { routine: 1, urgent: 1.2, critical: 1.5 },
      rarity: { common: 1, uncommon: 0.8, rare: 0.5 },
      difficulty: { '1': 1.1, '2': 1, '3': 0.8, '4': 0.6, '5': 0.4 },
    });
    expect(demoCompiled.pack.cases?.map((item) => item.difficultyTier)).toEqual([
      'standard',
      'standard',
      'standard',
      'hard',
      'standard',
      'standard',
    ]);
  });

  it('省略 difficultyTier 的旧内容包不迁移也得到相同运行结果', () => {
    const legacy = cloneDemo();
    for (const item of legacy.cases ?? []) delete item.difficultyTier;
    expect(validateContentPack(legacy).valid).toBe(true);
    const legacyCompiled = compileContentPack(legacy);
    for (const seed of [0, 1, 2, 7, 0x4e53484f, 0xffffffff]) {
      expect(firstPool(legacyCompiled, seed)).toEqual(firstPool(demoCompiled, seed));
    }
    for (const item of legacyCompiled.cases.values()) {
      expect(getCaseDifficultyTier(item)).toBe(deriveCaseDifficultyTier(item.difficulty));
    }
  });

  it('三个层级均接受显式标注，且每个数值可落在对应区间内', () => {
    for (const tier of CASE_DIFFICULTY_TIERS) {
      const acceptable: CaseDifficulty[] =
        tier === 'standard' ? [1, 2] : tier === 'hard' ? [3, 4] : [5];
      for (const difficulty of acceptable) {
        const pack = cloneDemo();
        const first = pack.cases![0]!;
        first.difficulty = difficulty;
        first.difficultyTier = tier;
        expect(validateContentPack(pack).issues.filter((issue) => issue.severity === 'error')).toEqual([]);
        expect(getCaseDifficultyTier(first)).toBe(tier);
      }
    }
  });

  it('拒绝非法层级、数值与层级矛盾以及非法权重键/负数', () => {
    const invalidTier = cloneDemo();
    (invalidTier.cases![0] as unknown as { difficultyTier: string }).difficultyTier = 'extreme';
    expect(issueFor(invalidTier, 'INVALID_CASE_DIFFICULTY_TIER')).toMatchObject({
      severity: 'error',
      path: 'cases[0].difficultyTier',
    });

    const mismatch = cloneDemo();
    mismatch.cases![0]!.difficulty = 1;
    mismatch.cases![0]!.difficultyTier = 'expert';
    expect(issueFor(mismatch, 'CASE_DIFFICULTY_TIER_MISMATCH')).toMatchObject({
      severity: 'error',
      path: 'cases[0].difficultyTier',
    });

    const unknownWeight = cloneDemo();
    unknownWeight.scheduler!.weights = {
      difficultyTier: { standard: 1, extreme: 3 } as unknown as SchedulerWeights['difficultyTier'],
    };
    expect(issueFor(unknownWeight, 'INVALID_SCHEDULER_WEIGHT')).toMatchObject({
      path: 'scheduler.weights.difficultyTier.extreme',
    });

    const negativeWeight = cloneDemo();
    negativeWeight.scheduler!.weights = { difficultyTier: { expert: -1 } };
    expect(issueFor(negativeWeight, 'INVALID_SCHEDULER_WEIGHT')).toMatchObject({
      path: 'scheduler.weights.difficultyTier.expert',
    });
  });

  it('拒绝筛选器中的未知层级或非数组，旧数值筛选仍可用', () => {
    const invalidFilter = cloneDemo();
    firstPoolBeat(invalidFilter).filters = {
      difficultyTiers: ['standard', 'extreme'],
    } as unknown as CasePoolFilters;
    const nightIndex = invalidFilter.nights.findIndex((night) =>
      night.beats?.some((beat) => beat.kind === 'case-pool'),
    );
    const beatIndex = invalidFilter.nights[nightIndex]!.beats!.findIndex(
      (beat) => beat.kind === 'case-pool',
    );
    expect(issueFor(invalidFilter, 'INVALID_CASE_POOL_FILTERS')).toMatchObject({
      path: `nights[${nightIndex}].beats[${beatIndex}].filters.difficultyTiers`,
    });

    const scalarFilter = cloneDemo();
    firstPoolBeat(scalarFilter).filters = {
      difficultyTiers: 'hard',
    } as unknown as CasePoolFilters;
    expect(issueFor(scalarFilter, 'INVALID_CASE_POOL_FILTERS')).toBeDefined();

    const legacyFilter = cloneDemo();
    firstPoolBeat(legacyFilter).filters = { minDifficulty: 2, maxDifficulty: 2 };
    expect(validateContentPack(legacyFilter).valid).toBe(true);
  });
});

describe('D-021 难度层级：筛选与倍率只作用于既有调度', () => {
  it('difficultyTiers 只抽取命中的层级；显式与推导标签等效', () => {
    const pack = twoExpertPack();
    const beat = firstPoolBeat(pack);
    beat.count = { min: 2, max: 2 };
    beat.filters = { difficultyTiers: ['expert'] };
    const expertRun = firstPool(compileContentPack(pack), 7);
    expect(expertRun.history).toEqual(['case-consult', 'case-urgent-call']);
    expect(expertRun.firstTier).toBe('expert');

    const standardOnly = cloneDemo();
    const standardBeat = firstPoolBeat(standardOnly);
    standardBeat.count = { min: 2, max: 2 };
    standardBeat.filters = { difficultyTiers: ['standard'] };
    const standardRun = firstPool(compileContentPack(standardOnly), 7);
    expect(standardRun.history.length).toBe(2);
    expect(standardRun.history).not.toContain('case-urgent-call');
    expect(standardRun.firstTier).toBe('standard');

    const annotated = twoExpertPack();
    annotated.cases!.find((item) => item.id === 'case-consult')!.difficultyTier = 'expert';
    expect(compileContentPack(annotated).cases.size).toBe(6);
  });

  it('层级倍率为 0 时排除对应层级，正倍率保留候选', () => {
    const expertPreferred = twoExpertPack();
    expertPreferred.scheduler!.weights = {
      difficultyTier: { standard: 0, hard: 0, expert: 1 },
    };
    const expertRun = firstPool(compileContentPack(expertPreferred), 23);
    expect(expertRun.history).toEqual(['case-consult', 'case-urgent-call']);
    expect(expertRun.firstTier).toBe('expert');

    const standardPreferred = twoExpertPack();
    standardPreferred.scheduler!.weights = {
      difficultyTier: { standard: 1, hard: 0, expert: 0 },
    };
    const standardRun = firstPool(compileContentPack(standardPreferred), 23);
    expect(standardRun.history.length).toBeGreaterThanOrEqual(2);
    expect(standardRun.firstTier).toBe('standard');
  });

  it('数值倍率与层级倍率分别相乘；未配置的维度保持默认 1', () => {
    const pack = twoExpertPack();
    pack.scheduler!.weights = {
      // 即使层级倍率很高，旧式数值 5 的零倍率仍使 expert 无法入选。
      difficulty: { '1': 1, '2': 1, '3': 1, '4': 1, '5': 0 },
      difficultyTier: { standard: 1, hard: 1, expert: 100 },
    };
    const run = firstPool(compileContentPack(pack), 31);
    expect(run.history.length).toBeGreaterThanOrEqual(2);
    expect(run.firstTier).toBe('standard');
    for (const id of run.history) {
      expect(['case-consult', 'case-urgent-call']).not.toContain(id);
    }
  });

  it('保持基础权重与抽取算法，只提高 expert 倍率会让 expert 更多被先抽到', () => {
    const baselinePack = twoExpertPack();
    baselinePack.scheduler!.weights = { difficultyTier: { standard: 1, hard: 1, expert: 1 } };
    const boostedPack = twoExpertPack();
    boostedPack.scheduler!.weights = { difficultyTier: { standard: 1, hard: 1, expert: 20 } };
    const baseline = compileContentPack(baselinePack);
    const boosted = compileContentPack(boostedPack);
    let baselineExpertFirst = 0;
    let boostedExpertFirst = 0;
    for (let seed = 0; seed < 256; seed += 1) {
      if (firstPool(baseline, seed).firstTier === 'expert') baselineExpertFirst += 1;
      if (firstPool(boosted, seed).firstTier === 'expert') boostedExpertFirst += 1;
    }
    expect(baselineExpertFirst).toBeGreaterThan(0);
    expect(baselineExpertFirst).toBeLessThan(256);
    expect(boostedExpertFirst).toBeGreaterThan(baselineExpertFirst + 80);
    expect(boostedExpertFirst).toBeGreaterThanOrEqual(205);
  });
});
