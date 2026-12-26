import {
  EMERGENCY_EPISODE_IDS,
  EMERGENCY_SHIFT_SCHEMA_VERSION,
  EmergencyShiftError,
  resolveEventToken,
  type EducationPresentationBinding,
  type EmergencyActionAvailability,
  type EmergencyActionDefinition,
  type EmergencyActionOption,
  type EmergencyActionRuntime,
  type EmergencyCondition,
  type EmergencyEducationRecord,
  type EmergencyEffect,
  type EmergencyEpisodeId,
  type EmergencyEpisodeState,
  type EmergencyEventKind,
  type EmergencyEventRecord,
  type EmergencyShiftPack,
  type EmergencyShiftState,
  type EmergencyTerminalRule,
} from './contract';
import { compileEmergencyShiftPack } from './validate';

export interface EmergencyActionCommand {
  episodeId: EmergencyEpisodeId;
  actionId: string;
  optionId?: string;
}

export interface EmergencyTeamReport extends EmergencyActionCommand {
  eventId: string;
  actor: string;
}

export type EducationDismissal = 'skipped' | 'acknowledged';

function clone<T>(value: T): T {
  return structuredClone(value);
}

function emptyEducationRecord(): EmergencyEducationRecord {
  return { triggered: false, presentations: 0, skipped: false, acknowledged: false };
}

function getEpisodeDefinition(pack: EmergencyShiftPack, episodeId: EmergencyEpisodeId) {
  const definition = pack.episodes.find((episode) => episode.id === episodeId);
  if (!definition) throw new EmergencyShiftError('UNKNOWN_EPISODE', `未知病例：${episodeId}`);
  return definition;
}

function getActionDefinition(
  pack: EmergencyShiftPack,
  episodeId: EmergencyEpisodeId,
  actionId: string,
): EmergencyActionDefinition {
  const action = pack.actions.find((candidate) => candidate.id === actionId);
  if (!action) throw new EmergencyShiftError('UNKNOWN_ACTION', `未知动作：${actionId}`);
  if (action.episodeId !== episodeId) {
    throw new EmergencyShiftError('ACTION_UNAVAILABLE', `${actionId} 不属于 ${episodeId}`);
  }
  return action;
}

function ensurePack(state: EmergencyShiftState, pack: EmergencyShiftPack): void {
  if (state.packId !== pack.packId || state.contentVersion !== pack.release.contentVersion) {
    throw new EmergencyShiftError('PACK_MISMATCH', '状态与内容包版本不一致，拒绝混用存档');
  }
}

function ensureEpisode(state: EmergencyShiftState, episodeId: EmergencyEpisodeId): EmergencyEpisodeState {
  const episode = state.episodes[episodeId];
  if (!episode) throw new EmergencyShiftError('UNKNOWN_EPISODE', `未知病例：${episodeId}`);
  return episode;
}

/**
 * Creates the first emergency day shift. Both cases are open immediately;
 * no case has been entered and no clock has started. Nothing is auto-picked.
 */
export function createEmergencyShiftState(packInput: EmergencyShiftPack): EmergencyShiftState {
  const pack = compileEmergencyShiftPack(packInput);
  const episodes = {} as Record<EmergencyEpisodeId, EmergencyEpisodeState>;
  for (const id of EMERGENCY_EPISODE_IDS) {
    getEpisodeDefinition(pack, id);
    episodes[id] = {
      id,
      entered: false,
      clockMin: 0,
      values: {},
      records: {},
      actions: {},
      pending: [],
      events: [],
      ledger: [],
      firedRules: [],
    };
  }
  return {
    schemaVersion: EMERGENCY_SHIFT_SCHEMA_VERSION,
    packId: pack.packId,
    contentVersion: pack.release.contentVersion,
    activeEpisodeId: null,
    contactOrder: [],
    focusHistory: [],
    episodes,
    education: { firstNoticeShown: false, openId: null, records: {} },
    nextOrderSeq: 1,
  };
}

