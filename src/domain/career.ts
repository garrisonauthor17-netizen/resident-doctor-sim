/**
 * 规培医生职业模拟：多科室轮转、多班次排班与职业阶段的核心契约。
 *
 * 设计口径（v0.7，2026-12-26；D-020）：
 * - 当前主角处于规培最后一周、即将转为正式医师；白班与夜班同等正式，急诊科为多科室轮换主轴。
 * - 受监督仅属于初期规培（前史/对照）；当前末期在授权范围内承担一线工作，范围之外仍须请示与审核。
 * - 排班目录是纯数据；运行态只保存进度、时钟与累计值，时间线由目录确定性展开。
 * - 本模块不依赖 React/DOM/存档，也不读取系统时钟或 Math.random()。
 * - 旧叙事引擎的 NightDefinition/nightId 是早期合成夜班切片的兼容存储名，不代表当前主线只发生夜班。
 */

export const CAREER_SCHEMA_VERSION = 1 as const;

export const SHIFT_KINDS = [
  'day',
  'outpatient',
  'ward-round',
  'emergency',
  'on-duty',
  'night',
  'handover',
  'rest',
  'teaching',
  'other',
] as const;

export type ShiftKind = (typeof SHIFT_KINDS)[number];

export const SHIFT_ACTIVITIES = [
  'patient-care',
  'rounds',
  'clinic',
  'consultation',
  'procedures',
  'documentation',
  'handover',
  'rest',
  'teaching',
  'self-study',
] as const;

export type ShiftActivity = (typeof SHIFT_ACTIVITIES)[number];

export const DEPARTMENT_KINDS = [
  'emergency',
  'internal-medicine',
  'neurology',
  'surgery',
  'pediatrics',
  'obstetrics-gynecology',
  'icu',
  'diagnostics',
  'other',
] as const;

export type DepartmentKind = (typeof DEPARTMENT_KINDS)[number];

/**
 * 角色授权口径。只描述职业层的监督与一线工作资格，不替代临床角色、培训、
 * 会诊或工作站事务里的具体动作白名单与上级审核规则。
 */
export const CAREER_AUTHORIZATION_MODES = ['supervised-training', 'first-line-authorized'] as const;
export type CareerAuthorizationMode = (typeof CAREER_AUTHORIZATION_MODES)[number];

export interface CareerAuthorizationProfile {
  mode: CareerAuthorizationMode;
  label: string;
  /** true 仅表示受监督的初期规培阶段（前史/对照），不代表当前主角状态。 */
  supervised: boolean;
  /** 是否可承担授权范围内的一线工作；不表示可越权或独立执业。 */
  firstLineAuthorized: boolean;
  description: string;
}

export const CAREER_AUTHORIZATION_PROFILES: Readonly<
  Record<CareerAuthorizationMode, CareerAuthorizationProfile>
> = {
  'supervised-training': {
    mode: 'supervised-training',
    label: '初期规培 · 受监督（前史/对照）',
    supervised: true,
    firstLineAuthorized: false,
    description: '早期规培作为前史与权限对照，须在监督下开展工作，不是规培最后一周的常态。',
  },
  'first-line-authorized': {
    mode: 'first-line-authorized',
    label: '规培末期 · 一线授权范围内（当前）',
    supervised: false,
    firstLineAuthorized: true,
    description:
      '规培最后一周、即将转为正式医师；没有普遍性的带教监督，可在授权范围内承担一线工作，超出范围仍须请示、会诊或上级审核。',
  },
};

/** 白班与夜班在轨道中具有同等正式地位；具体班次数由目录排班决定，不靠隐藏优先级区分。 */
export const CAREER_DAY_NIGHT_PARITIES = ['equal'] as const;
export type CareerDayNightParity = (typeof CAREER_DAY_NIGHT_PARITIES)[number];

export interface CareerShiftPolicyDefinition {
  dayNightParity: CareerDayNightParity;
  /** 多科室轮换的主轴科室；必须存在、类型为 emergency，并实际出现在轨道中。 */
  anchorDepartmentId: string;
}

/** 当前职业定位与排班政策；旧通用排班夹具可以省略，声明后须完整自洽。 */
export interface CareerPracticeDefinition {
  /** 当前授权阶段（规培最后一周）对应的 stage；前史/对照阶段不参与当前轨道。 */
  currentStageId: string;
  phaseLabel: string;
  nextRoleLabel: string;
  shiftPolicy: CareerShiftPolicyDefinition;
}

