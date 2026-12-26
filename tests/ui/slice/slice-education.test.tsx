import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  SLICE_EDUCATION_FIELDS,
  SLICE_PLACEHOLDER_EDUCATION,
  SliceEducationDebrief,
  SlicePrototype,
  type SliceEducationContent,
} from '../../../src/ui/slice';
import { countOf, textOf } from './renderHelpers';

const noop = vi.fn();

describe('C · SliceEducationDebrief 方案 B 病例科普与复盘（SSR 渲染）', () => {
  it('默认展示八字段占位科普，全部展开且各自可折叠，不是模态弹窗', () => {
    const html = renderToStaticMarkup(
      <SliceEducationDebrief
        education={SLICE_PLACEHOLDER_EDUCATION}
        caseTitle="夜间合成遭遇 01 · 占位病例"
        contextLabel="夜班复盘 · 占位病例 01"
        onSkip={noop}
      />,
    );
    const text = textOf(html);

    expect(html).toContain('data-review-status="placeholder"');
    expect(html).toContain('data-intro-visible="true"');
    expect(countOf(html, 'data-slice-field="')).toBe(8);
    expect(countOf(html, 'data-expanded="true"')).toBe(8);
    expect(countOf(html, 'aria-expanded="true"')).toBe(8);
    expect(countOf(html, 'data-slice-field-toggle=')).toBe(8);
    expect(countOf(html, ' hidden=""')).toBe(0);
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain('aria-modal');

    // 每个折叠按钮都通过 aria-controls 指向自己的正文区域，正文带有可读的段落/列表。
    const controls = [...html.matchAll(/aria-controls="([^"]+)"/g)].map((match) => match[1]);
    expect(controls).toHaveLength(8);
    for (const control of controls) {
      expect(html).toContain(`id="${control}"`);
    }
    for (const field of SLICE_EDUCATION_FIELDS) {
      expect(text, `字段「${field.label}」应展示`).toContain(field.label);
      expect(text, `字段「${field.no}」应展示`).toContain(field.no);
    }
    expect(html).toContain('slice-edu-list--numbered');
    expect(html).toContain('slice-edu-sources');

    for (const piece of [
      '占位科普复盘 · 合成病例（未审校）',
      '开发占位',
      '尚未审校的占位文本，不是医学科普结论。',
      '本页字段均为夹具注入的合成占位文案，仅用于验证“病例结束 → 科普复盘 → 跳过/继续”的界面流程。',
      '【占位】用通俗语言解释本病例发生了什么的段落。这里是夹具注入的合成文本，不是疾病解释，也不构成任何医学结论。',
      '【占位】需要留意的信号 A：由医学审校填写，当前不是症状清单。',
      '【占位】常见误区 B：待医学审校填写。',
      '【占位】复盘步骤 3：正式的复盘理由与替代思路由医学审校补充。',
      '【占位】何时应及时求助的正式文案由医学审校提供；当前文字仅用于演示版式，不构成求助或就医指引。',
      '【占位】延伸冷知识：正式内容须少量、相关，并经医学审校后替换本句。',
      '【占位】内部夹具来源（非外部医学文献）',
      'fixture://resident-ui/slice-01/placeholder',
      '【占位】适用范围与边界：本段为夹具注入的合成占位内容，未经医学审校，不适用于任何真实病例，也不构成医疗建议。',
      '夜班复盘 · 占位病例 01 · 对应病例：夜间合成遭遇 01 · 占位病例',
    ]) {
      expect(text, `应展示「${piece}」`).toContain(piece);
    }
    // 本夹具只能展示为开发占位，不得被界面标为审校通过。
    expect(text).not.toContain('已标记审校通过');
    expect(html).not.toContain('slice-review-badge--approved');
    expect(html).not.toContain('slice-review-badge--draft');
  });

  it('首次出现提示一次：introSeen=false 时显示，introSeen=true 时不再显示', () => {
    const first = renderToStaticMarkup(
      <SliceEducationDebrief education={SLICE_PLACEHOLDER_EDUCATION} introSeen={false} onSkip={noop} />,
    );
    expect(first).toContain('data-intro-visible="true"');
    expect(first).toContain('data-slice-intro="true"');
    expect(first).toContain('data-slice-action="dismiss-intro"');
    expect(textOf(first)).toContain('首次提示');
    expect(textOf(first)).toContain('这条提示只出现一次。');
    expect(textOf(first)).toContain('知道了');
    // 提示不是阻断层：出现时八个字段与跳过按钮仍同时可见。
    expect(countOf(first, 'data-slice-field="')).toBe(8);
    expect(first).toContain('data-slice-action="skip"');
    expect(first).not.toContain('role="dialog"');

    const seen = renderToStaticMarkup(
      <SliceEducationDebrief education={SLICE_PLACEHOLDER_EDUCATION} introSeen onSkip={noop} />,
    );
    expect(seen).toContain('data-intro-visible="false"');
    expect(seen).not.toContain('data-slice-intro="true"');
    expect(seen).not.toContain('data-slice-action="dismiss-intro"');
    expect(textOf(seen)).not.toContain('首次提示');
    expect(textOf(seen)).not.toContain('这条提示只出现一次。');
    expect(countOf(seen, 'data-slice-field="')).toBe(8);
  });

  it('跳过入口显眼且可用：顶部主按钮与底部继续按钮，并声明 Esc 快捷键', () => {
    const html = renderToStaticMarkup(
      <SliceEducationDebrief education={SLICE_PLACEHOLDER_EDUCATION} onSkip={noop} onCollapse={noop} />,
    );
    const text = textOf(html);

    expect(html).toContain('data-slice-action="skip"');
    expect(html).toContain('data-slice-action="skip-footer"');
    expect(html).toContain('data-slice-action="collapse"');
    expect(countOf(html, 'data-slice-action="skip"')).toBe(1);
    expect(html).toContain('aria-keyshortcuts="Escape"');
    expect(countOf(html, 'aria-keyshortcuts="Escape"')).toBe(2);
    expect(html).toContain('slice-btn slice-btn--primary slice-btn--skip');
    expect(text).toContain('跳过科普，继续');
    expect(text).toContain('继续（不强制阅读）');
    expect(text).toContain('收起复盘');
    expect(text).toContain('按 Esc 可跳过并继续。');
    expect(text).toContain('不强制阅读：可逐项收起、收起整条复盘，或直接继续。');
  });

  it('不传 onCollapse 时不渲染收起按钮；支持自定义跳过文案', () => {
    const html = renderToStaticMarkup(
      <SliceEducationDebrief education={SLICE_PLACEHOLDER_EDUCATION} onSkip={noop} skipLabel="跳过本页，返回工作台" />,
    );
    expect(html).not.toContain('data-slice-action="collapse"');
    expect(textOf(html)).toContain('跳过本页，返回工作台');
    expect(textOf(html)).not.toContain('跳过科普，继续');
  });

  it('科普内容完全由 props 注入；空列表有可读兜底而非空白', () => {
    const injected: SliceEducationContent = {
      title: '父层注入的测试占位复盘',
      diagnosis_plain: '【测试占位】通俗解读由父层注入。',
      red_flags: ['【测试占位】需要留意的信号 X'],
      pitfalls: ['【测试占位】常见误区 Y', '【测试占位】常见误区 Z'],
      reasoning: ['【测试占位】复盘步骤一', '【测试占位】复盘步骤二'],
      seek_care_now: '【测试占位】求助提示由父层注入。',
      scope_disclaimer: '【测试占位】边界说明由父层注入。',
      curiosities: [],
      source_refs: [],
      review_status: 'placeholder',
    };
    const html = renderToStaticMarkup(
      <SliceEducationDebrief education={injected} introSeen onSkip={noop} />,
    );
    const text = textOf(html);

    for (const piece of [
      '父层注入的测试占位复盘',
      '【测试占位】通俗解读由父层注入。',
      '【测试占位】需要留意的信号 X',
      '【测试占位】常见误区 Y',
      '【测试占位】常见误区 Z',
      '【测试占位】复盘步骤一',
      '【测试占位】复盘步骤二',
      '【测试占位】求助提示由父层注入。',
      '【测试占位】边界说明由父层注入。',
      '本例未附延伸冷知识。',
      '尚未登记来源；当前内容不得视为已审校。',
    ]) {
      expect(text, `应展示「${piece}」`).toContain(piece);
    }
    // 注入内容覆盖夹具内容，而不是拼接在夹具后面。
    expect(text).not.toContain(SLICE_PLACEHOLDER_EDUCATION.diagnosis_plain);
    expect(html).toContain('data-review-status="placeholder"');
  });

  it('作为复盘步骤挂载时：保留 HUD，不带模态语义，首次提示可见，无重复入口', () => {
    const html = renderToStaticMarkup(<SlicePrototype initialPhase="debrief" />);
    const text = textOf(html);

    expect(html).toContain('slice-shell slice-prototype');
    expect(html).toContain('slice-debrief');
    expect(html).not.toContain('slice-case');
    expect(html).not.toContain('slice-summary');
    expect(html).toContain('data-intro-visible="true"');
    expect(countOf(html, 'data-slice-field="')).toBe(8);
    expect(text).toContain('规培最后一周');
    expect(text).toContain('急诊科');
    expect(text).toContain('夜班复盘 · 占位病例 01');
    expect(text).toContain('跳过科普，继续');
    expect(html).toContain('data-slice-action="collapse"');
    expect(html).toContain('data-slice-action="skip-footer"');
    expect(html).not.toContain('data-slice-action="reopen"');
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain('aria-modal');
  });
});
