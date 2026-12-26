import { describe, expect, it } from 'vitest';
import {
  DECISION_INTENT_LABELS,
  DECISION_METRIC_OPERATOR_LABELS,
  assertValidVideoCaseDecisionSpec,
  demoVideoCasePack,
  describeDecisionThreshold,
  formatDecisionMinute,
  validateVideoCaseDecisionSpec,
  type VideoCaseDecisionSpec,
} from '../src/index';

function validCombination(): VideoCaseDecisionSpec {
  return structuredClone(demoVideoCasePack.cases[0]!.steps[1]!.options[0]!.decision);
}

function errorsOf(input: unknown): string[] {
  const result = validateVideoCaseDecisionSpec(input);
  expect(result.ok).toBe(false);
  return result.ok ? [] : result.errors.map((issue) => issue.path);
}

describe('D-029 结构化病例决策参数契约', () => {
  it('接受演示夹具中的组合方案：药物、剂量单位、途径、释放标签、阈值、时点与顺序', () => {
    const decision = validCombination();
    const result = validateVideoCaseDecisionSpec(decision);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual(decision);
    expect(result.value.drugs.map((drug) => [drug.order, drug.drug, drug.dose.amount, drug.dose.unit, drug.route, drug.release, drug.atMinute])).toEqual([
      [1, '占位制剂甲（非真实药物）', 1, '占位剂量单位', '占位途径 A', '占位释放标签甲', 0],
      [2, '占位制剂乙（非真实药物）', 2, '占位剂量单位', '占位途径 B', '占位释放标签乙', 15],
    ]);
    expect(result.value.timing).toEqual({ atMinute: 30, windowMinutes: 60, repeatCount: 2, intervalMinutes: 30, label: '在六十分钟窗口内复评两次，间隔三十分钟' });
    expect(result.value.thresholds[1]).toMatchObject({ operator: 'between', value: 4, upperValue: 6 });
  });

  it('不把演示夹具当作推荐：中文标签只做 UI 枚举显示', () => {
    expect(DECISION_INTENT_LABELS['medication-order']).toBe('用药医嘱');
    expect(DECISION_INTENT_LABELS['therapy-adjustment']).toBe('方案调整');
    expect(DECISION_METRIC_OPERATOR_LABELS).toMatchObject({ lt: '<', lte: '≤', gt: '>', gte: '≥', eq: '=', between: '介于' });
  });

  it('拒绝非对象、缺失必填数组与未知字段', () => {
    expect(errorsOf(null)).toEqual(['decision']);
    expect(errorsOf([])).toEqual(['decision']);
    for (const key of ['intent', 'drugs', 'thresholds', 'sequence']) {
      const broken: Record<string, unknown> = { ...validCombination() };
      delete broken[key];
      expect(errorsOf(broken).length).toBeGreaterThan(0);
    }
    expect(errorsOf({ ...validCombination(), typo: true })).toContain('decision.typo');
    expect(errorsOf({ ...validCombination(), intent: 'prescribe-anything' })).toContain('decision.intent');
  });

  it('校验每一项药物动作的剂量、单位、途径、释放方式、顺序与逻辑时点', () => {
    const mutations: Array<[string, (drug: Record<string, any>) => void, string, number?]> = [
      ['零剂量', (drug) => { drug.dose.amount = 0; }, 'decision.drugs[0].dose.amount'],
      ['负剂量', (drug) => { drug.dose.amount = -1; }, 'decision.drugs[0].dose.amount'],
      ['非有限剂量', (drug) => { drug.dose.amount = Number.POSITIVE_INFINITY; }, 'decision.drugs[0].dose.amount'],
      ['空剂量单位', (drug) => { drug.dose.unit = '   '; }, 'decision.drugs[0].dose.unit'],
      ['空途径', (drug) => { drug.route = ''; }, 'decision.drugs[0].route'],
      ['空释放标签', (drug) => { drug.release = ''; }, 'decision.drugs[0].release'],
      ['重复顺序', (drug) => { drug.order = 1; }, 'decision.drugs[1].order', 1],
      ['非正顺序', (drug) => { drug.order = 0; }, 'decision.drugs[0].order'],
      ['小数顺序', (drug) => { drug.order = 1.5; }, 'decision.drugs[0].order'],
      ['负逻辑分钟', (drug) => { drug.atMinute = -1; }, 'decision.drugs[0].atMinute'],
      ['小数逻辑分钟', (drug) => { drug.atMinute = 2.5; }, 'decision.drugs[0].atMinute'],
      ['未知字段', (drug) => { drug.recommended = true; }, 'decision.drugs[0].recommended'],
    ];
    for (const [, mutate, expected, target = 0] of mutations) {
      const decision = validCombination() as any;
      mutate(decision.drugs[target]);
      expect(errorsOf(decision)).toContain(expected);
    }
    const emptyStrings: VideoCaseDecisionSpec = { ...validCombination(), drugs: [{ ...validCombination().drugs[0]!, drug: '  ' }] };
    expect(errorsOf(emptyStrings)).toContain('decision.drugs[0].drug');
    expect(errorsOf({ ...validCombination(), drugs: [{ ...validCombination().drugs[0]!, dose: { amount: 1, unit: 'u', extra: 1 } }] })).toContain('decision.drugs[0].dose.extra');
  });

  it('校验阈值分支：between 必须有更大的上界，其他操作符不得携带上界', () => {
    for (let index = 0; index < 2; index += 1) {
      const missingUpper = validCombination() as any;
      if (index === 0) delete missingUpper.thresholds[1].upperValue;
      else missingUpper.thresholds[1].upperValue = 4;
      expect(errorsOf(missingUpper)).toContain('decision.thresholds[1].upperValue');
      const lowerUpper = validCombination() as any;
      lowerUpper.thresholds[1].upperValue = 3;
      expect(errorsOf(lowerUpper)).toContain('decision.thresholds[1].upperValue');
    }
    const nonBetween = validCombination() as any;
    nonBetween.thresholds[0].upperValue = 9;
    expect(errorsOf(nonBetween)).toContain('decision.thresholds[0].upperValue');
    const missingThen = validCombination() as any;
    missingThen.thresholds[0].then = '';
    expect(errorsOf(missingThen)).toContain('decision.thresholds[0].then');
    expect(errorsOf({ ...validCombination(), thresholds: [{ ...validCombination().thresholds[0]!, value: Number.NaN }] })).toContain('decision.thresholds[0].value');
  });

  it('校验时点安排：重复次数需要窗口与间隔，间隔×（次数−1）不得超过窗口', () => {
    const tooMany: any = validCombination();
    tooMany.timing.repeatCount = 4;
    expect(errorsOf(tooMany)).toContain('decision.timing.intervalMinutes');
    const missingWindow: any = validCombination();
    delete missingWindow.timing.windowMinutes;
    expect(errorsOf(missingWindow)).toContain('decision.timing.windowMinutes');
    const missingInterval: any = validCombination();
    delete missingInterval.timing.intervalMinutes;
    expect(errorsOf(missingInterval)).toContain('decision.timing.intervalMinutes');
    const zeroWindow: any = validCombination();
    zeroWindow.timing.windowMinutes = 0;
    expect(errorsOf(zeroWindow)).toContain('decision.timing.windowMinutes');
    const zeroInterval: any = validCombination();
    zeroInterval.timing.intervalMinutes = 0;
    expect(errorsOf(zeroInterval)).toContain('decision.timing.intervalMinutes');
    const fraction: any = validCombination();
    fraction.timing.repeatCount = 1.5;
    expect(errorsOf(fraction)).toContain('decision.timing.repeatCount');
    const atBoundary: any = validCombination();
    atBoundary.timing.repeatCount = 3;
    atBoundary.timing.intervalMinutes = 30;
    atBoundary.timing.windowMinutes = 60;
    expect(validateVideoCaseDecisionSpec(atBoundary).ok).toBe(true);
    const single: any = { ...validCombination(), timing: { atMinute: 5 } };
    expect(validateVideoCaseDecisionSpec(single).ok).toBe(true);
  });

  it('校验有序步骤：order 必须组成 1..n、action 非空、时间非负', () => {
    const duplicate: any = validCombination();
    duplicate.sequence[1].order = 1;
    expect(errorsOf(duplicate)).toContain('decision.sequence[1].order');
    const gap: any = validCombination();
    gap.sequence[1].order = 4;
    expect(errorsOf(gap)).toContain('decision.sequence');
    const emptyAction: any = validCombination();
    emptyAction.sequence[0].action = '';
    expect(errorsOf(emptyAction)).toContain('decision.sequence[0].action');
    const negative: any = validCombination();
    negative.sequence[0].atMinute = -2;
    expect(errorsOf(negative)).toContain('decision.sequence[0].atMinute');
    const unsortedButComplete: any = validCombination();
    unsortedButComplete.sequence = [unsortedButComplete.sequence[1], unsortedButComplete.sequence[0], ...unsortedButComplete.sequence.slice(2)];
    expect(validateVideoCaseDecisionSpec(unsortedButComplete).ok).toBe(true);
    expect(errorsOf({ ...validCombination(), sequence: [] })).toContain('decision.sequence');
  });

  it('可空数组合法，校验路径带调用方前缀，assert 会抛出含路径的错误', () => {
    const minimal: VideoCaseDecisionSpec = { intent: 'other', drugs: [], thresholds: [], sequence: [{ order: 1, action: '占位动作', atMinute: 0 }] };
    expect(validateVideoCaseDecisionSpec(minimal).ok).toBe(true);
    expect(assertValidVideoCaseDecisionSpec(minimal)).toEqual(minimal);
    expect(errorsOf({ ...minimal, drugs: [{ drug: '' }] })[0]).toBe('decision.drugs[0].drug');
    expect(() => assertValidVideoCaseDecisionSpec({ ...minimal, intent: 'bad' }, 'pack.cases[0].option')).toThrow('pack.cases[0].option.intent');
  });

  it('逻辑分钟与阈值仅作稳定中文展示', () => {
    expect(formatDecisionMinute(0)).toBe('T+00:00');
    expect(formatDecisionMinute(15)).toBe('T+00:15');
    expect(formatDecisionMinute(125)).toBe('T+02:05');
    const thresholds = validCombination().thresholds;
    expect(describeDecisionThreshold(thresholds[0]!)).toBe('占位观察指标 A < 3 占位刻度');
    expect(describeDecisionThreshold(thresholds[1]!)).toBe('占位观察指标 B 介于 4–6 占位刻度');
  });
});
