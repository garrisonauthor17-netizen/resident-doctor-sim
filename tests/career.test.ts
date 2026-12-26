import { describe, expect, it } from 'vitest';
import {
  CareerModelError,
  advanceCareerClock,
  assertCareerState,
  buildCareerTimeline,
  completeCareerShift,
  createCareerState,
  getCareerAuthorizationProfile,
  getCareerOverview,
  getCareerPracticeOverview,
  startNextCareerShift,
  type CareerScheduleCatalog,
} from '../src/domain/career';
import { validateCareerCatalog } from '../src/content/careerSchema';
import { demoCareerCatalog } from '../src/content/demoCareerCatalog';

/**
 * 不声明 practice 的通用排班夹具：只验证排班机制（含无夜班目录仍合法）。
 * 阶段名与小时数/次数均为测试占位，不是当前主角设定，也不代表真实医院排班制度或医学建议。
 */
function makeCatalog(): CareerScheduleCatalog {
  return {
    schemaVersion: 1,
    id: 'fixture-career',
    label: '规培医生职业轨道夹具',
    stages: [
      { id: 'trainee', label: '前史对照阶段（夹具）', order: 0 },
      { id: 'junior', label: '一线授权阶段（夹具）', order: 1 },
    ],
    departments: [
      { id: 'outpatient', label: '门诊部', kind: 'other' },
      { id: 'cardiology', label: '心内科', kind: 'internal-medicine' },
      { id: 'emergency', label: '急诊科', kind: 'emergency' },
      { id: 'pediatrics', label: '儿科', kind: 'pediatrics' },
      { id: 'lab', label: '检验科', kind: 'diagnostics' },
    ],
    shiftTemplates: [
      {
        id: 'clinic-am',
        label: '门诊白班',
        kind: 'outpatient',
        departmentId: 'outpatient',
        durationMinutes: 240,
        activities: ['clinic', 'consultation', 'documentation'],
      },
      {
        id: 'ward-round',
        label: '病房查房',
        kind: 'ward-round',
        departmentId: 'cardiology',
        durationMinutes: 180,
        activities: ['rounds', 'patient-care', 'documentation'],
      },
      {
        id: 'cardio-day',
        label: '心内白班',
        kind: 'day',
        departmentId: 'cardiology',
        durationMinutes: 480,
        activities: ['patient-care', 'documentation', 'teaching'],
      },
      {
        id: 'er-day',
        label: '急诊首诊',
        kind: 'emergency',
        departmentId: 'emergency',
        durationMinutes: 300,
        activities: ['patient-care', 'procedures'],
      },
      {
        id: 'er-on-call',
        label: '急诊值班',
        kind: 'on-duty',
        departmentId: 'emergency',
        durationMinutes: 360,
        activities: ['patient-care', 'handover'],
      },
      {
        id: 'er-night',
        label: '急诊夜班（可选班次）',
        kind: 'night',
        departmentId: 'emergency',
        durationMinutes: 240,
        activities: ['patient-care', 'handover'],
      },
      {
        id: 'handover',
        label: '交接班',
        kind: 'handover',
        departmentId: 'emergency',
        durationMinutes: 30,
        activities: ['handover', 'documentation'],
      },
      {
        id: 'rest',
        label: '轮转休息',
        kind: 'rest',
        departmentId: 'pediatrics',
        durationMinutes: 120,
        activities: ['rest', 'self-study'],
      },
      {
        id: 'teaching',
        label: '教学查房',
        kind: 'teaching',
        departmentId: 'pediatrics',
        durationMinutes: 90,
        activities: ['teaching', 'rounds'],
      },
      {
        id: 'lab-day',
        label: '检验科白班',
        kind: 'day',
        departmentId: 'lab',
        durationMinutes: 240,
        activities: ['patient-care', 'teaching'],
      },
    ],
    rotations: [
      {
        id: 'rot-outpatient',
        label: '门诊轮转',
        stageId: 'trainee',
        departmentId: 'outpatient',
        shiftTemplateIds: ['clinic-am'],
      },
      {
        id: 'rot-cardiology',
        label: '心内科轮转',
        stageId: 'trainee',
        departmentId: 'cardiology',
        shiftTemplateIds: ['ward-round', 'cardio-day'],
      },
      {
        id: 'rot-emergency',
        label: '急诊科轮转',
        stageId: 'junior',
        departmentId: 'emergency',
        shiftTemplateIds: ['er-day', 'er-on-call', 'er-night', 'handover'],
      },
      {
        id: 'rot-pediatrics',
        label: '儿科轮转',
        stageId: 'junior',
        departmentId: 'pediatrics',
        shiftTemplateIds: ['rest', 'teaching'],
      },
      {
        id: 'rot-lab',
        label: '检验科轮转',
        stageId: 'junior',
        departmentId: 'lab',
        shiftTemplateIds: ['lab-day'],
      },
    ],
    track: [
      { rotationId: 'rot-outpatient', repetitions: 1 },
      { rotationId: 'rot-cardiology', repetitions: 2 },
      { rotationId: 'rot-emergency', repetitions: 1 },
      { rotationId: 'rot-pediatrics', repetitions: 1 },
      { rotationId: 'rot-lab', repetitions: 1 },
    ],
  };
}