/** 职业阶段（例如初期规培前史、规培最后一周）。声明 practice 的目录须为每个阶段标注授权口径。 */
export interface CareerStageDefinition {
  id: string;
  label: string;
  /** 仅用于展示排序与校验，不代表现实规培制度。 */
  order: number;
  summary?: string;
  authorizationMode?: CareerAuthorizationMode;
}

/** 可配置科室；心内、神内、普外、儿科、妇产、ICU、检验、影像等均通过目录实例化。 */
export interface CareerDepartmentDefinition {
  id: string;
  label: string;
  kind: DepartmentKind;
  summary?: string;
}

/** 班次模板：一种班次的时长、所属科室、可发生活动；夜班仅是 kind 之一。 */
export interface CareerShiftTemplateDefinition {
  id: string;
  label: string;
  kind: ShiftKind;
  departmentId: string;
  /** 正整数逻辑分钟；不依赖现实时钟。 */
  durationMinutes: number;
  activities: ShiftActivity[];
  summary?: string;
}

/** 科室轮转：在一个职业阶段进入某科室，按顺序循环执行若干班次模板。 */
export interface CareerRotationDefinition {
  id: string;
  label: string;
  stageId: string;
  departmentId: string;
  /** 非空有序模板列表；引用同一科室的班次模板。 */
  shiftTemplateIds: string[];
}

/** 职业轨道中的一段轮转安排；repetitions 表示完整执行该轮转班次序列的次数。 */
export interface CareerTrackBlockDefinition {
  rotationId: string;
  repetitions: number;
}

/** 一个排班目录：阶段、科室、班次模板、轮转与轨道的纯数据集合。 */
export interface CareerScheduleCatalog {
  schemaVersion: typeof CAREER_SCHEMA_VERSION;
  id: string;
  label: string;
  stages: CareerStageDefinition[];
  departments: CareerDepartmentDefinition[];
  shiftTemplates: CareerShiftTemplateDefinition[];
  rotations: CareerRotationDefinition[];
  track: CareerTrackBlockDefinition[];
  practice?: CareerPracticeDefinition;
}

/** 由目录确定性展开的一个具体班次；不是独立存档数据。 */
export interface ScheduledCareerShift {
  /** 从 0 开始的全局班次下标。 */
  index: number;
  shiftTemplateId: string;
  label: string;
  kind: ShiftKind;
  departmentId: string;
  departmentLabel: string;
  stageId: string;
  stageLabel: string;
  rotationId: string;
  rotationLabel: string;
  /** 当前轨道块内该轮转的第几次完整重复（1 起）。 */
  rotationRepetition: number;
  /** 该次重复内班次顺序（0 起）。 */
  withinRepetitionIndex: number;
  activities: ShiftActivity[];
  /** 名义排班时间线（从 0 起连续累计）；实际开始时刻以 activeShift.startedAtMinute 为准。 */
  startMinute: number;
  endMinute: number;
  durationMinutes: number;
  isLastOfRotationRepetition: boolean;
}

export interface CareerActiveShift {
  shiftIndex: number;
  startedAtMinute: number;
  scheduledEndMinute: number;
}

/**
 * 可序列化的职业运行态。进度用全局 nextShiftIndex 表示；目录变更须走版本迁移。
 * completedRotationRepetitions 记录各轮转已完整完成的重复次数（作为成长/晋级依据）。
 */
export interface CareerState {
  schemaVersion: typeof CAREER_SCHEMA_VERSION;
  catalogId: string;
  nextShiftIndex: number;
  logicalMinute: number;
  activeShift: CareerActiveShift | null;
  completedShifts: number;
  completedByKind: Record<string, number>;
  completedByDepartment: Record<string, number>;
  completedByStage: Record<string, number>;
  completedRotationRepetitions: Record<string, number>;
}

export type CareerErrorCode =
  | 'CAREER_INVALID_CATALOG'
  | 'CAREER_INVALID_STATE'
  | 'CAREER_CLOCK_REWIND'
  | 'CAREER_SHIFT_ACTIVE'
  | 'CAREER_NO_ACTIVE_SHIFT'
  | 'CAREER_SHIFT_NOT_DUE'
  | 'CAREER_TRACK_FINISHED';

export class CareerModelError extends Error {
  readonly code: CareerErrorCode;
  readonly path: string;

