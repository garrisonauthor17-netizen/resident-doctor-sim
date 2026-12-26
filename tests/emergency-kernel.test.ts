import { describe, expect, it } from 'vitest';
import type { EmergencyActionCommand, EmergencyTeamReport } from '../src/emergency/kernel';
import {
  acknowledgeEmergencyEducationNotice,
  advanceEmergencyClock,
  clickEmergencyAction,
  createEmergencyShiftState,
  dismissEmergencyEducation,
  evaluateEmergencyCondition,
  focusEmergencyEpisode,
  getEmergencyActionAvailability,
  getEmergencyEducationBinding,
  isEmergencyShiftComplete,
  recordEmergencyTeamReport,
  reopenEmergencyEducation,
} from '../src/emergency/kernel';
import { EmergencyShiftError, type EmergencyShiftState } from '../src/emergency/contract';
import { createEmergencyTestPack } from './fixtures/emergencyFixture';

function setup() {
  const pack = createEmergencyTestPack();
  const initial = createEmergencyShiftState(pack);
  const in01 = focusEmergencyEpisode(initial, pack, 'CS-01');
  const in06 = focusEmergencyEpisode(initial, pack, 'CS-06');
  return { pack, initial, in01, in06 };
}

function errorCode(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof EmergencyShiftError ? error.code : `unexpected:${String(error)}`;
  }
  return undefined;
}

const a01: EmergencyActionCommand = { episodeId: 'CS-01', actionId: 'A-OWN-ASSESS' };
const b01Routine: EmergencyActionCommand = { episodeId: 'CS-01', actionId: 'B-OWN-ORDER', optionId: 'routine' };
const b01Escalate: EmergencyActionCommand = { episodeId: 'CS-01', actionId: 'B-OWN-ORDER', optionId: 'escalate' };
const c06Own: EmergencyActionCommand = { episodeId: 'CS-06', actionId: 'C-OWN-ASSESS' };
const c06Repeat: EmergencyActionCommand = { episodeId: 'CS-06', actionId: 'C-ORDER-REPEAT' };

function toRoutineTerminal(pack = createEmergencyTestPack()): { pack: ReturnType<typeof createEmergencyTestPack>; state: EmergencyShiftState } {
  let state = focusEmergencyEpisode(createEmergencyShiftState(pack), pack, 'CS-01');
  state = clickEmergencyAction(state, pack, a01); // 0 → 5
  state = clickEmergencyAction(state, pack, b01Routine); // 5 → 9
  state = advanceEmergencyClock(state, pack, 'CS-01', 6); // 9 → 15, non-final stage only
  state = advanceEmergencyClock(state, pack, 'CS-01', 10); // 15 → 25, terminal
  return { pack, state };
}

describe('P1 emergency shift creation, focus and pure transitions', () => {
  it('creates both cases open at minute zero without auto-focus, auto-choice or invented outcomes', () => {
    const { pack, initial } = setup();
    expect(initial).toMatchObject({
      schemaVersion: 1,
      packId: pack.packId,
      contentVersion: '1.0.0-test',
      activeEpisodeId: null,
      contactOrder: [],
      focusHistory: [],
      nextOrderSeq: 1,
    });
    expect(Object.keys(initial.episodes)).toEqual(['CS-01', 'CS-06']);
    for (const id of ['CS-01', 'CS-06'] as const) {
      expect(initial.episodes[id]).toMatchObject({
        entered: false,
        clockMin: 0,
        values: {},
        records: {},
        actions: {},
        pending: [],
        events: [],
        ledger: [],
        firedRules: [],
      });
      expect(initial.episodes[id].terminal).toBeUndefined();
    }
    expect(initial.education).toEqual({ firstNoticeShown: false, openId: null, records: {} });
    expect(isEmergencyShiftComplete(initial)).toBe(false);
  });

  it('focus is free, recorded once per first contact and never mutates the input state', () => {
    const { pack, initial } = setup();
    const before = structuredClone(initial);
    const first = focusEmergencyEpisode(initial, pack, 'CS-01');
    const again = focusEmergencyEpisode(first, pack, 'CS-01');
    const switched = focusEmergencyEpisode(again, pack, 'CS-06');
    expect(initial).toEqual(before);
    expect(first).not.toBe(initial);
    expect(again.activeEpisodeId).toBe('CS-01');
    expect(again.contactOrder).toEqual(['CS-01']);
    expect(again.focusHistory).toEqual(['CS-01']);
    expect(switched.contactOrder).toEqual(['CS-01', 'CS-06']);
    expect(switched.focusHistory).toEqual(['CS-01', 'CS-06']);
    // First contact is marked once, but switching never changes a clinical field or clock.
    expect(switched.episodes['CS-01']).toEqual({ ...before.episodes['CS-01'], entered: true });
    expect(switched.episodes['CS-06']).toEqual({ ...before.episodes['CS-06'], entered: true });
  });

  it('handles conditions as pure predicates without inventing missing facts', () => {
    const { pack, initial } = setup();
    let state = clickEmergencyAction(focusEmergencyEpisode(initial, pack, 'CS-01'), pack, a01);
    const episode = state.episodes['CS-01'];
    expect(evaluateEmergencyCondition(episode, { kind: 'flag-equals', key: 'assessed', value: true }, 5)).toBe(true);
    expect(evaluateEmergencyCondition(episode, { kind: 'flag-at-least', key: 'completed', value: 1 }, 5)).toBe(true);
    expect(evaluateEmergencyCondition(episode, { kind: 'flag-below', key: 'completed', value: 2 }, 5)).toBe(true);
    expect(evaluateEmergencyCondition(episode, { kind: 'flag-at-least', key: 'missing', value: 0 }, 5)).toBe(false);
    expect(evaluateEmergencyCondition(episode, { kind: 'flag-below', key: 'missing', value: 2 }, 5)).toBe(false);
    expect(evaluateEmergencyCondition(episode, { kind: 'clock-at-least', minute: 5 }, 5)).toBe(true);
    expect(evaluateEmergencyCondition(episode, { kind: 'clock-below', minute: 5 }, 5)).toBe(false);
    expect(
      evaluateEmergencyCondition(
        episode,
        {
          kind: 'all',
          conditions: [
            { kind: 'event-occurs', event: 'T-A1-DONE' },
            {
              kind: 'any',
              conditions: [
                { kind: 'flag-equals', key: 'assessed', value: false },
                { kind: 'not', condition: { kind: 'event-occurs', event: 'T-B3-TERMINAL' } },
              ],
            },
          ],
        },
        5,
      ),
    ).toBe(true);
    state = advanceEmergencyClock(state, pack, 'CS-01', 1);
    expect(state.episodes['CS-01'].clockMin).toBe(6);
  });
});

