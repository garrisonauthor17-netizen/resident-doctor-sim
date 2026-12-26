import {
  VIDEO_CASE_PHASES,
  VIDEO_CASE_SAVE_SCHEMA_VERSION,
  VIDEO_CASE_STATE_SCHEMA_VERSION,
  VIDEO_CASE_STAT_KEYS,
  type VideoCaseHistoryEntry,
  type VideoCaseIssue,
  type VideoCaseOption,
  type VideoCasePack,
  type VideoCaseSaveEnvelope,
  type VideoCaseState,
  type VideoCaseStats,
  type VideoCaseValidationResult,
} from './types';
import { assertValidVideoCasePack, validateVideoCasePack } from './validate';

export const VIDEO_CASE_STAT_MIN = 0;
export const VIDEO_CASE_STAT_MAX = 100;

export type VideoCaseSelectionResult =
  | { ok: true; state: VideoCaseState; entry: VideoCaseHistoryEntry }
  | { ok: false; code: string; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function copyStats(stats: VideoCaseStats): VideoCaseStats {
  return { safety: stats.safety, trust: stats.trust, fatigue: stats.fatigue };
}

function clamp(value: number): number {
  return Math.max(VIDEO_CASE_STAT_MIN, Math.min(VIDEO_CASE_STAT_MAX, value));
}

function initialState(pack: VideoCasePack): VideoCaseState {
  return {
    schemaVersion: VIDEO_CASE_STATE_SCHEMA_VERSION,
    packId: pack.id,
    packVersion: pack.version,
    phase: 'decision',
    caseIndex: 0,
    stepIndex: 0,
    stats: copyStats(pack.initialStats),
    elapsedMinutes: 0,
    history: [],
    pending: null,
  };
}

/** 新开一份视频病例档；不读取/写入浏览器存储，也不触碰旧夜班或职业切片存档。 */
export function createVideoCaseState(pack: VideoCasePack): VideoCaseState {
  assertValidVideoCasePack(pack);
  return initialState(pack);
}

export function getVideoCaseStep(pack: VideoCasePack, state: VideoCaseState) {
  const definition = pack.cases[state.caseIndex];
  return definition?.steps[state.stepIndex];
}

export function getVideoCaseOption(pack: VideoCasePack, state: VideoCaseState, optionId: string): VideoCaseOption | undefined {
  return getVideoCaseStep(pack, state)?.options.find((option) => option.id === optionId);
}

/** 缺少任一所需权限即不可选；空/缺省 requiredPermissions 表示不设专门限制。 */
export function videoCaseOptionAllowed(pack: VideoCasePack, option: VideoCaseOption): boolean {
  const required = option.requiredPermissions ?? [];
  if (required.length === 0) return true;
  const granted = new Set(pack.actor.grantedPermissionIds);
  return required.every((permissionId) => granted.has(permissionId));
}

export function getVideoCaseOptionLockReason(pack: VideoCasePack, option: VideoCaseOption): string | undefined {
  if (videoCaseOptionAllowed(pack, option)) return undefined;
  const permissionIds = new Set(option.requiredPermissions ?? []);
  const labels = pack.permissions.filter((permission) => permissionIds.has(permission.id)).map((permission) => permission.label);
  return `当前授权未包含：${labels.join('、') || '所需权限'}`;
}

function blocked(code: string, message: string): VideoCaseSelectionResult {
  return { ok: false, code, message };
}

function applySelection(pack: VideoCasePack, state: VideoCaseState, optionId: string): VideoCaseSelectionResult {
  if (state.phase !== 'decision') return blocked('phase', '只有等待选择的步骤才能作出决定。');
  const definition = pack.cases[state.caseIndex];
  const step = definition?.steps[state.stepIndex];
  const option = step?.options.find((candidate) => candidate.id === optionId);
  if (!definition || !step || !option) return blocked('option-missing', `当前步骤不存在选项：${optionId}。`);
  if (!videoCaseOptionAllowed(pack, option)) {
    return blocked('permission', getVideoCaseOptionLockReason(pack, option) ?? '当前授权不足。');
  }

  const before = copyStats(state.stats);
  const after = copyStats(state.stats);
  const effects: Partial<VideoCaseStats> = {};
  const delta: Partial<VideoCaseStats> = {};
  for (const key of VIDEO_CASE_STAT_KEYS) {
    const rawEffect = option.outcome.effects[key];
    if (rawEffect === undefined) continue;
    effects[key] = rawEffect;
    after[key] = clamp(before[key] + rawEffect);
    delta[key] = after[key] - before[key];
  }
  const timeCostMinutes = option.timeCostMinutes ?? 0;
  const entry: VideoCaseHistoryEntry = {
    caseIndex: state.caseIndex,
    caseId: definition.id,
    caseTitle: definition.title,
    stepIndex: state.stepIndex,
    stepId: step.id,
    stepTitle: step.title,
    optionId: option.id,
    optionLabel: option.label,
    intent: option.decision.intent,
    outcomeTitle: option.outcome.title,
    effects,
    delta,
    statsBefore: before,
    statsAfter: copyStats(after),
    timeCostMinutes,
    decidedAtMinute: state.elapsedMinutes,
  };
  const next: VideoCaseState = {
    ...state,
    phase: 'feedback',
    stats: after,
    elapsedMinutes: state.elapsedMinutes + timeCostMinutes,
    history: [...state.history, entry],
    pending: entry,
  };
  return { ok: true, state: next, entry };
}

/**
 * 纯函数式选择：先校验权限，再按内容包声明的效果确定性结算并夹取 0–100。
 * 返回新状态；输入 state 不会被修改。等待复盘的同一选择不可重复提交。
 */
export function selectVideoCaseOption(pack: VideoCasePack, state: VideoCaseState, optionId: string): VideoCaseSelectionResult {
  return applySelection(pack, state, optionId);
}

/** 确认结果后推进：同病例进入下一步，最后一步后进入可选的病例复盘。 */
export function confirmVideoCaseFeedback(pack: VideoCasePack, state: VideoCaseState): VideoCaseState {
  if (state.phase !== 'feedback' || state.pending === null) {
    throw new Error('只有等待确认的结果才能确认。');
  }
  const definition = pack.cases[state.caseIndex];
  if (!definition) throw new Error('当前病例不存在。');
  if (state.stepIndex + 1 < definition.steps.length) {
    return { ...state, phase: 'decision', stepIndex: state.stepIndex + 1, pending: null };
  }
  return { ...state, phase: 'case-review', pending: null };
}

/** 从病例复盘继续：进入下一例的第一步，或在最后一例后停在开放的原型终点。 */
export function continueAfterVideoCaseReview(pack: VideoCasePack, state: VideoCaseState): VideoCaseState {
  if (state.phase !== 'case-review') throw new Error('只有病例复盘阶段才能继续下一例。');
  if (state.caseIndex + 1 < pack.cases.length) {
    return { ...state, phase: 'decision', caseIndex: state.caseIndex + 1, stepIndex: 0, pending: null };
  }
  return { ...state, phase: 'finished', pending: null };
}

export function getVideoCaseCaseEntries(state: VideoCaseState, caseIndex = state.caseIndex): VideoCaseHistoryEntry[] {
  return state.history.filter((entry) => entry.caseIndex === caseIndex);
}

export function countCompletedVideoCases(state: VideoCaseState): number {
  if (state.phase === 'finished') return state.history.length === 0 ? 0 : state.caseIndex + 1;
  // 只有已经离开上一例（进入下一例）时，上一例才计入完成；复盘本身仍属于当前病例。
  return state.caseIndex;
}

export function createVideoCaseSaveEnvelope(state: VideoCaseState, savedAt = new Date().toISOString()): VideoCaseSaveEnvelope {
  return {
    schemaVersion: VIDEO_CASE_SAVE_SCHEMA_VERSION,
    packId: state.packId,
    packVersion: state.packVersion,
    savedAt,
    state: {
      ...state,
      stats: copyStats(state.stats),
      history: state.history.map((entry) => ({ ...entry })),
      pending: state.pending ? { ...state.pending } : null,
    },
  };
}

export interface LoadedVideoCaseSave {
  state: VideoCaseState;
  savedAt: string;
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableValue(value[key])]));
}

