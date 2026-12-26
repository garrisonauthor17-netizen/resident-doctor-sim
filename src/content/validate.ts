import {
  CLUE_STATUSES,
  CORE_VARIABLES,
  ENDING_KINDS,
} from '../domain/types';
import {
  CASE_DIFFICULTIES,
  CASE_DIFFICULTY_TIERS,
  CASE_RARITIES,
  CASE_SEVERITIES,
  CASE_SOURCE_KINDS,
  COMPARISON_OPERATORS,
  CONTENT_SCHEMA_VERSION,
  deriveCaseDifficultyTier,
  DEFAULT_CASE_DRAW,
  DERIVED_VALUE_IDS,
  MAX_CASES_PER_POOLED_NIGHT,
  MIN_CASES_PER_POOLED_NIGHT,
  REVIEW_STATUSES,
} from './schema';
import { validateClinicalCatalog } from './clinicalValidate';

export type IssueSeverity = 'error' | 'warning';

export interface ValidationIssue {
  severity: IssueSeverity;
  code: string;
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

type ValueType = 'number' | 'boolean' | 'string' | 'unknown';

interface NumericBounds {
  min?: number;
  max?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isIntegerAtLeast(value: unknown, minimum: number): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= minimum
  );
}

function isOneOf<T extends string | number>(
  value: unknown,
  allowed: readonly T[],
): value is T {
  return (allowed as readonly unknown[]).includes(value);
}

function variableTypeOf(kind: unknown): ValueType {
  if (kind === 'number' || kind === 'boolean' || kind === 'string') {
    return kind;
  }
  return 'unknown';
}