  constructor(code: CareerErrorCode, message: string, path = 'career') {
    super(message);
    this.name = 'CareerModelError';
    this.code = code;
    this.path = path;
  }
}

interface IndexedCareerCatalog {
  stages: Map<string, CareerStageDefinition>;
  departments: Map<string, CareerDepartmentDefinition>;
  shiftTemplates: Map<string, CareerShiftTemplateDefinition>;
  rotations: Map<string, CareerRotationDefinition>;
}

function indexCareerCatalog(catalog: CareerScheduleCatalog): IndexedCareerCatalog {
  if (
    catalog.schemaVersion !== CAREER_SCHEMA_VERSION ||
    !Number.isSafeInteger(catalog.id?.length) ||
    catalog.id.length === 0
  ) {
    throw new CareerModelError('CAREER_INVALID_CATALOG', '排班目录版本或 id 非法。');
  }
  const stages = new Map(catalog.stages.map((stage) => [stage.id, stage]));
  const departments = new Map(
    catalog.departments.map((department) => [department.id, department]),
  );
  const shiftTemplates = new Map(
    catalog.shiftTemplates.map((template) => [template.id, template]),
  );
  const rotations = new Map(catalog.rotations.map((rotation) => [rotation.id, rotation]));
  if (
    stages.size !== catalog.stages.length ||
    departments.size !== catalog.departments.length ||
    shiftTemplates.size !== catalog.shiftTemplates.length ||
    rotations.size !== catalog.rotations.length
  ) {
    throw new CareerModelError('CAREER_INVALID_CATALOG', '排班目录包含重复的目录 id。');
  }
  for (const rotation of catalog.rotations) {
    if (!stages.has(rotation.stageId)) {
      throw new CareerModelError(
        'CAREER_INVALID_CATALOG',
        `轮转 "${rotation.id}" 引用了未知阶段 "${rotation.stageId}"。`,
      );
    }
    if (!departments.has(rotation.departmentId)) {
      throw new CareerModelError(
        'CAREER_INVALID_CATALOG',
        `轮转 "${rotation.id}" 引用了未知科室 "${rotation.departmentId}"。`,
      );
    }
    if (
      !Array.isArray(rotation.shiftTemplateIds) ||
      rotation.shiftTemplateIds.length === 0
    ) {
      throw new CareerModelError(
        'CAREER_INVALID_CATALOG',
        `轮转 "${rotation.id}" 至少需要一个班次模板。`,
      );
    }
    for (const templateId of rotation.shiftTemplateIds) {
      const template = shiftTemplates.get(templateId);
      if (!template || template.departmentId !== rotation.departmentId) {
        throw new CareerModelError(
          'CAREER_INVALID_CATALOG',
          `轮转 "${rotation.id}" 的班次模板 "${templateId}" 不存在或不属于该科室。`,
        );
      }
    }
  }
  if (!Array.isArray(catalog.track) || catalog.track.length === 0) {
    throw new CareerModelError('CAREER_INVALID_CATALOG', '排班目录的 track 不能为空。');
  }
  return { stages, departments, shiftTemplates, rotations };
}

/**
 * 将目录展开成确定性的排班时间线。
 * 同一目录永远得到同一序列；各班次连续累计时长，不插入隐含的“休息”或“夜间”章节。
 */
