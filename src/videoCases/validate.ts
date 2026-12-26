import { CASE_DIFFICULTY_TIERS, REVIEW_STATUSES } from '../content/schema';
import { validateVideoCaseDecisionSpec } from '../decisions/types';
import {
  VIDEO_CASE_PACK_SCHEMA_VERSION,
  VIDEO_CASE_SOURCE_KINDS,
  VIDEO_CASE_STAT_KEYS,
  type VideoCaseIssue,
  type VideoCasePack,
  type VideoCaseValidationResult,
} from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown, max = 2000): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

function isToken(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(value) && value.length <= 80;
}

function isVersion(value: unknown): value is string {
  return typeof value === 'string' && /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(value) && value.length <= 64;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isStat(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100;
}

const OPTION_KINDS = new Set(['first-line', 'escalation', 'consult', 'todo', 'reassess', 'other']);

/**
 * 校验可插拔视频病例包。只检查数据契约、引用完整性与内部一致性；
 * 不判断病例、剂量、阈值或处置在医学上是否正确。
 */
export function validateVideoCasePack(input: unknown): VideoCaseValidationResult<VideoCasePack> {
  const issues: VideoCaseIssue[] = [];
  const add = (code: string, path: string, message: string) => issues.push({ code, path, message });
  const finish = (): VideoCaseValidationResult<VideoCasePack> =>
    issues.length === 0 ? { ok: true, value: input as VideoCasePack, issues: [] } : { ok: false, issues };

  if (!isRecord(input)) {
    add('pack.type', 'pack', '内容包必须是对象。');
    return finish();
  }
  const packAllowed = new Set(['schemaVersion', 'id', 'version', 'title', 'subtitle', 'description', 'reviewStatus', 'source', 'actor', 'permissions', 'initialStats', 'cases']);
  for (const key of Object.keys(input)) {
    if (!packAllowed.has(key)) add('pack.unknown-key', `pack.${key}`, '未知的内容包字段。');
  }
  if (input.schemaVersion !== VIDEO_CASE_PACK_SCHEMA_VERSION) add('pack.schema', 'pack.schemaVersion', `schemaVersion 必须是 ${VIDEO_CASE_PACK_SCHEMA_VERSION}。`);
  if (!isToken(input.id)) add('pack.id', 'pack.id', 'id 必须是小写短横线标识。');
  if (!isVersion(input.version)) add('pack.version', 'pack.version', 'version 必须是有效版本字符串，例如 1.0.0。');
  if (!isText(input.title, 120)) add('pack.title', 'pack.title', 'title 必须是非空文本。');
  for (const key of ['subtitle', 'description'] as const) {
    if (input[key] !== undefined && !isText(input[key], 2000)) add('pack.text', `pack.${key}`, `${key} 若提供必须是非空文本。`);
  }
  if (!REVIEW_STATUSES.includes(input.reviewStatus as never)) add('pack.review-status', 'pack.reviewStatus', `reviewStatus 必须是 ${REVIEW_STATUSES.join(' / ')} 之一。`);

  const permissionIds = new Set<string>();
  if (!Array.isArray(input.permissions)) {
    add('pack.permissions', 'pack.permissions', 'permissions 必须是数组。');
  } else {
    input.permissions.forEach((raw, index) => {
      const p = `pack.permissions[${index}]`;
      if (!isRecord(raw)) {
        add('permission.type', p, '权限必须是对象。');
        return;
      }
      if (!isToken(raw.id)) add('permission.id', `${p}.id`, '权限 id 必须是小写短横线标识。');
      else if (permissionIds.has(raw.id)) add('permission.duplicate', `${p}.id`, `权限 id 重复：${raw.id}。`);
      else permissionIds.add(raw.id);
      if (!isText(raw.label, 100)) add('permission.label', `${p}.label`, '权限必须有可读 label。');
      if (raw.description !== undefined && !isText(raw.description, 300)) add('permission.description', `${p}.description`, 'description 若提供必须是非空文本。');
    });
  }

  const grantedIds: string[] = [];
  if (!isRecord(input.actor)) {
    add('actor.type', 'pack.actor', 'actor 必须是对象。');
  } else {
    if (!isText(input.actor.roleLabel, 100)) add('actor.role', 'pack.actor.roleLabel', 'roleLabel 必须是非空文本。');
    if (!Array.isArray(input.actor.grantedPermissionIds)) {
      add('actor.grants', 'pack.actor.grantedPermissionIds', 'grantedPermissionIds 必须是数组。');
    } else {
      const seen = new Set<string>();
      input.actor.grantedPermissionIds.forEach((id, index) => {
        const p = `pack.actor.grantedPermissionIds[${index}]`;
        if (!isToken(id)) add('actor.grant-id', p, '权限 id 必须是小写短横线标识。');
        else if (seen.has(id)) add('actor.grant-duplicate', p, `授予权限重复：${id}。`);
        else if (!permissionIds.has(id)) add('actor.grant-unknown', p, `授予了未声明的权限：${id}。`);
        else {
          seen.add(id);
          grantedIds.push(id);
        }
      });
    }
  }

  if (!isRecord(input.initialStats)) {
    add('stats.type', 'pack.initialStats', 'initialStats 必须是对象。');
  } else {
    for (const key of Object.keys(input.initialStats)) {
      if (!(VIDEO_CASE_STAT_KEYS as readonly string[]).includes(key)) add('stats.unknown', `pack.initialStats.${key}`, '未知的长期状态键。');
    }
    for (const key of VIDEO_CASE_STAT_KEYS) {
      if (!isStat(input.initialStats[key])) add('stats.value', `pack.initialStats.${key}`, '初始长期状态必须是 0–100 的整数。');
    }
  }

  if (!isRecord(input.source)) {
    add('source.type', 'pack.source', 'source 必须是对象。');
  } else {
    const s = input.source;
    if (typeof s.kind !== 'string' || !VIDEO_CASE_SOURCE_KINDS.includes(s.kind as never)) {
      add('source.kind', 'pack.source.kind', `source.kind 必须是 ${VIDEO_CASE_SOURCE_KINDS.join(' / ')} 之一。`);
    }
    for (const key of ['seriesId', 'episodeRef', 'adaptationNote', 'reviewedBy'] as const) {
      if (s[key] !== undefined && !isText(s[key], 500)) add('source.text', `pack.source.${key}`, `${key} 若提供必须是非空文本。`);
    }
    if (!isText(s.citation, 500)) add('source.citation', 'pack.source.citation', 'source.citation 必须可追溯（合成夹具请注明其为内部合成数据）。');
    if (s.kind === 'video-adaptation') {
      if (!isText(s.seriesId, 160)) add('source.series-required', 'pack.source.seriesId', '视频改编包必须填写系列/作品定位 seriesId。');
      if (!isText(s.episodeRef, 160)) add('source.episode-required', 'pack.source.episodeRef', '视频改编包必须填写集/片段/时间码定位 episodeRef。');
    }
    if (s.kind === 'synthetic-fixture' && (s.seriesId !== undefined || s.episodeRef !== undefined)) {
      add('source.fixture-not-video', 'pack.source', 'synthetic-fixture 不得伪托系列或集数定位。');
    }
    if (input.reviewStatus === 'approved' && !isText(s.reviewedBy, 160)) {
      add('source.reviewed-required', 'pack.source.reviewedBy', 'approved 包必须填写可追溯的 reviewedBy 审核记录。');
    }
  }

  if (!Array.isArray(input.cases) || input.cases.length === 0) {
    add('cases.empty', 'pack.cases', 'cases 必须是非空数组。');
    return finish();
  }
  const caseIds = new Set<string>();
  input.cases.forEach((rawCase, caseIndex) => {
    const cp = `pack.cases[${caseIndex}]`;
    if (!isRecord(rawCase)) {
      add('case.type', cp, '病例必须是对象。');
      return;
    }
    if (!isToken(rawCase.id)) add('case.id', `${cp}.id`, '病例 id 必须是小写短横线标识。');
    else if (caseIds.has(rawCase.id)) add('case.duplicate', `${cp}.id`, `病例 id 重复：${rawCase.id}。`);
    else caseIds.add(rawCase.id);
    if (!isText(rawCase.title, 120)) add('case.title', `${cp}.title`, '病例 title 必须是非空文本。');
    if (rawCase.subtitle !== undefined && !isText(rawCase.subtitle, 160)) add('case.subtitle', `${cp}.subtitle`, 'subtitle 若提供必须是非空文本。');
    if (typeof rawCase.difficultyTier !== 'string' || !CASE_DIFFICULTY_TIERS.includes(rawCase.difficultyTier as never)) {
      add('case.difficulty', `${cp}.difficultyTier`, `difficultyTier 必须是 ${CASE_DIFFICULTY_TIERS.join(' / ')} 之一。`);
    }
    if (!REVIEW_STATUSES.includes(rawCase.reviewStatus as never)) add('case.review-status', `${cp}.reviewStatus`, '病例 reviewStatus 无效。');
    if (rawCase.tags !== undefined) {
      if (!Array.isArray(rawCase.tags) || rawCase.tags.some((tag) => !isText(tag, 40))) add('case.tags', `${cp}.tags`, 'tags 必须是非空短文本数组。');
    }
    if (!isRecord(rawCase.patient)) {
      add('case.patient', `${cp}.patient`, 'patient 必须是对象。');
    } else {
      for (const key of ['displayName', 'ageLabel', 'sexLabel', 'visitId', 'locationLabel'] as const) {
        if (!isText(rawCase.patient[key], 120)) add('case.patient-field', `${cp}.patient.${key}`, `${key} 必须是非空文本。`);
      }
      if (rawCase.patient.triageLabel !== undefined && !isText(rawCase.patient.triageLabel, 80)) add('case.patient-field', `${cp}.patient.triageLabel`, 'triageLabel 若提供必须是非空文本。');
      if (rawCase.patient.tags !== undefined && (!Array.isArray(rawCase.patient.tags) || rawCase.patient.tags.some((tag) => !isText(tag, 40)))) {
        add('case.patient-tags', `${cp}.patient.tags`, 'patient.tags 必须是非空短文本数组。');
      }
    }
    if (!Array.isArray(rawCase.steps) || rawCase.steps.length === 0) {
      add('case.steps', `${cp}.steps`, '每个病例至少需要一个步骤。');
      return;
    }
    const stepIds = new Set<string>();
    rawCase.steps.forEach((rawStep, stepIndex) => {
      const sp = `${cp}.steps[${stepIndex}]`;
      if (!isRecord(rawStep)) {
        add('step.type', sp, '步骤必须是对象。');
        return;
      }
      if (!isToken(rawStep.id)) add('step.id', `${sp}.id`, '步骤 id 必须是小写短横线标识。');
      else if (stepIds.has(rawStep.id)) add('step.duplicate', `${sp}.id`, `同病例内步骤 id 重复：${rawStep.id}。`);
      else stepIds.add(rawStep.id);
      if (!isText(rawStep.title, 120)) add('step.title', `${sp}.title`, '步骤 title 必须是非空文本。');
      if (!isText(rawStep.situation, 2000)) add('step.situation', `${sp}.situation`, '步骤 situation 必须是非空文本。');
      if (!isText(rawStep.prompt, 600)) add('step.prompt', `${sp}.prompt`, '步骤 prompt 必须是非空文本。');
      if (!Array.isArray(rawStep.observations) || rawStep.observations.length === 0) {
        add('step.observations', `${sp}.observations`, '步骤至少需要一条观察/状态信息。');
      } else {
        const observationIds = new Set<string>();
        rawStep.observations.forEach((rawObs, obsIndex) => {
          const op = `${sp}.observations[${obsIndex}]`;
          if (!isRecord(rawObs)) {
            add('observation.type', op, '观察项必须是对象。');
            return;
          }
          if (!isToken(rawObs.id)) add('observation.id', `${op}.id`, '观察项 id 必须是小写短横线标识。');
          else if (observationIds.has(rawObs.id)) add('observation.duplicate', `${op}.id`, `观察项 id 重复：${rawObs.id}。`);
          else observationIds.add(rawObs.id);
          if (!isText(rawObs.label, 100)) add('observation.label', `${op}.label`, 'label 必须是非空文本。');
          if (!isText(rawObs.value, 1000)) add('observation.value', `${op}.value`, 'value 必须是非空文本。');
          if (rawObs.tone !== undefined && !['key', 'context', 'pending'].includes(rawObs.tone as string)) add('observation.tone', `${op}.tone`, 'tone 无效。');
        });
      }
      if (rawStep.updates !== undefined) {
        if (!Array.isArray(rawStep.updates)) add('step.updates', `${sp}.updates`, 'updates 若提供必须是数组。');
        else rawStep.updates.forEach((rawUpdate, updateIndex) => {
          const up = `${sp}.updates[${updateIndex}]`;
          if (!isRecord(rawUpdate) || !isToken(rawUpdate.id) || !isText(rawUpdate.title, 120) || !isText(rawUpdate.text, 1000) || (rawUpdate.tone !== undefined && !['reassess', 'routine'].includes(rawUpdate.tone as string))) {
            add('update.shape', up, 'updates 条目须含 id、title、text 与可选有效 tone。');
          }
        });
      }
      if (!Array.isArray(rawStep.options) || rawStep.options.length < 2) {
        add('step.options', `${sp}.options`, '每个步骤至少需要两个可比较的方案。');
        return;
      }
      const optionIds = new Set<string>();
      rawStep.options.forEach((rawOption, optionIndex) => {
        const op = `${sp}.options[${optionIndex}]`;
        if (!isRecord(rawOption)) {
          add('option.type', op, '选项必须是对象。');
          return;
        }
        if (!isToken(rawOption.id)) add('option.id', `${op}.id`, '选项 id 必须是小写短横线标识。');
        else if (optionIds.has(rawOption.id)) add('option.duplicate', `${op}.id`, `同步骤内选项 id 重复：${rawOption.id}。`);
        else optionIds.add(rawOption.id);
        if (typeof rawOption.kind !== 'string' || !OPTION_KINDS.has(rawOption.kind)) add('option.kind', `${op}.kind`, '选项 kind 无效。');
        for (const key of ['label'] as const) {
          if (!isText(rawOption[key], 160)) add('option.text', `${op}.${key}`, `${key} 必须是非空文本。`);
        }
        for (const key of ['description', 'kindLabel', 'actionLabel'] as const) {
          if (rawOption[key] !== undefined && !isText(rawOption[key], key === 'description' ? 1200 : 80)) add('option.text', `${op}.${key}`, `${key} 若提供必须是非空文本。`);
        }
        if (rawOption.requiredPermissions !== undefined) {
          if (!Array.isArray(rawOption.requiredPermissions)) add('option.permissions', `${op}.requiredPermissions`, 'requiredPermissions 必须是数组。');
          else {
            const seen = new Set<string>();
            rawOption.requiredPermissions.forEach((id, index) => {
              if (!isToken(id)) add('option.permission-id', `${op}.requiredPermissions[${index}]`, '权限 id 必须是小写短横线标识。');
              else if (seen.has(id)) add('option.permission-duplicate', `${op}.requiredPermissions[${index}]`, '同一选项的所需权限不得重复。');
              else if (!permissionIds.has(id)) add('option.permission-unknown', `${op}.requiredPermissions[${index}]`, `选项引用了未声明的权限：${id}。`);
              else seen.add(id);
            });
          }
        }
        if (rawOption.timeCostMinutes !== undefined && (!isNonNegativeInteger(rawOption.timeCostMinutes) || rawOption.timeCostMinutes > 10080)) {
          add('option.time-cost', `${op}.timeCostMinutes`, 'timeCostMinutes 必须是 0–10080 的整数。');
        }
        const decision = validateVideoCaseDecisionSpec(rawOption.decision, `${op}.decision`);
        if (!decision.ok) {
          for (const issue of decision.errors) add('option.decision-invalid', issue.path, issue.message);
        }
        if (!isRecord(rawOption.outcome)) {
          add('outcome.type', `${op}.outcome`, 'outcome 必须是对象。');
        } else {
          const outcome = rawOption.outcome;
          if (!isText(outcome.title, 160)) add('outcome.title', `${op}.outcome.title`, '结果 title 必须是非空文本。');
          if (!isText(outcome.detail, 1600)) add('outcome.detail', `${op}.outcome.detail`, '结果 detail 必须是非空文本。');
          for (const key of ['statusLabel', 'nextHint'] as const) {
            if (outcome[key] !== undefined && !isText(outcome[key], 160)) add('outcome.text', `${op}.outcome.${key}`, `${key} 若提供必须是非空文本。`);
          }
          if (outcome.tags !== undefined && (!Array.isArray(outcome.tags) || outcome.tags.some((tag) => !isText(tag, 60)))) add('outcome.tags', `${op}.outcome.tags`, '结果 tags 必须是非空短文本数组。');
          if (!isRecord(outcome.effects)) {
            add('outcome.effects', `${op}.outcome.effects`, '结果 effects 必须是对象。');
          } else {
            for (const key of Object.keys(outcome.effects)) {
              if (!(VIDEO_CASE_STAT_KEYS as readonly string[]).includes(key)) {
                add('outcome.effect-key', `${op}.outcome.effects.${key}`, '结果 effects 含未知状态键。');
              } else {
                const value = outcome.effects[key];
                if (typeof value !== 'number' || !Number.isInteger(value) || value < -100 || value > 100) {
                  add('outcome.effect-value', `${op}.outcome.effects.${key}`, '结果效果必须是 −100..100 的整数。');
                }
              }
            }
          }
        }
      });
    });
  });

  return finish();
}

export function assertValidVideoCasePack(input: unknown): VideoCasePack {
  const result = validateVideoCasePack(input);
  if (!result.ok) {
    throw new Error(`视频病例包无效：${result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ')}`);
  }
  return result.value;
}