describe('P1 action outcomes: direct completion, staged result return and deterministic options', () => {
  it('completes a direct R-OWN action after its click duration and exhausts it after one use', () => {
    const { pack, initial } = setup();
    const ready = focusEmergencyEpisode(initial, pack, 'CS-01');
    expect(getEmergencyActionAvailability(ready, pack, 'CS-01', 'A-OWN-ASSESS')).toEqual({
      available: true,
      reason: 'ok',
      eligibleOptionIds: [],
    });
    const before = structuredClone(ready);
    const after = clickEmergencyAction(ready, pack, a01);
    expect(ready).toEqual(before);
    expect(after).not.toBe(ready);
    expect(after.episodes['CS-01']).toMatchObject({
      clockMin: 5,
      values: { assessed: true, completed: 1 },
    });
    expect(after.episodes['CS-01'].actions['A-OWN-ASSESS']).toEqual({
      status: 'completed',
      uses: 1,
      clickedAtMin: 0,
      completedAtMin: 5,
      terminalEvent: 'T-A1-DONE',
    });
    expect(after.episodes['CS-01'].pending).toEqual([]);
    expect(after.episodes['CS-01'].terminal).toBeUndefined();
    expect(after.education).toEqual({ firstNoticeShown: false, openId: null, records: {} });
    expect(after.episodes['CS-01'].ledger).toEqual([
      { atMin: 5, sourceId: 'action:A-OWN-ASSESS', effect: { kind: 'set', key: 'assessed', value: true } },
      { atMin: 5, sourceId: 'action:A-OWN-ASSESS', effect: { kind: 'increment', key: 'completed', by: 1 } },
    ]);
    expect(getEmergencyActionAvailability(after, pack, 'CS-01', 'A-OWN-ASSESS')).toMatchObject({
      available: false,
      reason: 'exhausted',
    });
    expect(errorCode(() => clickEmergencyAction(after, pack, a01))).toBe('ACTION_UNAVAILABLE');
  });

  it('emits click immediately but applies staged order effects only on terminal completion', () => {
    const { pack, initial } = setup();
    let state = clickEmergencyAction(focusEmergencyEpisode(initial, pack, 'CS-01'), pack, a01);
    state = clickEmergencyAction(state, pack, b01Routine);
    let episode = state.episodes['CS-01'];
    expect(episode.clockMin).toBe(9);
    expect(episode.actions['B-OWN-ORDER']).toEqual({
      status: 'pending',
      uses: 1,
      optionId: 'routine',
      clickedAtMin: 5,
    });
    expect(episode.values).toEqual({ assessed: true, completed: 1 });
    expect(episode.events.map((event) => [event.kind, event.eventId, event.atMin])).toEqual([
      ['terminal', 'T-A1-DONE', 5],
      ['click', 'T-B0-CLICK', 5],
    ]);
    expect(episode.ledger).toHaveLength(2);
    expect(getEmergencyActionAvailability(state, pack, 'CS-01', 'B-OWN-ORDER', 'routine')).toMatchObject({
      available: false,
      reason: 'pending',
    });

    state = advanceEmergencyClock(state, pack, 'CS-01', 6); // 15: acknowledgement stage
    episode = state.episodes['CS-01'];
    expect(episode.clockMin).toBe(15);
    expect(episode.actions['B-OWN-ORDER']?.status).toBe('pending');
    expect(episode.pending).toEqual([
      { orderSeq: 2, actionId: 'B-OWN-ORDER', useNumber: 1, stageIndex: 1, dueAtMin: 25 },
    ]);
    expect(episode.values).toEqual({ assessed: true, completed: 1 });
    expect(episode.ledger).toHaveLength(2);
    expect(episode.events.at(-1)).toMatchObject({ kind: 'stage', eventId: 'T-B1-ACK', template: 'T-B1-ACK', atMin: 15 });
    expect(episode.terminal).toBeUndefined();
    expect(state.education.records).toEqual({});

    state = advanceEmergencyClock(state, pack, 'CS-01', 9); // 24: not due yet
    expect(state.episodes['CS-01'].actions['B-OWN-ORDER']?.status).toBe('pending');
    expect(state.episodes['CS-01'].values).toEqual({ assessed: true, completed: 1 });

    state = advanceEmergencyClock(state, pack, 'CS-01', 1); // 25: terminal result
    episode = state.episodes['CS-01'];
    expect(episode.clockMin).toBe(25);
    expect(episode.pending).toEqual([]);
    expect(episode.actions['B-OWN-ORDER']).toEqual({
      status: 'completed',
      uses: 1,
      optionId: 'routine',
      clickedAtMin: 5,
      completedAtMin: 25,
      terminalEvent: 'T-B3-TERMINAL',
    });
    expect(episode.values).toEqual({ assessed: true, completed: 2, route: 'routine' });
    expect(episode.terminal).toEqual({
      ruleId: 'R01-TO-STABLE',
      outcomeRef: 'OUT-01-STABLE',
      educationId: 'EDU-01-STABLE',
      atMin: 25,
    });
    expect(episode.events.at(-1)).toMatchObject({
      kind: 'terminal',
      eventId: 'T-B3-TERMINAL',
      actionId: 'B-OWN-ORDER',
      atMin: 25,
    });
    expect(state.education.openId).toBe('EDU-01-STABLE');
    expect(state.education.records['EDU-01-STABLE']).toEqual({
      triggered: true,
      presentations: 1,
      skipped: false,
      acknowledged: false,
    });
  });

  it('requires an eligible discrete option; evidence tags never cast a score or auto-pick', () => {
    const { pack, initial } = setup();
    const ready = focusEmergencyEpisode(initial, pack, 'CS-01');
    const before = structuredClone(ready);
    expect(getEmergencyActionAvailability(ready, pack, 'CS-01', 'B-OWN-ORDER')).toMatchObject({
      available: false,
      reason: 'option-required',
      eligibleOptionIds: ['routine'],
    });
    expect(getEmergencyActionAvailability(ready, pack, 'CS-01', 'B-OWN-ORDER', 'escalate')).toMatchObject({
      available: false,
      reason: 'option-locked',
      eligibleOptionIds: ['routine'],
    });
    expect(getEmergencyActionAvailability(ready, pack, 'CS-01', 'B-OWN-ORDER', 'made-up')).toMatchObject({
      available: false,
      reason: 'unknown-option',
    });
    for (const command of [
      { episodeId: 'CS-01', actionId: 'B-OWN-ORDER' },
      b01Escalate,
      { episodeId: 'CS-01', actionId: 'B-OWN-ORDER', optionId: 'made-up' },
    ] satisfies EmergencyActionCommand[]) {
      expect(errorCode(() => clickEmergencyAction(ready, pack, command))).toBe('OPTION_INVALID');
    }
    expect(ready).toEqual(before);
    expect(pack.actions[1]?.options?.map((option) => option.evidenceTag)).toEqual(['acceptable', 'conditional']);
  });

  it('on an escalating route fires event consequence rules before terminal selection and opens the matching education', () => {
    const { pack, initial } = setup();
    let state = clickEmergencyAction(focusEmergencyEpisode(initial, pack, 'CS-01'), pack, a01);
    expect(getEmergencyActionAvailability(state, pack, 'CS-01', 'B-OWN-ORDER', 'escalate')).toMatchObject({
      available: true,
      eligibleOptionIds: ['routine', 'escalate'],
    });
    state = clickEmergencyAction(state, pack, b01Escalate);
    expect(state.episodes['CS-01'].values).toEqual({ assessed: true, completed: 1 });
    state = advanceEmergencyClock(state, pack, 'CS-01', 16); // 9 → 25, stage at 15 then terminal at 25
    const episode = state.episodes['CS-01'];
    expect(episode.clockMin).toBe(25);
    expect(episode.values).toEqual({
      assessed: true,
      completed: 2,
      route: 'escalate',
      burden: 2,
    });
    expect(episode.records.alerts).toEqual(['R01-TERMINAL']);
    expect(episode.terminal).toMatchObject({ ruleId: 'R01-TO-WARN', outcomeRef: 'OUT-01-WARN', educationId: 'EDU-01-WARN' });
    expect(episode.firedRules).toEqual(['R01-COST']);
    expect(episode.events.slice(-2).map((event) => event.kind)).toEqual(['terminal', 'rule-fired']);
    expect(episode.ledger.filter((entry) => entry.sourceId === 'rule:R01-COST')).toHaveLength(2);
    expect(state.education.openId).toBe('EDU-01-WARN');
    expect(state.education.records['EDU-01-STABLE']).toBeUndefined();
  });

  it('chooses the first satisfied terminal rule when more than one would match', () => {
    const pack = createEmergencyTestPack();
    // Variant: both rules match only after the routine completion event; declaration order decides.
    pack.episodes[0]!.terminalRules[0]!.when = [{ kind: 'event-occurs', event: 'T-B3-TERMINAL' }];
    const { state } = toRoutineTerminal(pack);
    expect(state.episodes['CS-01'].terminal).toMatchObject({ ruleId: 'R01-TO-WARN', outcomeRef: 'OUT-01-WARN' });
    expect(state.episodes['CS-01'].terminal?.ruleId).toBe(pack.episodes[0]!.terminalRules[0]!.id);
    expect(state.education.records['EDU-01-STABLE']).toBeUndefined();
  });
});

