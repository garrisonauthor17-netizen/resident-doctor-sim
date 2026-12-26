import { formatSliceLogicalMinute } from './labels';
import type {
  SliceAuthorizationState,
  SliceCaseInfoItem,
  SliceCaseOption,
  SliceCaseUpdate,
  SliceEducationContent,
  SliceIdentity,
  SliceLogicalClock,
  SlicePatientSummary,
  SliceShiftContext,
  SliceTodoItem,
} from './types';

export const SLICE_FIXTURE_NOTICE = '开发占位 · 未审校 · 非医学建议';

export type SliceFixtureShiftKind = 'day' | 'night';

export interface SliceFixture {
  identity: SliceIdentity;
  shift: SliceShiftContext;
  authorization: SliceAuthorizationState;
  clock: SliceLogicalClock;
  todos: SliceTodoItem[];
  caseTitle: string;
  encounterLabel: string;
  phaseLabel: string;
  patient: SlicePatientSummary;
  chiefComplaint: string;
  infoItems: SliceCaseInfoItem[];
  updates: SliceCaseUpdate[];
  prompt: string;
  options: SliceCaseOption[];
  footerNote: string;
  education: SliceEducationContent;
  devNotice: string;
}

/**
 * 合成占位科普内容。所有字段都带【占位】标记，review_status 固定为 placeholder。
 * 这里不包含任何真实疾病名称、症状清单、处置或就医建议；正式内容由医学审校后经 props 注入。
 */
export const SLICE_PLACEHOLDER_EDUCATION: SliceEducationContent = {
  title: '占位科普复盘 · 合成病例（未审校）',
  diagnosis_plain:
    '【占位】用通俗语言解释本病例发生了什么的段落。这里是夹具注入的合成文本，不是疾病解释，也不构成任何医学结论。',
  red_flags: [
    '【占位】需要留意的信号 A：由医学审校填写，当前不是症状清单。',
    '【占位】需要留意的信号 B：用于演示列表层级与行距，待医学审校替换。',
  ],
  pitfalls: ['【占位】常见误区 A：待医学审校填写。', '【占位】常见误区 B：待医学审校填写。'],
  reasoning: [
    '【占位】复盘步骤 1：回看最初记录的信息来自哪里、是否已经核实。',
    '【占位】复盘步骤 2：对照当时的授权范围与可用资源，区分一线步骤与需要请示审签的步骤。',
    '【占位】复盘步骤 3：正式的复盘理由与替代思路由医学审校补充。',
  ],
  seek_care_now:
    '【占位】何时应及时求助的正式文案由医学审校提供；当前文字仅用于演示版式，不构成求助或就医指引。',
  scope_disclaimer:
    '【占位】适用范围与边界：本段为夹具注入的合成占位内容，未经医学审校，不适用于任何真实病例，也不构成医疗建议。',
  curiosities: ['【占位】延伸冷知识：正式内容须少量、相关，并经医学审校后替换本句。'],
  source_refs: [
    {
      id: 'fixture-source-1',
      citation: '【占位】内部夹具来源（非外部医学文献）',
      locator: 'fixture://resident-ui/slice-01/placeholder',
    },
    {
      id: 'fixture-source-2',
      citation: '【占位】待医学审校补充的参考条目',
      locator: '待审校补充',
    },
  ],
  review_status: 'placeholder',
};

const IDENTITY: SliceIdentity = {
  englishLabel: 'RESIDENT DOCTOR SIMULATOR · FIRST SLICE',
  phaseLabel: '规培最后一周',
  nextRoleLabel: '即将转正 · 正式医师',
  physicianLabel: '一线住院医师 · 工号占位 R-07',
  buildLabel: 'VERTICAL SLICE 01 · FIXTURE ONLY',
};

