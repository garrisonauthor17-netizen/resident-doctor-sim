import {
  advanceCareerClock,
  assertCareerState,
  buildCareerTimeline,
  completeCareerShift,
  createCareerState,
  getCareerPracticeOverview,
  startNextCareerShift,
  type CareerScheduleCatalog,
  type CareerState,
  type ScheduledCareerShift,
} from '../domain/career';

/**
 * v0.10 职业主线试玩切片的纯契约与状态机（ARCH，D-024）。
 *
 * 这里只负责“排班班次 → 一段占位遭遇 → 一个选择与结算 → 明确确认复盘”的
 * 单机垂直切片，不包含正式剧情、医学判断或随机惩罚。排班推进全部委托给
 * domain/career.ts；Stats 是本切片独立维护的可序列化长期状态，不伪装成
 * 临床检查、医嘱事务或正式职业结局。
 */
export const CAREER_SLICE_SCHEMA_VERSION = 1 as const;
export const CAREER_SLICE_STAT_KEYS = ['trust', 'reputation', 'fatigue'] as const;
export type CareerSliceStatKey = (typeof CAREER_SLICE_STAT_KEYS)[number];
export type CareerSliceStats = Record<CareerSliceStatKey, number>;

export const CAREER_SLICE_STAT_LABELS: Readonly<Record<CareerSliceStatKey, string>> = {
  trust: '团队信任',
  reputation: '职业声誉',
  fatigue: '疲劳',
};

export const CAREER_SLICE_PHASES = ['between-shifts', 'decision', 'debrief', 'finished'] as const;
export type CareerSlicePhase = (typeof CAREER_SLICE_PHASES)[number];

export interface CareerSliceStatRequirement {
  min?: number;
  max?: number;
}

export type CareerSliceRequirement = Partial<
  Record<CareerSliceStatKey, CareerSliceStatRequirement>
>;

export interface CareerSliceChoice {
  id: string;
  label: string;
  detail?: string;
  /** 对长期状态的确定性改变；只支持三项整数增量，执行时截断在 0..100。 */
  effects: Partial<CareerSliceStats>;
  outcome: string;
  requires?: CareerSliceRequirement;
}

export interface CareerSliceEncounter {
  id: string;
  shiftTemplateId: string;
  title: string;
  body: string;
  choices: CareerSliceChoice[];
}

export interface CareerSlicePack {
  schemaVersion: typeof CAREER_SLICE_SCHEMA_VERSION;
  id: string;
  version: string;
  catalogId: string;
  label: string;
  disclaimer: string;
  startingStats: CareerSliceStats;
  encounters: CareerSliceEncounter[];
}

export interface CareerSliceHistoryRecord {
  shiftIndex: number;
  shiftTemplateId: string;
  encounterId: string;
  choiceId: string;
  delta: CareerSliceStats;
  statsAfter: CareerSliceStats;
}

/**
 * UI 交付状态：只记录复盘 B 案的跨挂载/跨刷新行为，不参与数值结算。
 * - introSeen：首次提示已经展示并被确认（或首次接触时一并处理），此后不再出现；
 * - reviewOpen：班次之间/切片终点主动再次打开上一条历史复盘，关闭前保持打开。
 * v0.10 旧存档没有该字段；读取时按 false/false 处理，下一次状态变更自动补齐。
 */
export interface CareerSliceDebriefState {
  introSeen: boolean;
  reviewOpen: boolean;
}

export interface CareerSliceState {
  schemaVersion: typeof CAREER_SLICE_SCHEMA_VERSION;
  packId: string;
  packVersion: string;
  stats: CareerSliceStats;
  phase: CareerSlicePhase;
  pendingChoiceId: string | null;
  history: CareerSliceHistoryRecord[];
  career: CareerState;
  debrief?: CareerSliceDebriefState;
}

export interface CareerSliceIssue {
  code: string;
  path: string;
  message: string;
}

export type CareerSliceErrorCode =
  | 'CAREER_SLICE_INVALID_PACK'
  | 'CAREER_SLICE_INVALID_CHOICE'
  | 'CAREER_SLICE_CHOICE_LOCKED'
  | 'CAREER_SLICE_INVALID_PHASE'
  | 'CAREER_SLICE_INVALID_STATE';

export class CareerSliceError extends Error {
  readonly code: CareerSliceErrorCode;
  readonly path: string;

  constructor(code: CareerSliceErrorCode, message: string, path = 'careerSlice') {
    super(message);
    this.name = 'CareerSliceError';
    this.code = code;
    this.path = path;
  }
}

