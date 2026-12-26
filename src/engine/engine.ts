import type { CompiledContentPack } from '../content/compile';
import {
  DEFAULT_CASE_DRAW,
  MAX_CASES_PER_POOLED_NIGHT,
  MIN_CASES_PER_POOLED_NIGHT,
  getCaseDifficultyTier,
  type CaseDefinition,
  type CaseEducationDefinition,
  type CasePoolBeatDefinition,
  type CaseVariantDefinition,
  type ChoiceDefinition,
  type EventNode,
  type NightBeatDefinition,
} from '../content/schema';
import {
  SAVE_SCHEMA_VERSION,
  clonePersistent,
  cloneState,
  type ActiveCaseEncounter,
  type CaseHistoryRecord,
  type ClueRecord,
  type EndingRecord,
  type GameState,
  type NightCompletion,
  type NightRuntimeState,
  type PersistentState,
  type ScheduledCaseEncounter,
} from '../domain/state';
import type { VariableValue } from '../domain/types';
import { createClinicalRunState } from '../clinical/kernel';
import { evaluateCondition } from './conditions';
import { applyEffects } from './effects';
import { GameRuleError } from './errors';
import {
  DEFAULT_RUN_SEED,
  createRngState,
  drawRandom,
  weightedPickIndex,
} from './rng';

export interface ChoiceAvailability {
  choiceId: string;
  label: string;
  available: boolean;
}

export interface CreateRunOptions {
  /** 可复现随机种子（无符号 32 位整数）；缺省取内容包 scheduler.defaultSeed 或内置常量。 */
  seed?: number;
}

export interface ActiveCaseContext {
  readonly definition: CaseDefinition;
  readonly variant: CaseVariantDefinition;
  readonly encounter: ActiveCaseEncounter;
}

/**
 * D-023 可跳过的病例后科普复盘只读投影。它由已结算病例的待展示邀请
 * 还原，不挂起当前遭遇，也不影响选项、队列、时钟或随机数。
 */
export interface PendingCaseEducation extends ActiveCaseContext {
  readonly education: CaseEducationDefinition;
  readonly nightId: string;
  readonly nightNumber: number;
}

interface ResolvedEvent {
  node: EventNode;
  caseContext: ActiveCaseContext | null;
}

interface WeightedCandidate {
  definition: CaseDefinition;
  weight: number;
}

function pushVisited(runtime: NightRuntimeState, nodeId: string): void {
  runtime.visitedNodeIds.push(nodeId);
}

function resolveSeed(
  compiled: CompiledContentPack,
  options: number | CreateRunOptions,
): number {
  if (typeof options === 'number') return options;
  return (
    options.seed ??
    compiled.pack.scheduler?.defaultSeed ??
    DEFAULT_RUN_SEED
  );
}

/**
 * 创建一夜新开局。开局固定进入 pack.entryNightId，并初始化可存档 RNG、
 * 病例历史与事实表；相同 seed 与相同选择序列会完整复现。
 */