/** Pure read-only condition evaluation. `now` is the effective logical minute. */
export function evaluateEmergencyCondition(
  episode: EmergencyEpisodeState,
  condition: EmergencyCondition,
  now: number,
): boolean {
  switch (condition.kind) {
    case 'event-occurs':
      return episode.events.some(
        (event) => event.eventId === condition.event || event.template === condition.event,
      );
    case 'flag-equals':
      return episode.values[condition.key] === condition.value;
    case 'flag-at-least': {
      const value = episode.values[condition.key];
      return typeof value === 'number' && value >= condition.value;
    }
    case 'flag-below': {
      const value = episode.values[condition.key];
      return typeof value === 'number' && value < condition.value;
    }
    case 'clock-at-least':
      return now >= condition.minute;
    case 'clock-below':
      return now < condition.minute;
    case 'all':
      return condition.conditions.every((item) => evaluateEmergencyCondition(episode, item, now));
    case 'any':
      return condition.conditions.some((item) => evaluateEmergencyCondition(episode, item, now));
    case 'not':
      return !evaluateEmergencyCondition(episode, condition.condition, now);
  }
}

function conditionsPass(
  episode: EmergencyEpisodeState,
  conditions: readonly EmergencyCondition[] | undefined,
  now: number,
): boolean {
  return (conditions ?? []).every((item) => evaluateEmergencyCondition(episode, item, now));
}

/**
 * Computes availability for the current state. The optional optionId also
 * lets UI distinguish "no choice yet" from a locked choice.
 */
export function getEmergencyActionAvailability(
  state: EmergencyShiftState,
  packInput: EmergencyShiftPack,
  episodeId: EmergencyEpisodeId,
  actionId: string,
  optionId?: string,
): EmergencyActionAvailability {
  const pack = compileEmergencyShiftPack(packInput);
  ensurePack(state, pack);
  const episode = ensureEpisode(state, episodeId);
  const action = pack.actions.find((candidate) => candidate.id === actionId);
  const eligibleOptionIds = action
    ? (action.options ?? [])
        .filter((option) => conditionsPass(episode, option.requires, episode.clockMin))
        .map((option) => option.id)
    : [];
  const result = (reason: EmergencyActionAvailability['reason']): EmergencyActionAvailability => ({
    available: reason === 'ok',
    reason,
    eligibleOptionIds,
  });
  if (!action) return result('wrong-episode');
  if (action.episodeId !== episodeId) return result('wrong-episode');
  if (episode.terminal) return result('episode-terminal');
  if (action.order.mode === 'team-report') return result('team-only-not-clickable');
  const runtime = episode.actions[actionId];
  if (runtime?.status === 'pending') return result('pending');
  if ((runtime?.uses ?? 0) >= (action.maxUses ?? 1)) return result('exhausted');
  if (state.activeEpisodeId !== episodeId) return result('not-active');
  if (!conditionsPass(episode, action.requires, episode.clockMin)) return result('requirements-unmet');
  const options = action.options ?? [];
  if (options.length === 0) return result(optionId === undefined ? 'ok' : 'unknown-option');
  if (eligibleOptionIds.length === 0) return result('options-unavailable');
  if (optionId === undefined) return result('option-required');
  if (!options.some((option) => option.id === optionId)) return result('unknown-option');
  if (!eligibleOptionIds.includes(optionId)) return result('option-locked');
  return result('ok');
}

/**
 * Enters or switches to either open case. Switching has no time cost, does not
 * advance the other clock and carries no ordering penalty.
 */
export function focusEmergencyEpisode(
  state: EmergencyShiftState,
  packInput: EmergencyShiftPack,
  episodeId: EmergencyEpisodeId,
): EmergencyShiftState {
  const pack = compileEmergencyShiftPack(packInput);
  ensurePack(state, pack);
  ensureEpisode(state, episodeId);
  const next = clone(state);
  const episode = next.episodes[episodeId];
  if (!episode.entered) {
    episode.entered = true;
    next.contactOrder.push(episodeId);
  }
  if (next.activeEpisodeId !== episodeId) next.focusHistory.push(episodeId);
  next.activeEpisodeId = episodeId;
  return next;
}

