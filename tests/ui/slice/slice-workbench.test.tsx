import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  SlicePrototype,
  SliceWorkbench,
  buildSliceFixture,
} from '../../../src/ui/slice';
import { countOf, textOf } from './renderHelpers';

describe('A · SliceWorkbench 工作台 / HUD 外壳', () => {
  it('夜班急诊：身份、班次、双授权状态、逻辑时钟与待办摘要均来自 props', () => {
    const fixture = buildSliceFixture('night');
    const html = renderToStaticMarkup(
      <SliceWorkbench
        identity={fixture.identity}
        shift={fixture.shift}
        authorization={fixture.authorization}
        clock={fixture.clock}
        todos={fixture.todos}
        devNotice={fixture.devNotice}
        reopenSlot={<button type="button">再次查看病例科普与复盘</button>}
      >
        <p>主区占位内容</p>
      </SliceWorkbench>,
    );
    const text = textOf(html);

    expect(html).toContain('data-shift-kind="night"');
    expect(html).toContain('data-anchor-department="true"');
    expect(html).toContain('data-authorization-scope="in-scope"');
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuemax="720"');
    expect(html).toContain('aria-valuenow="160"');
    expect(html).toContain('aria-valuetext="已进行 T+02:40，班次总逻辑时长 720 分钟"');

    for (const piece of [
      '规培医生',
      '规培最后一周',
      '即将转正 · 正式医师',
      '急诊科',
      '急诊主轴',
      '急诊一线夜班（占位）',
      '夜班',
      '当前：授权内一线',
      '需请示审签',
      '白班与夜班同为正式班次，权重与叙事机会同等。',
      'T+02:40',
      '逻辑时长 720 分钟',
      '下一次夜间复评（占位）：T+02:55（还有 15 分钟）',
      '3 项未完成',
      '未完成 3 / 4',
      '等待回传 1',
      '已完成 1',
      '核对占位回传 A-01',
      '等待占位平台回传',
      '补全交班占位记录',
      '开发占位 · 未审校 · 非医学建议',
      '主区占位内容',
      '再次查看病例科普与复盘',
    ]) {
      expect(text, `应展示「${piece}」`).toContain(piece);
    }

    expect(countOf(html, 'data-todo-status="open"')).toBe(2);
    expect(countOf(html, 'data-todo-status="waiting"')).toBe(1);
    expect(countOf(html, 'data-todo-status="done"')).toBe(1);
    expect(countOf(html, 'data-active="true"')).toBe(1);
    expect(html).toContain('data-active="true" data-scope="in-scope"');
    expect(html).toContain('data-active="false" data-scope="needs-escalation"');
    expect(html).toContain('slice-shift-badge slice-shift-badge--night');
  });

  it('白班轮转：与夜班使用同一外壳，显示白班与轮转科室信息', () => {
    const fixture = buildSliceFixture('day');
    const html = renderToStaticMarkup(
      <SliceWorkbench
        identity={fixture.identity}
        shift={fixture.shift}
        authorization={fixture.authorization}
        clock={fixture.clock}
        todos={fixture.todos}
      >
        <p>白班主区</p>
      </SliceWorkbench>,
    );
    const text = textOf(html);

    expect(html).toContain('data-shift-kind="day"');
    expect(html).toContain('data-anchor-department="false"');
    expect(html).toContain('slice-shift-badge slice-shift-badge--day');
    for (const piece of [
      '心血管内科',
      '轮转科室（占位）',
      '白班',
      '心内科一线白班（占位）',
      'T+03:25',
      '逻辑时长 480 分钟',
      '下一次日间复评（占位）：T+03:45（还有 20 分钟）',
      '核对占位随访记录 A-01',
      '白班主区',
    ]) {
      expect(text, `应展示「${piece}」`).toContain(piece);
    }
    expect(html).toContain('aria-valuetext="已进行 T+03:25，班次总逻辑时长 480 分钟"');
    expect(html).not.toContain('data-slice-action="reopen"');
    expect(html).not.toContain('slice-hud__slot');
  });
});

