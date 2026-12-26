import {
  EMERGENCY_EPISODE_IDS,
  EMERGENCY_SHIFT_KIND,
  EMERGENCY_SHIFT_SCHEMA_VERSION,
  EmergencyContentError,
  EmergencyShiftError,
  P0_PERMISSION_MODES,
  type EmergencyActionCategory,
  type EmergencyEpisodeId,
  type EmergencyEvidenceTag,
  type EmergencyShiftPack,
} from './contract';

const TOKEN = /^[A-Za-z][A-Za-z0-9_.:(){}-]*$/;
/** 发布版本允许以数字开头（例如 1.0.0-test / 2026.12+build.1），但仍是不可含空白的机器标识。 */
const VERSION_ID = /^[A-Za-z0-9][A-Za-z0-9_.+-]*$/;
const SHA256 = /^sha256:[0-9a-f]{64}$/;
const CATEGORIES: ReadonlySet<EmergencyActionCategory> = new Set([
  'assessment',
  'monitoring',
  'investigation',
  'medication-strategy',
  'procedure',
  'consultation',
  'handoff',
  'patient-communication',
  'other',
]);
const TAGS: ReadonlySet<EmergencyEvidenceTag> = new Set([
  'preferred',
  'acceptable',
  'conditional',
  'incorrect',
  'dangerous',
]);
const PERMISSIONS: ReadonlySet<string> = new Set(P0_PERMISSION_MODES);
const RELEASE_HASH_KEYS = [
  'trajectoryManifestHash',
  'narrativeLockHash',
  'medicalEducationHash',
  'contentHash',
] as const;

type Obj = Record<string, unknown>;

function isRecord(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function token(issues: string[], path: string, value: unknown): void {
  if (typeof value !== 'string' || !TOKEN.test(value)) {
    issues.push(`${path} 必须是合法的不透明标识（不能含空白或玩家文案）`);
  }
}

function versionId(issues: string[], path: string, value: unknown): void {
  if (typeof value !== 'string' || !VERSION_ID.test(value)) {
    issues.push(`${path} 必须是合法版本标识（数字或字母开头，不能含空白或玩家文案）`);
  }
}

function scalar(issues: string[], path: string, value: unknown): void {
  if (
    typeof value !== 'string' &&
    typeof value !== 'number' &&
    typeof value !== 'boolean'
  ) {
    issues.push(`${path} 必须是字符串、数字或布尔值`);
  } else if (typeof value === 'number' && !Number.isFinite(value)) {
    issues.push(`${path} 必须是有限数字`);
  }
}

function condition(
  issues: string[],
  path: string,
  value: unknown,
  depth = 0,
): void {
  if (depth > 40) {
    issues.push(`${path} 条件嵌套过深`);
    return;
  }
  if (!isRecord(value)) {
    issues.push(`${path} 必须是条件对象`);
    return;
  }
  switch (value.kind) {
    case 'event-occurs':
      token(issues, `${path}.event`, value.event);
      return;
    case 'flag-equals':
      token(issues, `${path}.key`, value.key);
      scalar(issues, `${path}.value`, value.value);
      return;
    case 'flag-at-least':
    case 'flag-below':
      token(issues, `${path}.key`, value.key);
      if (!isFiniteNumber(value.value)) issues.push(`${path}.value 必须是有限数字`);
      return;
    case 'clock-at-least':
    case 'clock-below':
      if (!isNonNegativeInt(value.minute)) {
        issues.push(`${path}.minute 必须是非负安全整数`);
      }
      return;
    case 'all':
    case 'any':
      if (!Array.isArray(value.conditions) || value.conditions.length === 0) {
        issues.push(`${path}.conditions 必须是非空数组`);
        return;
      }
      value.conditions.forEach((item, index) =>
        condition(issues, `${path}.conditions[${index}]`, item, depth + 1),
      );
      return;
    case 'not':
      condition(issues, `${path}.condition`, value.condition, depth + 1);
      return;
    default:
      issues.push(`${path}.kind 不是支持的条件类型`);
  }
}

function conditions(issues: string[], path: string, value: unknown, required = false): void {
  if (value === undefined && !required) return;
  if (!Array.isArray(value) || (required && value.length === 0)) {
    issues.push(`${path} 必须是${required ? '非空' : ''}条件数组`);
    return;
  }
  value.forEach((item, index) => condition(issues, `${path}[${index}]`, item));
}

function effects(issues: string[], path: string, value: unknown, required = false): void {
  if (value === undefined && !required) return;
  if (!Array.isArray(value) || (required && value.length === 0)) {
    issues.push(`${path} 必须是${required ? '非空' : ''}效果数组`);
    return;
  }
  value.forEach((raw, index) => {
    const at = `${path}[${index}]`;
    if (!isRecord(raw)) {
      issues.push(`${at} 必须是效果对象`);
      return;
    }
    token(issues, `${at}.key`, raw.key);
    if (raw.kind === 'set' || raw.kind === 'append') {
      scalar(issues, `${at}.value`, raw.value);
    } else if (raw.kind === 'increment') {
      if (!isFiniteNumber(raw.by) || raw.by === 0) {
        issues.push(`${at}.by 必须是非零有限数字`);
      }
    } else {
      issues.push(`${at}.kind 不是支持的效果类型`);
    }
  });
}

function tokenList(issues: string[], path: string, value: unknown, required = false): void {
  if (value === undefined && !required) return;
  if (!Array.isArray(value) || (required && value.length === 0)) {
    issues.push(`${path} 必须是${required ? '非空' : ''}标识数组`);
    return;
  }
  value.forEach((item, index) => token(issues, `${path}[${index}]`, item));
}

function duplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  return values.filter((value) => (seen.has(value) ? true : (seen.add(value), false)));
}