export function createRun(
  compiled: CompiledContentPack,
  options: number | CreateRunOptions = {},
): GameState {
  let rng: ReturnType<typeof createRngState>;
  try {
    rng = createRngState(resolveSeed(compiled, options));
  } catch (error) {
    if (error instanceof RangeError) {
      throw new GameRuleError('INVALID_SEED', error.message);
    }
    throw error;
  }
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

  const facts: Record<string, boolean> = {};
  for (const definition of compiled.facts.values()) {
    facts[definition.id] = definition.initial ?? false;
  }
  const usesScheduler =
    compiled.cases.size > 0 ||
    compiled.pack.scheduler !== undefined ||
    [...compiled.nights.values()].some(
      (night) => night.beats !== undefined && night.beats.length > 0,
    );

  const base: GameState = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    phase: 'open-ended',
    persistent: {
      variables,
      relationships,
      clues,
      nightsCompleted: 0,
      loops: 0,
      ...(usesScheduler ? { rng, caseHistory: {} } : {}),
      ...(usesScheduler || compiled.facts.size > 0 ? { facts } : {}),
    },
    night: null,
    endingHistory: [],
    lastCompletion: null,
    pendingNextNightId: null,
    ...(compiled.clinical !== undefined
      ? { clinical: createClinicalRunState(compiled.clinical) }
      : {}),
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
  next.pendingNextNightId = null;
  if (definition.beats !== undefined && definition.beats.length > 0) {
    next.night = {
      nightId,
      nodeId: definition.entryNodeId,
      visitedNodeIds: [],
      decisionsMade: 0,
      schedule: {
        beatIndex: 0,
        caseDrawTarget: null,
        casesDrawn: 0,
        pendingCases: [],
        activeCase: null,
      },
    };
    return enterBeat(next, compiled, 0);
  }
  next.night = {
    nightId,
    nodeId: definition.entryNodeId,
    visitedNodeIds: [definition.entryNodeId],
    decisionsMade: 0,
  };
  return next;
}

/** 以当前状态为草稿进入新拍点；调用方保证传入的是已克隆状态。 */
function enterBeat(
  state: GameState,
  compiled: CompiledContentPack,
  beatIndex: number,
): GameState {
  const runtime = state.night;
  const definition = runtime
    ? compiled.nights.get(runtime.nightId)
    : undefined;
  if (!runtime?.schedule || !definition?.beats) {
    throw new GameRuleError('INVALID_STATE', '夜班调度运行态缺失。');
  }
  const beats = definition.beats;
  if (beatIndex >= beats.length) {
    return finishNight(state, compiled);
  }
  const beat = beats[beatIndex] as NightBeatDefinition;
  const schedule = runtime.schedule;
  schedule.beatIndex = beatIndex;
  schedule.pendingCases = [];
  schedule.activeCase = null;

  if (beat.kind === 'scripted') {
    runtime.nodeId = beat.entryNodeId;
    pushVisited(runtime, beat.entryNodeId);
    return state;
  }
  return enterCasePoolBeat(state, compiled, beat, beatIndex);
}

function drawValue(state: GameState, compiled: CompiledContentPack): number {
  const rng =
    state.persistent.rng ??
    createRngState(compiled.pack.scheduler?.defaultSeed ?? DEFAULT_RUN_SEED);
  const drawn = drawRandom(rng);
  state.persistent.rng = drawn.rng;
  return drawn.value;
}

function drawInteger(
  state: GameState,
  compiled: CompiledContentPack,
  min: number,
  max: number,
): number {
  return min + Math.floor(drawValue(state, compiled) * (max - min + 1));
}

function poolBounds(beat: CasePoolBeatDefinition): { min: number; max: number } {
  return {
    min: beat.count?.min ?? DEFAULT_CASE_DRAW.min,
    max: beat.count?.max ?? DEFAULT_CASE_DRAW.max,
  };
}

function factIsTrue(
  state: GameState,
  compiled: CompiledContentPack,
  factId: string,
): boolean {
  const stored = state.persistent.facts?.[factId];
  if (typeof stored === 'boolean') return stored;
  return compiled.facts.get(factId)?.initial ?? false;
}

function hasEligibleVariant(
  state: GameState,
  variant: CaseVariantDefinition,
  compiled: CompiledContentPack,
): boolean {
  return (
    (variant.weight ?? 1) > 0 &&
    (variant.conditions === undefined ||
      evaluateCondition(state, variant.conditions, compiled))
  );
}

