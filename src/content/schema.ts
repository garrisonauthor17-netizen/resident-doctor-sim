import type {
  ClueDefinition,
  ClueStatus,
  EndingKind,
  FactDefinition,
  RelationshipDefinition,
  VariableDefinition,
  VariableValue,
} from '../domain/types';
import type { ClinicalCatalog } from './clinicalSchema';

export type * from './clinicalSchema';

export const CONTENT_SCHEMA_VERSION = 1 as const;

export const CASE_SEVERITIES = ['routine', 'urgent', 'critical'] as const;
export type CaseSeverity = (typeof CASE_SEVERITIES)[number];

export const CASE_RARITIES = ['common', 'uncommon', 'rare'] as const;
export type CaseRarity = (typeof CASE_RARITIES)[number];

export const CASE_DIFFICULTIES = [1, 2, 3, 4, 5] as const;
export type CaseDifficulty = (typeof CASE_DIFFICULTIES)[number];

/**
 * 病例的整体难度层级（D-021）。它是对既有 1–5 数值难度的粗粒度标签，
 * 供内容标注、筛选、调度倍率与后续 UI 使用；不是医学严重度，也不代表
 * 随机惩罚。层级只描述作者给遭遇设计的问题数量、演变与资源约束等，
 * 这些内容由后续内容/医学审校定义，工程不推算、不自动加难。
 */
export const CASE_DIFFICULTY_TIERS = ['standard', 'hard', 'expert'] as const;
export type CaseDifficultyTier = (typeof CASE_DIFFICULTY_TIERS)[number];

/** 数值难度到层级的唯一默认映射；显式 difficultyTier 必须落在此范围内。 */
export const CASE_DIFFICULTY_TIER_BANDS: Readonly<
  Record<CaseDifficultyTier, { readonly min: CaseDifficulty; readonly max: CaseDifficulty }>
> = {
  standard: { min: 1, max: 2 },
  hard: { min: 3, max: 4 },
  expert: { min: 5, max: 5 },
};

/** 仅由旧式数值难度推导层级；用于未写 difficultyTier 的旧内容包。 */
export function deriveCaseDifficultyTier(
  difficulty: CaseDifficulty,
): CaseDifficultyTier {
  if (difficulty >= CASE_DIFFICULTY_TIER_BANDS.expert.min) return 'expert';
  if (difficulty >= CASE_DIFFICULTY_TIER_BANDS.hard.min) return 'hard';
  return 'standard';
}

/** 读取病例的有效层级：显式标注优先，其次才是旧式数值的推导结果。 */
export function getCaseDifficultyTier(definition: {
  difficulty: CaseDifficulty;
  difficultyTier?: CaseDifficultyTier;
}): CaseDifficultyTier {
  return definition.difficultyTier ?? deriveCaseDifficultyTier(definition.difficulty);
}

/** 技术筛选值，不代替医学审校；默认只允许 approved。 */
export const REVIEW_STATUSES = [
  'placeholder',
  'draft',
  'in-review',
  'approved',
] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

/** 病例素材的来源类别；`licensed` / `public-domain` 必须给出可审计的出处。 */
export const CASE_SOURCE_KINDS = ['original', 'licensed', 'public-domain'] as const;
export type CaseSourceKind = (typeof CASE_SOURCE_KINDS)[number];

/**
 * 侧车式来源声明，只用于内容治理；不会进入玩家存档或触发网络访问。
 * 原创病例也必须写明署名与许可，第三方来源不得只填“网上”。
 */
export interface CaseSourceDefinition {
  kind: CaseSourceKind;
  attribution: string;
  license: string;
  /** 原创稿件可省略；licensed / public-domain 必填，指本地来源记录或规范出处。 */
  reference?: string;
  notes?: string;
}

/** 有病例池的夜班，各池合计抽取数的硬边界与默认范围。 */
export const MIN_CASES_PER_POOLED_NIGHT = 2 as const;
export const MAX_CASES_PER_POOLED_NIGHT = 4 as const;
export const DEFAULT_CASE_DRAW = {
  min: MIN_CASES_PER_POOLED_NIGHT,
  max: MAX_CASES_PER_POOLED_NIGHT,
} as const;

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
  | { type: 'fact'; factId: string; value?: boolean }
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
  | { type: 'fact.set'; factId: string; value: boolean }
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
  /**
   * 新增的拍点编排：固定脚本拍点与病例池拍点按顺序执行。
   * 省略时整夜沿用旧版固定节点链；有 beats 时入口固定取 beats[0]。
   */
  beats?: NightBeatDefinition[];
}

export interface CaseDrawRange {
  min: number;
  max: number;
}

export interface CasePoolFilters {
  /** 命中任一标签即可；省略或空数组表示不限标签。 */
  tagsAny?: string[];
  severities?: CaseSeverity[];
  minDifficulty?: CaseDifficulty;
  maxDifficulty?: CaseDifficulty;
  /**
   * D-021：按整体难度层级筛选，命中任一即可；省略或空数组表示不限层级。
   * 与数值 min/max 同时出现时取交集；未标注层级的病例先按默认区间解析。
   */
  difficultyTiers?: CaseDifficultyTier[];
}

