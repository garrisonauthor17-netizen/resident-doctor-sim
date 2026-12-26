import type { EmergencyShiftPack } from '../../src/emergency/contract';

/**
 * Synthetic, non-clinical protocol fixture. Every identifier/contentRef is an
 * opaque test token: there are no patients, medicines, doses or medical prose.
 */
export function createEmergencyTestPack(): EmergencyShiftPack {
  return {
    schemaVersion: 1,
    kind: 'p1-first-emergency-day-shift',
    packId: 'SYNTHETIC-EMERGENCY-PROTOCOL-V1',
    release: {
      track: 'P0',
      trajectoryVersion: 'TRAJ-FIXTURE-1',
      contentVersion: '1.0.0-test',
      origin: 'synthetic-test-fixture',
      reviewStatus: 'synthetic-fixture',
      trajectoryManifestHash: null,
      narrativeLockHash: null,
      medicalEducationHash: null,
      contentHash: null,
    },
    setting: { department: 'emergency', shiftKind: 'day', ordinal: 1 },
    episodes: [
      {
        id: 'CS-01',
        terminalRules: [
          {
            id: 'R01-TO-WARN',
            when: [
              { kind: 'flag-equals', key: 'route', value: 'escalate' },
              { kind: 'event-occurs', event: 'T-B3-TERMINAL' },
            ],
            outcomeRef: 'OUT-01-WARN',
            educationId: 'EDU-01-WARN',
          },
          {
            id: 'R01-TO-STABLE',
            when: [
              { kind: 'flag-equals', key: 'route', value: 'routine' },
              { kind: 'flag-equals', key: 'assessed', value: true },
              { kind: 'event-occurs', event: 'T-B3-TERMINAL' },
            ],
            outcomeRef: 'OUT-01-STABLE',
            educationId: 'EDU-01-STABLE',
          },
        ],
      },
      {
        id: 'CS-06',
        terminalRules: [
          {
            id: 'R06-HARD',
            when: [{ kind: 'event-occurs', event: 'T-C2-REPEAT-2' }],
            outcomeRef: 'OUT-06-HARD',
            educationId: 'EDU-06-HARD',
          },
          {
            id: 'R06-STABLE',
            when: [
              { kind: 'event-occurs', event: 'T-C2-REPEAT-1' },
              { kind: 'flag-equals', key: 'labReports', value: 1 },
            ],
            outcomeRef: 'OUT-06-STABLE',
            educationId: 'EDU-06-STABLE',
          },
        ],
      },
    ],
    actions: [
      {
        id: 'A-OWN-ASSESS',
        episodeId: 'CS-01',
        category: 'assessment',
        permissions: ['R-OWN'],
        executors: ['PLAYER'],
        order: {
          mode: 'direct',
          terminalEvent: 'T-A1-DONE',
          terminalState: 'DIRECT_COMPLETED',
          clickDurationMin: 5,
        },
        effects: [
          { kind: 'set', key: 'assessed', value: true },
          { kind: 'increment', key: 'completed', by: 1 },
        ],
      },
      {
        id: 'B-OWN-ORDER',
        episodeId: 'CS-01',
        category: 'other',
        permissions: ['R-ACTIVATE'],
        executors: ['NURSE'],
        order: {
          mode: 'staged',
          clickEvent: 'T-B0-CLICK',
          clickState: 'ORDER_SENT',
          clickDurationMin: 4,
          stages: [
            { event: 'T-B1-ACK', afterMin: 10 },
            { event: 'T-B3-TERMINAL', afterMin: 20 },
          ],
          terminalEvent: 'T-B3-TERMINAL',
          terminalState: 'ORDER_COMPLETED',
        },
        options: [
          {
            id: 'routine',
            contentRef: 'FIXTURE-B-ROUTINE',
            evidenceTag: 'acceptable',
            effects: [{ kind: 'set', key: 'route', value: 'routine' }],
          },
          {
            id: 'escalate',
            contentRef: 'FIXTURE-B-ESCALATE',
            evidenceTag: 'conditional',
            requires: [{ kind: 'flag-equals', key: 'assessed', value: true }],
            effects: [{ kind: 'set', key: 'route', value: 'escalate' }],
          },
        ],
        effects: [{ kind: 'increment', key: 'completed', by: 1 }],
      },
      {
        id: 'C-OWN-ASSESS',
        episodeId: 'CS-06',
        category: 'assessment',
        permissions: ['R-OWN'],
        executors: ['PLAYER'],
        order: {
          mode: 'direct',
          terminalEvent: 'T-C1-DONE',
          terminalState: 'DIRECT_COMPLETED',
          clickDurationMin: 2,
        },
        effects: [
          { kind: 'set', key: 'cAssessed', value: true },
          { kind: 'increment', key: 'cCount', by: 1 },
        ],
      },
      {
        id: 'C-ORDER-REPEAT',
        episodeId: 'CS-06',
        category: 'other',
        permissions: ['R-ACTIVATE'],
        executors: ['NURSE'],
        order: {
          mode: 'staged',
          clickEvent: 'T-C2-SENT',
          clickState: 'ORDER_SENT',
          clickDurationMin: 0,
          stages: [
            { event: 'T-C2-STAGE1', afterMin: 5 },
            { event: 'T-C2-REPEAT-{n}', afterMin: 12 },
          ],
          terminalEvent: 'T-C2-REPEAT-{n}',
          terminalState: 'EXECUTED_REPEAT',
        },
        effects: [
          { kind: 'increment', key: 'repeatDone', by: 1 },
          { kind: 'append', key: 'repeats', value: 'repeat-done' },
        ],
        maxUses: 2,
      },
      {
        id: 'C-TEAM-REPORT',
        episodeId: 'CS-06',
        category: 'investigation',
        permissions: ['TEAM-ONLY'],
        executors: ['LAB_TEAM'],
        order: {
          mode: 'team-report',
          terminalEvent: 'T-LAB-REPORT',
          terminalState: 'TEAM_REPORT_RECEIVED',
        },
        effects: [
          { kind: 'increment', key: 'labReports', by: 1 },
          { kind: 'append', key: 'reports', value: 'lab-received' },
        ],
      },
      {
        id: 'C-MIXED-REQUEST',
        episodeId: 'CS-06',
        category: 'consultation',
        permissions: ['R-ACTIVATE', 'TEAM-ONLY'],
        executors: ['EM_SENIOR'],
        order: {
          mode: 'staged',
          clickEvent: 'T-C4-SENT',
          clickState: 'ORDER_SENT',
          clickDurationMin: 0,
          stages: [{ event: 'T-C4-TEAM-DONE', afterMin: 4 }],
          terminalEvent: 'T-C4-TEAM-DONE',
          terminalState: 'TEAM_COMPLETED',
        },
        effects: [{ kind: 'set', key: 'mixedRequestDone', value: true }],
      },
    ],
    education: [
      {
        id: 'EDU-01-STABLE',
        episodeId: 'CS-01',
        contentRef: 'FIXTURE-EDU-A',
        skippable: true,
        defaultShow: true,
      },
      {
        id: 'EDU-01-WARN',
        episodeId: 'CS-01',
        contentRef: 'FIXTURE-EDU-B',
        skippable: true,
        defaultShow: true,
      },
      {
        id: 'EDU-06-STABLE',
        episodeId: 'CS-06',
        contentRef: 'FIXTURE-EDU-C',
        skippable: true,
        defaultShow: true,
      },
      {
        id: 'EDU-06-HARD',
        episodeId: 'CS-06',
        contentRef: 'FIXTURE-EDU-D',
        skippable: true,
        defaultShow: true,
      },
    ],
    rules: [
      {
        id: 'R01-COST',
        episodeId: 'CS-01',
        trigger: { kind: 'event', event: 'T-B3-TERMINAL' },
        when: [{ kind: 'flag-equals', key: 'route', value: 'escalate' }],
        effects: [
          { kind: 'increment', key: 'burden', by: 2 },
          { kind: 'append', key: 'alerts', value: 'R01-TERMINAL' },
        ],
      },
      {
        id: 'R01-CLOCK',
        episodeId: 'CS-01',
        trigger: { kind: 'clock', atMin: 15 },
        when: [
          { kind: 'flag-equals', key: 'assessed', value: true },
          { kind: 'not', condition: { kind: 'event-occurs', event: 'T-B0-CLICK' } },
          { kind: 'not', condition: { kind: 'event-occurs', event: 'T-B3-TERMINAL' } },
        ],
        effects: [
          { kind: 'set', key: 'overdue', value: true },
          { kind: 'increment', key: 'burden', by: 1 },
          { kind: 'append', key: 'alerts', value: 'R01-CLOCK' },
        ],
      },
      {
        id: 'R06-REPEAT-RECORD',
        episodeId: 'CS-06',
        trigger: { kind: 'event', event: 'T-C2-REPEAT-{n}' },
        effects: [{ kind: 'append', key: 'repeatRule', value: 'fired' }],
      },
    ],
  };
}
