import { describe, expect, it } from 'vitest';
import {
  EmergencyContentError,
  type EmergencyShiftPack,
} from '../src/emergency/contract';
import type { EmergencyShiftRelease } from '../src/emergency/contract';
import {
  assertPublishableEmergencyShiftPack,
  compileEmergencyShiftPack,
  getEmergencyPublishabilityIssues,
  validateEmergencyShiftPack,
} from '../src/emergency/validate';
import { createEmergencyTestPack } from './fixtures/emergencyFixture';

const HASH = `sha256:${'a'.repeat(64)}`;

function lockedRelease(pack: EmergencyShiftPack): EmergencyShiftRelease {
  return {
    ...pack.release,
    origin: 'formal',
    reviewStatus: 'approved-locked',
    trajectoryManifestHash: HASH,
    narrativeLockHash: HASH,
    medicalEducationHash: HASH,
    contentHash: HASH,
  };
}

describe('P1 emergency shift contract validation', () => {
  it('accepts the synthetic dual-case fixture and both cases are present', () => {
    const pack = createEmergencyTestPack();
    expect(validateEmergencyShiftPack(pack)).toEqual([]);
    expect(compileEmergencyShiftPack(pack)).toBe(pack);
    expect(pack.episodes.map((episode) => episode.id)).toEqual(['CS-01', 'CS-06']);
    expect(pack.release.origin).toBe('synthetic-test-fixture');
    expect(pack.actions.filter((action) => action.order.mode === 'team-report')).toHaveLength(1);
  });

  it('keeps synthetic and pending packs out of publication while a fully locked formal pack passes', () => {
    const synthetic = createEmergencyTestPack();
    expect(getEmergencyPublishabilityIssues(synthetic).join('\n')).toContain('仅正式来源');
    expect(() => assertPublishableEmergencyShiftPack(synthetic)).toThrowError(
      expect.objectContaining({ code: 'NOT_PUBLISHABLE' }),
    );

    const pending = createEmergencyTestPack();
    pending.release = { ...lockedRelease(pending), reviewStatus: 'pending-review' };
    expect(validateEmergencyShiftPack(pending)).toEqual([]);
    expect(getEmergencyPublishabilityIssues(pending).join('\n')).toContain('approved-locked');

    const formal = createEmergencyTestPack();
    formal.release = lockedRelease(formal);
    expect(validateEmergencyShiftPack(formal)).toEqual([]);
    expect(getEmergencyPublishabilityIssues(formal)).toEqual([]);
    expect(() => assertPublishableEmergencyShiftPack(formal)).not.toThrow();
  });

  it('rejects missing locks or malformed SHA-256 release hashes', () => {
    const missing = createEmergencyTestPack();
    missing.release = { ...lockedRelease(missing), contentHash: null };
    expect(getEmergencyPublishabilityIssues(missing).join('\n')).toContain('release.contentHash');

    const malformed = createEmergencyTestPack();
    malformed.release = { ...lockedRelease(malformed), narrativeLockHash: 'sha256:not-a-digest' };
    expect(validateEmergencyShiftPack(malformed).join('\n')).toContain('release.narrativeLockHash');
  });

  it('requires exactly the two open cases and unique action/terminal templates', () => {
    const missing = createEmergencyTestPack();
    missing.episodes = missing.episodes.filter((episode) => episode.id !== 'CS-06');
    expect(validateEmergencyShiftPack(missing).join('\n')).toContain('缺少病例 CS-06');

    const duplicateAction = createEmergencyTestPack();
    duplicateAction.actions.push(structuredClone(duplicateAction.actions[0]!));
    expect(validateEmergencyShiftPack(duplicateAction).join('\n')).toContain('action id 重复');

    const duplicateTerminal = createEmergencyTestPack();
    duplicateTerminal.actions[2]!.order = {
      mode: 'direct',
      terminalEvent: 'T-A1-DONE',
      terminalState: 'DIRECT_COMPLETED',
      clickDurationMin: 1,
    };
    expect(validateEmergencyShiftPack(duplicateTerminal).join('\n')).toContain('终局事件模板重复');
  });

  it('rejects BLOCKED actions and mismatched permissions/executors for each order mode', () => {
    const blocked = createEmergencyTestPack();
    (blocked.actions[0] as { permissions: string[] }).permissions = ['BLOCKED'];
    expect(validateEmergencyShiftPack(blocked).join('\n')).toContain('BLOCKED');

    const playerInStaged = createEmergencyTestPack();
    playerInStaged.actions[1]!.executors.push('PLAYER');
    expect(validateEmergencyShiftPack(playerInStaged).join('\n')).toContain('不得包含 PLAYER');

    const noRown = createEmergencyTestPack();
    noRown.actions[0]!.permissions = ['R-REQUEST'];
    expect(validateEmergencyShiftPack(noRown).join('\n')).toContain('direct 必须同时含 R-OWN');

    const teamClickable = createEmergencyTestPack();
    const teamAction = teamClickable.actions.find((action) => action.id === 'C-TEAM-REPORT')!;
    teamAction.order = {
      mode: 'team-report',
      terminalEvent: 'T-LAB-REPORT',
      terminalState: 'TEAM_REPORT_RECEIVED',
      clickEvent: 'SHOULD-NOT-EXIST',
    } as typeof teamAction.order;
    expect(validateEmergencyShiftPack(teamClickable).join('\n')).toContain('team-report 不得声明 clickEvent/stages');

    const teamWithOptions = createEmergencyTestPack();
    const optionedTeam = teamWithOptions.actions.find((action) => action.id === 'C-TEAM-REPORT')!;
    optionedTeam.options = structuredClone(teamWithOptions.actions[1]!.options!);
    expect(validateEmergencyShiftPack(teamWithOptions).join('\n')).toContain('不得声明非空 options');
  });

  it('enforces repetition placeholders and ordered result-stage timing', () => {
    const noPlaceholder = createEmergencyTestPack();
    noPlaceholder.actions[2]!.maxUses = 2;
    expect(validateEmergencyShiftPack(noPlaceholder).join('\n')).toContain('terminalEvent 必须含 {n}');

    const singleWithPlaceholder = createEmergencyTestPack();
    singleWithPlaceholder.actions[3]!.maxUses = 1;
    expect(validateEmergencyShiftPack(singleWithPlaceholder).join('\n')).toContain('单次动作不得使用 {n}');

    const stageBeforeClickDone = createEmergencyTestPack();
    const staged = stageBeforeClickDone.actions[1]!;
    if (staged.order.mode !== 'staged') throw new Error('fixture changed');
    staged.order.stages[0]!.afterMin = 3; // clickDurationMin is 4
    expect(validateEmergencyShiftPack(stageBeforeClickDone).join('\n')).toContain('首个阶段最早回传时间');

    const descending = createEmergencyTestPack();
    const stagedDescending = descending.actions[1]!;
    if (stagedDescending.order.mode !== 'staged') throw new Error('fixture changed');
    stagedDescending.order.stages[1]!.afterMin = 9;
    expect(validateEmergencyShiftPack(descending).join('\n')).toContain('必须单调不减');
  });

  it('requires B-plan education metadata and same-case terminal references', () => {
    const notSkippable = createEmergencyTestPack();
    notSkippable.education[0] = { ...notSkippable.education[0]!, skippable: false as true };
    expect(validateEmergencyShiftPack(notSkippable).join('\n')).toContain('skippable 必须为 true');

    const notDefault = createEmergencyTestPack();
    notDefault.education[0] = { ...notDefault.education[0]!, defaultShow: false as true };
    expect(validateEmergencyShiftPack(notDefault).join('\n')).toContain('defaultShow 必须为 true');

    const missingRef = createEmergencyTestPack();
    missingRef.episodes[0]!.terminalRules[0]!.educationId = 'EDU-MISSING';
    expect(validateEmergencyShiftPack(missingRef).join('\n')).toContain('不存在的 educationId');

    const crossCase = createEmergencyTestPack();
    crossCase.episodes[0]!.terminalRules[0]!.educationId = 'EDU-06-HARD';
    expect(validateEmergencyShiftPack(crossCase).join('\n')).toContain('education 必须属于同一病例');
  });

  it('rejects unknown/duplicate rule hooks and empty consequence effects', () => {
    const unknown = createEmergencyTestPack();
    unknown.rules[0]!.trigger = { kind: 'event', event: 'T-NOT-EMITTED' };
    expect(validateEmergencyShiftPack(unknown).join('\n')).toContain('未匹配任何动作事件模板');

    const crossCase = createEmergencyTestPack();
    crossCase.rules[0]!.trigger = { kind: 'event', event: 'T-C1-DONE' };
    expect(validateEmergencyShiftPack(crossCase).join('\n')).toContain('必须由同一病例的动作发出');

    const colon = createEmergencyTestPack();
    colon.rules[0]!.id = 'R01:COST';
    expect(validateEmergencyShiftPack(colon).join('\n')).toContain('保留给 rule-fired');

    const empty = createEmergencyTestPack();
    empty.rules[0]!.effects = [];
    expect(validateEmergencyShiftPack(empty).join('\n')).toContain('effects 必须是非空');

    const duplicate = createEmergencyTestPack();
    duplicate.rules.push(structuredClone(duplicate.rules[0]!));
    expect(validateEmergencyShiftPack(duplicate).join('\n')).toContain('rules id 重复');
  });

  it('throws a content error carrying every structural issue', () => {
    const bad = createEmergencyTestPack();
    (bad.actions[0] as { permissions: string[] }).permissions = ['BLOCKED'];
    expect(() => compileEmergencyShiftPack(bad)).toThrowError(EmergencyContentError);
    try {
      compileEmergencyShiftPack(bad);
    } catch (error) {
      expect(error).toBeInstanceOf(EmergencyContentError);
      expect((error as EmergencyContentError).issues.length).toBeGreaterThan(0);
    }
  });
});
