import type {
  ClinicalCatalog,
  ClinicalTrainingCatalog,
  ContentPack,
} from '../src';
import { naturalTwoNightPack } from './fixtures';

/**
 * 纯机制夹具：标签与数值只用于验证状态机，不对应任何真实病例、阈值或处置建议。
 * 正式内容必须由内容 Worker 编写并经医学信息审核 Worker 审核。
 */
export function clinicalCatalogFixture(): ClinicalCatalog {
  return {
    entryScenePlanId: 'plan-ed',
    departments: [
      { id: 'dept-ed', label: '占位科室·入口' },
      { id: 'dept-ward-a', label: '占位科室·病区 A' },
      { id: 'dept-ward-b', label: '占位科室·病区 B' },
      { id: 'dept-specialist', label: '占位科室·会诊' },
      { id: 'dept-lab', label: '占位科室·检查' },
    ],
    roles: [
      {
        id: 'resident',
        label: '占位角色·新人',
        permissions: [
          'assessment.perform',
          'investigation.order',
          'intervention.temporary',
          'reassessment.perform',
          'consult.request',
          'disposition.request',
        ],
      },
    ],
    permissionPolicy: {
      playerRoleId: 'resident',
      mandatoryEscalations: [
        {
          id: 'esc-placeholder',
          actionKinds: ['disposition.request'],
          when: { type: 'flag', flagId: 'unstable', value: true },
          requiredConsultServiceId: 'specialist-service',
          reasonCode: 'placeholder-mandatory-review',
        },
      ],
    },
    scenePlans: [
      {
        id: 'plan-ed',
        label: '占位计划·入口首诊',
        kind: 'emergency-first-contact',
        entryDepartmentId: 'dept-ed',
        reassessmentMinutes: 5,
      },
      {
        id: 'plan-rotation',
        label: '占位计划·轮转',
        kind: 'rotation',
        entryDepartmentId: 'dept-ed',
        rotationDepartmentIds: ['dept-ward-a', 'dept-ward-b'],
        reassessmentMinutes: 7,
      },
    ],
    vitalDefinitions: [
      { id: 'marker', label: '占位体征 M', unit: 'u', initial: 50, min: 0, max: 100 },
    ],
    consultServices: [
      {
        id: 'specialist-service',
        label: '占位会诊服务',
        departmentId: 'dept-specialist',
        availabilityWindows: [{ startMinute: 0, endMinute: 180 }],
        responseTimeMinutes: 8,
      },
    ],
    clinicalCases: [
      {
        id: 'clinical-placeholder',
        title: '占位临床机制样本',
        summary: '仅验证时间、证据与规则机制。',
        reviewStatus: 'placeholder',
        source: { kind: 'original', attribution: '夜班未结束·工程夹具', license: 'CC BY-NC-SA 4.0' },
        chiefComplaint: '占位主诉文本（非医学内容）',
        ownerDepartmentId: 'dept-ward-a',
        suspectedDepartmentIds: ['dept-ward-a', 'dept-specialist'],
        crossDepartmentTags: ['placeholder-cross-dept'],
        initialVitals: { marker: 40 },
        initialFlags: { unstable: true, trigger: false, deteriorated: false },
        initialFindingIds: ['finding-initial'],
        historyAndExams: [
          {
            id: 'history-placeholder',
            kind: 'history',
            label: '占位病史采集',
            durationMinutes: 5,
            findings: ['finding-history'],
            evidence: [{ hypothesisId: 'hyp-a', weight: 2 }, { hypothesisId: 'hyp-b', weight: 1 }],
          },
          {
            id: 'exam-placeholder',
            kind: 'exam',
            label: '占位查体',
            durationMinutes: 4,
            findings: ['finding-exam'],
            evidence: [{ hypothesisId: 'hyp-a', weight: 1 }],
          },
        ],
        investigations: [
          {
            id: 'lab-repeat',
            label: '占位检查·可复检',
            performingDepartmentId: 'dept-lab',
            durationMinutes: 1,
            resultDelayMinutes: 4,
            allowsRepeat: true,
            resultsByAttempt: ['result-negative', 'result-positive'],
            maxOrdersPerEncounter: 3,
          },
          {
            id: 'lab-other',
            label: '占位检查·另一项',
            performingDepartmentId: 'dept-lab',
            durationMinutes: 0,
            resultDelayMinutes: 3,
            allowsRepeat: false,
            resultsByAttempt: ['result-uncertain'],
          },
        ],
        results: [
          {
            id: 'result-negative',
            label: '占位报告·A',
            status: 'negative',
            audit: 'false-negative',
            evidence: [{ hypothesisId: 'hyp-a', weight: -1 }],
          },
          {
            id: 'result-positive',
            label: '占位报告·B',
            status: 'positive',
            audit: 'true-positive',
            evidence: [{ hypothesisId: 'hyp-a', weight: 3 }],
          },
          {
            id: 'result-uncertain',
            label: '占位报告·C',
            status: 'indeterminate',
            audit: 'uncertain',
            evidence: [{ hypothesisId: 'hyp-b', weight: 2 }],
          },
        ],
        hypotheses: [
          { id: 'hyp-a', label: '占位假设 A', initialScore: 0, againstAt: 0, supportedAt: 4, excludedAt: -3 },
          { id: 'hyp-b', label: '占位假设 B', initialScore: 0, supportedAt: 2, againstAt: -1, excludedAt: -4 },
        ],
        interventions: [
          {
            id: 'supportive-placeholder',
            label: '占位临时处置',
            durationMinutes: 3,
            effects: [
              { type: 'vital.add', vitalId: 'marker', amount: 10 },
              { type: 'flag.set', flagId: 'trigger', value: true },
            ],
          },
        ],
        evolutionRules: [
          {
            id: 'delayed-change',
            label: '占位延迟变化',
            earliestMinute: 20,
            latestMinute: 30,
            when: { type: 'flag', flagId: 'trigger', value: true },
            effects: [
              { type: 'vital.add', vitalId: 'marker', amount: -30 },
              { type: 'flag.set', flagId: 'deteriorated', value: true },
            ],
          },
          {
            id: 'expires-placeholder',
            label: '占位过期变化',
            earliestMinute: 8,
            latestMinute: 12,
            when: { type: 'flag', flagId: 'never-set', value: true },
            effects: [{ type: 'vital.set', vitalId: 'marker', value: 0 }],
          },
        ],
        consultResponses: [
          {
            id: 'response-specialist',
            serviceId: 'specialist-service',
            opinion: '占位会诊意见（非医学内容）',
            evidence: [{ hypothesisId: 'hyp-b', weight: 2 }],
            grantsActionKinds: ['disposition.request'],
          },
        ],
        outcomes: [
          { id: 'outcome-admit', label: '占位结局·接收' },
          { id: 'outcome-reject', label: '占位结局·暂未接收' },
        ],
        dispositionTargets: [
          {
            id: 'target-ward-a',
            label: '占位目标·病区 A',
            kind: 'admit',
            targetDepartmentId: 'dept-ward-a',
            acceptance: {
              type: 'all',
              conditions: [
                { type: 'flag', flagId: 'trigger', value: true },
                { type: 'vital', vitalId: 'marker', operator: 'gte', value: 30 },
              ],
            },
            requiredConsultServiceId: 'specialist-service',
            decisionDelayMinutes: 7,
            outcomeId: 'outcome-admit',
            rejectionOutcomeId: 'outcome-reject',
          },
        ],
      },
    ],
  };
}

