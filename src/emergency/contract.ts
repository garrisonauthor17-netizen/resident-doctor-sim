/**
 * P1 dual-case first emergency day-shift contract.
 *
 * This module carries identifiers, state shapes and opaque content references.
 * It deliberately contains no patient-facing clinical copy, doses or thresholds.
 * Approved medical/narrative bundles remain external, versioned inputs.
 */

export const EMERGENCY_SHIFT_SCHEMA_VERSION = 1 as const;
export const EMERGENCY_SHIFT_KIND = 'p1-first-emergency-day-shift' as const;
export const EMERGENCY_EPISODE_IDS = ['CS-01', 'CS-06'] as const;
export type EmergencyEpisodeId = (typeof EMERGENCY_EPISODE_IDS)[number];

/** P0 permission modes. BLOCKED rows are intentionally not executable actions. */
export const P0_PERMISSION_MODES = [
  'R-OWN',
  'R-ACTIVATE',
  'R-REQUEST',
  'TEAM-ONLY',
  'BLOCKED',
] as const;
export type P0PermissionMode = (typeof P0_PERMISSION_MODES)[number];

export type EmergencyActionCategory =
  | 'assessment'
  | 'monitoring'
  | 'investigation'
  | 'medication-strategy'
  | 'procedure'
  | 'consultation'
  | 'handoff'
  | 'patient-communication'
  | 'other';

/** Presentation metadata only; the kernel never converts these tags into scores. */
export type EmergencyEvidenceTag =
  | 'preferred'
  | 'acceptable'
  | 'conditional'
  | 'incorrect'
  | 'dangerous';

export type EmergencyScalar = string | number | boolean;

export interface EmergencyShiftRelease {
  track: 'P0';
  trajectoryVersion: string;
  contentVersion: string;
  origin: 'formal' | 'synthetic-test-fixture';
  reviewStatus: 'approved-locked' | 'pending-review' | 'synthetic-fixture';
  /** sha256 digests are curator-provided lock references, verified by import/QA tooling. */
  trajectoryManifestHash: string | null;
  narrativeLockHash: string | null;
  medicalEducationHash: string | null;
  contentHash: string | null;
}

export interface EmergencyStageDefinition {
  /** Event token emitted when this stage matures. Only the final stage may finish an order. */
  event: string;
  /** Cumulative logical minutes after the click / order-sent timestamp. */
  afterMin: number;
}

export type EmergencyOrderDefinition =
  | {
      /** R-OWN: the player's own click completes the direct action after clickDurationMin. */
      mode: 'direct';
      terminalEvent: string;
      terminalState: string;
      clickDurationMin: number;
    }
  | {
      /** R-ACTIVATE / R-REQUEST: click sends an order or request; executors finish it. */
      mode: 'staged';
      clickEvent: string;
      clickState: string;
      clickDurationMin: number;
      stages: EmergencyStageDefinition[];
      terminalEvent: string;
      terminalState: string;
    }
  | {
      /** TEAM-ONLY: never clickable by the player; recorded only on team-report delivery. */
      mode: 'team-report';
      terminalEvent: string;
      terminalState: string;
    };

export type EmergencyCondition =
  | { kind: 'event-occurs'; event: string }
  | { kind: 'flag-equals'; key: string; value: EmergencyScalar }
  | { kind: 'flag-at-least'; key: string; value: number }
  | { kind: 'flag-below'; key: string; value: number }
  | { kind: 'clock-at-least'; minute: number }
  | { kind: 'clock-below'; minute: number }
  | { kind: 'all'; conditions: EmergencyCondition[] }
  | { kind: 'any'; conditions: EmergencyCondition[] }
  | { kind: 'not'; condition: EmergencyCondition };

/** Effects are deterministic, append-audited and never random. */
export type EmergencyEffect =
  | { kind: 'set'; key: string; value: EmergencyScalar }
  | { kind: 'increment'; key: string; by: number }
  | { kind: 'append'; key: string; value: EmergencyScalar };

