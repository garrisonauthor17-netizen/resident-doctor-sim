import { describe, expect, it } from 'vitest';
import {
  SLICE_EDUCATION_FIELDS,
  SLICE_REVIEW_PRESENTATION,
  buildSliceFixture,
  formatSliceLogicalMinute,
  formatSliceRemainingMinute,
  sliceAuthorizationActiveScope,
  sliceAuthorizationLabel,
  sliceShiftKindLabel,
  summarizeSliceTodos,
} from '../../../src/ui/slice';
import {
  canSelectSliceOption,
  createSlicePrototypeState,
  slicePrototypeReducer,
} from '../../../src/ui/slice/slicePrototypeState';

describe('切片夹具与展示映射', () => {
  it('白班与夜班夹具具备同等完整的结构', () => {
    const night = buildSliceFixture('night');
    const day = buildSliceFixture('day');

    expect(Object.keys(night).sort()).toEqual(Object.keys(day).sort());
    expect(night.options).toHaveLength(5);
    expect(day.options).toHaveLength(5);
    expect(night.education.review_status).toBe('placeholder');
    expect(day.education.review_status).toBe('placeholder');
    expect(SLICE_REVIEW_PRESENTATION[night.education.review_status]?.label).toBe('开发占位');
    expect(night.devNotice).toContain('未审校');
    expect(night.devNotice).toContain('非医学建议');

    // 两班都保留完整的一线/审签/会诊/待办/不可用复评状态，仅内容与逻辑时钟不同。
    expect(night.options.map((option) => option.kind)).toEqual(day.options.map((option) => option.kind));
    expect(night.options.filter((option) => option.disabled).map((option) => option.id)).toEqual(['reassess']);
    expect(day.options.filter((option) => option.disabled).map((option) => option.id)).toEqual(['reassess']);
    expect(night.clock.elapsedMinutes).not.toBe(day.clock.elapsedMinutes);
    expect(night.shift.shiftKind).toBe('night');
    expect(day.shift.shiftKind).toBe('day');
    expect(night.shift.isAnchorDepartment).toBe(true);
    expect(day.shift.isAnchorDepartment).toBe(false);
  });

  it('八字段栏目完整且顺序固定', () => {
    expect(SLICE_EDUCATION_FIELDS.map((field) => field.id)).toEqual([
      'diagnosis_plain',
      'red_flags',
      'pitfalls',
      'reasoning',
      'seek_care_now',
      'curiosities',
      'source_refs',
      'scope_disclaimer',
    ]);
    expect(SLICE_EDUCATION_FIELDS.map((field) => field.label)).toEqual([
      '通俗解读',
      '需要留意的信号',
      '常见误区',
      '复盘思路',
      '何时应及时求助',
      '延伸一点 · 冷知识',
      '参考来源',
      '适用范围与边界',
    ]);
  });

  it('逻辑时钟、标签与待办汇总采用纯函数计算', () => {
    expect(formatSliceLogicalMinute(160)).toBe('T+02:40');
    expect(formatSliceLogicalMinute(0)).toBe('T+00:00');
    expect(formatSliceLogicalMinute(59.6)).toBe('T+01:00');
    expect(formatSliceLogicalMinute(Number.NaN)).toBe('T+00:00');
    expect(formatSliceLogicalMinute(-20)).toBe('T+00:00');
    expect(formatSliceRemainingMinute(15)).toBe('15 分钟');
    expect(formatSliceRemainingMinute(-3)).toBe('0 分钟');

    const night = buildSliceFixture('night');
    expect(sliceShiftKindLabel(night.shift)).toBe('夜班');
    expect(sliceShiftKindLabel({ ...night.shift, shiftKind: 'day', shiftKindLabel: undefined })).toBe('白班');
    expect(sliceShiftKindLabel({ ...night.shift, shiftKind: 'handover', shiftKindLabel: undefined })).toBe('交接班');
    expect(sliceAuthorizationLabel(night.authorization)).toBe('授权内一线');
    expect(sliceAuthorizationLabel({ scope: 'needs-escalation' })).toBe('需请示审签');
    expect(sliceAuthorizationLabel({ scope: 'pending-review' })).toBe('审签回传中');
    expect(sliceAuthorizationActiveScope('in-scope')).toBe('in-scope');
    expect(sliceAuthorizationActiveScope('needs-escalation')).toBe('needs-escalation');
    expect(sliceAuthorizationActiveScope('pending-review')).toBe('needs-escalation');

    expect(summarizeSliceTodos(night.todos)).toEqual({ total: 4, done: 1, pending: 3, waiting: 1, overdue: 0 });
    expect(summarizeSliceTodos([])).toEqual({ total: 0, done: 0, pending: 0, waiting: 0, overdue: 0 });
    expect(
      summarizeSliceTodos([
        { id: 'a', label: 'A', status: 'overdue' },
        { id: 'b', label: 'B', status: 'in-progress' },
        { id: 'c', label: 'C', status: 'done' },
      ]),
    ).toEqual({ total: 3, done: 1, pending: 2, waiting: 0, overdue: 1 });
  });
});