/**
 * Pure semantic validation. It checks structure and reference integrity only;
 * it never decides whether clinical content is medically correct.
 */
export function validateEmergencyShiftPack(input: unknown): string[] {
  const issues: string[] = [];
  if (!isRecord(input)) return ['内容包必须是对象'];
  const p = input as Partial<EmergencyShiftPack> & Obj;
  if (p.schemaVersion !== EMERGENCY_SHIFT_SCHEMA_VERSION) {
    issues.push(`schemaVersion 必须为 ${EMERGENCY_SHIFT_SCHEMA_VERSION}`);
  }
  if (p.kind !== EMERGENCY_SHIFT_KIND) issues.push(`kind 必须为 ${EMERGENCY_SHIFT_KIND}`);
  token(issues, 'packId', p.packId);
  if (
    !isRecord(p.setting) ||
    p.setting.department !== 'emergency' ||
    p.setting.shiftKind !== 'day' ||
    p.setting.ordinal !== 1
  ) {
    issues.push('setting 必须固定为首个急诊白班（emergency / day / 1）');
  }
  if (!isRecord(p.release)) {
    issues.push('release 必须是对象');
  } else {
    const r = p.release;
    if (r.track !== 'P0') issues.push('release.track 必须为 P0');
    versionId(issues, 'release.trajectoryVersion', r.trajectoryVersion);
    versionId(issues, 'release.contentVersion', r.contentVersion);
    const origins = ['formal', 'synthetic-test-fixture'];
    if (origins.indexOf(String(r.origin)) < 0) issues.push('release.origin 不合法');
    if (r.origin === 'synthetic-test-fixture') {
      if (r.reviewStatus !== 'synthetic-fixture') {
        issues.push('测试夹具 release.reviewStatus 必须为 synthetic-fixture');
      }
      for (const key of RELEASE_HASH_KEYS) {
        if (r[key] !== null) issues.push(`测试夹具 release.${key} 必须为 null`);
      }
    } else if (r.origin === 'formal') {
      if (r.reviewStatus !== 'pending-review' && r.reviewStatus !== 'approved-locked') {
        issues.push('正式来源 release.reviewStatus 必须是 pending-review 或 approved-locked');
      }
      for (const key of RELEASE_HASH_KEYS) {
        if (r[key] !== null && (typeof r[key] !== 'string' || !SHA256.test(r[key] as string))) {
          issues.push(`release.${key} 必须为 null 或 sha256:<64位小写十六进制>`);
        }
      }
    }
  }
  if (
    !Array.isArray(p.episodes) ||
    !Array.isArray(p.actions) ||
    !Array.isArray(p.education) ||
    !Array.isArray(p.rules)
  ) {
    issues.push('episodes/actions/education/rules 必须是数组');
    return issues;
  }

  const episodeIds: string[] = [];
  const rawTerminals: string[] = [];
  // Event templates are protocol hooks. Remember which case emits each one so
  // a rule cannot subscribe to another case's event (or an unregistered event).
  const emittedTemplates = new Map<string, Set<string>>();
  const registerEmitted = (template: string, episodeId: unknown): void => {
    if (!template) return;
    const owners = emittedTemplates.get(template) ?? new Set<string>();
    owners.add(String(episodeId));
    emittedTemplates.set(template, owners);
  };
  for (const [index, raw] of (p.episodes as unknown[]).entries()) {
    const path = `episodes[${index}]`;
    if (!isRecord(raw)) {
      issues.push(`${path} 必须是对象`);
      continue;
    }
    if (!EMERGENCY_EPISODE_IDS.includes(raw.id as EmergencyEpisodeId)) {
      issues.push(`${path}.id 必须是 CS-01 或 CS-06`);
    } else {
      episodeIds.push(raw.id as string);
    }
    if (!Array.isArray(raw.terminalRules) || raw.terminalRules.length === 0) {
      issues.push(`${path}.terminalRules 不能为空`);
      continue;
    }
    const ruleIds: string[] = [];
    raw.terminalRules.forEach((r: unknown, rIndex: number) => {
      const at = `${path}.terminalRules[${rIndex}]`;
      if (!isRecord(r)) {
        issues.push(`${at} 必须是对象`);
        return;
      }
      token(issues, `${at}.id`, r.id);
      if (typeof r.id === 'string') ruleIds.push(r.id);
      conditions(issues, `${at}.when`, r.when, true);
      token(issues, `${at}.outcomeRef`, r.outcomeRef);
      token(issues, `${at}.educationId`, r.educationId);
    });
    for (const dup of duplicates(ruleIds)) issues.push(`${path} 终局规则 id 重复：${dup}`);
  }
  for (const episodeId of EMERGENCY_EPISODE_IDS) {
    if (!episodeIds.includes(episodeId)) issues.push(`缺少病例 ${episodeId}，两例必须同时开放`);
  }
  for (const dup of duplicates(episodeIds)) issues.push(`episodes id 重复：${dup}`);

  const educationIds: string[] = [];
  for (const [index, raw] of (p.education as unknown[]).entries()) {
    const path = `education[${index}]`;
    if (!isRecord(raw)) {
      issues.push(`${path} 必须是对象`);
      continue;
    }
    token(issues, `${path}.id`, raw.id);
    if (typeof raw.id === 'string') educationIds.push(raw.id);
    if (!EMERGENCY_EPISODE_IDS.includes(raw.episodeId as EmergencyEpisodeId)) {
      issues.push(`${path}.episodeId 不合法`);
    }
    token(issues, `${path}.contentRef`, raw.contentRef);
    if (raw.skippable !== true) issues.push(`${path}.skippable 必须为 true（B 案可跳过）`);
    if (raw.defaultShow !== true) issues.push(`${path}.defaultShow 必须为 true（B 案默认展示）`);
  }
  for (const dup of duplicates(educationIds)) issues.push(`education id 重复：${dup}`);

  const actionIds: string[] = [];
  for (const [index, raw] of (p.actions as unknown[]).entries()) {
    const path = `actions[${index}]`;
    if (!isRecord(raw)) {
      issues.push(`${path} 必须是对象`);
      continue;
    }
    token(issues, `${path}.id`, raw.id);
    if (typeof raw.id === 'string') actionIds.push(raw.id);
    if (!EMERGENCY_EPISODE_IDS.includes(raw.episodeId as EmergencyEpisodeId)) {
      issues.push(`${path}.episodeId 不合法`);
    }
    if (!CATEGORIES.has(raw.category as EmergencyActionCategory)) {
      issues.push(`${path}.category 不合法`);
    }
    const perms = Array.isArray(raw.permissions) ? raw.permissions : [];
    if (!Array.isArray(raw.permissions) || perms.length === 0) {
      issues.push(`${path}.permissions 必须是非空数组`);
    }
    for (const perm of perms) {
      if (typeof perm !== 'string' || !PERMISSIONS.has(perm)) {
        issues.push(`${path}.permissions 含未知权限`);
      }
      if (perm === 'BLOCKED') {
        issues.push(`${path} 为 BLOCKED，不得注册为可执行动作；请留在非执行阻断提示清单`);
      }
    }
    for (const dup of duplicates(perms as string[])) issues.push(`${path}.permissions 重复：${dup}`);
    const executors = Array.isArray(raw.executors) ? raw.executors : [];
    tokenList(issues, `${path}.executors`, raw.executors, true);
    for (const dup of duplicates(executors as string[])) issues.push(`${path}.executors 重复：${dup}`);
    const maxUses = raw.maxUses === undefined ? 1 : raw.maxUses;
    if (!isNonNegativeInt(maxUses) || maxUses < 1) issues.push(`${path}.maxUses 必须是正整数`);
    tokenList(issues, `${path}.numericCardRefs`, raw.numericCardRefs);
    tokenList(issues, `${path}.verificationRefs`, raw.verificationRefs);
    conditions(issues, `${path}.requires`, raw.requires);
    effects(issues, `${path}.effects`, raw.effects);

    if (!isRecord(raw.order)) {
      issues.push(`${path}.order 必须是对象`);
    } else {
      const order = raw.order;
      const mode = order.mode;
      token(issues, `${path}.order.terminalEvent`, order.terminalEvent);
      token(issues, `${path}.order.terminalState`, order.terminalState);
      const terminal = typeof order.terminalEvent === 'string' ? order.terminalEvent : '';
      const click = typeof order.clickEvent === 'string' ? order.clickEvent : '';
      const stages = Array.isArray(order.stages) ? order.stages : [];
      const allEvents = [terminal, click, ...stages.map((s) => isRecord(s) ? String(s.event ?? '') : '')];
      const usesN = allEvents.some((e) => e.includes('{n}'));
      if (maxUses === 1 && usesN) issues.push(`${path} 单次动作不得使用 {n} 事件模板`);
      if (typeof maxUses === 'number' && maxUses > 1 && !terminal.includes('{n}')) {
        issues.push(`${path} 重复动作的 terminalEvent 必须含 {n}`);
      }
      if (terminal) {
        rawTerminals.push(terminal);
        registerEmitted(terminal, raw.episodeId);
      }
      if (mode === 'direct') {
        if (!perms.includes('R-OWN') || !executors.includes('PLAYER')) {
          issues.push(`${path} direct 必须同时含 R-OWN 且实际执行者含 PLAYER`);
        }
        if (perms.includes('R-REQUEST') || perms.includes('TEAM-ONLY')) {
          issues.push(`${path} direct 不得混入 R-REQUEST 或 TEAM-ONLY`);
        }
        if (order.clickEvent !== undefined || order.stages !== undefined) {
          issues.push(`${path} direct 不得声明 clickEvent/stages`);
        }
        if (!isNonNegativeInt(order.clickDurationMin)) {
          issues.push(`${path}.order.clickDurationMin 必须是非负安全整数`);
        }
      } else if (mode === 'staged') {
        if (!perms.includes('R-ACTIVATE') && !perms.includes('R-REQUEST')) {
          issues.push(`${path} staged 必须含 R-ACTIVATE 或 R-REQUEST`);
        }
        if (executors.includes('PLAYER')) {
          issues.push(`${path} staged 的实际执行者不得包含 PLAYER（点击与执行分离）`);
        }
        if (!isNonEmptyString(order.clickEvent)) issues.push(`${path} staged 必须有 clickEvent`);
        if (!isNonEmptyString(order.clickState)) issues.push(`${path} staged 必须有 clickState`);
        if (!isNonNegativeInt(order.clickDurationMin)) {
          issues.push(`${path}.order.clickDurationMin 必须是非负安全整数`);
        }
        if (!Array.isArray(order.stages) || stages.length === 0) {
          issues.push(`${path} staged 必须有非空 stages`);
        } else {
          let previous = -1;
          stages.forEach((stage: unknown, sIndex: number) => {
            const at = `${path}.order.stages[${sIndex}]`;
            if (!isRecord(stage)) {
              issues.push(`${at} 必须是对象`);
              return;
            }
            token(issues, `${at}.event`, stage.event);
            if (!isNonNegativeInt(stage.afterMin)) {
              issues.push(`${at}.afterMin 必须是非负安全整数`);
            } else {
              if (stage.afterMin < previous) issues.push(`${at}.afterMin 必须单调不减`);
              previous = stage.afterMin;
            }
            if (typeof stage.event === 'string') registerEmitted(stage.event, raw.episodeId);
          });
          const last = stages[stages.length - 1];
          if (!isRecord(last) || last.event !== order.terminalEvent) {
            issues.push(`${path} staged 的最后一个 stage.event 必须等于 terminalEvent`);
          }
          const first = stages[0];
          if (
            isRecord(first) &&
            isNonNegativeInt(first.afterMin) &&
            isNonNegativeInt(order.clickDurationMin) &&
            first.afterMin < order.clickDurationMin
          ) {
            issues.push(`${path} 首个阶段最早回传时间不得早于点击耗时`);
          }
        }
      } else if (mode === 'team-report') {
        if (perms.length !== 1 || perms[0] !== 'TEAM-ONLY') {
          issues.push(`${path} team-report 必须且只能声明 TEAM-ONLY 权限`);
        }
        if (executors.includes('PLAYER')) {
          issues.push(`${path} team-report 的执行者不得为 PLAYER`);
        }
        if (order.clickEvent !== undefined || order.stages !== undefined) {
          issues.push(`${path} team-report 不得声明 clickEvent/stages`);
        }
        if (Array.isArray(raw.options) && raw.options.length > 0) {
          issues.push(`${path} team-report 不提供玩家选项，不得声明非空 options`);
        }
      } else {
        issues.push(`${path}.order.mode 必须是 direct/staged/team-report`);
      }
    }

    if (raw.options !== undefined) {
      if (!Array.isArray(raw.options)) {
        issues.push(`${path}.options 必须是数组`);
      } else if (raw.options.length > 0) {
        const optionIds: string[] = [];
        raw.options.forEach((o: unknown, oIndex: number) => {
          const at = `${path}.options[${oIndex}]`;
          if (!isRecord(o)) {
            issues.push(`${at} 必须是对象`);
            return;
          }
          token(issues, `${at}.id`, o.id);
          if (typeof o.id === 'string') optionIds.push(o.id);
          if (o.contentRef !== undefined) token(issues, `${at}.contentRef`, o.contentRef);
          if (o.evidenceTag !== undefined && !TAGS.has(o.evidenceTag as EmergencyEvidenceTag)) {
            issues.push(`${at}.evidenceTag 不合法`);
          }
          conditions(issues, `${at}.requires`, o.requires);
          effects(issues, `${at}.effects`, o.effects);
        });
        for (const dup of duplicates(optionIds)) issues.push(`${path} 选项 id 重复：${dup}`);
      }
    }
  }
  for (const dup of duplicates(actionIds)) issues.push(`action id 重复：${dup}`);
  for (const dup of duplicates(rawTerminals)) issues.push(`终局事件模板重复：${dup}`);

  const ruleIds: string[] = [];
  for (const [index, raw] of (p.rules as unknown[]).entries()) {
    const path = `rules[${index}]`;
    if (!isRecord(raw)) {
      issues.push(`${path} 必须是对象`);
      continue;
    }
    token(issues, `${path}.id`, raw.id);
    if (typeof raw.id === 'string') ruleIds.push(raw.id);
    if (!EMERGENCY_EPISODE_IDS.includes(raw.episodeId as EmergencyEpisodeId)) {
      issues.push(`${path}.episodeId 不合法`);
    }
    if (!isRecord(raw.trigger)) {
      issues.push(`${path}.trigger 必须是对象`);
    } else if (raw.trigger.kind === 'event') {
      token(issues, `${path}.trigger.event`, raw.trigger.event);
      if (typeof raw.trigger.event === 'string') {
        const owners = emittedTemplates.get(raw.trigger.event);
        if (!owners) {
          issues.push(`${path}.trigger.event 未匹配任何动作事件模板：${raw.trigger.event}`);
        } else if (!owners.has(String(raw.episodeId))) {
          issues.push(`${path}.trigger.event 必须由同一病例的动作发出：${raw.trigger.event}`);
        }
      }
    } else if (raw.trigger.kind === 'clock') {
      if (!isNonNegativeInt(raw.trigger.atMin)) {
        issues.push(`${path}.trigger.atMin 必须是非负安全整数`);
      }
    } else {
      issues.push(`${path}.trigger.kind 必须是 event 或 clock`);
    }
    conditions(issues, `${path}.when`, raw.when);
    effects(issues, `${path}.effects`, raw.effects, true);
  }
  for (const dup of duplicates(ruleIds)) issues.push(`rules id 重复：${dup}`);

  // Cross-reference terminal → education after all ids are known.
  for (const raw of p.episodes as unknown[]) {
    if (!isRecord(raw) || !Array.isArray(raw.terminalRules)) continue;
    for (const r of raw.terminalRules) {
      if (!isRecord(r) || !isNonEmptyString(r.educationId)) continue;
      const edu = (p.education as unknown[]).filter(isRecord).find((e) => e.id === r.educationId);
      if (!edu) {
        issues.push(`终局规则 ${String(r.id)} 引用了不存在的 educationId：${r.educationId}`);
      } else if (edu.episodeId !== raw.id) {
        issues.push(`终局规则 ${String(r.id)} 的 education 必须属于同一病例`);
      }
    }
  }
  for (const raw of p.rules as unknown[]) {
    if (isRecord(raw) && isNonEmptyString(raw.id) && raw.id.includes(':')) {
      issues.push(`${pathSafe(raw.id)} 规则 id 不得含 ":"（保留给 rule-fired 事件）`);
    }
  }

  return issues;
}

