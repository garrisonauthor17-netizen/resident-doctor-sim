import type { CaseSourceDefinition, ReviewStatus } from './schema';
import type {
  WorkstationCriticalAlertKind,
  WorkstationPriority,
  WorkstationTransactionType,
} from '../domain/workstation';

/**
 * 医生工作站内容目录的纯数据契约（v1）。独立草案，尚未并入 ContentPack。
 * 药品、剂量边界、途径/频次、检查/会诊/转诊条目及其时间参数都必须经过
 * 医学审校；这里只规定字段与引用结构，不提供任何真实用药或诊疗建议。
 */
export const WORKSTATION_CATALOG_SCHEMA_VERSION = 1 as const;

export type WorkstationReviewRequirement = 'none' | 'supervisor';
export type WorkstationResultMode = 'none' | 'required';

export interface WorkstationVocabularyDefinition {
  id: string;
  /** 审校后的显示名/文案 ID；占位数据必须显式标 placeholder。 */
  label: string;
}

/**
 * 单项、单优先级的时间盒。全部为整数分钟。
 * - executionDelayMinutes：授权提交（或直接提交）后到执行完成/长期医嘱生效的延迟。
 * - resultDelayMinutes：执行完成到结果/意见/接收回复可回传的延迟；resultMode=required 时必填。
 * - activeDurationMinutes：仅长期医嘱使用；省略表示保持 ACTIVE 直到被停止。
 */
export interface WorkstationTimingDefinition {
  executionDelayMinutes: number;
  resultDelayMinutes?: number;
  activeDurationMinutes?: number;
}

export type WorkstationPriorityTimingDefinition = Record<
  WorkstationPriority,
  WorkstationTimingDefinition
>;

interface WorkstationDefinitionBase {
  id: string;
  label: string;
  reviewStatus: ReviewStatus;
  source: CaseSourceDefinition;
  /** 目录级默认；权限/规培桥接层可以进一步收紧为必须上级审核。 */
  reviewRequirement: WorkstationReviewRequirement;
  timingByPriority: WorkstationPriorityTimingDefinition;
}

/**
 * 药品条目的结构化开立约束。具体允许的单位/途径/频次与安全规则由审校内容给定；
 * 占位夹具不代表临床可用组合。处方自由文本不是规则求值的一部分。
 */
export interface WorkstationMedicationDefinition extends WorkstationDefinitionBase {
  allowedDoseUnitIds: string[];
  allowedRouteIds: string[];
  allowedFrequencyIds: string[];
}

export interface WorkstationGeneralOrderDefinition extends WorkstationDefinitionBase {}

export type WorkstationServiceType = Exclude<
  WorkstationTransactionType,
  'medication' | 'general-order'
>;

/** 指向现有或未来 ClinicalCatalog 条目的软链接；实际执行与临床结果由临床桥接核对。 */
export interface WorkstationClinicalSourceRef {
  catalogId: string;
  definitionKind: 'investigation' | 'consult-service' | 'disposition-target';
  definitionId: string;
}

export interface WorkstationServiceDefinition extends WorkstationDefinitionBase {
  type: WorkstationServiceType;
  resultMode: WorkstationResultMode;
  sourceRef?: WorkstationClinicalSourceRef;
}

interface WorkstationSafetyRuleBase {
  id: string;
  severity: 'warning' | 'blocking';
  messageKey: string;
  reviewStatus: ReviewStatus;
  source: CaseSourceDefinition;
}

/**
 * 药品安全规则 v1：过敏原匹配、与当前用药的相互作用、按单位的剂量范围。
 * 这是供后续审校声明使用的**占位规则语言**，不构成用药建议。
 * - blocking：阻止提交；修正草稿后才能重提。
 * - warning：必须显式确认并填写理由（记录到 safety.overrides）后才能提交。
 */
export type WorkstationMedicationSafetyRuleDefinition =
  | (WorkstationSafetyRuleBase & {
      kind: 'allergy';
      medicationIds: string[];
      allergenIds: string[];
    })
  | (WorkstationSafetyRuleBase & {
      kind: 'interaction';
      medicationIdA: string;
      medicationIdB: string;
    })
  | (WorkstationSafetyRuleBase & {
      kind: 'dose-range';
      medicationId: string;
      doseUnitId: string;
      routeId?: string;
      /** 闭区间边界；两侧至少给一个，省略视为该方向无限制。 */
      minDose?: number;
      maxDose?: number;
    });

export type WorkstationSafetyRuleKind = WorkstationMedicationSafetyRuleDefinition['kind'];

/**
 * 单个目录通常对应一家虚构机构的夜班工作站配置。`services` 的 id 在同一目录内唯一。
 * 单独的 `criticalAlertKeys` 只声明审校过的提醒文案键，不能触发危急值；
 * 触发由临床内核/结果规则决定。
 */
export interface WorkstationCatalog {
  schemaVersion: typeof WORKSTATION_CATALOG_SCHEMA_VERSION;
  id: string;
  label: string;
  reviewStatus: ReviewStatus;
  source: CaseSourceDefinition;
  clinicalCatalogId?: string;
  vocabularies: {
    doseUnits: WorkstationVocabularyDefinition[];
    routes: WorkstationVocabularyDefinition[];
    frequencies: WorkstationVocabularyDefinition[];
  };
  medications: WorkstationMedicationDefinition[];
  generalOrders: WorkstationGeneralOrderDefinition[];
  services: WorkstationServiceDefinition[];
  safetyRules: WorkstationMedicationSafetyRuleDefinition[];
  criticalAlertKeys?: Partial<Record<WorkstationCriticalAlertKind, string[]>>;
}

/** 提交时用于药物安全评估的上下文字段名，供后续桥接与编辑器引用。 */
export interface WorkstationMedicationContextSchema {
  allergenIds?: string[];
  activeMedicationIds?: string[];
}

/** 供编辑器/审校工具共享的时长字段说明（仅字段名，不是临床阈值）。 */
export const WORKSTATION_TIMING_FIELD_IDS = [
  'executionDelayMinutes',
  'resultDelayMinutes',
  'activeDurationMinutes',
] as const;

/** 长期/临时医嘱的语义标记；非长期类型只允许 temporary 的规则在校验/桥接层执行。 */
export const WORKSTATION_LONG_TERM_CAPABLE_TYPES = [
  'medication',
  'general-order',
] as const satisfies readonly WorkstationTransactionType[];