describe('P1 time, repeated orders, team reports and cross-case isolation', () => {
  it('fires a clock consequence once when its threshold is reached and never repeats it', () => {
    const { pack, initial } = setup();
    let state = clickEmergencyAction(focusEmergencyEpisode(initial, pack, 'CS-01'), pack, a01);
    state = advanceEmergencyClock(state, pack, 'CS-01', 9); // 5 → 14: below threshold
    expect(state.episodes['CS-01'].firedRules).toEqual([]);
    expect(state.episodes['CS-01'].values).toEqual({ assessed: true, completed: 1 });
    state = advanceEmergencyClock(state, pack, 'CS-01', 1); // 14 → 15
    let episode = state.episodes['CS-01'];
    expect(episode.values).toEqual({ assessed: true, completed: 1, overdue: true, burden: 1 });
    expect(episode.records.alerts).toEqual(['R01-CLOCK']);
    expect(episode.firedRules).toEqual(['R01-CLOCK']);
    expect(episode.terminal).toBeUndefined();
    expect(state.education.records).toEqual({});
    expect(episode.ledger.at(-1)).toMatchObject({ sourceId: 'rule:R01-CLOCK', atMin: 15 });
    state = advanceEmergencyClock(state, pack, 'CS-01', 10); // 15 → 25
    episode = state.episodes['CS-01'];
    expect(episode.values.burden).toBe(1);
    expect(episode.records.alerts).toEqual(['R01-CLOCK']);
    expect(episode.ledger.filter((entry) => entry.sourceId === 'rule:R01-CLOCK')).toHaveLength(3);
  });

  it('supports repeated staged orders with concrete {n} events, one consequence firing and exhausted maxUses', () => {
    const pack = createEmergencyTestPack();
    let state = focusEmergencyEpisode(createEmergencyShiftState(pack), pack, 'CS-06');
    state = clickEmergencyAction(state, pack, c06Repeat);
    expect(state.episodes['CS-06'].actions['C-ORDER-REPEAT']).toMatchObject({ status: 'pending', uses: 1, clickedAtMin: 0 });
    expect(state.episodes['CS-06'].values).toEqual({});
    expect(getEmergencyActionAvailability(state, pack, 'CS-06', 'C-ORDER-REPEAT')).toMatchObject({ reason: 'pending' });
    state = advanceEmergencyClock(state, pack, 'CS-06', 5);
    expect(state.episodes['CS-06'].events.at(-1)).toMatchObject({ kind: 'stage', eventId: 'T-C2-STAGE1', atMin: 5 });
    expect(state.episodes['CS-06'].values).toEqual({});
    expect(state.episodes['CS-06'].firedRules).toEqual([]);
    state = advanceEmergencyClock(state, pack, 'CS-06', 7);
    let episode = state.episodes['CS-06'];
    expect(episode.clockMin).toBe(12);
    expect(episode.actions['C-ORDER-REPEAT']).toEqual({
      status: 'completed',
      uses: 1,
      clickedAtMin: 0,
      completedAtMin: 12,
      terminalEvent: 'T-C2-REPEAT-1',
    });
    expect(episode.values).toEqual({ repeatDone: 1 });
    expect(episode.records).toEqual({ repeats: ['repeat-done'], repeatRule: ['fired'] });
    expect(episode.events.find((event) => event.kind === 'terminal')).toMatchObject({
      eventId: 'T-C2-REPEAT-1',
      template: 'T-C2-REPEAT-{n}',
      atMin: 12,
    });
    expect(episode.firedRules).toEqual(['R06-REPEAT-RECORD']);
    expect(episode.terminal).toBeUndefined();
    expect(state.education.records).toEqual({});
    expect(getEmergencyActionAvailability(state, pack, 'CS-06', 'C-ORDER-REPEAT')).toMatchObject({
      available: true,
      reason: 'ok',
    });

    state = clickEmergencyAction(state, pack, c06Repeat);
    expect(state.episodes['CS-06'].actions['C-ORDER-REPEAT']).toMatchObject({
      status: 'pending',
      uses: 2,
      clickedAtMin: 12,
    });
    expect(state.episodes['CS-06'].actions['C-ORDER-REPEAT']?.completedAtMin).toBeUndefined();
    state = advanceEmergencyClock(state, pack, 'CS-06', 5); // 12 → 17
    expect(state.episodes['CS-06'].events.at(-1)).toMatchObject({ kind: 'stage', eventId: 'T-C2-STAGE1', atMin: 17 });
    expect(state.episodes['CS-06'].values).toEqual({ repeatDone: 1 });
    state = advanceEmergencyClock(state, pack, 'CS-06', 7); // 17 → 24
    episode = state.episodes['CS-06'];
    expect(episode.clockMin).toBe(24);
    expect(episode.actions['C-ORDER-REPEAT']).toMatchObject({
      status: 'completed',
      uses: 2,
      completedAtMin: 24,
      terminalEvent: 'T-C2-REPEAT-2',
    });
    expect(episode.values).toEqual({ repeatDone: 2 });
    expect(episode.records.repeats).toEqual(['repeat-done', 'repeat-done']);
    expect(episode.records.repeatRule).toEqual(['fired']);
    expect(episode.ledger.filter((entry) => entry.sourceId === 'rule:R06-REPEAT-RECORD')).toHaveLength(1);
    expect(episode.terminal).toMatchObject({ ruleId: 'R06-HARD', outcomeRef: 'OUT-06-HARD', atMin: 24 });
    expect(episode.terminal?.educationId).toBe('EDU-06-HARD');
    expect(state.education.openId).toBe('EDU-06-HARD');
  });

  it('returns exhausted when uses are spent without a terminal, and keeps the case open-ended', () => {
    const pack = createEmergencyTestPack();
    // Variant with no satisfiable terminal yet: exhaustion must not fabricate an ending.
    pack.episodes[1]!.terminalRules = [
      {
        id: 'R06-NEVER',
        when: [{ kind: 'flag-equals', key: 'neverSet', value: true }],
        outcomeRef: 'OUT-06-OPEN',
        educationId: 'EDU-06-STABLE',
      },
    ];
    let state = focusEmergencyEpisode(createEmergencyShiftState(pack), pack, 'CS-06');
    for (const start of [0, 12]) {
      state = clickEmergencyAction(state, pack, c06Repeat);
      state = advanceEmergencyClock(state, pack, 'CS-06', 12);
      expect(state.episodes['CS-06'].clockMin).toBe(start + 12);
      expect(state.episodes['CS-06'].terminal).toBeUndefined();
    }
    expect(state.episodes['CS-06'].actions['C-ORDER-REPEAT']).toMatchObject({ status: 'completed', uses: 2 });
    expect(state.episodes['CS-06'].values.repeatDone).toBe(2);
    expect(getEmergencyActionAvailability(state, pack, 'CS-06', 'C-ORDER-REPEAT')).toMatchObject({
      available: false,
      reason: 'exhausted',
    });
    expect(errorCode(() => clickEmergencyAction(state, pack, c06Repeat))).toBe('ACTION_UNAVAILABLE');
    expect(state.education.records).toEqual({});
    expect(isEmergencyShiftComplete(state)).toBe(false);
  });

  it('never lets the player click TEAM-ONLY actions; only authenticated executor reports settle them without time passing', () => {
    const { pack, initial } = setup();
    const teamCommand: EmergencyActionCommand = { episodeId: 'CS-06', actionId: 'C-TEAM-REPORT' };
    let state = focusEmergencyEpisode(initial, pack, 'CS-06');
    state = advanceEmergencyClock(state, pack, 'CS-06', 7);
    expect(getEmergencyActionAvailability(state, pack, 'CS-06', 'C-TEAM-REPORT')).toMatchObject({
      available: false,
      reason: 'team-only-not-clickable',
    });
    expect(errorCode(() => clickEmergencyAction(state, pack, teamCommand))).toBe('ACTION_UNAVAILABLE');
    const wrongActor: EmergencyTeamReport = { ...teamCommand, actor: 'PLAYER', eventId: 'T-LAB-REPORT' };
    const wrongEvent: EmergencyTeamReport = { ...teamCommand, actor: 'LAB_TEAM', eventId: 'T-LAB-REPORT-WRONG' };
    expect(errorCode(() => recordEmergencyTeamReport(state, pack, wrongActor))).toBe('INVALID_ACTOR');
    expect(errorCode(() => recordEmergencyTeamReport(state, pack, wrongEvent))).toBe('INVALID_INPUT');
    expect(state.episodes['CS-06'].clockMin).toBe(7);
    expect(state.episodes['CS-06'].actions['C-TEAM-REPORT']).toBeUndefined();

    const delivered = recordEmergencyTeamReport(state, pack, {
      ...teamCommand,
      actor: 'LAB_TEAM',
      eventId: 'T-LAB-REPORT',
    });
    expect(state.episodes['CS-06'].actions['C-TEAM-REPORT']).toBeUndefined();
    const episode = delivered.episodes['CS-06'];
    expect(episode.clockMin).toBe(7);
    expect(episode.actions['C-TEAM-REPORT']).toEqual({
      status: 'completed',
      uses: 1,
      clickedAtMin: 7,
      completedAtMin: 7,
      terminalEvent: 'T-LAB-REPORT',
    });
    expect(episode.values).toEqual({ labReports: 1 });
    expect(episode.records.reports).toEqual(['lab-received']);
    expect(episode.events).toEqual([
      {
        seq: 1,
        kind: 'terminal',
        eventId: 'T-LAB-REPORT',
        template: 'T-LAB-REPORT',
        atMin: 7,
        actionId: 'C-TEAM-REPORT',
        actor: 'LAB_TEAM',
      },
    ]);
    expect(episode.terminal).toBeUndefined();
    expect(errorCode(() => recordEmergencyTeamReport(delivered, pack, {
      ...teamCommand,
      actor: 'LAB_TEAM',
      eventId: 'T-LAB-REPORT',
    }))).toBe('ACTION_UNAVAILABLE');
    expect(delivered.episodes['CS-06'].values.labReports).toBe(1);
  });

  it('accepts an external team report while another case is focused and keeps clocks independent', () => {
    const { pack, initial } = setup();
    const on01 = clickEmergencyAction(focusEmergencyEpisode(initial, pack, 'CS-01'), pack, a01);
    const reported = recordEmergencyTeamReport(on01, pack, {
      episodeId: 'CS-06',
      actionId: 'C-TEAM-REPORT',
      actor: 'LAB_TEAM',
      eventId: 'T-LAB-REPORT',
    });
    expect(reported.activeEpisodeId).toBe('CS-01');
    expect(reported.episodes['CS-01']).toEqual(on01.episodes['CS-01']);
    expect(reported.episodes['CS-06'].clockMin).toBe(0);
    expect(reported.episodes['CS-06'].values).toEqual({ labReports: 1 });
    expect(reported.episodes['CS-06'].entered).toBe(false);
    expect(on01.episodes['CS-06'].actions).toEqual({});
  });

  it('rejects actions on an unfocused case without side effects and preserves pending stages across free focus switches', () => {
    const { pack, initial } = setup();
    const on01 = clickEmergencyAction(focusEmergencyEpisode(initial, pack, 'CS-01'), pack, a01);
    expect(getEmergencyActionAvailability(on01, pack, 'CS-06', 'C-OWN-ASSESS')).toMatchObject({
      available: false,
      reason: 'not-active',
    });
    expect(errorCode(() => clickEmergencyAction(on01, pack, c06Own))).toBe('ACTION_UNAVAILABLE');
    expect(on01.episodes['CS-06']).toEqual(initial.episodes['CS-06']);

    let state = clickEmergencyAction(on01, pack, b01Routine); // 5 → 9
    state = advanceEmergencyClock(state, pack, 'CS-01', 6); // 15: pending second stage due 25
    const pendingBeforeSwitch = structuredClone(state.episodes['CS-01']);
    state = focusEmergencyEpisode(state, pack, 'CS-06');
    expect(state.episodes['CS-01']).toEqual(pendingBeforeSwitch);
    state = clickEmergencyAction(state, pack, c06Own);
    expect(state.episodes['CS-06'].clockMin).toBe(2);
    expect(state.episodes['CS-06'].values).toEqual({ cAssessed: true, cCount: 1 });
    expect(state.episodes['CS-01']).toEqual(pendingBeforeSwitch);
    state = advanceEmergencyClock(state, pack, 'CS-06', 13);
    expect(state.episodes['CS-06'].clockMin).toBe(15);
    expect(state.episodes['CS-06'].values).toEqual({ cAssessed: true, cCount: 1 });
    expect(state.episodes['CS-01']).toEqual(pendingBeforeSwitch);

    state = focusEmergencyEpisode(state, pack, 'CS-01');
    expect(state.activeEpisodeId).toBe('CS-01');
    expect(state.contactOrder).toEqual(['CS-01', 'CS-06']);
    expect(state.focusHistory).toEqual(['CS-01', 'CS-06', 'CS-01']);
    expect(state.episodes['CS-01'].actions['B-OWN-ORDER']?.status).toBe('pending');
    state = advanceEmergencyClock(state, pack, 'CS-01', 10); // 15 → 25
    expect(state.episodes['CS-01'].terminal?.outcomeRef).toBe('OUT-01-STABLE');
    expect(state.episodes['CS-01'].clockMin).toBe(25);
    expect(state.episodes['CS-06'].clockMin).toBe(15);
    expect(state.episodes['CS-06'].values).toEqual({ cAssessed: true, cCount: 1 });
    expect(state.education.records['EDU-06-HARD']).toBeUndefined();
  });

  it('matures both cases only when demanded, and a terminal case rejects further actions/time changes', () => {
    const { state } = toRoutineTerminal();
    const terminal = state.episodes['CS-01'];
    expect(errorCode(() => advanceEmergencyClock(state, createEmergencyTestPack(), 'CS-01', 1))).toBe('ACTION_UNAVAILABLE');
    expect(errorCode(() => clickEmergencyAction(state, createEmergencyTestPack(), b01Routine))).toBe('ACTION_UNAVAILABLE');
    expect(getEmergencyActionAvailability(state, createEmergencyTestPack(), 'CS-01', 'B-OWN-ORDER', 'routine')).toMatchObject({
      available: false,
      reason: 'episode-terminal',
    });
    expect(state.episodes['CS-01']).toEqual(terminal);
    expect(isEmergencyShiftComplete(state)).toBe(false);
    expect(state.episodes['CS-06'].terminal).toBeUndefined();
  });

  it('supports a mixed R-ACTIVATE/TEAM-ONLY declaration as a staged order that only settles on the terminal stage', () => {
    const { pack, initial } = setup();
    let state = focusEmergencyEpisode(initial, pack, 'CS-06');
    const command: EmergencyActionCommand = { episodeId: 'CS-06', actionId: 'C-MIXED-REQUEST' };
    expect(getEmergencyActionAvailability(state, pack, 'CS-06', 'C-MIXED-REQUEST')).toMatchObject({ available: true });
    state = clickEmergencyAction(state, pack, command);
    expect(state.episodes['CS-06'].actions['C-MIXED-REQUEST']).toMatchObject({ status: 'pending', uses: 1 });
    expect(state.episodes['CS-06'].values).toEqual({});
    state = advanceEmergencyClock(state, pack, 'CS-06', 3);
    expect(state.episodes['CS-06'].values).toEqual({});
    expect(state.episodes['CS-06'].actions['C-MIXED-REQUEST']?.status).toBe('pending');
    state = advanceEmergencyClock(state, pack, 'CS-06', 1);
    expect(state.episodes['CS-06'].values).toEqual({ mixedRequestDone: true });
    expect(state.episodes['CS-06'].actions['C-MIXED-REQUEST']?.status).toBe('completed');
    expect(state.episodes['CS-06'].terminal).toBeUndefined();
  });
});