function sameData(left: unknown, right: unknown): boolean {
  return JSON.stringify(stableValue(left)) === JSON.stringify(stableValue(right));
}

function statShapeValid(stats: unknown): boolean {
  if (!isRecord(stats) || Object.keys(stats).length !== VIDEO_CASE_STAT_KEYS.length) return false;
  return VIDEO_CASE_STAT_KEYS.every((key) => {
    const value = stats[key];
    return typeof value === 'number' && Number.isInteger(value) && value >= VIDEO_CASE_STAT_MIN && value <= VIDEO_CASE_STAT_MAX;
  });
}

/**
 * 严格读档：先检查版本和结构，再用内容包从头重放 history，确认每一步选择、
 * 权限、结算、逻辑时间与当前阶段均与存档一致。不接受旧游戏/其他内容包/被篡改的状态。
 */
export function parseVideoCaseSave(input: unknown, pack: VideoCasePack): VideoCaseValidationResult<LoadedVideoCaseSave> {
  const issues: VideoCaseIssue[] = [];
  const add = (code: string, path: string, message: string) => issues.push({ code, path, message });
  const failed = (): VideoCaseValidationResult<LoadedVideoCaseSave> => ({ ok: false, issues });
  const packValidation = validateVideoCasePack(pack);
  if (!packValidation.ok) {
    add('pack.invalid', 'pack', '用于读档的内容包无效。');
    return failed();
  }
  if (!isRecord(input)) {
    add('save.type', 'save', '存档必须是对象。');
    return failed();
  }
  if (input.schemaVersion !== VIDEO_CASE_SAVE_SCHEMA_VERSION) add('save.schema', 'save.schemaVersion', '存档 schemaVersion 不兼容。');
  if (input.packId !== pack.id) add('save.pack', 'save.packId', '存档属于其他内容包。');
  if (input.packVersion !== pack.version) add('save.pack-version', 'save.packVersion', '存档对应的内容包版本与当前不一致；请显式迁移后再读取。');
  if (typeof input.savedAt !== 'string' || Number.isNaN(Date.parse(input.savedAt))) add('save.savedAt', 'save.savedAt', 'savedAt 必须是可解析的时间文本。');
  if (!isRecord(input.state)) {
    add('state.type', 'save.state', 'state 必须是对象。');
    return failed();
  }
  const raw = input.state;
  if (raw.schemaVersion !== VIDEO_CASE_STATE_SCHEMA_VERSION) add('state.schema', 'save.state.schemaVersion', '状态 schemaVersion 不兼容。');
  if (raw.packId !== pack.id || raw.packVersion !== pack.version) add('state.pack', 'save.state', '状态与内容包标识不一致。');
  if (typeof raw.phase !== 'string' || !(VIDEO_CASE_PHASES as readonly string[]).includes(raw.phase)) add('state.phase', 'save.state.phase', 'phase 无效。');
  if (!statShapeValid(raw.stats)) add('state.stats', 'save.state.stats', 'stats 必须包含且仅包含三项 0–100 整数。');
  if (typeof raw.elapsedMinutes !== 'number' || !Number.isInteger(raw.elapsedMinutes) || raw.elapsedMinutes < 0) add('state.elapsed', 'save.state.elapsedMinutes', 'elapsedMinutes 必须是非负整数。');
  if (!Array.isArray(raw.history)) {
    add('state.history', 'save.state.history', 'history 必须是数组。');
    return failed();
  }
  if (raw.pending !== null && !isRecord(raw.pending)) add('state.pending', 'save.state.pending', 'pending 必须为 null 或结果对象。');
  if (issues.length > 0) return failed();

  // 从头确定性重放；任何权限不足、非法选项、重复提交、历史顺序或字段篡改均无法得到原存档。
  let expected = initialState(pack);
  for (let index = 0; index < raw.history.length; index += 1) {
    const entry = raw.history[index];
    const p = `save.state.history[${index}]`;
    if (!isRecord(entry) || typeof entry.optionId !== 'string') {
      add('state.history-entry', p, '历史条目缺少合法的 optionId。');
      return failed();
    }
    // 每次选择确认后才允许下一步；跨过一例的复盘后，下一条历史才可进入下一例。
    if (index > 0) {
      if (expected.phase === 'feedback') expected = confirmVideoCaseFeedback(pack, expected);
      if (expected.phase === 'case-review') expected = continueAfterVideoCaseReview(pack, expected);
    }
    const result = applySelection(pack, expected, entry.optionId);
    if (!result.ok) {
      add('state.history-replay', p, result.message);
      return failed();
    }
    if (!sameData(entry, result.entry)) {
      add('state.history-mismatch', p, '历史条目的结果、差值、时间或文案与当前内容包的确定性结算不一致。');
      return failed();
    }
    expected = result.state;
  }

  // 历史只记录已作出的选择；确认与复盘后的继续是确定性的前向阶段。
  const candidates: VideoCaseState[] = [expected];
  if (expected.phase === 'feedback') {
    const confirmed = confirmVideoCaseFeedback(pack, expected);
    candidates.push(confirmed);
    if (confirmed.phase === 'case-review') candidates.push(continueAfterVideoCaseReview(pack, confirmed));
  }
  if (!candidates.some((candidate) => sameData(raw, candidate))) {
    add('state.state-mismatch', 'save.state', '当前阶段、步骤、长期状态或逻辑时间与选择历史不一致。');
    return failed();
  }
  const matched = candidates.find((candidate) => sameData(raw, candidate));
  if (!matched) return failed();
  return { ok: true, value: { state: matched, savedAt: input.savedAt as string }, issues: [] };
}
