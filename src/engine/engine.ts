import type { CompiledContentPack } from '../content/compile';
import type { ChoiceDefinition, EventNode } from '../content/schema';
import {
  SAVE_SCHEMA_VERSION,
  clonePersistent,
  cloneState,
  type ClueRecord,
  type EndingRecord,
  type GameState,
  type NightCompletion,
  type PersistentState,
} from '../domain/state';
import type { VariableValue } from '../domain/types';
import { evaluateCondition } from './conditions';
import { applyEffects } from './effects';
import { GameRuleError } from './errors';

export interface ChoiceAvailability {
  choiceId: string;
  label: string;
  available: boolean;
}

/**
 * 创建一夜新开局。开局固定进入 pack.entryNightId，不读取外部随机数；
 * 后续随机事件可使用存档内持久计数派生，保持测试可复现。
 */
export function createRun(compiled: CompiledContentPack): GameState {
  const variables: Record<string, VariableValue> = {};
  for (const definition of compiled.variables.values()) {
    variables[definition.id] = definition.initial;
  }
  for (const [id, value] of Object.entries(
    compiled.pack.initialState?.variables ?? {},
  )) {
    variables[id] = value;
  }

  const relationships: Record<string, number> = {};
  for (const definition of compiled.relationships.values()) {
    relationships[definition.id] = definition.initial;
  }
  for (const [id, value] of Object.entries(
    compiled.pack.initialState?.relationships ?? {},
  )) {
    relationships[id] = value;
  }

  const clues: Record<string, ClueRecord> = {};
  for (const initial of compiled.pack.initialState?.clues ?? []) {
    clues[initial.clueId] = {
      clueId: initial.clueId,
      status: initial.status,
      discoveredOnNight: 1,
      updatedOnNight: 1,
      ...(initial.note !== undefined ? { note: initial.note } : {}),
    };
  }

  const base: GameState = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    phase: 'open-ended',
    persistent: {
      variables,
      relationships,
      clues,
      nightsCompleted: 0,
      loops: 0,
    },
    night: null,
    endingHistory: [],
    lastCompletion: null,
    pendingNextNightId: null,
  };
  return beginNight(base, compiled, compiled.pack.entryNightId);
}

function beginNight(
  state: GameState,
  compiled: CompiledContentPack,
  nightId: string,
): GameState {
  const definition = compiled.nights.get(nightId);
  if (!definition) {
    throw new GameRuleError('NIGHT_NOT_FOUND', `夜班 "${nightId}" 不存在。`);
  }
  const next = cloneState(state);
  next.phase = 'in-night';
  next.night = {
    nightId,
    nodeId: definition.entryNodeId,
    visitedNodeIds: [definition.entryNodeId],
    decisionsMade: 0,
  };
  next.pendingNextNightId = null;
  return next;
}

export function getCurrentNode(
  state: GameState,
  compiled: CompiledContentPack,
): EventNode | null {
  if (state.phase !== 'in-night' || !state.night) return null;
  const node = compiled.nodes.get(state.night.nightId)?.get(state.night.nodeId);
  if (!node) {
    throw new GameRuleError(
      'NODE_NOT_FOUND',
      `运行态节点 "${state.night.nightId}/${state.night.nodeId}" 不存在。`,
    );
  }
  return node;
}

/**
 * 返回当前节点全部选项及可选性；非 in-night 阶段返回空数组。
 */
export function getChoiceAvailability(
  state: GameState,
  compiled: CompiledContentPack,
): ChoiceAvailability[] {
  if (state.phase !== 'in-night' || !state.night) return [];
  const node = getCurrentNode(state, compiled);
  if (!node) return [];
  return node.choices.map((choice) => ({
    choiceId: choice.id,
    label: choice.label,
    available:
      choice.conditions === undefined ||
      evaluateCondition(state, choice.conditions, compiled),
  }));
}

export function getAvailableChoices(
  state: GameState,
  compiled: CompiledContentPack,
): ChoiceDefinition[] {
  if (state.phase !== 'in-night' || !state.night) return [];
  const node = getCurrentNode(state, compiled);
  if (!node) return [];
  return node.choices.filter(
    (choice) =>
      choice.conditions === undefined ||
      evaluateCondition(state, choice.conditions, compiled),
  );
}

/**
 * 执行一次选择：校验条件 → 结算选项效果 → 跳转节点或结算本夜。
 * 返回新状态；任何失败都抛 GameRuleError 且不修改入参。
 */
export function applyChoice(
  state: GameState,
  compiled: CompiledContentPack,
  choiceId: string,
): GameState {
  if (state.phase !== 'in-night' || !state.night) {
    throw new GameRuleError('NOT_IN_NIGHT', '当前不在夜班事件进行中。');
  }
  const nightDefinition = compiled.nights.get(state.night.nightId);
  if (!nightDefinition) {
    throw new GameRuleError(
      'NIGHT_NOT_FOUND',
      `夜班 "${state.night.nightId}" 不存在。`,
    );
  }
  const node = compiled.nodes
    .get(state.night.nightId)
    ?.get(state.night.nodeId);
  if (!node) {
    throw new GameRuleError(
      'NODE_NOT_FOUND',
      `节点 "${state.night.nodeId}" 不存在。`,
    );
  }
  const choice = node.choices.find((candidate) => candidate.id === choiceId);
  if (!choice) {
    throw new GameRuleError(
      'CHOICE_NOT_FOUND',
      `当前节点不存在选项 "${choiceId}"。`,
    );
  }
  if (
    choice.conditions !== undefined &&
    !evaluateCondition(state, choice.conditions, compiled)
  ) {
    throw new GameRuleError('CHOICE_LOCKED', `选项 "${choiceId}" 的条件未满足。`);
  }

  const next = cloneState(state);
  const activeRuntime = next.night;
  if (!activeRuntime) {
    throw new GameRuleError('INVALID_STATE', '夜班运行态缺失。');
  }
  const currentNightNumber = next.persistent.nightsCompleted + 1;
  next.persistent = applyEffects(
    next.persistent,
    choice.outcome.effects ?? [],
    compiled,
    currentNightNumber,
  );
  activeRuntime.decisionsMade += 1;

  const targetNodeId = choice.outcome.nextNodeId;
  if (targetNodeId === null) {
    return finishNight(next, compiled);
  }
  if (!compiled.nodes.get(activeRuntime.nightId)?.has(targetNodeId)) {
    throw new GameRuleError(
      'NODE_NOT_FOUND',
      `目标节点 "${activeRuntime.nightId}/${targetNodeId}" 不存在。`,
    );
  }
  activeRuntime.nodeId = targetNodeId;
  activeRuntime.visitedNodeIds.push(targetNodeId);
  return next;
}

