import {
  CAREER_SLICE_STAT_KEYS,
  CAREER_SLICE_STAT_LABELS,
  getCareerSliceChoiceAvailability,
  type CareerSliceChoice,
  type CareerSliceEncounter,
  type CareerSlicePack,
  type CareerSlicePhase,
  type CareerSliceState,
  type CareerSliceStats,
} from '../career/slice';
import type { CareerPracticeOverview, ScheduledCareerShift, ShiftKind } from '../domain/career';
import type {
  SliceAuthorizationState,
  SliceCaseEncounterProps,
  SliceCaseInfoItem,
  SliceCaseOption,
  SliceEducationContent,
  SliceEducationSourceRef,
  SliceIdentity,
  SliceLogicalClock,
  SliceShiftContext,
  SliceShiftKind,
} from './slice/types';

/**
 * v0.10 纯适配层：职业切片引擎 → 已合并的 UI 组件契约。
 * 这里不保存状态、不掷骰、不补写医学内容；所有文案都明确是开发占位。
 */

export const CAREER_SLICE_KIND_LABELS: Readonly<Record<ShiftKind, string>> = {
  day: '白班',
  night: '夜班',
  handover: '交接班',
  outpatient: '门诊',
  'ward-round': '查房',
  emergency: '急诊',
  'on-duty': '值班',
  rest: '轮转休息',
  teaching: '教学',
  other: '其他班次',
};

export const CAREER_SLICE_PHASE_LABELS: Readonly<Record<CareerSlicePhase, string>> = {
  'between-shifts': '班次之间',
  decision: '等待选择',
  debrief: '待确认复盘',
  finished: '切片完成',
};

export function careerShiftKindForUi(kind: ShiftKind): SliceShiftKind {
  if (kind === 'day') return 'day';
  if (kind === 'night') return 'night';
  if (kind === 'handover') return 'handover';
  return 'other';
}

export function describeCareerSliceEffects(effects: Partial<CareerSliceStats>): string {
  const changed = CAREER_SLICE_STAT_KEYS.filter((key) => (effects[key] ?? 0) !== 0);
  if (changed.length === 0) return '不改变长期状态';
  return changed
    .map((key) => {
      const value = effects[key] as number;
      return `${CAREER_SLICE_STAT_LABELS[key]} ${value > 0 ? '+' : ''}${value}`;
    })
    .join(' · ');
}

export function careerSliceShiftNumber(shiftIndex: number, total: number): string {
  const width = Math.max(2, String(total).length);
  return `${String(shiftIndex + 1).padStart(width, '0')} / ${String(total).padStart(width, '0')}`;
}

export function buildCareerSliceIdentity(practice: CareerPracticeOverview, phase: CareerSlicePhase): SliceIdentity {
  return {
    gameTitle: '规培医生',
    englishLabel: 'RESIDENT DOCTOR SIMULATOR · CAREER SLICE',
    phaseLabel: `${practice.phaseLabel} · ${CAREER_SLICE_PHASE_LABELS[phase]}`,
    nextRoleLabel: practice.nextRoleLabel,
    buildLabel: '全合成占位',
  };
}

export interface CareerSliceShiftDisplayOptions {
  isAnchorDepartment: boolean;
  /** 回看归档复盘时，HUD 指明看到的是已完成班次。 */
  archivedReview?: boolean;
  completed?: boolean;
}

export function buildCareerSliceShiftContext(
  shift: ScheduledCareerShift,
  total: number,
  options: CareerSliceShiftDisplayOptions,
): SliceShiftContext {
  return {
    departmentLabel: shift.departmentLabel,
    departmentKindLabel: options.isAnchorDepartment ? '急诊主轴' : '轮转科室',
    isAnchorDepartment: options.isAnchorDepartment,
    shiftLabel: options.archivedReview
      ? `${shift.label} · 回看复盘`
      : options.completed
        ? `${shift.label} · 已完成`
        : shift.label,
    shiftKind: careerShiftKindForUi(shift.kind),
    shiftKindLabel: CAREER_SLICE_KIND_LABELS[shift.kind],
    indexLabel: careerSliceShiftNumber(shift.index, total),
    windowLabel: `${shift.durationMinutes} 逻辑分钟 · 排班名义时长（占位）`,
  };
}

