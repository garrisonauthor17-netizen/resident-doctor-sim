import type {
  ClinicalActionKind,
  ClinicalDispositionKind,
  ClinicalHypothesisStatus,
  ClinicalResultAudit,
  ClinicalResultStatus,
} from '../domain/clinical';
import type { CaseSourceDefinition, ComparisonOperator, ReviewStatus } from './schema';
import type { ClinicalTrainingCatalog } from './trainingSchema';

/**
 * 科室 / 会诊 / 转诊与真实向诊断模拟的内容契约。
 * 数值、时间窗、权重和文本均由医学审校后的内容提供；引擎不写死正常值或疾病结论。
 */

export const CLINICAL_SCENE_KINDS = ['emergency-first-contact', 'rotation'] as const;
export type ClinicalSceneKind = (typeof CLINICAL_SCENE_KINDS)[number];

export interface ClinicalDepartmentDefinition {
  id: string;
  label: string;
  description?: string;
}

export interface ClinicalRoleDefinition {
  id: string;
  label: string;
  /** 白名单：没有列出的动作一律不可执行；空数组表示不能直接下达任何临床动作。 */
  permissions: ClinicalActionKind[];
}

export interface ClinicalTimeWindowDefinition {
  /** 相对本次临床运行开始的绝对分钟，闭区间 [startMinute, endMinute]。 */
  startMinute: number;
  endMinute: number;
}

export interface ClinicalVitalDefinition {
  id: string;
  label: string;
  unit?: string;
  initial: number;
  min?: number;
  max?: number;
}

export interface ClinicalScenePlanDefinition {
  id: string;
  label: string;
  kind: ClinicalSceneKind;
  /**
   * v0.4：可选绑定规培计划。声明时 kind 必须为 rotation，轮转科室由培训计划
   * 的岗位展开；不再要求重复写 rotationDepartmentIds（若写必须完全一致）。
   */
  trainingPlanId?: string;
  /** 急诊首诊或轮转的起点科室。 */
  entryDepartmentId: string;
  /** 轮转顺序；rotation 必填非空。急诊首诊可省略，或列出入科轮转/跨科暴露。 */
  rotationDepartmentIds?: string[];
  /** 一次“再评估”动作占用的模拟分钟数，必须 >=1。 */
  reassessmentMinutes: number;
}

export type ClinicalPredicate =
  | { type: 'all'; conditions: ClinicalPredicate[] }
  | { type: 'any'; conditions: ClinicalPredicate[] }
  | { type: 'not'; condition: ClinicalPredicate }
  | { type: 'flag'; flagId: string; value?: boolean }
  | { type: 'finding'; findingId: string }
  | { type: 'vital'; vitalId: string; operator: ComparisonOperator; value: number }
  | { type: 'hypothesis'; hypothesisId: string; status: ClinicalHypothesisStatus }
  | { type: 'consult'; serviceId: string };

export interface ClinicalEvidenceContribution {
  hypothesisId: string;
  /** 整数证据分，可为负；不是概率或似然比。 */
  weight: number;
}

export type ClinicalEffectDefinition =
  | { type: 'vital.add'; vitalId: string; amount: number }
  | { type: 'vital.set'; vitalId: string; value: number }
  | { type: 'flag.set'; flagId: string; value: boolean };

export interface ClinicalAssessmentDefinition {
  id: string;
  kind: 'history' | 'exam';
  label: string;
  durationMinutes: number;
  /** 完成后写入 knownFindingIds；同一评估只能完成一次。 */
  findings: string[];
  evidence: ClinicalEvidenceContribution[];
}

export interface ClinicalResultDefinition {
  id: string;
  label: string;
  status: ClinicalResultStatus;
  /** 仅作者、医学审校与复盘使用；routine UI 不直接展示。 */
  audit?: ClinicalResultAudit;
  note?: string;
  evidence: ClinicalEvidenceContribution[];
}

export interface ClinicalInvestigationDefinition {
  id: string;
  label: string;
  performingDepartmentId: string;
  /** 开立/执行本身占用的分钟数，可为 0；与结果延迟之和必须 >0。 */
  durationMinutes: number;
  /** 执行完成到报告可读的额外延迟，可为 0。 */
  resultDelayMinutes: number;
  allowsRepeat: boolean;
  /** 第 n 次开立取第 n 项；超出后允许复检则沿用最后一项。 */
  resultsByAttempt: string[];
  maxOrdersPerEncounter?: number;
}

export interface ClinicalHypothesisDefinition {
  id: string;
  label: string;
  /** 无证据时的初始证据分；默认 0。 */
  initialScore?: number;
  supportedAt?: number;
  againstAt?: number;
  excludedAt?: number;
}

