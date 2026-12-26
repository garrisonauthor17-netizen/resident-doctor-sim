import {
  CLINICAL_ACTION_KINDS,
  CLINICAL_DISPOSITION_KINDS,
  CLINICAL_HYPOTHESIS_STATUSES,
  CLINICAL_RESULT_AUDITS,
  CLINICAL_RESULT_STATUSES,
  type ClinicalActionKind,
} from '../domain/clinical';
import {
  CLINICAL_SCENE_KINDS,
  type ClinicalCatalog,
} from './clinicalSchema';
import {
  CASE_SOURCE_KINDS,
  COMPARISON_OPERATORS,
  REVIEW_STATUSES,
} from './schema';
import type { ValidationIssue } from './validate';

type RawRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is RawRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
const isInt = (value: unknown, min = 0): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min;
const isFinite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isEnum = <T extends string | number>(value: unknown, values: readonly T[]): value is T =>
  (values as readonly unknown[]).includes(value);

interface HypothesisShape {
  initialScore?: unknown;
  supportedAt?: unknown;
  againstAt?: unknown;
  excludedAt?: unknown;
}

/**
 * 仅做结构与引用校验；校验通过不代表获得医学认可。
 * 任何 error 都让 compileContentPack 拒绝整包，防止坏规则进入运行态或存档。
 */
