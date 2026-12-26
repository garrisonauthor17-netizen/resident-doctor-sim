import type {
  ClinicalSupervisorDefinition,
  ClinicalTrainingCatalog,
  ClinicalTrainingPlanDefinition,
  ClinicalTrainingRotationDefinition,
  ClinicalTrainingStageDefinition,
} from '../content/trainingSchema';
import type { ClinicalRunState } from '../domain/clinical';

export interface ActiveTrainingContext {
  plan: ClinicalTrainingPlanDefinition;
  rotation: ClinicalTrainingRotationDefinition;
  stage: ClinicalTrainingStageDefinition;
  supervisors: ClinicalSupervisorDefinition[];
}

/**
 * 解析当前生效的轮转上下文；若运行态与目录不一致（例如坏档或流程误用）返回 undefined。
 * 调用方应把 undefined 视为状态非法，而不是回退成“无培训目录”。
 */
export function resolveActiveTrainingContext(
  state: ClinicalRunState,
  catalog: { training?: ClinicalTrainingCatalog },
): ActiveTrainingContext | undefined {
  const trainingCatalog = catalog.training;
  const trainingState = state.training;
  if (!trainingCatalog || !trainingState) return undefined;
  const plan = trainingCatalog.plans.find((item) => item.id === trainingState.planId);
  if (!plan || plan.id !== trainingCatalog.entryPlanId) return undefined;
  const { rotationIndex, currentRotationId, visitedRotationIds } = trainingState;
  if (
    !Number.isInteger(rotationIndex) ||
    rotationIndex < 0 ||
    rotationIndex >= plan.rotationIds.length ||
    plan.rotationIds[rotationIndex] !== currentRotationId ||
    visitedRotationIds.length !== rotationIndex + 1 ||
    visitedRotationIds.some((id, index) => id !== plan.rotationIds[index])
  ) {
    return undefined;
  }
  const rotation = trainingCatalog.rotations.find((item) => item.id === currentRotationId);
  if (!rotation || rotation.departmentId !== state.rotation.currentDepartmentId) return undefined;
  if (state.rotation.stepIndex !== rotationIndex) return undefined;
  const stage = trainingCatalog.stages.find((item) => item.id === rotation.stageId);
  if (!stage) return undefined;
  const supervisors = rotation.supervisorIds
    .map((id) => trainingCatalog.supervisors.find((item) => item.id === id))
    .filter((item): item is ClinicalSupervisorDefinition => item !== undefined);
  if (supervisors.length !== rotation.supervisorIds.length) return undefined;
  return { plan, rotation, stage, supervisors };
}

/** 当前岗位解锁的培训病例池 id（按岗位声明顺序）。 */
export function getUnlockedTrainingCasePoolIds(
  state: ClinicalRunState,
  catalog: { training?: ClinicalTrainingCatalog },
): string[] {
  const context = resolveActiveTrainingContext(state, catalog);
  return context ? [...context.rotation.unlockedCasePoolIds] : [];
}

/**
 * 当前岗位解锁的临床病例 id（按病例池声明顺序去重）。
 * 这是给未来事件调度器/编辑器的只读查询，不会抽取病例、推进时钟或修改运行态。
 */
export function getUnlockedClinicalCaseIds(
  state: ClinicalRunState,
  catalog: {
    training?: ClinicalTrainingCatalog;
    clinicalCases?: { id: string }[];
  },
): string[] {
  const context = resolveActiveTrainingContext(state, catalog);
  if (!context || !catalog.training) return [];
  const declared = new Set(catalog.training.casePools.map((pool) => pool.id));
  const knownCases = new Set((catalog.clinicalCases ?? []).map((item) => item.id));
  const result: string[] = [];
  for (const poolId of context.rotation.unlockedCasePoolIds) {
    if (!declared.has(poolId)) continue;
    const pool = catalog.training.casePools.find((item) => item.id === poolId);
    for (const caseId of pool?.clinicalCaseIds ?? []) {
      if (knownCases.has(caseId) && !result.includes(caseId)) result.push(caseId);
    }
  }
  return result;
}

/**
 * 查询某叙事夜班可关联的培训安排。当前仅提供绑定元数据，
 * 夜班开始/结束自动切换岗位与写回变量仍由后续调度桥接工作包实现。
 */
export function getTrainingNightAssignmentsForNight(
  catalog: { training?: ClinicalTrainingCatalog },
  nightId: string,
): { assignmentId: string; planIds: string[] }[] {
  return (catalog.training?.nightAssignments ?? [])
    .filter((assignment) => assignment.nightIds.includes(nightId))
    .map((assignment) => ({
      assignmentId: assignment.id,
      planIds: [...assignment.planIds],
    }));
}