function appendEvent(
  episode: EmergencyEpisodeState,
  kind: EmergencyEventKind,
  template: string,
  atMin: number,
  actionId?: string,
  eventId = template,
  actor?: string,
): EmergencyEventRecord {
  const record: EmergencyEventRecord = {
    seq: episode.events.length + 1,
    kind,
    eventId,
    template,
    atMin,
    ...(actionId === undefined ? {} : { actionId }),
    ...(actor === undefined ? {} : { actor }),
  };
  episode.events.push(record);
  return record;
}

function applyEffect(
  episode: EmergencyEpisodeState,
  effect: EmergencyEffect,
  sourceId: string,
  atMin: number,
): void {
  if (effect.kind === 'set') {
    episode.values[effect.key] = effect.value;
  } else if (effect.kind === 'append') {
    const list = episode.records[effect.key] ?? (episode.records[effect.key] = []);
    list.push(effect.value);
  } else {
    const current = episode.values[effect.key] ?? 0;
    if (typeof current !== 'number' || !Number.isFinite(current)) {
      throw new EmergencyShiftError('INVALID_EFFECT', `increment ${effect.key} 需要有限数字事实`);
    }
    const value = current + effect.by;
    if (!Number.isFinite(value)) throw new EmergencyShiftError('INVALID_EFFECT', `increment ${effect.key} 溢出`);
    episode.values[effect.key] = value;
  }
  episode.ledger.push({ atMin, sourceId, effect: clone(effect) });
}

function applyEffects(
  episode: EmergencyEpisodeState,
  effects: readonly EmergencyEffect[] | undefined,
  sourceId: string,
  atMin: number,
): void {
  for (const effect of effects ?? []) applyEffect(episode, effect, sourceId, atMin);
}

function fireEventRules(
  pack: EmergencyShiftPack,
  episode: EmergencyEpisodeState,
  rawTemplate: string,
  resolvedEvent: string,
  now: number,
): void {
  let progressed = true;
  while (progressed) {
    progressed = false;
    for (const rule of pack.rules) {
      if (rule.episodeId !== episode.id || episode.firedRules.includes(rule.id)) continue;
      if (rule.trigger.kind !== 'event') continue;
      if (rule.trigger.event !== rawTemplate && rule.trigger.event !== resolvedEvent) continue;
      if (!conditionsPass(episode, rule.when, now)) continue;
      episode.firedRules.push(rule.id);
      applyEffects(episode, rule.effects, `rule:${rule.id}`, now);
      appendEvent(episode, 'rule-fired', `rule:${rule.id}`, now);
      progressed = true;
    }
  }
}

function triggerEducation(state: EmergencyShiftState, educationId: string): void {
  const existing = state.education.records[educationId] ?? emptyEducationRecord();
  if (!existing.triggered) {
    existing.triggered = true;
    existing.presentations += 1;
  }
  state.education.records[educationId] = existing;
  // B-plan: default-open once triggered; opening can never alter clinical outcomes.
  state.education.openId = educationId;
}

function evaluateTerminal(
  state: EmergencyShiftState,
  pack: EmergencyShiftPack,
  episode: EmergencyEpisodeState,
  now: number,
): boolean {
  if (episode.terminal) return true;
  const definition = getEpisodeDefinition(pack, episode.id);
  for (const rule of definition.terminalRules) {
    if (!conditionsPass(episode, rule.when, now)) continue;
    episode.terminal = {
      ruleId: rule.id,
      outcomeRef: rule.outcomeRef,
      educationId: rule.educationId,
      atMin: now,
    };
    for (const pending of episode.pending) {
      const runtime = episode.actions[pending.actionId];
      if (runtime?.status === 'pending') runtime.status = 'cancelled';
    }
    episode.pending = [];
    triggerEducation(state, rule.educationId);
    return true;
  }
  return false;
}

function completeAction(
  episode: EmergencyEpisodeState,
  action: EmergencyActionDefinition,
  runtime: EmergencyActionRuntime,
  atMin: number,
  terminalEvent: string,
): void {
  runtime.status = 'completed';
  runtime.completedAtMin = atMin;
  runtime.terminalEvent = terminalEvent;
  applyEffects(episode, action.effects, `action:${action.id}`, atMin);
  if (runtime.optionId !== undefined) {
    const option = (action.options ?? []).find((candidate) => candidate.id === runtime.optionId);
    if (!option) throw new EmergencyShiftError('INVALID_EFFECT', `未知选项 ${runtime.optionId}`);
    applyEffects(episode, option.effects, `option:${action.id}:${option.id}`, atMin);
  }
}