export interface ClinicalInterventionDefinition {
  id: string;
  label: string;
  durationMinutes: number;
  /** 动作完成时结算的机制效果；不包含自动诊断或自动治愈。 */
  effects: ClinicalEffectDefinition[];
}

export interface ClinicalEvolutionRuleDefinition {
  id: string;
  label?: string;
  /** 相对本次遭遇开始时间的演变窗口（含端点），earliestMinute >=1。 */
  earliestMinute: number;
  latestMinute?: number;
  /** 省略表示窗口起点必触发；否则在窗口内 guard 首次成立时触发。 */
  when?: ClinicalPredicate;
  effects: ClinicalEffectDefinition[];
}

export interface ClinicalConsultServiceDefinition {
  id: string;
  label: string;
  departmentId: string;
  /** 可受理请求的会诊时段；空数组或全部放不下响应时间时返回 CONSULT_UNAVAILABLE。 */
  availabilityWindows: ClinicalTimeWindowDefinition[];
  responseTimeMinutes: number;
}

export interface ClinicalConsultResponseDefinition {
  id: string;
  serviceId: string;
  opinion: string;
  evidence: ClinicalEvidenceContribution[];
  /** 响应到达后授予的追加动作白名单；只能解除强制会诊，不能越过角色基础权限。 */
  grantsActionKinds?: ClinicalActionKind[];
}

export interface ClinicalOutcomeDefinition {
  id: string;
  label: string;
  summary?: string;
}

export interface ClinicalDispositionTargetDefinition {
  id: string;
  label: string;
  kind: ClinicalDispositionKind;
  /** admit / refer / transfer-out 必须是已声明科室；discharge 不得设置。 */
  targetDepartmentId?: string;
  /** 接收条件；省略表示无条件通过。在 dueAt 时按当时患者状态判定。 */
  acceptance?: ClinicalPredicate;
  /** 若设置，dueAt 时该服务必须有已响应（且未取消）的会诊记录。 */
  requiredConsultServiceId?: string;
  /** 从提出到给出接收决定的等待分钟数，必须 >=1。 */
  decisionDelayMinutes: number;
  /** 接收通过后记录的临床结局。 */
  outcomeId: string;
  /** 接收未通过时可选的结局记录；省略则只记录 rejected 状态。 */
  rejectionOutcomeId?: string;
}

export interface ClinicalEscalationRuleDefinition {
  id: string;
  actionKinds: ClinicalActionKind[];
  /** 省略表示始终适用；否则患者当前状态满足时，必须先取得指定服务的响应。 */
  when?: ClinicalPredicate;
  requiredConsultServiceId: string;
  /** 给 UI/叙事使用的稳定原因码，不是展示文案。 */
  reasonCode: string;
}

export interface ClinicalPermissionPolicyDefinition {
  /** 主角（规培最后一周、即将转为正式医师）对应的角色 id。 */
  playerRoleId: string;
  mandatoryEscalations: ClinicalEscalationRuleDefinition[];
}

export interface ClinicalCaseDefinition {
  id: string;
  title: string;
  summary?: string;
  reviewStatus: ReviewStatus;
  source: CaseSourceDefinition;
  chiefComplaint: string;
  ownerDepartmentId: string;
  suspectedDepartmentIds?: string[];
  crossDepartmentTags?: string[];
  initialLocationDepartmentId?: string;
  initialVitals?: Record<string, number>;
  initialFlags?: Record<string, boolean>;
  initialFindingIds?: string[];
  historyAndExams: ClinicalAssessmentDefinition[];
  investigations: ClinicalInvestigationDefinition[];
  results: ClinicalResultDefinition[];
  hypotheses: ClinicalHypothesisDefinition[];
  interventions: ClinicalInterventionDefinition[];
  evolutionRules: ClinicalEvolutionRuleDefinition[];
  consultResponses: ClinicalConsultResponseDefinition[];
  outcomes: ClinicalOutcomeDefinition[];
  dispositionTargets: ClinicalDispositionTargetDefinition[];
}

export interface ClinicalCatalog {
  /** createRun 初始化 GameState.clinical 时采用的场景计划。 */
  entryScenePlanId: string;
  departments: ClinicalDepartmentDefinition[];
  roles: ClinicalRoleDefinition[];
  permissionPolicy: ClinicalPermissionPolicyDefinition;
  scenePlans: ClinicalScenePlanDefinition[];
  vitalDefinitions: ClinicalVitalDefinition[];
  consultServices: ClinicalConsultServiceDefinition[];
  clinicalCases: ClinicalCaseDefinition[];
  /** v0.4 可选；省略时与旧内容包完全兼容，运行态不产生 training 字段。 */
  training?: ClinicalTrainingCatalog;
}