function buildEducationOptions(nowLabel: string, nextLabel: string, nextCheckInMinutes: number): SliceCaseOption[] {
  return [
    {
      id: 'first-line',
      kind: 'first-line',
      label: '在授权范围内完成一线占位处置',
      description: '演示“授权内一线”：按夹具预设记录一次一线操作，不包含任何真实处置内容。',
      feedback: {
        optionId: 'first-line',
        statusLabel: '授权内一线 · 已记录',
        title: '已记录：一线占位处置',
        body: '占位反馈：系统记录了授权范围内的一线操作，并同步更新待办摘要。正式接入后，此处由引擎结算结果替换。',
        tags: ['占位反馈', '授权内一线', '夹具演示'],
        nextHint: `下一步（占位）：在 ${nextLabel} 复评并补全记录。`,
      },
    },
    {
      id: 'escalation',
      kind: 'escalation',
      label: '超出当前判断范围：请示上级并联签',
      description: '演示“需请示审签”：暂停超范围步骤，等待上级回传；回传前不视为已执行。',
      feedback: {
        optionId: 'escalation',
        statusLabel: '需请示审签 · 等待回传',
        title: '已发起：请示与审签（占位）',
        body: '占位反馈：该步骤被标记为“需请示审签”，HUD 授权状态切换为待审签回传；回传前不视为已执行。',
        tags: ['占位反馈', '请示审签', '等待回传'],
        nextHint: '待办已加入“等待上级审签回传（占位）”。',
      },
    },
    {
      id: 'consult',
      kind: 'consult',
      label: '请会诊：提交占位会诊请求',
      description: '演示会诊与回传状态：保留已有一线授权，同时加入一条等待回传的待办。',
      feedback: {
        optionId: 'consult',
        statusLabel: '会诊回传中 · 等待中',
        title: '已提交：占位会诊请求',
        body: '占位反馈：会诊请求已记录，新增等待回传的待办；其余授权内一线工作不受影响。',
        tags: ['占位反馈', '会诊', '等待回传'],
        nextHint: '关注会诊回传；回传到达前不视为已完成。',
      },
    },
    {
      id: 'todo',
      kind: 'todo',
      label: '先记入待办，稍后复评',
      description: '演示待办状态：保留当前信息，等到逻辑时钟到达复评点时再处理。',
      feedback: {
        optionId: 'todo',
        statusLabel: '已记入待办',
        title: '已记录：稍后复评（占位）',
        body: '占位反馈：本轮不执行其他步骤，新增一条待复评的待办；逻辑时钟仍由父层推进。',
        tags: ['占位反馈', '待办'],
        nextHint: `计划复评：${nextLabel}（占位）。当前逻辑时间 ${nowLabel}。`,
      },
    },
    {
      id: 'reassess',
      kind: 'reassess',
      label: '立即复评：核对占位回传',
      description: '演示不可用选项：只有逻辑时钟到达复评时点后才可用。',
      disabled: true,
      disabledReason: `逻辑时钟未到复评时点：还差 ${nextCheckInMinutes} 分钟（占位原因，接入后由引擎计算）。`,
      feedback: {
        optionId: 'reassess',
        statusLabel: '复评 · 占位',
        title: '已记录：复评完成（占位）',
        body: '占位反馈：到达复评时点后，记录一次占位复评。',
        tags: ['占位反馈', '复评'],
        nextHint: '继续按夹具流程推进。',
      },
    },
  ];
}

/**
 * 构建白班或夜班夹具：两者共享同一 HUD/遭遇/复盘组件与同等视觉权重，仅科室、班次与逻辑时间不同。
 */
