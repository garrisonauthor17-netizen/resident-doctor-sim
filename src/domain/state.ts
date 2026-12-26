import type {
  ClueStatus,
  EndingKind,
  RunPhase,
  VariableValue,
} from './types';
import type { ClinicalRunState } from './clinical';

export const SAVE_SCHEMA_VERSION = 1 as const;
export const RNG_ALGORITHM = 'mulberry32-v1' as const;

/** 完全可序列化的随机数发生器状态；每次抽样都写回存档。 */
export interface RngState {
  algorithm: typeof RNG_ALGORITHM;
  seed: number;
  state: number;
  draws: number;
}

export interface CaseHistoryRecord {
  caseId: string;
  timesEncountered: number;
  /** 最近一次被抽中的夜序号（从 1 开始）；用于同夜去重与跨夜冷却。 */
  lastNightNumber: number;
  lastVariantId: string;
}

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
  /** 包声明 cases/scheduler/beats 时含 rng、caseHistory、facts；仅声明 facts 时含 facts，旧包保持原形状。 */
  rng?: RngState;
  caseHistory?: Record<string, CaseHistoryRecord>;
  /** 布尔型长期事实，供病例门槛、变体条件与结局使用。 */
  facts?: Record<string, boolean>;
}

/** 已排入本拍点病例队列、等待开始的病例；正在遭遇的病例另存于 activeCase。 */
export interface ScheduledCaseEncounter {
  caseId: string;
  variantId: string;
  phase: string;
}

/**
 * 病例遭遇的处置阶段。
 * - 省略或 in-progress：正常处置中；省略是 v0.1–v0.8 旧存档的兼容形态。
 * - awaiting-education：仅保留用于读取 v0.9.0（D-022 A 版）旧档。
 *   D-023 起遭遇结算后立即推进，不再产生这个阶段；旧档由 parseSave 迁移为
 *   education.pending 中的一次待展示复盘，不再阻断任何选择。
 */
export const CASE_ENCOUNTER_STAGES = ['in-progress', 'awaiting-education'] as const;
export type CaseEncounterStage = (typeof CASE_ENCOUNTER_STAGES)[number];

export interface ActiveCaseEncounter extends ScheduledCaseEncounter {
  nodeId: string;
  visitedNodeIds: string[];
  decisionsMade: number;
  stage?: CaseEncounterStage;
}

/**
 * 有 beats 的夜班专用运行时。beatIndex 指向当前拍点；病例队列在进入
 * case-pool 拍点时一次性抽好并写入存档，activeCase 指向正在进行的变体。
 */
export interface NightScheduleState {
  beatIndex: number;
  /** 首次进入病例池拍点时，在整夜 2–4 例硬边界内抽定的总目标数。 */
  caseDrawTarget: number | null;
  /** 本夜已经抽出的病例数（含仍在队列/已完成的遭遇）。 */
  casesDrawn: number;
  pendingCases: ScheduledCaseEncounter[];
  activeCase: ActiveCaseEncounter | null;
}

export interface NightRuntimeState {
  nightId: string;
  /** 当前可见节点：固定拍点为 night.nodes 中的节点，病例遭遇为 activeCase 的节点。 */
  nodeId: string;
  /** 本夜已访问的固定节点与病例节点 id（病例节点 id 在各自变体内解析）。 */
  visitedNodeIds: string[];
  decisionsMade: number;
  /** 旧版整夜固定节点链不含此字段。 */
  schedule?: NightScheduleState;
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
 * D-023：病例已结算、由 UI 默认展示的科普复盘邀请。
 * 这里只保存恢复展示所需的 id 与遭遇快照，不复制编译后的内容定义；
 * 它独立于 current node / activeCase，因此不会冻结队列、时钟或随机数。
 */
export interface EducationOfferRecord {
  encounter: ActiveCaseEncounter;
  nightId: string;
  nightNumber: number;
}

/**
 * D-023 的可选复盘账本。只有内容包实际产生过复盘邀请时才出现在状态中，
 * 因此没有 education 的旧内容包/旧存档保持原形状。introSeen 在一局内只从
 * false 变 true 一次；acknowledgedCount / skippedCount 仅用于审阅与测试。
 */
export interface EducationRuntimeState {
  pending: EducationOfferRecord[];
  introSeen: boolean;
  acknowledgedCount: number;
  skippedCount: number;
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
  /**
   * 可选：由内容包 clinical 目录初始化的跨夜临床运行态。夜班切换不清空；
   * 旧内容包/旧存档不含此字段。
   */
  clinical?: ClinicalRunState;
  /**
   * 可选：D-023 病例后科普复盘的待展示队列与选择计数。不参与条件判断、
   * 不阻塞行动；省略表示该局尚未产生过复盘，或为 v0.9 及更早的旧档。
   */
  education?: EducationRuntimeState;
}

export function cloneState<T extends GameState>(state: T): T {
  return JSON.parse(JSON.stringify(state)) as T;
}

export function clonePersistent(state: PersistentState): PersistentState {
  return JSON.parse(JSON.stringify(state)) as PersistentState;
}
