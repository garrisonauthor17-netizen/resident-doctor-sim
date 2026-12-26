import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  GameRuleError,
  acknowledgeCaseEducation,
  applyChoice,
  caseEducationDemoPack,
  casePoolDemoPack,
  compileContentPack,
  continueFromOpenEnding,
  createRun,
  createSaveEnvelope,
  getActiveCaseContext,
  getAvailableChoices,
  getChoiceAvailability,
  getCurrentNode,
  getPendingCaseEducation,
  markEducationIntroSeen,
  parseSave,
  serializeSave,
  skipCaseEducation,
  validateContentPack,
  type CaseEducationDefinition,
  type CompiledContentPack,
  type ContentPack,
  type GameState,
  type PendingCaseEducation,
} from '../src';
import { EducationView } from '../src/ui/EducationView';

const compiled = compileContentPack(caseEducationDemoPack);
const legacyCompiled = compileContentPack(casePoolDemoPack);
const FIXED_TIME = new Date('2026-12-26T08:45:00.000Z');

function expectRuleError(action: () => unknown, code: string): void {
  try {
    action();
    throw new Error(`应当抛出 GameRuleError(${code})`);
  } catch (error) {
    expect(error).toBeInstanceOf(GameRuleError);
    expect((error as GameRuleError).code).toBe(code);
  }
}

function errorCodes(pack: ContentPack): string[] {
  return validateContentPack(pack)
    .issues.filter((issue) => issue.severity === 'error')
    .map((issue) => issue.code);
}

function withEducation(
  mutate: (education: CaseEducationDefinition) => void,
): ContentPack {
  const broken = structuredClone(caseEducationDemoPack);
  const education = broken.cases![0]!.education!;
  mutate(education as unknown as CaseEducationDefinition);
  return broken;
}

/** 只用界面同样会选的首个可用选项推进；一出现复盘邀请就停下。 */
function reachPendingEducation(seed = 0): {
  state: GameState;
  pending: PendingCaseEducation;
  lastChoiceId: string;
} {
  let state = createRun(compiled, { seed });
  let lastChoiceId = '';
  for (let step = 0; step < 200; step += 1) {
    const pending = getPendingCaseEducation(state, compiled);
    if (pending) return { state, pending, lastChoiceId };
    expect(state.phase).toBe('in-night');
    const choice = getAvailableChoices(state, compiled)[0];
    expect(choice).toBeDefined();
    if (!choice) break;
    lastChoiceId = choice.id;
    state = applyChoice(state, compiled, choice.id);
  }
  throw new Error('占位夹具应在有限步内产生科普复盘邀请');
}

function withoutEducation(state: GameState): Omit<GameState, 'education'> {
  const copy = structuredClone(state);
  delete copy.education;
  return copy;
}

type OfferPolicy = 'ack' | 'skip' | 'ignore';

interface PlayTrace {
  state: GameState;
  acknowledgements: number;
  skips: number;
  caseSequence: string[];
}

/**
 * 同种子同选择策略。ack/skip 在每项邀请出现时消费它；ignore 完全不碰邀请，
 * 继续操作当前可用行动，用来验证复盘不拦路且不改变结算。
 */
function play(pack: CompiledContentPack, seed: number, policy: OfferPolicy): PlayTrace {
  let state = createRun(pack, { seed });
  let acknowledgements = 0;
  let skips = 0;
  const caseSequence: string[] = [];
  for (let step = 0; step < 4000; step += 1) {
    const pending = getPendingCaseEducation(state, pack);
    if (pending) {
      if (policy === 'ack') {
        acknowledgements += 1;
        state = acknowledgeCaseEducation(state, pack);
        continue;
      }
      if (policy === 'skip') {
        skips += 1;
        state = skipCaseEducation(state, pack);
        continue;
      }
    }
    if (state.phase === 'open-ended') {
      if (state.persistent.nightsCompleted >= 12) break;
      state = continueFromOpenEnding(state, pack);
      continue;
    }
    if (state.phase === 'concluded') break;
    const context = getActiveCaseContext(state, pack);
    if (context && context.encounter.decisionsMade === 0) {
      caseSequence.push(`${context.definition.id}/${context.variant.id}`);
    }
    const available = getAvailableChoices(state, pack);
    expect(available.length).toBeGreaterThan(0);
    state = applyChoice(state, pack, available[0]!.id);
  }
  return { state, acknowledgements, skips, caseSequence };
}