export interface EmergencyActionOption {
  id: string;
  /** Opaque key into the locked narrative copy bundle. */
  contentRef?: string;
  /** Display/metadata only. Deferrals and preferences are not auto-penalized. */
  evidenceTag?: EmergencyEvidenceTag;
  requires?: EmergencyCondition[];
  effects?: EmergencyEffect[];
}

export interface EmergencyActionDefinition {
  id: string;
  episodeId: EmergencyEpisodeId;
  category: EmergencyActionCategory;
  /** Executable actions may not use BLOCKED. */
  permissions: Exclude<P0PermissionMode, 'BLOCKED'>[];
  /** Actual performers. PLAYER is structurally restricted to direct R-OWN actions. */
  executors: string[];
  order: EmergencyOrderDefinition;
  /** Non-empty options require the player to pick one eligible discrete option. */
  options?: EmergencyActionOption[];
  requires?: EmergencyCondition[];
  effects?: EmergencyEffect[];
  /** Traceability only: locked cards / verification refs never contain copy here. */
  numericCardRefs?: string[];
  verificationRefs?: string[];
  /** Defaults to 1. Repeated uses require a `{n}` placeholder in terminal events. */
  maxUses?: number;
}

export type EmergencyRuleTrigger =
  | { kind: 'event'; event: string }
  | { kind: 'clock'; atMin: number };

/** Fires at most once per episode. Use append/increment for non-reversible harm. */
export interface EmergencyConsequenceRule {
  id: string;
  episodeId: EmergencyEpisodeId;
  trigger: EmergencyRuleTrigger;
  when?: EmergencyCondition[];
  effects: EmergencyEffect[];
}

export interface EmergencyTerminalRule {
  id: string;
  /** Evaluated in declaration order; first satisfied rule closes the episode. */
  when: EmergencyCondition[];
  outcomeRef: string;
  educationId: string;
}

export interface EmergencyEpisodeDefinition {
  id: EmergencyEpisodeId;
  terminalRules: EmergencyTerminalRule[];
}

export interface EmergencyEducationDefinition {
  id: string;
  episodeId: EmergencyEpisodeId;
  /** Opaque key into the approved B-plan education bundle (never inline prose). */
  contentRef: string;
  /** B-plan is a contract invariant, not a per-content preference. */
  skippable: true;
  defaultShow: true;
}

export interface EmergencyShiftPack {
  schemaVersion: typeof EMERGENCY_SHIFT_SCHEMA_VERSION;
  kind: typeof EMERGENCY_SHIFT_KIND;
  packId: string;
  release: EmergencyShiftRelease;
  setting: {
    department: 'emergency';
    shiftKind: 'day';
    ordinal: 1;
  };
  episodes: EmergencyEpisodeDefinition[];
  actions: EmergencyActionDefinition[];
  education: EmergencyEducationDefinition[];
  rules: EmergencyConsequenceRule[];
}

export type EmergencyOrderMode = EmergencyOrderDefinition['mode'];
export type EmergencyActionRuntimeStatus = 'pending' | 'completed' | 'cancelled';

export interface EmergencyPendingStage {
  orderSeq: number;
  actionId: string;
  /** 1-based use number captured at click time. */
  useNumber: number;
  stageIndex: number;
  dueAtMin: number;
}

export type EmergencyEventKind = 'click' | 'stage' | 'terminal' | 'rule-fired';

export interface EmergencyEventRecord {
  seq: number;
  kind: EmergencyEventKind;
  /** Concrete emitted token, with `{n}` already resolved. */
  eventId: string;
  /** Raw template from the pack; equals eventId except for repeated actions. */
  template: string;
  atMin: number;
  actionId?: string;
  /** Only present on externally delivered team-report receipts. */
  actor?: string;
}

export interface EmergencyLedgerEntry {
  atMin: number;
  sourceId: string;
  effect: EmergencyEffect;
}

