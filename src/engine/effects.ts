import type { CompiledContentPack } from '../content/compile';
import type { Effect } from '../content/schema';
import { clonePersistent, type PersistentState } from '../domain/state';
import type {
  NumberVariableDefinition,
  VariableDefinition,
  VariableValue,
} from '../domain/types';
import { GameRuleError } from './errors';

function hasOwn(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function clamp(value: number, min?: number, max?: number): number {
  let result = value;
  if (min !== undefined && result < min) result = min;
  if (max !== undefined && result > max) result = max;
  return result;
}

function clampWithDefinition(
  value: number,
  definition: NumberVariableDefinition,
): number {
  return clamp(value, definition.min, definition.max);
}

function assertFiniteNumber(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new GameRuleError(
      'EFFECT_TYPE_MISMATCH',
      `${label} 必须是有限数值。`,
    );
  }
}

function assertValueKind(
  definition: VariableDefinition,
  value: unknown,
): asserts value is VariableValue {
  const valid =
    (definition.kind === 'number' &&
      typeof value === 'number' &&
      Number.isFinite(value)) ||
    (definition.kind === 'boolean' && typeof value === 'boolean') ||
    (definition.kind === 'string' && typeof value === 'string');
  if (!valid) {
    throw new GameRuleError(
      'EFFECT_TYPE_MISMATCH',
      `变量 "${definition.id}" 需要 ${definition.kind} 类型的值。`,
    );
  }
}

/**
 * 顺序结算效果并返回新的 PersistentState，不修改入参。
 * - 数值按定义边界截断（clamp）。
 * - clue.discover 幂等：已发现时保留原发现夜与状态，可刷新备注。
 * - clue.update 要求线索已发现，否则抛 CLUE_NOT_DISCOVERED。
 */
export function applyEffects(
  persistent: PersistentState,
  effects: readonly Effect[],
  compiled: CompiledContentPack,
  nightNumber: number,
): PersistentState {
  const next = clonePersistent(persistent);

  for (const effect of effects) {
    switch (effect.type) {
      case 'variable.set': {
        const definition = compiled.variables.get(effect.variableId);
        if (!definition) {
          throw new GameRuleError(
            'UNKNOWN_VARIABLE',
            `未知变量 "${effect.variableId}"。`,
          );
        }
        assertValueKind(definition, effect.value);
        if (definition.kind === 'number' && typeof effect.value === 'number') {
          next.variables[definition.id] = clampWithDefinition(
            effect.value,
            definition,
          );
        } else {
          next.variables[definition.id] = effect.value;
        }
        break;
      }
      case 'variable.add': {
        const definition = compiled.variables.get(effect.variableId);
        if (!definition) {
          throw new GameRuleError(
            'UNKNOWN_VARIABLE',
            `未知变量 "${effect.variableId}"。`,
          );
        }
        if (definition.kind !== 'number') {
          throw new GameRuleError(
            'EFFECT_TYPE_MISMATCH',
            `variable.add 只能作用于 number 变量 "${definition.id}"。`,
          );
        }
        assertFiniteNumber(effect.amount, 'variable.add.amount');
        const current = next.variables[definition.id];
        if (typeof current !== 'number' || !Number.isFinite(current)) {
          throw new GameRuleError(
            'EFFECT_TYPE_MISMATCH',
            `变量 "${definition.id}" 当前不是有限数值。`,
          );
        }
        next.variables[definition.id] = clampWithDefinition(
          current + effect.amount,
          definition,
        );
        break;
      }
      case 'relationship.add': {
        const definition = compiled.relationships.get(effect.relationshipId);
        if (!definition) {
          throw new GameRuleError(
            'UNKNOWN_RELATIONSHIP',
            `未知关系 "${effect.relationshipId}"。`,
          );
        }
        assertFiniteNumber(effect.amount, 'relationship.add.amount');
        const current = next.relationships[definition.id];
        if (typeof current !== 'number' || !Number.isFinite(current)) {
          throw new GameRuleError(
            'EFFECT_TYPE_MISMATCH',
            `关系 "${definition.id}" 当前不是有限数值。`,
          );
        }
        next.relationships[definition.id] = clamp(
          current + effect.amount,
          definition.min,
          definition.max,
        );
        break;
      }
      case 'fact.set': {
        if (!compiled.facts.has(effect.factId)) {
          throw new GameRuleError(
            'UNKNOWN_FACT',
            `未知事实 "${effect.factId}"。`,
          );
        }
        const factValue: unknown = effect.value;
        if (typeof factValue !== 'boolean') {
          throw new GameRuleError(
            'EFFECT_TYPE_MISMATCH',
            `事实 "${effect.factId}" 需要布尔值。`,
          );
        }
        if (next.facts === undefined) next.facts = {};
        next.facts[effect.factId] = factValue;
        break;
      }
      case 'clue.discover': {
        if (!compiled.clues.has(effect.clueId)) {
          throw new GameRuleError(
            'UNKNOWN_CLUE',
            `未知线索 "${effect.clueId}"。`,
          );
        }
        const existing = hasOwn(next.clues, effect.clueId)
          ? next.clues[effect.clueId]
          : undefined;
        if (existing) {
          if (effect.note !== undefined) existing.note = effect.note;
          existing.updatedOnNight = nightNumber;
        } else {
          next.clues[effect.clueId] = {
            clueId: effect.clueId,
            status: 'open',
            discoveredOnNight: nightNumber,
            updatedOnNight: nightNumber,
            ...(effect.note !== undefined ? { note: effect.note } : {}),
          };
        }
        break;
      }
      case 'clue.update': {
        if (!compiled.clues.has(effect.clueId)) {
          throw new GameRuleError(
            'UNKNOWN_CLUE',
            `未知线索 "${effect.clueId}"。`,
          );
        }
        const existing = hasOwn(next.clues, effect.clueId)
          ? next.clues[effect.clueId]
          : undefined;
        if (!existing) {
          throw new GameRuleError(
            'CLUE_NOT_DISCOVERED',
            `线索 "${effect.clueId}" 尚未发现，不能更新。`,
          );
        }
        existing.status = effect.status;
        if (effect.note !== undefined) existing.note = effect.note;
        existing.updatedOnNight = nightNumber;
        break;
      }
      default:
        throw new GameRuleError('UNKNOWN_EFFECT', '未知的效果类型。');
    }
  }

  return next;
}