/**
 * Event-sourced settlement for one case. The only place that matures tasks,
 * applies consequences or decides a terminal outcome. Never touches another case.
 *
 * Settlement walks a local logical-time cursor from `fromMin` (the clock before
 * the change) to `episode.clockMin` (the target clock). At each checkpoint it:
 *   1. matures pending order/result events due at or before the cursor;
 *   2. fires eligible clock-triggered rules at the cursor, in declaration order;
 *   3. jumps to the next due task, next clock trigger, or the target clock.
 * Thus a large wait cannot reorder a rule at minute 15 after a result at minute 25.
 */
function settleEpisode(
  state: EmergencyShiftState,
  pack: EmergencyShiftPack,
  episode: EmergencyEpisodeState,
  fromMin: number,
): void {
  const target = episode.clockMin;
  let cursor = fromMin;
  let guard = 0;
  while (!episode.terminal) {
    if (++guard > 100_000) throw new EmergencyShiftError('INVALID_INPUT', '结算步数超限，疑似规则循环');

    const due = episode.pending
      .filter((task) => task.dueAtMin <= cursor)
      .sort((a, b) => a.dueAtMin - b.dueAtMin || a.orderSeq - b.orderSeq || a.stageIndex - b.stageIndex)[0];

    if (due) {
      const pendingIndex = episode.pending.findIndex(
        (task) =>
          task.orderSeq === due.orderSeq &&
          task.stageIndex === due.stageIndex &&
          task.actionId === due.actionId,
      );
      if (pendingIndex < 0) throw new EmergencyShiftError('INVALID_INPUT', '待回事件队列与运行时不一致');
      episode.pending.splice(pendingIndex, 1);
      const action = getActionDefinition(pack, episode.id, due.actionId);
      const runtime = episode.actions[due.actionId];
      if (!runtime || runtime.status !== 'pending' || runtime.uses !== due.useNumber) {
        throw new EmergencyShiftError('INVALID_INPUT', `运行时与待回事件不一致：${due.actionId}`);
      }
      const order = action.order;
      let template: string;
      let terminal: boolean;
      if (order.mode === 'direct') {
        template = order.terminalEvent;
        terminal = true;
      } else if (order.mode === 'staged') {
        const stage = order.stages[due.stageIndex];
        if (!stage) throw new EmergencyShiftError('INVALID_INPUT', `未知阶段：${due.actionId}#${due.stageIndex}`);
        template = stage.event;
        terminal = due.stageIndex === order.stages.length - 1;
      } else {
        throw new EmergencyShiftError('INVALID_INPUT', `team-report 不进入待回队列：${due.actionId}`);
      }
      const now = due.dueAtMin;
      const resolved = resolveEventToken(template, due.useNumber);
      appendEvent(episode, terminal ? 'terminal' : 'stage', template, now, action.id, resolved);
      if (terminal) {
        completeAction(episode, action, runtime, now, resolved);
      } else if (order.mode === 'staged') {
        const nextIndex = due.stageIndex + 1;
        const nextStage = order.stages[nextIndex];
        if (!nextStage) throw new EmergencyShiftError('INVALID_INPUT', `缺少阶段：${due.actionId}#${nextIndex}`);
        const dueAtMin = ensureDuration(runtime.clickedAtMin ?? now, nextStage.afterMin);
        episode.pending.push({
          orderSeq: due.orderSeq,
          actionId: action.id,
          useNumber: due.useNumber,
          stageIndex: nextIndex,
          dueAtMin,
        });
      }
      fireEventRules(pack, episode, template, resolved, now);
      evaluateTerminal(state, pack, episode, now);
      continue;
    }

    // No due task at the cursor: mature at most one eligible clock-triggered
    // consequence. Firing one at a time lets its effects feed later rules.
    const clockCandidate = pack.rules
      .map((rule, index) => ({ rule, index }))
      .filter(
        ({ rule }) =>
          rule.episodeId === episode.id &&
          rule.trigger.kind === 'clock' &&
          rule.trigger.atMin <= cursor &&
          !episode.firedRules.includes(rule.id),
      )
      .sort((a, b) => {
        const aAt = a.rule.trigger.kind === 'clock' ? a.rule.trigger.atMin : 0;
        const bAt = b.rule.trigger.kind === 'clock' ? b.rule.trigger.atMin : 0;
        return aAt - bAt || a.index - b.index;
      })
      .find(({ rule }) => conditionsPass(episode, rule.when, cursor))?.rule;
    if (clockCandidate) {
      const rule = clockCandidate;
      episode.firedRules.push(rule.id);
      applyEffects(episode, rule.effects, `rule:${rule.id}`, cursor);
      appendEvent(episode, 'rule-fired', `rule:${rule.id}`, cursor);
      evaluateTerminal(state, pack, episode, cursor);
      continue;
    }

    // Nothing mature at this cursor: jump to the next relevant timestamp.
    // A rule whose condition is not yet true is not "fired"; it can become
    // eligible at a later checkpoint once an event or later clock value satisfies it.
    let nextTime = target;
    for (const task of episode.pending) {
      if (task.dueAtMin > cursor && task.dueAtMin <= target) nextTime = Math.min(nextTime, task.dueAtMin);
    }
    for (const rule of pack.rules) {
      if (
        rule.episodeId === episode.id &&
        rule.trigger.kind === 'clock' &&
        !episode.firedRules.includes(rule.id) &&
        rule.trigger.atMin > cursor &&
        rule.trigger.atMin <= target
      ) {
        nextTime = Math.min(nextTime, rule.trigger.atMin);
      }
    }
    if (nextTime <= cursor) break;
    cursor = nextTime;
  }
}