function getWeightedPoolCandidates(
  state: GameState,
  compiled: CompiledContentPack,
  beat: CasePoolBeatDefinition,
  selectedIds: readonly string[],
): WeightedCandidate[] {
  const scheduler = compiled.pack.scheduler;
  const allowedReview = new Set<string>(
    scheduler?.allowedReviewStatuses ?? ['approved'],
  );
  const weights = scheduler?.weights;
  const nightNumber = state.persistent.nightsCompleted + 1;
  const history = state.persistent.caseHistory ?? {};
  const selectedDefinitions = selectedIds
    .map((id) => compiled.cases.get(id))
    .filter((item): item is CaseDefinition => item !== undefined);
  const filters = beat.filters;
  const candidates: WeightedCandidate[] = [];

  for (const definition of compiled.cases.values()) {
    if (!allowedReview.has(definition.reviewStatus)) continue;
    if (
      definition.nightPhases !== undefined &&
      !definition.nightPhases.includes(beat.phase)
    ) {
      continue;
    }
    if (
      filters?.tagsAny !== undefined &&
      filters.tagsAny.length > 0 &&
      !filters.tagsAny.some((tag) => definition.tags.includes(tag))
    ) {
      continue;
    }
    if (
      filters?.severities !== undefined &&
      filters.severities.length > 0 &&
      !filters.severities.includes(definition.severity)
    ) {
      continue;
    }
    const difficultyTier = getCaseDifficultyTier(definition);
    if (
      filters?.difficultyTiers !== undefined &&
      filters.difficultyTiers.length > 0 &&
      !filters.difficultyTiers.includes(difficultyTier)
    ) {
      continue;
    }
    if (
      filters?.minDifficulty !== undefined &&
      definition.difficulty < filters.minDifficulty
    ) {
      continue;
    }
    if (
      filters?.maxDifficulty !== undefined &&
      definition.difficulty > filters.maxDifficulty
    ) {
      continue;
    }

    const record = history[definition.id];
    if (record !== undefined && record.timesEncountered > 0) {
      if (record.lastNightNumber === nightNumber) continue;
      if (
        definition.cooldownNights > 0 &&
        nightNumber - record.lastNightNumber <= definition.cooldownNights
      ) {
        continue;
      }
    }
    if (
      definition.requiresFacts !== undefined &&
      !definition.requiresFacts.every((factId) =>
        factIsTrue(state, compiled, factId),
      )
    ) {
      continue;
    }
    if (
      definition.conditions !== undefined &&
      !evaluateCondition(state, definition.conditions, compiled)
    ) {
      continue;
    }
    const excludedBySelected = selectedDefinitions.some(
      (selected) =>
        selected.id === definition.id ||
        selected.excludes?.includes(definition.id) === true,
    );
    if (excludedBySelected || definition.excludes?.some((id) => selectedIds.includes(id))) {
      continue;
    }
    if (!definition.variants.some((variant) => hasEligibleVariant(state, variant, compiled))) {
      continue;
    }

    const severityMultiplier = weights?.severity?.[definition.severity] ?? 1;
    const rarityMultiplier = weights?.rarity?.[definition.rarity] ?? 1;
    const difficultyMultiplier =
      weights?.difficulty?.[
        String(definition.difficulty) as keyof NonNullable<typeof weights.difficulty>
      ] ?? 1;
    const difficultyTierMultiplier = weights?.difficultyTier?.[difficultyTier] ?? 1;
    const weight =
      definition.weight *
      severityMultiplier *
      rarityMultiplier *
      difficultyMultiplier *
      difficultyTierMultiplier;
    if (Number.isFinite(weight) && weight > 0) {
      candidates.push({ definition, weight });
    }
  }
  return candidates;
}

function pickVariant(
  state: GameState,
  compiled: CompiledContentPack,
  definition: CaseDefinition,
): CaseVariantDefinition | null {
  const eligible = definition.variants.filter(
    (variant) =>
      (variant.weight ?? 1) > 0 &&
      (variant.conditions === undefined ||
        evaluateCondition(state, variant.conditions, compiled)),
  );
  if (eligible.length === 0) return null;
  const index = weightedPickIndex(
    eligible.map((variant) => variant.weight ?? 1),
    drawValue(state, compiled),
  );
  return index >= 0 ? (eligible[index] ?? null) : null;
}