function valueMatchesType(value: unknown, type: ValueType): boolean {
  switch (type) {
    case 'number':
      return isFiniteNumber(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'string':
      return typeof value === 'string';
    case 'unknown':
      return false;
  }
}

type AddIssue = (
  code: string,
  path: string,
  message: string,
  severity?: IssueSeverity,
) => void;

/**
 * D-022 科普与复盘的结构校验。只在病例声明 education 时调用；
 * 缺省保持旧内容包/旧夹具兼容，不在这里判断文本的医学正确性。
 */
function validateCaseEducation(value: unknown, path: string, add: AddIssue): void {
  if (!isRecord(value)) {
    add('INVALID_CASE_EDUCATION', path, 'education 必须是对象。');
    return;
  }
  if (value.title !== undefined && !isNonEmptyString(value.title)) {
    add('INVALID_CASE_EDUCATION', `${path}.title`, 'title 若提供必须是非空字符串。');
  }
  for (const field of ['diagnosis_plain', 'seek_care_now', 'scope_disclaimer'] as const) {
    if (!isNonEmptyString(value[field])) {
      add('INVALID_CASE_EDUCATION', `${path}.${field}`, `${field} 必须是非空字符串。`);
    }
  }
  const validateTextList = (field: string, required: boolean): void => {
    const list = value[field];
    if (list === undefined && !required) return;
    if (!Array.isArray(list) || (required && list.length === 0)) {
      add(
        'INVALID_CASE_EDUCATION',
        `${path}.${field}`,
        `${field} 必须是${required ? '至少一条' : ''}非空文本数组${required ? '' : '（可省略）'}。`,
      );
      return;
    }
    list.forEach((item, index) => {
      if (!isNonEmptyString(item)) {
        add('INVALID_CASE_EDUCATION', `${path}.${field}[${index}]`, `${field} 的每一项都必须是非空字符串。`);
      }
    });
  };
  validateTextList('red_flags', true);
  validateTextList('reasoning', true);
  validateTextList('pitfalls', true);
  validateTextList('curiosities', false);

  const sources = value.source_refs;
  if (!Array.isArray(sources)) {
    add('INVALID_CASE_EDUCATION', `${path}.source_refs`, 'source_refs 必须是来源条目数组。');
  } else {
    const sourceIds = new Set<string>();
    sources.forEach((source, index) => {
      const sourcePath = `${path}.source_refs[${index}]`;
      if (!isRecord(source)) {
        add('INVALID_CASE_EDUCATION', sourcePath, '来源条目必须是对象。');
        return;
      }
      if (!isNonEmptyString(source.id)) {
        add('INVALID_CASE_EDUCATION', `${sourcePath}.id`, '来源 id 必须是非空字符串。');
      } else if (sourceIds.has(source.id)) {
        add('INVALID_CASE_EDUCATION', `${sourcePath}.id`, `来源 id "${source.id}" 在同一段 education 内重复。`);
      } else {
        sourceIds.add(source.id);
      }
      if (!isNonEmptyString(source.citation)) {
        add('INVALID_CASE_EDUCATION', `${sourcePath}.citation`, 'citation 必须是非空字符串。');
      }
      if (source.locator !== undefined && !isNonEmptyString(source.locator)) {
        add('INVALID_CASE_EDUCATION', `${sourcePath}.locator`, 'locator 若提供必须是非空字符串。');
      }
    });
  }
  if (!isOneOf(value.review_status, REVIEW_STATUSES)) {
    add(
      'INVALID_EDUCATION_REVIEW_STATUS',
      `${path}.review_status`,
      `review_status 必须是 ${REVIEW_STATUSES.join(' / ')}。`,
    );
  } else if (value.review_status === 'approved' && Array.isArray(sources) && sources.length === 0) {
    add('EDUCATION_SOURCES_REQUIRED', `${path}.source_refs`, 'review_status=approved 的科普复盘至少需要一条来源。');
  }
}

/**
 * 纯数据校验：返回全部问题，不抛异常，不修改输入。
 * compileContentPack 会将任何 error 聚合为 ContentPackValidationError。
 */
export function validateContentPack(input: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];
  const add = (
    code: string,
    path: string,
    message: string,
    severity: IssueSeverity = 'error',
  ): void => {
    issues.push({ severity, code, path, message });
  };

  if (!isRecord(input)) {
    add('INVALID_PACK', '$', '内容包必须是 JSON 对象。');
    return { valid: false, issues };
  }

  if (input.schemaVersion !== CONTENT_SCHEMA_VERSION) {
    add(
      'UNSUPPORTED_SCHEMA_VERSION',
      'schemaVersion',
      `仅支持内容包 schemaVersion=${CONTENT_SCHEMA_VERSION}。`,
    );
  }
  for (const field of ['id', 'version', 'title'] as const) {
    if (!isNonEmptyString(input[field])) {
      add('INVALID_PACK_METADATA', field, `${field} 必须是非空字符串。`);
    }
  }
  if (input.description !== undefined && typeof input.description !== 'string') {
    add('INVALID_PACK_METADATA', 'description', 'description 必须是字符串。');
  }

  const variableKinds = new Map<string, ValueType>();
  const variableBounds = new Map<string, NumericBounds>();
  const variableIds = new Set<string>();
  for (const definition of CORE_VARIABLES) {
    variableKinds.set(definition.id, variableTypeOf(definition.kind));
    variableIds.add(definition.id);
    if (definition.kind === 'number') {
      variableBounds.set(definition.id, {
        min: definition.min,
        max: definition.max,
      });
    }
  }

  const readBounds = (
    raw: Record<string, unknown>,
    path: string,
  ): NumericBounds => {
    const bounds: NumericBounds = {};
    if (raw.min !== undefined) {
      if (isFiniteNumber(raw.min)) bounds.min = raw.min;
      else add('INVALID_BOUNDS', `${path}.min`, 'min 必须是有限数值。');
    }
    if (raw.max !== undefined) {
      if (isFiniteNumber(raw.max)) bounds.max = raw.max;
      else add('INVALID_BOUNDS', `${path}.max`, 'max 必须是有限数值。');
    }
    if (
      bounds.min !== undefined &&
      bounds.max !== undefined &&
      bounds.min > bounds.max
    ) {
      add('INVALID_BOUNDS', path, 'min 不能大于 max。');
    }
    return bounds;
  };

  if (input.variables !== undefined) {
    if (!Array.isArray(input.variables)) {
      add('INVALID_VARIABLES', 'variables', 'variables 必须是数组。');
    } else {
      input.variables.forEach((raw, index) => {
        const path = `variables[${index}]`;
        if (!isRecord(raw)) {
          add('INVALID_VARIABLE', path, '变量定义必须是对象。');
          return;
        }
        const id = raw.id;
        if (!isNonEmptyString(id)) {
          add('INVALID_VARIABLE', `${path}.id`, '变量 id 必须是非空字符串。');
        } else if (variableIds.has(id)) {
          add(
            'DUPLICATE_VARIABLE_ID',
            `${path}.id`,
            `变量 id "${id}" 与核心变量或先前声明重复。`,
          );
        }

        if (!isNonEmptyString(raw.label)) {
          add('INVALID_VARIABLE', `${path}.label`, 'label 必须是非空字符串。');
        }
        if (raw.description !== undefined && typeof raw.description !== 'string') {
          add('INVALID_VARIABLE', `${path}.description`, 'description 必须是字符串。');
        }

        const type = variableTypeOf(raw.kind);
        if (type === 'unknown') {
          add(
            'INVALID_VARIABLE_KIND',
            `${path}.kind`,
            'kind 必须是 number / boolean / string。',
          );
        }

        if (type === 'number') {
          const bounds = readBounds(raw, path);
          if (!isFiniteNumber(raw.initial)) {
            add(
              'INVALID_INITIAL_VALUE',
              `${path}.initial`,
              'number 变量的 initial 必须是有限数值。',
            );
          } else if (
            (bounds.min !== undefined && raw.initial < bounds.min) ||
            (bounds.max !== undefined && raw.initial > bounds.max)
          ) {
            add(
              'INITIAL_VALUE_OUT_OF_BOUNDS',
              `${path}.initial`,
              'initial 超出变量边界。',
            );
          }
          if (isNonEmptyString(id) && !variableIds.has(id)) {
            variableBounds.set(id, bounds);
          }
        } else if (type === 'boolean' && typeof raw.initial !== 'boolean') {
          add(
            'INVALID_INITIAL_VALUE',
            `${path}.initial`,
            'boolean 变量的 initial 必须是布尔值。',
          );
        } else if (type === 'string' && typeof raw.initial !== 'string') {
          add(
            'INVALID_INITIAL_VALUE',
            `${path}.initial`,
            'string 变量的 initial 必须是字符串。',
          );
        }

        if (isNonEmptyString(id) && !variableIds.has(id) && type !== 'unknown') {
          variableIds.add(id);
          variableKinds.set(id, type);
        }
      });
    }
  }

  const relationshipIds = new Set<string>();
  const relationshipBounds = new Map<string, NumericBounds>();
  if (input.relationships !== undefined) {
    if (!Array.isArray(input.relationships)) {
      add('INVALID_RELATIONSHIPS', 'relationships', 'relationships 必须是数组。');
    } else {
      input.relationships.forEach((raw, index) => {
        const path = `relationships[${index}]`;
        if (!isRecord(raw)) {
          add('INVALID_RELATIONSHIP', path, '关系定义必须是对象。');
          return;
        }
        const id = raw.id;
        if (!isNonEmptyString(id)) {
          add('INVALID_RELATIONSHIP', `${path}.id`, '关系 id 必须是非空字符串。');
        } else if (relationshipIds.has(id)) {
          add(
            'DUPLICATE_RELATIONSHIP_ID',
            `${path}.id`,
            `关系 id "${id}" 重复。`,
          );
        } else {
          relationshipIds.add(id);
        }
        if (!isNonEmptyString(raw.label)) {
          add('INVALID_RELATIONSHIP', `${path}.label`, 'label 必须是非空字符串。');
        }
        if (raw.description !== undefined && typeof raw.description !== 'string') {
          add('INVALID_RELATIONSHIP', `${path}.description`, 'description 必须是字符串。');
        }
        const bounds = readBounds(raw, path);
        if (!isFiniteNumber(raw.initial)) {
          add(
            'INVALID_INITIAL_VALUE',
            `${path}.initial`,
            '关系的 initial 必须是有限数值。',
          );
        } else if (
          (bounds.min !== undefined && raw.initial < bounds.min) ||
          (bounds.max !== undefined && raw.initial > bounds.max)
        ) {
          add(
            'INITIAL_VALUE_OUT_OF_BOUNDS',
            `${path}.initial`,
            'initial 超出关系边界。',
          );
        }
        if (isNonEmptyString(id) && !relationshipBounds.has(id)) {
          relationshipBounds.set(id, bounds);
        }
      });
    }
  }

  const clueIds = new Set<string>();
  if (input.clues !== undefined) {
    if (!Array.isArray(input.clues)) {
      add('INVALID_CLUES', 'clues', 'clues 必须是数组。');
    } else {
      input.clues.forEach((raw, index) => {
        const path = `clues[${index}]`;
        if (!isRecord(raw)) {
          add('INVALID_CLUE', path, '线索定义必须是对象。');
          return;
        }
        if (!isNonEmptyString(raw.id)) {
          add('INVALID_CLUE', `${path}.id`, '线索 id 必须是非空字符串。');
        } else if (clueIds.has(raw.id)) {
          add('DUPLICATE_CLUE_ID', `${path}.id`, `线索 id "${raw.id}" 重复。`);
        } else {
          clueIds.add(raw.id);
        }
        if (!isNonEmptyString(raw.label)) {
          add('INVALID_CLUE', `${path}.label`, 'label 必须是非空字符串。');
        }
        if (raw.description !== undefined && typeof raw.description !== 'string') {
          add('INVALID_CLUE', `${path}.description`, 'description 必须是字符串。');
        }
      });
    }
  }

  const factIds = new Set<string>();
  if (input.facts !== undefined) {
    if (!Array.isArray(input.facts)) {
      add('INVALID_FACTS', 'facts', 'facts 必须是数组。');
    } else {
      input.facts.forEach((raw, index) => {
        const path = `facts[${index}]`;
        if (!isRecord(raw)) {
          add('INVALID_FACT', path, '事实定义必须是对象。');
          return;
        }
        if (!isNonEmptyString(raw.id)) {
          add('INVALID_FACT', `${path}.id`, '事实 id 必须是非空字符串。');
        } else if (factIds.has(raw.id)) {
          add('DUPLICATE_FACT_ID', `${path}.id`, `事实 id "${raw.id}" 重复。`);
        } else {
          factIds.add(raw.id);
        }
        if (!isNonEmptyString(raw.label)) {
          add('INVALID_FACT', `${path}.label`, 'label 必须是非空字符串。');
        }
        if (raw.description !== undefined && typeof raw.description !== 'string') {
          add('INVALID_FACT', `${path}.description`, 'description 必须是字符串。');
        }
        if (raw.initial !== undefined && typeof raw.initial !== 'boolean') {
          add('INVALID_FACT', `${path}.initial`, 'initial 必须是布尔值。');
        }
      });
    }
  }

  const validateReferenceType = (raw: unknown, path: string): ValueType => {
    if (!isRecord(raw)) {
      add('INVALID_VALUE_REFERENCE', path, '值引用必须是对象。');
      return 'unknown';
    }
    if (raw.kind === 'variable') {
      if (!isNonEmptyString(raw.id)) {
        add('INVALID_VALUE_REFERENCE', `${path}.id`, '变量 id 必须是非空字符串。');
        return 'unknown';
      }
      if (!variableKinds.has(raw.id)) {
        add('UNKNOWN_VARIABLE_REFERENCE', `${path}.id`, `未知变量 "${raw.id}"。`);
        return 'unknown';
      }
      return variableKinds.get(raw.id) ?? 'unknown';
    }
    if (raw.kind === 'relationship') {
      if (!isNonEmptyString(raw.id)) {
        add('INVALID_VALUE_REFERENCE', `${path}.id`, '关系 id 必须是非空字符串。');
        return 'unknown';
      }
      if (!relationshipIds.has(raw.id)) {
        add(
          'UNKNOWN_RELATIONSHIP_REFERENCE',
          `${path}.id`,
          `未知关系 "${raw.id}"。`,
        );
        return 'unknown';
      }
      return 'number';
    }
    if (raw.kind === 'derived') {
      if (!isOneOf(raw.id, DERIVED_VALUE_IDS)) {
        add(
          'UNKNOWN_DERIVED_REFERENCE',
          `${path}.id`,
          `derived 仅支持 ${DERIVED_VALUE_IDS.join(' / ')}。`,
        );
        return 'unknown';
      }
      return 'number';
    }
    add(
      'INVALID_VALUE_REFERENCE',
      `${path}.kind`,
      '值引用 kind 必须是 variable / relationship / derived。',
    );
    return 'unknown';
  };

  const validateCondition = (
    raw: unknown,
    path: string,
    depth: number,
  ): void => {
    if (depth > 32) {
      add('CONDITION_TOO_DEEP', path, '条件嵌套深度超过 32 层。');
      return;
    }
    if (!isRecord(raw)) {
      add('INVALID_CONDITION', path, '条件必须是对象。');
      return;
    }
    switch (raw.type) {
      case 'all':
      case 'any': {
        if (!Array.isArray(raw.conditions)) {
          add('INVALID_CONDITION', `${path}.conditions`, 'conditions 必须是数组。');
          return;
        }
        raw.conditions.forEach((child, index) =>
          validateCondition(child, `${path}.conditions[${index}]`, depth + 1),
        );
        return;
      }
      case 'not': {
        validateCondition(raw.condition, `${path}.condition`, depth + 1);
        return;
      }
      case 'compare': {
        const leftType = validateReferenceType(raw.left, `${path}.left`);
        let rightType: ValueType | 'invalid' = 'invalid';
        if (
          typeof raw.right === 'number' &&
          !Number.isFinite(raw.right)
        ) {
          add('INVALID_LITERAL', `${path}.right`, '数值字面量必须是有限数值。');
        } else if (valueMatchesType(raw.right, leftType)) {
          rightType = leftType;
        } else if (
          typeof raw.right === 'boolean' ||
          typeof raw.right === 'string' ||
          isFiniteNumber(raw.right)
        ) {
          rightType = typeof raw.right as 'number' | 'boolean' | 'string';
        } else {
          add(
            'INVALID_LITERAL',
            `${path}.right`,
            'right 必须是有限数值、布尔值或字符串。',
          );
        }
        if (!isOneOf(raw.operator, COMPARISON_OPERATORS)) {
          add(
            'INVALID_COMPARISON_OPERATOR',
            `${path}.operator`,
            `operator 必须是 ${COMPARISON_OPERATORS.join(' / ')}。`,
          );
          return;
        }
        if (
          leftType !== 'unknown' &&
          rightType !== 'invalid' &&
          leftType !== rightType
        ) {
          add(
            'COMPARE_TYPE_MISMATCH',
            path,
            `比较两侧类型不一致：${leftType} 与 ${rightType}。`,
          );
          return;
        }
        if (
          leftType === 'boolean' &&
          raw.operator !== 'eq' &&
          raw.operator !== 'ne'
        ) {
          add(
            'ORDERING_NOT_SUPPORTED',
            `${path}.operator`,
            '布尔值只支持 eq / ne 比较。',
          );
        }
        return;
      }
      case 'clue': {
        if (!isNonEmptyString(raw.clueId) || !clueIds.has(raw.clueId)) {
          add(
            'UNKNOWN_CLUE_REFERENCE',
            `${path}.clueId`,
            `未知线索 "${String(raw.clueId)}"。`,
          );
        }
        if (raw.status !== undefined && !isOneOf(raw.status, CLUE_STATUSES)) {
          add(
            'INVALID_CLUE_STATUS',
            `${path}.status`,
            `status 必须是 ${CLUE_STATUSES.join(' / ')}。`,
          );
        }
        return;
      }
      case 'fact': {
        if (!isNonEmptyString(raw.factId) || !factIds.has(raw.factId)) {
          add(
            'UNKNOWN_FACT_REFERENCE',
            `${path}.factId`,
            `未知事实 "${String(raw.factId)}"。`,
          );
        }
        if (raw.value !== undefined && typeof raw.value !== 'boolean') {
          add('INVALID_CONDITION', `${path}.value`, 'fact 条件的 value 必须是布尔值。');
        }
        return;
      }
      default:
        add(
          'UNKNOWN_CONDITION_TYPE',
          `${path}.type`,
          `未知条件类型 "${String(raw.type)}"。`,
        );
    }
  };

  const validateEffects = (raw: unknown, path: string): void => {
    if (raw === undefined) return;
    if (!Array.isArray(raw)) {
      add('INVALID_EFFECTS', path, 'effects 必须是数组。');
      return;
    }
    raw.forEach((effect, index) => {
      const effectPath = `${path}[${index}]`;
      if (!isRecord(effect)) {
        add('INVALID_EFFECT', effectPath, 'effect 必须是对象。');
        return;
      }
      switch (effect.type) {
        case 'variable.set': {
          if (!isNonEmptyString(effect.variableId) || !variableKinds.has(effect.variableId)) {
            add(
              'UNKNOWN_VARIABLE_REFERENCE',
              `${effectPath}.variableId`,
              `未知变量 "${String(effect.variableId)}"。`,
            );
            return;
          }
          const type = variableKinds.get(effect.variableId) ?? 'unknown';
          if (
            type === 'number' &&
            typeof effect.value === 'number' &&
            !Number.isFinite(effect.value)
          ) {
            add('INVALID_LITERAL', `${effectPath}.value`, '数值必须是有限数值。');
          } else if (!valueMatchesType(effect.value, type)) {
            add(
              'EFFECT_TYPE_MISMATCH',
              `${effectPath}.value`,
              `variable.set 的值类型与变量 "${effect.variableId}"（${type}）不一致。`,
            );
          }
          return;
        }
        case 'variable.add': {
          if (!isNonEmptyString(effect.variableId) || !variableKinds.has(effect.variableId)) {
            add(
              'UNKNOWN_VARIABLE_REFERENCE',
              `${effectPath}.variableId`,
              `未知变量 "${String(effect.variableId)}"。`,
            );
          } else if (variableKinds.get(effect.variableId) !== 'number') {
            add(
              'EFFECT_TYPE_MISMATCH',
              `${effectPath}.variableId`,
              'variable.add 只能作用于 number 变量。',
            );
          }
          if (!isFiniteNumber(effect.amount)) {
            add('INVALID_EFFECT', `${effectPath}.amount`, 'amount 必须是有限数值。');
          }
          return;
        }
        case 'relationship.add': {
          if (!isNonEmptyString(effect.relationshipId) || !relationshipIds.has(effect.relationshipId)) {
            add(
              'UNKNOWN_RELATIONSHIP_REFERENCE',
              `${effectPath}.relationshipId`,
              `未知关系 "${String(effect.relationshipId)}"。`,
            );
          }
          if (!isFiniteNumber(effect.amount)) {
            add('INVALID_EFFECT', `${effectPath}.amount`, 'amount 必须是有限数值。');
          }
          return;
        }
        case 'fact.set': {
          if (!isNonEmptyString(effect.factId) || !factIds.has(effect.factId)) {
            add(
              'UNKNOWN_FACT_REFERENCE',
              `${effectPath}.factId`,
              `未知事实 "${String(effect.factId)}"。`,
            );
          }
          if (typeof effect.value !== 'boolean') {
            add('EFFECT_TYPE_MISMATCH', `${effectPath}.value`, 'fact.set 的 value 必须是布尔值。');
          }
          return;
        }
        case 'clue.discover':
        case 'clue.update': {
          if (!isNonEmptyString(effect.clueId) || !clueIds.has(effect.clueId)) {
            add(
              'UNKNOWN_CLUE_REFERENCE',
              `${effectPath}.clueId`,
              `未知线索 "${String(effect.clueId)}"。`,
            );
          }
          if (effect.type === 'clue.update' && !isOneOf(effect.status, CLUE_STATUSES)) {
            add(
              'INVALID_CLUE_STATUS',
              `${effectPath}.status`,
              `status 必须是 ${CLUE_STATUSES.join(' / ')}。`,
            );
          }
          if (effect.note !== undefined && typeof effect.note !== 'string') {
            add('INVALID_EFFECT', `${effectPath}.note`, 'note 必须是字符串。');
          }
          return;
        }
        default:
          add(
            'UNKNOWN_EFFECT_TYPE',
            `${effectPath}.type`,
            `未知效果类型 "${String(effect.type)}"。`,
          );
      }
    });
  };

  if (input.scheduler !== undefined) {
    if (!isRecord(input.scheduler)) {
      add('INVALID_SCHEDULER', 'scheduler', 'scheduler 必须是对象。');
    } else {
      const scheduler = input.scheduler;
      if (
        scheduler.defaultSeed !== undefined &&
        !(
          isIntegerAtLeast(scheduler.defaultSeed, 0) &&
          scheduler.defaultSeed <= 0xffffffff
        )
      ) {
        add(
          'INVALID_SCHEDULER_SEED',
          'scheduler.defaultSeed',
          'defaultSeed 必须是 0..4294967295 的整数。',
        );
      }
      if (scheduler.allowedReviewStatuses !== undefined) {
        if (
          !Array.isArray(scheduler.allowedReviewStatuses) ||
          scheduler.allowedReviewStatuses.length === 0
        ) {
          add(
            'INVALID_SCHEDULER',
            'scheduler.allowedReviewStatuses',
            'allowedReviewStatuses 必须是非空数组。',
          );
        } else {
          const seen = new Set<string>();
          scheduler.allowedReviewStatuses.forEach((status, index) => {
            const path = `scheduler.allowedReviewStatuses[${index}]`;
            if (!isOneOf(status, REVIEW_STATUSES)) {
              add(
                'INVALID_REVIEW_STATUS',
                path,
                `审校状态必须是 ${REVIEW_STATUSES.join(' / ')}。`,
              );
            } else if (seen.has(status)) {
              add('INVALID_SCHEDULER', path, `审校状态 "${status}" 重复。`);
            } else {
              seen.add(status);
            }
          });
        }
      }
      if (scheduler.weights !== undefined) {
        if (!isRecord(scheduler.weights)) {
          add('INVALID_SCHEDULER_WEIGHT', 'scheduler.weights', 'weights 必须是对象。');
        } else {
          const dimensions: Array<{
            key: 'severity' | 'rarity' | 'difficulty' | 'difficultyTier';
            keys: readonly string[];
          }> = [
            { key: 'severity', keys: CASE_SEVERITIES },
            { key: 'rarity', keys: CASE_RARITIES },
            { key: 'difficulty', keys: CASE_DIFFICULTIES.map(String) },
            { key: 'difficultyTier', keys: CASE_DIFFICULTY_TIERS },
          ];
          for (const dimension of dimensions) {
            const rawWeights = scheduler.weights[dimension.key];
            if (rawWeights === undefined) continue;
            const path = `scheduler.weights.${dimension.key}`;
            if (!isRecord(rawWeights)) {
              add('INVALID_SCHEDULER_WEIGHT', path, `${dimension.key} 倍率必须是对象。`);
              continue;
            }
            for (const [key, weight] of Object.entries(rawWeights)) {
              if (!dimension.keys.includes(key)) {
                add(
                  'INVALID_SCHEDULER_WEIGHT',
                  `${path}.${key}`,
                  `未知 ${dimension.key} 档位 "${key}"。`,
                );
              } else if (!isFiniteNumber(weight) || weight < 0) {
                add(
                  'INVALID_SCHEDULER_WEIGHT',
                  `${path}.${key}`,
                  '权重倍率必须是有限非负数值。',
                );
              }
            }
          }
        }
      }
    }
  }

  const rawCases = Array.isArray(input.cases) ? input.cases : [];
  if (input.cases !== undefined && !Array.isArray(input.cases)) {
    add('INVALID_CASES', 'cases', 'cases 必须是数组。');
  }
  const caseIds = new Set<string>();
  rawCases.forEach((raw, index) => {
    if (!isRecord(raw)) return;
    if (!isNonEmptyString(raw.id)) {
      add('INVALID_CASE', `cases[${index}].id`, '病例 id 必须是非空字符串。');
    } else if (caseIds.has(raw.id)) {
      add('DUPLICATE_CASE_ID', `cases[${index}].id`, `病例 id "${raw.id}" 重复。`);
    } else {
      caseIds.add(raw.id);
    }
  });

  rawCases.forEach((raw, caseIndex) => {
    const casePath = `cases[${caseIndex}]`;
    if (!isRecord(raw)) {
      add('INVALID_CASE', casePath, '病例定义必须是对象。');
      return;
    }
    if (!isNonEmptyString(raw.title)) {
      add('INVALID_CASE', `${casePath}.title`, 'title 必须是非空字符串。');
    }
    if (raw.summary !== undefined && typeof raw.summary !== 'string') {
      add('INVALID_CASE', `${casePath}.summary`, 'summary 必须是字符串。');
    }
    if (!Array.isArray(raw.tags)) {
      add('INVALID_CASE', `${casePath}.tags`, 'tags 必须是字符串数组。');
    } else {
      const seenTags = new Set<string>();
      raw.tags.forEach((tag, tagIndex) => {
        if (!isNonEmptyString(tag)) {
          add('INVALID_CASE', `${casePath}.tags[${tagIndex}]`, '标签必须是非空字符串。');
        } else if (seenTags.has(tag)) {
          add('INVALID_CASE', `${casePath}.tags[${tagIndex}]`, `标签 "${tag}" 重复。`);
        } else {
          seenTags.add(tag);
        }
      });
    }
    if (!isOneOf(raw.severity, CASE_SEVERITIES)) {
      add(
        'INVALID_CASE_SEVERITY',
        `${casePath}.severity`,
        `severity 必须是 ${CASE_SEVERITIES.join(' / ')}。`,
      );
    }
    if (!isOneOf(raw.rarity, CASE_RARITIES)) {
      add(
        'INVALID_CASE_RARITY',
        `${casePath}.rarity`,
        `rarity 必须是 ${CASE_RARITIES.join(' / ')}。`,
      );
    }
    if (!isOneOf(raw.difficulty, CASE_DIFFICULTIES)) {
      add(
        'INVALID_CASE_DIFFICULTY',
        `${casePath}.difficulty`,
        `difficulty 必须是 ${CASE_DIFFICULTIES.join(' / ')} 的整数。`,
      );
    }
    if (raw.difficultyTier !== undefined) {
      if (!isOneOf(raw.difficultyTier, CASE_DIFFICULTY_TIERS)) {
        add(
          'INVALID_CASE_DIFFICULTY_TIER',
          `${casePath}.difficultyTier`,
          `difficultyTier 必须是 ${CASE_DIFFICULTY_TIERS.join(' / ')} 或省略。`,
        );
      } else if (
        isOneOf(raw.difficulty, CASE_DIFFICULTIES) &&
        raw.difficultyTier !== deriveCaseDifficultyTier(raw.difficulty)
      ) {
        add(
          'CASE_DIFFICULTY_TIER_MISMATCH',
          `${casePath}.difficultyTier`,
          `difficultyTier "${raw.difficultyTier}" 与 difficulty ${raw.difficulty} 不一致；` +
            'standard 对应 1–2、hard 对应 3–4、expert 对应 5，或省略该字段按数值推导。',
        );
      }
    }
    if (!isRecord(raw.source)) {
      add('INVALID_CASE_SOURCE', `${casePath}.source`, 'source 必须声明来源类别、署名与许可。');
    } else {
      const source = raw.source;
      if (!isOneOf(source.kind, CASE_SOURCE_KINDS)) {
        add(
          'INVALID_CASE_SOURCE',
          `${casePath}.source.kind`,
          `来源类别必须是 ${CASE_SOURCE_KINDS.join(' / ')}。`,
        );
      }
      if (!isNonEmptyString(source.attribution)) {
        add(
          'INVALID_CASE_SOURCE',
          `${casePath}.source.attribution`,
          '来源署名 attribution 必须是非空字符串。',
        );
      }
      if (!isNonEmptyString(source.license)) {
        add(
          'INVALID_CASE_SOURCE',
          `${casePath}.source.license`,
          '来源许可 license 必须是非空字符串。',
        );
      }
      if (source.reference !== undefined && !isNonEmptyString(source.reference)) {
        add(
          'INVALID_CASE_SOURCE',
          `${casePath}.source.reference`,
          '来源出处 reference 必须是非空字符串或不填写。',
        );
      }
      if (
        source.kind !== 'original' &&
        !isNonEmptyString(source.reference)
      ) {
        add(
          'MISSING_CASE_SOURCE_REFERENCE',
          `${casePath}.source.reference`,
          '第三方或公有领域病例必须提供可审计的 reference。',
        );
      }
      if (source.notes !== undefined && typeof source.notes !== 'string') {
        add('INVALID_CASE_SOURCE', `${casePath}.source.notes`, '来源备注 notes 必须是字符串。');
      }
    }
    if (raw.nightPhases !== undefined) {
      if (!Array.isArray(raw.nightPhases) || raw.nightPhases.length === 0) {
        add('INVALID_CASE_PHASES', `${casePath}.nightPhases`, 'nightPhases 必须是非空字符串数组。');
      } else {
        const seenPhases = new Set<string>();
        raw.nightPhases.forEach((phase, phaseIndex) => {
          if (!isNonEmptyString(phase)) {
            add(
              'INVALID_CASE_PHASES',
              `${casePath}.nightPhases[${phaseIndex}]`,
              '夜班阶段必须是非空字符串。',
            );
          } else if (seenPhases.has(phase)) {
            add(
              'INVALID_CASE_PHASES',
              `${casePath}.nightPhases[${phaseIndex}]`,
              `夜班阶段 "${phase}" 重复。`,
            );
          } else {
            seenPhases.add(phase);
          }
        });
      }
    }
    if (!isFiniteNumber(raw.weight) || raw.weight <= 0) {
      add('INVALID_CASE_WEIGHT', `${casePath}.weight`, 'weight 必须是大于 0 的有限数值。');
    }
    if (!isIntegerAtLeast(raw.cooldownNights, 0)) {
      add(
        'INVALID_CASE_COOLDOWN',
        `${casePath}.cooldownNights`,
        'cooldownNights 必须是大于等于 0 的整数。',
      );
    }
    if (raw.excludes !== undefined) {
      if (!Array.isArray(raw.excludes)) {
        add('INVALID_CASE', `${casePath}.excludes`, 'excludes 必须是病例 id 数组。');
      } else {
        const seen = new Set<string>();
        raw.excludes.forEach((excludedId, index) => {
          const path = `${casePath}.excludes[${index}]`;
          if (!isNonEmptyString(excludedId) || !caseIds.has(excludedId)) {
            add('UNKNOWN_CASE_REFERENCE', path, `互斥病例 "${String(excludedId)}" 不存在。`);
          } else if (excludedId === raw.id) {
            add('CASE_EXCLUDES_SELF', path, '病例不能与自己互斥。');
          } else if (seen.has(excludedId)) {
            add('INVALID_CASE', path, `互斥病例 "${excludedId}" 重复。`);
          } else {
            seen.add(excludedId);
          }
        });
      }
    }
    if (raw.requiresFacts !== undefined) {
      if (!Array.isArray(raw.requiresFacts)) {
        add('INVALID_CASE', `${casePath}.requiresFacts`, 'requiresFacts 必须是事实 id 数组。');
      } else {
        const seen = new Set<string>();
        raw.requiresFacts.forEach((factId, index) => {
          const path = `${casePath}.requiresFacts[${index}]`;
          if (!isNonEmptyString(factId) || !factIds.has(factId)) {
            add('UNKNOWN_FACT_REFERENCE', path, `所需事实 "${String(factId)}" 未声明。`);
          } else if (seen.has(factId)) {
            add('INVALID_CASE', path, `所需事实 "${factId}" 重复。`);
          } else {
            seen.add(factId);
          }
        });
      }
    }
    if (raw.conditions !== undefined) {
      validateCondition(raw.conditions, `${casePath}.conditions`, 0);
    }
    if (!isOneOf(raw.reviewStatus, REVIEW_STATUSES)) {
      add(
        'INVALID_REVIEW_STATUS',
        `${casePath}.reviewStatus`,
        `reviewStatus 必须是 ${REVIEW_STATUSES.join(' / ')}。`,
      );
    }
    if (raw.education !== undefined) {
      validateCaseEducation(raw.education, `${casePath}.education`, add);
    }

    const variants = Array.isArray(raw.variants) ? raw.variants : [];
    if (!Array.isArray(raw.variants) || raw.variants.length === 0) {
      add('EMPTY_CASE_VARIANTS', `${casePath}.variants`, '病例至少需要一个随机变体。');
    }
    const variantIds = new Set<string>();
    variants.forEach((rawVariant, variantIndex) => {
      const variantPath = `${casePath}.variants[${variantIndex}]`;
      if (!isRecord(rawVariant)) {
        add('INVALID_CASE_VARIANT', variantPath, '变体必须是对象。');
        return;
      }
      if (!isNonEmptyString(rawVariant.id)) {
        add('INVALID_CASE_VARIANT', `${variantPath}.id`, '变体 id 必须是非空字符串。');
      } else if (variantIds.has(rawVariant.id)) {
        add(
          'DUPLICATE_CASE_VARIANT_ID',
          `${variantPath}.id`,
          `变体 id "${rawVariant.id}" 在同一病例重复。`,
        );
      } else {
        variantIds.add(rawVariant.id);
      }
      if (rawVariant.label !== undefined && typeof rawVariant.label !== 'string') {
        add('INVALID_CASE_VARIANT', `${variantPath}.label`, 'label 必须是字符串。');
      }
      if (
        rawVariant.weight !== undefined &&
        (!isFiniteNumber(rawVariant.weight) || rawVariant.weight <= 0)
      ) {
        add('INVALID_CASE_WEIGHT', `${variantPath}.weight`, '变体 weight 必须是大于 0 的有限数值。');
      }
      if (rawVariant.conditions !== undefined) {
        validateCondition(rawVariant.conditions, `${variantPath}.conditions`, 0);
      }

      const rawNodes = Array.isArray(rawVariant.nodes) ? rawVariant.nodes : [];
      if (!Array.isArray(rawVariant.nodes) || rawVariant.nodes.length === 0) {
        add('EMPTY_CASE_VARIANT_NODES', `${variantPath}.nodes`, '变体至少需要一个事件节点。');
      }
      const nodeIds = new Set<string>();
      rawNodes.forEach((rawNode, nodeIndex) => {
        if (!isRecord(rawNode)) return;
        if (!isNonEmptyString(rawNode.id)) {
          add(
            'INVALID_CASE_VARIANT_NODE',
            `${variantPath}.nodes[${nodeIndex}].id`,
            '变体节点 id 必须是非空字符串。',
          );
        } else if (nodeIds.has(rawNode.id)) {
          add(
            'DUPLICATE_CASE_VARIANT_NODE_ID',
            `${variantPath}.nodes[${nodeIndex}].id`,
            `节点 id "${rawNode.id}" 在同一变体重复。`,
          );
        } else {
          nodeIds.add(rawNode.id);
        }
      });
      if (
        !isNonEmptyString(rawVariant.entryNodeId) ||
        !nodeIds.has(rawVariant.entryNodeId)
      ) {
        add(
          'ENTRY_CASE_VARIANT_NODE_NOT_FOUND',
          `${variantPath}.entryNodeId`,
          `变体入口节点 "${String(rawVariant.entryNodeId)}" 不存在。`,
        );
      }
      rawNodes.forEach((rawNode, nodeIndex) => {
        const nodePath = `${variantPath}.nodes[${nodeIndex}]`;
        if (!isRecord(rawNode)) {
          add('INVALID_CASE_VARIANT_NODE', nodePath, '变体节点必须是对象。');
          return;
        }
        if (rawNode.title !== undefined && typeof rawNode.title !== 'string') {
          add('INVALID_CASE_VARIANT_NODE', `${nodePath}.title`, 'title 必须是字符串。');
        }
        if (!isNonEmptyString(rawNode.body)) {
          add('INVALID_CASE_VARIANT_NODE', `${nodePath}.body`, 'body 必须是非空字符串。');
        }
        if (!Array.isArray(rawNode.choices) || rawNode.choices.length === 0) {
          add('INVALID_CASE_VARIANT_CHOICES', `${nodePath}.choices`, 'choices 必须是非空数组。');
          return;
        }
        const choiceIds = new Set<string>();
        rawNode.choices.forEach((rawChoice, choiceIndex) => {
          const choicePath = `${nodePath}.choices[${choiceIndex}]`;
          if (!isRecord(rawChoice)) {
            add('INVALID_CASE_VARIANT_CHOICE', choicePath, '选项必须是对象。');
            return;
          }
          if (!isNonEmptyString(rawChoice.id)) {
            add('INVALID_CASE_VARIANT_CHOICE', `${choicePath}.id`, '选项 id 必须是非空字符串。');
          } else if (choiceIds.has(rawChoice.id)) {
            add(
              'DUPLICATE_CASE_VARIANT_CHOICE_ID',
              `${choicePath}.id`,
              `选项 id "${rawChoice.id}" 在同一节点重复。`,
            );
          } else {
            choiceIds.add(rawChoice.id);
          }
          if (!isNonEmptyString(rawChoice.label)) {
            add('INVALID_CASE_VARIANT_CHOICE', `${choicePath}.label`, 'label 必须是非空字符串。');
          }
          if (rawChoice.conditions !== undefined) {
            validateCondition(rawChoice.conditions, `${choicePath}.conditions`, 0);
          }
          if (!isRecord(rawChoice.outcome)) {
            add('INVALID_CASE_VARIANT_OUTCOME', `${choicePath}.outcome`, 'outcome 必须是对象。');
            return;
          }
          const target = rawChoice.outcome.nextNodeId;
          if (target === null) {
            // 合法：该病例本次遭遇结束，回到所属病例池队列。
          } else if (!isNonEmptyString(target) || !nodeIds.has(target)) {
            add(
              'UNKNOWN_CASE_VARIANT_NEXT_NODE',
              `${choicePath}.outcome.nextNodeId`,
              `下一节点 "${String(target)}" 不存在于本变体。`,
            );
          }
          validateEffects(rawChoice.outcome.effects, `${choicePath}.outcome.effects`);
        });
      });
    });
  });

  const nightIds = new Set<string>();
  const nights = Array.isArray(input.nights) ? input.nights : [];
  if (!Array.isArray(input.nights)) {
    add('INVALID_NIGHTS', 'nights', 'nights 必须是数组。');
  } else {
    input.nights.forEach((raw, index) => {
      if (!isRecord(raw)) {
        add('INVALID_NIGHT', `nights[${index}]`, '夜班定义必须是对象。');
        return;
      }
      if (!isNonEmptyString(raw.id)) {
        add('INVALID_NIGHT', `nights[${index}].id`, '夜班 id 必须是非空字符串。');
      } else if (nightIds.has(raw.id)) {
        add('DUPLICATE_NIGHT_ID', `nights[${index}].id`, `夜班 id "${raw.id}" 重复。`);
      } else {
        nightIds.add(raw.id);
      }
    });
  }

  if (
    !isNonEmptyString(input.entryNightId) ||
    !nightIds.has(input.entryNightId)
  ) {
    add(
      'ENTRY_NIGHT_NOT_FOUND',
      'entryNightId',
      `入口夜班 "${String(input.entryNightId)}" 不存在。`,
    );
  }
  if (
    input.defaultNextNightId !== undefined &&
    input.defaultNextNightId !== null &&
    (!isNonEmptyString(input.defaultNextNightId) ||
      !nightIds.has(input.defaultNextNightId))
  ) {
    add(
      'UNKNOWN_DEFAULT_NEXT_NIGHT',
      'defaultNextNightId',
      `默认下一夜 "${String(input.defaultNextNightId)}" 不存在。`,
    );
  }

  nights.forEach((rawNight, nightIndex) => {
    const nightPath = `nights[${nightIndex}]`;
    if (!isRecord(rawNight)) return;
    if (!isNonEmptyString(rawNight.title)) {
      add('INVALID_NIGHT', `${nightPath}.title`, 'title 必须是非空字符串。');
    }
    if (rawNight.order !== undefined && !isFiniteNumber(rawNight.order)) {
      add('INVALID_NIGHT', `${nightPath}.order`, 'order 必须是有限数值。');
    }
    if (
      rawNight.nextNightId !== undefined &&
      rawNight.nextNightId !== null &&
      (!isNonEmptyString(rawNight.nextNightId) ||
        !nightIds.has(rawNight.nextNightId))
    ) {
      add(
        'UNKNOWN_NEXT_NIGHT',
        `${nightPath}.nextNightId`,
        `下一夜 "${String(rawNight.nextNightId)}" 不存在。`,
      );
    }

    const nodes = Array.isArray(rawNight.nodes) ? rawNight.nodes : [];
    if (!Array.isArray(rawNight.nodes)) {
      add('INVALID_NODES', `${nightPath}.nodes`, 'nodes 必须是数组。');
    } else if (rawNight.nodes.length === 0) {
      add('EMPTY_NODES', `${nightPath}.nodes`, '夜班至少需要一个事件节点。');
    }
    const nodeIds = new Set<string>();
    nodes.forEach((rawNode, nodeIndex) => {
      if (!isRecord(rawNode)) {
        add('INVALID_NODE', `${nightPath}.nodes[${nodeIndex}]`, '节点必须是对象。');
        return;
      }
      if (!isNonEmptyString(rawNode.id)) {
        add(
          'INVALID_NODE',
          `${nightPath}.nodes[${nodeIndex}].id`,
          '节点 id 必须是非空字符串。',
        );
      } else if (nodeIds.has(rawNode.id)) {
        add(
          'DUPLICATE_NODE_ID',
          `${nightPath}.nodes[${nodeIndex}].id`,
          `节点 id "${rawNode.id}" 在本夜重复。`,
        );
      } else {
        nodeIds.add(rawNode.id);
      }
    });

    if (
      !isNonEmptyString(rawNight.entryNodeId) ||
      !nodeIds.has(rawNight.entryNodeId)
    ) {
      add(
        'ENTRY_NODE_NOT_FOUND',
        `${nightPath}.entryNodeId`,
        `入口节点 "${String(rawNight.entryNodeId)}" 不存在于本夜。`,
      );
    }

    nodes.forEach((rawNode, nodeIndex) => {
      const nodePath = `${nightPath}.nodes[${nodeIndex}]`;
      if (!isRecord(rawNode)) return;
      if (rawNode.title !== undefined && typeof rawNode.title !== 'string') {
        add('INVALID_NODE', `${nodePath}.title`, 'title 必须是字符串。');
      }
      if (!isNonEmptyString(rawNode.body)) {
        add('INVALID_NODE', `${nodePath}.body`, 'body 必须是非空字符串。');
      }
      if (!Array.isArray(rawNode.choices) || rawNode.choices.length === 0) {
        add('INVALID_CHOICES', `${nodePath}.choices`, 'choices 必须是非空数组。');
        return;
      }
      const choiceIds = new Set<string>();
      rawNode.choices.forEach((rawChoice, choiceIndex) => {
        const choicePath = `${nodePath}.choices[${choiceIndex}]`;
        if (!isRecord(rawChoice)) {
          add('INVALID_CHOICE', choicePath, '选项必须是对象。');
          return;
        }
        if (!isNonEmptyString(rawChoice.id)) {
          add('INVALID_CHOICE', `${choicePath}.id`, '选项 id 必须是非空字符串。');
        } else if (choiceIds.has(rawChoice.id)) {
          add(
            'DUPLICATE_CHOICE_ID',
            `${choicePath}.id`,
            `选项 id "${rawChoice.id}" 在同一节点重复。`,
          );
        } else {
          choiceIds.add(rawChoice.id);
        }
        if (!isNonEmptyString(rawChoice.label)) {
          add('INVALID_CHOICE', `${choicePath}.label`, 'label 必须是非空字符串。');
        }
        if (rawChoice.conditions !== undefined) {
          validateCondition(rawChoice.conditions, `${choicePath}.conditions`, 0);
        }
        if (!isRecord(rawChoice.outcome)) {
          add('INVALID_OUTCOME', `${choicePath}.outcome`, 'outcome 必须是对象。');
          return;
        }
        const target = rawChoice.outcome.nextNodeId;
        if (target === null) {
          // 合法：本夜结算。
        } else if (!isNonEmptyString(target) || !nodeIds.has(target)) {
          add(
            'UNKNOWN_NEXT_NODE',
            `${choicePath}.outcome.nextNodeId`,
            `下一节点 "${String(target)}" 不存在于本夜。`,
          );
        }
        validateEffects(rawChoice.outcome.effects, `${choicePath}.outcome.effects`);
      });
    });

    if (rawNight.beats !== undefined) {
      const beatsPath = `${nightPath}.beats`;
      if (!Array.isArray(rawNight.beats) || rawNight.beats.length === 0) {
        add('INVALID_BEATS', beatsPath, 'beats 必须是非空数组。');
      } else {
        const beatIds = new Set<string>();
        let totalMin = 0;
        let totalMax = 0;
        let countsValid = true;
        rawNight.beats.forEach((rawBeat, beatIndex) => {
          const beatPath = `${beatsPath}[${beatIndex}]`;
          if (!isRecord(rawBeat)) {
            add('INVALID_BEAT', beatPath, '拍点定义必须是对象。');
            countsValid = false;
            return;
          }
          if (!isNonEmptyString(rawBeat.id)) {
            add('INVALID_BEAT', `${beatPath}.id`, '拍点 id 必须是非空字符串。');
          } else if (beatIds.has(rawBeat.id)) {
            add('DUPLICATE_BEAT_ID', `${beatPath}.id`, `拍点 id "${rawBeat.id}" 在本夜重复。`);
          } else {
            beatIds.add(rawBeat.id);
          }
          if (rawBeat.title !== undefined && typeof rawBeat.title !== 'string') {
            add('INVALID_BEAT', `${beatPath}.title`, 'title 必须是字符串。');
          }
          if (rawBeat.kind === 'scripted') {
            if (
              !isNonEmptyString(rawBeat.entryNodeId) ||
              !nodeIds.has(rawBeat.entryNodeId)
            ) {
              add(
                'UNKNOWN_BEAT_ENTRY_NODE',
                `${beatPath}.entryNodeId`,
                `固定拍点入口 "${String(rawBeat.entryNodeId)}" 不存在于本夜节点。`,
              );
            }
            return;
          }
          if (rawBeat.kind !== 'case-pool') {
            add('INVALID_BEAT_KIND', `${beatPath}.kind`, '拍点 kind 必须是 scripted / case-pool。');
            countsValid = false;
            return;
          }
          if (!isNonEmptyString(rawBeat.phase)) {
            add('INVALID_CASE_POOL_BEAT', `${beatPath}.phase`, '病例池必须声明非空的 phase。');
          }
          if (
            rawBeat.fallbackNodeId !== undefined &&
            (!isNonEmptyString(rawBeat.fallbackNodeId) ||
              !nodeIds.has(rawBeat.fallbackNodeId))
          ) {
            add(
              'UNKNOWN_BEAT_FALLBACK_NODE',
              `${beatPath}.fallbackNodeId`,
              `回退节点 "${String(rawBeat.fallbackNodeId)}" 不存在于本夜节点。`,
            );
          }
          if (rawBeat.filters !== undefined) {
            const filtersPath = `${beatPath}.filters`;
            if (!isRecord(rawBeat.filters)) {
              add('INVALID_CASE_POOL_FILTERS', filtersPath, 'filters 必须是对象。');
            } else {
              const filters = rawBeat.filters;
              if (filters.tagsAny !== undefined) {
                if (
                  !Array.isArray(filters.tagsAny) ||
                  filters.tagsAny.some((tag) => !isNonEmptyString(tag))
                ) {
                  add('INVALID_CASE_POOL_FILTERS', `${filtersPath}.tagsAny`, 'tagsAny 必须是非空字符串数组。');
                }
              }
              if (filters.severities !== undefined) {
                if (
                  !Array.isArray(filters.severities) ||
                  filters.severities.some((severity) => !isOneOf(severity, CASE_SEVERITIES))
                ) {
                  add(
                    'INVALID_CASE_POOL_FILTERS',
                    `${filtersPath}.severities`,
                    `severities 只能包含 ${CASE_SEVERITIES.join(' / ')}。`,
                  );
                }
              }
              if (filters.difficultyTiers !== undefined) {
                if (
                  !Array.isArray(filters.difficultyTiers) ||
                  filters.difficultyTiers.some(
                    (tier) => !isOneOf(tier, CASE_DIFFICULTY_TIERS),
                  )
                ) {
                  add(
                    'INVALID_CASE_POOL_FILTERS',
                    `${filtersPath}.difficultyTiers`,
                    `difficultyTiers 只能包含 ${CASE_DIFFICULTY_TIERS.join(' / ')}。`,
                  );
                }
              }
              if (
                filters.minDifficulty !== undefined &&
                !isOneOf(filters.minDifficulty, CASE_DIFFICULTIES)
              ) {
                add('INVALID_CASE_POOL_FILTERS', `${filtersPath}.minDifficulty`, 'minDifficulty 必须是 1–5。');
              }
              if (
                filters.maxDifficulty !== undefined &&
                !isOneOf(filters.maxDifficulty, CASE_DIFFICULTIES)
              ) {
                add('INVALID_CASE_POOL_FILTERS', `${filtersPath}.maxDifficulty`, 'maxDifficulty 必须是 1–5。');
              }
              if (
                isOneOf(filters.minDifficulty, CASE_DIFFICULTIES) &&
                isOneOf(filters.maxDifficulty, CASE_DIFFICULTIES) &&
                filters.minDifficulty > filters.maxDifficulty
              ) {
                add('INVALID_CASE_POOL_FILTERS', `${filtersPath}.minDifficulty`, 'minDifficulty 不能大于 maxDifficulty。');
              }
            }
          }
          let minCount: number = DEFAULT_CASE_DRAW.min;
          let maxCount: number = DEFAULT_CASE_DRAW.max;
          if (rawBeat.count !== undefined) {
            if (!isRecord(rawBeat.count)) {
              add('INVALID_CASE_COUNT', `${beatPath}.count`, 'count 必须是 { min, max } 对象。');
              countsValid = false;
            } else {
              const count = rawBeat.count;
              if (
                !isIntegerAtLeast(count.min, MIN_CASES_PER_POOLED_NIGHT) ||
                !isIntegerAtLeast(count.max, MIN_CASES_PER_POOLED_NIGHT) ||
                count.min > count.max ||
                count.min > MAX_CASES_PER_POOLED_NIGHT ||
                count.max > MAX_CASES_PER_POOLED_NIGHT
              ) {
                add(
                  'INVALID_CASE_COUNT',
                  `${beatPath}.count`,
                  `单池 count 必须是 ${MIN_CASES_PER_POOLED_NIGHT}–${MAX_CASES_PER_POOLED_NIGHT} 的整数，且 min ≤ max。`,
                );
                countsValid = false;
              } else {
                minCount = count.min;
                maxCount = count.max;
              }
            }
          }
          totalMin += minCount;
          totalMax += maxCount;
        });
        if (countsValid) {
          const feasibleMin = Math.max(MIN_CASES_PER_POOLED_NIGHT, totalMin);
          const feasibleMax = Math.min(MAX_CASES_PER_POOLED_NIGHT, totalMax);
          if (feasibleMin > feasibleMax) {
            add(
              'INVALID_NIGHT_CASE_COUNT',
              beatsPath,
              `本夜各病例池的 count 无法合计为 ${MIN_CASES_PER_POOLED_NIGHT}–${MAX_CASES_PER_POOLED_NIGHT} 例。`,
            );
          }
        }
      }
    }
  });

  if (!Array.isArray(input.endings)) {
    add('INVALID_ENDINGS', 'endings', 'endings 必须是数组。');
  } else {
    if (input.endings.length === 0) {
      add(
        'NO_ENDINGS_DECLARED',
        'endings',
        '内容包未声明结局；夜班结束后将走自然续夜或开放停顿。',
        'warning',
      );
    }
    const endingIds = new Set<string>();
    input.endings.forEach((raw, index) => {
      const path = `endings[${index}]`;
      if (!isRecord(raw)) {
        add('INVALID_ENDING', path, '结局定义必须是对象。');
        return;
      }
      if (!isNonEmptyString(raw.id)) {
        add('INVALID_ENDING', `${path}.id`, '结局 id 必须是非空字符串。');
      } else if (endingIds.has(raw.id)) {
        add('DUPLICATE_ENDING_ID', `${path}.id`, `结局 id "${raw.id}" 重复。`);
      } else {
        endingIds.add(raw.id);
      }
      if (!isOneOf(raw.kind, ENDING_KINDS)) {
        add(
          'INVALID_ENDING_KIND',
          `${path}.kind`,
          `kind 必须是 ${ENDING_KINDS.join(' / ')}。`,
        );
      }
      if (!isNonEmptyString(raw.title)) {
        add('INVALID_ENDING', `${path}.title`, 'title 必须是非空字符串。');
      }
      if (raw.summary !== undefined && typeof raw.summary !== 'string') {
        add('INVALID_ENDING', `${path}.summary`, 'summary 必须是字符串。');
      }
      validateCondition(raw.conditions, `${path}.conditions`, 0);
      if (raw.priority !== undefined && !isFiniteNumber(raw.priority)) {
        add('INVALID_ENDING', `${path}.priority`, 'priority 必须是有限数值。');
      }
      if (
        raw.nightId !== undefined &&
        (!isNonEmptyString(raw.nightId) || !nightIds.has(raw.nightId))
      ) {
        add(
          'UNKNOWN_ENDING_NIGHT',
          `${path}.nightId`,
          `nightId "${String(raw.nightId)}" 不存在。`,
        );
      }
      if (
        raw.maxOccurrences !== undefined &&
        !isIntegerAtLeast(raw.maxOccurrences, 1)
      ) {
        add(
          'INVALID_MAX_OCCURRENCES',
          `${path}.maxOccurrences`,
          'maxOccurrences 必须是大于等于 1 的整数。',
        );
      }
      validateEffects(raw.effects, `${path}.effects`);
      if (
        raw.nextNightId !== undefined &&
        raw.nextNightId !== null &&
        (!isNonEmptyString(raw.nextNightId) ||
          !nightIds.has(raw.nextNightId))
      ) {
        add(
          'UNKNOWN_ENDING_NEXT_NIGHT',
          `${path}.nextNightId`,
          `nextNightId "${String(raw.nextNightId)}" 不存在。`,
        );
      }
      if (raw.kind === 'cycle' && !isNonEmptyString(raw.nextNightId)) {
        add(
          'CYCLE_REQUIRES_NEXT_NIGHT',
          `${path}.nextNightId`,
          'cycle 型结局必须指定 nextNightId。',
        );
      }
      if (
        raw.kind === 'final' &&
        raw.nextNightId !== undefined &&
        raw.nextNightId !== null
      ) {
        add(
          'FINAL_FORBIDS_NEXT_NIGHT',
          `${path}.nextNightId`,
          'final 型结局不能指定 nextNightId。',
        );
      }
    });
  }

  if (input.initialState !== undefined) {
    if (!isRecord(input.initialState)) {
      add('INVALID_INITIAL_STATE', 'initialState', 'initialState 必须是对象。');
    } else {
      const initial = input.initialState;
      if (initial.variables !== undefined) {
        if (!isRecord(initial.variables)) {
          add(
            'INVALID_INITIAL_STATE',
            'initialState.variables',
            'initialState.variables 必须是对象。',
          );
        } else {
          for (const [id, value] of Object.entries(initial.variables)) {
            const path = `initialState.variables.${id}`;
            const type = variableKinds.get(id);
            if (!type) {
              add('UNKNOWN_VARIABLE_REFERENCE', path, `未知变量 "${id}"。`);
              continue;
            }
            if (!valueMatchesType(value, type)) {
              add('INITIAL_TYPE_MISMATCH', path, `初始值类型必须是 ${type}。`);
              continue;
            }
            if (type === 'number' && typeof value === 'number') {
              const bounds = variableBounds.get(id);
              if (
                bounds &&
                ((bounds.min !== undefined && value < bounds.min) ||
                  (bounds.max !== undefined && value > bounds.max))
              ) {
                add('INITIAL_VALUE_OUT_OF_BOUNDS', path, '初始值超出变量边界。');
              }
            }
          }
        }
      }
      if (initial.relationships !== undefined) {
        if (!isRecord(initial.relationships)) {
          add(
            'INVALID_INITIAL_STATE',
            'initialState.relationships',
            'initialState.relationships 必须是对象。',
          );
        } else {
          for (const [id, value] of Object.entries(initial.relationships)) {
            const path = `initialState.relationships.${id}`;
            if (!relationshipIds.has(id)) {
              add('UNKNOWN_RELATIONSHIP_REFERENCE', path, `未知关系 "${id}"。`);
              continue;
            }
            if (!isFiniteNumber(value)) {
              add('INITIAL_TYPE_MISMATCH', path, '初始关系值必须是有限数值。');
              continue;
            }
            const bounds = relationshipBounds.get(id);
            if (
              bounds &&
              ((bounds.min !== undefined && value < bounds.min) ||
                (bounds.max !== undefined && value > bounds.max))
            ) {
              add('INITIAL_VALUE_OUT_OF_BOUNDS', path, '初始关系值超出边界。');
            }
          }
        }
      }
      if (initial.clues !== undefined) {
        if (!Array.isArray(initial.clues)) {
          add(
            'INVALID_INITIAL_STATE',
            'initialState.clues',
            'initialState.clues 必须是数组。',
          );
        } else {
          const initialClueIds = new Set<string>();
          initial.clues.forEach((raw, index) => {
            const path = `initialState.clues[${index}]`;
            if (!isRecord(raw)) {
              add('INVALID_INITIAL_STATE', path, '初始线索必须是对象。');
              return;
            }
            if (!isNonEmptyString(raw.clueId) || !clueIds.has(raw.clueId)) {
              add(
                'UNKNOWN_CLUE_REFERENCE',
                `${path}.clueId`,
                `未知线索 "${String(raw.clueId)}"。`,
              );
            } else if (initialClueIds.has(raw.clueId)) {
              add('DUPLICATE_INITIAL_CLUE', path, `初始线索 "${raw.clueId}" 重复。`);
            } else {
              initialClueIds.add(raw.clueId);
            }
            if (!isOneOf(raw.status, CLUE_STATUSES)) {
              add(
                'INVALID_CLUE_STATUS',
                `${path}.status`,
                `status 必须是 ${CLUE_STATUSES.join(' / ')}。`,
              );
            }
            if (raw.note !== undefined && typeof raw.note !== 'string') {
              add('INVALID_INITIAL_STATE', `${path}.note`, 'note 必须是字符串。');
            }
          });
        }
      }
    }
  }

  for (const [caseIndex, raw] of rawCases.entries()) {
    if (!isRecord(raw) || raw.clinicalCaseId === undefined) continue;
    const path = `cases[${caseIndex}].clinicalCaseId`;
    if (!isNonEmptyString(raw.clinicalCaseId)) {
      add('INVALID_CLINICAL_LINK', path, 'clinicalCaseId 必须是非空字符串。');
      continue;
    }
    if (!isRecord(input.clinical)) {
      add('MISSING_CLINICAL_CATALOG', path, '声明 clinicalCaseId 时必须同时提供 clinical。');
      continue;
    }
    const clinicalCases = Array.isArray(input.clinical.clinicalCases) ? input.clinical.clinicalCases : [];
    if (!clinicalCases.some((item) => isRecord(item) && item.id === raw.clinicalCaseId)) {
      add('UNKNOWN_CLINICAL_CASE', path, `临床病例 "${raw.clinicalCaseId}" 未在 clinical 中声明。`);
    }
  }
  if (input.clinical !== undefined) {
    issues.push(...validateClinicalCatalog(input.clinical, 'clinical', nightIds));
  }

  return {
    valid: !issues.some((issue) => issue.severity === 'error'),
    issues,
  };
}