describe('P1 B-plan terminal education and persistence-safe memory', () => {
  it('opens education once on termination, lets the player skip/reopen/acknowledge without changing clinical state', () => {
    const { pack, state } = toRoutineTerminal();
    expect(state.education).toEqual({
      firstNoticeShown: false,
      openId: 'EDU-01-STABLE',
      records: {
        'EDU-01-STABLE': { triggered: true, presentations: 1, skipped: false, acknowledged: false },
      },
    });
    expect(getEmergencyEducationBinding(state, 'EDU-01-STABLE')).toEqual({
      educationId: 'EDU-01-STABLE',
      triggered: true,
      archived: true,
      open: true,
      introSeen: false,
      skipped: false,
      acknowledged: false,
    });
    const originalEpisodes = structuredClone(state.episodes);
    const acked = acknowledgeEmergencyEducationNotice(state);
    expect(acked.education.firstNoticeShown).toBe(true);
    expect(acked.education.records).toEqual(state.education.records);
    expect(acked.episodes).toEqual(originalEpisodes);
    expect(acknowledgeEmergencyEducationNotice(acked)).toBe(acked);

    const skipped = dismissEmergencyEducation(acked, pack, 'EDU-01-STABLE', 'skipped');
    expect(skipped.education.openId).toBeNull();
    expect(skipped.education.records['EDU-01-STABLE']).toEqual({
      triggered: true,
      presentations: 1,
      skipped: true,
      acknowledged: false,
    });
    expect(skipped.episodes).toEqual(originalEpisodes);
    expect(getEmergencyEducationBinding(skipped, 'EDU-01-STABLE')).toMatchObject({
      triggered: true,
      archived: true,
      open: false,
      introSeen: true,
      skipped: true,
      acknowledged: false,
    });
    expect(isEmergencyShiftComplete(skipped)).toBe(false);

    const reopened = reopenEmergencyEducation(skipped, pack, 'EDU-01-STABLE');
    expect(reopened.education.openId).toBe('EDU-01-STABLE');
    expect(reopened.education.firstNoticeShown).toBe(true);
    expect(reopened.education.records['EDU-01-STABLE']).toEqual({
      triggered: true,
      presentations: 2,
      skipped: true,
      acknowledged: false,
    });
    expect(reopened.episodes).toEqual(originalEpisodes);
    expect(getEmergencyEducationBinding(reopened, 'EDU-01-STABLE')).toMatchObject({ open: true, introSeen: true });

    const acknowledged = dismissEmergencyEducation(reopened, pack, 'EDU-01-STABLE', 'acknowledged');
    expect(acknowledged.education.openId).toBeNull();
    expect(acknowledged.education.records['EDU-01-STABLE']).toEqual({
      triggered: true,
      presentations: 2,
      skipped: true,
      acknowledged: true,
    });
    expect(acknowledged.episodes).toEqual(originalEpisodes);
    expect(errorCode(() => reopenEmergencyEducation(acknowledged, pack, 'EDU-06-HARD'))).toBe('ACTION_UNAVAILABLE');
    expect(errorCode(() => reopenEmergencyEducation(acknowledged, pack, 'EDU-UNKNOWN'))).toBe('UNKNOWN_EDUCATION');
    expect(errorCode(() => dismissEmergencyEducation(acknowledged, pack, 'EDU-UNKNOWN', 'skipped'))).toBe('UNKNOWN_EDUCATION');
  });

  it('completes the shift only after both cases reach terminal education and keeps prior terminal records reopenable', () => {
    const { pack, state: after01 } = toRoutineTerminal();
    let state = acknowledgeEmergencyEducationNotice(after01);
    state = dismissEmergencyEducation(state, pack, 'EDU-01-STABLE', 'skipped');
    expect(isEmergencyShiftComplete(state)).toBe(false);
    state = focusEmergencyEpisode(state, pack, 'CS-06');
    state = recordEmergencyTeamReport(state, pack, {
      episodeId: 'CS-06',
      actionId: 'C-TEAM-REPORT',
      actor: 'LAB_TEAM',
      eventId: 'T-LAB-REPORT',
    });
    state = clickEmergencyAction(state, pack, c06Repeat);
    state = advanceEmergencyClock(state, pack, 'CS-06', 12);
    expect(state.episodes['CS-06'].terminal).toEqual({
      ruleId: 'R06-STABLE',
      outcomeRef: 'OUT-06-STABLE',
      educationId: 'EDU-06-STABLE',
      atMin: 12,
    });
    expect(state.education.openId).toBe('EDU-06-STABLE');
    expect(state.education.firstNoticeShown).toBe(true);
    expect(state.education.records['EDU-01-STABLE']).toMatchObject({ skipped: true, presentations: 1 });
    expect(state.education.records['EDU-06-STABLE']).toEqual({
      triggered: true,
      presentations: 1,
      skipped: false,
      acknowledged: false,
    });
    expect(isEmergencyShiftComplete(state)).toBe(true);
    const clinicalBeforeReopen = {
      ep01: structuredClone(state.episodes['CS-01']),
      ep06: structuredClone(state.episodes['CS-06']),
    };
    state = dismissEmergencyEducation(state, pack, 'EDU-06-STABLE', 'skipped');
    state = reopenEmergencyEducation(state, pack, 'EDU-01-STABLE');
    expect(state.education.openId).toBe('EDU-01-STABLE');
    expect(state.education.records['EDU-01-STABLE']).toEqual({
      triggered: true,
      presentations: 2,
      skipped: true,
      acknowledged: false,
    });
    expect(state.episodes['CS-01']).toEqual(clinicalBeforeReopen.ep01);
    expect(state.episodes['CS-06']).toEqual(clinicalBeforeReopen.ep06);
    expect(isEmergencyShiftComplete(state)).toBe(true);
    expect(getEmergencyEducationBinding(state, 'EDU-06-STABLE')).toMatchObject({ skipped: true, open: false });
  });
});