function startCaseEncounter(
  state: GameState,
  compiled: CompiledContentPack,
  encounter: ScheduledCaseEncounter,
): GameState {
  const runtime = state.night;
  const schedule = runtime?.schedule;
  const definition = compiled.cases.get(encounter.caseId);
  const variant = definition?.variants.find(
    (item) => item.id === encounter.variantId,
  );
  if (!runtime || !schedule || !definition || !variant) {
    throw new GameRuleError(
      'INVALID_CASE_ENCOUNTER',
      `病例遭遇 "${encounter.caseId}/${encounter.variantId}" 不在当前内容包中。`,
    );
  }
  const activeCase: ActiveCaseEncounter = {
    ...encounter,
    nodeId: variant.entryNodeId,
    visitedNodeIds: [variant.entryNodeId],
    decisionsMade: 0,
  };
  schedule.activeCase = activeCase;
  runtime.nodeId = variant.entryNodeId;
  pushVisited(runtime, variant.entryNodeId);
  return state;
}

function advanceAfterBeat(
  state: GameState,
  compiled: CompiledContentPack,
  nextBeatIndex: number,
): GameState {
  const definition = state.night
    ? compiled.nights.get(state.night.nightId)
    : undefined;
  const beats = definition?.beats ?? [];
  if (nextBeatIndex < beats.length) {
    return enterBeat(state, compiled, nextBeatIndex);
  }
  return finishNight(state, compiled);
}

function enterCasePoolBeat(
  state: GameState,
  compiled: CompiledContentPack,
  beat: CasePoolBeatDefinition,
  beatIndex: number,
): GameState {
  const runtime = state.night;
  const schedule = runtime?.schedule;
  const definition = runtime
    ? compiled.nights.get(runtime.nightId)
    : undefined;
  if (!runtime || !schedule || !definition?.beats) {
    throw new GameRuleError('INVALID_STATE', '病例池运行态缺失。');
  }
  const poolBeats = definition.beats.filter(
    (item): item is CasePoolBeatDefinition => item.kind === 'case-pool',
  );
  let totalMin = 0;
  let totalMax = 0;
  for (const pool of poolBeats) {
    const bounds = poolBounds(pool);
    totalMin += bounds.min;
    totalMax += bounds.max;
  }
  const feasibleMin = Math.max(MIN_CASES_PER_POOLED_NIGHT, totalMin);
  const feasibleMax = Math.min(MAX_CASES_PER_POOLED_NIGHT, totalMax);
  if (feasibleMin > feasibleMax) {
    throw new GameRuleError(
      'INVALID_CASE_COUNT',
      '本夜各病例池的 count 无法合计为 2–4 例。',
    );
  }
  if (schedule.caseDrawTarget === null) {
    // 每夜只在首次进入病例池时抽一次整夜总目标，之后跨拍点沿用。
    schedule.caseDrawTarget = drawInteger(
      state,
      compiled,
      feasibleMin,
      feasibleMax,
    );
  }

  const remainingNeed = Math.max(
    0,
    schedule.caseDrawTarget - schedule.casesDrawn,
  );
  const current = poolBounds(beat);
  const later = poolBeats.slice(poolBeats.indexOf(beat) + 1);
  const laterMin = later.reduce((sum, pool) => sum + poolBounds(pool).min, 0);
  const laterMax = later.reduce((sum, pool) => sum + poolBounds(pool).max, 0);
  let quotaMin = Math.max(current.min, remainingNeed - laterMax);
  let quotaMax = Math.min(current.max, remainingNeed - laterMin);
  if (quotaMin > quotaMax) {
    const fallback = Math.max(0, Math.min(current.max, remainingNeed));
    quotaMin = fallback;
    quotaMax = fallback;
  }
  const quota =
    quotaMin === quotaMax
      ? quotaMin
      : drawInteger(state, compiled, quotaMin, quotaMax);
  if (quota <= 0) {
    return advanceAfterBeat(state, compiled, beatIndex + 1);
  }

  const selected: CaseDefinition[] = [];
  for (let draw = 0; draw < quota; draw += 1) {
    const candidates = getWeightedPoolCandidates(
      state,
      compiled,
      beat,
      selected.map((item) => item.id),
    );
    const picked = weightedPickIndex(
      candidates.map((item) => item.weight),
      drawValue(state, compiled),
    );
    if (picked < 0) break;
    selected.push(candidates[picked]!.definition);
  }

  if (selected.length === 0) {
    if (beat.fallbackNodeId !== undefined) {
      runtime.nodeId = beat.fallbackNodeId;
      pushVisited(runtime, beat.fallbackNodeId);
      return state;
    }
    return advanceAfterBeat(state, compiled, beatIndex + 1);
  }

  const nightNumber = state.persistent.nightsCompleted + 1;
  const history: Record<string, CaseHistoryRecord> =
    state.persistent.caseHistory ?? {};
  state.persistent.caseHistory = history;
  const encounters: ScheduledCaseEncounter[] = [];
  for (const candidate of selected) {
    const variant = pickVariant(state, compiled, candidate);
    if (!variant) continue;
    encounters.push({
      caseId: candidate.id,
      variantId: variant.id,
      phase: beat.phase,
    });
    const previous = history[candidate.id];
    history[candidate.id] = {
      caseId: candidate.id,
      timesEncountered: (previous?.timesEncountered ?? 0) + 1,
      lastNightNumber: nightNumber,
      lastVariantId: variant.id,
    };
  }
  if (encounters.length === 0) {
    if (beat.fallbackNodeId !== undefined) {
      runtime.nodeId = beat.fallbackNodeId;
      pushVisited(runtime, beat.fallbackNodeId);
      return state;
    }
    return advanceAfterBeat(state, compiled, beatIndex + 1);
  }
  schedule.casesDrawn += encounters.length;
  schedule.pendingCases = encounters.slice(1);
  return startCaseEncounter(state, compiled, encounters[0]!);
}

