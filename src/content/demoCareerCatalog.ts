import type { CareerScheduleCatalog } from '../domain/career';

/**
 * 原创、合成的规培最后一周开发夹具（D-020，2026-12-26）。
 *
 * 用途：验证当前职业定位、授权口径、白班/夜班同等权重与急诊主轴的多科室轮换。
 * - 当前阶段为规培最后一周，即将转为正式医师；可在授权范围内承担一线工作。
 * - 初期规培受监督阶段仅保留为前史/权限对照，不进入当前轨道。
 * - 16 个班次覆盖 6 个科室：显式 kind=day 与 kind=night 各 5 个，急诊科 6 个班次为各科最多。
 * - 所有名称、班次与时长均为占位数据，不代表真实医院制度、规培方案或医学结论，尚未接入可玩叙事。
 */
export const demoCareerCatalog: CareerScheduleCatalog = {
  schemaVersion: 1,
  id: 'demo-resident-final-week',
  label: '规培最后一周 · 多科室一线轮换（开发占位）',
  practice: {
    currentStageId: 'final-week',
    phaseLabel: '规培最后一周',
    nextRoleLabel: '正式医师',
    shiftPolicy: {
      dayNightParity: 'equal',
      anchorDepartmentId: 'emergency',
    },
  },
  stages: [
    {
      id: 'early-residency-supervised',
      label: '初期规培 · 受监督（前史/对照）',
      order: 0,
      authorizationMode: 'supervised-training',
      summary: '仅作前史与授权口径对照的受监督阶段，不是当前主角状态，也不安排进当前轨道。',
    },
    {
      id: 'final-week',
      label: '规培最后一周 · 一线授权范围内（当前）',
      order: 1,
      authorizationMode: 'first-line-authorized',
      summary:
        '即将转为正式医师；没有普遍性的带教监督，可在授权范围内承担一线工作，超出范围仍须请示、会诊或上级审核。',
    },
  ],
  departments: [
    {
      id: 'emergency',
      label: '急诊科',
      kind: 'emergency',
      summary: '本占位轨道的主轴科室：以急诊一线白班、夜班与交接班串联其他科室轮换。',
    },
    {
      id: 'cardiology',
      label: '心血管内科',
      kind: 'internal-medicine',
      summary: '占位轮转科室，提供白班与夜班各一个合成班次。',
    },
    {
      id: 'neurology',
      label: '神经内科',
      kind: 'neurology',
      summary: '占位轮转科室，提供白班与夜班各一个合成班次。',
    },
    {
      id: 'pediatrics',
      label: '儿科',
      kind: 'pediatrics',
      summary: '占位轮转科室，以门诊跟诊与教学查房作合成对照。',
    },
    {
      id: 'diagnostics',
      label: '检验影像平台',
      kind: 'diagnostics',
      summary: '占位轮转平台，以日间与夜间回传窗口作为合成班次。',
    },
    {
      id: 'surgery',
      label: '普通外科',
      kind: 'surgery',
      summary: '占位轮转科室，以门诊跟诊作为合成班次。',
    },
  ],
  shiftTemplates: [
    {
      id: 'er-day',
      label: '急诊一线白班（占位）',
      kind: 'day',
      departmentId: 'emergency',
      durationMinutes: 720,
      activities: ['patient-care', 'procedures', 'documentation'],
      summary: '主轴白班，与急诊夜班同等正式。',
    },
    {
      id: 'er-night',
      label: '急诊一线夜班（占位）',
      kind: 'night',
      departmentId: 'emergency',
      durationMinutes: 720,
      activities: ['patient-care', 'procedures', 'handover'],
      summary: '主轴夜班，与急诊白班同等正式。',
    },
    {
      id: 'er-handover',
      label: '急诊交接班（占位）',
      kind: 'handover',
      departmentId: 'emergency',
      durationMinutes: 30,
      activities: ['handover', 'documentation'],
      summary: '连接急诊白夜班与其他科室轮换的合成交接。',
    },
    {
      id: 'cardiology-day',
      label: '心内科一线白班（占位）',
      kind: 'day',
      departmentId: 'cardiology',
      durationMinutes: 480,
      activities: ['patient-care', 'rounds', 'documentation'],
    },
    {
      id: 'cardiology-night',
      label: '心内科一线夜班（占位）',
      kind: 'night',
      departmentId: 'cardiology',
      durationMinutes: 720,
      activities: ['patient-care', 'documentation', 'handover'],
    },
    {
      id: 'neurology-day',
      label: '神内一线白班（占位）',
      kind: 'day',
      departmentId: 'neurology',
      durationMinutes: 480,
      activities: ['patient-care', 'rounds', 'documentation'],
    },
    {
      id: 'neurology-night',
      label: '神内一线夜班（占位）',
      kind: 'night',
      departmentId: 'neurology',
      durationMinutes: 720,
      activities: ['patient-care', 'documentation', 'handover'],
    },
    {
      id: 'pediatric-clinic',
      label: '儿科门诊跟诊（占位）',
      kind: 'outpatient',
      departmentId: 'pediatrics',
      durationMinutes: 240,
      activities: ['clinic', 'consultation', 'documentation'],
    },
    {
      id: 'pediatric-teaching',
      label: '儿科教学查房（占位）',
      kind: 'teaching',
      departmentId: 'pediatrics',
      durationMinutes: 90,
      activities: ['teaching', 'rounds'],
    },
    {
      id: 'diagnostics-day',
      label: '检验影像日间窗口（占位）',
      kind: 'day',
      departmentId: 'diagnostics',
      durationMinutes: 480,
      activities: ['patient-care', 'consultation', 'documentation'],
    },
    {
      id: 'diagnostics-night',
      label: '检验影像夜间窗口（占位）',
      kind: 'night',
      departmentId: 'diagnostics',
      durationMinutes: 600,
      activities: ['patient-care', 'documentation', 'handover'],
    },
    {
      id: 'surgery-clinic',
      label: '普外科门诊跟诊（占位）',
      kind: 'outpatient',
      departmentId: 'surgery',
      durationMinutes: 240,
      activities: ['clinic', 'consultation', 'documentation'],
    },
  ],
  rotations: [
    {
      id: 'rot-emergency',
      label: '急诊科一线轮转（主轴，占位）',
      stageId: 'final-week',
      departmentId: 'emergency',
      shiftTemplateIds: ['er-day', 'er-night', 'er-handover'],
    },
    {
      id: 'rot-cardiology',
      label: '心血管内科轮转（占位）',
      stageId: 'final-week',
      departmentId: 'cardiology',
      shiftTemplateIds: ['cardiology-day', 'cardiology-night'],
    },
    {
      id: 'rot-neurology',
      label: '神经内科轮转（占位）',
      stageId: 'final-week',
      departmentId: 'neurology',
      shiftTemplateIds: ['neurology-day', 'neurology-night'],
    },
    {
      id: 'rot-pediatrics',
      label: '儿科轮转（占位）',
      stageId: 'final-week',
      departmentId: 'pediatrics',
      shiftTemplateIds: ['pediatric-clinic', 'pediatric-teaching'],
    },
    {
      id: 'rot-diagnostics',
      label: '检验影像平台轮转（占位）',
      stageId: 'final-week',
      departmentId: 'diagnostics',
      shiftTemplateIds: ['diagnostics-day', 'diagnostics-night'],
    },
    {
      id: 'rot-surgery',
      label: '普通外科轮转（占位）',
      stageId: 'final-week',
      departmentId: 'surgery',
      shiftTemplateIds: ['surgery-clinic'],
    },
  ],
  track: [
    { rotationId: 'rot-emergency', repetitions: 2 },
    { rotationId: 'rot-cardiology', repetitions: 1 },
    { rotationId: 'rot-neurology', repetitions: 1 },
    { rotationId: 'rot-pediatrics', repetitions: 1 },
    { rotationId: 'rot-diagnostics', repetitions: 1 },
    { rotationId: 'rot-surgery', repetitions: 2 },
  ],
};