function ensureDuration(current: number, delta: number): number {
  if (!isNonNegativeSafeInteger(delta)) {
    throw new EmergencyShiftError('INVALID_MINUTES', '逻辑分钟必须是非负安全整数');
  }
  const next = current + delta;
  if (!Number.isSafeInteger(next)) throw new EmergencyShiftError('INVALID_MINUTES', '逻辑时钟溢出');
  return next;
}

function isNonNegativeSafeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

/**
 * Player click. Direct actions complete within this call (after their logical
 * duration). Staged orders emit only the click event now; effects wait for
 * the terminal executor event. Team-only rows can never be clicked.
 */
export function clickEmergencyAction(
  state: EmergencyShiftState,
  packInput: EmergencyShiftPack,
  command: EmergencyActionCommand,
): EmergencyShiftState {
  const pack = compileEmergencyShiftPack(packInput);
  ensurePack(state, pack);
  const action = getActionDefinition(pack, command.episodeId, command.actionId);
  const availability = getEmergencyActionAvailability(
    state,
    pack,
    command.episodeId,
    command.actionId,
    command.optionId,
  );
  if (!availability.available) {
    const optionReason = ['option-required', 'unknown-option', 'option-locked', 'options-unavailable'];
    if (optionReason.includes(availability.reason)) {
      throw new EmergencyShiftError('OPTION_INVALID', `选项不可用：${availability.reason}`);
    }
    throw new EmergencyShiftError('ACTION_UNAVAILABLE', `动作不可用：${availability.reason}`);
  }
  const next = clone(state);
  const episode = next.episodes[command.episodeId];
  const runtime = episode.actions[action.id] ?? { status: 'pending' as const, uses: 0 };
  const useNumber = runtime.uses + 1;
  const clickedAtMin = episode.clockMin;
  runtime.status = 'pending';
  runtime.uses = useNumber;
  delete runtime.completedAtMin;
  delete runtime.terminalEvent;
  if (command.optionId === undefined) delete runtime.optionId;
  else runtime.optionId = command.optionId;
  runtime.clickedAtMin = clickedAtMin;
  episode.actions[action.id] = runtime;
  const orderSeq = next.nextOrderSeq++;
  const order = action.order;
  if (order.mode === 'direct') {
    episode.pending.push({
      orderSeq,
      actionId: action.id,
      useNumber,
      stageIndex: 0,
      dueAtMin: ensureDuration(clickedAtMin, order.clickDurationMin),
    });
    episode.clockMin = ensureDuration(clickedAtMin, order.clickDurationMin);
  } else if (order.mode === 'staged') {
    appendEvent(
      episode,
      'click',
      order.clickEvent,
      clickedAtMin,
      action.id,
      resolveEventToken(order.clickEvent, useNumber),
    );
    const first = order.stages[0];
    if (!first) throw new EmergencyShiftError('INVALID_INPUT', `${action.id} 缺少待回阶段`);
    episode.pending.push({
      orderSeq,
      actionId: action.id,
      useNumber,
      stageIndex: 0,
      dueAtMin: ensureDuration(clickedAtMin, first.afterMin),
    });
    episode.clockMin = ensureDuration(clickedAtMin, order.clickDurationMin);
  } else {
    throw new EmergencyShiftError('ACTION_UNAVAILABLE', 'team-only-not-clickable');
  }
  settleEpisode(next, pack, episode, clickedAtMin);
  return next;
}