function expectCareerError(fn: () => unknown, code: string): void {
  try {
    fn();
    throw new Error(`预期抛出 ${code}，但调用成功。`);
  } catch (error) {
    expect(error).toBeInstanceOf(CareerModelError);
    expect((error as CareerModelError).code).toBe(code);
  }
}

describe('内置规培最后一周演示目录（D-020）', () => {
  it('通过目录校验：末期当前、初期受监督前史、白夜同权与急诊主轴', () => {
    expect(validateCareerCatalog(demoCareerCatalog)).toEqual([]);
    const timeline = buildCareerTimeline(demoCareerCatalog);
    const practice = getCareerPracticeOverview(demoCareerCatalog);
    expect(practice).not.toBeNull();
    expect(practice).toMatchObject({
      phaseLabel: '规培最后一周',
      nextRoleLabel: '正式医师',
      currentStage: { id: 'final-week', authorizationMode: 'first-line-authorized' },
      authorization: {
        mode: 'first-line-authorized',
        supervised: false,
        firstLineAuthorized: true,
      },
      shiftPolicy: { dayNightParity: 'equal', anchorDepartmentId: 'emergency' },
    });
    expect(demoCareerCatalog.stages).toHaveLength(2);
    expect(demoCareerCatalog.stages.find((stage) => stage.id === 'early-residency-supervised'))
      .toMatchObject({ authorizationMode: 'supervised-training' });
    expect(demoCareerCatalog.departments).toHaveLength(6);
    expect(timeline).toHaveLength(16);
    expect(new Set(timeline.map((shift) => shift.departmentId)).size).toBe(6);
    expect(timeline.every((shift) => shift.stageId === 'final-week')).toBe(true);
    expect(timeline.filter((shift) => shift.kind === 'day')).toHaveLength(5);
    expect(timeline.filter((shift) => shift.kind === 'night')).toHaveLength(5);
    const emergencyShifts = timeline.filter((shift) => shift.departmentId === 'emergency');
    expect(emergencyShifts).toHaveLength(6);
    const otherDepartmentMax = Math.max(
      ...demoCareerCatalog.departments
        .filter((department) => department.id !== 'emergency')
        .map((department) => timeline.filter((shift) => shift.departmentId === department.id).length),
    );
    expect(emergencyShifts.length).toBeGreaterThan(otherDepartmentMax);
    expect(timeline.some((shift) => shift.kind === 'handover')).toBe(true);
    expect(timeline.some((shift) => shift.kind === 'teaching')).toBe(true);
  });

  it('可从首班启动并走完整个多科室轨道，白夜班次都被真实推进和累计', () => {
    const catalog = demoCareerCatalog;
    const timeline = buildCareerTimeline(catalog);
    let state = createCareerState(catalog);
    const seen: string[] = [];
    while (state.completedShifts < timeline.length) {
      if (!state.activeShift) state = startNextCareerShift(state, catalog);
      const active = state.activeShift;
      if (!active) throw new Error('fixture 应能开始下一班');
      const entry = timeline[active.shiftIndex];
      if (!entry) throw new Error('fixture 时间线缺少活动班次');
      seen.push(`${entry.departmentId}:${entry.kind}`);
      state = advanceCareerClock(state, catalog, active.scheduledEndMinute);
      state = completeCareerShift(state, catalog);
    }
    expect(seen.some((item) => item.startsWith('diagnostics:'))).toBe(true);
    expect(seen.some((item) => item.startsWith('emergency:'))).toBe(true);
    expect(seen.some((item) => item.endsWith(':night'))).toBe(true);
    expect(seen.some((item) => item.endsWith(':day'))).toBe(true);
    expect(state.completedByKind.day).toBe(5);
    expect(state.completedByKind.night).toBe(5);
    expect(state.completedByDepartment.emergency).toBe(6);
    expect(getCareerOverview(state, catalog)).toMatchObject({
      completedShifts: 16,
      totalShifts: 16,
      trackComplete: true,
    });
    expect(getCareerPracticeOverview(catalog)?.currentStage.id).toBe('final-week');
    expect(getCareerPracticeOverview(catalog)?.authorization.firstLineAuthorized).toBe(true);
  });
});

