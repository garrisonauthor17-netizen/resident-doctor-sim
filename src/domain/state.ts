import type {
  ClueStatus,
  EndingKind,
  RunPhase,
  VariableValue,
} from './types';

export const SAVE_SCHEMA_VERSION = 1 as const;

export interface ClueRecord {
  clueId: string;
  status: ClueStatus;
  discoveredOnNight: number;
  updatedOnNight: number;
  note?: string;
}

/**
 * 跨夜持久状态：夜晚切换只改变 night 运行时，不清空这里的任何字段。
 */
export interface PersistentState {
  variables: Record<string, VariableValue>;
  relationships: Record<string, number>;
  clues: Record<string, ClueRecord>;
  /** 已完整结束的夜班次数（含 final / open / cycle 结束的夜班）。 */
  nightsCompleted: number;
  /** 已触发 cycle 型结局的次数。 */
  loops: number;
}

export interface NightRuntimeState {
  nightId: string;
  nodeId: string;
  visitedNodeIds: string[];
  decisionsMade: number;
}

export interface EndingRecord {
  endingId: string;
  kind: EndingKind;
  nightId: string;
  nightNumber: number;
  /** 本次结算完成后的循环计数；cycle 结束时会包含刚触发的这一次。 */
  loopNumber: number;
  /** 本次结算时所有满足条件的结局，按优先级与声明顺序排列。 */
  matchedEndingIds: string[];
}

export interface NightCompletion {
  nightId: string;
  nightNumber: number;
  endingId: string | null;
  kind: EndingKind | null;
  matchedEndingIds: string[];
  /** 已经自动进入或可供 open-ended 状态继续的下一夜；没有则为 null。 */
  nextNightId: string | null;
}

/**
 * 完整可存档状态。只包含普通对象/数组/基础值，可 JSON 往返。
 * - in-night: night 非空，pendingNextNightId 为 null。
 * - open-ended: night 为 null；pendingNextNightId 非空时可通过 continueFromOpenEnding 继续。
 * - concluded: night 为 null，pendingNextNightId 为 null。
 */
export interface GameState {
  schemaVersion: typeof SAVE_SCHEMA_VERSION;
  phase: RunPhase;
  persistent: PersistentState;
  night: NightRuntimeState | null;
  endingHistory: EndingRecord[];
  lastCompletion: NightCompletion | null;
  pendingNextNightId: string | null;
}

export function cloneState<T extends GameState>(state: T): T {
  return JSON.parse(JSON.stringify(state)) as T;
}

export function clonePersistent(state: PersistentState): PersistentState {
  return JSON.parse(JSON.stringify(state)) as PersistentState;
}