/**
 * External team-only report delivery. It records a report/receipt event for a
 * pure TEAM-ONLY action; it is not a player procedure and never advances time.
 */
export function recordEmergencyTeamReport(
  state: EmergencyShiftState,
  packInput: EmergencyShiftPack,
  report: EmergencyTeamReport,
): EmergencyShiftState {
  const pack = compileEmergencyShiftPack(packInput);
  ensurePack(state, pack);
  const action = getActionDefinition(pack, report.episodeId, report.actionId);
  if (action.order.mode !== 'team-report') {
    throw new EmergencyShiftError('ACTION_UNAVAILABLE', '只有 team-report 动作可接收团队回报');
  }
  const episode = ensureEpisode(state, report.episodeId);
  if (episode.terminal) throw new EmergencyShiftError('ACTION_UNAVAILABLE', 'episode-terminal');
  if (!action.executors.includes(report.actor)) {
    throw new EmergencyShiftError('INVALID_ACTOR', `团队回报人不符合 executor：${report.actor}`);
  }
  if (!conditionsPass(episode, action.requires, episode.clockMin)) {
    throw new EmergencyShiftError('ACTION_UNAVAILABLE', 'requirements-unmet');
  }
  const currentUses = episode.actions[action.id]?.uses ?? 0;
  if (currentUses >= (action.maxUses ?? 1)) {
    throw new EmergencyShiftError('ACTION_UNAVAILABLE', 'exhausted');
  }
  const useNumber = currentUses + 1;
  const expected = resolveEventToken(action.order.terminalEvent, useNumber);
  if (report.eventId !== expected) {
    throw new EmergencyShiftError('INVALID_INPUT', `团队回报事件不匹配：期望 ${expected}`);
  }
  const next = clone(state);
  const target = next.episodes[report.episodeId];
  const now = target.clockMin;
  const runtime: EmergencyActionRuntime = {
    status: 'pending',
    uses: useNumber,
    clickedAtMin: now,
  };
  target.actions[action.id] = runtime;
  appendEvent(target, 'terminal', action.order.terminalEvent, now, action.id, expected, report.actor);
  completeAction(target, action, runtime, now, expected);
  fireEventRules(pack, target, action.order.terminalEvent, expected, now);
  evaluateTerminal(next, pack, target, now);
  settleEpisode(next, pack, target, now);
  return next;
}

/**
 * Advances only the selected active case clock. Inactive/untouched cases stay
 * put (team-maintained safe hold in the fiction); there is no wall-clock timer.
 */
export function advanceEmergencyClock(
  state: EmergencyShiftState,
  packInput: EmergencyShiftPack,
  episodeId: EmergencyEpisodeId,
  minutes: number,
): EmergencyShiftState {
  const pack = compileEmergencyShiftPack(packInput);
  ensurePack(state, pack);
  const episode = ensureEpisode(state, episodeId);
  if (state.activeEpisodeId !== episodeId) throw new EmergencyShiftError('ACTION_UNAVAILABLE', 'not-active');
  if (episode.terminal) throw new EmergencyShiftError('ACTION_UNAVAILABLE', 'episode-terminal');
  if (!Number.isSafeInteger(minutes) || minutes <= 0) {
    throw new EmergencyShiftError('INVALID_MINUTES', '主动等待分钟必须是正的安全整数');
  }
  const previousClock = episode.clockMin;
  const next = clone(state);
  const target = next.episodes[episodeId];
  target.clockMin = ensureDuration(target.clockMin, minutes);
  settleEpisode(next, pack, target, previousClock);
  return next;
}

