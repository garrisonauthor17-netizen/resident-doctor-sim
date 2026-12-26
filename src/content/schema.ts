import type {
  ClueDefinition,
  ClueStatus,
  EndingKind,
  RelationshipDefinition,
  VariableDefinition,
  VariableValue,
} from '../domain/types';

export const CONTENT_SCHEMA_VERSION = 1 as const;

export const DERIVED_VALUE_IDS = [
  'nightNumber',
  'nightsCompleted',
  'loops',
] as const;
export type DerivedValueId = (typeof DERIVED_VALUE_IDS)[number];

export type ValueReference =
  | { kind: 'variable'; id: string }
  | { kind: 'relationship'; id: string }
  | { kind: 'derived'; id: DerivedValueId };

export const COMPARISON_OPERATORS = [
  'eq',
  'ne',
  'lt',
  'lte',
  'gt',
  'gte',
] as const;
export type ComparisonOperator = (typeof COMPARISON_OPERATORS)[number];

/**
 * 可序列化的安全条件表达式。不使用 eval / Function / 字符串脚本。
 * - derived.nightNumber 在夜晚进行中与结算条件时等于 nightsCompleted + 1。
 * - clue 条件不写 status 时，只要求“已发现”，不限制当前状态。
 * - all 为空时恒真，any 为空时恒假。
 */
export type Condition =
  | { type: 'all'; conditions: Condition[] }
  | { type: 'any'; conditions: Condition[] }
  | { type: 'not'; condition: Condition }
  | {
      type: 'compare';
      left: ValueReference;
      operator: ComparisonOperator;
      right: VariableValue;
    }
  | { type: 'clue'; clueId: string; status?: ClueStatus };

/**
 * 原子状态变更。数值写入按定义边界截断。
 * clue.update 只能更新已经发现的线索，否则结算时报错。
 */
export type Effect =
  | { type: 'variable.set'; variableId: string; value: VariableValue }
  | { type: 'variable.add'; variableId: string; amount: number }
  | { type: 'relationship.add'; relationshipId: string; amount: number }
  | { type: 'clue.discover'; clueId: string; note?: string }
  | {
      type: 'clue.update';
      clueId: string;
      status: ClueStatus;
      note?: string;
    };

export interface OutcomeDefinition {
  /** 同一夜班内的下一个事件节点；null 表示本夜结算。 */
  nextNodeId: string | null;
  effects?: Effect[];
}

export interface ChoiceDefinition {
  id: string;
  label: string;
  /** 省略即无条件可选；条件不满足时选项仍可返回给 UI，但引擎拒绝执行。 */
  conditions?: Condition;
  outcome: OutcomeDefinition;
}

export interface EventNode {
  id: string;
  title?: string;
  body: string;
  choices: ChoiceDefinition[];
}

export interface NightDefinition {
  id: string;
  title: string;
  order?: number;
  entryNodeId: string;
  nodes: EventNode[];
  /** 本夜自然结束且未命中结局时的下一夜；省略/null 则进入开放停顿。 */
  nextNightId?: string | null;
}

export interface EndingDefinition {
  id: string;
  kind: EndingKind;
  title: string;
  summary?: string;
  conditions: Condition;
  /** 数值越大越优先；相同优先级按数组声明顺序决定。省略为 0。 */
  priority?: number;
  /** 仅在该夜结算时参与判定；省略表示任何夜班均可判定。 */
  nightId?: string;
  /** 最多命中次数；省略为不限。 */
  maxOccurrences?: number;
  /** 命中后、进入下一阶段前结算一次。 */
  effects?: Effect[];
  /**
   * final 不允许设置非空值。
   * cycle 必填，表示自动回到哪一夜。
   * open 可选，表示显示开放结局后玩家仍可主动继续到哪一夜。
   */
  nextNightId?: string | null;
}

export interface InitialClue {
  clueId: string;
  status: ClueStatus;
  note?: string;
}

export interface InitialStateDefinition {
  /** 覆盖核心变量或内容包变量的初始值；必须符合变量类型与边界。 */
  variables?: Record<string, VariableValue>;
  /** 覆盖已声明关系的初始值。 */
  relationships?: Record<string, number>;
  /** 开局就已知的长期线索。 */
  clues?: InitialClue[];
}

/**
 * 单一内容包是纯 JSON 可序列化数据。后续可并存多个包，但同一存档
 * 只绑定一个 packId + packVersion，运行时不从网络加载内容。
 */
export interface ContentPack {
  schemaVersion: typeof CONTENT_SCHEMA_VERSION;
  id: string;
  version: string;
  title: string;
  description?: string;
  entryNightId: string;
  /** 夜晚未命中结局且自身未指定 nextNightId 时的全局默认下一夜。 */
  defaultNextNightId?: string | null;
  /** 额外变量；id 不得与核心变量或彼此重复。 */
  variables?: VariableDefinition[];
  relationships?: RelationshipDefinition[];
  clues?: ClueDefinition[];
  initialState?: InitialStateDefinition;
  nights: NightDefinition[];
  endings: EndingDefinition[];
}