function resolveCurrentEvent(
  state: GameState,
  compiled: CompiledContentPack,
): ResolvedEvent | null {
  if (state.phase !== 'in-night' || !state.night) return null;
  const runtime = state.night;
  const definition = compiled.nights.get(runtime.nightId);
  if (!definition) {
    throw new GameRuleError(
      'NODE_NOT_FOUND',
      `运行态夜班 "${runtime.nightId}" 不存在。`,
    );
  }
  const fixedNodes = compiled.nodes.get(runtime.nightId);
  if (definition.beats !== undefined && definition.beats.length > 0) {
    const schedule = runtime.schedule;
    if (!schedule) {
      throw new GameRuleError('INVALID_STATE', '夜班缺少 schedule 运行态。');
    }
    const beat = definition.beats[schedule.beatIndex];
    if (!beat) {
      throw new GameRuleError(
        'INVALID_STATE',
        `拍点下标 ${schedule.beatIndex} 越界。`,
      );
    }
    if (beat.kind === 'case-pool' && schedule.activeCase) {
      const encounter = schedule.activeCase;
      const caseDefinition = compiled.cases.get(encounter.caseId);
      const variant = caseDefinition?.variants.find(
        (item) => item.id === encounter.variantId,
      );
      if (!caseDefinition || !variant) {
        throw new GameRuleError(
          'INVALID_CASE_ENCOUNTER',
          `病例遭遇 "${encounter.caseId}/${encounter.variantId}" 无法解析。`,
        );
      }
      const node = variant.nodes.find((item) => item.id === encounter.nodeId);
      if (!node) {
        throw new GameRuleError(
          'NODE_NOT_FOUND',
          `病例节点 "${encounter.caseId}/${encounter.variantId}/${encounter.nodeId}" 不存在。`,
        );
      }
      return {
        node,
        caseContext: {
          definition: caseDefinition,
          variant,
          encounter,
        },
      };
    }
    if (
      beat.kind === 'case-pool' &&
      (beat.fallbackNodeId === undefined || beat.fallbackNodeId !== runtime.nodeId)
    ) {
      throw new GameRuleError(
        'INVALID_STATE',
        '无活动病例的病例池拍点必须停在已声明的回退节点。',
      );
    }
  } else if (runtime.schedule !== undefined) {
    throw new GameRuleError('INVALID_STATE', '旧版固定夜班不应包含 schedule。');
  }
  const node = fixedNodes?.get(runtime.nodeId);
  if (!node) {
    throw new GameRuleError(
      'NODE_NOT_FOUND',
      `运行态节点 "${runtime.nightId}/${runtime.nodeId}" 不存在。`,
    );
  }
  return { node, caseContext: null };
}