function pathSafe(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, '?').slice(0, 80);
}

export function compileEmergencyShiftPack(input: unknown): EmergencyShiftPack {
  const issues = validateEmergencyShiftPack(input);
  if (issues.length > 0) throw new EmergencyContentError(issues);
  return input as EmergencyShiftPack;
}

/**
 * Publication gate. Structural validity or an AI-generated trajectory label
 * never satisfies this check: the human-free project still needs its locked
 * medical/narrative bundle and digests recorded by the curating worker.
 */
export function getEmergencyPublishabilityIssues(pack: EmergencyShiftPack): string[] {
  const issues = validateEmergencyShiftPack(pack);
  if (issues.length > 0) return issues;
  if (pack.release.origin !== 'formal') issues.push('仅正式来源内容包可发布，测试夹具永不进入玩家入口');
  if (pack.release.reviewStatus !== 'approved-locked') {
    issues.push('正式内容必须是 approved-locked，待审稿不得进入玩家入口');
  }
  for (const key of RELEASE_HASH_KEYS) {
    if (pack.release[key] === null) issues.push(`缺少锁定摘要 release.${key}`);
  }
  return issues;
}

export function assertPublishableEmergencyShiftPack(pack: EmergencyShiftPack): void {
  const issues = getEmergencyPublishabilityIssues(pack);
  if (issues.length > 0) throw new EmergencyShiftError('NOT_PUBLISHABLE', issues.join('；'));
}