export interface CareerSliceChoiceAvailability {
  available: boolean;
  unmet: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isStatKey(key: string): key is CareerSliceStatKey {
  return (CAREER_SLICE_STAT_KEYS as readonly string[]).includes(key);
}

function clampStat(value: number): number {
  return Math.min(100, Math.max(0, value));
}

/** 把作者写出的部分增量规整为三项完整增量（省略项为 0）；不修改输入。 */
export function normalizeCareerSliceDelta(effects: Partial<CareerSliceStats>): CareerSliceStats {
  return {
    trust: effects.trust ?? 0,
    reputation: effects.reputation ?? 0,
    fatigue: effects.fatigue ?? 0,
  };
}

/** 应用增量并逐项截断到 0..100；纯函数，不触碰输入。 */
export function applyCareerSliceDelta(
  stats: CareerSliceStats,
  delta: Partial<CareerSliceStats>,
): CareerSliceStats {
  return {
    trust: clampStat(stats.trust + (delta.trust ?? 0)),
    reputation: clampStat(stats.reputation + (delta.reputation ?? 0)),
    fatigue: clampStat(stats.fatigue + (delta.fatigue ?? 0)),
  };
}

function sameStats(left: CareerSliceStats, right: CareerSliceStats): boolean {
  return CAREER_SLICE_STAT_KEYS.every((key) => left[key] === right[key]);
}

function validStats(value: unknown): value is CareerSliceStats {
  return (
    isRecord(value) &&
    CAREER_SLICE_STAT_KEYS.every((key) => {
      const current = value[key];
      return isInteger(current) && current >= 0 && current <= 100;
    })
  );
}

/**
 * 静态校验作者内容包；返回空数组才可进入引擎。它只验证结构、引用、可枚举
 * 数值范围与确定性规则，不评价占位文本的叙事或医学质量。
 */
export function validateCareerSlicePack(
  input: unknown,
  catalog: CareerScheduleCatalog,
): CareerSliceIssue[] {
  const issues: CareerSliceIssue[] = [];
  const add = (code: string, path: string, message: string) => {
    issues.push({ code, path, message });
  };
  if (!isRecord(input)) {
    add('CAREER_SLICE_INVALID_PACK', 'pack', '职业切片内容包必须是对象。');
    return issues;
  }
  const pack = input;
  if (pack.schemaVersion !== CAREER_SLICE_SCHEMA_VERSION) {
    add('CAREER_SLICE_INVALID_PACK', 'schemaVersion', '职业切片内容包 schemaVersion 必须为 1。');
  }
  for (const key of ['id', 'version', 'catalogId', 'label', 'disclaimer'] as const) {
    if (!isNonEmptyText(pack[key])) {
      add('CAREER_SLICE_INVALID_PACK', key, `${key} 必须是非空字符串。`);
    }
  }
  if (pack.catalogId !== catalog.id) {
    add('CAREER_SLICE_INVALID_PACK', 'catalogId', '内容包的 catalogId 与提供排班目录不一致。');
  }
  try {
    if (getCareerPracticeOverview(catalog) === null) {
      add(
        'CAREER_SLICE_INVALID_PACK',
        'catalog.practice',
        '职业试玩切片只接受声明规培末期一线授权定位的排班目录。',
      );
    }
  } catch (error) {
    add(
      'CAREER_SLICE_INVALID_PACK',
      'catalog.practice',
      `排班目录的职业定位无效：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!validStats(pack.startingStats)) {
    add(
      'CAREER_SLICE_INVALID_PACK',
      'startingStats',
      'startingStats 必须包含 trust / reputation / fatigue 三项 0..100 的整数。',
    );
  }

  let timeline: ScheduledCareerShift[] = [];
  try {
    timeline = buildCareerTimeline(catalog);
  } catch (error) {
    add(
      'CAREER_SLICE_INVALID_PACK',
      'catalog',
      `排班目录无法展开：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const scheduledTemplateIds = [...new Set(timeline.map((shift) => shift.shiftTemplateId))];
  if (timeline.length === 0) {
    add('CAREER_SLICE_INVALID_PACK', 'catalog.track', '职业切片至少需要一个可玩班次。');
  }
  if (!Array.isArray(pack.encounters)) {
    add('CAREER_SLICE_INVALID_PACK', 'encounters', 'encounters 必须是数组。');
    return issues;
  }
  const seenEncounterIds = new Set<string>();
  const seenTemplates = new Set<string>();
  pack.encounters.forEach((rawEncounter, encounterIndex) => {
    const base = `encounters[${encounterIndex}]`;
    if (!isRecord(rawEncounter)) {
      add('CAREER_SLICE_INVALID_PACK', base, '遭遇必须是对象。');
      return;
    }
    const encounter = rawEncounter;
    if (!isNonEmptyText(encounter.id)) {
      add('CAREER_SLICE_INVALID_PACK', `${base}.id`, '遭遇 id 必须是非空字符串。');
    } else if (seenEncounterIds.has(encounter.id)) {
      add('CAREER_SLICE_INVALID_PACK', `${base}.id`, `遭遇 id "${encounter.id}" 重复。`);
    } else {
      seenEncounterIds.add(encounter.id);
    }
    if (
      !isNonEmptyText(encounter.shiftTemplateId) ||
      !scheduledTemplateIds.includes(encounter.shiftTemplateId)
    ) {
      add(
        'CAREER_SLICE_INVALID_PACK',
        `${base}.shiftTemplateId`,
        '遭遇必须绑定当前轨道实际使用的班次模板。',
      );
    } else if (seenTemplates.has(encounter.shiftTemplateId)) {
      add(
        'CAREER_SLICE_INVALID_PACK',
        `${base}.shiftTemplateId`,
        `班次模板 "${encounter.shiftTemplateId}" 被多个遭遇重复绑定。`,
      );
    } else {
      seenTemplates.add(encounter.shiftTemplateId);
    }
    for (const field of ['title', 'body'] as const) {
      if (!isNonEmptyText(encounter[field])) {
        add('CAREER_SLICE_INVALID_PACK', `${base}.${field}`, `${field} 必须是非空纯文本。`);
      }
    }
    if (!Array.isArray(encounter.choices) || encounter.choices.length < 2 || encounter.choices.length > 4) {
      add('CAREER_SLICE_INVALID_PACK', `${base}.choices`, '每个遭遇必须有 2 至 4 个选择。');
      return;
    }
    const seenChoices = new Set<string>();
    encounter.choices.forEach((rawChoice, choiceIndex) => {
      const choicePath = `${base}.choices[${choiceIndex}]`;
      if (!isRecord(rawChoice)) {
        add('CAREER_SLICE_INVALID_PACK', choicePath, '选择必须是对象。');
        return;
      }
      const choice = rawChoice;
      if (!isNonEmptyText(choice.id)) {
        add('CAREER_SLICE_INVALID_PACK', `${choicePath}.id`, '选择 id 必须是非空字符串。');
      } else if (seenChoices.has(choice.id)) {
        add('CAREER_SLICE_INVALID_PACK', `${choicePath}.id`, `同一遭遇内选择 id "${choice.id}" 重复。`);
      } else {
        seenChoices.add(choice.id);
      }
      for (const field of ['label', 'outcome'] as const) {
        if (!isNonEmptyText(choice[field])) {
          add('CAREER_SLICE_INVALID_PACK', `${choicePath}.${field}`, `${field} 必须是非空纯文本。`);
        }
      }
      if (choice.detail !== undefined && !isNonEmptyText(choice.detail)) {
        add('CAREER_SLICE_INVALID_PACK', `${choicePath}.detail`, '可选 detail 若出现必须是非空纯文本。');
      }
      if (!isRecord(choice.effects)) {
        add('CAREER_SLICE_INVALID_PACK', `${choicePath}.effects`, 'effects 必须是对象。');
      } else {
        let hasEffect = false;
        for (const [key, value] of Object.entries(choice.effects)) {
          if (!isStatKey(key)) {
            add('CAREER_SLICE_INVALID_PACK', `${choicePath}.effects.${key}`, `未知状态键 "${key}"。`);
          } else if (!isInteger(value) || value < -100 || value > 100) {
            add(
              'CAREER_SLICE_INVALID_PACK',
              `${choicePath}.effects.${key}`,
              '状态增量必须是 -100..100 的整数。',
            );
          } else if (value !== 0) {
            hasEffect = true;
          }
        }
        if (!hasEffect) {
          add('CAREER_SLICE_INVALID_PACK', `${choicePath}.effects`, '每个选择至少要产生一项非零的确定性影响。');
        }
      }
      if (choice.requires !== undefined) {
        if (!isRecord(choice.requires)) {
          add('CAREER_SLICE_INVALID_PACK', `${choicePath}.requires`, 'requires 若出现必须是对象。');
        } else {
          let hasBound = false;
          for (const [key, bound] of Object.entries(choice.requires)) {
            const boundPath = `${choicePath}.requires.${key}`;
            if (!isStatKey(key)) {
              add('CAREER_SLICE_INVALID_PACK', boundPath, `未知条件状态键 "${key}"。`);
              continue;
            }
            if (!isRecord(bound)) {
              add('CAREER_SLICE_INVALID_PACK', boundPath, '状态门槛必须是含 min/max 的对象。');
              continue;
            }
            let localBound = false;
            for (const edge of ['min', 'max'] as const) {
              if (bound[edge] === undefined) continue;
              localBound = true;
              hasBound = true;
              if (!isInteger(bound[edge]) || bound[edge] < 0 || bound[edge] > 100) {
                add('CAREER_SLICE_INVALID_PACK', `${boundPath}.${edge}`, '门槛必须是 0..100 的整数。');
              }
            }
            if (
              localBound &&
              isInteger(bound.min) &&
              isInteger(bound.max) &&
              bound.min > bound.max
            ) {
              add('CAREER_SLICE_INVALID_PACK', boundPath, '门槛下限不能高于上限。');
            }
            if (!localBound) {
              add('CAREER_SLICE_INVALID_PACK', boundPath, '状态门槛至少要声明 min 或 max。');
            }
          }
          if (!hasBound) {
            add('CAREER_SLICE_INVALID_PACK', `${choicePath}.requires`, 'requires 若出现至少要有一项有效门槛。');
          }
        }
      }
    });
  });
  for (const templateId of scheduledTemplateIds) {
    if (!seenTemplates.has(templateId)) {
      add(
        'CAREER_SLICE_INVALID_PACK',
        'encounters',
        `班次模板 "${templateId}" 在轨道上被使用，但没有绑定遭遇。`,
      );
    }
  }
  return issues;
}

export function assertCareerSlicePack(pack: CareerSlicePack, catalog: CareerScheduleCatalog): void {
  const issue = validateCareerSlicePack(pack, catalog)[0];
  if (issue) {
    throw new CareerSliceError('CAREER_SLICE_INVALID_PACK', `${issue.path}：${issue.message}`, issue.path);
  }
}

export function getCareerSliceEncounter(
  pack: CareerSlicePack,
  shiftTemplateId: string,
): CareerSliceEncounter {
  const encounter = pack.encounters.find((candidate) => candidate.shiftTemplateId === shiftTemplateId);
  if (!encounter) {
    throw new CareerSliceError(
      'CAREER_SLICE_INVALID_PACK',
      `班次模板 "${shiftTemplateId}" 没有绑定的遭遇。`,
      'encounters',
    );
  }
  return encounter;
}

function findChoice(
  encounter: CareerSliceEncounter,
  choiceId: string,
): CareerSliceChoice | undefined {
  return encounter.choices.find((candidate) => candidate.id === choiceId);
}

/**
 * 读取一个选择在当前状态下的可选项。这里只读当前 stats，不消耗随机数，
 * 也不做随机失败或惩罚；不满足的门槛逐项给出原因。
 */
export function getCareerSliceChoiceAvailability(
  stats: CareerSliceStats,
  choice: CareerSliceChoice,
): CareerSliceChoiceAvailability {
  const unmet: string[] = [];
  for (const key of CAREER_SLICE_STAT_KEYS) {
    const bound = choice.requires?.[key];
    if (!bound) continue;
    const label = CAREER_SLICE_STAT_LABELS[key];
    if (bound.min !== undefined && stats[key] < bound.min) {
      unmet.push(`${label}至少需要 ${bound.min}`);
    }
    if (bound.max !== undefined && stats[key] > bound.max) {
      unmet.push(`${label}不能超过 ${bound.max}`);
    }
  }
  return { available: unmet.length === 0, unmet };
}

/** 开始一局全新的职业试玩切片；不触碰旧夜班切片的存档或状态。 */
export function createCareerSliceSession(
  pack: CareerSlicePack,
  catalog: CareerScheduleCatalog,
): CareerSliceState {
  assertCareerSlicePack(pack, catalog);
  return {
    schemaVersion: CAREER_SLICE_SCHEMA_VERSION,
    packId: pack.id,
    packVersion: pack.version,
    stats: { ...pack.startingStats },
    phase: 'between-shifts',
    pendingChoiceId: null,
    history: [],
    career: createCareerState(catalog),
    debrief: { introSeen: false, reviewOpen: false },
  };
}

function assertReady(
  state: CareerSliceState,
  pack: CareerSlicePack,
  catalog: CareerScheduleCatalog,
): void {
  assertCareerSlicePack(pack, catalog);
  assertCareerSliceState(state, pack, catalog);
}

function activeScheduledShift(
  state: CareerSliceState,
  catalog: CareerScheduleCatalog,
): ScheduledCareerShift {
  const active = state.career.activeShift;
  if (active === null) {
    throw new CareerSliceError('CAREER_SLICE_INVALID_PHASE', '当前没有进行中的班次。', 'career.activeShift');
  }
  const scheduled = buildCareerTimeline(catalog)[active.shiftIndex];
  if (!scheduled) {
    throw new CareerSliceError('CAREER_SLICE_INVALID_STATE', '进行中的班次不在排班轨道中。');
  }
  return scheduled;
}

/** 仅允许在班次之间开始下一班；排班时间线由 career 内核展开。 */
export function startCareerSliceShift(
  state: CareerSliceState,
  pack: CareerSlicePack,
  catalog: CareerScheduleCatalog,
): CareerSliceState {
  assertReady(state, pack, catalog);
  if (state.phase !== 'between-shifts') {
    throw new CareerSliceError(
      'CAREER_SLICE_INVALID_PHASE',
      '只能在两个班次之间开始下一班；请先完成当前决策或复盘确认。',
      'phase',
    );
  }
  const career = startNextCareerShift(state.career, catalog);
  const scheduled = buildCareerTimeline(catalog)[state.career.nextShiftIndex];
  if (!scheduled) {
    throw new CareerSliceError('CAREER_SLICE_INVALID_STATE', '没有可开始的下一班次。');
  }
  getCareerSliceEncounter(pack, scheduled.shiftTemplateId);
  return {
    ...state,
    phase: 'decision',
    pendingChoiceId: null,
    career,
    debrief: { introSeen: state.debrief?.introSeen ?? false, reviewOpen: false },
  };
}

/**
 * 对当前班次的占位遭遇做一个选择：确定性结算三项状态并进入复盘待确认。
 * 此时 career 班次尚未完成；只有 completeCareerSliceShift 才推进逻辑时钟与累计。
 */
export function resolveCareerSliceChoice(
  state: CareerSliceState,
  pack: CareerSlicePack,
  catalog: CareerScheduleCatalog,
  choiceId: string,
): CareerSliceState {
  assertReady(state, pack, catalog);
  if (state.phase !== 'decision') {
    throw new CareerSliceError(
      'CAREER_SLICE_INVALID_PHASE',
      '当前不在选择阶段，不能提交或重复提交选择。',
      'phase',
    );
  }
  const scheduled = activeScheduledShift(state, catalog);
  const encounter = getCareerSliceEncounter(pack, scheduled.shiftTemplateId);
  const choice = findChoice(encounter, choiceId);
  if (!choice) {
    throw new CareerSliceError(
      'CAREER_SLICE_INVALID_CHOICE',
      `当前遭遇不存在选择 "${choiceId}"。`,
      'choiceId',
    );
  }
  const availability = getCareerSliceChoiceAvailability(state.stats, choice);
  if (!availability.available) {
    throw new CareerSliceError(
      'CAREER_SLICE_CHOICE_LOCKED',
      `该选择当前不可用：${availability.unmet.join('；')}。`,
      'choiceId',
    );
  }
  return {
    ...state,
    stats: applyCareerSliceDelta(state.stats, choice.effects),
    phase: 'debrief',
    pendingChoiceId: choice.id,
    debrief: { introSeen: state.debrief?.introSeen ?? false, reviewOpen: false },
  };
}

/** 首次提示已确认：立即持久化，不结束班次、不改动逻辑时钟或数值。 */
export function markCareerSliceIntroSeen(
  state: CareerSliceState,
  pack: CareerSlicePack,
  catalog: CareerScheduleCatalog,
): CareerSliceState {
  assertReady(state, pack, catalog);
  if (state.debrief?.introSeen) return state;
  return {
    ...state,
    debrief: { introSeen: true, reviewOpen: state.debrief?.reviewOpen ?? false },
  };
}

/**
 * 在班次之间/切片终点再次打开上一条历史复盘。首次触发视为已接触复盘提示，
 * 不修改任何结算、历史或排班数据；打开状态写入同一份存档。
 */
export function openCareerSliceReview(
  state: CareerSliceState,
  pack: CareerSlicePack,
  catalog: CareerScheduleCatalog,
): CareerSliceState {
  assertReady(state, pack, catalog);
  if (state.phase !== 'between-shifts' && state.phase !== 'finished') {
    throw new CareerSliceError(
      'CAREER_SLICE_INVALID_PHASE',
      '只能在两个班次之间或切片终点再次打开已归档的复盘。',
      'phase',
    );
  }
  if (state.history.length === 0) {
    throw new CareerSliceError('CAREER_SLICE_INVALID_PHASE', '还没有已归档的班次，不能再次查看复盘。', 'history');
  }
  if (state.debrief?.reviewOpen && state.debrief.introSeen) return state;
  return { ...state, debrief: { introSeen: true, reviewOpen: true } };
}

/** 关闭再次查看的归档复盘，回到原来的班次之间/切片终点画面。 */
export function closeCareerSliceReview(
  state: CareerSliceState,
  pack: CareerSlicePack,
  catalog: CareerScheduleCatalog,
): CareerSliceState {
  assertReady(state, pack, catalog);
  if (!state.debrief?.reviewOpen) return state;
  return { ...state, debrief: { introSeen: state.debrief.introSeen, reviewOpen: false } };
}

/**
 * 确认复盘并结束当前班次：先推进逻辑时钟至应结束时刻，再委托 career
 * 内核累计班次类型/科室/完整轮转次数。第 16 班结束进入切片终点。
 */
export function completeCareerSliceShift(
  state: CareerSliceState,
  pack: CareerSlicePack,
  catalog: CareerScheduleCatalog,
): CareerSliceState {
  assertReady(state, pack, catalog);
  if (state.phase !== 'debrief' || state.pendingChoiceId === null) {
    throw new CareerSliceError(
      'CAREER_SLICE_INVALID_PHASE',
      '请先完成本班决策，再确认复盘结束班次。',
      'phase',
    );
  }
  const timeline = buildCareerTimeline(catalog);
  const scheduled = activeScheduledShift(state, catalog);
  const active = state.career.activeShift!;
  const encounter = getCareerSliceEncounter(pack, scheduled.shiftTemplateId);
  const choice = findChoice(encounter, state.pendingChoiceId);
  if (!choice) {
    throw new CareerSliceError('CAREER_SLICE_INVALID_STATE', '待确认的复盘选择不属于当前遭遇。');
  }
  const dueCareer = advanceCareerClock(state.career, catalog, active.scheduledEndMinute);
  const career = completeCareerShift(dueCareer, catalog);
  const record: CareerSliceHistoryRecord = {
    shiftIndex: scheduled.index,
    shiftTemplateId: scheduled.shiftTemplateId,
    encounterId: encounter.id,
    choiceId: choice.id,
    delta: normalizeCareerSliceDelta(choice.effects),
    statsAfter: { ...state.stats },
  };
  const finished = career.activeShift === null && career.nextShiftIndex >= timeline.length;
  return {
    ...state,
    phase: finished ? 'finished' : 'between-shifts',
    pendingChoiceId: null,
    history: [...state.history, record],
    career,
    debrief: { introSeen: state.debrief?.introSeen ?? false, reviewOpen: false },
  };
}

/**
 * 严格校验存档中的运行态（也是读档前唯一的信任边界）。统计不仅检查范围，
 * 还按历史选择重放，必须与保存的 stats、历史快照、当前阶段和排班实况一致。
 */
export function validateCareerSliceState(
  input: unknown,
  pack: CareerSlicePack,
  catalog: CareerScheduleCatalog,
): CareerSliceIssue[] {
  const issues: CareerSliceIssue[] = [];
  const add = (code: string, path: string, message: string) => {
    issues.push({ code, path, message });
  };
  const packIssue = validateCareerSlicePack(pack, catalog)[0];
  if (packIssue) {
    return [
      {
        code: 'CAREER_SLICE_INVALID_PACK',
        path: `pack.${packIssue.path}`,
        message: packIssue.message,
      },
    ];
  }
  if (!isRecord(input)) {
    add('CAREER_SLICE_INVALID_STATE', 'state', '职业切片运行态必须是对象。');
    return issues;
  }
  const state = input;
  if (state.schemaVersion !== CAREER_SLICE_SCHEMA_VERSION) {
    add('CAREER_SLICE_INVALID_STATE', 'state.schemaVersion', '职业切片存档版本必须为 1。');
  }
  if (state.packId !== pack.id || state.packVersion !== pack.version) {
    add('CAREER_SLICE_INVALID_STATE', 'state.packId', '存档与当前职业切片内容包的 id 或版本不一致。');
  }
  if (!validStats(state.stats)) {
    add('CAREER_SLICE_INVALID_STATE', 'state.stats', 'stats 必须是三项 0..100 的整数。');
  }
  const phaseValid =
    typeof state.phase === 'string' &&
    (CAREER_SLICE_PHASES as readonly string[]).includes(state.phase);
  if (!phaseValid) {
    add('CAREER_SLICE_INVALID_STATE', 'state.phase', 'phase 不是合法的职业切片阶段。');
  }
  if (state.pendingChoiceId !== null && !isNonEmptyText(state.pendingChoiceId)) {
    add(
      'CAREER_SLICE_INVALID_STATE',
      'state.pendingChoiceId',
      'pendingChoiceId 必须是 null 或非空选择 id。',
    );
  }
  if (state.debrief !== undefined) {
    const debrief = state.debrief;
    if (!isRecord(debrief)) {
      add('CAREER_SLICE_INVALID_STATE', 'state.debrief', 'debrief 必须是包含复盘界面状态的对象。');
    } else {
      const keys = Object.keys(debrief);
      if (
        keys.length !== 2 ||
        !keys.includes('introSeen') ||
        !keys.includes('reviewOpen') ||
        typeof debrief.introSeen !== 'boolean' ||
        typeof debrief.reviewOpen !== 'boolean'
      ) {
        add(
          'CAREER_SLICE_INVALID_STATE',
          'state.debrief',
          'debrief 必须且只能包含布尔值 introSeen 与 reviewOpen。',
        );
      } else {
        if (debrief.reviewOpen && !debrief.introSeen) {
          add('CAREER_SLICE_INVALID_STATE', 'state.debrief.reviewOpen', '再次查看复盘时首次提示应已确认。');
        }
        if (
          debrief.reviewOpen &&
          ((state.phase !== 'between-shifts' && state.phase !== 'finished') ||
            !Array.isArray(state.history) ||
            state.history.length === 0)
        ) {
          add(
            'CAREER_SLICE_INVALID_STATE',
            'state.debrief.reviewOpen',
            '只有在班次之间或切片终点、且已有归档班次时才能再次打开复盘。',
          );
        }
      }
    }
  }
  if (!isRecord(state.career)) {
    add('CAREER_SLICE_INVALID_STATE', 'state.career', 'career 必须是职业排班运行态对象。');
    return issues;
  }
  const timeline = buildCareerTimeline(catalog);
  const career = state.career as unknown as CareerState;
  let careerLooksUsable = true;
  try {
    // 复用 career 内核的严格校验：目录、逻辑时钟、活动班次与累计值必须
    // 都能由已完成前缀精确重建；此处只读，不在这里修改任何状态。
    assertCareerState(career, catalog, timeline);
    const lastSettledEnd =
      career.completedShifts === 0 ? 0 : timeline[career.completedShifts - 1]!.endMinute;
    if (career.activeShift === null) {
      // 本切片只有在确认复盘时才把时钟推到 activeshift 的应结束时刻。
      if (career.logicalMinute !== lastSettledEnd) careerLooksUsable = false;
    } else if (
      career.activeShift.startedAtMinute !== career.logicalMinute ||
      career.logicalMinute !== lastSettledEnd
    ) {
      careerLooksUsable = false;
    }
  } catch {
    careerLooksUsable = false;
  }
  if (!careerLooksUsable) {
    add('CAREER_SLICE_INVALID_STATE', 'state.career', '排班运行态与已完成班次、活动班次或逻辑时钟不一致。');
  }

  const history = state.history;
  let replay = { ...pack.startingStats };
  let replayOk = true;
  if (!Array.isArray(history)) {
    add('CAREER_SLICE_INVALID_STATE', 'state.history', 'history 必须是数组。');
    replayOk = false;
  } else {
    history.forEach((rawRecord, index) => {
      const base = `state.history[${index}]`;
      if (index >= timeline.length) {
        add('CAREER_SLICE_INVALID_STATE', base, '历史记录超过排班总班次数。');
        replayOk = false;
        return;
      }
      if (!isRecord(rawRecord)) {
        add('CAREER_SLICE_INVALID_STATE', base, '历史记录必须是对象。');
        replayOk = false;
        return;
      }
      const record = rawRecord;
      const scheduled = timeline[index]!;
      const encounter = pack.encounters.find(
        (candidate) => candidate.shiftTemplateId === scheduled.shiftTemplateId,
      )!;
      const choice = findChoice(encounter, typeof record.choiceId === 'string' ? record.choiceId : '');
      if (
        record.shiftIndex !== index ||
        record.shiftTemplateId !== scheduled.shiftTemplateId ||
        record.encounterId !== encounter.id ||
        !choice
      ) {
        add('CAREER_SLICE_INVALID_STATE', base, '历史记录的班次、遭遇或选择与目录不匹配。');
        replayOk = false;
        return;
      }
      const expectedDelta = normalizeCareerSliceDelta(choice.effects);
      if (!validDelta(record.delta) || !sameStats(record.delta, expectedDelta)) {
        add('CAREER_SLICE_INVALID_STATE', `${base}.delta`, '历史记录的状态增量不是该选择的确定性效果。');
        replayOk = false;
        return;
      }
      const nextStats = applyCareerSliceDelta(replay, expectedDelta);
      if (!validStats(record.statsAfter) || !sameStats(record.statsAfter, nextStats)) {
        add('CAREER_SLICE_INVALID_STATE', `${base}.statsAfter`, '历史记录的状态快照与重放结果不一致。');
        replayOk = false;
        return;
      }
      replay = nextStats;
    });
  }

  if (!validStats(state.stats) || !phaseValid || !careerLooksUsable || !replayOk || !Array.isArray(history)) {
    return issues;
  }
  const completed = career.completedShifts;
  const historyLength = (history as unknown[]).length;
  let expectedStats = { ...replay };
  if (state.phase === 'between-shifts' || state.phase === 'decision') {
    if (state.pendingChoiceId !== null) {
      add('CAREER_SLICE_INVALID_STATE', 'state.pendingChoiceId', '非复盘阶段不能有待确认选择。');
    }
    if (historyLength !== completed || historyLength !== career.nextShiftIndex) {
      add('CAREER_SLICE_INVALID_STATE', 'state.history', '班次之间或决策阶段的历史条数必须等于已完成班次数。');
    }
    if (state.phase === 'between-shifts') {
      if (career.activeShift !== null || completed >= timeline.length) {
        add('CAREER_SLICE_INVALID_STATE', 'state.phase', 'between-shifts 阶段必须没有活动班次且尚有下一班。');
      }
    } else if (career.activeShift === null || career.nextShiftIndex >= timeline.length) {
      add('CAREER_SLICE_INVALID_STATE', 'state.phase', 'decision 阶段必须有轨道中的活动班次。');
    }
  } else if (state.phase === 'debrief') {
    if (historyLength !== completed) {
      add('CAREER_SLICE_INVALID_STATE', 'state.history', '复盘阶段历史只记录已结束的班次，不包含当前待确认班次。');
    }
    if (career.activeShift === null || career.nextShiftIndex >= timeline.length) {
      add('CAREER_SLICE_INVALID_STATE', 'state.phase', 'debrief 阶段必须有轨道中的活动班次。');
    } else if (typeof state.pendingChoiceId !== 'string') {
      add('CAREER_SLICE_INVALID_STATE', 'state.pendingChoiceId', 'debrief 阶段必须有待确认选择 id。');
    } else {
      const scheduled = timeline[career.nextShiftIndex]!;
      const encounter = pack.encounters.find(
        (candidate) => candidate.shiftTemplateId === scheduled.shiftTemplateId,
      )!;
      const choice = findChoice(encounter, state.pendingChoiceId);
      if (!choice) {
        add('CAREER_SLICE_INVALID_STATE', 'state.pendingChoiceId', '待确认选择不属于当前活动班次的遭遇。');
      } else {
        if (!getCareerSliceChoiceAvailability(replay, choice).available) {
          add('CAREER_SLICE_INVALID_STATE', 'state.pendingChoiceId', '待确认选择在结算前并不满足门槛。');
        }
        expectedStats = applyCareerSliceDelta(replay, choice.effects);
      }
    }
  } else {
    if (state.pendingChoiceId !== null) {
      add('CAREER_SLICE_INVALID_STATE', 'state.pendingChoiceId', '完成阶段不能有待确认选择。');
    }
    if (
      career.activeShift !== null ||
      career.nextShiftIndex !== timeline.length ||
      completed !== timeline.length ||
      historyLength !== timeline.length
    ) {
      add('CAREER_SLICE_INVALID_STATE', 'state.phase', 'finished 阶段必须完整结束全部排班并保留全部历史。');
    }
  }
  if (!sameStats(state.stats, expectedStats)) {
    add('CAREER_SLICE_INVALID_STATE', 'state.stats', 'stats 与历史选择重放（或当前待确认选择结算）不一致。');
  }
  return issues;
}

function validDelta(value: unknown): value is CareerSliceStats {
  return (
    isRecord(value) &&
    CAREER_SLICE_STAT_KEYS.every((key) => {
      const delta = value[key];
      return isInteger(delta) && delta >= -100 && delta <= 100;
    })
  );
}

function assertCareerSliceState(
  state: CareerSliceState,
  pack: CareerSlicePack,
  catalog: CareerScheduleCatalog,
): void {
  const issue = validateCareerSliceState(state, pack, catalog)[0];
  if (issue) {
    throw new CareerSliceError('CAREER_SLICE_INVALID_STATE', `${issue.path}：${issue.message}`, issue.path);
  }
}
