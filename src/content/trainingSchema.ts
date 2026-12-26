import type { ClinicalActionKind } from '../domain/clinical';
import type { ClinicalEscalationRuleDefinition } from './clinicalSchema';

/**
 * 住院医师规范化培训 / 科室轮转的内容契约（v0.4，接口基座）。
 * 这些类型只描述规则形状，不规定任何科室的权限、病种、处置或教学结论；
 * 具体值由医学审核与叙事内容包提供，且不得复制既有作品的字段值或文本。
 */

export interface ClinicalTrainingStageDefinition {
  id: string;
  label: string;
  description?: string;
  /** 该培训阶段允许接触的直接动作上限；轮转岗位只能在此范围内进一步收紧。 */
  permittedActionKinds: ClinicalActionKind[];
}

export interface ClinicalSupervisorDefinition {
  id: string;
  label: string;
  /** 责任上级/带教的岗位称谓，例如“值班主治”；显示用途，不授予权限。 */
  roleLabel: string;
  /** 可承担教学督导的科室；允许跨科带教，但必须显式声明。 */
  departmentIds: string[];
}

/**
 * 带教责任标记 + 可执行的会诊触发规则。
 * supervisorId 用于通知/叙事/UI 联络对象；实际响应耗时、可用窗口与授予动作
 * 由 requiredConsultServiceId 指向的会诊服务及病例响应决定。
 */
export interface ClinicalTrainingEscalationRuleDefinition
  extends ClinicalEscalationRuleDefinition {
  supervisorId: string;
}

export interface ClinicalTrainingRotationDefinition {
  id: string;
  label: string;
  description?: string;
  stageId: string;
  departmentId: string;
  /** 本岗位可联络的上级/带教 id；非空，均须在 supervisors 中声明。 */
  supervisorIds: string[];
  /**
   * 本岗位的直接动作白名单；必须同时位于 stage 与主角角色的白名单内。
   * 有效动作 = 角色权限 ∩ 阶段上限 ∩ 当前岗位权限；会诊响应不能补齐被收紧的动作。
   */
  permittedActionKinds: ClinicalActionKind[];
  /** 仅在主角处于本岗位时生效；会诊等待与响应规则复用全局强制会诊机制。 */
  escalationRules: ClinicalTrainingEscalationRuleDefinition[];
  /** 本岗位可解锁的临床病例池 id；按给定顺序追加到可用集合。 */
  unlockedCasePoolIds: string[];
}

export interface ClinicalTrainingPlanDefinition {
  id: string;
  label: string;
  /** 轮转顺序（岗位 id）；首项对应入口场景计划的 entryDepartmentId。 */
  rotationIds: string[];
}

export interface ClinicalTrainingCasePoolDefinition {
  id: string;
  label: string;
  description?: string;
  /** 临床病例目录内的病例 id；非空且不得重复。 */
  clinicalCaseIds: string[];
  /** 给未来主病例池/调度器匹配用的语义标签；本基座只存元数据，不做抽取。 */
  contentTags?: string[];
}

export interface ClinicalTrainingNightAssignmentDefinition {
  id: string;
  label: string;
  /** 主叙事夜班 id；引用完整性由完整内容包校验，单独校验目录时可选。 */
  nightIds: string[];
  /** 这些夜班可安排哪些培训计划；不规定具体某夜必须进入哪一阶段。 */
  planIds: string[];
}

export interface ClinicalTrainingCatalog {
  /** 创建临床运行态时使用的培训计划。 */
  entryPlanId: string;
  stages: ClinicalTrainingStageDefinition[];
  supervisors: ClinicalSupervisorDefinition[];
  rotations: ClinicalTrainingRotationDefinition[];
  plans: ClinicalTrainingPlanDefinition[];
  casePools: ClinicalTrainingCasePoolDefinition[];
  /** 可为空数组（尚未绑定主叙事夜班）；每条绑定本身必须有夜班与计划。 */
  nightAssignments: ClinicalTrainingNightAssignmentDefinition[];
}