function finishNight(
  state: GameState,
  compiled: CompiledContentPack,
): GameState {
  const runtime = state.night;
  if (!runtime) {
    throw new GameRuleError('INVALID_STATE', '夜班运行态缺失，无法结算。');
  }
  const nightDefinition = compiled.nights.get(runtime.nightId);
  if (!nightDefinition) {
    throw new GameRuleError(
      'NIGHT_NOT_FOUND',
      `夜班 "${runtime.nightId}" 不存在。`,
    );
  }

  const nightNumber = state.persistent.nightsCompleted + 1;
  const occurrences = new Map<string, number>();
  for (const record of state.endingHistory) {
    occurrences.set(record.endingId, (occurrences.get(record.endingId) ?? 0) + 1);
  }

  // compiled.endings 已按 priority 降序、同优先级按声明顺序排列。
  const matched = compiled.endings.filter((ending) => {
    if (ending.nightId !== undefined && ending.nightId !== runtime.nightId) {
      return false;
    }
    if (
      ending.maxOccurrences !== undefined &&
      (occurrences.get(ending.id) ?? 0) >= ending.maxOccurrences
    ) {
      return false;
    }
    return evaluateCondition(state, ending.conditions, compiled);
  });
  const chosen = matched[0] ?? null;
  const matchedEndingIds = matched.map((ending) => ending.id);

  let persistent: PersistentState = state.persistent;
  if (chosen?.effects && chosen.effects.length > 0) {
    persistent = applyEffects(persistent, chosen.effects, compiled, nightNumber);
  } else {
    persistent = clonePersistent(persistent);
  }
  persistent.nightsCompleted += 1;
  if (chosen?.kind === 'cycle') persistent.loops += 1;

  let endingHistory = state.endingHistory;
  if (chosen) {
    const record: EndingRecord = {
      endingId: chosen.id,
      kind: chosen.kind,
      nightId: runtime.nightId,
      nightNumber,
      loopNumber: persistent.loops,
      matchedEndingIds,
    };
    endingHistory = [...state.endingHistory, record];
  }

  const nextNightId: string | null =
    chosen?.kind === 'final'
      ? null
      : chosen?.kind === 'open'
        ? (chosen.nextNightId ??
          nightDefinition.nextNightId ??
          compiled.pack.defaultNextNightId ??
          null)
        : chosen?.kind === 'cycle'
          ? (chosen.nextNightId ?? null)
          : (nightDefinition.nextNightId ??
            compiled.pack.defaultNextNightId ??
            null);

  const lastCompletion: NightCompletion = {
    nightId: runtime.nightId,
    nightNumber,
    endingId: chosen?.id ?? null,
    kind: chosen?.kind ?? null,
    matchedEndingIds,
    nextNightId,
  };

  const nextState: GameState = {
    ...state,
    phase: 'open-ended',
    persistent,
    night: null,
    endingHistory,
    lastCompletion,
    pendingNextNightId: null,
  };

  if (chosen?.kind === 'final') {
    nextState.phase = 'concluded';
    return nextState;
  }
  if (chosen?.kind === 'open') {
    nextState.phase = 'open-ended';
    nextState.pendingNextNightId = nextNightId;
    return nextState;
  }
  if (nextNightId !== null) {
    // 包括 cycle 自动回环，以及自然结束且有下一夜的连续流程。
    return beginNight(nextState, compiled, nextNightId);
  }
  // 未命中任何结局、也没有下一夜：不硬造“最终结局”，进入开放停顿。
  nextState.phase = 'open-ended';
  return nextState;
}

/**
 * 从 open-ended 状态主动继续到结局/夜晚声明的下一夜。
 * 没有待续夜班或阶段不符时抛 GameRuleError。
 */
export function continueFromOpenEnding(
  state: GameState,
  compiled: CompiledContentPack,
): GameState {
  if (state.phase !== 'open-ended') {
    throw new GameRuleError('NOT_OPEN_ENDED', '只有 open-ended 状态可以续夜。');
  }
  if (state.pendingNextNightId === null) {
    throw new GameRuleError('NO_PENDING_NIGHT', '当前开放停顿没有可继续的下一夜。');
  }
  return beginNight(state, compiled, state.pendingNextNightId);
}

/** 给 HUD 使用的展示夜序：进行中显示当前夜，停顿/收束显示最后完成的夜数。 */
export function getDisplayNightNumber(state: GameState): number {
  return state.phase === 'in-night'
    ? state.persistent.nightsCompleted + 1
    : state.persistent.nightsCompleted;
}