describe('可选项准入与原型状态机', () => {
  const fixture = buildSliceFixture('night');
  const [firstLine, , , , reassess] = fixture.options;
  if (!firstLine || !reassess) throw new Error('夹具缺少选项');

  it('禁用项或已记录选择后不得再次选择', () => {
    expect(canSelectSliceOption(firstLine, null)).toBe(true);
    expect(canSelectSliceOption(reassess, null)).toBe(false);
    expect(canSelectSliceOption(firstLine, 'first-line')).toBe(false);
    expect(reassess.disabled).toBe(true);
    expect(reassess.disabledReason).toContain('逻辑时钟未到复评时点');
  });

  it('初始状态：遭遇未选，复盘/小结默认带入首个可用项，已关闭视为已看过提示', () => {
    expect(createSlicePrototypeState('encounter', undefined, 'first-line')).toEqual({
      phase: 'encounter',
      selectedId: null,
      introSeen: false,
      reviewOutcome: 'none',
    });
    expect(createSlicePrototypeState('debrief', undefined, 'first-line')).toEqual({
      phase: 'debrief',
      selectedId: 'first-line',
      introSeen: false,
      reviewOutcome: 'none',
    });
    expect(createSlicePrototypeState('closed', null, 'first-line')).toEqual({
      phase: 'closed',
      selectedId: 'first-line',
      introSeen: true,
      reviewOutcome: 'skipped',
    });
    expect(createSlicePrototypeState('encounter', 'consult', 'first-line').selectedId).toBe('consult');
  });

  it('遭遇阶段：选择一次并锁定，未选择时不能直接进入复盘', () => {
    let state = createSlicePrototypeState('encounter', undefined, 'first-line');
    const unselected = slicePrototypeReducer(state, { type: 'finish-case' });
    expect(unselected).toBe(state);

    state = slicePrototypeReducer(state, { type: 'select', optionId: 'escalation' });
    expect(state.selectedId).toBe('escalation');
    // 再次选择（包括另一个合法选项）被忽略，对应组件的 locked 行为。
    const again = slicePrototypeReducer(state, { type: 'select', optionId: 'consult' });
    expect(again).toBe(state);

    state = slicePrototypeReducer(state, { type: 'finish-case' });
    expect(state).toMatchObject({ phase: 'debrief', selectedId: 'escalation', introSeen: false });
  });

  it('科普复盘：跳过与收起都进入小结，并记下首次提示已出现', () => {
    let state = createSlicePrototypeState('debrief', 'first-line', 'first-line');
    state = slicePrototypeReducer(state, { type: 'skip' });
    expect(state).toEqual({ phase: 'closed', selectedId: 'first-line', introSeen: true, reviewOutcome: 'skipped' });

    let collapsed = createSlicePrototypeState('debrief', 'consult', 'first-line');
    collapsed = slicePrototypeReducer(collapsed, { type: 'collapse' });
    expect(collapsed).toMatchObject({ phase: 'closed', introSeen: true, reviewOutcome: 'collapsed' });

    // 非复盘阶段收到 skip/collapse 不改变状态。
    expect(slicePrototypeReducer(state, { type: 'skip' })).toBe(state);
    expect(slicePrototypeReducer(state, { type: 'collapse' })).toBe(state);
  });

  it('再次查看：回到复盘且不再显示首次提示；重开后可再次跳过', () => {
    let state = createSlicePrototypeState('encounter', undefined, 'first-line');
    state = slicePrototypeReducer(state, { type: 'select', optionId: 'todo' });
    state = slicePrototypeReducer(state, { type: 'finish-case' });
    state = slicePrototypeReducer(state, { type: 'skip' });
    expect(state.introSeen).toBe(true);
    expect(state.phase).toBe('closed');

    state = slicePrototypeReducer(state, { type: 'reopen' });
    expect(state).toMatchObject({ phase: 'debrief', introSeen: true, selectedId: 'todo' });
    // 已在小结阶段，reopen 不再重复生效；复盘阶段 reopen 也被忽略。
    expect(slicePrototypeReducer(state, { type: 'reopen' })).toBe(state);

    state = slicePrototypeReducer(state, { type: 'skip' });
    expect(state).toMatchObject({ phase: 'closed', introSeen: true, reviewOutcome: 'skipped' });
  });

  it('首次提示只确认一次，之后不是重复提示', () => {
    let state = createSlicePrototypeState('debrief', 'first-line', 'first-line');
    expect(state.introSeen).toBe(false);
    state = slicePrototypeReducer(state, { type: 'dismiss-intro' });
    expect(state.introSeen).toBe(true);
    expect(slicePrototypeReducer(state, { type: 'dismiss-intro' })).toBe(state);
    state = slicePrototypeReducer(state, { type: 'skip' });
    state = slicePrototypeReducer(state, { type: 'reopen' });
    expect(state.introSeen).toBe(true);
  });

  it('重新开始演示会回到未选择、未看提示的初始遭遇', () => {
    let state = createSlicePrototypeState('encounter', undefined, 'first-line');
    state = slicePrototypeReducer(state, { type: 'select', optionId: 'first-line' });
    state = slicePrototypeReducer(state, { type: 'finish-case' });
    state = slicePrototypeReducer(state, { type: 'collapse' });
    state = slicePrototypeReducer(state, { type: 'reset' });
    expect(state).toEqual({ phase: 'encounter', selectedId: null, introSeen: false, reviewOutcome: 'none' });

    // 遭遇阶段不允许直接跳过/收起/重开。
    expect(slicePrototypeReducer(state, { type: 'skip' })).toBe(state);
    expect(slicePrototypeReducer(state, { type: 'collapse' })).toBe(state);
    expect(slicePrototypeReducer(state, { type: 'reopen' })).toBe(state);
  });
});