export function buildCareerTimeline(catalog: CareerScheduleCatalog): ScheduledCareerShift[] {
  const indexed = indexCareerCatalog(catalog);
  const timeline: ScheduledCareerShift[] = [];
  const seenKinds = new Set<ShiftKind>(SHIFT_KINDS);
  let cursor = 0;
  let minute = 0;

  for (const block of catalog.track) {
    const rotation = indexed.rotations.get(block.rotationId);
    if (!rotation) {
      throw new CareerModelError(
        'CAREER_INVALID_CATALOG',
        `轨道引用了未知轮转 "${block.rotationId}"。`,
      );
    }
    if (!Number.isSafeInteger(block.repetitions) || block.repetitions < 1) {
      throw new CareerModelError(
        'CAREER_INVALID_CATALOG',
        `轮转 "${block.rotationId}" 的 repetitions 必须是正整数。`,
      );
    }
    const stage = indexed.stages.get(rotation.stageId);
    const department = indexed.departments.get(rotation.departmentId);
    if (!stage || !department) {
      throw new CareerModelError('CAREER_INVALID_CATALOG', '排班目录引用不完整。');
    }
    const templates = rotation.shiftTemplateIds.map((templateId) => {
      const template = indexed.shiftTemplates.get(templateId);
      if (!template) {
        throw new CareerModelError(
          'CAREER_INVALID_CATALOG',
          `缺少班次模板 "${templateId}"。`,
        );
      }
      if (!seenKinds.has(template.kind)) {
        throw new CareerModelError(
          'CAREER_INVALID_CATALOG',
          `班次模板 "${template.id}" 的 kind 非法。`,
        );
      }
      if (!Number.isSafeInteger(template.durationMinutes) || template.durationMinutes <= 0) {
        throw new CareerModelError(
          'CAREER_INVALID_CATALOG',
          `班次模板 "${template.id}" 的时长必须是正整数。`,
        );
      }
      return template;
    });

    for (let repetition = 1; repetition <= block.repetitions; repetition += 1) {
      for (let step = 0; step < templates.length; step += 1) {
        const template = templates[step]!;
        if (!Number.isSafeInteger(minute + template.durationMinutes)) {
          throw new CareerModelError('CAREER_INVALID_CATALOG', '排班时间线超出安全整数范围。');
        }
        const endMinute = minute + template.durationMinutes;
        timeline.push({
          index: cursor,
          shiftTemplateId: template.id,
          label: template.label,
          kind: template.kind,
          departmentId: department.id,
          departmentLabel: department.label,
          stageId: stage.id,
          stageLabel: stage.label,
          rotationId: rotation.id,
          rotationLabel: rotation.label,
          rotationRepetition: repetition,
          withinRepetitionIndex: step,
          activities: [...template.activities],
          startMinute: minute,
          endMinute,
          durationMinutes: template.durationMinutes,
          isLastOfRotationRepetition: step === templates.length - 1,
        });
        minute = endMinute;
        cursor += 1;
      }
    }
  }

  if (timeline.length === 0) {
    throw new CareerModelError('CAREER_INVALID_CATALOG', '排班时间线不能为空。');
  }
  return timeline;
}

function nonNegativeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function assertCounters(value: unknown, path: string): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new CareerModelError('CAREER_INVALID_STATE', `${path} 必须是对象。`, path);
  }
  for (const [key, count] of Object.entries(value)) {
    if (!nonNegativeInteger(count)) {
      throw new CareerModelError(
        'CAREER_INVALID_STATE',
        `${path}.${key} 必须是非负安全整数。`,
        path,
      );
    }
  }
}

/**
 * 严格核对职业运行态与目录/时间线一致；供存档层复用。
 * 失败抛 CareerModelError，不修复、不截断、不猜测。
 */
