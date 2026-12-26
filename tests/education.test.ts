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
  getActiveBeat,
  getActiveCaseContext,
  getAvailableChoices,
  getChoiceAvailability,
  getCurrentNode,
  getPendingCaseEducation,
  parseSave,
  serializeSave,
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
  throw new Error('占位夹具应在有限步内进入科普复盘门控');
}

interface PlayTrace {
  state: GameState;
  acknowledgements: number;
  caseSequence: string[];
}

/** 同种子同选择策略；gate=false 只用于不带 education 的旧夹具。 */
function play(pack: CompiledContentPack, seed: number, gate: boolean): PlayTrace {
  let state = createRun(pack, { seed });
  let acknowledgements = 0;
  const caseSequence: string[] = [];
  for (let step = 0; step < 2000 && state.phase !== 'concluded'; step += 1) {
    if (state.phase === 'open-ended') {
      if (state.persistent.nightsCompleted >= 12) break;
      state = continueFromOpenEnding(state, pack);
      continue;
    }
    const pending = getPendingCaseEducation(state, pack);
    if (pending) {
      expect(gate).toBe(true);
      acknowledgements += 1;
      expect(pending.encounter.stage).toBe('awaiting-education');
      state = acknowledgeCaseEducation(state, pack);
      continue;
    }
    const context = getActiveCaseContext(state, pack);
    if (context && context.encounter.decisionsMade === 0) {
      caseSequence.push(`${context.definition.id}/${context.variant.id}`);
    }
    const available = getAvailableChoices(state, pack);
    expect(available.length).toBeGreaterThan(0);
    state = applyChoice(state, pack, available[0]!.id);
  }
  return { state, acknowledgements, caseSequence };
}