/** 当前正在进行的随机病例遭遇；固定节点或非 in-night 阶段返回 null。 */
export function getActiveCaseContext(
  state: GameState,
  compiled: CompiledContentPack,
): ActiveCaseContext | null {
  return resolveCurrentEvent(state, compiled)?.caseContext ?? null;
}

/**
 * 返回队首待展示的科普复盘；没有则返回 null。复盘在病例结算时入队，
 * 默认由 UI 展示，但当前节点/行动始终可读可用，不构成引擎门控。
 * 不修改状态，不消耗随机数；可直接用于 UI、存档恢复与测试。
 */
export function getPendingCaseEducation(
  state: GameState,
  compiled: CompiledContentPack,
): PendingCaseEducation | null {
  const offer = state.education?.pending[0];
  if (!offer) return null;
  const definition = compiled.cases.get(offer.encounter.caseId);
  const variant = definition?.variants.find((item) => item.id === offer.encounter.variantId);
  if (!definition || !variant) {
    throw new GameRuleError(
      'INVALID_CASE_ENCOUNTER',
      `待展示科普复盘的病例遭遇 "${offer.encounter.caseId}" 无法解析。`,
    );
  }
  if (!definition.education) {
    throw new GameRuleError(
      'INVALID_CASE_ENCOUNTER',
      `病例 "${definition.id}" 预约了科普复盘，但缺少 education。`,
    );
  }
  return {
    definition,
    variant,
    encounter: offer.encounter,
    education: definition.education,
    nightId: offer.nightId,
    nightNumber: offer.nightNumber,
  };
}

export function getCurrentNode(
  state: GameState,
  compiled: CompiledContentPack,
): EventNode | null {
  const resolved = resolveCurrentEvent(state, compiled);
  return resolved?.node ?? null;
}

/**
 * 返回当前节点全部选项及可选性；非 in-night 时返回空数组。
 * 待展示的科普复盘不影响行动可用性。
 */