describe('A+B · SlicePrototype 遭遇初始态与选项对 HUD 的联动（SSR）', () => {
  it('初始遭遇：未选择、只有禁用项被禁用、无反馈与结束入口', () => {
    const html = renderToStaticMarkup(<SlicePrototype />);
    const text = textOf(html);

    expect(html).toContain('slice-shell slice-prototype');
    expect(html).not.toContain('data-selected-option=');
    expect(html).toContain('data-locked="false"');
    expect(countOf(html, 'data-option-id=')).toBe(5);
    expect(countOf(html, ' disabled=""')).toBe(1);
    expect(html).toContain('data-has-feedback="false"');
    expect(html).toContain('选择后将在此显示反馈；当前尚未做出选择。');
    expect(html).not.toContain('data-slice-handoff="true"');
    expect(html).not.toContain('data-slice-action="finish-case"');
    expect(html).not.toContain('data-slice-action="reopen"');
    expect(html).not.toContain('slice-debrief');

    // 禁用项同时具备禁用状态、可读理由和 aria-describedby 关联。
    const optionMatch = html.match(/<button[^>]*data-option-id="reassess"[^>]*>/);
    expect(optionMatch?.[0]).toContain(' disabled=""');
    const describedBy = optionMatch?.[0].match(/aria-describedby="([^"]+)"/)?.[1];
    expect(describedBy).toBeTruthy();
    expect(html).toContain(`id="${describedBy}"`);
    expect(html).toContain('data-option-reason="reassess"');
    expect(text).toContain('禁用理由：逻辑时钟未到复评时点：还差 15 分钟（占位原因，接入后由引擎计算）。');
    expect(text).toContain('1 条更新需复评');
    expect(text).toContain('占位患者 · 合成代号 A-01');
    expect(text).toContain('「占位主诉 A：合成不适描述，持续时长以夹具为准。此句仅用于排版，不是真实症状或诊断。」');
  });

  it('预选请示审签：授权切到需请示审签，新增待回传待办，展示反馈与结束入口', () => {
    const html = renderToStaticMarkup(<SlicePrototype initialSelectedOptionId="escalation" />);
    const text = textOf(html);

    expect(html).toContain('data-selected-option="escalation"');
    expect(html).toContain('data-locked="true"');
    expect(html).toContain('data-authorization-scope="needs-escalation"');
    expect(html).toContain('data-current-scope="needs-escalation"');
    expect(html).toContain('data-active="true" data-scope="needs-escalation"');
    expect(html).toContain('data-active="false" data-scope="in-scope"');
    expect(countOf(html, ' disabled=""')).toBe(5);
    expect(countOf(html, 'data-option-id=')).toBe(5);
    expect(html).toContain('data-has-feedback="true"');
    expect(html).toContain('data-slice-handoff="true"');
    expect(html).toContain('data-slice-action="finish-case"');
    expect(html).not.toContain('data-slice-action="reopen"');

    for (const piece of [
      '当前：需请示审签',
      '待回传 1',
      '等待上级审签回传（占位）',
      '上级审签 · 占位',
      '已升级',
      '未完成 4 / 5',
      '4 项未完成',
      '等待回传 2',
      '已完成 1',
      '已发起：请示与审签（占位）',
      '需请示审签 · 等待回传',
      '结束本例，查看科普复盘',
    ]) {
      expect(text, `应展示「${piece}」`).toContain(piece);
    }
    expect(countOf(html, 'data-todo-status="waiting"')).toBe(2);
    expect(countOf(html, 'data-todo-status="done"')).toBe(1);
    // 已选项虽被锁定，仍保留选中样式与 aria-pressed，而不是变成普通禁用项。
    expect(html).toContain('slice-option slice-option--selected');
    expect(html).toContain('data-selected="true"');
    expect(html).toContain('aria-pressed="true"');
  });

  it('预选会诊：保留授权内一线，同时加入等待会诊回传的待办', () => {
    const html = renderToStaticMarkup(<SlicePrototype initialSelectedOptionId="consult" />);
    const text = textOf(html);

    expect(html).toContain('data-authorization-scope="in-scope"');
    expect(html).toContain('data-selected-option="consult"');
    expect(text).toContain('当前：授权内一线');
    expect(text).toContain('待回传 1');
    expect(text).toContain('会诊 · 占位');
    expect(text).toContain('等待会诊回传（占位）');
    expect(text).toContain('已提交：占位会诊请求');
    expect(text).toContain('未完成 4 / 5');
    expect(text).toContain('等待回传 2');
    expect(html).toContain('data-slice-handoff="true"');
  });

  it.each([
    {
      id: 'first-line',
      feedback: '已记录：一线占位处置',
      status: '授权内一线 · 已记录',
      pending: '未完成 2 / 4',
      extra: '记录一线占位处置',
    },
    {
      id: 'todo',
      feedback: '已记录：稍后复评（占位）',
      status: '已记入待办',
      pending: '未完成 4 / 5',
      extra: '稍后复评占位记录（T+02:55）',
    },
  ])('预选 $id：展示对应反馈并同步待办摘要', ({ id, feedback, status, pending, extra }) => {
    const html = renderToStaticMarkup(<SlicePrototype initialSelectedOptionId={id} />);
    const text = textOf(html);

    expect(html).toContain(`data-selected-option="${id}"`);
    expect(html).toContain('data-authorization-scope="in-scope"');
    expect(html).toContain('data-has-feedback="true"');
    expect(text).toContain(feedback);
    expect(text).toContain(status);
    expect(text).toContain(pending);
    expect(text).toContain(extra);
    expect(html).toContain('data-slice-handoff="true"');
  });

  it('预选一线：对应待办标记完成，未完成数减少', () => {
    const html = renderToStaticMarkup(<SlicePrototype initialSelectedOptionId="first-line" />);
    expect(countOf(html, 'data-todo-status="done"')).toBe(2);
    expect(textOf(html)).toContain('已完成 2');
  });

  it('已关闭初始态：展示小结与 HUD 再次查看入口，不再展示首次提示', () => {
    const html = renderToStaticMarkup(<SlicePrototype initialPhase="closed" />);
    const text = textOf(html);

    expect(html).toContain('data-slice-phase="closed"');
    expect(html).toContain('data-review-outcome="skipped"');
    expect(html).not.toContain('slice-debrief');
    expect(html).toContain('data-slice-action="reopen"');
    expect(html).toContain('data-slice-action="reopen-inline"');
    expect(html).toContain('data-slice-action="restart-demo"');
    expect(html).toContain('slice-reopen');
    expect(text).toContain('本例处置已结算（占位）');
    expect(text).toContain('已跳过科普');
    expect(text).toContain('再次查看科普复盘');
    expect(text).toContain('再次查看病例科普与复盘');
    expect(text).toContain('重新开始演示');
  });
});
