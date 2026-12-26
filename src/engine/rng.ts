import {
  RNG_ALGORITHM,
  type RngState,
} from '../domain/state';

/** 固定默认种子：不调用 Math.random，开发预览与测试默认可复现。 */
export const DEFAULT_RUN_SEED = 0x4e53484f;

export function isUint32(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 0xffffffff
  );
}

/** 仅供 createRun 入口校验后创建状态；运行中只在 drawRandom 中前进一步。 */
export function createRngState(seed: number = DEFAULT_RUN_SEED): RngState {
  if (!isUint32(seed)) {
    throw new RangeError('随机种子必须是 0..4294967295 之间的整数。');
  }
  return {
    algorithm: RNG_ALGORITHM,
    seed,
    state: seed,
    draws: 0,
  };
}

/**
 * 纯函数 mulberry32：输入旧状态，同时返回 [0,1) 浮点数与新状态。
 * state 是下一轮要加常量的内部字；draws 记录累计抽样次数，便于诊断。
 */
export function drawRandom(rng: RngState): { value: number; rng: RngState } {
  const state = (rng.state + 0x6d2b79f5) >>> 0;
  let mixed = state;
  mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  const value = ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  return {
    value,
    rng: {
      algorithm: RNG_ALGORITHM,
      seed: rng.seed,
      state,
      draws: rng.draws + 1,
    },
  };
}

/**
 * 按权重选下标；全部权重 <= 0 或非有限时返回 -1，由调度器执行回退。
 */
export function weightedPickIndex(
  weights: readonly number[],
  randomValue: number,
): number {
  const total = weights.reduce(
    (sum, weight) =>
      Number.isFinite(weight) && weight > 0 ? sum + weight : sum,
    0,
  );
  if (!(total > 0)) return -1;
  const threshold = randomValue * total;
  let cumulative = 0;
  let lastPositive = -1;
  for (let index = 0; index < weights.length; index += 1) {
    const weight = weights[index] ?? 0;
    if (!Number.isFinite(weight) || weight <= 0) continue;
    lastPositive = index;
    cumulative += weight;
    if (threshold < cumulative) return index;
  }
  return lastPositive;
}
