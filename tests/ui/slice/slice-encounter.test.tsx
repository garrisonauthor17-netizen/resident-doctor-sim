import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SliceCaseEncounter, type SliceCaseEncounterProps } from '../../../src/ui/slice';
import { countOf, textOf } from './renderHelpers';

const noop = vi.fn();

function makeProps(overrides: Partial<SliceCaseEncounterProps> = {}): SliceCaseEncounterProps {
  return {
    caseTitle: '单元测试占位遭遇 H-09',
    encounterLabel: 'ENCOUNTER TEST · PLACEHOLDER',
    phaseLabel: '接诊占位',
    patient: {
      displayName: '合成患者 · 测试代号 H-09',
      ageLabel: '成人（测试占位）',
      sexLabel: '未指定（测试占位）',
      visitId: 'TEST-0009',
      locationLabel: '测试诊室 09',
      triageLabel: '分诊测试占位',
      tags: ['合成病例', '仅测试'],
    },
    chiefComplaint: '【测试占位】主诉文本由父层注入，不含真实症状。',
    infoItems: [
      { id: 'k', label: '关键条目', value: '【测试占位】关键信息 K', tone: 'key' },
      { id: 'p', label: '待核实条目', value: '【测试占位】待核实信息 P', tone: 'pending' },
      { id: 'c', label: '背景条目', value: '【测试占位】背景信息 C', tone: 'context' },
    ],
    updates: [
      {
        id: 'u1',
        timeLabel: 'T+00:10',
        title: '【测试占位】新到信息 U1',
        text: '【测试占位】需要复评的更新文本。',
        isNew: true,
        requiresReassessment: true,
      },
      {
        id: 'u2',
        timeLabel: 'T+00:25',
        title: '【测试占位】后续提醒 U2',
        text: '【测试占位】尚未到达的提醒。',
        isNew: false,
        requiresReassessment: false,
      },
    ],
    prompt: '【测试占位】请选择下一步（仅用于界面测试）。',
    options: [
      {
        id: 'one',
        kind: 'first-line',
        label: '【测试占位】一线选项',
        description: '【测试占位】一线选项说明',
        feedback: {
          optionId: 'one',
          title: '【测试占位】已记录一线选项',
          body: '【测试占位】一线反馈正文。',
          statusLabel: '【测试占位】已记录',
          tags: ['【测试占位】标签甲'],
          nextHint: '【测试占位】下一步提示。',
        },
      },
      {
        id: 'two',
        kind: 'consult',
        label: '【测试占位】会诊选项',
        description: '【测试占位】会诊选项说明',
        feedback: {
          optionId: 'two',
          title: '【测试占位】已记录会诊选项',
          body: '【测试占位】会诊反馈正文。',
          statusLabel: '【测试占位】等待回传',
        },
      },
      {
        id: 'off',
        kind: 'reassess',
        label: '【测试占位】不可选选项',
        description: '【测试占位】不可选说明',
        disabled: true,
        disabledReason: '【测试占位】尚未到达复评时点。',
      },
      {
        id: 'nofeedback',
        kind: 'other',
        label: '【测试占位】无反馈选项',
        description: '【测试占位】用于验证兜底反馈。',
      },
    ],
    footerNote: '【测试占位】页脚说明。',
    onSelect: noop,
    ...overrides,
  };
}

