import { describe, expect, it } from 'vitest';
import {
  GameRuleError,
  applyChoice,
  compileContentPack,
  continueFromOpenEnding,
  createRun,
  evaluateCondition,
  getAvailableChoices,
  getChoiceAvailability,
  getCurrentNode,
  getDisplayNightNumber,
  placeholderPack,
  resolveValueReference,
  type GameState,
  type GameRuleErrorCode,
  type ChoiceDefinition,
} from '../src';
import { boundaryPack, naturalTwoNightPack } from './fixtures';

const compiled = compileContentPack(placeholderPack);

function expectRuleError(action: () => unknown, code: GameRuleErrorCode): void {
  let caught: unknown;
  try {
    action();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(GameRuleError);
  expect((caught as GameRuleError).code).toBe(code);
}

describe('多夜流程：占位包的三种结束形态', () => {
  it('第一夜记录后自然续到第二夜，变量、关系、线索与决策计数均保留', () => {
    const initial = createRun(compiled);
    const before = structuredClone(initial);

    const afterRecord = applyChoice(initial, compiled, 'record');
    expect(initial).toEqual(before); // 不修改入参
    expect(afterRecord.phase).toBe('in-night');
    expect(afterRecord.night).toEqual({
      nightId: 'night-01',
      nodeId: 'n1-followup',
      visitedNodeIds: ['n1-start', 'n1-followup'],
      decisionsMade: 1,
    });
    expect(afterRecord.persistent.variables).toMatchObject({
      reputation: 50,
      fear: 5,
      fatigue: 0,
      notesCollected: 1,
    });
    expect(afterRecord.persistent.relationships.placeholder_colleague).toBe(55);
    expect(afterRecord.persistent.clues.placeholder_clue).toMatchObject({
      clueId: 'placeholder_clue',
      status: 'open',
      discoveredOnNight: 1,
      updatedOnNight: 1,
    });
    expect(afterRecord.persistent.nightsCompleted).toBe(0);
    expect(afterRecord.endingHistory).toEqual([]);

    const intoNightTwo = applyChoice(afterRecord, compiled, 'end-night');
    expect(intoNightTwo.phase).toBe('in-night');
    expect(intoNightTwo.night).toEqual({
      nightId: 'night-02',
      nodeId: 'n2-start',
      visitedNodeIds: ['n2-start'],
      decisionsMade: 0,
    });
    expect(intoNightTwo.persistent).toEqual({
      variables: { reputation: 50, fear: 5, fatigue: 5, notesCollected: 1 },
      relationships: { placeholder_colleague: 55 },
      clues: {
        placeholder_clue: expect.objectContaining({
          status: 'open',
          discoveredOnNight: 1,
          updatedOnNight: 1,
        }),
      },
      nightsCompleted: 1,
      loops: 0,
    });
    expect(intoNightTwo.lastCompletion).toEqual({
      nightId: 'night-01',
      nightNumber: 1,
      endingId: null,
      kind: null,
      matchedEndingIds: [],
      nextNightId: 'night-02',
    });
    expect(intoNightTwo.endingHistory).toEqual([]);
    expect(getDisplayNightNumber(intoNightTwo)).toBe(2);
    expect(getChoiceAvailability(intoNightTwo, compiled)).toEqual([
      { choiceId: 'confirm', label: '[占位选项] 确认占位线索', available: true },
      { choiceId: 'claim', label: '[占位选项] 借助占位线索争取声誉', available: true },
      { choiceId: 'wait', label: '[占位选项] 暂不处理，交班', available: true },
    ]);
  });

  it('确认线索命中循环两次后自动让位给开放结局；开放结局可主动续夜且不强制循环', () => {
    let state = createRun(compiled);
    state = applyChoice(state, compiled, 'record');
    state = applyChoice(state, compiled, 'end-night');
    // 第一次确认：cycle(20) 高于 open(10)，自动回到 night-02。
    state = applyChoice(state, compiled, 'confirm');
    expect(state.phase).toBe('in-night');
    expect(state.night?.nightId).toBe('night-02');
    expect(state.night?.nodeId).toBe('n2-start');
    expect(state.night?.decisionsMade).toBe(0);
    expect(state.persistent.nightsCompleted).toBe(2);
    expect(state.persistent.loops).toBe(1);
    expect(state.persistent.variables.fatigue).toBe(10);
    expect(state.persistent.clues.placeholder_clue).toMatchObject({
      status: 'confirmed',
      discoveredOnNight: 1,
      updatedOnNight: 2,
      note: '占位备注：已在第 2 夜确认。',
    });
    expect(state.endingHistory).toHaveLength(1);
    expect(state.endingHistory[0]).toEqual({
      endingId: 'placeholder-cycle',
      kind: 'cycle',
      nightId: 'night-02',
      nightNumber: 2,
      loopNumber: 1,
      matchedEndingIds: ['placeholder-cycle', 'placeholder-open'],
    });
    expect(state.lastCompletion?.endingId).toBe('placeholder-cycle');
    expect(state.lastCompletion?.nextNightId).toBe('night-02');
    expect(getDisplayNightNumber(state)).toBe(3);

    // 第二次确认：cycle 再次命中（loop 2），仍然高于 open。
    state = applyChoice(state, compiled, 'confirm');
    expect(state.phase).toBe('in-night');
    expect(state.persistent.nightsCompleted).toBe(3);
    expect(state.persistent.loops).toBe(2);
    expect(state.persistent.variables.fatigue).toBe(15);
    expect(state.persistent.clues.placeholder_clue?.updatedOnNight).toBe(3);
    expect(state.endingHistory).toHaveLength(2);
    expect(state.endingHistory[1]).toMatchObject({
      endingId: 'placeholder-cycle',
      kind: 'cycle',
      nightNumber: 3,
      loopNumber: 2,
    });
    // 历史记录是追加而非改写：首条仍为第 2 夜的第一次循环。
    expect(state.endingHistory[0]).toMatchObject({ nightNumber: 2, loopNumber: 1 });
    expect(state.endingHistory[0]?.matchedEndingIds).toEqual(['placeholder-cycle', 'placeholder-open']);

    // 第三次确认：cycle 达到 maxOccurrences=2，不再命中；open 接管。
    state = applyChoice(state, compiled, 'confirm');
    expect(state.phase).toBe('open-ended');
    expect(state.night).toBeNull();
    expect(state.pendingNextNightId).toBe('night-02');
    expect(state.persistent.nightsCompleted).toBe(4);
    expect(state.persistent.loops).toBe(2);
    expect(state.persistent.variables.fatigue).toBe(20);
    expect(state.persistent.relationships.placeholder_colleague).toBe(55);
    expect(state.endingHistory).toHaveLength(3);
    expect(state.endingHistory[2]).toEqual({
      endingId: 'placeholder-open',
      kind: 'open',
      nightId: 'night-02',
      nightNumber: 4,
      loopNumber: 2,
      matchedEndingIds: ['placeholder-open'],
    });
    expect(state.lastCompletion).toEqual({
      nightId: 'night-02',
      nightNumber: 4,
      endingId: 'placeholder-open',
      kind: 'open',
      matchedEndingIds: ['placeholder-open'],
      nextNightId: 'night-02',
    });
    expect(getCurrentNode(state, compiled)).toBeNull();
    expect(getAvailableChoices(state, compiled)).toEqual([]);
    expect(getChoiceAvailability(state, compiled)).toEqual([]);
    expect(getDisplayNightNumber(state)).toBe(4);

    // 开放停顿不是死局：主动继续后所有跨夜数据仍在。
    const beforeResume = structuredClone(state);
    state = continueFromOpenEnding(state, compiled);
    expect(beforeResume.phase).toBe('open-ended'); // 入参不被修改
    expect(state.phase).toBe('in-night');
    expect(state.night).toEqual({
      nightId: 'night-02',
      nodeId: 'n2-start',
      visitedNodeIds: ['n2-start'],
      decisionsMade: 0,
    });
    expect(state.pendingNextNightId).toBeNull();
    expect(state.persistent.nightsCompleted).toBe(4);
    expect(state.persistent.loops).toBe(2);
    expect(state.persistent.variables.fatigue).toBe(20);
    expect(state.endingHistory).toHaveLength(3);
    expect(getDisplayNightNumber(state)).toBe(5);

    // 第四次完成：final 条件仍不满足，cycle 次数已满，再次落入 open；没有强制最终结局。
    state = applyChoice(state, compiled, 'confirm');
    expect(state.phase).toBe('open-ended');
    expect(state.lastCompletion?.endingId).toBe('placeholder-open');
    expect(state.persistent.loops).toBe(2);
    expect(state.persistent.nightsCompleted).toBe(5);
    expect(state.endingHistory).toHaveLength(4);
    expect(state.endingHistory.map((record) => record.kind)).toEqual([
      'cycle',
      'cycle',
      'open',
      'open',
    ]);
  });

  it('跳过记录：锁定选项仍可见但不可执行，绕过界面调用会被引擎拒绝', () => {
    let state = createRun(compiled);
    state = applyChoice(state, compiled, 'skip');
    expect(state.persistent.variables).toMatchObject({
      reputation: 50,
      fear: 0,
      fatigue: 5,
      notesCollected: 0,
    });
    expect(state.persistent.relationships.placeholder_colleague).toBe(50);
    expect(state.persistent.clues).toEqual({});

    state = applyChoice(state, compiled, 'end-night');
    expect(state.phase).toBe('in-night');
    expect(state.night?.nightId).toBe('night-02');
    expect(state.persistent.variables.fatigue).toBe(10);

    expect(getChoiceAvailability(state, compiled)).toEqual([
      { choiceId: 'confirm', label: '[占位选项] 确认占位线索', available: false },
      { choiceId: 'claim', label: '[占位选项] 借助占位线索争取声誉', available: false },
      { choiceId: 'wait', label: '[占位选项] 暂不处理，交班', available: true },
    ]);
    expect(getAvailableChoices(state, compiled).map((choice) => choice.id)).toEqual(['wait']);
    const before = structuredClone(state);
    expectRuleError(() => applyChoice(state, compiled, 'confirm'), 'CHOICE_LOCKED');
    expectRuleError(() => applyChoice(state, compiled, 'claim'), 'CHOICE_LOCKED');
    expect(state).toEqual(before);

    // 不做任何被线索门槛保护的决策，也不命中任何结局：停在没有下一夜的开放状态。
    state = applyChoice(state, compiled, 'wait');
    expect(state.phase).toBe('open-ended');
    expect(state.night).toBeNull();
    expect(state.pendingNextNightId).toBeNull();
    expect(state.endingHistory).toEqual([]);
    expect(state.lastCompletion).toEqual({
      nightId: 'night-02',
      nightNumber: 2,
      endingId: null,
      kind: null,
      matchedEndingIds: [],
      nextNightId: null,
    });
    expect(state.persistent).toEqual({
      variables: { reputation: 50, fear: 0, fatigue: 10, notesCollected: 0 },
      relationships: { placeholder_colleague: 50 },
      clues: {},
      nightsCompleted: 2,
      loops: 0,
    });
    expect(getDisplayNightNumber(state)).toBe(2);
    expectRuleError(() => continueFromOpenEnding(state, compiled), 'NO_PENDING_NIGHT');
    expect(() => applyChoice(state, compiled, 'wait')).toThrowError(GameRuleError);
    expectRuleError(() => applyChoice(state, compiled, 'wait'), 'NOT_IN_NIGHT');
  });

  it('第二夜争取声誉命中 final：concluded 且不再有待续夜班', () => {
    let state = createRun(compiled);
    state = applyChoice(state, compiled, 'skip');
    state = applyChoice(state, compiled, 'end-night');
    // skip 路线没有线索，claim 被锁定。
    expectRuleError(() => applyChoice(state, compiled, 'claim'), 'CHOICE_LOCKED');

    let path = createRun(compiled);
    path = applyChoice(path, compiled, 'record');
    path = applyChoice(path, compiled, 'end-night');
    path = applyChoice(path, compiled, 'claim');

    expect(path.phase).toBe('concluded');
    expect(path.night).toBeNull();
    expect(path.pendingNextNightId).toBeNull();
    expect(path.persistent.variables.reputation).toBe(65);
    expect(path.persistent.variables.notesCollected).toBe(1);
    expect(path.persistent.variables.fatigue).toBe(5);
    expect(path.persistent.nightsCompleted).toBe(2);
    expect(path.persistent.loops).toBe(0);
    // clue 仍为 open：final 条件不依赖 confirmed，cycle 条件不成立。
    expect(path.persistent.clues.placeholder_clue?.status).toBe('open');
    expect(path.endingHistory).toEqual([
      {
        endingId: 'placeholder-final',
        kind: 'final',
        nightId: 'night-02',
        nightNumber: 2,
        loopNumber: 0,
        matchedEndingIds: ['placeholder-final', 'placeholder-open'],
      },
    ]);
    expect(path.lastCompletion).toMatchObject({
      endingId: 'placeholder-final',
      kind: 'final',
      nextNightId: null,
      matchedEndingIds: ['placeholder-final', 'placeholder-open'],
    });
    expect(getCurrentNode(path, compiled)).toBeNull();
    expectRuleError(() => continueFromOpenEnding(path, compiled), 'NOT_OPEN_ENDED');
    expectRuleError(() => applyChoice(path, compiled, 'wait'), 'NOT_IN_NIGHT');
  });

  it('不存在的节点或选项给出明确规则错误', () => {
    const state = createRun(compiled);
    expectRuleError(() => applyChoice(state, compiled, 'not-a-choice'), 'CHOICE_NOT_FOUND');
    const broken: GameState = {
      ...structuredClone(state),
      night: { ...state.night!, nodeId: 'missing-node' },
    };
    expectRuleError(() => getCurrentNode(broken, compiled), 'NODE_NOT_FOUND');
    expectRuleError(() => applyChoice(broken, compiled, 'record'), 'NODE_NOT_FOUND');
  });
});

describe('自然续夜与无结局开放停顿', () => {
  it('两夜均为空结局数组：第一夜自然续到第二夜，第二夜结束后开放停顿', () => {
    const pack = naturalTwoNightPack();
    const compiledPack = compileContentPack(pack);
    expect(pack.endings).toEqual([]);
    expect(compiledPack.endings).toEqual([]);

    let state = createRun(compiledPack);
    expect(state.night?.nightId).toBe('n1');
    state = applyChoice(state, compiledPack, 'finish');
    expect(state.phase).toBe('in-night');
    expect(state.persistent.nightsCompleted).toBe(1);
    expect(state.persistent.variables.fatigue).toBe(3);
    expect(state.night?.nightId).toBe('n2');
    expect(state.lastCompletion?.endingId).toBeNull();

    state = applyChoice(state, compiledPack, 'finish');
    expect(state.phase).toBe('open-ended');
    expect(state.night).toBeNull();
    expect(state.pendingNextNightId).toBeNull();
    expect(state.lastCompletion).toMatchObject({
      nightId: 'n2',
      nightNumber: 2,
      endingId: null,
      kind: null,
      matchedEndingIds: [],
      nextNightId: null,
    });
    expect(state.endingHistory).toEqual([]);
    expect(state.persistent.nightsCompleted).toBe(2);
    expect(state.persistent.loops).toBe(0);
    expectRuleError(() => continueFromOpenEnding(state, compiledPack), 'NO_PENDING_NIGHT');
  });
});

describe('条件、效果与边界', () => {
  const pack = boundaryPack();

  it('校验通过并应用初始状态覆盖与初始线索', () => {
    const compiledPack = compileContentPack(pack);
    expect(compiledPack.pack.id).toBe('test-boundaries');
    const state = createRun(compiledPack);
    expect(state.persistent.variables).toEqual({
      reputation: 55,
      fear: 0,
      fatigue: 0,
      flag: true,
      stage: 'seeded',
      risk: 90,
    });
    expect(state.persistent.relationships.mentor).toBe(70);
    expect(state.persistent.clues.ledger).toEqual({
      clueId: 'ledger',
      status: 'open',
      discoveredOnNight: 1,
      updatedOnNight: 1,
      note: '初始记录',
    });
  });

  it('一次结算中按规定边界截断、保留已发现线索状态并更新备注', () => {
    const compiledPack = compileContentPack(pack);
    const state = applyChoice(createRun(compiledPack), compiledPack, 'apply-all');
    expect(state.phase).toBe('in-night');
    expect(state.persistent.variables).toEqual({
      reputation: 100,
      fear: 0,
      fatigue: 0,
      flag: false,
      stage: 'settled',
      risk: 100,
    });
    expect(state.persistent.relationships.mentor).toBe(100);
    expect(state.persistent.clues).toEqual({
      ledger: {
        clueId: 'ledger',
        status: 'dismissed',
        discoveredOnNight: 1,
        updatedOnNight: 1,
        note: '重复发现不重置状态',
      },
      badge: {
        clueId: 'badge',
        status: 'confirmed',
        discoveredOnNight: 1,
        updatedOnNight: 1,
        note: '已确认',
      },
    });
  });

  it('优先级高者胜出；同优先级按声明顺序取先声明者', () => {
    const base = compileContentPack(pack);
    let state = createRun(base);
    state = applyChoice(state, base, 'apply-all');
    expect(state.phase).toBe('in-night'); // 高优先级 cycle 自动回环
    expect(state.persistent.loops).toBe(1);
    expect(state.lastCompletion).toEqual({
      nightId: 'n1',
      nightNumber: 1,
      endingId: 'high-priority-cycle',
      kind: 'cycle',
      matchedEndingIds: ['high-priority-cycle', 'low-priority', 'same-priority-later'],
      nextNightId: 'n1',
    });
    expect(state.endingHistory).toHaveLength(1);
    expect(state.persistent.variables.reputation).toBe(100);

    // 去掉高优先级条件中的线索要求后，只剩同优先级的 open(声明在前) 与 final(声明在后)。
    const tied = structuredClone(pack);
    tied.endings = tied.endings.map((ending) => {
      if (ending.id !== 'high-priority-cycle') return ending;
      return {
        ...ending,
        kind: 'cycle' as const,
        nextNightId: 'n1',
        conditions: {
          type: 'compare',
          left: { kind: 'derived', id: 'loops' },
          operator: 'gt',
          right: 99,
        },
      };
    });
    const tiedCompiled = compileContentPack(tied);
    let tiedState = createRun(tiedCompiled);
    tiedState = applyChoice(tiedState, tiedCompiled, 'apply-all');
    expect(tiedState.phase).toBe('open-ended');
    expect(tiedState.lastCompletion?.endingId).toBe('low-priority');
    expect(tiedState.lastCompletion?.matchedEndingIds).toEqual(['low-priority', 'same-priority-later']);
    expect(tiedState.persistent.loops).toBe(0);
  });

  it('错误分支抛规则错误且不修改状态', () => {
    const base = compileContentPack(pack);
    // 这些分支故意绕过 compileContentPack 的校验，验证引擎在运行态仍做防御性检查，
    // 而不是依赖“内容包已经合法”这一前提。
    const hostileChoices: ChoiceDefinition[] = [
      {
        id: 'wrong-type',
        label: '错误的加法类型',
        outcome: {
          nextNodeId: null,
          effects: [{ type: 'variable.add', variableId: 'flag', amount: 1 }],
        },
      },
      {
        id: 'unknown-variable',
        label: '未知变量',
        outcome: {
          nextNodeId: null,
          effects: [{ type: 'variable.add', variableId: 'missing', amount: 1 }],
        },
      },
      {
        id: 'set-wrong-type',
        label: '错误的写入类型',
        outcome: {
          nextNodeId: null,
          effects: [{ type: 'variable.set', variableId: 'risk', value: 'high' }],
        },
      },
      {
        id: 'undiscovered-update',
        label: '更新未发现线索',
        outcome: {
          nextNodeId: null,
          effects: [{ type: 'clue.update', clueId: 'badge', status: 'confirmed' }],
        },
      },
    ];
    const n1Nodes = new Map(base.nodes.get('n1') ?? []);
    const startNode = n1Nodes.get('start');
    expect(startNode).toBeDefined();
    if (!startNode) return;
    n1Nodes.set('start', { ...startNode, choices: [...startNode.choices, ...hostileChoices] });
    const nodes = new Map(base.nodes);
    nodes.set('n1', n1Nodes);
    const hostile = { ...base, nodes };
    const state = createRun(hostile);
    const before = structuredClone(state);
    expectRuleError(() => applyChoice(state, hostile, 'wrong-type'), 'EFFECT_TYPE_MISMATCH');
    expectRuleError(() => applyChoice(state, hostile, 'unknown-variable'), 'UNKNOWN_VARIABLE');
    expectRuleError(() => applyChoice(state, hostile, 'set-wrong-type'), 'EFFECT_TYPE_MISMATCH');
    expectRuleError(() => applyChoice(state, hostile, 'undiscovered-update'), 'CLUE_NOT_DISCOVERED');
    expect(state).toEqual(before);
  });

  it('派生值、比较运算、逻辑组合与线索状态条件', () => {
    const base = compileContentPack(pack);
    const state = createRun(base);
    expect(resolveValueReference(state, { kind: 'derived', id: 'nightNumber' }, base)).toBe(1);
    expect(resolveValueReference(state, { kind: 'derived', id: 'nightsCompleted' }, base)).toBe(0);
    expect(resolveValueReference(state, { kind: 'derived', id: 'loops' }, base)).toBe(0);
    expect(resolveValueReference(state, { kind: 'variable', id: 'stage' }, base)).toBe('seeded');

    expect(
      evaluateCondition(
        state,
        { type: 'compare', left: { kind: 'variable', id: 'reputation' }, operator: 'eq', right: 55 },
        base,
      ),
    ).toBe(true);
    expect(
      evaluateCondition(
        state,
        { type: 'compare', left: { kind: 'variable', id: 'flag' }, operator: 'ne', right: false },
        base,
      ),
    ).toBe(true);
    expect(
      evaluateCondition(
        state,
        { type: 'compare', left: { kind: 'variable', id: 'stage' }, operator: 'lt', right: 't' },
        base,
      ),
    ).toBe(true);
    expect(evaluateCondition(state, { type: 'all', conditions: [] }, base)).toBe(true);
    expect(evaluateCondition(state, { type: 'any', conditions: [] }, base)).toBe(false);
    expect(evaluateCondition(state, { type: 'clue', clueId: 'ledger' }, base)).toBe(true);
    expect(evaluateCondition(state, { type: 'clue', clueId: 'badge' }, base)).toBe(false);
    expect(evaluateCondition(state, { type: 'clue', clueId: 'ledger', status: 'open' }, base)).toBe(true);
    expect(evaluateCondition(state, { type: 'clue', clueId: 'ledger', status: 'confirmed' }, base)).toBe(false);
    expect(
      evaluateCondition(
        state,
        {
          type: 'all',
          conditions: [
            { type: 'not', condition: { type: 'clue', clueId: 'badge' } },
            {
              type: 'any',
              conditions: [
                { type: 'compare', left: { kind: 'variable', id: 'reputation' }, operator: 'gte', right: 55 },
                { type: 'compare', left: { kind: 'variable', id: 'fear' }, operator: 'gt', right: 50 },
              ],
            },
          ],
        },
        base,
      ),
    ).toBe(true);
  });
});
