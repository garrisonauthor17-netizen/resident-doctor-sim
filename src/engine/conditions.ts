import type { CompiledContentPack } from '../content/compile';
import type {
  ComparisonOperator,
  Condition,
  ValueReference,
} from '../content/schema';
import type { GameState } from '../domain/state';
import type { VariableValue } from '../domain/types';
import { GameRuleError } from './errors';

function hasOwn(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

/**
 * 解析值引用。状态缺少已声明变量/关系时视为损坏状态，抛出 GameRuleError。
 */
export function resolveValueReference(
  state: GameState,
  reference: ValueReference,
  compiled: CompiledContentPack,
): VariableValue {
  switch (reference.kind) {
    case 'variable': {
      const definition = compiled.variables.get(reference.id);
      if (!definition) {
        throw new GameRuleError(
          'UNKNOWN_VARIABLE',
          `未知变量 "${reference.id}"。`,
        );
      }
      if (!hasOwn(state.persistent.variables, reference.id)) {
        throw new GameRuleError(
          'INVALID_STATE',
          `状态缺少变量 "${reference.id}"。`,
        );
      }
      const value = state.persistent.variables[reference.id];
      if (
        value === undefined ||
        (definition.kind === 'number' && typeof value !== 'number') ||
        (definition.kind === 'boolean' && typeof value !== 'boolean') ||
        (definition.kind === 'string' && typeof value !== 'string')
      ) {
        throw new GameRuleError(
          'INVALID_STATE',
          `变量 "${reference.id}" 的值类型应为 ${definition.kind}。`,
        );
      }
      return value;
    }
    case 'relationship': {
      if (!compiled.relationships.has(reference.id)) {
        throw new GameRuleError(
          'UNKNOWN_RELATIONSHIP',
          `未知关系 "${reference.id}"。`,
        );
      }
      if (!hasOwn(state.persistent.relationships, reference.id)) {
        throw new GameRuleError(
          'INVALID_STATE',
          `状态缺少关系 "${reference.id}"。`,
        );
      }
      const value = state.persistent.relationships[reference.id];
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new GameRuleError(
          'INVALID_STATE',
          `关系 "${reference.id}" 的值必须是有限数值。`,
        );
      }
      return value;
    }
    case 'derived': {
      switch (reference.id) {
        case 'nightNumber':
          // 在夜晚进行中与结算条件中，当前夜 = 已完成夜数 + 1。
          return state.persistent.nightsCompleted + 1;
        case 'nightsCompleted':
          return state.persistent.nightsCompleted;
        case 'loops':
          return state.persistent.loops;
      }
    }
  }
  throw new GameRuleError('INVALID_CONDITION', '非法的值引用。');
}

function compareValues(
  left: VariableValue,
  operator: ComparisonOperator,
  right: VariableValue,
): boolean {
  if (operator === 'eq') return left === right;
  if (operator === 'ne') return left !== right;
  if (typeof left !== typeof right) return false;
  if (typeof left === 'number' && typeof right === 'number') {
    switch (operator) {
      case 'lt':
        return left < right;
      case 'lte':
        return left <= right;
      case 'gt':
        return left > right;
      case 'gte':
        return left >= right;
      default:
        return false;
    }
  }
  if (typeof left === 'string' && typeof right === 'string') {
    switch (operator) {
      case 'lt':
        return left < right;
      case 'lte':
        return left <= right;
      case 'gt':
        return left > right;
      case 'gte':
        return left >= right;
      default:
        return false;
    }
  }
  return false;
}

/**
 * 纯函数条件求值；不抛业务性“条件不满足”异常，只对损坏内容/状态报错。
 */
export function evaluateCondition(
  state: GameState,
  condition: Condition,
  compiled: CompiledContentPack,
): boolean {
  switch (condition.type) {
    case 'all':
      return condition.conditions.every((child) =>
        evaluateCondition(state, child, compiled),
      );
    case 'any':
      return condition.conditions.some((child) =>
        evaluateCondition(state, child, compiled),
      );
    case 'not':
      return !evaluateCondition(state, condition.condition, compiled);
    case 'compare': {
      const left = resolveValueReference(state, condition.left, compiled);
      return compareValues(left, condition.operator, condition.right);
    }
    case 'clue': {
      if (!compiled.clues.has(condition.clueId)) {
        throw new GameRuleError(
          'UNKNOWN_CLUE',
          `未知线索 "${condition.clueId}"。`,
        );
      }
      if (!hasOwn(state.persistent.clues, condition.clueId)) return false;
      const record = state.persistent.clues[condition.clueId];
      if (!record) return false;
      return condition.status === undefined || record.status === condition.status;
    }
    case 'fact': {
      const definition = compiled.facts.get(condition.factId);
      if (!definition) {
        throw new GameRuleError(
          'UNKNOWN_FACT',
          `未知事实 "${String(condition.factId)}"。`,
        );
      }
      const facts = state.persistent.facts;
      const actual =
        facts !== undefined && hasOwn(facts, condition.factId)
          ? facts[condition.factId]
          : (definition.initial ?? false);
      if (typeof actual !== 'boolean') {
        throw new GameRuleError(
          'INVALID_STATE',
          `事实 "${condition.factId}" 的值必须是布尔值。`,
        );
      }
      return actual === (condition.value ?? true);
    }
    default:
      throw new GameRuleError('INVALID_CONDITION', '未知的条件类型。');
  }
}
