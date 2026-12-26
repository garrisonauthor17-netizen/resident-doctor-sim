/**
 * 规培轮转的跨夜运行态（纯 JSON）。存储于 ClinicalRunState.training，
 * 不分散进叙事变量，避免两个真源；需要给叙事/调度器看的派生值由纯函数计算。
 */
export const CLINICAL_TRAINING_STATE_VERSION = 1 as const;

export interface ClinicalTrainingState {
  schemaVersion: typeof CLINICAL_TRAINING_STATE_VERSION;
  planId: string;
  /** 当前岗位在 plan.rotationIds 中的下标，从 0 开始。 */
  rotationIndex: number;
  currentRotationId: string;
  /** 走过的岗位前缀，长度始终等于 rotationIndex + 1；不表示已永久完成培训。 */
  visitedRotationIds: string[];
}