export function buildCareerSliceAuthorization(): SliceAuthorizationState {
  return {
    scope: 'in-scope',
    label: '规培末期 · 一线授权范围内（当前）',
    pendingReviewCount: 0,
    note: '初期规培受监督仅作前史与权限对照；当前在授权范围内承担一线工作，超出范围仍应请示、会诊或审核。本切片仅演示授权内合成取舍，不复刻审签流程。',
  };
}

export function buildCareerSliceClock(shift: ScheduledCareerShift, elapsedMinutes: number): SliceLogicalClock {
  const safeElapsed = Math.min(Math.max(0, Math.round(elapsedMinutes)), shift.durationMinutes);
  return {
    elapsedMinutes: safeElapsed,
    shiftDurationMinutes: shift.durationMinutes,
    nextCheckInMinutes: null,
  };
}

function placeholderSourceRef(encounter: CareerSliceEncounter): SliceEducationSourceRef {
  return {
    id: `slice-placeholder-${encounter.id}`,
    citation: '[工程占位 · 非医学来源] 职业主线合成复盘夹具，未经内容与医学审校。',
    locator: `${encounter.id} · D-020/D-024/D-025`,
  };
}

/**
 * 生成班次复盘占位内容（八个字段齐全，但全部明确为未审校占位）。
 * 不引入任何真实医学知识、诊断、治疗或健康建议；正式内容由后续内容/医学审校工作包接管。
 */
export function buildCareerSliceEducationContent(
  encounter: CareerSliceEncounter,
  choice: CareerSliceChoice,
): SliceEducationContent {
  const effects = describeCareerSliceEffects(choice.effects);
  return {
    title: '班次复盘占位',
    diagnosis_plain:
      `[工程占位 · 尚未审校] “${encounter.title}”没有真实医疗含义，也没有需要掌握的医学结论。` +
      `本页只演示：合成选择“${choice.label}”结算后，如何用非模态复盘说明结果，并让玩家自行决定何时继续。`,
    red_flags: [
      '[占位 · 非真实警示] 当前没有经审校的临床信号或健康提醒。',
      `[流程提醒] 本次只改变合成长期状态（${effects}），不生成真实病症、检查或处置建议。`,
    ],
    pitfalls: [
      '[占位误区] 把合成数值、合成情境或工程演示文案当作医学知识、真实考核或执业授权。',
      '[占位误区] 以为跳过复盘会丢失结算；实际上选择结算已写入独立自动存档，跳过只负责结束本班。',
    ],
    reasoning: [
      `[占位回顾] 你选择了“${choice.label}”。`,
      `[占位结果] ${choice.outcome}`,
      `[占位结算] ${effects}。这些增减是内容包写定的演示数值，不来自随机惩罚或隐藏检定。`,
      '[后续边界] 正式班次复盘必须由叙事内容与医学审校提供；本工程占位不会自动升级为正式科普。',
    ],
    seek_care_now: '[占位提示 · 非就医指引] 本页不提供任何求助阈值、急救步骤或健康建议，也不应用于现实健康决策。',
    scope_disclaimer: '[范围声明] 仅用于验证职业主线切片 UI 与存档流程，不构成医疗、考核或执业建议。',
    curiosities: ['[占位] 暂无延伸阅读；正式内容接入并审校前不填入冷知识。'],
    source_refs: [placeholderSourceRef(encounter)],
    review_status: 'placeholder',
  };
}

export interface CareerSliceEncounterCopyOptions {
  shift: ScheduledCareerShift;
  total: number;
  isAnchorDepartment: boolean;
  practice: CareerPracticeOverview;
}

/**
 * 将当前决策状态映射为遭遇视图：展示全为合成工作情境，不出现患者、主诉、诊断或治疗选项。
 */
