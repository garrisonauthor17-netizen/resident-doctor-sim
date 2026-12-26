/**
 * 领域层共享的基础类型。这里不放剧情文本，也不做医学判断。
 */

export type VariableValue = number | boolean | string;

export type RunPhase = 'in-night' | 'open-ended' | 'concluded';
export const RUN_PHASES: readonly RunPhase[] = [
  'in-night',
  'open-ended',
  'concluded',
];

export type EndingKind = 'final' | 'open' | 'cycle';
export const ENDING_KINDS: readonly EndingKind[] = ['final', 'open', 'cycle'];

export type ClueStatus = 'open' | 'confirmed' | 'dismissed';
export const CLUE_STATUSES: readonly ClueStatus[] = [
  'open',
  'confirmed',
  'dismissed',
];

export interface NumberVariableDefinition {
  id: string;
  label: string;
  description?: string;
  kind: 'number';
  initial: number;
  min?: number;
  max?: number;
}

export interface BooleanVariableDefinition {
  id: string;
  label: string;
  description?: string;
  kind: 'boolean';
  initial: boolean;
}

export interface StringVariableDefinition {
  id: string;
  label: string;
  description?: string;
  kind: 'string';
  initial: string;
}

export type VariableDefinition =
  | NumberVariableDefinition
  | BooleanVariableDefinition
  | StringVariableDefinition;

export interface RelationshipDefinition {
  id: string;
  label: string;
  description?: string;
  initial: number;
  min?: number;
  max?: number;
}

export interface ClueDefinition {
  id: string;
  label: string;
  description?: string;
}

export interface FactDefinition {
  id: string;
  label: string;
  description?: string;
  /** 初始真值，省略为 false。事实跨夜保存在 persistent.facts。 */
  initial?: boolean;
}

/**
 * 引擎保留的核心变量。内容包不能重新声明这些 ID，但可通过
 * initialState.variables 覆盖初始值；所有数值写入都会按边界截断。
 */
export const CORE_VARIABLES: readonly VariableDefinition[] = [
  {
    id: 'reputation',
    label: '声誉',
    description: '医院内部对住院医师的评价（占位默认值，内容包可覆盖初始值）。',
    kind: 'number',
    initial: 50,
    min: 0,
    max: 100,
  },
  {
    id: 'fear',
    label: '恐惧',
    description: '主角当前承受的恐惧压力（占位默认值）。',
    kind: 'number',
    initial: 0,
    min: 0,
    max: 100,
  },
  {
    id: 'fatigue',
    label: '疲劳',
    description: '跨夜累积的疲劳压力（占位默认值）。',
    kind: 'number',
    initial: 0,
    min: 0,
    max: 100,
  },
];

export const CORE_VARIABLE_IDS: ReadonlySet<string> = new Set(
  CORE_VARIABLES.map((definition) => definition.id),
);
