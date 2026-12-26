/**
 * D-029：病例决策的结构化参数契约（纯数据，不参与临床表现解释）。
 *
 * 这些字段让界面能稳定展示剂量、单位、途径、释放方式、阈值、逻辑时点与顺序。
 * 工程只校验结构与内部一致性；数值、术语和临床合理性由内容/医学审核工作包负责。
 * atMinute 是相对于当前决策卡的逻辑分钟，量纲为工程时间，不是现实给药计时。
 */
export const DECISION_INTENTS = [
  'medication-order',
  'therapy-adjustment',
  'threshold-branch',
  'reassessment',
  'escalation',
  'other',
] as const;
export type DecisionIntent = (typeof DECISION_INTENTS)[number];

export const DECISION_INTENT_LABELS: Readonly<Record<DecisionIntent, string>> = {
  'medication-order': '用药医嘱',
  'therapy-adjustment': '方案调整',
  'threshold-branch': '阈值分支',
  reassessment: '复评',
  escalation: '请示协作',
  other: '其他决策',
};

export const DECISION_METRIC_OPERATORS = ['lt', 'lte', 'gt', 'gte', 'eq', 'between'] as const;
export type DecisionMetricOperator = (typeof DECISION_METRIC_OPERATORS)[number];

export const DECISION_METRIC_OPERATOR_LABELS: Readonly<Record<DecisionMetricOperator, string>> = {
  lt: '<',
  lte: '≤',
  gt: '>',
  gte: '≥',
  eq: '=',
  between: '介于',
};

export interface DecisionDose {
  amount: number;
  unit: string;
}

/** 一项写明了剂量、单位、途径、释放方式、顺序与时点的用药动作。 */
export interface DecisionDrugAction {
  drug: string;
  dose: DecisionDose;
  route: string;
  /** 释放方式的作者标签，例如速释/延时释放；引擎不模拟药代动力学。 */
  release: string;
  /** 同一选项内从 1 开始的执行顺序。 */
  order: number;
  /** 从当前决策卡开始的逻辑分钟。 */
  atMinute: number;
}

/** 指标阈值分支；between 使用 value ≤ 指标 ≤ upperValue。 */
export interface DecisionThreshold {
  metric: string;
  operator: DecisionMetricOperator;
  value: number;
  upperValue?: number;
  unit: string;
  /** 该阈值满足时作者指定的分支，不是引擎自动给出的医学建议。 */
  then: string;
}

/** 当前决策卡的时点安排；复评间隔与次数均按逻辑分钟计算。 */
export interface DecisionTiming {
  atMinute: number;
  windowMinutes?: number;
  repeatCount?: number;
  intervalMinutes?: number;
  label?: string;
}

export interface DecisionSequenceStep {
  order: number;
  action: string;
  atMinute: number;
}

/**
 * 可挂到选项上的结构化决策。数组元素都是作者数据，不是规范化医嘱或推荐剂量。
 * 未改动的旧选项无需此字段，因此旧内容与旧 UI 仍可用。
 */
export interface VideoCaseDecisionSpec {
  intent: DecisionIntent;
  drugs: DecisionDrugAction[];
  thresholds: DecisionThreshold[];
  timing?: DecisionTiming;
  sequence: DecisionSequenceStep[];
}

export type DecisionValidationIssue = { path: string; message: string };

export type DecisionValidationResult =
  | { ok: true; value: VideoCaseDecisionSpec }
  | { ok: false; errors: DecisionValidationIssue[] };