export interface EmergencyActionRuntime {
  status: EmergencyActionRuntimeStatus;
  uses: number;
  optionId?: string;
  clickedAtMin?: number;
  completedAtMin?: number;
  terminalEvent?: string;
}

export interface EmergencyTerminalRuntime {
  ruleId: string;
  outcomeRef: string;
  educationId: string;
  atMin: number;
}

export interface EmergencyEpisodeState {
  id: EmergencyEpisodeId;
  /** Set by the first focus. Both cases are open at creation before either is entered. */
  entered: boolean;
  /** Case-anchored logical clock, zero at first contact (FMC). */
  clockMin: number;
  values: Record<string, EmergencyScalar>;
  records: Record<string, EmergencyScalar[]>;
  actions: Record<string, EmergencyActionRuntime>;
  pending: EmergencyPendingStage[];
  events: EmergencyEventRecord[];
  ledger: EmergencyLedgerEntry[];
  firedRules: string[];
  terminal?: EmergencyTerminalRuntime;
}

export interface EmergencyEducationRecord {
  triggered: boolean;
  /** Times the terminal review was auto-opened or explicitly reopened. */
  presentations: number;
  skipped: boolean;
  acknowledged: boolean;
}

/**
 * Presentation memory is part of the root save state and must survive nights.
 * It is intentionally disjoint from clinical values, clocks and action outcomes.
 */
export interface EmergencyEducationMemory {
  firstNoticeShown: boolean;
  openId: string | null;
  records: Record<string, EmergencyEducationRecord>;
}

export interface EmergencyShiftState {
  schemaVersion: typeof EMERGENCY_SHIFT_SCHEMA_VERSION;
  packId: string;
  contentVersion: string;
  activeEpisodeId: EmergencyEpisodeId | null;
  /** First-contact order. Free ordering is data, never a correctness signal. */
  contactOrder: EmergencyEpisodeId[];
  focusHistory: EmergencyEpisodeId[];
  episodes: Record<EmergencyEpisodeId, EmergencyEpisodeState>;
  education: EmergencyEducationMemory;
  nextOrderSeq: number;
}

export type EmergencyActionBlockReason =
  | 'ok'
  | 'wrong-episode'
  | 'not-active'
  | 'episode-terminal'
  | 'team-only-not-clickable'
  | 'pending'
  | 'exhausted'
  | 'requirements-unmet'
  | 'options-unavailable'
  | 'option-required'
  | 'unknown-option'
  | 'option-locked';

export interface EmergencyActionAvailability {
  available: boolean;
  reason: EmergencyActionBlockReason;
  eligibleOptionIds: string[];
}

export interface EducationPresentationBinding {
  educationId: string;
  triggered: boolean;
  archived: boolean;
  open: boolean;
  introSeen: boolean;
  skipped: boolean;
  acknowledged: boolean;
}

export type EmergencyShiftErrorCode =
  | 'INVALID_INPUT'
  | 'PACK_MISMATCH'
  | 'UNKNOWN_EPISODE'
  | 'UNKNOWN_ACTION'
  | 'UNKNOWN_EDUCATION'
  | 'ACTION_UNAVAILABLE'
  | 'OPTION_INVALID'
  | 'INVALID_MINUTES'
  | 'INVALID_ACTOR'
  | 'INVALID_EFFECT'
  | 'NOT_PUBLISHABLE';

export class EmergencyShiftError extends Error {
  readonly code: EmergencyShiftErrorCode;

  constructor(code: EmergencyShiftErrorCode, message: string) {
    super(message);
    this.name = 'EmergencyShiftError';
    this.code = code;
  }
}

export class EmergencyContentError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Invalid P1 emergency shift pack:\n- ${issues.join('\n- ')}`);
    this.name = 'EmergencyContentError';
    this.issues = issues;
  }
}

export function resolveEventToken(template: string, useNumber: number): string {
  return template.replaceAll('{n}', String(useNumber));
}