/** 固定主线、教学、交接或回退节点；沿本夜 nodes 中的选项链走到 null 后进入下一拍点。 */
export interface ScriptedBeatDefinition {
  id: string;
  kind: 'scripted';
  title?: string;
  entryNodeId: string;
}

/** 一次病例池抽取。count 省略时默认每夜合计 2–4 例；同夜多个池合计也必须是 2–4 例。 */
export interface CasePoolBeatDefinition {
  id: string;
  kind: 'case-pool';
  title?: string;
  /** 病例 nightPhases 包含此值（或病例未限制阶段）才可进入候选。 */
  phase: string;
  count?: CaseDrawRange;
  filters?: CasePoolFilters;
  /** 零候选时的固定回退节点；省略则跳过本拍点，由后续主线拍点兜底。 */
  fallbackNodeId?: string;
}

export type NightBeatDefinition =
  | ScriptedBeatDefinition
  | CasePoolBeatDefinition;

export interface CaseVariantDefinition {
  id: string;
  label?: string;
  /** 同病例内随机变体的相对权重，省略为 1。 */
  weight?: number;
  /** 仅在满足条件时进入该次遭遇的变体候选。 */
  conditions?: Condition;
  entryNodeId: string;
  nodes: EventNode[];
}

/**
 * 可复用的病例模板：内容 Worker 以纯数据/TS 模块扩展，不需要改调度引擎。
 * 每个病例自带若干变体（节点子图）；真实病例来源与审校由内容/医学审校流程负责。
 */
export interface CaseDefinition {
  id: string;
  title: string;
  summary?: string;
  tags: string[];
  severity: CaseSeverity;
  rarity: CaseRarity;
  difficulty: CaseDifficulty;
  /**
   * D-021 可选的整体难度层级。省略时由 difficulty 按默认区间推导，旧内容包
   * 无需迁移。显式值必须与 difficulty 所在区间一致，避免同一病例出现两套
   * 矛盾标签；standard=1–2、hard=3–4、expert=5。
   */
  difficultyTier?: CaseDifficultyTier;
  /** 允许出现的夜班阶段标签；省略表示不限阶段。 */
  nightPhases?: string[];
  /** 基础抽取权重，必须大于 0；组合权重由 scheduler.weights 调制。 */
  weight: number;
  /** 遭遇后接下来多少个夜班内不可再次出现；0 表示下一夜即可再次出现（同夜仍不重复）。 */
  cooldownNights: number;
  /** 互斥病例 id，调度时对称执行：任一已入选，另一方本夜不可入选。 */
  excludes?: string[];
  /** 这些事实全部为 true 才可进入候选。 */
  requiresFacts?: string[];
  /** 可选的通用条件，用于跨夜变量、线索等更细的准入门槛。 */
  conditions?: Condition;
  /** 技术审校门槛；运行时仅抽取 allowedReviewStatuses 内的病例。 */
  reviewStatus: ReviewStatus;
  /** 来源与许可声明；`reviewStatus` 只是技术门槛，不代替真实审校。 */
  source: CaseSourceDefinition;
  /**
   * 可选：绑定到同一内容包 clinical.clinicalCases 里的临床模拟病例。
   * 病例池仍按既有规则抽取；绑定只建立数据引用，不自动推进临床时钟。
   */
  clinicalCaseId?: string;
  variants: CaseVariantDefinition[];
}

export interface SchedulerWeights {
  /** 严重度倍率；未列出的取值倍率为 1。 */
  severity?: Partial<Record<CaseSeverity, number>>;
  /** 稀有度倍率；未列出的取值倍率为 1。 */
  rarity?: Partial<Record<CaseRarity, number>>;
  /** 难度 1–5 的倍率，键为字符串 "1"…"5"；未列出的难度倍率为 1。 */
  difficulty?: Partial<Record<'1' | '2' | '3' | '4' | '5', number>>;
  /**
   * D-021 整体难度层级倍率；未列出的层级倍率为 1。与 difficulty 数值倍率
   * 同时存在时分别相乘（不是二选一）；任一因子为 0 即不参与抽取。
   */
  difficultyTier?: Partial<Record<CaseDifficultyTier, number>>;
}

export interface SchedulerDefinition {
  /** 未显式传入 seed 时 createRun 使用的无符号 32 位种子。 */
  defaultSeed?: number;
  /** 可抽取的审校状态；省略为 ['approved']。 */
  allowedReviewStatuses?: ReviewStatus[];
  weights?: SchedulerWeights;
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
  facts?: FactDefinition[];
  /** 随机病例库；可被任意 night 的 case-pool 拍点引用。 */
  cases?: CaseDefinition[];
  /** 可选：科室、会诊、转诊与诊断模拟内容；不提供时保持纯事件节点游戏。 */
  clinical?: ClinicalCatalog;
  scheduler?: SchedulerDefinition;
  initialState?: InitialStateDefinition;
  nights: NightDefinition[];
  endings: EndingDefinition[];
}