export function buildSliceFixture(kind: SliceFixtureShiftKind): SliceFixture {
  const isNight = kind === 'night';
  const elapsedMinutes = isNight ? 160 : 205;
  const shiftDurationMinutes = isNight ? 720 : 480;
  const nextCheckInMinutes = isNight ? 15 : 20;
  const clock: SliceLogicalClock = {
    elapsedMinutes,
    shiftDurationMinutes,
    nextCheckInMinutes,
    nextCheckInLabel: isNight ? '下一次夜间复评（占位）' : '下一次日间复评（占位）',
  };
  const nowLabel = formatSliceLogicalMinute(elapsedMinutes);
  const nextLabel = formatSliceLogicalMinute(elapsedMinutes + nextCheckInMinutes);

  const shift: SliceShiftContext = isNight
    ? {
        departmentLabel: '急诊科',
        departmentKindLabel: '急诊主轴',
        isAnchorDepartment: true,
        shiftLabel: '急诊一线夜班（占位）',
        shiftKind: 'night',
        shiftKindLabel: '夜班',
        indexLabel: '06 / 16',
        windowLabel: '20:00 — 08:00（占位）',
      }
    : {
        departmentLabel: '心血管内科',
        departmentKindLabel: '轮转科室（占位）',
        isAnchorDepartment: false,
        shiftLabel: '心内科一线白班（占位）',
        shiftKind: 'day',
        shiftKindLabel: '白班',
        indexLabel: '03 / 16',
        windowLabel: '08:00 — 16:00（占位）',
      };

  const authorization: SliceAuthorizationState = {
    scope: 'in-scope',
    label: '授权内一线',
    note: '可在授权范围内承担一线工作；超出范围须请示、会诊或上级审签。',
    pendingReviewCount: 0,
  };

  const todos: SliceTodoItem[] = [
    {
      id: 'todo-verify',
      label: isNight ? '核对占位回传 A-01' : '核对占位随访记录 A-01',
      status: 'open',
      priority: 'time-sensitive',
      dueLabel: `下次复评 ${nextLabel}（占位）`,
    },
    { id: 'todo-first-line', label: '记录一线占位处置', status: 'open', priority: 'routine' },
    {
      id: 'todo-callback',
      label: isNight ? '等待占位平台回传' : '等待占位报告回传',
      status: 'waiting',
      ownerLabel: '检验检查平台（占位）',
    },
    { id: 'todo-handover', label: isNight ? '补全交班占位记录' : '完成日间交接占位记录', status: 'done', priority: 'routine' },
  ];

  const patient: SlicePatientSummary = {
    displayName: '占位患者 · 合成代号 A-01',
    ageLabel: '成人（占位）',
    sexLabel: '未指定（占位）',
    visitId: 'SYN-0001',
    locationLabel: isNight ? '急诊诊室 01（占位）' : '心内科诊室 02（占位）',
    triageLabel: '分诊占位标签 B',
    tags: ['合成病例', '占位数据', '非真实患者'],
  };

  const infoItems: SliceCaseInfoItem[] = [
    {
      id: 'info-triage',
      label: '分诊记录',
      value: '占位条目 A-01：由分诊台转入，初始信息待补充。',
      tone: 'key',
    },
    {
      id: 'info-observation',
      label: '初始观察',
      value: '占位条目 A-02：用于演示“关键信息”的视觉层级，不含医学判断。',
      tone: 'key',
    },
    {
      id: 'info-pending',
      label: '待核实信息',
      value: '占位条目 A-03：等待占位回传，当前不可作为判断依据。',
      tone: 'pending',
    },
    {
      id: 'info-background',
      label: '背景条目',
      value: '占位条目 A-04：用于演示背景信息的次级层级。',
      tone: 'context',
    },
  ];

  const updates: SliceCaseUpdate[] = [
    {
      id: 'update-return',
      timeLabel: nowLabel,
      title: '信息更新 · 占位回传 A',
      text: '占位回传：新增一条待核对的信息，用于演示更新提示与复评标记。',
      isNew: true,
      requiresReassessment: true,
    },
    {
      id: 'update-recheck',
      timeLabel: nextLabel,
      title: '复评时间窗 · 占位提醒',
      text: `到达逻辑时钟 ${nextLabel} 时，按夹具流程复评；当前逻辑时间为 ${nowLabel}，用于演示尚未到达的提醒。`,
      isNew: false,
      requiresReassessment: false,
    },
  ];

  return {
    identity: IDENTITY,
    shift,
    authorization,
    clock,
    todos,
    caseTitle: isNight ? '夜间合成遭遇 01 · 占位病例' : '日间合成遭遇 03 · 占位病例',
    encounterLabel: isNight ? 'CURRENT ENCOUNTER · PLACEHOLDER NIGHT 01' : 'CURRENT ENCOUNTER · PLACEHOLDER DAY 03',
    phaseLabel: '接诊与决策（占位）',
    patient,
    chiefComplaint: '「占位主诉 A：合成不适描述，持续时长以夹具为准。此句仅用于排版，不是真实症状或诊断。」',
    infoItems,
    updates,
    prompt: '面对这条占位病例信息，你准备如何记录第一步？（以下均为合成选项，不构成任何处置建议。）',
    options: buildEducationOptions(nowLabel, nextLabel, nextCheckInMinutes),
    footerNote:
      '原型说明：选项和反馈均为夹具占位；真实接入时由父层在 onSelect 中应用选择、更新授权/待办并推进逻辑时钟。',
    education: SLICE_PLACEHOLDER_EDUCATION,
    devNotice: SLICE_FIXTURE_NOTICE,
  };
}