export function buildCareerSliceEncounterProps(
  state: CareerSliceState,
  pack: CareerSlicePack,
  encounter: CareerSliceEncounter,
  options: CareerSliceEncounterCopyOptions,
): SliceCaseEncounterProps {
  const { shift, total, isAnchorDepartment, practice } = options;
  const kindLabel = CAREER_SLICE_KIND_LABELS[shift.kind];
  const availabilities = encounter.choices.map((choice) => ({
    choice,
    availability: getCareerSliceChoiceAvailability(state.stats, choice),
  }));
  const availableCount = availabilities.filter((entry) => entry.availability.available).length;
  const lockedEntries = availabilities.filter((entry) => !entry.availability.available);

  const infoItems: SliceCaseInfoItem[] = [
    {
      id: 'long-term-state',
      label: '当前长期状态',
      value:
        `团队信任 ${state.stats.trust} / 100 · 职业声誉 ${state.stats.reputation} / 100 · ` +
        `疲劳 ${state.stats.fatigue} / 100`,
      tone: 'key',
    },
    {
      id: 'availability',
      label: '可选方案',
      value:
        `${availableCount} / ${encounter.choices.length} 项当前可选；` +
        '门槛只读三项长期状态，结算由所选方案的合成效果决定，没有骰子或随机惩罚。',
      tone: availableCount === encounter.choices.length ? 'context' : 'pending',
    },
    ...lockedEntries.map<SliceCaseInfoItem>(({ choice, availability }) => ({
      id: `locked-${choice.id}`,
      label: `暂不可选 · ${choice.label}`,
      value: availability.unmet.length > 0 ? availability.unmet.join('；') : '当前状态暂不满足该选项门槛。',
      tone: 'pending',
    })),
    {
      id: 'slice-boundary',
      label: '占位边界',
      value: '这是无患者的工作情境，只演示授权内合成取舍，不含真实病例、医疗处置或正式考核。',
      tone: 'context',
    },
  ];

  const sliceOptions: SliceCaseOption[] = availabilities.map(({ choice, availability }) => {
    const effectText = describeCareerSliceEffects(choice.effects);
    const detail = choice.detail?.trim();
    return {
      id: choice.id,
      label: choice.label,
      description: `[合成占位] ${detail ? `${detail} ` : ''}确定性结算：${effectText}。`,
      kind: 'other',
      kindLabel: '合成取舍',
      disabled: !availability.available,
      disabledReason: availability.unmet.length > 0 ? availability.unmet.join('；') : '当前状态暂不满足该选项门槛。',
    };
  });

  return {
    caseTitle: encounter.title,
    encounterLabel: `CAREER ENCOUNTER · ${encounter.id} · 全合成占位`,
    presentation: 'work-situation',
    phaseLabel: '等待选择',
    chiefComplaint: encounter.body,
    chiefComplaintLabel: '情境说明',
    chiefComplaintCaption: 'SITUATION BRIEF · 无患者合成情境',
    situation: {
      heading: '本班合成工作情境',
      kicker: 'SYNTHETIC WORK SITUATION · 合成占位',
      tags: [
        '无患者情境',
        '全合成占位',
        isAnchorDepartment ? '急诊主轴' : '轮转科室',
        kindLabel,
      ],
      facts: [
        { label: '职业阶段', value: `${practice.phaseLabel} · ${practice.nextRoleLabel}` },
        { label: '当前授权', value: practice.authorization.label },
        {
          label: '班次',
          value: `${careerSliceShiftNumber(shift.index, total)} · ${shift.departmentLabel} · ${kindLabel}`,
        },
        { label: '情境内容', value: '仅合成工作取舍；无患者、无诊断或治疗内容' },
      ],
    },
    infoItems,
    updates: [],
    prompt: '你会怎样安排这一班？选择后立即按合成效果结算，再由你决定何时结束本班。',
    options: sliceOptions,
    selectedOptionId: null,
    footerNote: `职业主线试玩切片 · ${pack.label} · 独立本地自动存档 · 所有数值与情境均为未审校工程占位。`,
  };
}