describe('D-022 科普与复盘内容契约', () => {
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

describe('D-022 最后一次处置后的必读门控', () => {
  it('进入待确认态：展示数据就绪，但节点/选项接口均不再给出行动', () => {
    const { state, pending, lastChoiceId } = reachPendingEducation();
    expect(lastChoiceId).not.toBe('');
    expect(state.phase).toBe('in-night');
    expect(state.night).not.toBeNull();
    expect(state.night!.schedule!.activeCase).toBe(pending.encounter);
    expect(pending.encounter.stage).toBe('awaiting-education');
    expect(pending.encounter.decisionsMade).toBeGreaterThan(0);
    expect(pending.definition.id).toBe(pending.encounter.caseId);
    expect(pending.variant.id).toBe(pending.encounter.variantId);
    expect(pending.education).toEqual(pending.definition.education);
    expect(pending.education.review_status).toBe('placeholder');
    expect(pending.nightId).toBe(state.night!.nightId);
    expect(pending.nightNumber).toBe(state.persistent.nightsCompleted + 1);

    expect(getActiveCaseContext(state, compiled)?.encounter.stage).toBe('awaiting-education');
    expect(getActiveBeat(state, compiled)).not.toBeNull();
    expect(getPendingCaseEducation(state, compiled)).toEqual(pending);
    expect(getCurrentNode(state, compiled)).toBeNull();
    expect(getChoiceAvailability(state, compiled)).toEqual([]);
    expect(getAvailableChoices(state, compiled)).toEqual([]);
  });

  it('待确认时拒绝任何选择（包括上一节点合法 id 与凭空 id），且不修改状态或重复结算效果', () => {
    const { state, lastChoiceId } = reachPendingEducation(7);
    const snapshot = structuredClone(state);
    for (const choiceId of [lastChoiceId, 'not-a-real-choice']) {
      expectRuleError(
        () => applyChoice(state, compiled, choiceId),
        'EDUCATION_NOT_ACKNOWLEDGED',
      );
    }
    expect(state).toEqual(snapshot);
    expect(getPendingCaseEducation(state, compiled)).not.toBeNull();

    const after = acknowledgeCaseEducation(state, compiled);
    expect(after).not.toBe(state);
    // 原状态不可变，仍可继续等待或存读档。
    expect(state).toEqual(snapshot);
    expect(getPendingCaseEducation(state, compiled)).not.toBeNull();
    expect(getPendingCaseEducation(after, compiled)).toBeNull();
    // 确认只结束遭遇与继续调度，不重放最后选择的数值/关系/线索/事实效果。
    expect(after.persistent.variables).toEqual(state.persistent.variables);
    expect(after.persistent.relationships).toEqual(state.persistent.relationships);
    expect(after.persistent.clues).toEqual(state.persistent.clues);
    expect(after.persistent.facts).toEqual(state.persistent.facts);
    expect(after.persistent.caseHistory).toEqual(state.persistent.caseHistory);
    if (after.night) {
      expect(after.night.decisionsMade).toBe(state.night!.decisionsMade);
    }
    // 无待确认旁白时不能重复确认。
    expectRuleError(() => acknowledgeCaseEducation(after, compiled), 'NO_PENDING_EDUCATION');
  });

  it('固定节点与旧包的 getPendingCaseEducation 始终为 null', () => {
    const initial = createRun(compiled);
    expect(getPendingCaseEducation(initial, compiled)).toBeNull();
    expect(getCurrentNode(initial, compiled)).not.toBeNull();

    let legacy = createRun(legacyCompiled, { seed: 0 });
    for (let step = 0; step < 60; step += 1) {
      expect(getPendingCaseEducation(legacy, legacyCompiled)).toBeNull();
      if (legacy.phase !== 'in-night') break;
      const choice = getAvailableChoices(legacy, legacyCompiled)[0]!;
      legacy = applyChoice(legacy, legacyCompiled, choice.id);
    }
    expectRuleError(() => acknowledgeCaseEducation(initial, compiled), 'NO_PENDING_EDUCATION');
    expectRuleError(() => acknowledgeCaseEducation(legacy, legacyCompiled), 'NO_PENDING_EDUCATION');
  });

  it('结算点状态异常（ awaiting 却缺 education ）显式报错', () => {
    const { state } = reachPendingEducation();
    const broken = structuredClone(state);
    const activeCaseId = broken.night!.schedule!.activeCase!.caseId;
    const missingContract = structuredClone(caseEducationDemoPack);
    const activeDefinition = missingContract.cases!.find((item) => item.id === activeCaseId)!;
    delete activeDefinition.education;
    const missingCompiled = compileContentPack(missingContract);
    expectRuleError(
      () => getPendingCaseEducation(broken, missingCompiled),
      'INVALID_CASE_ENCOUNTER',
    );
  });
});

describe('D-022 多夜循环中每例必读且不改变原调度与结算', () => {
  it.each([0, 1, 2, 3, 7, 11, 0x4e53484f, 0xffffffff])(
    'seed=%i：全部病例逐一确认，最终状态与未加门控的旧夹具完全一致',
    (seed) => {
      const first = play(compiled, seed, true);
      const second = play(compiled, seed, true);
      const baseline = play(legacyCompiled, seed, false);
      expect(first.state).toEqual(second.state);
      expect(first.caseSequence).toEqual(second.caseSequence);
      expect(first.acknowledgements).toBeGreaterThanOrEqual(2);
      expect(first.caseSequence.length).toBe(first.acknowledgements);
      const encountered = Object.values(first.state.persistent.caseHistory ?? {}).reduce(
        (total, record) => total + record.timesEncountered,
        0,
      );
      expect(encountered).toBe(first.acknowledgements);
      // 门控不改变随机抽取、变体、数值或结局；旧包继续按原行为直接收束。
      expect(first.caseSequence).toEqual(baseline.caseSequence);
      expect(first.state).toEqual(baseline.state);
      expect(first.state.phase).toBe('concluded');
      expect(baseline.acknowledgements).toBe(0);
      expect(getPendingCaseEducation(first.state, compiled)).toBeNull();
    },
  );

  it('确认后才续到下一例：前一例复盘未清零，新遭遇仍使用相同 education 契约', () => {
    let state = createRun(compiled, { seed: 0 });
    const seen: string[] = [];
    let lastPending: PendingCaseEducation | null = null;
    let directContinue: GameState | null = null;
    for (let step = 0; step < 400 && state.phase !== 'concluded'; step += 1) {
      if (state.phase === 'open-ended') {
        state = continueFromOpenEnding(state, compiled);
        continue;
      }
      const pending = getPendingCaseEducation(state, compiled);
      if (pending) {
        seen.push(pending.definition.id);
        if (lastPending) {
          // 上一例已确认后才可能进入当前例的待阅态。
          expect(directContinue).not.toBeNull();
          expect(getPendingCaseEducation(directContinue!, compiled)).toBeNull();
        }
        lastPending = pending;
        directContinue = acknowledgeCaseEducation(state, compiled);
        state = directContinue;
        continue;
      }
      const choice = getAvailableChoices(state, compiled)[0]!;
      state = applyChoice(state, compiled, choice.id);
    }
    expect(seen.length).toBeGreaterThanOrEqual(2);
    expect(new Set(seen.slice(0, 2)).size).toBe(2);
    expect(state.phase).toBe('concluded');
  });
});

describe('D-022 待阅态跨夜存档往返与破坏检测', () => {
  it('待阅状态完整往返，读档后仍必须确认才能继续', () => {
    const { state, pending } = reachPendingEducation(3);
    const envelope = createSaveEnvelope(state, compiled, FIXED_TIME);
    const restored = parseSave(serializeSave(envelope), compiled);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.state).toEqual(state);
    expect(restored.envelope).toEqual(envelope);
    const restoredPending = getPendingCaseEducation(restored.state, compiled);
    expect(restoredPending).toEqual(pending);
    expect(getCurrentNode(restored.state, compiled)).toBeNull();
    expectRuleError(
      () => applyChoice(restored.state, compiled, 'any-choice'),
      'EDUCATION_NOT_ACKNOWLEDGED',
    );
    const continued = acknowledgeCaseEducation(restored.state, compiled);
    expect(continued).toEqual(acknowledgeCaseEducation(state, compiled));
  });

  it('旧版省略 stage 的存档仍可读；显式 in-progress 等价', () => {
    const { state } = reachPendingEducation(1);
    const envelope = createSaveEnvelope(state, compiled, FIXED_TIME);
    const omitted = structuredClone(envelope);
    delete omitted.state.night!.schedule!.activeCase!.stage;
    const fromOmitted = parseSave(JSON.stringify(omitted), compiled);
    expect(fromOmitted.ok).toBe(true);
    if (fromOmitted.ok) {
      expect(getPendingCaseEducation(fromOmitted.state, compiled)).toBeNull();
      expect(getCurrentNode(fromOmitted.state, compiled)).not.toBeNull();
    }
    const inProgress = structuredClone(envelope);
    inProgress.state.night!.schedule!.activeCase!.stage = 'in-progress';
    const fromInProgress = parseSave(JSON.stringify(inProgress), compiled);
    expect(fromInProgress.ok).toBe(true);
    if (fromInProgress.ok) {
      expect(getCurrentNode(fromInProgress.state, compiled)).not.toBeNull();
    }
  });

  it('拒绝未知 stage；无 education 的病例不能标记 awaiting-education', () => {
    const { state } = reachPendingEducation(2);
    const envelope = createSaveEnvelope(state, compiled, FIXED_TIME);

    const unknownStage = structuredClone(envelope);
    (unknownStage.state.night!.schedule!.activeCase as unknown as Record<string, unknown>).stage =
      'awaiting-something';
    const unknownResult = parseSave(JSON.stringify(unknownStage), compiled);
    expect(unknownResult.ok).toBe(false);
    if (!unknownResult.ok) {
      expect(unknownResult.errors.map((issue) => issue.code)).toContain('INVALID_CASE_ENCOUNTER');
    }

    const legacySourceResult = parseSave(JSON.stringify(envelope), legacyCompiled);
    expect(legacySourceResult.ok).toBe(false);
    if (!legacySourceResult.ok) {
      expect(legacySourceResult.errors.map((issue) => issue.code)).toContain(
        'INVALID_CASE_ENCOUNTER',
      );
    }
  });
});

describe('D-022 科普与复盘界面（纯静态渲染）', () => {
  it('展示完整占位字段、审校声明、来源与唯一确认按钮', () => {
    const { pending } = reachPendingEducation();
    const education = pending.education;
    const html = renderToStaticMarkup(
      createElement(EducationView, { pending, onAcknowledge: () => undefined }),
    );
    expect(html).toContain('data-review-status="placeholder"');
    expect(html).toContain('病例科普与复盘');
    expect(html).toContain('开发占位 · placeholder</span>');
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
    expect(html).toContain('不能跳过');
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).not.toMatch(/<a\b/);
    expect(html).toContain('我已读完，继续');
    expect(html).not.toContain('<button disabled');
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
    const html = renderToStaticMarkup(
      createElement(EducationView, { pending: lean, onAcknowledge: () => undefined }),
    );
    expect(html).toContain('data-review-status="approved"');
    expect(html).toContain('已标记审校通过');
    expect(html).not.toContain('延伸一点');
    expect(html).not.toContain('education-card__subtitle');
  });
});
