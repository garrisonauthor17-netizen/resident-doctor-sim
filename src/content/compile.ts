import {
  CORE_VARIABLES,
  type ClueDefinition,
  type FactDefinition,
  type RelationshipDefinition,
  type VariableDefinition,
} from '../domain/types';
import type {
  CaseDefinition,
  ContentPack,
  EndingDefinition,
  EventNode,
  NightDefinition,
} from './schema';
import type { ClinicalCatalog } from './clinicalSchema';
import {
  validateContentPack,
  type ValidationIssue,
} from './validate';

export class ContentPackValidationError extends Error {
  readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[]) {
    const errors = issues.filter((issue) => issue.severity === 'error');
    super(
      `内容包校验失败（${errors.length} 个错误）：` +
        errors
          .slice(0, 5)
          .map((issue) => `${issue.path} [${issue.code}] ${issue.message}`)
          .join('；'),
    );
    this.name = 'ContentPackValidationError';
    this.issues = issues;
  }
}

/**
 * 通过校验后的只读索引。引擎每次运行只读它，不修改内容包。
 */
export interface CompiledContentPack {
  readonly pack: ContentPack;
  readonly nights: ReadonlyMap<string, NightDefinition>;
  /** nightId -> (nodeId -> EventNode) */
  readonly nodes: ReadonlyMap<string, ReadonlyMap<string, EventNode>>;
  readonly endings: readonly EndingDefinition[];
  /** endingId -> 结局定义（不表示优先级顺序；优先级顺序看 endings）。 */
  readonly endingIndex: ReadonlyMap<string, EndingDefinition>;
  /** 核心变量 + 内容包额外变量。 */
  readonly variables: ReadonlyMap<string, VariableDefinition>;
  readonly relationships: ReadonlyMap<string, RelationshipDefinition>;
  readonly clues: ReadonlyMap<string, ClueDefinition>;
  readonly facts: ReadonlyMap<string, FactDefinition>;
  /** caseId -> 病例模板（含全部随机变体）。 */
  readonly cases: ReadonlyMap<string, CaseDefinition>;
  /** 可选：经过结构校验的临床目录；旧内容包保持 undefined。 */
  readonly clinical?: ClinicalCatalog;
}

/**
 * 校验并编译内容包。任何 error 都会抛出 ContentPackValidationError，
 * 避免把坏引用带入运行态或存档。
 */
export function compileContentPack(pack: ContentPack): CompiledContentPack {
  const result = validateContentPack(pack);
  if (!result.valid) {
    throw new ContentPackValidationError(result.issues);
  }

  const variables = new Map<string, VariableDefinition>();
  for (const definition of CORE_VARIABLES) {
    variables.set(definition.id, definition);
  }
  for (const definition of pack.variables ?? []) {
    variables.set(definition.id, definition);
  }

  const relationships = new Map<string, RelationshipDefinition>();
  for (const definition of pack.relationships ?? []) {
    relationships.set(definition.id, definition);
  }

  const clues = new Map<string, ClueDefinition>();
  for (const definition of pack.clues ?? []) {
    clues.set(definition.id, definition);
  }

  const facts = new Map<string, FactDefinition>();
  for (const definition of pack.facts ?? []) {
    facts.set(definition.id, definition);
  }

  const cases = new Map<string, CaseDefinition>();
  for (const definition of pack.cases ?? []) {
    cases.set(definition.id, definition);
  }

  const nights = new Map<string, NightDefinition>();
  const nodes = new Map<string, ReadonlyMap<string, EventNode>>();
  for (const night of pack.nights) {
    nights.set(night.id, night);
    const nodeIndex = new Map<string, EventNode>();
    for (const node of night.nodes) {
      nodeIndex.set(node.id, node);
    }
    nodes.set(night.id, nodeIndex);
  }

  const endings = [...pack.endings].sort((left, right) => {
    const priority =
      (right.priority ?? 0) - (left.priority ?? 0) ||
      (pack.endings.indexOf(left) - pack.endings.indexOf(right));
    return priority;
  });
  const endingIndex = new Map<string, EndingDefinition>();
  for (const ending of endings) endingIndex.set(ending.id, ending);

  return {
    pack,
    nights,
    nodes,
    endings,
    endingIndex,
    variables,
    relationships,
    clues,
    facts,
    cases,
    ...(pack.clinical !== undefined ? { clinical: pack.clinical } : {}),
  };
}