export function validateClinicalCatalog(
  input: unknown,
  root = 'clinical',
  knownNightIds?: ReadonlySet<string>,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (code: string, path: string, message: string): void => {
    issues.push({ severity: 'error', code, path, message });
  };
  if (!isRecord(input)) {
    add('INVALID_CLINICAL_CATALOG', root, 'clinical 必须是对象。');
    return issues;
  }

  const arrayAt = (record: RawRecord, key: string, path: string): unknown[] => {
    const value = record[key];
    if (!Array.isArray(value)) {
      add('INVALID_CLINICAL_CATALOG', path, `${key} 必须是数组。`);
      return [];
    }
    return value;
  };

  const departIds = new Set<string>();
  for (const [index, raw] of arrayAt(input, 'departments', `${root}.departments`).entries()) {
    const path = `${root}.departments[${index}]`;
    if (!isRecord(raw) || !isText(raw.id) || !isText(raw.label)) {
      add('INVALID_DEPARTMENT', path, '科室必须有非空 id 与 label。');
      continue;
    }
    if (departIds.has(raw.id)) add('DUPLICATE_DEPARTMENT', `${path}.id`, `科室 "${raw.id}" 重复。`);
    departIds.add(raw.id);
    if (raw.description !== undefined && typeof raw.description !== 'string') {
      add('INVALID_DEPARTMENT', `${path}.description`, 'description 必须是字符串。');
    }
  }

  const roleIds = new Set<string>();
  const rolePermissions = new Map<string, Set<ClinicalActionKind>>();
  for (const [index, raw] of arrayAt(input, 'roles', `${root}.roles`).entries()) {
    const path = `${root}.roles[${index}]`;
    if (!isRecord(raw) || !isText(raw.id) || !isText(raw.label) || !Array.isArray(raw.permissions)) {
      add('INVALID_CLINICAL_ROLE', path, '角色必须有 id、label 与 permissions 数组。');
      continue;
    }
    if (roleIds.has(raw.id)) add('DUPLICATE_CLINICAL_ROLE', `${path}.id`, `角色 "${raw.id}" 重复。`);
    roleIds.add(raw.id);
    const seen = new Set<string>();
    const granted = new Set<ClinicalActionKind>();
    for (const [permissionIndex, permission] of raw.permissions.entries()) {
      if (!isEnum(permission, CLINICAL_ACTION_KINDS)) {
        add('INVALID_CLINICAL_PERMISSION', `${path}.permissions[${permissionIndex}]`, '未知的临床动作权限。');
      } else if (seen.has(permission)) {
        add('DUPLICATE_CLINICAL_PERMISSION', `${path}.permissions[${permissionIndex}]`, '权限重复。');
      } else {
        seen.add(permission);
        granted.add(permission);
      }
    }
    if (!rolePermissions.has(raw.id)) rolePermissions.set(raw.id, granted);
  }

  // 培训目录在 scenePlans 之前先做只读预扫描，以便校验可选 trainingPlanId 的绑定。
  const trainingInput = input.training;
  const trainingPlanRotationIds = new Map<string, string[]>();
  const trainingRotationDepartments = new Map<string, string>();
  if (isRecord(trainingInput)) {
    if (Array.isArray(trainingInput.rotations)) {
      for (const raw of trainingInput.rotations) {
        if (
          isRecord(raw) &&
          isText(raw.id) &&
          isText(raw.departmentId) &&
          !trainingRotationDepartments.has(raw.id)
        ) {
          trainingRotationDepartments.set(raw.id, raw.departmentId);
        }
      }
    }
    if (Array.isArray(trainingInput.plans)) {
      for (const raw of trainingInput.plans) {
        if (
          isRecord(raw) &&
          isText(raw.id) &&
          Array.isArray(raw.rotationIds) &&
          raw.rotationIds.every(isText) &&
          !trainingPlanRotationIds.has(raw.id)
        ) {
          trainingPlanRotationIds.set(raw.id, [...raw.rotationIds]);
        }
      }
    }
  }
  const trainingPlanDepartmentSequence = (planId: string): string[] | undefined => {
    const rotationIds = trainingPlanRotationIds.get(planId);
    if (!rotationIds) return undefined;
    const sequence = rotationIds.map((id) => trainingRotationDepartments.get(id));
    return sequence.every((id): id is string => id !== undefined) ? sequence : undefined;
  };

  const planIds = new Set<string>();
  for (const [index, raw] of arrayAt(input, 'scenePlans', `${root}.scenePlans`).entries()) {
    const path = `${root}.scenePlans[${index}]`;
    if (!isRecord(raw) || !isText(raw.id) || !isText(raw.label) || !isText(raw.entryDepartmentId)) {
      add('INVALID_SCENE_PLAN', path, '场景计划必须有 id、label、entryDepartmentId。');
      continue;
    }
    if (planIds.has(raw.id)) add('DUPLICATE_SCENE_PLAN', `${path}.id`, `场景计划 "${raw.id}" 重复。`);
    planIds.add(raw.id);
    if (!departIds.has(raw.entryDepartmentId)) {
      add('UNKNOWN_DEPARTMENT', `${path}.entryDepartmentId`, '入口科室未声明。');
    }
    if (!isEnum(raw.kind, CLINICAL_SCENE_KINDS)) {
      add('INVALID_SCENE_PLAN', `${path}.kind`, `kind 必须是 ${CLINICAL_SCENE_KINDS.join(' / ')}。`);
    }
    if (!isInt(raw.reassessmentMinutes, 1)) {
      add('INVALID_SCENE_PLAN', `${path}.reassessmentMinutes`, 'reassessmentMinutes 必须是 >=1 的整数。');
    }
    const trainingPlanId = raw.trainingPlanId;
    if (trainingPlanId !== undefined) {
      if (!isText(trainingPlanId)) {
        add('INVALID_SCENE_PLAN', `${path}.trainingPlanId`, 'trainingPlanId 必须是非空字符串。');
      } else if (raw.kind !== 'rotation') {
        add('INVALID_SCENE_PLAN', `${path}.trainingPlanId`, '只有 rotation 场景计划可以绑定 trainingPlanId。');
      } else if (!isRecord(trainingInput)) {
        add('UNKNOWN_TRAINING_PLAN', `${path}.trainingPlanId`, '绑定培训计划但内容包没有 training 目录。');
      } else if (!trainingPlanRotationIds.has(trainingPlanId)) {
        add('UNKNOWN_TRAINING_PLAN', `${path}.trainingPlanId`, '培训计划未声明或结构非法。');
      } else {
        const sequence = trainingPlanDepartmentSequence(trainingPlanId);
        if (sequence && sequence.length > 0 && raw.entryDepartmentId !== sequence[0]) {
          add(
            'TRAINING_PLAN_DEPARTMENT_MISMATCH',
            `${path}.entryDepartmentId`,
            '入口科室必须等于培训计划首个轮转岗位的科室。',
          );
        }
      }
    }
    if (raw.rotationDepartmentIds !== undefined) {
      if (!Array.isArray(raw.rotationDepartmentIds)) {
        add('INVALID_SCENE_PLAN', `${path}.rotationDepartmentIds`, 'rotationDepartmentIds 必须是数组。');
      } else {
        if (
          raw.kind === 'rotation' &&
          trainingPlanId === undefined &&
          raw.rotationDepartmentIds.length === 0
        ) {
          add('INVALID_SCENE_PLAN', `${path}.rotationDepartmentIds`, 'rotation 场景必须至少有一个轮转科室。');
        }
        for (const [idIndex, departmentId] of raw.rotationDepartmentIds.entries()) {
          if (!isText(departmentId) || !departIds.has(departmentId)) {
            add('UNKNOWN_DEPARTMENT', `${path}.rotationDepartmentIds[${idIndex}]`, '轮转科室未声明。');
          }
        }
        if (isText(trainingPlanId)) {
          const sequence = trainingPlanDepartmentSequence(trainingPlanId);
          if (
            sequence &&
            (raw.rotationDepartmentIds.length !== sequence.length ||
              raw.rotationDepartmentIds.some((departmentId, idIndex) => departmentId !== sequence[idIndex]))
          ) {
            add(
              'TRAINING_PLAN_DEPARTMENT_MISMATCH',
              `${path}.rotationDepartmentIds`,
              '若显式填写 rotationDepartmentIds，必须与培训计划展开的科室序列完全一致。',
            );
          }
        }
      }
    } else if (raw.kind === 'rotation' && trainingPlanId === undefined) {
      add('INVALID_SCENE_PLAN', `${path}.rotationDepartmentIds`, 'rotation 场景必须声明轮转科室。');
    }
  }

  const vitalBounds = new Map<string, { initial: number; min?: number; max?: number }>();
  for (const [index, raw] of arrayAt(input, 'vitalDefinitions', `${root}.vitalDefinitions`).entries()) {
    const path = `${root}.vitalDefinitions[${index}]`;
    if (!isRecord(raw) || !isText(raw.id) || !isText(raw.label) || !isFinite(raw.initial)) {
      add('INVALID_VITAL_DEFINITION', path, '生命体征定义必须有 id、label 与有限数值 initial。');
      continue;
    }
    if (vitalBounds.has(raw.id)) {
      add('DUPLICATE_VITAL_DEFINITION', `${path}.id`, `生命体征 "${raw.id}" 重复。`);
      continue;
    }
    if (raw.unit !== undefined && typeof raw.unit !== 'string') {
      add('INVALID_VITAL_DEFINITION', `${path}.unit`, 'unit 必须是字符串。');
    }
    const min = isFinite(raw.min) ? raw.min : undefined;
    const max = isFinite(raw.max) ? raw.max : undefined;
    if (raw.min !== undefined && min === undefined) add('INVALID_VITAL_DEFINITION', `${path}.min`, 'min 必须是有限数值。');
    if (raw.max !== undefined && max === undefined) add('INVALID_VITAL_DEFINITION', `${path}.max`, 'max 必须是有限数值。');
    if (min !== undefined && max !== undefined && min > max) {
      add('INVALID_VITAL_DEFINITION', `${path}.min`, 'min 不能大于 max。');
    }
    if ((min !== undefined && raw.initial < min) || (max !== undefined && raw.initial > max)) {
      add('INVALID_VITAL_DEFINITION', `${path}.initial`, 'initial 超出 min/max。');
    }
    vitalBounds.set(raw.id, { initial: raw.initial, ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) });
  }

  const serviceIds = new Set<string>();
  const schedulableServiceIds = new Set<string>();
  for (const [index, raw] of arrayAt(input, 'consultServices', `${root}.consultServices`).entries()) {
    const path = `${root}.consultServices[${index}]`;
    if (!isRecord(raw) || !isText(raw.id) || !isText(raw.label) || !isText(raw.departmentId)) {
      add('INVALID_CONSULT_SERVICE', path, '会诊服务必须有 id、label、departmentId。');
      continue;
    }
    if (serviceIds.has(raw.id)) add('DUPLICATE_CONSULT_SERVICE', `${path}.id`, `会诊服务 "${raw.id}" 重复。`);
    serviceIds.add(raw.id);
    if (!departIds.has(raw.departmentId)) add('UNKNOWN_DEPARTMENT', `${path}.departmentId`, '会诊科室未声明。');
    if (!isInt(raw.responseTimeMinutes, 1)) {
      add('INVALID_CONSULT_SERVICE', `${path}.responseTimeMinutes`, '响应时间必须是 >=1 的整数分钟。');
    }
    const windows = arrayAt(raw, 'availabilityWindows', `${path}.availabilityWindows`);
    let hasSchedulableWindow = false;
    for (const [windowIndex, window] of windows.entries()) {
      const windowPath = `${path}.availabilityWindows[${windowIndex}]`;
      if (!isRecord(window) || !isInt(window.startMinute) || !isInt(window.endMinute) || window.endMinute <= window.startMinute) {
        add('INVALID_TIME_WINDOW', windowPath, '时段必须满足 0 <= startMinute < endMinute（整数）。');
      } else if (isInt(raw.responseTimeMinutes, 1) && window.endMinute - window.startMinute >= raw.responseTimeMinutes) {
        // 没有时段的会诊服务不是“慢”，而是永远无法排班；这里与运行时 findConsultWindow 同样要求
        // 至少有一个时段能容纳完整的响应时间。
        hasSchedulableWindow = true;
      }
    }
    if (hasSchedulableWindow) schedulableServiceIds.add(raw.id);
  }

  const policy = input.permissionPolicy;
  if (!isRecord(policy) || !isText(policy.playerRoleId)) {
    add('INVALID_PERMISSION_POLICY', `${root}.permissionPolicy`, 'permissionPolicy 必须包含 playerRoleId。');
  } else if (!roleIds.has(policy.playerRoleId)) {
    add('UNKNOWN_CLINICAL_ROLE', `${root}.permissionPolicy.playerRoleId`, '主角角色未声明。');
  }

  const caseIds = new Set<string>();
  for (const [caseIndex, rawCase] of arrayAt(input, 'clinicalCases', `${root}.clinicalCases`).entries()) {
    const casePath = `${root}.clinicalCases[${caseIndex}]`;
    if (!isRecord(rawCase) || !isText(rawCase.id) || !isText(rawCase.title) || !isText(rawCase.chiefComplaint)) {
      add('INVALID_CLINICAL_CASE', casePath, '临床病例必须有 id、title、chiefComplaint。');
      continue;
    }
    if (caseIds.has(rawCase.id)) add('DUPLICATE_CLINICAL_CASE', `${casePath}.id`, `临床病例 "${rawCase.id}" 重复。`);
    caseIds.add(rawCase.id);
    const basePath = `${casePath}`;
    if (!isEnum(rawCase.reviewStatus, REVIEW_STATUSES)) add('INVALID_CLINICAL_CASE', `${basePath}.reviewStatus`, 'reviewStatus 非法。');
    if (!isRecord(rawCase.source) || !isEnum(rawCase.source.kind, CASE_SOURCE_KINDS) || !isText(rawCase.source.attribution) || !isText(rawCase.source.license)) {
      add('INVALID_CLINICAL_SOURCE', `${basePath}.source`, 'source 必须包含合法 kind、attribution、license。');
    }
    if (!isText(rawCase.ownerDepartmentId) || !departIds.has(rawCase.ownerDepartmentId)) {
      add('UNKNOWN_DEPARTMENT', `${basePath}.ownerDepartmentId`, '归属科室未声明。');
    }
    if (rawCase.initialLocationDepartmentId !== undefined && (!isText(rawCase.initialLocationDepartmentId) || !departIds.has(rawCase.initialLocationDepartmentId))) {
      add('UNKNOWN_DEPARTMENT', `${basePath}.initialLocationDepartmentId`, '初始位置科室未声明。');
    }
    for (const field of ['suspectedDepartmentIds'] as const) {
      if (rawCase[field] !== undefined) {
        if (!Array.isArray(rawCase[field])) add('INVALID_CLINICAL_CASE', `${basePath}.${field}`, '必须是科室 id 数组。');
        else rawCase[field].forEach((id, index) => {
          if (!isText(id) || !departIds.has(id)) add('UNKNOWN_DEPARTMENT', `${basePath}.${field}[${index}]`, '疑似科室未声明。');
        });
      }
    }
    if (rawCase.crossDepartmentTags !== undefined) {
      if (!Array.isArray(rawCase.crossDepartmentTags) || rawCase.crossDepartmentTags.some((tag) => !isText(tag))) {
        add('INVALID_CLINICAL_CASE', `${basePath}.crossDepartmentTags`, '跨科标签必须是非空字符串数组。');
      }
    }

    const rawAssessments = arrayAt(rawCase, 'historyAndExams', `${basePath}.historyAndExams`);
    const rawInvestigations = arrayAt(rawCase, 'investigations', `${basePath}.investigations`);
    const rawResults = arrayAt(rawCase, 'results', `${basePath}.results`);
    const rawHypotheses = arrayAt(rawCase, 'hypotheses', `${basePath}.hypotheses`);
    const rawInterventions = arrayAt(rawCase, 'interventions', `${basePath}.interventions`);
    const rawEvolution = arrayAt(rawCase, 'evolutionRules', `${basePath}.evolutionRules`);
    const rawResponses = arrayAt(rawCase, 'consultResponses', `${basePath}.consultResponses`);
    const rawOutcomes = arrayAt(rawCase, 'outcomes', `${basePath}.outcomes`);
    const rawTargets = arrayAt(rawCase, 'dispositionTargets', `${basePath}.dispositionTargets`);

    const hypothesisIds = new Set<string>();
    const hypothesisShapes = new Map<string, HypothesisShape>();
    for (const [index, raw] of rawHypotheses.entries()) {
      const path = `${basePath}.hypotheses[${index}]`;
      if (!isRecord(raw) || !isText(raw.id) || !isText(raw.label)) {
        add('INVALID_HYPOTHESIS', path, '鉴别假设必须有 id 与 label。');
        continue;
      }
      if (hypothesisIds.has(raw.id)) {
        add('DUPLICATE_HYPOTHESIS', `${path}.id`, `假设 "${raw.id}" 重复。`);
        continue;
      }
      hypothesisIds.add(raw.id);
      for (const field of ['initialScore', 'supportedAt', 'againstAt', 'excludedAt'] as const) {
        if (raw[field] !== undefined && !isFinite(raw[field])) {
          add('INVALID_HYPOTHESIS', `${path}.${field}`, `${field} 必须是有限数值。`);
        }
      }
      hypothesisShapes.set(raw.id, raw);
    }
    for (const [id, shape] of hypothesisShapes) {
      const { againstAt, excludedAt, supportedAt } = shape;
      if (isFinite(againstAt) && isFinite(supportedAt) && againstAt >= supportedAt) {
        add('INVALID_HYPOTHESIS_THRESHOLD', `${basePath}.hypotheses.${id}`, 'againstAt 必须小于 supportedAt。');
      }
      if (isFinite(excludedAt) && isFinite(againstAt) && excludedAt >= againstAt) {
        add('INVALID_HYPOTHESIS_THRESHOLD', `${basePath}.hypotheses.${id}`, 'excludedAt 必须小于 againstAt。');
      }
      if (isFinite(excludedAt) && isFinite(supportedAt) && excludedAt >= supportedAt) {
        add('INVALID_HYPOTHESIS_THRESHOLD', `${basePath}.hypotheses.${id}`, 'excludedAt 必须小于 supportedAt。');
      }
    }

    const checkEvidence = (raw: unknown, path: string): void => {
      if (!Array.isArray(raw)) {
        add('INVALID_EVIDENCE', path, 'evidence 必须是数组。');
        return;
      }
      for (const [index, contribution] of raw.entries()) {
        if (!isRecord(contribution) || !isText(contribution.hypothesisId) || !hypothesisIds.has(contribution.hypothesisId)) {
          add('UNKNOWN_HYPOTHESIS', `${path}[${index}].hypothesisId`, '证据指向未声明的鉴别假设。');
        }
        if (!isRecord(contribution) || !Number.isInteger(contribution.weight) || contribution.weight === 0) {
          add('INVALID_EVIDENCE', `${path}[${index}].weight`, '证据权重必须是非零整数。');
        }
      }
    };
    const checkEffects = (raw: unknown, path: string): void => {
      if (!Array.isArray(raw) || raw.length === 0) {
        add('INVALID_CLINICAL_EFFECT', path, 'effects 必须是非空数组。');
        return;
      }
      raw.forEach((effect, index) => {
        const effectPath = `${path}[${index}]`;
        if (!isRecord(effect)) {
          add('INVALID_CLINICAL_EFFECT', effectPath, '效果必须是对象。');
          return;
        }
        switch (effect.type) {
          case 'vital.add':
            if (!isText(effect.vitalId) || !vitalBounds.has(effect.vitalId) || !isFinite(effect.amount)) {
              add('INVALID_CLINICAL_EFFECT', effectPath, 'vital.add 需要已声明的 vitalId 与有限 amount。');
            }
            break;
          case 'vital.set':
            if (!isText(effect.vitalId) || !vitalBounds.has(effect.vitalId) || !isFinite(effect.value)) {
              add('INVALID_CLINICAL_EFFECT', effectPath, 'vital.set 需要已声明的 vitalId 与有限 value。');
            }
            break;
          case 'flag.set':
            if (!isText(effect.flagId) || typeof effect.value !== 'boolean') {
              add('INVALID_CLINICAL_EFFECT', effectPath, 'flag.set 需要 flagId 与布尔 value。');
            }
            break;
          default:
            add('INVALID_CLINICAL_EFFECT', effectPath, '未知的临床效果类型。');
        }
      });
    };
    const responseServiceIds = new Set<string>();
    for (const [index, raw] of rawResponses.entries()) {
      if (isRecord(raw) && isText(raw.serviceId)) {
        if (responseServiceIds.has(raw.serviceId)) {
          add('DUPLICATE_CONSULT_RESPONSE', `${basePath}.consultResponses[${index}].serviceId`, '同病例同一会诊服务只能有一份响应。');
        }
        responseServiceIds.add(raw.serviceId);
      }
    }
    const checkPredicate = (raw: unknown, path: string, depth = 0): void => {
      if (depth > 32 || !isRecord(raw)) {
        add('INVALID_CLINICAL_PREDICATE', path, '条件表达式必须是不超过 32 层的对象。');
        return;
      }
      switch (raw.type) {
        case 'all':
        case 'any':
          if (!Array.isArray(raw.conditions)) add('INVALID_CLINICAL_PREDICATE', `${path}.conditions`, '必须是条件数组。');
          else raw.conditions.forEach((child, index) => checkPredicate(child, `${path}.conditions[${index}]`, depth + 1));
          break;
        case 'not':
          checkPredicate(raw.condition, `${path}.condition`, depth + 1);
          break;
        case 'flag':
          if (!isText(raw.flagId) || (raw.value !== undefined && typeof raw.value !== 'boolean')) add('INVALID_CLINICAL_PREDICATE', path, 'flag 条件需要 flagId 与可选布尔 value。');
          break;
        case 'finding':
          if (!isText(raw.findingId)) add('INVALID_CLINICAL_PREDICATE', `${path}.findingId`, 'findingId 必须是非空字符串。');
          break;
        case 'vital':
          if (!isText(raw.vitalId) || !vitalBounds.has(raw.vitalId) || !isEnum(raw.operator, COMPARISON_OPERATORS) || !isFinite(raw.value)) {
            add('INVALID_CLINICAL_PREDICATE', path, 'vital 条件引用了非法体征、比较符或数值。');
          }
          break;
        case 'hypothesis':
          if (!isText(raw.hypothesisId) || !hypothesisIds.has(raw.hypothesisId) || !isEnum(raw.status, CLINICAL_HYPOTHESIS_STATUSES)) {
            add('INVALID_CLINICAL_PREDICATE', path, 'hypothesis 条件引用了非法假设或状态。');
          }
          break;
        case 'consult':
          if (!isText(raw.serviceId) || !serviceIds.has(raw.serviceId) || !responseServiceIds.has(raw.serviceId)) {
            add('INVALID_CLINICAL_PREDICATE', `${path}.serviceId`, 'consult 条件必须引用本病例声明了响应的会诊服务。');
          }
          break;
        default:
          add('INVALID_CLINICAL_PREDICATE', path, '未知的临床条件类型。');
      }
    };

    const checkIds = (raw: unknown[], path: string): Set<string> => {
      const ids = new Set<string>();
      raw.forEach((item, index) => {
        if (!isRecord(item) || !isText(item.id)) {
          add('INVALID_CLINICAL_CASE', `${path}[${index}].id`, '条目必须有非空 id。');
          return;
        }
        if (ids.has(item.id)) add('DUPLICATE_CLINICAL_ENTRY', `${path}[${index}].id`, `id "${item.id}" 在同一集合内重复。`);
        ids.add(item.id);
      });
      return ids;
    };
    const resultIds = checkIds(rawResults, `${basePath}.results`);
    const assessmentIds = checkIds(rawAssessments, `${basePath}.historyAndExams`);
    const interventionIds = checkIds(rawInterventions, `${basePath}.interventions`);
    const evolutionIds = checkIds(rawEvolution, `${basePath}.evolutionRules`);
    const responseIds = checkIds(rawResponses, `${basePath}.consultResponses`);
    const outcomeIds = checkIds(rawOutcomes, `${basePath}.outcomes`);
    const targetIds = checkIds(rawTargets, `${basePath}.dispositionTargets`);
    void interventionIds;
    void evolutionIds;
    void responseIds;
    void targetIds;

    rawAssessments.forEach((raw, index) => {
      const path = `${basePath}.historyAndExams[${index}]`;
      if (!isRecord(raw) || !isText(raw.label) || !isEnum(raw.kind, ['history', 'exam'] as const) || !isInt(raw.durationMinutes, 1)) {
        add('INVALID_ASSESSMENT', path, '评估项需要 label、kind=history/exam 与 >=1 的 durationMinutes。');
        return;
      }
      if (!Array.isArray(raw.findings) || raw.findings.some((finding) => !isText(finding))) add('INVALID_ASSESSMENT', `${path}.findings`, 'findings 必须是非空字符串数组。');
      checkEvidence(raw.evidence, `${path}.evidence`);
    });
    rawResults.forEach((raw, index) => {
      const path = `${basePath}.results[${index}]`;
      if (!isRecord(raw) || !isText(raw.label) || !isEnum(raw.status, CLINICAL_RESULT_STATUSES)) {
        add('INVALID_RESULT', path, '结果需要 label 与合法 status。');
        return;
      }
      if (raw.audit !== undefined && !isEnum(raw.audit, CLINICAL_RESULT_AUDITS)) add('INVALID_RESULT', `${path}.audit`, 'audit 非法。');
      checkEvidence(raw.evidence, `${path}.evidence`);
    });
    rawInvestigations.forEach((raw, index) => {
      const path = `${basePath}.investigations[${index}]`;
      if (!isRecord(raw) || !isText(raw.label) || !isText(raw.performingDepartmentId) || !departIds.has(raw.performingDepartmentId)) {
        add('INVALID_INVESTIGATION', path, '检查需要 label 与已声明的 performingDepartmentId。');
        return;
      }
      if (!isInt(raw.durationMinutes) || !isInt(raw.resultDelayMinutes) || raw.durationMinutes + raw.resultDelayMinutes <= 0) {
        add('INVALID_INVESTIGATION_TIME', path, 'durationMinutes、resultDelayMinutes 必须是非负整数且合计 >0。');
      }
      if (typeof raw.allowsRepeat !== 'boolean') add('INVALID_INVESTIGATION', `${path}.allowsRepeat`, 'allowsRepeat 必须是布尔值。');
      if (!Array.isArray(raw.resultsByAttempt) || raw.resultsByAttempt.length === 0) {
        add('INVALID_INVESTIGATION', `${path}.resultsByAttempt`, '至少需要一个结果。');
      } else {
        raw.resultsByAttempt.forEach((resultId, resultIndex) => {
          if (!isText(resultId) || !resultIds.has(resultId)) add('UNKNOWN_RESULT', `${path}.resultsByAttempt[${resultIndex}]`, '结果未在病例 results 中声明。');
        });
      }
      if (raw.maxOrdersPerEncounter !== undefined && !isInt(raw.maxOrdersPerEncounter, 1)) add('INVALID_INVESTIGATION', `${path}.maxOrdersPerEncounter`, 'maxOrdersPerEncounter 必须是 >=1 的整数。');
    });
    rawInterventions.forEach((raw, index) => {
      const path = `${basePath}.interventions[${index}]`;
      if (!isRecord(raw) || !isText(raw.label) || !isInt(raw.durationMinutes, 1)) {
        add('INVALID_INTERVENTION', path, '临时处置需要 label 与 >=1 的 durationMinutes。');
        return;
      }
      checkEffects(raw.effects, `${path}.effects`);
    });
    rawEvolution.forEach((raw, index) => {
      const path = `${basePath}.evolutionRules[${index}]`;
      if (!isRecord(raw) || !isInt(raw.earliestMinute, 1) || (raw.latestMinute !== undefined && (!isInt(raw.latestMinute, 1) || raw.latestMinute < raw.earliestMinute))) {
        add('INVALID_EVOLUTION_WINDOW', path, '演变规则需要 1 <= earliestMinute <= latestMinute（整数）。');
        return;
      }
      if (raw.when !== undefined) checkPredicate(raw.when, `${path}.when`);
      checkEffects(raw.effects, `${path}.effects`);
    });
    rawResponses.forEach((raw, index) => {
      const path = `${basePath}.consultResponses[${index}]`;
      if (!isRecord(raw) || !isText(raw.opinion) || !isText(raw.serviceId) || !serviceIds.has(raw.serviceId)) {
        add('INVALID_CONSULT_RESPONSE', path, '会诊响应需要 opinion 与已声明的 serviceId。');
        return;
      }
      checkEvidence(raw.evidence, `${path}.evidence`);
      if (raw.grantsActionKinds !== undefined) {
        if (!Array.isArray(raw.grantsActionKinds) || raw.grantsActionKinds.some((kind) => !isEnum(kind, CLINICAL_ACTION_KINDS))) add('INVALID_CONSULT_RESPONSE', `${path}.grantsActionKinds`, 'grantsActionKinds 含非法动作。');
      }
    });
    rawOutcomes.forEach((raw, index) => {
      if (!isRecord(raw) || !isText(raw.label)) add('INVALID_OUTCOME', `${basePath}.outcomes[${index}]`, '结局需要 label。');
    });
    rawTargets.forEach((raw, index) => {
      const path = `${basePath}.dispositionTargets[${index}]`;
      if (!isRecord(raw) || !isText(raw.label) || !isEnum(raw.kind, CLINICAL_DISPOSITION_KINDS)) {
        add('INVALID_DISPOSITION_TARGET', path, '处置目标需要 label 与合法 kind。');
        return;
      }
      if (raw.kind === 'discharge') {
        if (raw.targetDepartmentId !== undefined) add('INVALID_DISPOSITION_TARGET', `${path}.targetDepartmentId`, 'discharge 不应设置 targetDepartmentId。');
      } else if (!isText(raw.targetDepartmentId) || !departIds.has(raw.targetDepartmentId)) {
        add('UNKNOWN_DEPARTMENT', `${path}.targetDepartmentId`, '转诊/收治/转出目标科室未声明。');
      }
      if (raw.acceptance !== undefined) checkPredicate(raw.acceptance, `${path}.acceptance`);
      if (raw.requiredConsultServiceId !== undefined && (!isText(raw.requiredConsultServiceId) || !responseServiceIds.has(raw.requiredConsultServiceId))) {
        add('UNKNOWN_CONSULT_SERVICE', `${path}.requiredConsultServiceId`, '接收条件要求的会诊服务在本病例中不存在响应。');
      }
      if (!isInt(raw.decisionDelayMinutes, 1)) add('INVALID_DISPOSITION_TARGET', `${path}.decisionDelayMinutes`, 'decisionDelayMinutes 必须是 >=1 的整数。');
      if (!isText(raw.outcomeId) || !outcomeIds.has(raw.outcomeId)) add('UNKNOWN_OUTCOME', `${path}.outcomeId`, '接收结局未声明。');
      if (raw.rejectionOutcomeId !== undefined && (!isText(raw.rejectionOutcomeId) || !outcomeIds.has(raw.rejectionOutcomeId))) add('UNKNOWN_OUTCOME', `${path}.rejectionOutcomeId`, '拒绝结局未声明。');
    });

    if (rawCase.initialVitals !== undefined) {
      if (!isRecord(rawCase.initialVitals)) add('INVALID_CLINICAL_CASE', `${basePath}.initialVitals`, 'initialVitals 必须是对象。');
      else for (const [vitalId, value] of Object.entries(rawCase.initialVitals)) {
        const bounds = vitalBounds.get(vitalId);
        if (!bounds || !isFinite(value)) add('INVALID_VITAL_VALUE', `${basePath}.initialVitals.${vitalId}`, '体征未声明或数值非法。');
        else if ((bounds.min !== undefined && value < bounds.min) || (bounds.max !== undefined && value > bounds.max)) add('INVALID_VITAL_VALUE', `${basePath}.initialVitals.${vitalId}`, '初始值超出体征定义边界。');
      }
    }
    if (rawCase.initialFlags !== undefined) {
      if (!isRecord(rawCase.initialFlags) || Object.values(rawCase.initialFlags).some((value) => typeof value !== 'boolean')) add('INVALID_CLINICAL_CASE', `${basePath}.initialFlags`, 'initialFlags 必须是布尔值表。');
    }
    if (rawCase.initialFindingIds !== undefined && (!Array.isArray(rawCase.initialFindingIds) || rawCase.initialFindingIds.some((id) => !isText(id)))) {
      add('INVALID_CLINICAL_CASE', `${basePath}.initialFindingIds`, 'initialFindingIds 必须是非空字符串数组。');
    }
    void assessmentIds;
  }

  // 全局策略与规培岗位规则共享同一受限条件语法：不绑定具体病例的 flag/vital 及其组合。
  const checkPolicyPredicate = (raw: unknown, path: string, depth = 0): void => {
    if (depth > 32 || !isRecord(raw)) {
      add('INVALID_ESCALATION_RULE', path, 'when 必须是嵌套不超过 32 层的全局临床条件。');
      return;
    }
    if (raw.type === 'all' || raw.type === 'any') {
      if (!Array.isArray(raw.conditions)) add('INVALID_ESCALATION_RULE', `${path}.conditions`, 'conditions 必须是数组。');
      else raw.conditions.forEach((child, childIndex) => checkPolicyPredicate(child, `${path}.conditions[${childIndex}]`, depth + 1));
    } else if (raw.type === 'not') {
      checkPolicyPredicate(raw.condition, `${path}.condition`, depth + 1);
    } else if (raw.type === 'flag') {
      if (!isText(raw.flagId) || (raw.value !== undefined && typeof raw.value !== 'boolean')) add('INVALID_ESCALATION_RULE', path, 'flag 条件非法。');
    } else if (raw.type === 'vital') {
      if (!isText(raw.vitalId) || !vitalBounds.has(raw.vitalId) || !isEnum(raw.operator, COMPARISON_OPERATORS) || !isFinite(raw.value)) add('INVALID_ESCALATION_RULE', path, 'vital 条件非法。');
    } else {
      // 全局权限策略不绑定具体病例；finding/hypothesis/consult 属于病例局部条件，不能用于这里。
      add('INVALID_ESCALATION_RULE', path, '全局强制会诊规则只能使用 all / any / not / flag / vital。');
    }
  };
  if (isRecord(policy) && isText(policy.playerRoleId) && roleIds.has(policy.playerRoleId)) {
    const rawRules = arrayAt(policy, 'mandatoryEscalations', `${root}.permissionPolicy.mandatoryEscalations`);
    const ruleIds = new Set<string>();
    for (const [index, raw] of rawRules.entries()) {
      const path = `${root}.permissionPolicy.mandatoryEscalations[${index}]`;
      if (!isRecord(raw) || !isText(raw.id) || !isText(raw.reasonCode) || !isText(raw.requiredConsultServiceId) || !serviceIds.has(raw.requiredConsultServiceId) || !Array.isArray(raw.actionKinds) || raw.actionKinds.length === 0 || raw.actionKinds.some((kind) => !isEnum(kind, CLINICAL_ACTION_KINDS))) {
        add('INVALID_ESCALATION_RULE', path, '强制会诊规则需要 id、合法 actionKinds、reasonCode 与已声明 requiredConsultServiceId。');
        continue;
      }
      if (ruleIds.has(raw.id)) add('DUPLICATE_ESCALATION_RULE', `${path}.id`, `规则 "${raw.id}" 重复。`);
      ruleIds.add(raw.id);
      if (!schedulableServiceIds.has(raw.requiredConsultServiceId)) {
        add('UNSATISFIABLE_ESCALATION', path, `强制会诊规则 "${raw.id}" 要求服务 "${raw.requiredConsultServiceId}"，但该服务没有能容纳响应时间的可用时段。`);
      }
      // 强制会诊不是“提示后继续”：每个可被抽取的临床病例都必须有对应服务响应，
      // 且响应明确授予该规则覆盖的每个动作，否则规则一旦触发就永远无法解除。
      for (const [caseIndex, rawCase] of arrayAt(input, 'clinicalCases', `${root}.clinicalCases`).entries()) {
        if (!isRecord(rawCase)) continue;
        const responders = (Array.isArray(rawCase.consultResponses) ? rawCase.consultResponses : [])
          .filter((response): response is Record<string, unknown> =>
            isRecord(response) && response.serviceId === raw.requiredConsultServiceId,
          );
        const casePath = `${root}.clinicalCases[${caseIndex}]`;
        if (responders.length === 0) {
          add('UNSATISFIABLE_ESCALATION', casePath, `强制会诊规则 "${raw.id}" 要求服务 "${raw.requiredConsultServiceId}"，但本病例没有该服务的响应。`);
          continue;
        }
        const granted = new Set(
          responders.flatMap((response) =>
            Array.isArray(response.grantsActionKinds) ? response.grantsActionKinds : [],
          ),
        );
        for (const actionKind of raw.actionKinds) {
          if (!granted.has(actionKind)) {
            add('UNSATISFIABLE_ESCALATION', casePath, `强制会诊规则 "${raw.id}" 要求解除 "${String(actionKind)}" 的限制，但服务 "${raw.requiredConsultServiceId}" 的响应未授予该动作。`);
          }
        }
      }
      if (raw.when === undefined) continue;
      checkPolicyPredicate(raw.when, `${path}.when`);
    }
  }

  const rawTraining = input.training;
  if (rawTraining !== undefined) {
    if (!isRecord(rawTraining)) {
      add('INVALID_TRAINING_CATALOG', `${root}.training`, 'training 必须是对象。');
    } else {
      const trainingRoot = `${root}.training`;
      const playerRolePermissions =
        isRecord(policy) && isText(policy.playerRoleId)
          ? rolePermissions.get(policy.playerRoleId)
          : undefined;
      const readActionKinds = (
        raw: unknown,
        path: string,
        invalidCode: string,
      ): Set<ClinicalActionKind> => {
        const kinds = new Set<ClinicalActionKind>();
        if (!Array.isArray(raw)) {
          add(invalidCode, path, '动作白名单必须是数组。');
          return kinds;
        }
        for (const [index, kind] of raw.entries()) {
          if (!isEnum(kind, CLINICAL_ACTION_KINDS)) {
            add(invalidCode, `${path}[${index}]`, '未知的临床动作。');
          } else if (kinds.has(kind)) {
            add('DUPLICATE_TRAINING_PERMISSION', `${path}[${index}]`, `动作 "${kind}" 重复。`);
          } else {
            kinds.add(kind);
          }
        }
        return kinds;
      };

      const stagePermissions = new Map<string, Set<ClinicalActionKind>>();
      const rawStages = arrayAt(rawTraining, 'stages', `${trainingRoot}.stages`);
      for (const [index, raw] of rawStages.entries()) {
        const path = `${trainingRoot}.stages[${index}]`;
        if (
          !isRecord(raw) ||
          !isText(raw.id) ||
          !isText(raw.label) ||
          !Array.isArray(raw.permittedActionKinds)
        ) {
          add('INVALID_TRAINING_STAGE', path, '培训阶段必须有 id、label 与 permittedActionKinds 数组。');
          continue;
        }
        if (stagePermissions.has(raw.id)) {
          add('DUPLICATE_TRAINING_STAGE', `${path}.id`, `培训阶段 "${raw.id}" 重复。`);
          continue;
        }
        if (raw.description !== undefined && typeof raw.description !== 'string') {
          add('INVALID_TRAINING_STAGE', `${path}.description`, 'description 必须是字符串。');
        }
        const permissions = readActionKinds(
          raw.permittedActionKinds,
          `${path}.permittedActionKinds`,
          'INVALID_TRAINING_PERMISSION',
        );
        if (playerRolePermissions) {
          for (const kind of permissions) {
            if (!playerRolePermissions.has(kind)) {
              add(
                'TRAINING_PERMISSION_EXCEEDS_ROLE',
                `${path}.permittedActionKinds`,
                `阶段 "${raw.id}" 授予了主角角色没有的动作 "${kind}"。`,
              );
            }
          }
        }
        stagePermissions.set(raw.id, permissions);
      }

      const supervisorIds = new Set<string>();
      const rawSupervisors = arrayAt(rawTraining, 'supervisors', `${trainingRoot}.supervisors`);
      for (const [index, raw] of rawSupervisors.entries()) {
        const path = `${trainingRoot}.supervisors[${index}]`;
        if (
          !isRecord(raw) ||
          !isText(raw.id) ||
          !isText(raw.label) ||
          !isText(raw.roleLabel) ||
          !Array.isArray(raw.departmentIds)
        ) {
          add('INVALID_TRAINING_SUPERVISOR', path, '带教/上级必须有 id、label、roleLabel 与 departmentIds 数组。');
          continue;
        }
        if (supervisorIds.has(raw.id)) {
          add('DUPLICATE_TRAINING_SUPERVISOR', `${path}.id`, `带教/上级 "${raw.id}" 重复。`);
          continue;
        }
        supervisorIds.add(raw.id);
        if (raw.departmentIds.length === 0) {
          add('INVALID_TRAINING_SUPERVISOR', `${path}.departmentIds`, '至少声明一个所属科室。');
        }
        for (const [departmentIndex, departmentId] of raw.departmentIds.entries()) {
          if (!isText(departmentId) || !departIds.has(departmentId)) {
            add('UNKNOWN_DEPARTMENT', `${path}.departmentIds[${departmentIndex}]`, '带教/上级所属科室未声明。');
          }
        }
      }

      const poolIds = new Set<string>();
      const rawPools = arrayAt(rawTraining, 'casePools', `${trainingRoot}.casePools`);
      for (const [index, raw] of rawPools.entries()) {
        const path = `${trainingRoot}.casePools[${index}]`;
        if (
          !isRecord(raw) ||
          !isText(raw.id) ||
          !isText(raw.label) ||
          !Array.isArray(raw.clinicalCaseIds) ||
          raw.clinicalCaseIds.length === 0
        ) {
          add('INVALID_TRAINING_CASE_POOL', path, '培训病例池必须有 id、label 与非空的 clinicalCaseIds 数组。');
          continue;
        }
        if (poolIds.has(raw.id)) {
          add('DUPLICATE_TRAINING_CASE_POOL', `${path}.id`, `培训病例池 "${raw.id}" 重复。`);
          continue;
        }
        poolIds.add(raw.id);
        if (raw.description !== undefined && typeof raw.description !== 'string') {
          add('INVALID_TRAINING_CASE_POOL', `${path}.description`, 'description 必须是字符串。');
        }
        const seenCases = new Set<string>();
        for (const [caseIndex, caseId] of raw.clinicalCaseIds.entries()) {
          const casePath = `${path}.clinicalCaseIds[${caseIndex}]`;
          if (!isText(caseId) || !caseIds.has(caseId)) {
            add('UNKNOWN_CLINICAL_CASE', casePath, '培训病例池引用了未声明的临床病例。');
          } else if (seenCases.has(caseId)) {
            add('INVALID_TRAINING_CASE_POOL', casePath, `临床病例 "${caseId}" 在池内重复。`);
          } else {
            seenCases.add(caseId);
          }
        }
        if (raw.contentTags !== undefined) {
          if (
            !Array.isArray(raw.contentTags) ||
            raw.contentTags.some((tag) => !isText(tag)) ||
            new Set(raw.contentTags).size !== raw.contentTags.length
          ) {
            add('INVALID_TRAINING_CASE_POOL', `${path}.contentTags`, 'contentTags 必须是无重复的非空字符串数组。');
          }
        }
      }

      const rotationIds = new Set<string>();
      const rawRotations = arrayAt(rawTraining, 'rotations', `${trainingRoot}.rotations`);
      for (const [index, raw] of rawRotations.entries()) {
        const path = `${trainingRoot}.rotations[${index}]`;
        if (
          !isRecord(raw) ||
          !isText(raw.id) ||
          !isText(raw.label) ||
          !isText(raw.stageId) ||
          !isText(raw.departmentId) ||
          !Array.isArray(raw.supervisorIds) ||
          !Array.isArray(raw.permittedActionKinds) ||
          !Array.isArray(raw.unlockedCasePoolIds) ||
          !Array.isArray(raw.escalationRules)
        ) {
          add(
            'INVALID_TRAINING_ROTATION',
            path,
            '轮转岗位必须有 id、label、stageId、departmentId、supervisorIds、permittedActionKinds、unlockedCasePoolIds 与 escalationRules。',
          );
          continue;
        }
        if (rotationIds.has(raw.id)) {
          add('DUPLICATE_TRAINING_ROTATION', `${path}.id`, `轮转岗位 "${raw.id}" 重复。`);
          continue;
        }
        rotationIds.add(raw.id);
        if (raw.description !== undefined && typeof raw.description !== 'string') {
          add('INVALID_TRAINING_ROTATION', `${path}.description`, 'description 必须是字符串。');
        }
        const stageSet = stagePermissions.get(raw.stageId);
        if (!stageSet) {
          add('UNKNOWN_TRAINING_STAGE', `${path}.stageId`, '培训阶段未声明或结构非法。');
        }
        if (!departIds.has(raw.departmentId)) {
          add('UNKNOWN_DEPARTMENT', `${path}.departmentId`, '轮转科室未声明。');
        }
        if (raw.supervisorIds.length === 0) {
          add('INVALID_TRAINING_ROTATION', `${path}.supervisorIds`, '轮转岗位至少需要一位可联络的上级/带教。');
        }
        const rotationSupervisorIds = new Set<string>();
        for (const [supervisorIndex, supervisorId] of raw.supervisorIds.entries()) {
          const supervisorPath = `${path}.supervisorIds[${supervisorIndex}]`;
          if (!isText(supervisorId) || !supervisorIds.has(supervisorId)) {
            add('UNKNOWN_TRAINING_SUPERVISOR', supervisorPath, '带教/上级未声明。');
          } else if (rotationSupervisorIds.has(supervisorId)) {
            add('INVALID_TRAINING_ROTATION', supervisorPath, `带教/上级 "${supervisorId}" 重复。`);
          } else {
            rotationSupervisorIds.add(supervisorId);
          }
        }
        const rotationPermissions = readActionKinds(
          raw.permittedActionKinds,
          `${path}.permittedActionKinds`,
          'INVALID_TRAINING_PERMISSION',
        );
        for (const kind of rotationPermissions) {
          if (stageSet && !stageSet.has(kind)) {
            add(
              'TRAINING_PERMISSION_EXCEEDS_STAGE',
              `${path}.permittedActionKinds`,
              `轮转岗位 "${raw.id}" 的动作 "${kind}" 超出所属培训阶段白名单。`,
            );
          }
          if (playerRolePermissions && !playerRolePermissions.has(kind)) {
            add(
              'TRAINING_PERMISSION_EXCEEDS_ROLE',
              `${path}.permittedActionKinds`,
              `轮转岗位 "${raw.id}" 的动作 "${kind}" 超出主角角色白名单。`,
            );
          }
        }
        const unlockedPools = new Set<string>();
        for (const [poolIndex, poolId] of raw.unlockedCasePoolIds.entries()) {
          const poolPath = `${path}.unlockedCasePoolIds[${poolIndex}]`;
          if (!isText(poolId) || !poolIds.has(poolId)) {
            add('UNKNOWN_TRAINING_CASE_POOL', poolPath, '培训病例池未声明。');
          } else if (unlockedPools.has(poolId)) {
            add('INVALID_TRAINING_ROTATION', poolPath, `培训病例池 "${poolId}" 重复解锁。`);
          } else {
            unlockedPools.add(poolId);
          }
        }
        const seenEscalationIds = new Set<string>();
        for (const [ruleIndex, rawRule] of raw.escalationRules.entries()) {
          const rulePath = `${path}.escalationRules[${ruleIndex}]`;
          if (
            !isRecord(rawRule) ||
            !isText(rawRule.id) ||
            !isText(rawRule.reasonCode) ||
            !isText(rawRule.supervisorId) ||
            !isText(rawRule.requiredConsultServiceId) ||
            !serviceIds.has(rawRule.requiredConsultServiceId) ||
            !Array.isArray(rawRule.actionKinds) ||
            rawRule.actionKinds.length === 0 ||
            rawRule.actionKinds.some((kind) => !isEnum(kind, CLINICAL_ACTION_KINDS))
          ) {
            add(
              'INVALID_TRAINING_ESCALATION',
              rulePath,
              '岗位强制请示规则需要 id、非空合法 actionKinds、reasonCode、supervisorId 与已声明的 requiredConsultServiceId。',
            );
            continue;
          }
          if (seenEscalationIds.has(rawRule.id)) {
            add('DUPLICATE_TRAINING_ESCALATION', `${rulePath}.id`, `岗位规则 "${rawRule.id}" 重复。`);
            continue;
          }
          seenEscalationIds.add(rawRule.id);
          if (!supervisorIds.has(rawRule.supervisorId)) {
            add('UNKNOWN_TRAINING_SUPERVISOR', `${rulePath}.supervisorId`, '规则指定的带教/上级未声明。');
          } else if (!rotationSupervisorIds.has(rawRule.supervisorId)) {
            add(
              'TRAINING_ESCALATION_SUPERVISOR_NOT_IN_ROTATION',
              `${rulePath}.supervisorId`,
              '规则指定的带教/上级不在本岗位可联络名单中。',
            );
          }
          if (!schedulableServiceIds.has(rawRule.requiredConsultServiceId)) {
            add(
              'UNSATISFIABLE_TRAINING_ESCALATION',
              rulePath,
              `岗位规则 "${rawRule.id}" 要求服务 "${rawRule.requiredConsultServiceId}"，但该服务没有能容纳响应时间的可用时段。`,
            );
          }
          const ruleActionKinds = rawRule.actionKinds as ClinicalActionKind[];
          for (const [kindIndex, actionKind] of ruleActionKinds.entries()) {
            if (!rotationPermissions.has(actionKind)) {
              add(
                'TRAINING_ESCALATION_OUTSIDE_ROTATION',
                `${rulePath}.actionKinds[${kindIndex}]`,
                `岗位规则 "${rawRule.id}" 覆盖的动作 "${actionKind}" 不在本岗位基础白名单内，规则无法被触发。`,
              );
            }
          }
          // 与全局规则相同的保守静态门槛：每个可接触病例都必须有该服务的响应并授予规则动作，
          // 否则一旦患者满足 when，强制请示将永远无法解除。培训目录只做包级保证，不声称已限制为当前池。
          for (const [caseIndex, rawCase] of arrayAt(input, 'clinicalCases', `${root}.clinicalCases`).entries()) {
            if (!isRecord(rawCase)) continue;
            const responders = (Array.isArray(rawCase.consultResponses) ? rawCase.consultResponses : [])
              .filter((response): response is Record<string, unknown> =>
                isRecord(response) && response.serviceId === rawRule.requiredConsultServiceId,
              );
            const casePath = `${root}.clinicalCases[${caseIndex}]`;
            if (responders.length === 0) {
              add(
                'UNSATISFIABLE_TRAINING_ESCALATION',
                casePath,
                `岗位规则 "${rawRule.id}" 要求服务 "${rawRule.requiredConsultServiceId}"，但本病例没有该服务的响应。`,
              );
              continue;
            }
            const granted = new Set(
              responders.flatMap((response) =>
                Array.isArray(response.grantsActionKinds) ? response.grantsActionKinds : [],
              ),
            );
            for (const actionKind of ruleActionKinds) {
              if (!granted.has(actionKind)) {
                add(
                  'UNSATISFIABLE_TRAINING_ESCALATION',
                  casePath,
                  `岗位规则 "${rawRule.id}" 要求解除 "${actionKind}" 的限制，但服务 "${rawRule.requiredConsultServiceId}" 的响应未授予该动作。`,
                );
              }
            }
          }
          if (rawRule.when !== undefined) {
            checkPolicyPredicate(rawRule.when, `${rulePath}.when`);
          }
        }
      }

      const trainingPlanIds = new Set<string>();
      const rawTrainingPlans = arrayAt(rawTraining, 'plans', `${trainingRoot}.plans`);
      for (const [index, raw] of rawTrainingPlans.entries()) {
        const path = `${trainingRoot}.plans[${index}]`;
        if (
          !isRecord(raw) ||
          !isText(raw.id) ||
          !isText(raw.label) ||
          !Array.isArray(raw.rotationIds) ||
          raw.rotationIds.length === 0
        ) {
          add('INVALID_TRAINING_PLAN', path, '培训计划必须有 id、label 与非空的 rotationIds 数组。');
          continue;
        }
        if (trainingPlanIds.has(raw.id)) {
          add('DUPLICATE_TRAINING_PLAN', `${path}.id`, `培训计划 "${raw.id}" 重复。`);
          continue;
        }
        trainingPlanIds.add(raw.id);
        const seenRotations = new Set<string>();
        for (const [rotationIndex, rotationId] of raw.rotationIds.entries()) {
          const rotationPath = `${path}.rotationIds[${rotationIndex}]`;
          if (!isText(rotationId) || !rotationIds.has(rotationId)) {
            add('UNKNOWN_TRAINING_ROTATION', rotationPath, '培训计划引用了未声明的轮转岗位。');
          } else if (seenRotations.has(rotationId)) {
            add('INVALID_TRAINING_PLAN', rotationPath, `轮转岗位 "${rotationId}" 在计划内重复。`);
          } else {
            seenRotations.add(rotationId);
          }
        }
      }
      const entryPlanId = rawTraining.entryPlanId;
      if (!isText(entryPlanId) || !trainingPlanIds.has(entryPlanId)) {
        add('UNKNOWN_TRAINING_PLAN', `${trainingRoot}.entryPlanId`, '入口培训计划未声明或结构非法。');
      } else if (isText(input.entryScenePlanId)) {
        const entryScenePlanId = input.entryScenePlanId;
        const entryScenePlan = Array.isArray(input.scenePlans)
          ? input.scenePlans.find((item): item is RawRecord => isRecord(item) && item.id === entryScenePlanId)
          : undefined;
        if (!entryScenePlan || entryScenePlan.trainingPlanId !== entryPlanId) {
          add(
            'TRAINING_ENTRY_PLAN_MISMATCH',
            `${root}.entryScenePlanId`,
            '存在 training 时，入口场景计划必须绑定 training.entryPlanId。',
          );
        }
      }

      const seenAssignments = new Set<string>();
      const rawAssignments = arrayAt(
        rawTraining,
        'nightAssignments',
        `${trainingRoot}.nightAssignments`,
      );
      for (const [index, raw] of rawAssignments.entries()) {
        const path = `${trainingRoot}.nightAssignments[${index}]`;
        if (
          !isRecord(raw) ||
          !isText(raw.id) ||
          !isText(raw.label) ||
          !Array.isArray(raw.nightIds) ||
          raw.nightIds.length === 0 ||
          !Array.isArray(raw.planIds) ||
          raw.planIds.length === 0
        ) {
          add('INVALID_TRAINING_NIGHT_ASSIGNMENT', path, '夜班培训绑定必须有 id、label 与非空的 nightIds、planIds 数组。');
          continue;
        }
        if (seenAssignments.has(raw.id)) {
          add('DUPLICATE_TRAINING_NIGHT_ASSIGNMENT', `${path}.id`, `夜班培训绑定 "${raw.id}" 重复。`);
          continue;
        }
        seenAssignments.add(raw.id);
        const seenNights = new Set<string>();
        for (const [nightIndex, nightId] of raw.nightIds.entries()) {
          const nightPath = `${path}.nightIds[${nightIndex}]`;
          if (!isText(nightId)) {
            add('INVALID_TRAINING_NIGHT_ASSIGNMENT', nightPath, '夜班 id 必须是非空字符串。');
          } else if (knownNightIds && !knownNightIds.has(nightId)) {
            add('UNKNOWN_NIGHT', nightPath, `夜班 "${nightId}" 未在当前内容包声明。`);
          } else if (seenNights.has(nightId)) {
            add('INVALID_TRAINING_NIGHT_ASSIGNMENT', nightPath, `夜班 "${nightId}" 重复。`);
          } else {
            seenNights.add(nightId);
          }
        }
        const seenPlans = new Set<string>();
        for (const [planIndex, planId] of raw.planIds.entries()) {
          const planPath = `${path}.planIds[${planIndex}]`;
          if (!isText(planId) || !trainingPlanIds.has(planId)) {
            add('UNKNOWN_TRAINING_PLAN', planPath, '夜班培训绑定引用了未声明的培训计划。');
          } else if (seenPlans.has(planId)) {
            add('INVALID_TRAINING_NIGHT_ASSIGNMENT', planPath, `培训计划 "${planId}" 重复。`);
          } else {
            seenPlans.add(planId);
          }
        }
      }
    }
  }
  if (!isText(input.entryScenePlanId) || !planIds.has(input.entryScenePlanId)) {
    add('UNKNOWN_SCENE_PLAN', `${root}.entryScenePlanId`, '入口场景计划未声明。');
  }
  // 让调用方能依靠类型检查；这里只做结构校验的静态锚点。
  void (null as unknown as ClinicalCatalog | null);
  return issues;
}