describe('角色授权口径与实践定位校验（D-020）', () => {
  it('区分初期规培受监督前史与末期授权内一线工作，并保留只读投影', () => {
    expect(getCareerAuthorizationProfile('supervised-training')).toMatchObject({
      supervised: true,
      firstLineAuthorized: false,
    });
    expect(getCareerAuthorizationProfile('first-line-authorized')).toMatchObject({
      supervised: false,
      firstLineAuthorized: true,
    });
    expect(() => getCareerAuthorizationProfile('unrestricted' as never)).toThrow(CareerModelError);
    expect(getCareerPracticeOverview(makeCatalog())).toBeNull();
    expectCareerError(
      () => getCareerAuthorizationProfile('unrestricted' as never),
      'CAREER_INVALID_CATALOG',
    );

    const catalog = structuredClone(demoCareerCatalog);
    catalog.practice!.shiftPolicy.anchorDepartmentId = 'cardiology';
    expectCareerError(() => getCareerPracticeOverview(catalog), 'CAREER_INVALID_CATALOG');
  });

  it('目录校验拒绝把初期受监督阶段当作当前、缺前史、缺授权标注与非当前阶段排班', () => {
    const currentSupervised = structuredClone(demoCareerCatalog);
    currentSupervised.stages[1]!.authorizationMode = 'supervised-training';
    expect(validateCareerCatalog(currentSupervised).map((issue) => issue.code)).toContain(
      'CAREER_CURRENT_STAGE_NOT_FIRST_LINE',
    );
    expectCareerError(() => getCareerPracticeOverview(currentSupervised), 'CAREER_INVALID_CATALOG');

    const noHistory = structuredClone(demoCareerCatalog);
    noHistory.stages = noHistory.stages.filter((stage) => stage.id !== 'early-residency-supervised');
    expect(validateCareerCatalog(noHistory).map((issue) => issue.code)).toContain('MISSING_SUPERVISED_STAGE');

    const missingMode = structuredClone(demoCareerCatalog);
    delete missingMode.stages[0]!.authorizationMode;
    expect(validateCareerCatalog(missingMode).map((issue) => issue.code)).toContain(
      'MISSING_CAREER_AUTHORIZATION_MODE',
    );

    const invalidMode = structuredClone(demoCareerCatalog);
    invalidMode.stages[0]!.authorizationMode = 'fully-independent' as never;
    expect(validateCareerCatalog(invalidMode).map((issue) => issue.code)).toContain(
      'INVALID_CAREER_AUTHORIZATION_MODE',
    );

    const wrongStage = structuredClone(demoCareerCatalog);
    wrongStage.rotations[0]!.stageId = 'early-residency-supervised';
    expect(validateCareerCatalog(wrongStage).map((issue) => issue.code)).toContain(
      'CAREER_TRACK_STAGE_NOT_CURRENT',
    );
  });

  it('目录校验守住白班夜班同等地位、急诊主轴与政策完整性', () => {
    const oneDepartment = structuredClone(demoCareerCatalog);
    oneDepartment.track = [{ rotationId: 'rot-emergency', repetitions: 2 }];
    expect(validateCareerCatalog(oneDepartment).map((issue) => issue.code)).toContain(
      'CAREER_NOT_MULTIDEPARTMENT',
    );

    const anchorNotEmergency = structuredClone(demoCareerCatalog);
    anchorNotEmergency.practice!.shiftPolicy.anchorDepartmentId = 'cardiology';
    expect(validateCareerCatalog(anchorNotEmergency).map((issue) => issue.code)).toContain(
      'CAREER_ANCHOR_NOT_EMERGENCY',
    );

    const missingAnchor = structuredClone(demoCareerCatalog);
    missingAnchor.practice!.shiftPolicy.anchorDepartmentId = 'missing';
    expect(validateCareerCatalog(missingAnchor).map((issue) => issue.code)).toContain(
      'UNKNOWN_CAREER_ANCHOR_DEPARTMENT',
    );

    const notPrimary = structuredClone(demoCareerCatalog);
    notPrimary.track = [
      { rotationId: 'rot-emergency', repetitions: 1 },
      { rotationId: 'rot-cardiology', repetitions: 2 },
    ];
    expect(validateCareerCatalog(notPrimary).map((issue) => issue.code)).toContain(
      'CAREER_ANCHOR_NOT_PRIMARY',
    );

    const unequal = structuredClone(demoCareerCatalog);
    unequal.shiftTemplates.find((template) => template.id === 'cardiology-night')!.kind = 'on-duty';
    const unequalIssues = validateCareerCatalog(unequal);
    expect(unequalIssues.map((issue) => issue.code)).toContain('CAREER_DAY_NIGHT_NOT_EQUAL');

    const wrongParity = structuredClone(demoCareerCatalog);
    wrongParity.practice!.shiftPolicy.dayNightParity = 'night-only' as never;
    expect(validateCareerCatalog(wrongParity).map((issue) => issue.code)).toContain(
      'INVALID_CAREER_DAY_NIGHT_PARITY',
    );

    const missingPractice = structuredClone(demoCareerCatalog);
    delete missingPractice.practice;
    expect(validateCareerCatalog(missingPractice)).toEqual([]);
  });
});