describe('B · SliceCaseEncounter 病例遭遇视图（SSR 渲染与 props 契约）', () => {
  it('未选择：渲染患者概要、主诉、关键信息、更新提示与所有选项，仅禁用项带禁用理由', () => {
    const html = renderToStaticMarkup(<SliceCaseEncounter {...makeProps()} />);
    const text = textOf(html);

    expect(html).toContain('data-locked="false"');
    expect(html).not.toContain('data-selected-option=');
    expect(countOf(html, 'data-option-id=')).toBe(4);
    expect(countOf(html, ' disabled=""')).toBe(1);
    expect(countOf(html, 'data-info-tone=')).toBe(3);
    expect(html).toContain('data-info-tone="key"');
    expect(html).toContain('data-info-tone="pending"');
    expect(html).toContain('data-info-tone="context"');
    expect(html).toContain('data-requires-reassessment="true"');
    expect(html).toContain('data-requires-reassessment="false"');
    expect(html).toContain('data-update-new="true"');
    expect(html).toContain('data-has-feedback="false"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-atomic="true"');
    expect(html).toContain('class="slice-feedback"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('aria-label="选择反馈"');
    expect(html).toContain('slice-options__hint');
    expect(html).toContain('Tab 进入选项，方向键 ↑ ↓ 在可用选项间移动，Enter 或空格选择。');
    expect(countOf(html, 'aria-pressed="false"')).toBe(4);
    expect(html).not.toContain('aria-pressed="true"');

    for (const piece of [
      '单元测试占位遭遇 H-09',
      'ENCOUNTER TEST · PLACEHOLDER',
      '接诊占位',
      '患者概要 · SYNTHETIC PATIENT',
      '合成患者 · 测试代号 H-09',
      '年龄 / 阶段',
      '成人（测试占位）',
      '性别',
      '未指定（测试占位）',
      '就诊号',
      'TEST-0009',
      '当前地点',
      '测试诊室 09',
      '分诊记录',
      '分诊测试占位',
      '合成病例',
      '仅测试',
      '主诉',
      '【测试占位】主诉文本由父层注入，不含真实症状。',
      '关键信息',
      '关键条目',
      '【测试占位】关键信息 K',
      '待核实条目',
      '【测试占位】待核实信息 P',
      '背景条目',
      '【测试占位】背景信息 C',
      '信息更新与复评',
      '1 条更新需复评',
      'T+00:10',
      '【测试占位】新到信息 U1',
      '【测试占位】需要复评的更新文本。',
      '新信息',
      '需复评',
      'T+00:25',
      '【测试占位】后续提醒 U2',
      '你的决定',
      '【测试占位】请选择下一步（仅用于界面测试）。',
      '【测试占位】一线选项',
      '【测试占位】一线选项说明',
      '【测试占位】会诊选项',
      '【测试占位】不可选选项',
      '【测试占位】无反馈选项',
      '授权内一线',
      '会诊',
      '复评',
      '不可选',
      '禁用理由：【测试占位】尚未到达复评时点。',
      '【测试占位】页脚说明。',
      '选择后将在此显示反馈；当前尚未做出选择。',
    ]) {
      expect(text, `应展示「${piece}」`).toContain(piece);
    }

    const disabledButton = html.match(/<button[^>]*data-option-id="off"[^>]*>/)?.[0];
    expect(disabledButton).toContain(' disabled=""');
    expect(disabledButton).toContain('data-kind="reassess"');
    const reasonId = disabledButton?.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(reasonId).toBeTruthy();
    expect(html).toContain(`id="${reasonId}"`);
    expect(html).toContain('data-option-reason="off"');

    // 可用按钮必须没有 disabled，且不挂禁用理由。
    for (const enabledId of ['one', 'two', 'nofeedback']) {
      const button = html.match(new RegExp(`<button[^>]*data-option-id="${enabledId}"[^>]*>`))?.[0];
      expect(button, `${enabledId} 应渲染为按钮`).toBeTruthy();
      expect(button).not.toContain('disabled');
      expect(button).not.toContain('aria-describedby');
      expect(html).not.toContain(`data-option-reason="${enabledId}"`);
    }
  });

  it('受控已选 first-line：选中项保留选中语义，其余被锁定并解释原因，反馈区展示注入内容', () => {
    const html = renderToStaticMarkup(
      <SliceCaseEncounter
        {...makeProps()}
        selectedOptionId="one"
        locked
        lockedReason="【测试占位】本轮选择已记录。"
      />,
    );
    const text = textOf(html);

    expect(html).toContain('data-selected-option="one"');
    expect(html).toContain('data-locked="true"');
    expect(countOf(html, ' disabled=""')).toBe(4);
    expect(html).toContain('data-has-feedback="true"');
    expect(html).toContain('slice-feedback slice-feedback--first-line');
    expect(countOf(html, 'aria-pressed="true"')).toBe(1);
    expect(countOf(html, 'aria-pressed="false"')).toBe(3);
    expect(html).toContain('data-selected="true"');
    expect(html).toContain('slice-option slice-option--selected');

    const selectedButton = html.match(/<button[^>]*data-option-id="one"[^>]*>/)?.[0];
    expect(selectedButton).toContain('disabled=""');
    expect(selectedButton).toContain('aria-pressed="true"');
    expect(selectedButton).toContain('aria-describedby=');

    for (const piece of [
      '已记录的选择 · FEEDBACK',
      '【测试占位】一线选项',
      '【测试占位】已记录一线选项',
      '【测试占位】已记录',
      '【测试占位】一线反馈正文。',
      '【测试占位】标签甲',
      '【测试占位】下一步提示。',
      '已锁定：【测试占位】本轮选择已记录。',
    ]) {
      expect(text, `应展示「${piece}」`).toContain(piece);
    }

    // 未禁用的选项因 locked 被禁用，并给出“已锁定”原因；原始禁用项仍保留自己的禁用理由。
    const consultButton = html.match(/<button[^>]*data-option-id="two"[^>]*>/)?.[0];
    const consultReasonId = consultButton?.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(consultReasonId).toBeTruthy();
    expect(html).toContain(`id="${consultReasonId}"`);
    expect(html).toContain('data-option-reason="two"');
    expect(text).toContain('【测试占位】尚未到达复评时点。');
    expect(html).toContain('data-option-reason="off"');
  });

  it('选择后反馈优先使用父层 feedback；feedback=null 时即使已选也不展示选中项反馈', () => {
    const overridden = renderToStaticMarkup(
      <SliceCaseEncounter
        {...makeProps()}
        selectedOptionId="one"
        feedback={{
          optionId: 'one',
          title: '【测试占位】父层覆盖反馈标题',
          body: '【测试占位】父层覆盖反馈正文。',
          statusLabel: '【测试占位】父层状态',
        }}
      />,
    );
    const overriddenText = textOf(overridden);
    expect(overridden).toContain('data-has-feedback="true"');
    expect(overriddenText).toContain('【测试占位】父层覆盖反馈标题');
    expect(overriddenText).toContain('【测试占位】父层覆盖反馈正文。');
    expect(overriddenText).toContain('【测试占位】父层状态');
    expect(overriddenText).not.toContain('【测试占位】已记录一线选项');
    // 非锁定受控模式：选中项与其它可用项仍可点击（不自动附加 disabled）。
    expect(countOf(overridden, ' disabled=""')).toBe(1);

    const hidden = renderToStaticMarkup(
      <SliceCaseEncounter {...makeProps()} selectedOptionId="one" feedback={null} />,
    );
    expect(hidden).toContain('data-has-feedback="false"');
    expect(hidden).toContain('选择后将在此显示反馈；当前尚未做出选择。');
    expect(textOf(hidden)).not.toContain('【测试占位】一线反馈正文。');
  });

  it('选项未提供 feedback 时生成占位兜底反馈', () => {
    const html = renderToStaticMarkup(<SliceCaseEncounter {...makeProps()} selectedOptionId="nofeedback" />);
    const text = textOf(html);
    expect(html).toContain('data-has-feedback="true"');
    expect(html).toContain('slice-feedback slice-feedback--other');
    expect(text).toContain('已记录本轮选择（占位）');
    expect(text).toContain('占位反馈');
    expect(text).toContain('该选项未提供反馈文案；接入引擎后，由父层在 onSelect 中应用选择并回传结果。');
    expect(text).toContain('【测试占位】无反馈选项');
  });

  it('锁定但未选择：所有选项禁用，并显示 lockedReason；空信息/无更新时不渲染多余区域', () => {
    const html = renderToStaticMarkup(
      <SliceCaseEncounter
        {...makeProps({
          infoItems: [],
          updates: [],
          locked: true,
          lockedReason: '【测试占位】等待上层回传后解锁。',
          phaseLabel: undefined,
          encounterLabel: undefined,
        })}
      />,
    );
    const text = textOf(html);

    expect(countOf(html, ' disabled=""')).toBe(4);
    expect(html).toContain('data-locked="true"');
    expect(html).not.toContain('data-selected-option=');
    expect(html).toContain('data-has-feedback="false"');
    expect(text).toContain('暂无关键信息。');
    expect(html).not.toContain('data-requires-reassessment=');
    expect(text).not.toContain('信息更新与复评');
    expect(text).toContain('【测试占位】等待上层回传后解锁。');
    expect(html).not.toContain('slice-phase-pill');
    expect(text).not.toContain('接诊占位');
    expect(text).toContain('已锁定：【测试占位】等待上层回传后解锁。');
  });
});
