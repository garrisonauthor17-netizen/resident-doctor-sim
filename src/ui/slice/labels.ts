import type {
  SliceAuthorizationScope,
  SliceAuthorizationState,
  SliceCaseOptionKind,
  SliceShiftContext,
  SliceShiftKind,
  SliceTodoItem,
  SliceTodoStatus,
} from './types';

export const SLICE_SHIFT_KIND_LABELS: Record<SliceShiftKind, string> = {
  day: '白班',
  night: '夜班',
  handover: '交接班',
  other: '班次',
};

export function sliceShiftKindLabel(shift: SliceShiftContext): string {
  return shift.shiftKindLabel ?? SLICE_SHIFT_KIND_LABELS[shift.shiftKind];
}

export const SLICE_AUTHORIZATION_LABELS: Record<SliceAuthorizationScope, string> = {
  'in-scope': '授权内一线',
  'needs-escalation': '需请示审签',
  'pending-review': '审签回传中',
};

export const SLICE_AUTHORIZATION_LEGEND: readonly { scope: 'in-scope' | 'needs-escalation'; label: string }[] = [
  { scope: 'in-scope', label: '授权内一线' },
  { scope: 'needs-escalation', label: '需请示审签' },
];

export function sliceAuthorizationLabel(authorization: SliceAuthorizationState): string {
  return authorization.label ?? SLICE_AUTHORIZATION_LABELS[authorization.scope];
}

/** 当前授权状态对应高亮的图例项：pending-review 归入“需请示审签”一侧。 */
export function sliceAuthorizationActiveScope(
  scope: SliceAuthorizationScope,
): 'in-scope' | 'needs-escalation' {
  return scope === 'in-scope' ? 'in-scope' : 'needs-escalation';
}

export const SLICE_OPTION_KIND_LABELS: Record<SliceCaseOptionKind, string> = {
  'first-line': '授权内一线',
  escalation: '请示审签',
  consult: '会诊',
  todo: '待办',
  reassess: '复评',
  other: '其他',
};

export const SLICE_TODO_STATUS_LABELS: Record<SliceTodoStatus, string> = {
  open: '待处理',
  'in-progress': '处理中',
  waiting: '等待回传',
  done: '已完成',
  overdue: '已超时',
};

export const SLICE_INFO_TONE_LABELS: Record<'key' | 'context' | 'pending', string> = {
  key: '关键',
  context: '背景',
  pending: '待核实',
};

export function formatSliceLogicalMinute(totalMinutes: number): string {
  const safe = Number.isFinite(totalMinutes) ? Math.max(0, Math.round(totalMinutes)) : 0;
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  return `T+${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function formatSliceRemainingMinute(minutes: number): string {
  const safe = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0;
  return `${safe} 分钟`;
}

export interface SliceTodoSummary {
  total: number;
  done: number;
  pending: number;
  waiting: number;
  overdue: number;
}

export function summarizeSliceTodos(todos: readonly SliceTodoItem[]): SliceTodoSummary {
  let done = 0;
  let waiting = 0;
  let overdue = 0;
  for (const todo of todos) {
    if (todo.status === 'done') done += 1;
    if (todo.status === 'waiting') waiting += 1;
    if (todo.status === 'overdue') overdue += 1;
  }
  return {
    total: todos.length,
    done,
    pending: todos.length - done,
    waiting,
    overdue,
  };
}