describe('职业排班目录与时间线（多科室、多班次、轮转）', () => {
  it('夹具通过目录校验，并由确定性规则展开跨科室多班次时间线', () => {
    const catalog = makeCatalog();
    expect(validateCareerCatalog(catalog)).toEqual([]);
    const timeline = buildCareerTimeline(catalog);
    expect(timeline).toHaveLength(1 + 2 * 2 + 4 + 2 + 1);
    expect(timeline.map((shift) => `${shift.departmentId}:${shift.kind}`)).toEqual([
      'outpatient:outpatient',
      'cardiology:ward-round',
      'cardiology:day',
      'cardiology:ward-round',
      'cardiology:day',
      'emergency:emergency',
      'emergency:on-duty',
      'emergency:night',
      'emergency:handover',
      'pediatrics:rest',
      'pediatrics:teaching',
      'lab:day',
    ]);
    expect(timeline[0]).toMatchObject({
      index: 0,
      startMinute: 0,
      endMinute: 240,
      durationMinutes: 240,
      isLastOfRotationRepetition: true,
      rotationRepetition: 1,
      withinRepetitionIndex: 0,
      stageId: 'trainee',
      departmentLabel: '门诊部',
    });
    expect(timeline[1]).toMatchObject({
      index: 1,
      startMinute: 240,
      endMinute: 420,
      isLastOfRotationRepetition: false,
      rotationRepetition: 1,
      withinRepetitionIndex: 0,
    });
    expect(timeline[2]).toMatchObject({
      index: 2,
      startMinute: 420,
      endMinute: 900,
      isLastOfRotationRepetition: true,
      rotationRepetition: 1,
      withinRepetitionIndex: 1,
    });
    expect(timeline[3]).toMatchObject({
      rotationId: 'rot-cardiology',
      rotationRepetition: 2,
      withinRepetitionIndex: 0,
      startMinute: 900,
    });
    expect(timeline[4]).toMatchObject({ index: 4, endMinute: 1560, isLastOfRotationRepetition: true });
    expect(timeline[5]).toMatchObject({
      departmentId: 'emergency',
      kind: 'emergency',
      stageId: 'junior',
      stageLabel: '一线授权阶段（夹具）',
      rotationRepetition: 1,
      withinRepetitionIndex: 0,
      startMinute: 1560,
      endMinute: 1860,
    });
    expect(timeline[6]).toMatchObject({ kind: 'on-duty', endMinute: 2220, isLastOfRotationRepetition: false });
    expect(timeline[7]).toMatchObject({ kind: 'night', endMinute: 2460, isLastOfRotationRepetition: false });
    expect(timeline[8]).toMatchObject({ kind: 'handover', endMinute: 2490, isLastOfRotationRepetition: true });
    expect(timeline[9]).toMatchObject({ kind: 'rest', endMinute: 2610, activities: ['rest', 'self-study'] });
    expect(timeline[10]).toMatchObject({ kind: 'teaching', endMinute: 2700 });
    expect(timeline[11]).toMatchObject({ kind: 'day', departmentId: 'lab', endMinute: 2940 });
    expect(timeline[11]!.startMinute).toBe(timeline[10]!.endMinute);
    expect(new Set(timeline.map((shift) => shift.kind))).toEqual(
      new Set(['outpatient', 'ward-round', 'day', 'emergency', 'on-duty', 'night', 'handover', 'rest', 'teaching']),
    );
    expect(buildCareerTimeline(catalog)).toEqual(timeline);
  });

  it('不含夜班、只有白班/门诊/查房/休息的目录同样合法，说明夜班不是默认或必需章节', () => {
    const catalog = makeCatalog();
    catalog.shiftTemplates = catalog.shiftTemplates.filter((template) => template.kind !== 'night');
    catalog.rotations = catalog.rotations
      .map((rotation) => ({
        ...rotation,
        shiftTemplateIds: rotation.shiftTemplateIds.filter((id) => id !== 'er-night'),
      }))
      .filter((rotation) => rotation.shiftTemplateIds.length > 0);
    catalog.track = catalog.track.filter((block) => block.rotationId !== 'rot-emergency');
    catalog.track.push({ rotationId: 'rot-emergency', repetitions: 1 });
    expect(validateCareerCatalog(catalog)).toEqual([]);
    const shifts = buildCareerTimeline(catalog);
    expect(shifts.map((shift) => shift.kind)).not.toContain('night');
    expect(shifts.length).toBeGreaterThan(5);
    expect(new Set(shifts.map((shift) => shift.departmentId))).toEqual(
      new Set(['outpatient', 'cardiology', 'emergency', 'pediatrics', 'lab']),
    );
  });

  it('目录校验定位未知科室/阶段/模板、跨科模板错配、非法班次与重复 id', () => {
    const base = makeCatalog();
    const broken = {
      ...base,
      stages: [...base.stages, { ...base.stages[0]!, id: 'trainee2' }],
      departments: [...base.departments, { ...base.departments[0]! }],
      shiftTemplates: [
        ...base.shiftTemplates,
        { ...base.shiftTemplates[0]!, id: 'clinic-am' },
        { ...base.shiftTemplates[1]!, id: 'bad-template', kind: 'siesta', departmentId: 'missing', durationMinutes: 0, activities: ['unknown-activity'] },
      ],
      rotations: [
        ...base.rotations,
        { ...base.rotations[0]!, id: 'bad-rotation', stageId: 'missing-stage', departmentId: 'missing-dept', shiftTemplateIds: ['missing-template', 'ward-round'] },
      ],
      track: [...base.track, { rotationId: 'missing-rotation', repetitions: 0 }],
    };
    const codes = validateCareerCatalog(broken).map((issue) => issue.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        'DUPLICATE_CAREER_STAGE_ORDER',
        'DUPLICATE_CAREER_DEPARTMENT',
        'DUPLICATE_CAREER_SHIFT_TEMPLATE',
        'UNKNOWN_SHIFT_DEPARTMENT',
        'INVALID_SHIFT_KIND',
        'INVALID_SHIFT_DURATION',
        'INVALID_SHIFT_ACTIVITY',
        'UNKNOWN_ROTATION_STAGE',
        'UNKNOWN_ROTATION_DEPARTMENT',
        'UNKNOWN_ROTATION_TEMPLATE',
        'ROTATION_TEMPLATE_DEPARTMENT_MISMATCH',
        'UNKNOWN_TRACK_ROTATION',
        'INVALID_TRACK_REPETITIONS',
      ]),
    );
    expect(validateCareerCatalog(null).map((issue) => issue.code)).toEqual(['INVALID_CAREER_CATALOG']);
    expect(validateCareerCatalog({ ...base, schemaVersion: 2 }).map((issue) => issue.code)).toContain('INVALID_CAREER_VERSION');
    expect(validateCareerCatalog({ ...base, track: [] }).map((issue) => issue.code)).toContain('INVALID_CAREER_TRACK');
  });

  it('buildCareerTimeline 拒绝引用未知轮转的坏目录', () => {
    const catalog = makeCatalog();
    catalog.track = [{ rotationId: 'missing', repetitions: 1 }];
    expectCareerError(() => buildCareerTimeline(catalog), 'CAREER_INVALID_CATALOG');
  });
});