export function assertCareerState(
  state: CareerState,
  catalog: CareerScheduleCatalog,
  timeline: readonly ScheduledCareerShift[] = buildCareerTimeline(catalog),
): void {
  if (state.schemaVersion !== CAREER_SCHEMA_VERSION) {
    throw new CareerModelError('CAREER_INVALID_STATE', '职业运行态版本不受支持。', 'schemaVersion');
  }
  if (state.catalogId !== catalog.id) {
    throw new CareerModelError('CAREER_INVALID_STATE', '职业运行态与排班目录不匹配。', 'catalogId');
  }
  if (!nonNegativeInteger(state.nextShiftIndex) || state.nextShiftIndex > timeline.length) {
    throw new CareerModelError('CAREER_INVALID_STATE', 'nextShiftIndex 越界。', 'nextShiftIndex');
  }
  if (!nonNegativeInteger(state.logicalMinute)) {
    throw new CareerModelError('CAREER_INVALID_STATE', 'logicalMinute 非法。', 'logicalMinute');
  }
  if (!nonNegativeInteger(state.completedShifts) || state.completedShifts !== state.nextShiftIndex) {
    throw new CareerModelError(
      'CAREER_INVALID_STATE',
      'completedShifts 必须等于已推进的 nextShiftIndex。',
      'completedShifts',
    );
  }
  assertCounters(state.completedByKind, 'completedByKind');
  assertCounters(state.completedByDepartment, 'completedByDepartment');
  assertCounters(state.completedByStage, 'completedByStage');
  assertCounters(state.completedRotationRepetitions, 'completedRotationRepetitions');
  if (state.activeShift !== null) {
    const active = state.activeShift;
    if (
      typeof active !== 'object' ||
      !nonNegativeInteger(active.shiftIndex) ||
      active.shiftIndex !== state.nextShiftIndex ||
      active.shiftIndex >= timeline.length
    ) {
      throw new CareerModelError('CAREER_INVALID_STATE', 'activeShift.shiftIndex 非法。', 'activeShift');
    }
    const scheduled = timeline[active.shiftIndex]!;
    if (
      !nonNegativeInteger(active.startedAtMinute) ||
      active.startedAtMinute > state.logicalMinute ||
      active.scheduledEndMinute !== active.startedAtMinute + scheduled.durationMinutes ||
      active.scheduledEndMinute > Number.MAX_SAFE_INTEGER
    ) {
      throw new CareerModelError('CAREER_INVALID_STATE', 'activeShift 时间区间非法。', 'activeShift');
    }
  }
  // 累计值必须能由已完成的确定性前缀精确重建。
  const expectedByKind: Record<string, number> = {};
  const expectedByDepartment: Record<string, number> = {};
  const expectedByStage: Record<string, number> = {};
  const expectedRotations: Record<string, number> = {};
  for (let index = 0; index < state.nextShiftIndex; index += 1) {
    const shift = timeline[index]!;
    expectedByKind[shift.kind] = (expectedByKind[shift.kind] ?? 0) + 1;
    expectedByDepartment[shift.departmentId] = (expectedByDepartment[shift.departmentId] ?? 0) + 1;
    expectedByStage[shift.stageId] = (expectedByStage[shift.stageId] ?? 0) + 1;
    if (shift.isLastOfRotationRepetition) {
      expectedRotations[shift.rotationId] = (expectedRotations[shift.rotationId] ?? 0) + 1;
    }
  }
  const sameCounters = (actual: Record<string, number>, expected: Record<string, number>) => {
    const actualKeys = Object.keys(actual).filter((key) => actual[key] !== 0);
    const expectedKeys = Object.keys(expected);
    return (
      actualKeys.length === expectedKeys.length &&
      expectedKeys.every((key) => actual[key] === expected[key])
    );
  };
  if (!sameCounters(state.completedByKind, expectedByKind)) {
    throw new CareerModelError('CAREER_INVALID_STATE', 'completedByKind 与已完成班次不一致。', 'completedByKind');
  }
  if (!sameCounters(state.completedByDepartment, expectedByDepartment)) {
    throw new CareerModelError('CAREER_INVALID_STATE', 'completedByDepartment 与已完成班次不一致。', 'completedByDepartment');
  }
  if (!sameCounters(state.completedByStage, expectedByStage)) {
    throw new CareerModelError('CAREER_INVALID_STATE', 'completedByStage 与已完成班次不一致。', 'completedByStage');
  }
  if (!sameCounters(state.completedRotationRepetitions, expectedRotations)) {
    throw new CareerModelError('CAREER_INVALID_STATE', 'completedRotationRepetitions 与已完成班次不一致。', 'completedRotationRepetitions');
  }
  if (
    state.nextShiftIndex === timeline.length &&
    state.logicalMinute < timeline[timeline.length - 1]!.endMinute
  ) {
    throw new CareerModelError('CAREER_INVALID_STATE', '已完成轨道但逻辑时钟不足以覆盖整条排班时间线。', 'logicalMinute');
  }
}

/** 从轨道起点创建新的职业运行态；第一个班次尚未开始。 */
export function createCareerState(catalog: CareerScheduleCatalog): CareerState {
  buildCareerTimeline(catalog);
  return {
    schemaVersion: CAREER_SCHEMA_VERSION,
    catalogId: catalog.id,
    nextShiftIndex: 0,
    logicalMinute: 0,
    activeShift: null,
    completedShifts: 0,
    completedByKind: {},
    completedByDepartment: {},
    completedByStage: {},
    completedRotationRepetitions: {},
  };
}

/**
 * 单调推进职业逻辑时钟；不自动开始或完成班次。
 * 班次完成必须由调用方在 due 后显式 completeCareerShift，以便桥接层先呈现结算/选择。
 */
export function advanceCareerClock(
  state: CareerState,
  catalog: CareerScheduleCatalog,
  toMinute: number,
): CareerState {
  const timeline = buildCareerTimeline(catalog);
  assertCareerState(state, catalog, timeline);
  if (!nonNegativeInteger(toMinute)) {
    throw new CareerModelError('CAREER_INVALID_STATE', '目标逻辑分钟必须是非负安全整数。', 'toMinute');
  }
  if (toMinute < state.logicalMinute) {
    throw new CareerModelError('CAREER_CLOCK_REWIND', '职业逻辑时钟不能回拨。', 'logicalMinute');
  }
  return { ...state, logicalMinute: toMinute };
}

