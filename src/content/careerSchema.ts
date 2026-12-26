import {
  CAREER_SCHEMA_VERSION,
  DEPARTMENT_KINDS,
  SHIFT_ACTIVITIES,
  SHIFT_KINDS,
  type DepartmentKind,
  type ShiftActivity,
  type ShiftKind,
} from '../domain/career';

export interface CareerCatalogIssue {
  code: string;
  severity: 'error';
  path: string;
  message: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPositiveInteger(value: unknown, maximum = Number.MAX_SAFE_INTEGER): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0 && (value as number) <= maximum;
}

/**
 * 校验规培医生排班目录（v1）。与旧 ContentPack 解耦，可独立用于内容草稿/编辑器；
 * 接入 ContentPack.career 前由 ARCH 另走 schema 变更与回归。
 */
export function validateCareerCatalog(
  input: unknown,
  path = 'career',
): CareerCatalogIssue[] {
  const issues: CareerCatalogIssue[] = [];
  const add = (code: string, issuePath: string, message: string): void => {
    issues.push({ code, severity: 'error', path: issuePath, message });
  };
  if (!isRecord(input)) {
    add('INVALID_CAREER_CATALOG', path, '排班目录必须是对象。');
    return issues;
  }
  if (input.schemaVersion !== CAREER_SCHEMA_VERSION) {
    add('INVALID_CAREER_VERSION', `${path}.schemaVersion`, '排班目录 schemaVersion 必须为 1。');
  }
  if (!isNonEmptyString(input.id)) {
    add('INVALID_CAREER_ID', `${path}.id`, '排班目录 id 必须是非空字符串。');
  }
  if (!isNonEmptyString(input.label)) {
    add('INVALID_CAREER_LABEL', `${path}.label`, '排班目录 label 必须是非空字符串。');
  }

  const stageIds = new Set<string>();
  const stageOrders = new Set<number>();
  if (!Array.isArray(input.stages) || input.stages.length === 0) {
    add('INVALID_CAREER_STAGES', `${path}.stages`, 'stages 必须是非空数组。');
  } else {
    input.stages.forEach((stage, index) => {
      const at = `${path}.stages[${index}]`;
      if (!isRecord(stage)) {
        add('INVALID_CAREER_STAGE', at, '阶段必须是对象。');
        return;
      }
      if (!isNonEmptyString(stage.id)) add('INVALID_CAREER_STAGE', `${at}.id`, '阶段 id 非法。');
      else if (stageIds.has(stage.id)) add('DUPLICATE_CAREER_STAGE', `${at}.id`, `阶段 "${stage.id}" 重复。`);
      else stageIds.add(stage.id);
      if (!isNonEmptyString(stage.label)) add('INVALID_CAREER_STAGE', `${at}.label`, '阶段 label 非法。');
      if (!Number.isSafeInteger(stage.order) || (stage.order as number) < 0) {
        add('INVALID_CAREER_STAGE', `${at}.order`, '阶段 order 必须是非负整数。');
      } else if (stageOrders.has(stage.order as number)) {
        add('DUPLICATE_CAREER_STAGE_ORDER', `${at}.order`, '阶段 order 不得重复。');
      } else {
        stageOrders.add(stage.order as number);
      }
      if (stage.summary !== undefined && typeof stage.summary !== 'string') {
        add('INVALID_CAREER_STAGE', `${at}.summary`, '阶段 summary 必须是字符串。');
      }
    });
  }

  const departmentIds = new Set<string>();
  if (!Array.isArray(input.departments) || input.departments.length === 0) {
    add('INVALID_CAREER_DEPARTMENTS', `${path}.departments`, 'departments 必须是非空数组。');
  } else {
    input.departments.forEach((department, index) => {
      const at = `${path}.departments[${index}]`;
      if (!isRecord(department)) {
        add('INVALID_CAREER_DEPARTMENT', at, '科室必须是对象。');
        return;
      }
      if (!isNonEmptyString(department.id)) add('INVALID_CAREER_DEPARTMENT', `${at}.id`, '科室 id 非法。');
      else if (departmentIds.has(department.id)) add('DUPLICATE_CAREER_DEPARTMENT', `${at}.id`, `科室 "${department.id}" 重复。`);
      else departmentIds.add(department.id);
      if (!isNonEmptyString(department.label)) add('INVALID_CAREER_DEPARTMENT', `${at}.label`, '科室 label 非法。');
      if (!DEPARTMENT_KINDS.includes(department.kind as DepartmentKind)) {
        add('INVALID_CAREER_DEPARTMENT_KIND', `${at}.kind`, '未知科室类型。');
      }
      if (department.summary !== undefined && typeof department.summary !== 'string') {
        add('INVALID_CAREER_DEPARTMENT', `${at}.summary`, '科室 summary 必须是字符串。');
      }
    });
  }

  const templateIds = new Map<string, { departmentId: string }>();
  if (!Array.isArray(input.shiftTemplates) || input.shiftTemplates.length === 0) {
    add('INVALID_CAREER_SHIFT_TEMPLATES', `${path}.shiftTemplates`, 'shiftTemplates 必须是非空数组。');
  } else {
    input.shiftTemplates.forEach((template, index) => {
      const at = `${path}.shiftTemplates[${index}]`;
      if (!isRecord(template)) {
        add('INVALID_CAREER_SHIFT_TEMPLATE', at, '班次模板必须是对象。');
        return;
      }
      let templateId: string | null = null;
      if (!isNonEmptyString(template.id)) add('INVALID_CAREER_SHIFT_TEMPLATE', `${at}.id`, '班次模板 id 非法。');
      else if (templateIds.has(template.id)) add('DUPLICATE_CAREER_SHIFT_TEMPLATE', `${at}.id`, `班次模板 "${template.id}" 重复。`);
      else templateId = template.id;
      if (!isNonEmptyString(template.label)) add('INVALID_CAREER_SHIFT_TEMPLATE', `${at}.label`, '班次模板 label 非法。');
      if (!SHIFT_KINDS.includes(template.kind as ShiftKind)) {
        add('INVALID_SHIFT_KIND', `${at}.kind`, '未知班次类型；夜班只是允许的类型之一。');
      }
      const departmentId = isNonEmptyString(template.departmentId) ? template.departmentId : null;
      if (!departmentId || !departmentIds.has(departmentId)) {
        add('UNKNOWN_SHIFT_DEPARTMENT', `${at}.departmentId`, '班次模板必须引用已声明科室。');
      }
      if (templateId && departmentId) templateIds.set(templateId, { departmentId });
      if (!isPositiveInteger(template.durationMinutes, 31 * 24 * 60)) {
        add('INVALID_SHIFT_DURATION', `${at}.durationMinutes`, '班次时长必须是 1–44640 之间的整数逻辑分钟。');
      }
      if (!Array.isArray(template.activities) || template.activities.length === 0) {
        add('INVALID_SHIFT_ACTIVITIES', `${at}.activities`, 'activities 必须是非空数组。');
      } else {
        const seenActivities = new Set<ShiftActivity>();
        template.activities.forEach((activity, activityIndex) => {
          if (!SHIFT_ACTIVITIES.includes(activity as ShiftActivity)) {
            add('INVALID_SHIFT_ACTIVITY', `${at}.activities[${activityIndex}]`, '未知班次活动类型。');
          } else if (seenActivities.has(activity as ShiftActivity)) {
            add('DUPLICATE_SHIFT_ACTIVITY', `${at}.activities[${activityIndex}]`, '班次活动类型不得重复。');
          } else {
            seenActivities.add(activity as ShiftActivity);
          }
        });
      }
      if (template.summary !== undefined && typeof template.summary !== 'string') {
        add('INVALID_CAREER_SHIFT_TEMPLATE', `${at}.summary`, '班次模板 summary 必须是字符串。');
      }
    });
  }

  const rotationIds = new Set<string>();
  if (!Array.isArray(input.rotations) || input.rotations.length === 0) {
    add('INVALID_CAREER_ROTATIONS', `${path}.rotations`, 'rotations 必须是非空数组。');
  } else {
    input.rotations.forEach((rotation, index) => {
      const at = `${path}.rotations[${index}]`;
      if (!isRecord(rotation)) {
        add('INVALID_CAREER_ROTATION', at, '轮转必须是对象。');
        return;
      }
      if (!isNonEmptyString(rotation.id)) add('INVALID_CAREER_ROTATION', `${at}.id`, '轮转 id 非法。');
      else if (rotationIds.has(rotation.id)) add('DUPLICATE_CAREER_ROTATION', `${at}.id`, `轮转 "${rotation.id}" 重复。`);
      else rotationIds.add(rotation.id);
      if (!isNonEmptyString(rotation.label)) add('INVALID_CAREER_ROTATION', `${at}.label`, '轮转 label 非法。');
      if (!isNonEmptyString(rotation.stageId) || !stageIds.has(rotation.stageId)) {
        add('UNKNOWN_ROTATION_STAGE', `${at}.stageId`, '轮转必须引用已声明阶段。');
      }
      const departmentId = isNonEmptyString(rotation.departmentId) ? rotation.departmentId : null;
      if (!departmentId || !departmentIds.has(departmentId)) {
        add('UNKNOWN_ROTATION_DEPARTMENT', `${at}.departmentId`, '轮转必须引用已声明科室。');
      }
      if (!Array.isArray(rotation.shiftTemplateIds) || rotation.shiftTemplateIds.length === 0) {
        add('INVALID_ROTATION_TEMPLATES', `${at}.shiftTemplateIds`, '轮转至少需要一个班次模板。');
      } else {
        rotation.shiftTemplateIds.forEach((templateId, templateIndex) => {
          const reference = templateIds.get(templateId as string);
          const referencePath = `${at}.shiftTemplateIds[${templateIndex}]`;
          if (!isNonEmptyString(templateId) || !reference) {
            add('UNKNOWN_ROTATION_TEMPLATE', referencePath, '轮转引用了未知班次模板。');
          } else if (departmentId && reference.departmentId !== departmentId) {
            add('ROTATION_TEMPLATE_DEPARTMENT_MISMATCH', referencePath, '班次模板必须属于轮转所在科室。');
          }
        });
      }
    });
  }

  if (!Array.isArray(input.track) || input.track.length === 0) {
    add('INVALID_CAREER_TRACK', `${path}.track`, 'track 必须是非空数组。');
  } else {
    let totalShifts = 0;
    input.track.forEach((block, index) => {
      const at = `${path}.track[${index}]`;
      if (!isRecord(block)) {
        add('INVALID_CAREER_TRACK_BLOCK', at, '轨道块必须是对象。');
        return;
      }
      if (!isNonEmptyString(block.rotationId) || !rotationIds.has(block.rotationId)) {
        add('UNKNOWN_TRACK_ROTATION', `${at}.rotationId`, '轨道引用了未知轮转。');
      } else {
        const rotation = (input.rotations as unknown[]).find(
          (item) => isRecord(item) && item.id === block.rotationId,
        ) as { shiftTemplateIds?: unknown } | undefined;
        if (Array.isArray(rotation?.shiftTemplateIds) && isPositiveInteger(block.repetitions)) {
          totalShifts += rotation.shiftTemplateIds.length * block.repetitions;
        }
      }
      if (!isPositiveInteger(block.repetitions, 1000)) {
        add('INVALID_TRACK_REPETITIONS', `${at}.repetitions`, 'repetitions 必须是 1–1000 的整数。');
      }
    });
    if (totalShifts > 20_000) {
      add('CAREER_TRACK_TOO_LONG', `${path}.track`, '展开后的班次总数不得超过 20000。');
    }
  }

  return issues;
}