describe('D-022 科普与复盘内容契约（D-023 保留）', () => {
  it('演示包通过校验，旧病例池仍合法且未被追加 education', () => {
    const report = validateContentPack(caseEducationDemoPack);
    expect(report.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(caseEducationDemoPack.id).toBe('dev-case-education-pack');
    expect(caseEducationDemoPack.version).toBe('0.2.0');
    expect(caseEducationDemoPack.cases).toHaveLength(6);
    for (const definition of caseEducationDemoPack.cases!) {
      const education = definition.education!;
      expect(education.review_status).toBe('placeholder');
      expect(education.scope_disclaimer).toContain('开发占位');
      expect(education.diagnosis_plain).toContain('[占位');
      for (const list of [education.red_flags, education.reasoning, education.pitfalls]) {
        expect(list.length).toBeGreaterThan(0);
      }
      expect(education.source_refs).toHaveLength(1);
      expect(education.curiosities!.length).toBeGreaterThan(0);
    }
    expect(validateContentPack(casePoolDemoPack).valid).toBe(true);
    expect(compiled.cases.size).toBe(6);
    for (const definition of legacyCompiled.cases.values()) {
      expect(definition.education).toBeUndefined();
    }
    expect(casePoolDemoPack.cases!.every((definition) => !('education' in definition))).toBe(true);
    // 编译/校验纯函数不修改调用方的内容对象。
    expect('education' in casePoolDemoPack.cases![0]!).toBe(false);
  });

  it('education 非对象或为空占位文本时拒绝', () => {
    const notObject = structuredClone(caseEducationDemoPack);
    (notObject.cases![0] as unknown as Record<string, unknown>).education = null;
    expect(errorCodes(notObject)).toContain('INVALID_CASE_EDUCATION');

    const arrayEducation = structuredClone(caseEducationDemoPack);
    (arrayEducation.cases![0] as unknown as Record<string, unknown>).education = [];
    expect(errorCodes(arrayEducation)).toContain('INVALID_CASE_EDUCATION');
  });

  it.each([
    ['title 为空白', (education: CaseEducationDefinition) => { education.title = '  '; }],
    ['diagnosis_plain 为空', (education: CaseEducationDefinition) => { education.diagnosis_plain = ' '; }],
    ['diagnosis_plain 非字符串', (education: CaseEducationDefinition) => { (education as unknown as Record<string, unknown>).diagnosis_plain = 42; }],
    ['red_flags 为空数组', (education: CaseEducationDefinition) => { education.red_flags = []; }],
    ['red_flags 非数组', (education: CaseEducationDefinition) => { (education as unknown as Record<string, unknown>).red_flags = '逐条文本'; }],
    ['red_flags 含空项', (education: CaseEducationDefinition) => { education.red_flags = ['有内容', ' ']; }],
    ['reasoning 为空数组', (education: CaseEducationDefinition) => { education.reasoning = []; }],
    ['reasoning 含空项', (education: CaseEducationDefinition) => { education.reasoning = ['有内容', '']; }],
    ['reasoning 含非字符串', (education: CaseEducationDefinition) => { education.reasoning = ['有内容', 7] as unknown as string[]; }],
    ['pitfalls 为空数组', (education: CaseEducationDefinition) => { education.pitfalls = []; }],
    ['pitfalls 含空项', (education: CaseEducationDefinition) => { education.pitfalls = ['', '有内容']; }],
    ['seek_care_now 为空', (education: CaseEducationDefinition) => { education.seek_care_now = ''; }],
    ['scope_disclaimer 为空白', (education: CaseEducationDefinition) => { education.scope_disclaimer = '\n\t'; }],
    ['curiosities 非数组', (education: CaseEducationDefinition) => { (education as unknown as Record<string, unknown>).curiosities = '一条'; }],
    ['curiosities 含空项', (education: CaseEducationDefinition) => { education.curiosities = ['有内容', '   ']; }],
    ['source_refs 非数组', (education: CaseEducationDefinition) => { (education as unknown as Record<string, unknown>).source_refs = {}; }],
    ['source_refs 含 null', (education: CaseEducationDefinition) => { education.source_refs = [null as never]; }],
    ['来源 id 为空', (education: CaseEducationDefinition) => { education.source_refs[0]!.id = ' '; }],
    ['来源 id 重复', (education: CaseEducationDefinition) => {
      education.source_refs.push({ id: education.source_refs[0]!.id, citation: '另一条占位来源' });
    }],
    ['来源 citation 为空', (education: CaseEducationDefinition) => { education.source_refs[0]!.citation = ' '; }],
    ['来源 locator 为空白', (education: CaseEducationDefinition) => { education.source_refs[0]!.locator = ' '; }],
  ])('拒绝非法 education：%s', (_label, mutate) => {
    const broken = withEducation(mutate);
    expect(errorCodes(broken)).toContain('INVALID_CASE_EDUCATION');
    expect(() => compileContentPack(broken)).toThrow();
  });

  it('审核状态枚举受限；approved 至少一条来源；draft/in-review 只作结构校验', () => {
    const badStatus = withEducation((education) => {
      (education as unknown as Record<string, unknown>).review_status = 'reviewed';
    });
    expect(errorCodes(badStatus)).toContain('INVALID_EDUCATION_REVIEW_STATUS');

    const approvedWithoutSources = withEducation((education) => {
      education.review_status = 'approved';
      education.source_refs = [];
    });
    expect(errorCodes(approvedWithoutSources)).toContain('EDUCATION_SOURCES_REQUIRED');
    expect(errorCodes(approvedWithoutSources)).not.toContain('INVALID_CASE_EDUCATION');

    for (const status of ['draft', 'in-review'] as const) {
      const marked = withEducation((education) => {
        education.review_status = status;
      });
      expect(validateContentPack(marked).valid).toBe(true);
    }

    // 这只验证元数据契约，不代表任何真实医学审校已经发生。
    const approvedWithSource = withEducation((education) => {
      education.review_status = 'approved';
    });
    expect(validateContentPack(approvedWithSource).valid).toBe(true);
  });

  it('可选字段与空来源在非 approved 状态保持兼容', () => {
    const lean = withEducation((education) => {
      delete education.title;
      delete education.curiosities;
      education.source_refs = [];
      education.review_status = 'draft';
    });
    expect(validateContentPack(lean).valid).toBe(true);

    const emptyCuriosities = withEducation((education) => {
      education.curiosities = [];
    });
    expect(validateContentPack(emptyCuriosities).valid).toBe(true);

    const noEducation = structuredClone(caseEducationDemoPack);
    delete noEducation.cases![0]!.education;
    expect(validateContentPack(noEducation).valid).toBe(true);
  });
});

describe('D-023 B 版：默认展示、允许跳过、不阻断行动', () => {
  it('最后一次处置同时完成结算并排入邀请；当前节点与行动保持可用', () => {
    const { state, pending, lastChoiceId } = reachPendingEducation(0);
    expect(lastChoiceId).not.toBe('');
    expect(state.phase).toBe('in-night');
    expect(state.night).not.toBeNull();
    expect(pending.encounter.stage).toBeUndefined();
    expect(pending.encounter.decisionsMade).toBeGreaterThan(0);
    expect(pending.definition.id).toBe(pending.encounter.caseId);
    expect(pending.variant.id).toBe(pending.encounter.variantId);
    expect(pending.education).toEqual(pending.definition.education);
    expect(pending.education.review_status).toBe('placeholder');
    expect(pending.nightId).toBe(state.night!.nightId);
    expect(pending.nightNumber).toBe(state.persistent.nightsCompleted + 1);
    expect(state.education).toEqual({
      pending: [{ encounter: pending.encounter, nightId: pending.nightId, nightNumber: pending.nightNumber }],
      introSeen: false,
      acknowledgedCount: 0,
      skippedCount: 0,
    });
    expect(getPendingCaseEducation(state, compiled)).toEqual(pending);

    // 游戏状态已经前进：活动遭遇不再是刚完成并进入复盘邀请的遭遇。
    expect(state.night!.schedule!.activeCase).not.toEqual(pending.encounter);
    expect(getActiveCaseContext(state, compiled)?.encounter.stage).not.toBe('awaiting-education');
    expect(getCurrentNode(state, compiled)).not.toBeNull();
    expect(getChoiceAvailability(state, compiled).length).toBeGreaterThan(0);
    expect(getAvailableChoices(state, compiled).length).toBeGreaterThan(0);
  });

  it('读完确认与跳过都只消费队首邀请、计数并记住提示已见，不改动任何游戏结算', () => {
    const { state, pending } = reachPendingEducation(3);
    expect(state.education?.pending).toHaveLength(1);

    const acknowledged = acknowledgeCaseEducation(state, compiled);
    expect(acknowledged).not.toBe(state);
    expect(acknowledged.education).toEqual({
      pending: [],
      introSeen: true,
      acknowledgedCount: 1,
      skippedCount: 0,
    });
    expect(withoutEducation(acknowledged)).toEqual(withoutEducation(state));

    const skipped = skipCaseEducation(state, compiled);
    expect(skipped).not.toBe(state);
    expect(skipped.education).toEqual({
      pending: [],
      introSeen: true,
      acknowledgedCount: 0,
      skippedCount: 1,
    });
    expect(withoutEducation(skipped)).toEqual(withoutEducation(state));
    expect(getPendingCaseEducation(skipped, compiled)).toBeNull();

    // 两个不同的存档分支不会互相污染；原状态仍可存读档。
    expect(state.education).toEqual({
      pending: [{ encounter: pending.encounter, nightId: pending.nightId, nightNumber: pending.nightNumber }],
      introSeen: false,
      acknowledgedCount: 0,
      skippedCount: 0,
    });
    expect(getPendingCaseEducation(state, compiled)).toEqual(pending);

    expectRuleError(() => acknowledgeCaseEducation(acknowledged, compiled), 'NO_PENDING_EDUCATION');
    expectRuleError(() => skipCaseEducation(acknowledged, compiled), 'NO_PENDING_EDUCATION');
    expectRuleError(() => acknowledgeCaseEducation(skipped, compiled), 'NO_PENDING_EDUCATION');
    expectRuleError(() => skipCaseEducation(skipped, compiled), 'NO_PENDING_EDUCATION');
  });

  it('首次提示只改 introSeen，不吞掉邀请；已提示或尚无账本时保持原引用', () => {
    const initial = createRun(compiled);
    expect(initial.education).toBeUndefined();
    expect(markEducationIntroSeen(initial)).toBe(initial);
    expect(getPendingCaseEducation(initial, compiled)).toBeNull();
    expectRuleError(() => skipCaseEducation(initial, compiled), 'NO_PENDING_EDUCATION');

    const { state, pending } = reachPendingEducation(4);
    const hinted = markEducationIntroSeen(state);
    expect(hinted).not.toBe(state);
    expect(hinted.education).toEqual({
      pending: [{ encounter: pending.encounter, nightId: pending.nightId, nightNumber: pending.nightNumber }],
      introSeen: true,
      acknowledgedCount: 0,
      skippedCount: 0,
    });
    expect(withoutEducation(hinted)).toEqual(withoutEducation(state));
    expect(markEducationIntroSeen(hinted)).toBe(hinted);
    expect(getPendingCaseEducation(hinted, compiled)).toEqual(pending);
    expect(withoutEducation(skipCaseEducation(hinted, compiled))).toEqual(
      withoutEducation(state),
    );
  });

  it('复盘展示期间可以直接操作当前节点；旧门控错误码不再是行动路径', () => {
    const { state, pending, lastChoiceId } = reachPendingEducation(7);
    expect(getAvailableChoices(state, compiled).length).toBeGreaterThan(0);
    expectRuleError(() => applyChoice(state, compiled, lastChoiceId), 'CHOICE_NOT_FOUND');

    const available = getAvailableChoices(state, compiled)[0]!;
    const after = applyChoice(state, compiled, available.id);
    expect(after).not.toBe(state);
    expect(state.education).toEqual({
      pending: [{ encounter: pending.encounter, nightId: pending.nightId, nightNumber: pending.nightNumber }],
      introSeen: false,
      acknowledgedCount: 0,
      skippedCount: 0,
    });
    // 尚未动手的旧邀请不会在操作另一个节点时被偷偷消费。
    expect(after.education!.pending[0]).toEqual({
      encounter: pending.encounter,
      nightId: pending.nightId,
      nightNumber: pending.nightNumber,
    });
    expect(after.education!.acknowledgedCount).toBe(0);
    expect(after.education!.skippedCount).toBe(0);
  });

  it('结算点缺 education 契约：待展示邀请解析、确认和跳过都显式报错', () => {
    const { state } = reachPendingEducation(2);
    const pendingCaseId = state.education!.pending[0]!.encounter.caseId;
    const missingContract = structuredClone(caseEducationDemoPack);
    const definition = missingContract.cases!.find((item) => item.id === pendingCaseId)!;
    delete definition.education;
    const missingCompiled = compileContentPack(missingContract);
    expectRuleError(
      () => getPendingCaseEducation(state, missingCompiled),
      'INVALID_CASE_ENCOUNTER',
    );
    expectRuleError(
      () => acknowledgeCaseEducation(state, missingCompiled),
      'INVALID_CASE_ENCOUNTER',
    );
    expectRuleError(() => skipCaseEducation(state, missingCompiled), 'INVALID_CASE_ENCOUNTER');
  });
});

describe('D-023 B 版：多夜调度、结算与非阻断等价性', () => {
  const seeds = [0, 1, 2, 3, 7, 11, 0x4e53484f, 0xffffffff];

  it.each(seeds)(
    'seed=%i：读完、跳过、完全不碰复盘三种策略与无复盘旧夹具的持久结算完全一致',
    (seed) => {
      const baseline = play(legacyCompiled, seed, 'ignore');
      const acknowledged = play(compiled, seed, 'ack');
      const skipped = play(compiled, seed, 'skip');
      const ignored = play(compiled, seed, 'ignore');

      expect(baseline.state.phase).toBe('concluded');
      expect(withoutEducation(acknowledged.state)).toEqual(baseline.state);
      expect(withoutEducation(skipped.state)).toEqual(baseline.state);
      expect(withoutEducation(ignored.state)).toEqual(baseline.state);
      for (const trace of [acknowledged, skipped, ignored]) {
        expect(trace.caseSequence).toEqual(baseline.caseSequence);
      }

      expect(acknowledged.acknowledgements).toBeGreaterThanOrEqual(2);
      expect(acknowledged.skips).toBe(0);
      expect(acknowledged.caseSequence.length).toBe(acknowledged.acknowledgements);
      expect(skipped.acknowledgements).toBe(0);
      expect(skipped.skips).toBe(skipped.caseSequence.length);
      expect(ignored.acknowledgements).toBe(0);
      expect(ignored.skips).toBe(0);

      const encountered = Object.values(acknowledged.state.persistent.caseHistory ?? {}).reduce(
        (total, record) => total + record.timesEncountered,
        0,
      );
      expect(encountered).toBe(acknowledged.acknowledgements);
      expect(acknowledged.state.education).toMatchObject({
        pending: [],
        introSeen: true,
        acknowledgedCount: acknowledged.acknowledgements,
        skippedCount: 0,
      });
      expect(skipped.state.education).toMatchObject({
        pending: [],
        introSeen: true,
        acknowledgedCount: 0,
        skippedCount: skipped.skips,
      });
      // 完全不点复盘也能正常走到结局；邀请保存下来，没有被丢弃或重复。
      expect(getPendingCaseEducation(ignored.state, compiled)).not.toBeNull();
      expect(ignored.state.education).toMatchObject({
        introSeen: false,
        acknowledgedCount: 0,
        skippedCount: 0,
      });
      expect(ignored.state.education!.pending).toHaveLength(acknowledged.acknowledgements);
      expect(baseline.acknowledgements).toBe(0);
    },
  );

  it('多个邀请按结算顺序兼容并存：可以连续确认或跳过旧复盘，不改当前游戏状态', () => {
    const trace = play(compiled, 0, 'ignore');
    expect(trace.state.phase).toBe('concluded');
    const ledger = trace.state.education!;
    expect(ledger.pending.length).toBeGreaterThanOrEqual(2);
    const live = withoutEducation(trace.state);

    const firstAck = acknowledgeCaseEducation(trace.state, compiled);
    expect(withoutEducation(firstAck)).toEqual(live);
    expect(firstAck.education?.pending).toEqual(ledger.pending.slice(1));
    expect(firstAck.education?.acknowledgedCount).toBe(1);

    const firstSkip = skipCaseEducation(trace.state, compiled);
    expect(withoutEducation(firstSkip)).toEqual(live);
    expect(firstSkip.education?.pending).toEqual(ledger.pending.slice(1));
    expect(firstSkip.education?.skippedCount).toBe(1);

    const secondAck = acknowledgeCaseEducation(firstSkip, compiled);
    expect(withoutEducation(secondAck)).toEqual(live);
    expect(secondAck.education?.pending).toEqual(ledger.pending.slice(2));
    expect(secondAck.education).toMatchObject({ acknowledgedCount: 1, skippedCount: 1 });
  });
});

describe('D-023 B 版：邀请存档、旧档迁移与破坏检测', () => {
  function stored(state: GameState): string {
    return serializeSave(createSaveEnvelope(state, compiled, FIXED_TIME));
  }

  it('非终局邀请与 introSeen 完整往返，读档后仍可选择行动或消费邀请', () => {
    const { state, pending } = reachPendingEducation(3);
    const envelope = createSaveEnvelope(state, compiled, FIXED_TIME);
    const restored = parseSave(serializeSave(envelope), compiled);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.state).toEqual(state);
    expect(restored.envelope).toEqual(envelope);
    expect(getPendingCaseEducation(restored.state, compiled)).toEqual(pending);
    expect(getAvailableChoices(restored.state, compiled).length).toBeGreaterThan(0);
    expect(acknowledgeCaseEducation(restored.state, compiled)).toEqual(
      acknowledgeCaseEducation(state, compiled),
    );
    expect(skipCaseEducation(restored.state, compiled)).toEqual(skipCaseEducation(state, compiled));

    const hinted = markEducationIntroSeen(state);
    const hintedBack = parseSave(stored(hinted), compiled);
    expect(hintedBack.ok).toBe(true);
    if (hintedBack.ok) expect(hintedBack.state.education?.introSeen).toBe(true);
  });

  it('终局后仍保留未消费邀请，存档往返后可继续跳过、确认或直接开新局', () => {
    const trace = play(compiled, 1, 'ignore');
    expect(trace.state.phase).toBe('concluded');
    const pending = getPendingCaseEducation(trace.state, compiled);
    expect(pending).not.toBeNull();
    const restored = parseSave(stored(trace.state), compiled);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.state).toEqual(trace.state);
    expect(getPendingCaseEducation(restored.state, compiled)).toEqual(pending);
    expect(withoutEducation(skipCaseEducation(restored.state, compiled))).toEqual(
      withoutEducation(trace.state),
    );
    expect(withoutEducation(acknowledgeCaseEducation(restored.state, compiled))).toEqual(
      withoutEducation(trace.state),
    );
    const restarted = createRun(compiled, { seed: 1 });
    expect(restarted.education).toBeUndefined();
    expect(getPendingCaseEducation(restarted, compiled)).toBeNull();
  });

  it('尚在进行且从未生成邀请的旧兼容状态不凭空带 education', () => {
    const initial = createRun(compiled, { seed: 2 });
    expect(initial.education).toBeUndefined();
    const restored = parseSave(stored(initial), compiled);
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.state).toEqual(initial);
      expect(restored.state.education).toBeUndefined();
    }

    const legacyInitial = createRun(legacyCompiled, { seed: 2 });
    const legacyRestored = parseSave(
      serializeSave(createSaveEnvelope(legacyInitial, legacyCompiled, FIXED_TIME)),
      legacyCompiled,
    );
    expect(legacyRestored.ok).toBe(true);
    if (legacyRestored.ok) expect(legacyRestored.state.education).toBeUndefined();
  });

  it('拒绝畸形复盘账本：类型、计数、夜次、报价快照或内容契约不合法', () => {
    const { state } = reachPendingEducation(5);
    const cases: Array<[string, (draft: Record<string, any>) => void, string?]> = [
      ['education 非对象', (d) => { d.state.education = 'pending'; }],
      ['education 为 null', (d) => { d.state.education = null; }],
      ['pending 非数组', (d) => { d.state.education.pending = {}; }],
      ['introSeen 非布尔', (d) => { d.state.education.introSeen = 'yes'; }],
      ['确认计数为负', (d) => { d.state.education.acknowledgedCount = -1; }],
      ['跳过计数非整数', (d) => { d.state.education.skippedCount = 0.5; }],
      ['邀请项为 null', (d) => { d.state.education.pending[0] = null; }],
      ['报价 encounter 缺失', (d) => { delete d.state.education.pending[0].encounter; }, 'INVALID_CASE_ENCOUNTER'],
      ['报价 stage 为 in-progress', (d) => { d.state.education.pending[0].encounter.stage = 'in-progress'; }],
      ['报价 stage 仍为 awaiting-education', (d) => { d.state.education.pending[0].encounter.stage = 'awaiting-education'; }],
      ['报价缺 caseId', (d) => { delete d.state.education.pending[0].encounter.caseId; }, 'INVALID_CASE_ENCOUNTER'],
      ['报价引用未知病例', (d) => { d.state.education.pending[0].encounter.caseId = 'missing-case'; }, 'INVALID_CASE_ENCOUNTER'],
      ['报价 nightId 不存在', (d) => { d.state.education.pending[0].nightId = 'missing-night'; }],
      ['报价 nightNumber 为 0', (d) => { d.state.education.pending[0].nightNumber = 0; }],
      ['报价 nightNumber 超过已进入夜次', (d) => { d.state.education.pending[0].nightNumber = d.state.persistent.nightsCompleted + 2; }],
    ];
    for (const [label, mutate, expectedCode] of cases) {
      const draft = JSON.parse(stored(state)) as Record<string, any>;
      mutate(draft);
      const result = parseSave(JSON.stringify(draft), compiled);
      expect(result.ok, label).toBe(false);
      if (!result.ok) {
        expect(result.errors.map((issue) => issue.code), label).toContain(expectedCode ?? 'INVALID_EDUCATION_STATE');
      }
    }

    // 状态里的邀请指向一个已经不再声明 education 的内容包：读档必须拒绝。
    const pendingCaseId = state.education!.pending[0]!.encounter.caseId;
    const missingContract = structuredClone(caseEducationDemoPack);
    delete missingContract.cases!.find((item) => item.id === pendingCaseId)!.education;
    const missingCompiled = compileContentPack(missingContract);
    const missingResult = parseSave(stored(state), missingCompiled);
    expect(missingResult.ok).toBe(false);
    if (!missingResult.ok) {
      expect(missingResult.errors.map((issue) => issue.code)).toContain('INVALID_EDUCATION_STATE');
    }
  });

  it('v0.9.0 真实旧档（停在 awaiting-education）读档迁移为 B 版已推进状态并保留邀请', () => {
    const raw = readFileSync(
      new URL('./fixtures/education-v09-awaiting.json', import.meta.url),
      'utf8',
    );
    const before = raw;
    const result = parseSave(raw, compiled);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(raw).toBe(before);

    const canonical = reachPendingEducation(0);
    expect(result.state).toEqual(canonical.state);
    expect(result.state.education).toMatchObject({
      introSeen: false,
      acknowledgedCount: 0,
      skippedCount: 0,
    });
    expect(getPendingCaseEducation(result.state, compiled)).toEqual(canonical.pending);
    expect(getPendingCaseEducation(result.state, compiled)?.encounter.stage).toBeUndefined();
    expect(result.state.night?.schedule?.activeCase?.stage).toBeUndefined();
    expect(getCurrentNode(result.state, compiled)).not.toBeNull();
    expect(getAvailableChoices(result.state, compiled).length).toBeGreaterThan(0);
    expect(getAvailableChoices(result.state, compiled).some((choice) => choice.id === canonical.lastChoiceId)).toBe(false);

    // 迁移后与原 A 版确认后再继续的结局相同：读完只消费邀请，不再推进或重放效果。
    const read = acknowledgeCaseEducation(result.state, compiled);
    const skipped = skipCaseEducation(result.state, compiled);
    expect(withoutEducation(read)).toEqual(withoutEducation(canonical.state));
    expect(withoutEducation(skipped)).toEqual(withoutEducation(canonical.state));
    const archived = parseSave(stored(result.state), compiled);
    expect(archived.ok).toBe(true);
    if (archived.ok) expect(archived.state).toEqual(result.state);
  });
});