/** 开始下一个排班班次；实际开始时间取当前逻辑时钟。 */
export function startNextCareerShift(
  state: CareerState,
  catalog: CareerScheduleCatalog,
): CareerState {
  const timeline = buildCareerTimeline(catalog);
  assertCareerState(state, catalog, timeline);
  if (state.activeShift !== null) {
    throw new CareerModelError('CAREER_SHIFT_ACTIVE', '已有进行中的班次，不能重复开始。', 'activeShift');
  }
  const scheduled = timeline[state.nextShiftIndex];
  if (!scheduled) {
    throw new CareerModelError('CAREER_TRACK_FINISHED', '排班轨道已经完成，没有下一班次。', 'nextShiftIndex');
  }
  return {
    ...state,
    activeShift: {
      shiftIndex: scheduled.index,
      startedAtMinute: state.logicalMinute,
      scheduledEndMinute: state.logicalMinute + scheduled.durationMinutes,
    },
  };
}

/** 在逻辑时钟到达班次结束时刻后显式结束班次，并更新累计成长计数。 */
export function completeCareerShift(
  state: CareerState,
  catalog: CareerScheduleCatalog,
): CareerState {
  const timeline = buildCareerTimeline(catalog);
  assertCareerState(state, catalog, timeline);
  const active = state.activeShift;
  if (active === null) {
    throw new CareerModelError('CAREER_NO_ACTIVE_SHIFT', '没有进行中的班次可完成。', 'activeShift');
  }
  if (state.logicalMinute < active.scheduledEndMinute) {
    throw new CareerModelError('CAREER_SHIFT_NOT_DUE', '逻辑时钟尚未到达班次结束时刻。', 'logicalMinute');
  }
  const scheduled = timeline[active.shiftIndex];
  if (!scheduled || scheduled.index !== state.nextShiftIndex) {
    throw new CareerModelError('CAREER_INVALID_STATE', 'activeShift 与排班轨道不一致。', 'activeShift');
  }
  const completedByKind = {
    ...state.completedByKind,
    [scheduled.kind]: (state.completedByKind[scheduled.kind] ?? 0) + 1,
  };
  const completedByDepartment = {
    ...state.completedByDepartment,
    [scheduled.departmentId]: (state.completedByDepartment[scheduled.departmentId] ?? 0) + 1,
  };
  const completedByStage = {
    ...state.completedByStage,
    [scheduled.stageId]: (state.completedByStage[scheduled.stageId] ?? 0) + 1,
  };
  const completedRotationRepetitions = scheduled.isLastOfRotationRepetition
    ? {
        ...state.completedRotationRepetitions,
        [scheduled.rotationId]: (state.completedRotationRepetitions[scheduled.rotationId] ?? 0) + 1,
      }
    : { ...state.completedRotationRepetitions };
  return {
    ...state,
    nextShiftIndex: state.nextShiftIndex + 1,
    activeShift: null,
    completedShifts: state.completedShifts + 1,
    completedByKind,
    completedByDepartment,
    completedByStage,
    completedRotationRepetitions,
  };
}

/** 读取授权口径；未知 mode 属于坏目录/坏输入，不做静默降级。 */
export function getCareerAuthorizationProfile(
  mode: CareerAuthorizationMode,
): CareerAuthorizationProfile {
  const profile = (
    CAREER_AUTHORIZATION_PROFILES as Record<string, CareerAuthorizationProfile | undefined>
  )[mode as string];
  if (!profile) {
    throw new CareerModelError('CAREER_INVALID_CATALOG', `未知角色授权模式 "${String(mode)}"。`, 'practice');
  }
  return profile;
}

export interface CareerPracticeOverview {
  phaseLabel: string;
  nextRoleLabel: string;
  currentStage: CareerStageDefinition;
  authorization: CareerAuthorizationProfile;
  shiftPolicy: CareerShiftPolicyDefinition;
}