const OPERATOR_SET = new Set<string>(DECISION_METRIC_OPERATORS);
const INTENT_SET = new Set<string>(DECISION_INTENTS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyText(value: unknown, max = 160): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * 深拷贝并校验单个结构化决策。拒绝未知字段，避免把拼写错误默默丢掉。
 * 不判断任何药物、剂量、阈值或释放策略在现实中的正确性。
 */
export function validateVideoCaseDecisionSpec(input: unknown, path = 'decision'): DecisionValidationResult {
  const errors: DecisionValidationIssue[] = [];
  const fail = (p: string, message: string) => errors.push({ path: `${path}${p ? `.${p}` : ''}`, message });

  if (!isRecord(input)) {
    fail('', '结构化决策必须是对象。');
    return { ok: false, errors };
  }
  const allowedKeys = new Set(['intent', 'drugs', 'thresholds', 'timing', 'sequence']);
  for (const key of Object.keys(input)) {
    if (!allowedKeys.has(key)) fail(key, '未知的结构化决策字段。');
  }
  if (typeof input.intent !== 'string' || !INTENT_SET.has(input.intent)) {
    fail('intent', `intent 必须是 ${[...INTENT_SET].join(' / ')} 之一。`);
  }

  const drugs: DecisionDrugAction[] = [];
  if (!Array.isArray(input.drugs)) {
    fail('drugs', 'drugs 必须是数组（可以为空）。');
  } else {
    const seenOrders = new Set<number>();
    input.drugs.forEach((raw, index) => {
      const p = `drugs[${index}]`;
      if (!isRecord(raw)) {
        fail(p, '用药动作必须是对象。');
        return;
      }
      const drugKeys = new Set(['drug', 'dose', 'route', 'release', 'order', 'atMinute']);
      for (const key of Object.keys(raw)) {
        if (!drugKeys.has(key)) fail(`${p}.${key}`, '未知的用药字段。');
      }
      if (!isNonEmptyText(raw.drug, 80)) fail(`${p}.drug`, 'drug 必须是非空文本。');
      if (!isNonEmptyText(raw.route, 80)) fail(`${p}.route`, 'route 必须是非空文本。');
      if (!isNonEmptyText(raw.release, 80)) fail(`${p}.release`, 'release 必须是非空文本。');
      if (!isNonNegativeInteger(raw.order) || raw.order < 1) fail(`${p}.order`, 'order 必须是从 1 开始的整数。');
      else if (seenOrders.has(raw.order)) fail(`${p}.order`, '同一选项的用药 order 不得重复。');
      else seenOrders.add(raw.order);
      if (!isNonNegativeInteger(raw.atMinute)) fail(`${p}.atMinute`, 'atMinute 必须是非负整数逻辑分钟。');
      let doseOk = false;
      if (!isRecord(raw.dose)) {
        fail(`${p}.dose`, 'dose 必须包含 amount 与 unit。');
      } else {
        for (const key of Object.keys(raw.dose)) {
          if (!['amount', 'unit'].includes(key)) fail(`${p}.dose.${key}`, '未知的剂量字段。');
        }
        if (!isFiniteNumber(raw.dose.amount) || raw.dose.amount <= 0 || raw.dose.amount > 1_000_000) {
          fail(`${p}.dose.amount`, 'amount 必须是 (0, 1000000] 内的有限数值。');
        }
        if (!isNonEmptyText(raw.dose.unit, 32)) fail(`${p}.dose.unit`, 'unit 必须是非空文本。');
        doseOk = isFiniteNumber(raw.dose.amount) && raw.dose.amount > 0 && raw.dose.amount <= 1_000_000 && isNonEmptyText(raw.dose.unit, 32);
      }
      if (
        isNonEmptyText(raw.drug, 80) &&
        isNonEmptyText(raw.route, 80) &&
        isNonEmptyText(raw.release, 80) &&
        isNonNegativeInteger(raw.order) &&
        raw.order >= 1 &&
        isNonNegativeInteger(raw.atMinute) &&
        doseOk &&
        isRecord(raw.dose)
      ) {
        drugs.push({
          drug: raw.drug,
          dose: { amount: raw.dose.amount as number, unit: raw.dose.unit as string },
          route: raw.route,
          release: raw.release,
          order: raw.order,
          atMinute: raw.atMinute,
        });
      }
    });
  }

  const thresholds: DecisionThreshold[] = [];
  if (!Array.isArray(input.thresholds)) {
    fail('thresholds', 'thresholds 必须是数组（可以为空）。');
  } else {
    input.thresholds.forEach((raw, index) => {
      const p = `thresholds[${index}]`;
      if (!isRecord(raw)) {
        fail(p, '阈值必须是对象。');
        return;
      }
      const thresholdKeys = new Set(['metric', 'operator', 'value', 'upperValue', 'unit', 'then']);
      for (const key of Object.keys(raw)) {
        if (!thresholdKeys.has(key)) fail(`${p}.${key}`, '未知的阈值字段。');
      }
      if (!isNonEmptyText(raw.metric, 80)) fail(`${p}.metric`, 'metric 必须是非空文本。');
      if (!isNonEmptyText(raw.unit, 32)) fail(`${p}.unit`, 'unit 必须是非空文本。');
      if (!isNonEmptyText(raw.then, 240)) fail(`${p}.then`, 'then 必须写明阈值对应的分支。');
      const opOk = typeof raw.operator === 'string' && OPERATOR_SET.has(raw.operator);
      if (!opOk) fail(`${p}.operator`, `operator 必须是 ${[...OPERATOR_SET].join(' / ')} 之一。`);
      if (!isFiniteNumber(raw.value)) fail(`${p}.value`, 'value 必须是有限数值。');
      if (raw.operator === 'between') {
        if (!isFiniteNumber(raw.upperValue)) fail(`${p}.upperValue`, 'between 阈值必须提供有限数值 upperValue。');
        else if (isFiniteNumber(raw.value) && raw.upperValue <= raw.value) fail(`${p}.upperValue`, 'upperValue 必须大于 value。');
      } else if (raw.upperValue !== undefined) {
        fail(`${p}.upperValue`, 'upperValue 只允许用于 between 阈值。');
      }
      if (
        isNonEmptyText(raw.metric, 80) &&
        isNonEmptyText(raw.unit, 32) &&
        isNonEmptyText(raw.then, 240) &&
        opOk &&
        isFiniteNumber(raw.value) &&
        (raw.operator !== 'between' || (isFiniteNumber(raw.upperValue) && raw.upperValue > raw.value))
      ) {
        const threshold: DecisionThreshold = {
          metric: raw.metric,
          operator: raw.operator as DecisionMetricOperator,
          value: raw.value,
          unit: raw.unit,
          then: raw.then,
        };
        if (raw.operator === 'between' && isFiniteNumber(raw.upperValue)) threshold.upperValue = raw.upperValue;
        thresholds.push(threshold);
      }
    });
  }

  let timing: DecisionTiming | undefined;
  if (input.timing !== undefined) {
    if (!isRecord(input.timing)) {
      fail('timing', 'timing 必须是对象或省略。');
    } else {
      const raw = input.timing;
      const timingKeys = new Set(['atMinute', 'windowMinutes', 'repeatCount', 'intervalMinutes', 'label']);
      for (const key of Object.keys(raw)) {
        if (!timingKeys.has(key)) fail(`timing.${key}`, '未知的时点字段。');
      }
      if (!isNonNegativeInteger(raw.atMinute)) fail('timing.atMinute', 'atMinute 必须是非负整数逻辑分钟。');
      let ok = isNonNegativeInteger(raw.atMinute);
      if (raw.windowMinutes !== undefined && (!isFiniteNumber(raw.windowMinutes) || raw.windowMinutes <= 0)) {
        fail('timing.windowMinutes', 'windowMinutes 若提供必须大于 0。');
        ok = false;
      }
      if (raw.repeatCount !== undefined && (!isNonNegativeInteger(raw.repeatCount) || raw.repeatCount < 1)) {
        fail('timing.repeatCount', 'repeatCount 若提供必须是大于等于 1 的整数。');
        ok = false;
      }
      if (raw.intervalMinutes !== undefined && (!isFiniteNumber(raw.intervalMinutes) || raw.intervalMinutes <= 0)) {
        fail('timing.intervalMinutes', 'intervalMinutes 若提供必须大于 0。');
        ok = false;
      }
      const repeatCount = isNonNegativeInteger(raw.repeatCount) ? raw.repeatCount : 1;
      if (repeatCount > 1) {
        if (!isFiniteNumber(raw.intervalMinutes) || raw.intervalMinutes <= 0) {
          fail('timing.intervalMinutes', '多次复评时必须提供大于 0 的 intervalMinutes。');
          ok = false;
        }
        if (!isFiniteNumber(raw.windowMinutes) || raw.windowMinutes <= 0) {
          fail('timing.windowMinutes', '多次复评时必须提供 windowMinutes，以便限定复评窗口。');
          ok = false;
        }
        if (
          isFiniteNumber(raw.intervalMinutes) &&
          raw.intervalMinutes > 0 &&
          isFiniteNumber(raw.windowMinutes) &&
          raw.windowMinutes > 0 &&
          raw.intervalMinutes * (repeatCount - 1) > raw.windowMinutes
        ) {
          fail('timing.intervalMinutes', '复评间隔 × (repeatCount − 1) 不得超过 windowMinutes。');
          ok = false;
        }
      }
      if (raw.label !== undefined && !isNonEmptyText(raw.label, 120)) {
        fail('timing.label', 'label 若提供必须是非空文本。');
        ok = false;
      }
      if (ok && repeatCount > 1 && raw.windowMinutes === undefined) ok = false;
      if (ok) {
        timing = { atMinute: raw.atMinute as number };
        if (raw.windowMinutes !== undefined) timing.windowMinutes = raw.windowMinutes as number;
        if (raw.repeatCount !== undefined) timing.repeatCount = raw.repeatCount as number;
        if (raw.intervalMinutes !== undefined) timing.intervalMinutes = raw.intervalMinutes as number;
        if (raw.label !== undefined) timing.label = raw.label as string;
      }
    }
  }

  const sequence: DecisionSequenceStep[] = [];
  if (!Array.isArray(input.sequence) || input.sequence.length === 0) {
    fail('sequence', 'sequence 必须至少包含一个有序步骤。');
  } else {
    const seenOrders = new Set<number>();
    input.sequence.forEach((raw, index) => {
      const p = `sequence[${index}]`;
      if (!isRecord(raw)) {
        fail(p, '顺序步骤必须是对象。');
        return;
      }
      for (const key of Object.keys(raw)) {
        if (!['order', 'action', 'atMinute'].includes(key)) fail(`${p}.${key}`, '未知的顺序字段。');
      }
      let valid = true;
      if (!isNonNegativeInteger(raw.order) || raw.order < 1) {
        fail(`${p}.order`, 'order 必须是从 1 开始的整数。');
        valid = false;
      } else if (seenOrders.has(raw.order)) {
        fail(`${p}.order`, '同一选项的顺序步骤 order 不得重复。');
        valid = false;
      } else {
        seenOrders.add(raw.order);
      }
      if (!isNonEmptyText(raw.action, 160)) {
        fail(`${p}.action`, 'action 必须是非空文本。');
        valid = false;
      }
      if (!isNonNegativeInteger(raw.atMinute)) {
        fail(`${p}.atMinute`, 'atMinute 必须是非负整数逻辑分钟。');
        valid = false;
      }
      if (valid) sequence.push({ order: raw.order as number, action: raw.action as string, atMinute: raw.atMinute as number });
    });
    if (sequence.length > 0 && sequence.some((step, index) => step.order !== index + 1)) {
      // 保持作者给定顺序，同时要求 order 恰好是 1..n 的无重复序列。
      const sorts = [...seenOrders].sort((a, b) => a - b);
      if (sorts.some((order, index) => order !== index + 1)) {
        fail('sequence', 'sequence.order 必须组成从 1 开始、连续且不重复的序号。');
      }
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  const value: VideoCaseDecisionSpec = {
    intent: input.intent as DecisionIntent,
    drugs,
    thresholds,
    sequence,
  };
  if (timing) value.timing = timing;
  return { ok: true, value };
}

export function assertValidVideoCaseDecisionSpec(input: unknown, path?: string): VideoCaseDecisionSpec {
  const result = validateVideoCaseDecisionSpec(input, path);
  if (!result.ok) {
    const detail = result.errors.map((issue) => `${issue.path}: ${issue.message}`).join('; ');
    throw new Error(`结构化决策无效：${detail}`);
  }
  return result.value;
}

export function formatDecisionMinute(minute: number): string {
  const total = Math.max(0, Math.round(minute));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `T+${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function describeDecisionThreshold(threshold: DecisionThreshold): string {
  if (threshold.operator === 'between') {
    return `${threshold.metric} 介于 ${threshold.value}–${threshold.upperValue} ${threshold.unit}`;
  }
  return `${threshold.metric} ${DECISION_METRIC_OPERATOR_LABELS[threshold.operator]} ${threshold.value} ${threshold.unit}`;
}