describe('D-023 B 版科普复盘界面（纯静态渲染）', () => {
  const actions = {
    onAcknowledge: () => undefined,
    onSkip: () => undefined,
    onDismissHint: () => undefined,
  };

  it('默认展示复盘和一次性首次提示：可读完、可跳过、可关闭提示；八字段与来源照常呈现', () => {
    const { pending } = reachPendingEducation();
    const education = pending.education;
    const html = renderToStaticMarkup(
      createElement(EducationView, { pending, showIntroHint: true, ...actions }),
    );
    expect(html).toContain('data-review-status="placeholder"');
    expect(html).toContain('病例科普与复盘');
    expect(html).toContain('病例后科普复盘 / OPTIONAL REVIEW');
    expect(html).toContain('开发占位 · placeholder</span>');
    expect(html).toContain('data-education-intro="true"');
    expect(html).toContain('首次提示 · 科普复盘可以跳过');
    expect(html).toContain('知道了');
    for (const text of [
      education.title!,
      education.diagnosis_plain,
      education.red_flags[0]!,
      education.reasoning[0]!,
      education.pitfalls[0]!,
      education.seek_care_now,
      education.scope_disclaimer,
      education.curiosities![0]!,
      education.source_refs[0]!.citation,
      education.source_refs[0]!.locator!,
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain('跳过科普，继续');
    expect(html).toContain('我已读完，继续');
    expect(html).toContain('已结算，可读可跳过');
    expect(html).not.toContain('这一步不能跳过');
    expect(html).not.toContain('必修');
    expect(html.match(/<button/g)).toHaveLength(3);
    expect(html).not.toMatch(/<button disabled/);
    expect(html).not.toContain('data-education-intro="false"');
    expect(html).not.toMatch(/<a\b/);
  });

  it('首次提示看过或未要求显示时不再渲染提示；仍默认展示复盘与两个显式操作', () => {
    const { pending } = reachPendingEducation(4);
    const html = renderToStaticMarkup(
      createElement(EducationView, { pending, showIntroHint: false, ...actions }),
    );
    expect(html).not.toContain('data-education-intro');
    expect(html).not.toContain('首次提示 · 科普复盘可以跳过');
    expect(html).not.toContain('知道了');
    expect(html).toContain('跳过科普，继续');
    expect(html).toContain('我已读完，继续');
    expect(html).toContain('已结算，可读可跳过');
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).not.toMatch(/<button disabled/);
  });

  it('按 review_status 显示对应标签，并支持省略可选字段', () => {
    const { pending } = reachPendingEducation(4);
    const lean: PendingCaseEducation = {
      ...pending,
      education: {
        ...pending.education,
        review_status: 'approved',
        title: undefined,
        curiosities: undefined,
      },
    };
    const html = renderToStaticMarkup(createElement(EducationView, { pending: lean, ...actions }));
    expect(html).toContain('data-review-status="approved"');
    expect(html).toContain('已标记审校通过');
    expect(html).not.toContain('延伸一点');
    expect(html).not.toContain('education-card__subtitle');
    expect(html).not.toContain('data-education-intro');
    expect(html.match(/<button/g)).toHaveLength(2);
  });
});