/**
 * 读取当前职业定位、角色授权与排班政策（D-020）。与「当前正在/下一班在哪个科室」
 * 的 CareerOverview 分开：轨道走完后，职业阶段与授权口径仍然可读。
 * 未声明 practice 的旧通用夹具返回 null；声明但坏引用/坏值则抛 CAREER_INVALID_CATALOG。
 */
export function getCareerPracticeOverview(
  catalog: CareerScheduleCatalog,
): CareerPracticeOverview | null {
  const indexed = indexCareerCatalog(catalog);
  const practice = catalog.practice as CareerPracticeDefinition | undefined;
  if (practice === undefined) return null;
  if (
    typeof practice !== 'object' ||
    practice === null ||
    typeof practice.currentStageId !== 'string' ||
    typeof practice.phaseLabel !== 'string' ||
    practice.phaseLabel.trim().length === 0 ||
    typeof practice.nextRoleLabel !== 'string' ||
    practice.nextRoleLabel.trim().length === 0
  ) {
    throw new CareerModelError('CAREER_INVALID_CATALOG', '职业定位 practice 字段不完整。', 'practice');
  }
  const currentStage = indexed.stages.get(practice.currentStageId);
  if (!currentStage) {
    throw new CareerModelError(
      'CAREER_INVALID_CATALOG',
      `职业定位引用了未知阶段 "${practice.currentStageId}"。`,
      'practice.currentStageId',
    );
  }
  if (!currentStage.authorizationMode) {
    throw new CareerModelError(
      'CAREER_INVALID_CATALOG',
      `当前阶段 "${currentStage.id}" 缺少授权模式。`,
      'practice.currentStageId',
    );
  }
  const authorization = getCareerAuthorizationProfile(currentStage.authorizationMode);
  if (authorization.mode !== 'first-line-authorized') {
    throw new CareerModelError(
      'CAREER_INVALID_CATALOG',
      `当前阶段 "${currentStage.id}" 必须是规培末期的一线授权阶段，不能把初期受监督阶段当作当前状态。`,
      'practice.currentStageId',
    );
  }
  const policy = practice.shiftPolicy as CareerShiftPolicyDefinition | undefined;
  if (
    !policy ||
    typeof policy !== 'object' ||
    policy.dayNightParity !== 'equal' ||
    typeof policy.anchorDepartmentId !== 'string'
  ) {
    throw new CareerModelError('CAREER_INVALID_CATALOG', '班次政策必须声明白夜同等与急诊主轴。', 'practice.shiftPolicy');
  }
  const anchor = indexed.departments.get(policy.anchorDepartmentId);
  if (!anchor || anchor.kind !== 'emergency') {
    throw new CareerModelError(
      'CAREER_INVALID_CATALOG',
      '主轴科室必须存在且类型为 emergency。',
      'practice.shiftPolicy.anchorDepartmentId',
    );
  }
  return {
    phaseLabel: practice.phaseLabel,
    nextRoleLabel: practice.nextRoleLabel,
    currentStage,
    authorization,
    shiftPolicy: { ...policy },
  };
}

export interface CareerOverview {
  activeShift: ScheduledCareerShift | null;
  /** 未开始班次时为下一个待开始班次；进行中时为当前班次。 */
  nextShift: ScheduledCareerShift | null;
  stage: CareerStageDefinition | null;
  department: CareerDepartmentDefinition | null;
  totalShifts: number;
  completedShifts: number;
  trackComplete: boolean;
  remainingMinute: number | null;
}

/** 给 HUD/读模型用的确定性只读投影；不写回状态。 */
export function getCareerOverview(
  state: CareerState,
  catalog: CareerScheduleCatalog,
): CareerOverview {
  const timeline = buildCareerTimeline(catalog);
  assertCareerState(state, catalog, timeline);
  const indexed = indexCareerCatalog(catalog);
  const activeShift = state.activeShift ? timeline[state.activeShift.shiftIndex]! : null;
  const nextShift = timeline[state.nextShiftIndex] ?? null;
  const focus = activeShift ?? nextShift;
  return {
    activeShift,
    nextShift,
    stage: focus ? indexed.stages.get(focus.stageId) ?? null : null,
    department: focus ? indexed.departments.get(focus.departmentId) ?? null : null,
    totalShifts: timeline.length,
    completedShifts: state.completedShifts,
    trackComplete: state.nextShiftIndex >= timeline.length,
    remainingMinute: state.activeShift
      ? Math.max(0, state.activeShift.scheduledEndMinute - state.logicalMinute)
      : null,
  };
}