export function acknowledgeEmergencyEducationNotice(state: EmergencyShiftState): EmergencyShiftState {
  if (state.education.firstNoticeShown) return state;
  const next = clone(state);
  next.education.firstNoticeShown = true;
  return next;
}

/** Reopens an already triggered terminal education record. No gameplay fields change. */
export function reopenEmergencyEducation(
  state: EmergencyShiftState,
  packInput: EmergencyShiftPack,
  educationId: string,
): EmergencyShiftState {
  const pack = compileEmergencyShiftPack(packInput);
  ensurePack(state, pack);
  if (!pack.education.some((item) => item.id === educationId)) {
    throw new EmergencyShiftError('UNKNOWN_EDUCATION', `未知科普：${educationId}`);
  }
  const record = state.education.records[educationId];
  if (!record?.triggered) throw new EmergencyShiftError('ACTION_UNAVAILABLE', '科普尚未在终局触发，不能提前打开');
  const next = clone(state);
  const target = next.education.records[educationId];
  if (!target) throw new EmergencyShiftError('UNKNOWN_EDUCATION', `未知科普：${educationId}`);
  target.presentations += 1;
  next.education.openId = educationId;
  return next;
}

/** Skipping/acknowledging is presentation-only; it never scores, heals or advances clocks. */
export function dismissEmergencyEducation(
  state: EmergencyShiftState,
  packInput: EmergencyShiftPack,
  educationId: string,
  disposition: EducationDismissal,
): EmergencyShiftState {
  const pack = compileEmergencyShiftPack(packInput);
  ensurePack(state, pack);
  if (disposition !== 'skipped' && disposition !== 'acknowledged') {
    throw new EmergencyShiftError('INVALID_INPUT', '科普关闭方式只能是 skipped 或 acknowledged');
  }
  if (!pack.education.some((item) => item.id === educationId)) {
    throw new EmergencyShiftError('UNKNOWN_EDUCATION', `未知科普：${educationId}`);
  }
  const record = state.education.records[educationId];
  if (!record?.triggered) throw new EmergencyShiftError('ACTION_UNAVAILABLE', '科普尚未触发');
  const next = clone(state);
  const target = next.education.records[educationId];
  if (!target) throw new EmergencyShiftError('UNKNOWN_EDUCATION', `未知科普：${educationId}`);
  if (disposition === 'skipped') target.skipped = true;
  else target.acknowledged = true;
  if (next.education.openId === educationId) next.education.openId = null;
  return next;
}

export function getEmergencyEducationBinding(
  state: EmergencyShiftState,
  educationId: string,
): EducationPresentationBinding {
  const record = state.education.records[educationId];
  return {
    educationId,
    triggered: record?.triggered ?? false,
    archived: record?.triggered ?? false,
    open: state.education.openId === educationId,
    introSeen: state.education.firstNoticeShown,
    skipped: record?.skipped ?? false,
    acknowledged: record?.acknowledged ?? false,
  };
}

/** The shift closes only after both cases reach a terminal and both EDU records triggered. */
export function isEmergencyShiftComplete(state: EmergencyShiftState): boolean {
  return EMERGENCY_EPISODE_IDS.every((id) => {
    const terminal = state.episodes[id]?.terminal;
    return Boolean(terminal && state.education.records[terminal.educationId]?.triggered);
  });
}

export function getEpisodeTerminalRule(
  pack: EmergencyShiftPack,
  episodeId: EmergencyEpisodeId,
  outcomeRef: string,
): EmergencyTerminalRule | undefined {
  return getEpisodeDefinition(pack, episodeId).terminalRules.find((rule) => rule.outcomeRef === outcomeRef);
}

export type { EmergencyActionOption };
