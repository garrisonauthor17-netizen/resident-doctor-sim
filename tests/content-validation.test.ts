import { describe, expect, it } from 'vitest';
import {
  ContentPackValidationError,
  compileContentPack,
  placeholderPack,
  validateContentPack,
  type ContentPack,
} from '../src';
import { boundaryPack, naturalTwoNightPack } from './fixtures';

function codes(pack: unknown): string[] {
  return validateContentPack(pack).issues.map((issue) => issue.code);
}

function errorCodes(pack: unknown): string[] {
  return validateContentPack(pack).issues
    .filter((issue) => issue.severity === 'error')
    .map((issue) => issue.code);
}

function badPack(): any {
  return JSON.parse(JSON.stringify(naturalTwoNightPack()));
}

function conditionErrors(condition: unknown): string[] {
  const pack = badPack();
  pack.nights[0].nodes[0].choices[0].conditions = condition;
  return errorCodes(pack);
}

describe('内容包 schema 校验', () => {
  it('占位包与测试夹具是合法内容包；空结局只产生警告', () => {
    expect(errorCodes(placeholderPack)).toEqual([]);
    expect(errorCodes(naturalTwoNightPack())).toEqual([]);
    expect(errorCodes(boundaryPack())).toEqual([]);
    expect(errorCodes({ ...naturalTwoNightPack(), endings: [] })).toEqual([]);
    const result = validateContentPack({ ...naturalTwoNightPack(), endings: [] });
    expect(result.valid).toBe(true);
    expect(result.issues.map((issue) => [issue.code, issue.severity])).toContainEqual([
      'NO_ENDINGS_DECLARED',
      'warning',
    ]);
  });

  it('非对象与版本、元数据错误', () => {
    expect(codes(null)).toEqual(['INVALID_PACK']);
    expect(codes([])).toEqual(['INVALID_PACK']);
    const pack = badPack();
    pack.schemaVersion = 2;
    pack.id = ' ';
    pack.version = '';
    pack.title = 3;
    pack.description = [];
    expect(codes(pack)).toEqual(expect.arrayContaining([
      'UNSUPPORTED_SCHEMA_VERSION',
      'INVALID_PACK_METADATA',
    ]));
    expect(codes(pack).filter((code) => code === 'INVALID_PACK_METADATA')).toHaveLength(4);
  });

  it('变量声明：保留 id、重复、类型、边界与初始值', () => {
    const pack = badPack();
    pack.variables = [
      { id: 'reputation', label: '冒充核心', kind: 'number', initial: 1 },
      { id: 'flag', label: '', kind: 'boolean', initial: 'yes' },
      { id: 'score', label: '分数', kind: 'number', initial: 11, min: 0, max: 10 },
      { id: 'broken', label: '坏边界', kind: 'number', initial: 2, min: 5, max: 1 },
      { id: 'flag', label: '重复', kind: 'string', initial: 1 },
      { id: 'mystery', label: '未知类型', kind: 'object', initial: null },
      'not-an-object',
    ];
    const result = codes(pack);
    expect(result).toEqual(expect.arrayContaining([
      'DUPLICATE_VARIABLE_ID',
      'INVALID_VARIABLE',
      'INVALID_INITIAL_VALUE',
      'INITIAL_VALUE_OUT_OF_BOUNDS',
      'INVALID_BOUNDS',
      'INVALID_VARIABLE_KIND',
    ]));
    const nonArray = badPack();
    nonArray.variables = {};
    expect(codes(nonArray)).toContain('INVALID_VARIABLES');
    expect(codes({ ...badPack(), variables: undefined })).not.toContain('INVALID_VARIABLES');
  });

  it('关系与线索声明：重复、缺失 label 与非法容器', () => {
    const pack = badPack();
    pack.relationships = [
      { id: 'peer', label: '同事', initial: 50 },
      { id: 'peer', label: '', initial: 101, min: 0, max: 100 },
      { id: 'weird', label: '怪初始值', initial: 'high' },
    ];
    pack.clues = [
      { id: 'clue-a', label: '线索甲' },
      { id: 'clue-a', label: '' },
    ];
    expect(codes(pack)).toEqual(expect.arrayContaining([
      'DUPLICATE_RELATIONSHIP_ID',
      'INVALID_RELATIONSHIP',
      'INITIAL_VALUE_OUT_OF_BOUNDS',
      'INVALID_INITIAL_VALUE',
      'DUPLICATE_CLUE_ID',
      'INVALID_CLUE',
    ]));
    expect(codes({ ...badPack(), relationships: {}, clues: 'x' })).toEqual(
      expect.arrayContaining(['INVALID_RELATIONSHIPS', 'INVALID_CLUES']),
    );
  });

  it('条件：比较两侧类型与顺序运算符、未知引用与嵌套上限', () => {
    const setCondition = conditionErrors;
    expect(setCondition({ type: 'compare', left: { kind: 'variable', id: 'ghost' }, operator: 'eq', right: 1 })).toContain('UNKNOWN_VARIABLE_REFERENCE');
    expect(setCondition({ type: 'compare', left: { kind: 'relationship', id: 'ghost' }, operator: 'gt', right: 1 })).toContain('UNKNOWN_RELATIONSHIP_REFERENCE');
    expect(setCondition({ type: 'compare', left: { kind: 'derived', id: 'loops' }, operator: 'gte', right: 1 })).toEqual([]);
    expect(setCondition({ type: 'compare', left: { kind: 'derived', id: 'money' }, operator: 'gte', right: 1 })).toContain('UNKNOWN_DERIVED_REFERENCE');
    expect(setCondition({ type: 'compare', left: { kind: 'variable', id: 'fear' }, operator: 'gt', right: 'high' })).toContain('COMPARE_TYPE_MISMATCH');
    expect(setCondition({ type: 'compare', left: { kind: 'variable', id: 'fear' }, operator: 'eq', right: true })).toContain('COMPARE_TYPE_MISMATCH');
    expect(setCondition({ type: 'compare', left: { kind: 'variable', id: 'fear' }, operator: 'gt', right: Number.POSITIVE_INFINITY })).toContain('INVALID_LITERAL');
    expect(setCondition({ type: 'compare', left: { kind: 'variable', id: 'fear' }, operator: 'like', right: 1 })).toContain('INVALID_COMPARISON_OPERATOR');
    expect(setCondition({ type: 'compare', left: { kind: 'variable', id: 'fear' }, operator: 'gt', right: null })).toContain('INVALID_LITERAL');
    expect(setCondition({ type: 'clue', clueId: 'ghost' })).toContain('UNKNOWN_CLUE_REFERENCE');
    expect(setCondition({ type: 'clue', clueId: 'placeholder_clue', status: 'maybe' })).toContain('INVALID_CLUE_STATUS');
    expect(setCondition({ type: 'all', conditions: 'nope' })).toContain('INVALID_CONDITION');
    expect(setCondition({ type: 'not', condition: null })).toContain('INVALID_CONDITION');
    expect(setCondition({ type: 'random' })).toContain('UNKNOWN_CONDITION_TYPE');
    expect(setCondition('script')).toContain('INVALID_CONDITION');
    expect(setCondition({ type: 'compare', left: 'fear', operator: 'eq', right: 1 })).toContain('INVALID_VALUE_REFERENCE');
    expect(setCondition({ type: 'compare', left: { kind: 'magic', id: 'x' }, operator: 'eq', right: 1 })).toContain('INVALID_VALUE_REFERENCE');
  });

  it('条件：布尔值只支持 eq / ne；超深嵌套报错', () => {
    const pack = badPack();
    pack.variables = [{ id: 'flag', label: '标记', kind: 'boolean', initial: false }];
    const condition = pack.nights[0].nodes[0].choices[0].conditions = {
      type: 'compare',
      left: { kind: 'variable', id: 'flag' },
      operator: 'gt',
      right: true,
    };
    expect(condition.operator).toBe('gt');
    expect(codes(pack)).toContain('ORDERING_NOT_SUPPORTED');
    pack.nights[0].nodes[0].choices[0].conditions = {
      type: 'compare',
      left: { kind: 'variable', id: 'flag' },
      operator: 'eq',
      right: false,
    };
    expect(errorCodes(pack)).toEqual([]);

    let deep: unknown = { type: 'all', conditions: [] };
    for (let index = 0; index < 35; index += 1) deep = { type: 'not', condition: deep };
    pack.nights[0].nodes[0].choices[0].conditions = deep;
    expect(codes(pack)).toContain('CONDITION_TOO_DEEP');
  });

  it('效果：类型、目标引用与数值有限性', () => {
    const setEffects = (effects: unknown): string[] => {
      const pack = badPack();
      pack.nights[0].nodes[0].choices[0].outcome.effects = effects;
      return errorCodes(pack);
    };
    expect(setEffects('no')).toContain('INVALID_EFFECTS');
    expect(setEffects([null])).toContain('INVALID_EFFECT');
    expect(setEffects([{ type: 'variable.set', variableId: 'ghost', value: 1 }])).toContain('UNKNOWN_VARIABLE_REFERENCE');
    expect(setEffects([{ type: 'variable.set', variableId: 'fear', value: 'high' }])).toContain('EFFECT_TYPE_MISMATCH');
    expect(setEffects([{ type: 'variable.set', variableId: 'fear', value: Number.NaN }])).toContain('INVALID_LITERAL');
    expect(setEffects([{ type: 'variable.add', variableId: 'fear', amount: '1' }])).toContain('INVALID_EFFECT');
    expect(setEffects([{ type: 'variable.add', variableId: 'ghost', amount: 1 }])).toContain('UNKNOWN_VARIABLE_REFERENCE');
    expect(setEffects([{ type: 'relationship.add', relationshipId: 'ghost', amount: 1 }])).toContain('UNKNOWN_RELATIONSHIP_REFERENCE');
    expect(setEffects([{ type: 'relationship.add', relationshipId: 'peer', amount: Number.POSITIVE_INFINITY }])).toContain('INVALID_EFFECT');
    expect(setEffects([{ type: 'clue.discover', clueId: 'ghost' }])).toContain('UNKNOWN_CLUE_REFERENCE');
    expect(setEffects([{ type: 'clue.update', clueId: 'clue-a', status: 'buried' }])).toContain('INVALID_CLUE_STATUS');
    expect(setEffects([{ type: 'clue.discover', clueId: 'clue-a', note: 42 }])).toContain('INVALID_EFFECT');
    expect(setEffects([{ type: 'teleport' }])).toContain('UNKNOWN_EFFECT_TYPE');
    expect(setEffects([{ type: 'variable.add', variableId: 'fear', amount: 3 }])).toEqual([]);
  });

  it('结构与图完整性：夜、节点、选项与跳转目标', () => {
    expect(codes({ ...badPack(), nights: 'x' })).toContain('INVALID_NIGHTS');
    const pack = badPack();
    pack.nights[0].title = '';
    pack.nights[0].entryNodeId = 'ghost';
    pack.nights[0].nextNightId = 'ghost-night';
    pack.nights[0].nodes[0].body = ' ';
    pack.nights[0].nodes[0].choices = [];
    pack.nights[0].nodes.push({
      id: 'start',
      body: '重复节点',
      choices: [
        { id: 'again', label: '重复选项', outcome: { nextNodeId: 'ghost-node' } },
        { id: 'again', label: '另一个重复选项', outcome: { nextNodeId: null } },
      ],
    });
    pack.nights.push({ ...pack.nights[0], id: 'n1', title: '重复夜', nodes: [] });
    pack.defaultNextNightId = 'ghost-default';
    pack.entryNightId = 'ghost-entry';
    expect(codes(pack)).toEqual(expect.arrayContaining([
      'INVALID_NIGHT',
      'ENTRY_NODE_NOT_FOUND',
      'UNKNOWN_NEXT_NIGHT',
      'INVALID_NODE',
      'INVALID_CHOICES',
      'DUPLICATE_NODE_ID',
      'DUPLICATE_CHOICE_ID',
      'UNKNOWN_NEXT_NODE',
      'DUPLICATE_NIGHT_ID',
      'EMPTY_NODES',
      'UNKNOWN_DEFAULT_NEXT_NIGHT',
      'ENTRY_NIGHT_NOT_FOUND',
    ]));
    const second = badPack();
    second.nights[0].nodes[0].choices[0].label = '';
    second.nights[0].nodes[0].choices[0].outcome = null;
    expect(codes(second)).toEqual(expect.arrayContaining(['INVALID_CHOICE', 'INVALID_OUTCOME']));
  });

  it('结局：类型、触发夜、次数、优先级、后继与重复 id', () => {
    const pack = badPack();
    pack.endings = [
      { id: 'dup', kind: 'final', title: '', conditions: { type: 'all', conditions: [] }, priority: 'high', nightId: 'ghost-night' },
      { id: 'dup', kind: 'mystery', title: '坏类型', conditions: { type: 'all', conditions: [] }, maxOccurrences: 0 },
      { id: 'cycle-no-target', kind: 'cycle', title: '缺后继', conditions: { type: 'all', conditions: [] } },
      { id: 'final-with-target', kind: 'final', title: '终局带后继', conditions: { type: 'all', conditions: [] }, nextNightId: 'night-01' },
      { id: 'cycle-bad-target', kind: 'cycle', title: '坏后继', conditions: { type: 'all', conditions: [] }, nextNightId: 'ghost' },
      { id: 'bad-effects', kind: 'open', title: '坏效果', conditions: { type: 'all', conditions: [] }, effects: [{ type: 'clue.update', clueId: 'ghost', status: 'confirmed' }] },
    ];
    expect(codes(pack)).toEqual(expect.arrayContaining([
      'INVALID_ENDING',
      'DUPLICATE_ENDING_ID',
      'INVALID_ENDING_KIND',
      'UNKNOWN_ENDING_NIGHT',
      'INVALID_MAX_OCCURRENCES',
      'CYCLE_REQUIRES_NEXT_NIGHT',
      'FINAL_FORBIDS_NEXT_NIGHT',
      'UNKNOWN_ENDING_NEXT_NIGHT',
      'UNKNOWN_CLUE_REFERENCE',
    ]));
    expect(codes({ ...badPack(), endings: {} })).toContain('INVALID_ENDINGS');
  });

  it('初始状态覆盖：变量类型/边界、关系与初始线索', () => {
    const pack = badPack();
    pack.variables = [{ id: 'flag', label: '标记', kind: 'boolean', initial: false }];
    pack.clues = [{ id: 'clue-a', label: '线索甲' }];
    pack.relationships = [{ id: 'peer', label: '同事', initial: 50, min: 0, max: 100 }];
    pack.initialState = {
      variables: { ghost: 1, reputation: 101, fear: 'high', flag: 'yes' },
      relationships: { peer: 999, ghost: 1, other: 'high' },
      clues: [{ clueId: 'clue-a', status: 'confirmed' }, { clueId: 'clue-a', status: 'open' }, { clueId: 'ghost', status: 'open' }, { clueId: 'clue-a', status: 'hidden' }],
    };
    expect(codes(pack)).toEqual(expect.arrayContaining([
      'UNKNOWN_VARIABLE_REFERENCE',
      'INITIAL_VALUE_OUT_OF_BOUNDS',
      'INITIAL_TYPE_MISMATCH',
      'UNKNOWN_RELATIONSHIP_REFERENCE',
      'DUPLICATE_INITIAL_CLUE',
      'UNKNOWN_CLUE_REFERENCE',
      'INVALID_CLUE_STATUS',
    ]));
    const shape = badPack();
    shape.initialState = { variables: [], relationships: 'x', clues: {} };
    expect(codes(shape)).toEqual(expect.arrayContaining(['INVALID_INITIAL_STATE']));
    expect(codes({ ...badPack(), initialState: 'oops' })).toContain('INVALID_INITIAL_STATE');
  });

  it('compileContentPack 拒绝非法内容包并携带问题列表', () => {
    const pack = naturalTwoNightPack();
    pack.entryNightId = 'ghost';
    expect(() => compileContentPack(pack)).toThrow(ContentPackValidationError);
    try {
      compileContentPack(pack);
    } catch (error) {
      expect(error).toBeInstanceOf(ContentPackValidationError);
      const validationError = error as ContentPackValidationError;
      expect(validationError.issues.map((issue) => issue.code)).toContain('ENTRY_NIGHT_NOT_FOUND');
      expect(validationError.message).toContain('ENTRY_NIGHT_NOT_FOUND');
    }
  });

  it('compileContentPack 不修改输入并提供稳定可查的索引', () => {
    const pack: ContentPack = { ...naturalTwoNightPack(), endings: [] };
    const before = JSON.stringify(pack);
    const first = compileContentPack(pack);
    const second = compileContentPack(pack);
    expect(JSON.stringify(pack)).toBe(before);
    expect(first).not.toBe(second);
    expect(first.pack).toBe(pack);
    expect(first.nights.get('n1')).toBe(pack.nights[0]);
    expect(first.nights.get('n2')).toBe(pack.nights[1]);
    expect(first.nodes.get('n1')?.get('start')).toBe(pack.nights[0]?.nodes[0]);
    expect(first.nodes.get('n2')?.get('start')).toBe(pack.nights[1]?.nodes[0]);
    expect(first.endingIndex.size).toBe(0);
    expect(first.variables.get('fear')?.initial).toBe(0);
    expect(first.relationships.size).toBe(0);
    expect(first.clues.size).toBe(0);
    expect(first.endings).toEqual([]);
  });
});