/** 用于集成/存档测试的最小包：沿用自然两夜，再挂一个病例池来源与临床目录。 */
export function packWithClinicalFixture(): ContentPack {
  const pack = naturalTwoNightPack();
  return {
    ...pack,
    id: 'test-clinical-fixture',
    version: '0.3.0',
    defaultNextNightId: null,
    clinical: clinicalCatalogFixture(),
    cases: [
      {
        id: 'pool-placeholder',
        title: '占位病例池条目',
        summary: '仅验证桥接字段。',
        tags: ['placeholder'],
        severity: 'routine',
        rarity: 'common',
        difficulty: 1,
        nightPhases: ['any'],
        weight: 1,
        cooldownNights: 0,
        reviewStatus: 'placeholder',
        source: { kind: 'original', attribution: '夜班未结束·工程夹具', license: 'CC BY-NC-SA 4.0' },
        clinicalCaseId: 'clinical-placeholder',
        variants: [
          {
            id: 'v1',
            label: '占位变体',
            weight: 1,
            entryNodeId: 'pool-node-placeholder',
            nodes: [
              {
                id: 'pool-node-placeholder',
                title: '占位节点',
                body: '仅用于验证病例池链接。',
                choices: [
                  {
                    id: 'c1',
                    label: '结束占位节点',
                    outcome: { nextNodeId: null },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

/**
 * 规培轮转夹具：所有文本、权重与时间都是机制占位，不对应真实培训制度或医疗建议。
 * 三站顺序：观察阶段病区 A → 监督阶段入口科室 → 监督阶段专科（岗位白名单更宽且启用岗位请示）。
 */
export function trainingCatalogFixture(): ClinicalCatalog {
  const base = clinicalCatalogFixture();
  const baseCase = base.clinicalCases[0]!;
  const training: ClinicalTrainingCatalog = {
    entryPlanId: 'plan-placeholder-training',
    stages: [
      {
        id: 'stage-observing',
        label: '占位培训阶段·观察',
        description: '仅验证阶段白名单，不等同于任何真实规培制度。',
        permittedActionKinds: [
          'assessment.perform',
          'investigation.order',
          'reassessment.perform',
          'consult.request',
        ],
      },
      {
        id: 'stage-supervised',
        label: '占位培训阶段·监督下',
        permittedActionKinds: [
          'assessment.perform',
          'investigation.order',
          'intervention.temporary',
          'reassessment.perform',
          'consult.request',
          'disposition.request',
        ],
      },
    ],
    supervisors: [
      {
        id: 'supervisor-a',
        label: '占位带教·病区',
        roleLabel: '占位值班带教',
        departmentIds: ['dept-ward-a', 'dept-ed'],
      },
      {
        id: 'supervisor-b',
        label: '占位上级·专科',
        roleLabel: '占位专科上级',
        departmentIds: ['dept-specialist'],
      },
    ],
    rotations: [
      {
        id: 'rotation-ward-a',
        label: '占位岗位·病区 A 观察',
        stageId: 'stage-observing',
        departmentId: 'dept-ward-a',
        supervisorIds: ['supervisor-a'],
        permittedActionKinds: [
          'assessment.perform',
          'investigation.order',
          'reassessment.perform',
          'consult.request',
        ],
        escalationRules: [],
        unlockedCasePoolIds: ['pool-ward-a'],
      },
      {
        id: 'rotation-ed',
        label: '占位岗位·入口科室跟班',
        stageId: 'stage-supervised',
        departmentId: 'dept-ed',
        supervisorIds: ['supervisor-a'],
        permittedActionKinds: [
          'assessment.perform',
          'investigation.order',
          'intervention.temporary',
          'reassessment.perform',
          'consult.request',
        ],
        escalationRules: [],
        unlockedCasePoolIds: [],
      },
      {
        id: 'rotation-specialist',
        label: '占位岗位·专科轮转',
        stageId: 'stage-supervised',
        departmentId: 'dept-specialist',
        supervisorIds: ['supervisor-a', 'supervisor-b'],
        permittedActionKinds: [
          'assessment.perform',
          'investigation.order',
          'intervention.temporary',
          'reassessment.perform',
          'consult.request',
          'disposition.request',
        ],
        escalationRules: [
          {
            id: 'training-rule-placeholder',
            actionKinds: ['intervention.temporary'],
            when: { type: 'flag', flagId: 'training-gate', value: true },
            supervisorId: 'supervisor-b',
            requiredConsultServiceId: 'specialist-service',
            reasonCode: 'placeholder-training-escalation',
          },
        ],
        unlockedCasePoolIds: ['pool-specialist'],
      },
    ],
    plans: [
      {
        id: 'plan-placeholder-training',
        label: '占位培训计划·三站',
        rotationIds: ['rotation-ward-a', 'rotation-ed', 'rotation-specialist'],
      },
    ],
    casePools: [
      {
        id: 'pool-ward-a',
        label: '占位培训池·观察站',
        description: '仅验证解锁查询。',
        clinicalCaseIds: ['clinical-placeholder'],
        contentTags: ['placeholder'],
      },
      {
        id: 'pool-specialist',
        label: '占位培训池·专科站',
        description: '仅验证解锁查询，不表示真实病种分布。',
        clinicalCaseIds: ['clinical-placeholder'],
      },
    ],
    nightAssignments: [
      {
        id: 'assignment-n1',
        label: '占位夜班培训安排',
        nightIds: ['n1'],
        planIds: ['plan-placeholder-training'],
      },
    ],
  };
  return {
    ...base,
    entryScenePlanId: 'plan-training',
    scenePlans: [
      ...base.scenePlans,
      {
        id: 'plan-training',
        label: '占位计划·培训轮转',
        kind: 'rotation',
        entryDepartmentId: 'dept-ward-a',
        trainingPlanId: 'plan-placeholder-training',
        reassessmentMinutes: 5,
      },
    ],
    clinicalCases: [
      {
        ...baseCase,
        initialFlags: { ...baseCase.initialFlags, 'training-gate': true },
        consultResponses: baseCase.consultResponses.map((response) =>
          response.serviceId === 'specialist-service'
            ? {
                ...response,
                grantsActionKinds: [
                  ...(response.grantsActionKinds ?? []),
                  'intervention.temporary' as const,
                ],
              }
            : response,
        ),
      },
    ],
    training,
  };
}

export function packWithTrainingFixture(): ContentPack {
  return {
    ...packWithClinicalFixture(),
    id: 'test-training-fixture',
    version: '0.4.0',
    clinical: trainingCatalogFixture(),
  };
}