describe('P1 error boundaries and pack identity', () => {
  it('rejects unknown/mismatched actions, incompatible pack versions and invalid waits', () => {
    const { pack, initial } = setup();
    expect(errorCode(() => clickEmergencyAction(initial, pack, { episodeId: 'CS-01', actionId: 'NOPE' }))).toBe('UNKNOWN_ACTION');
    expect(errorCode(() => clickEmergencyAction(initial, pack, { episodeId: 'CS-06', actionId: 'A-OWN-ASSESS' }))).toBe('ACTION_UNAVAILABLE');
    expect(errorCode(() => advanceEmergencyClock(initial, pack, 'CS-01', 1))).toBe('ACTION_UNAVAILABLE');
    const active = focusEmergencyEpisode(initial, pack, 'CS-01');
    for (const minutes of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(errorCode(() => advanceEmergencyClock(active, pack, 'CS-01', minutes))).toBe('INVALID_MINUTES');
    }
    const otherVersion = createEmergencyTestPack();
    otherVersion.release = { ...otherVersion.release, contentVersion: '2.0.0-test' };
    expect(errorCode(() => getEmergencyActionAvailability(active, otherVersion, 'CS-01', 'A-OWN-ASSESS'))).toBe('PACK_MISMATCH');
    expect(errorCode(() => clickEmergencyAction(active, otherVersion, a01))).toBe('PACK_MISMATCH');
    expect(errorCode(() => focusEmergencyEpisode(active, otherVersion, 'CS-06'))).toBe('PACK_MISMATCH');
    expect(errorCode(() => advanceEmergencyClock(active, otherVersion, 'CS-01', 1))).toBe('PACK_MISMATCH');
    expect(active).toEqual(focusEmergencyEpisode(initial, pack, 'CS-01'));
  });
});