export function getChoiceAvailability(
  state: GameState,
  compiled: CompiledContentPack,
): ChoiceAvailability[] {
  const resolved = resolveCurrentEvent(state, compiled);
  if (!resolved) return [];
  return resolved.node.choices.map((choice) => ({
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
  const resolved = resolveCurrentEvent(state, compiled);
  if (!resolved) return [];
  return resolved.node.choices.filter(
    (choice) =>
      choice.conditions === undefined ||
      evaluateCondition(state, choice.conditions, compiled),
  );
}

/** 当前拍点元数据，供 HUD 展示“固定主线 / 病例池”。 */
export function getActiveBeat(
  state: GameState,
  compiled: CompiledContentPack,
): { beatIndex: number; beat: NightBeatDefinition } | null {
  if (state.phase !== 'in-night' || !state.night?.schedule) return null;
  const beat = compiled.nights
    .get(state.night.nightId)
    ?.beats?.[state.night.schedule.beatIndex];
  return beat ? { beatIndex: state.night.schedule.beatIndex, beat } : null;
}

function completeActiveCase(
  state: GameState,
  compiled: CompiledContentPack,
): GameState {
  const runtime = state.night;
  const schedule = runtime?.schedule;
  if (!runtime || !schedule) {
    throw new GameRuleError('INVALID_STATE', '夜班调度运行态缺失。');
  }
  schedule.activeCase = null;
  const nextEncounter = schedule.pendingCases.shift();
  if (nextEncounter) {
    return startCaseEncounter(state, compiled, nextEncounter);
  }
  return advanceAfterBeat(state, compiled, schedule.beatIndex + 1);
}

/** 将一次已完成病例的复盘邀请入队；调用方传入已克隆且仍持有活动遭遇的状态。 */
function enqueueEducationOffer(state: GameState): void {
  const activeCase = state.night?.schedule?.activeCase;
  if (!activeCase) {
    throw new GameRuleError('INVALID_STATE', '预约科普复盘时缺少活动遭遇。');
  }
  const completedEncounter: ActiveCaseEncounter = {
    caseId: activeCase.caseId,
    variantId: activeCase.variantId,
    phase: activeCase.phase,
    nodeId: activeCase.nodeId,
    visitedNodeIds: [...activeCase.visitedNodeIds],
    decisionsMade: activeCase.decisionsMade,
  };
  const ledger = state.education ?? {
    pending: [],
    introSeen: false,
    acknowledgedCount: 0,
    skippedCount: 0,
  };
  ledger.pending.push({
    encounter: completedEncounter,
    nightId: state.night!.nightId,
    nightNumber: state.persistent.nightsCompleted + 1,
  });
  state.education = ledger;
}

/**
 * D-023：科普复盘是结算后的旁路展示，不暂停状态机。
 * 若病例声明了 education，先把复盘邀请入队，再立即完成遭遇、进入下一例/下一拍
 * 或夜班结算。效果已在最后一次选择时结算一次，这里不重复结算、不消耗随机数。
 */
function settleEndOfCase(state: GameState, compiled: CompiledContentPack): GameState {
  const activeCase = state.night?.schedule?.activeCase;
  if (!activeCase) {
    throw new GameRuleError('INVALID_STATE', '病例结算时缺少活动遭遇。');
  }
  const definition = compiled.cases.get(activeCase.caseId);
  if (!definition) {
    throw new GameRuleError('INVALID_CASE_ENCOUNTER', '活动病例遭遇无法解析。');
  }
  if (definition.education !== undefined) {
    enqueueEducationOffer(state);
  }
  // 未声明 education 的内容包不产生复盘账本，保持旧形状。
  return completeActiveCase(state, compiled);
}

/**
 * 执行一次选择：校验条件 → 结算选项效果 → 跳转节点、进入下一例或下一拍点。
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
  const resolved = resolveCurrentEvent(state, compiled);
  if (!resolved) {
    throw new GameRuleError('NOT_IN_NIGHT', '当前没有可结算的事件节点。');
  }
  const node = resolved.node;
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
  const activeSchedule = activeRuntime.schedule;
  if (activeSchedule?.activeCase) {
    activeSchedule.activeCase.decisionsMade += 1;
  }

  const targetNodeId = choice.outcome.nextNodeId;
  if (targetNodeId === null) {
    if (activeSchedule?.activeCase) {
      return settleEndOfCase(next, compiled);
    }
    if (activeSchedule) {
      return advanceAfterBeat(next, compiled, activeSchedule.beatIndex + 1);
    }
    return finishNight(next, compiled);
  }

  if (activeSchedule?.activeCase) {
    const encounter = activeSchedule.activeCase;
    const caseDefinition = compiled.cases.get(encounter.caseId);
    const variant = caseDefinition?.variants.find(
      (item) => item.id === encounter.variantId,
    );
    if (!caseDefinition || !variant) {
      throw new GameRuleError('INVALID_CASE_ENCOUNTER', '活动病例遭遇无法解析。');
    }
    if (!variant.nodes.some((item) => item.id === targetNodeId)) {
      throw new GameRuleError(
        'NODE_NOT_FOUND',
        `病例变体 "${caseDefinition.id}/${variant.id}" 中不存在节点 "${targetNodeId}"。`,
      );
    }
    encounter.nodeId = targetNodeId;
    encounter.visitedNodeIds.push(targetNodeId);
    activeRuntime.nodeId = targetNodeId;
    pushVisited(activeRuntime, targetNodeId);
    return next;
  }

  if (!compiled.nodes.get(activeRuntime.nightId)?.has(targetNodeId)) {
    throw new GameRuleError(
      'NODE_NOT_FOUND',
      `目标节点 "${activeRuntime.nightId}/${targetNodeId}" 不存在。`,
    );
  }
  activeRuntime.nodeId = targetNodeId;
  pushVisited(activeRuntime, targetNodeId);
  return next;
}

/** D-023：移除队首已确认读完的复盘邀请；不推进游戏、不改其他状态。 */
function dismissEducationOffer(
  state: GameState,
  compiled: CompiledContentPack,
  outcome: 'acknowledged' | 'skipped',
): GameState {
  if (!getPendingCaseEducation(state, compiled)) {
    throw new GameRuleError(
      'NO_PENDING_EDUCATION',
      '当前没有待确认的病例科普与复盘。',
    );
  }
  const next = cloneState(state);
  const ledger = next.education;
  if (!ledger) {
    throw new GameRuleError('NO_PENDING_EDUCATION', '当前没有科普复盘账本。');
  }
  ledger.pending.shift();
  ledger.introSeen = true;
  if (outcome === 'acknowledged') ledger.acknowledgedCount += 1;
  else ledger.skippedCount += 1;
  return next;
}

/**
 * D-023：玩家读完并确认当前队首复盘。游戏状态此前已经推进；这里只消费邀请，
 * 不重复结算效果，不推进节点，不消耗 RNG。无待展示复盘时抛 NO_PENDING_EDUCATION。
 */
export function acknowledgeCaseEducation(
  state: GameState,
  compiled: CompiledContentPack,
): GameState {
  return dismissEducationOffer(state, compiled, 'acknowledged');
}

/**
 * D-023 B 版：显式跳过当前队首复盘，与读完确认一样只移除邀请并计数；
 * 不惩罚、不重放效果、不影响行动可用性。
 */
export function skipCaseEducation(
  state: GameState,
  compiled: CompiledContentPack,
): GameState {
  return dismissEducationOffer(state, compiled, 'skipped');
}

/**
 * 玩家关闭首次出现时的一次性提示。只置 introSeen，不移除复盘；无效输入
 * （尚无教育账本或已提示过）原样返回。
 */
export function markEducationIntroSeen(state: GameState): GameState {
  if (!state.education || state.education.introSeen) return state;
  const next = cloneState(state);
  next.education!.introSeen = true;
  return next;
}

/**
 * 兼容 v0.9.0（D-022 A 版）存档：旧档可能停在 activeCase.stage 为
 * awaiting-education 的强制门控。把它转换为一次待展示的复盘邀请，并立即
 * 完成该遭遇，得到与 D-023 正常游玩等价的可继续状态。新版状态原样返回。
 */
export function normalizeLegacyEducationState(
  state: GameState,
  compiled: CompiledContentPack,
): GameState {
  if (
    state.phase !== 'in-night' ||
    state.night?.schedule?.activeCase?.stage !== 'awaiting-education'
  ) {
    return state;
  }
  const activeCase = state.night.schedule.activeCase;
  const definition = compiled.cases.get(activeCase.caseId);
  if (!definition?.education) {
    throw new GameRuleError(
      'INVALID_CASE_ENCOUNTER',
      '旧档的 awaiting-education 遭遇缺少对应的 education 内容。',
    );
  }
  const next = cloneState(state);
  enqueueEducationOffer(next);
  return completeActiveCase(next, compiled);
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