describe('职业运行态、逻辑时钟与跨班次累计', () => {
  it('创建初始态、开始班次、未到结束时刻拒绝完成、到点后显式完成并累计', () => {
    const catalog = makeCatalog();
    const initial = createCareerState(catalog);
    expect(initial).toMatchObject({
      schemaVersion: 1,
      catalogId: 'fixture-career',
      nextShiftIndex: 0,
      logicalMinute: 0,
      activeShift: null,
      completedShifts: 0,
      completedByKind: {},
      completedByDepartment: {},
      completedByStage: {},
      completedRotationRepetitions: {},
    });
    assertCareerState(initial, catalog);
    expect(getCareerOverview(initial, catalog)).toMatchObject({
      activeShift: null,
      nextShift: { index: 0, kind: 'outpatient', departmentId: 'outpatient' },
      stage: { id: 'trainee' },
      department: { id: 'outpatient' },
      totalShifts: 12,
      completedShifts: 0,
      trackComplete: false,
      remainingMinute: null,
    });

    const started = startNextCareerShift(initial, catalog);
    expect(initial.activeShift).toBeNull();
    expect(started.activeShift).toEqual({ shiftIndex: 0, startedAtMinute: 0, scheduledEndMinute: 240 });
    expect(started.completedShifts).toBe(0);
    assertCareerState(started, catalog);
    expectCareerError(() => startNextCareerShift(started, catalog), 'CAREER_SHIFT_ACTIVE');
    expect(getCareerOverview(started, catalog)).toMatchObject({
      activeShift: { index: 0, kind: 'outpatient' },
      stage: { id: 'trainee' },
      department: { id: 'outpatient' },
      remainingMinute: 240,
    });

    const notDue = advanceCareerClock(started, catalog, 239);
    expect(notDue.logicalMinute).toBe(239);
    expect(started.logicalMinute).toBe(0);
    expectCareerError(() => completeCareerShift(notDue, catalog), 'CAREER_SHIFT_NOT_DUE');
    expect(getCareerOverview(notDue, catalog).remainingMinute).toBe(1);
    expectCareerError(() => advanceCareerClock(started, catalog, -1), 'CAREER_INVALID_STATE');
    expectCareerError(() => advanceCareerClock(notDue, catalog, 238), 'CAREER_CLOCK_REWIND');

    const due = advanceCareerClock(notDue, catalog, 240);
    const firstDone = completeCareerShift(due, catalog);
    expect(firstDone).toMatchObject({
      nextShiftIndex: 1,
      logicalMinute: 240,
      activeShift: null,
      completedShifts: 1,
      completedByKind: { outpatient: 1 },
      completedByDepartment: { outpatient: 1 },
      completedByStage: { trainee: 1 },
      completedRotationRepetitions: { 'rot-outpatient': 1 },
    });
    expect(due.activeShift).toEqual({ shiftIndex: 0, startedAtMinute: 0, scheduledEndMinute: 240 });
    expect(firstDone.logicalMinute).toBe(240);
    assertCareerState(firstDone, catalog);
    expectCareerError(() => completeCareerShift(firstDone, catalog), 'CAREER_NO_ACTIVE_SHIFT');
  });

  it('完整走到轨道末尾：跨科室班次、轮转重复次数与阶段计数均正确，完成后不能再开始', () => {
    const catalog = makeCatalog();
    const timeline = buildCareerTimeline(catalog);
    let state = createCareerState(catalog);
    for (const scheduled of timeline) {
      const started = startNextCareerShift(state, catalog);
      expect(started.activeShift).toEqual({
        shiftIndex: scheduled.index,
        startedAtMinute: scheduled.startMinute,
        scheduledEndMinute: scheduled.endMinute,
      });
      const due = advanceCareerClock(started, catalog, scheduled.endMinute);
      state = completeCareerShift(due, catalog);
      assertCareerState(state, catalog);
    }
    expect(state.completedShifts).toBe(12);
    expect(state.nextShiftIndex).toBe(12);
    expect(state.logicalMinute).toBe(2940);
    expect(state.completedByKind).toEqual({
      outpatient: 1,
      'ward-round': 2,
      day: 3,
      emergency: 1,
      'on-duty': 1,
      night: 1,
      handover: 1,
      rest: 1,
      teaching: 1,
    });
    expect(state.completedByDepartment).toEqual({
      outpatient: 1,
      cardiology: 4,
      emergency: 4,
      pediatrics: 2,
      lab: 1,
    });
    expect(state.completedByStage).toEqual({ trainee: 5, junior: 7 });
    expect(state.completedRotationRepetitions).toEqual({
      'rot-outpatient': 1,
      'rot-cardiology': 2,
      'rot-emergency': 1,
      'rot-pediatrics': 1,
      'rot-lab': 1,
    });
    expect(getCareerOverview(state, catalog)).toMatchObject({
      activeShift: null,
      nextShift: null,
      stage: null,
      department: null,
      totalShifts: 12,
      completedShifts: 12,
      trackComplete: true,
      remainingMinute: null,
    });
    expectCareerError(() => startNextCareerShift(state, catalog), 'CAREER_TRACK_FINISHED');
    // 完成后仍可推进逻辑时钟，但不能回拨。
    const later = advanceCareerClock(state, catalog, 5000);
    assertCareerState(later, catalog);
    expectCareerError(() => advanceCareerClock(later, catalog, 4999), 'CAREER_CLOCK_REWIND');
  });

  it('班次可以延迟开始或延迟结算，实际 due 取开始时刻加时长；休息卡只表示休息活动', () => {
    const catalog = makeCatalog();
    let state = createCareerState(catalog);
    state = advanceCareerClock(state, catalog, 100); // 开局并非必须从 0 开始
    let started = startNextCareerShift(state, catalog);
    expect(started.activeShift).toEqual({ shiftIndex: 0, startedAtMinute: 100, scheduledEndMinute: 340 });
    state = completeCareerShift(advanceCareerClock(started, catalog, 360), catalog);
    started = startNextCareerShift(state, catalog);
    expect(started.activeShift).toEqual({ shiftIndex: 1, startedAtMinute: 360, scheduledEndMinute: 540 });
    state = completeCareerShift(advanceCareerClock(started, catalog, 600), catalog);
    // 前面连续走完两班，第三班是再次查房（第 2 次轮转重复的起点）。
    expect(state).toMatchObject({
      nextShiftIndex: 2,
      completedByKind: { outpatient: 1, 'ward-round': 1 },
      completedByDepartment: { outpatient: 1, cardiology: 1 },
      completedByStage: { trainee: 2 },
      completedRotationRepetitions: { 'rot-outpatient': 1 },
    });
    assertCareerState(state, catalog);
    expect(getCareerOverview(state, catalog).nextShift).toMatchObject({
      index: 2,
      shiftTemplateId: 'cardio-day',
      rotationRepetition: 1,
    });

    let nightReached = state;
    while (getCareerOverview(nightReached, catalog).nextShift?.kind !== 'night') {
      const next = getCareerOverview(nightReached, catalog).nextShift!;
      nightReached = completeCareerShift(
        advanceCareerClock(
          startNextCareerShift(nightReached, catalog),
          catalog,
          nightReached.logicalMinute + next.durationMinutes,
        ),
        catalog,
      );
    }
    nightReached = startNextCareerShift(nightReached, catalog);
    const night = getCareerOverview(nightReached, catalog).activeShift!;
    expect(night.kind).toBe('night');
    expect(night.activities).toEqual(['patient-care', 'handover']);
    const nightDone = completeCareerShift(
      advanceCareerClock(nightReached, catalog, nightReached.logicalMinute + night.durationMinutes),
      catalog,
    );
    expect(nightDone.completedByKind.night).toBe(1);
    expect(getCareerOverview(nightDone, catalog).nextShift?.kind).toBe('handover');
    assertCareerState(nightDone, catalog);
  });

  it('运行态严格校验拒绝被篡改计数、错目录、坏 activeShift；合法 JSON 往返仍等价', () => {
    const catalog = makeCatalog();
    let state = startNextCareerShift(createCareerState(catalog), catalog);
    state = advanceCareerClock(state, catalog, 240);
    state = completeCareerShift(state, catalog);
    const roundTripped = JSON.parse(JSON.stringify(state)) as typeof state;
    expect(roundTripped).toEqual(state);
    assertCareerState(roundTripped, catalog);

    expectCareerError(
      () => assertCareerState({ ...state, completedShifts: 2 }, catalog),
      'CAREER_INVALID_STATE',
    );
    expectCareerError(
      () => assertCareerState({ ...state, completedByKind: { outpatient: 99 } }, catalog),
      'CAREER_INVALID_STATE',
    );
    expectCareerError(
      () => assertCareerState({ ...state, completedByDepartment: { cardiology: 1 } }, catalog),
      'CAREER_INVALID_STATE',
    );
    expectCareerError(
      () => assertCareerState({ ...state, completedRotationRepetitions: { 'rot-cardiology': 1 } }, catalog),
      'CAREER_INVALID_STATE',
    );
    expectCareerError(
      () => assertCareerState({ ...state, catalogId: 'other' }, catalog),
      'CAREER_INVALID_STATE',
    );
    expectCareerError(
      () => assertCareerState({ ...state, schemaVersion: 2 as 1 }, catalog),
      'CAREER_INVALID_STATE',
    );
    expectCareerError(
      () => assertCareerState({ ...state, nextShiftIndex: 99 }, catalog),
      'CAREER_INVALID_STATE',
    );
    expectCareerError(
      () => assertCareerState({ ...state, logicalMinute: -1 }, catalog),
      'CAREER_INVALID_STATE',
    );
    const badActive = {
      ...state,
      activeShift: { shiftIndex: 1, startedAtMinute: 240, scheduledEndMinute: 9999 },
    };
    expectCareerError(() => assertCareerState(badActive, catalog), 'CAREER_INVALID_STATE');
    const backwardsActive = {
      ...state,
      activeShift: { shiftIndex: 1, startedAtMinute: 241, scheduledEndMinute: 421 },
    };
    expectCareerError(() => assertCareerState(backwardsActive, catalog), 'CAREER_INVALID_STATE');
    expect(() => getCareerOverview({ ...state, completedShifts: 7 }, catalog)).toThrow(CareerModelError);
  });
});