describe('P1 logical-time causality under large waits', () => {
  it('fires an already eligible clock consequence at its threshold before a later terminal event', () => {
    const pack = createEmergencyTestPack();
    const clockRule = pack.rules.find((rule) => rule.id === 'R01-CLOCK')!;
    clockRule.when = [{ kind: 'flag-equals', key: 'assessed', value: true }];
    let state = focusEmergencyEpisode(createEmergencyShiftState(pack), pack, 'CS-01');
    state = clickEmergencyAction(state, pack, a01); // 0 → 5
    state = clickEmergencyAction(state, pack, b01Routine); // 5 → 9, result awaited at 25
    state = advanceEmergencyClock(state, pack, 'CS-01', 16); // one jump: 9 → 25
    const episode = state.episodes['CS-01'];

    expect(episode.terminal).toMatchObject({ ruleId: 'R01-TO-STABLE', atMin: 25 });
    expect(episode.firedRules).toContain('R01-CLOCK');
    expect(episode.ledger.find((entry) => entry.sourceId === 'rule:R01-CLOCK')).toMatchObject({
      atMin: 15,
      effect: { kind: 'set', key: 'overdue', value: true },
    });
    const firedAt = episode.events.findIndex(
      (event) => event.kind === 'rule-fired' && event.eventId === 'rule:R01-CLOCK',
    );
    const terminalAt = episode.events.findIndex((event) => event.eventId === 'T-B3-TERMINAL');
    expect(firedAt).toBeGreaterThanOrEqual(0);
    expect(terminalAt).toBeGreaterThan(firedAt);
    expect(episode.events[firedAt]?.atMin).toBe(15);
  });

  it('re-evaluates a not-yet-satisfied clock rule after a returned stage event, then fires it at that checkpoint', () => {
    const pack = createEmergencyTestPack();
    const clockRule = pack.rules.find((rule) => rule.id === 'R01-CLOCK')!;
    clockRule.trigger = { kind: 'clock', atMin: 12 };
    clockRule.when = [{ kind: 'flag-equals', key: 'ready', value: true }];
    pack.rules.push({
      id: 'R01-READY',
      episodeId: 'CS-01',
      trigger: { kind: 'event', event: 'T-B1-ACK' },
      effects: [{ kind: 'set', key: 'ready', value: true }],
    });
    let state = focusEmergencyEpisode(createEmergencyShiftState(pack), pack, 'CS-01');
    state = clickEmergencyAction(state, pack, a01);
    state = clickEmergencyAction(state, pack, b01Routine); // stage 1 due at 15, terminal at 25
    state = advanceEmergencyClock(state, pack, 'CS-01', 6); // 9 → 15
    const episode = state.episodes['CS-01'];

    expect(episode.terminal).toBeUndefined();
    expect(episode.firedRules).toEqual(['R01-READY', 'R01-CLOCK']);
    expect(episode.ledger.find((entry) => entry.sourceId === 'rule:R01-CLOCK')?.atMin).toBe(15);
    const stageIndex = episode.events.findIndex((event) => event.kind === 'stage');
    const clockIndex = episode.events.findIndex(
      (event) => event.kind === 'rule-fired' && event.eventId === 'rule:R01-CLOCK',
    );
    expect(clockIndex).toBeGreaterThan(stageIndex);
  });

  it('rejects an unknown runtime dismissal disposition without mutating the triggered record', () => {
    const { pack, state } = toRoutineTerminal();
    const invalid = 'dismissed' as unknown as Parameters<typeof dismissEmergencyEducation>[3];
    expect(errorCode(() => dismissEmergencyEducation(state, pack, 'EDU-01-STABLE', invalid))).toBe('INVALID_INPUT');
    expect(state.education.records['EDU-01-STABLE']).toMatchObject({
      triggered: true,
      presentations: 1,
      skipped: false,
      acknowledged: false,
    });
    expect(state.education.openId).toBe('EDU-01-STABLE');
  });
});
