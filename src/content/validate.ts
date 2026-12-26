import {
  CLUE_STATUSES,
  CORE_VARIABLES,
  ENDING_KINDS,
} from '../domain/types';
import {
  COMPARISON_OPERATORS,
  CONTENT_SCHEMA_VERSION,
  DERIVED_VALUE_IDS,
} from './schema';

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

function isOneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
): value is T {
  return (
    typeof value === 'string' && (allowed as readonly string[]).includes(value)
  );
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

  return {
    valid: !issues.some((issue) => issue.severity === 'error'),
    issues,
  };
}
