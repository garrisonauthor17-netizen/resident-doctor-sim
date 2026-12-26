import { describe, expect, it } from 'vitest';
import {
  ContentPackValidationError,
  compileContentPack,
  createRun,
  getChoiceAvailability,
  getCurrentNode,
  placeholderPack,
  validateContentPack,
} from '../src';

describe('smoke：工程底座与占位内容包', () => {
  it('占位包通过校验，并可编译出跨夜索引', () => {
    const result = validateContentPack(placeholderPack);
    expect(result.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(result.valid).toBe(true);

    const compiled = compileContentPack(placeholderPack);
    expect(compiled.pack.id).toBe('dev-placeholder-pack');
    expect(compiled.nights.size).toBe(2);
    expect(compiled.nodes.size).toBe(2);
    expect(compiled.nodes.get('night-01')?.size).toBe(2);
    expect(compiled.variables.size).toBe(4);
    expect(compiled.relationships.size).toBe(1);
    expect(compiled.clues.size).toBe(1);
    // 优先级降序：final(30) → cycle(20) → open(10)。
    expect(compiled.endings.map((ending) => ending.id)).toEqual([
      'placeholder-final',
      'placeholder-cycle',
      'placeholder-open',
    ]);
    expect(compiled.endingIndex.get('placeholder-open')?.kind).toBe('open');
  });

  it('新开局进入第一夜入口节点，并初始化核心与内容包变量', () => {
    const compiled = compileContentPack(placeholderPack);
    const state = createRun(compiled);

    expect(state.phase).toBe('in-night');
    expect(state.night).toEqual({
      nightId: 'night-01',
      nodeId: 'n1-start',
      visitedNodeIds: ['n1-start'],
      decisionsMade: 0,
    });
    expect(state.persistent).toEqual({
      variables: { reputation: 50, fear: 0, fatigue: 0, notesCollected: 0 },
      relationships: { placeholder_colleague: 50 },
      clues: {},
      nightsCompleted: 0,
      loops: 0,
    });
    expect(state.endingHistory).toEqual([]);
    expect(state.lastCompletion).toBeNull();
    expect(state.pendingNextNightId).toBeNull();

    const node = getCurrentNode(state, compiled);
    expect(node?.id).toBe('n1-start');
    expect(node?.title).toContain('占位');
    expect(getChoiceAvailability(state, compiled)).toEqual([
      { choiceId: 'record', label: '[占位选项] 留下记录', available: true },
      { choiceId: 'skip', label: '[占位选项] 暂不记录', available: true },
    ]);
  });

  it('编译失败时抛出 ContentPackValidationError 并携带问题列表', () => {
    const badPack = {
      ...placeholderPack,
      entryNightId: 'missing-night',
    };
    expect(() => compileContentPack(badPack)).toThrow(ContentPackValidationError);
    try {
      compileContentPack(badPack);
    } catch (error) {
      expect(error).toBeInstanceOf(ContentPackValidationError);
      expect((error as ContentPackValidationError).issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: 'ENTRY_NIGHT_NOT_FOUND',
            path: 'entryNightId',
            severity: 'error',
          }),
        ]),
      );
    }
  });
});
