import type { ContentPack } from './schema';

/**
 * 开发占位包：只为验证“固定拍点 + 病例池 + 随机变体 + 事实/线索”接线。
 * 不是正式剧情、不是医学建议；所有病例必须由后续内容与医学审校工作包替换。
 */
export const CASE_POOL_PACK_ID = 'dev-case-pool-pack' as const;

const originalPlaceholderSource = {
  kind: 'original',
  attribution: '《规培医生》项目工程组（开发占位）',
  license: 'CC BY-NC-SA 4.0',
  notes: '本项目原创占位文本，未复制任何既有作品；不是真实病例。',
} as const;

const endNode = (id: string, title: string) => ({
  id,
  title,
  body: '[占位病例收尾] 此处只验证一例结束后会继续同夜队列，或回到固定拍点；不是正式剧情。',
  choices: [
    {
      id: `${id}-leave`,
      label: '[占位选项] 记录本例结束',
      outcome: { nextNodeId: null },
    },
  ],
});

export const casePoolDemoPack = {
  schemaVersion: 1,
  id: CASE_POOL_PACK_ID,
  version: '0.1.0',
  title: '规培医生｜病例池调度开发占位包（非正式剧情）',
  description:
    '工程联调占位包：第 1 夜为“固定接诊简报 → 单个病例池（2–3 例）→ 固定交班”；第 2 夜为“固定简报 → 两个各 2 例的病例池（共 4 例）→ 固定收尾”，含循环与开放停顿占位结局。所有文本、数值、诊断措辞与规则均为占位。',
  entryNightId: 'pool-night-01',
  scheduler: {
    defaultSeed: 0x4e53484f,
    // 占位病例不是已审校医学内容；仅本演示包显式放开 placeholder 状态。
    allowedReviewStatuses: ['placeholder'],
    weights: {
      severity: { routine: 1, urgent: 1.2, critical: 1.5 },
      rarity: { common: 1, uncommon: 0.8, rare: 0.5 },
      difficulty: { '1': 1.1, '2': 1, '3': 0.8, '4': 0.6, '5': 0.4 },
    },
  },
  variables: [
    {
      id: 'notesCollected',
      label: '占位记录数',
      description: '占位变量：完成病例记录时增加。',
      kind: 'number',
      initial: 0,
      min: 0,
      max: 99,
    },
  ],
  relationships: [
    {
      id: 'placeholder_senior',
      label: '占位带教关系',
      description: '占位关系值：仅用于演示跨夜累积与边界截断。',
      initial: 50,
      min: 0,
      max: 100,
    },
  ],
  clues: [
    {
      id: 'placeholder_pool_thread',
      label: '占位交接线索',
      description: '占位线索：在病例池遭遇中可能被记录，之后跨夜保留。',
    },
  ],
  facts: [
    {
      id: 'placeholder_intake_checked',
      label: '占位：完成过一次观察室记录',
      description: '占位事实：仅用于演示 fact.set、requiresFacts 与结局条件。',
      initial: false,
    },
  ],
  cases: [
    {
      id: 'case-observation',
      title: '[占位病例] 观察室记录',
      summary: '占位病例，不描述真实诊疗。',
      tags: ['round', 'documentation'],
      severity: 'routine',
      rarity: 'common',
      difficulty: 1,
      difficultyTier: 'standard',
      nightPhases: ['late', 'deep'],
      weight: 10,
      // 高频病房占位病例可连续两夜出现；其余四个病例保留 1–2 夜冷却。
      cooldownNights: 0,
      reviewStatus: 'placeholder',
      source: originalPlaceholderSource,
      variants: [
        {
          id: 'standard',
          label: '标准占位变体',
          weight: 2,
          entryNodeId: 'obs-start',
          nodes: [
            {
              id: 'obs-start',
              title: '[占位病例节点] 观察室记录 · 标准',
              body: '占位文本：这里只模拟病房记录选择，不含任何真实病例、诊疗建议或医学结论。',
              choices: [
                {
                  id: 'obs-record',
                  label: '[占位选项] 留下观察记录',
                  outcome: {
                    nextNodeId: 'obs-end',
                    effects: [
                      { type: 'variable.add', variableId: 'notesCollected', amount: 1 },
                      { type: 'variable.add', variableId: 'reputation', amount: 3 },
                      { type: 'relationship.add', relationshipId: 'placeholder_senior', amount: 2 },
                      { type: 'fact.set', factId: 'placeholder_intake_checked', value: true },
                    ],
                  },
                },
                {
                  id: 'obs-handover',
                  label: '[占位选项] 口头交接后继续',
                  outcome: {
                    nextNodeId: 'obs-end',
                    effects: [{ type: 'variable.add', variableId: 'fatigue', amount: 2 }],
                  },
                },
              ],
            },
            endNode('obs-end', '[占位病例节点] 观察室记录 · 结束'),
          ],
        },
        {
          id: 'with-history',
          label: '带既有事实的占位变体',
          weight: 1,
          conditions: { type: 'fact', factId: 'placeholder_intake_checked', value: true },
          entryNodeId: 'obs-known-start',
          nodes: [
            {
              id: 'obs-known-start',
              title: '[占位病例节点] 观察室记录 · 带既有事实',
              body: '占位文本：仅用于验证 fact 条件能筛选变体。',
              choices: [
                {
                  id: 'obs-known-record',
                  label: '[占位选项] 沿用已有记录',
                  outcome: {
                    nextNodeId: 'obs-known-end',
                    effects: [
                      { type: 'variable.add', variableId: 'notesCollected', amount: 2 },
                      { type: 'variable.add', variableId: 'reputation', amount: 4 },
                      { type: 'relationship.add', relationshipId: 'placeholder_senior', amount: 1 },
                    ],
                  },
                },
              ],
            },
            endNode('obs-known-end', '[占位病例节点] 观察室记录 · 结束'),
          ],
        },
      ],
    },
    {
      id: 'case-consult',
      title: '[占位病例] 会诊请求',
      summary: '占位病例，不描述真实诊疗。',
      tags: ['consult'],
      severity: 'urgent',
      rarity: 'uncommon',
      difficulty: 2,
      difficultyTier: 'standard',
      nightPhases: ['late', 'deep'],
      weight: 8,
      cooldownNights: 2,
      reviewStatus: 'placeholder',
      source: originalPlaceholderSource,
      variants: [
        {
          id: 'standard',
          entryNodeId: 'consult-start',
          nodes: [
            {
              id: 'consult-start',
              title: '[占位病例节点] 会诊请求 · 回应',
              body: '占位文本：这里只模拟一次会诊回应选择，不含真实病例或医学判断。',
              choices: [
                {
                  id: 'consult-respond',
                  label: '[占位选项] 回应会诊请求',
                  outcome: {
                    nextNodeId: 'consult-end',
                    effects: [
                      { type: 'variable.add', variableId: 'notesCollected', amount: 1 },
                      { type: 'variable.add', variableId: 'reputation', amount: 5 },
                      { type: 'relationship.add', relationshipId: 'placeholder_senior', amount: 2 },
                      { type: 'clue.discover', clueId: 'placeholder_pool_thread', note: '占位备注：会诊请求里提到的交接线索。' },
                    ],
                  },
                },
                {
                  id: 'consult-decline',
                  label: '[占位选项] 暂时搁置',
                  outcome: {
                    nextNodeId: 'consult-end',
                    effects: [
                      { type: 'variable.add', variableId: 'fear', amount: 2 },
                      { type: 'relationship.add', relationshipId: 'placeholder_senior', amount: -3 },
                    ],
                  },
                },
              ],
            },
            endNode('consult-end', '[占位病例节点] 会诊请求 · 结束'),
          ],
        },
      ],
    },
    {
      id: 'case-night-round',
      title: '[占位病例] 夜班查房',
      summary: '占位病例，不描述真实诊疗。',
      tags: ['round', 'handover'],
      severity: 'routine',
      rarity: 'common',
      difficulty: 1,
      difficultyTier: 'standard',
      nightPhases: ['late', 'deep'],
      weight: 10,
      // 高频病房占位病例可连续两夜出现；同夜仍然严格去重。
      cooldownNights: 0,
      reviewStatus: 'placeholder',
      source: originalPlaceholderSource,
      variants: [
        {
          id: 'standard',
          entryNodeId: 'round-start',
          nodes: [
            {
              id: 'round-start',
              title: '[占位病例节点] 夜班查房 · 节奏',
              body: '占位文本：这里只模拟夜班查房时的时间与记录取舍，不含真实诊疗。',
              choices: [
                {
                  id: 'round-full',
                  label: '[占位选项] 按流程完成本轮记录',
                  outcome: {
                    nextNodeId: 'round-end',
                    effects: [
                      { type: 'variable.add', variableId: 'notesCollected', amount: 1 },
                      { type: 'variable.add', variableId: 'fatigue', amount: 3 },
                      { type: 'relationship.add', relationshipId: 'placeholder_senior', amount: 1 },
                    ],
                  },
                },
                {
                  id: 'round-short',
                  label: '[占位选项] 缩短记录，留下休息时间',
                  outcome: {
                    nextNodeId: 'round-end',
                    effects: [
                      { type: 'variable.add', variableId: 'fear', amount: 2 },
                      { type: 'variable.add', variableId: 'fatigue', amount: 1 },
                    ],
                  },
                },
              ],
            },
            endNode('round-end', '[占位病例节点] 夜班查房 · 结束'),
          ],
        },
      ],
    },
    {
      id: 'case-urgent-call',
      title: '[占位病例] 夜间呼叫',
      summary: '占位病例，不描述真实诊疗。',
      tags: ['urgent', 'consult'],
      severity: 'critical',
      rarity: 'rare',
      difficulty: 3,
      difficultyTier: 'hard',
      nightPhases: ['late', 'deep'],
      weight: 6,
      cooldownNights: 2,
      reviewStatus: 'placeholder',
      source: originalPlaceholderSource,
      variants: [
        {
          id: 'standard',
          entryNodeId: 'urgent-start',
          nodes: [
            {
              id: 'urgent-start',
              title: '[占位病例节点] 夜间呼叫 · 响应',
              body: '占位文本：仅演示高严重度病例的加权抽取与响应分支，不是真实抢救流程。',
              choices: [
                {
                  id: 'urgent-assist',
                  label: '[占位选项] 立即前往协助',
                  outcome: {
                    nextNodeId: 'urgent-end',
                    effects: [
                      { type: 'variable.add', variableId: 'notesCollected', amount: 1 },
                      { type: 'variable.add', variableId: 'reputation', amount: 6 },
                      { type: 'variable.add', variableId: 'fatigue', amount: 4 },
                      { type: 'relationship.add', relationshipId: 'placeholder_senior', amount: 2 },
                    ],
                  },
                },
                {
                  id: 'urgent-escalate',
                  label: '[占位选项] 先呼叫上级同事',
                  outcome: {
                    nextNodeId: 'urgent-end',
                    effects: [
                      { type: 'variable.add', variableId: 'reputation', amount: 2 },
                      { type: 'relationship.add', relationshipId: 'placeholder_senior', amount: 1 },
                    ],
                  },
                },
              ],
            },
            endNode('urgent-end', '[占位病例节点] 夜间呼叫 · 结束'),
          ],
        },
      ],
    },
    {
      id: 'case-review',
      title: '[占位病例] 交接核对',
      summary: '占位病例，不描述真实诊疗。',
      tags: ['consult', 'documentation'],
      severity: 'urgent',
      rarity: 'uncommon',
      difficulty: 2,
      difficultyTier: 'standard',
      nightPhases: ['late', 'deep'],
      weight: 8,
      cooldownNights: 1,
      reviewStatus: 'placeholder',
      source: originalPlaceholderSource,
      variants: [
        {
          id: 'standard',
          entryNodeId: 'review-start',
          nodes: [
            {
              id: 'review-start',
              title: '[占位病例节点] 交接核对 · 核对',
              body: '占位文本：仅演示记录选择与关系变化，不含真实病例内容。',
              choices: [
                {
                  id: 'review-check',
                  label: '[占位选项] 逐项核对占位记录',
                  outcome: {
                    nextNodeId: 'review-end',
                    effects: [
                      { type: 'variable.add', variableId: 'notesCollected', amount: 1 },
                      { type: 'variable.add', variableId: 'reputation', amount: 2 },
                      { type: 'variable.add', variableId: 'fatigue', amount: 2 },
                    ],
                  },
                },
                {
                  id: 'review-defer',
                  label: '[占位选项] 留到交班前再核对',
                  outcome: {
                    nextNodeId: 'review-end',
                    effects: [
                      { type: 'variable.add', variableId: 'fear', amount: 1 },
                      { type: 'variable.add', variableId: 'fatigue', amount: 1 },
                    ],
                  },
                },
              ],
            },
            endNode('review-end', '[占位病例节点] 交接核对 · 结束'),
          ],
        },
      ],
    },
    {
      id: 'case-ward-message',
      title: '[占位病例] 病房留言',
      summary: '占位病例，不描述真实诊疗。',
      tags: ['handover', 'urgent'],
      severity: 'urgent',
      rarity: 'common',
      difficulty: 2,
      difficultyTier: 'standard',
      nightPhases: ['late', 'deep'],
      weight: 7,
      cooldownNights: 1,
      reviewStatus: 'placeholder',
      source: originalPlaceholderSource,
      variants: [
        {
          id: 'standard',
          entryNodeId: 'message-start',
          nodes: [
            {
              id: 'message-start',
              title: '[占位病例节点] 病房留言 · 回复',
              body: '占位文本：仅演示队列中另一例占位遭遇，不含真实病例内容。',
              choices: [
                {
                  id: 'message-answer',
                  label: '[占位选项] 回复并记录留言',
                  outcome: {
                    nextNodeId: 'message-end',
                    effects: [
                      { type: 'variable.add', variableId: 'notesCollected', amount: 1 },
                      { type: 'variable.add', variableId: 'fear', amount: 1 },
                      { type: 'relationship.add', relationshipId: 'placeholder_senior', amount: 2 },
                    ],
                  },
                },
                {
                  id: 'message-ignore',
                  label: '[占位选项] 暂不回复',
                  outcome: {
                    nextNodeId: 'message-end',
                    effects: [
                      { type: 'variable.add', variableId: 'fear', amount: 2 },
                      { type: 'relationship.add', relationshipId: 'placeholder_senior', amount: -1 },
                    ],
                  },
                },
              ],
            },
            endNode('message-end', '[占位病例节点] 病房留言 · 结束'),
          ],
        },
      ],
    },
  ],
  nights: [
    {
      id: 'pool-night-01',
      title: '[占位] 第 1 夜 · 分诊与病房',
      order: 1,
      entryNodeId: 'p1-brief',
      nextNightId: 'pool-night-02',
      nodes: [
        {
          id: 'p1-brief',
          title: '[占位节点] 接班简报',
          body: '占位文本：规培最后一周的合成夜班切片。这里只检查固定简报拍点，然后进入当晚病例池；它不代表完整多科室流程或正式剧情。',
          choices: [
            {
              id: 'p1-begin',
              label: '[占位选项] 开始接诊',
              outcome: {
                nextNodeId: 'p1-prep',
                effects: [{ type: 'variable.add', variableId: 'fatigue', amount: 2 }],
              },
            },
          ],
        },
        {
          id: 'p1-prep',
          title: '[占位节点] 简报结束',
          body: '占位文本：固定简报拍点结束，下一拍点将按权重从病例池抽取 2–3 例（开发占位）。',
          choices: [
            {
              id: 'p1-enter-pool',
              label: '[占位选项] 进入病例池',
              outcome: { nextNodeId: null },
            },
          ],
        },
        {
          id: 'p1-wrap',
          title: '[占位节点] 交班前收尾',
          body: '占位文本：本夜病例池已处理完，回到固定交班拍点；跨夜状态不会被清空。',
          choices: [
            {
              id: 'p1-sign',
              label: '[占位选项] 签字交班',
              outcome: {
                nextNodeId: null,
                effects: [
                  { type: 'variable.add', variableId: 'fatigue', amount: 2 },
                  { type: 'relationship.add', relationshipId: 'placeholder_senior', amount: 1 },
                ],
              },
            },
          ],
        },
      ],
      beats: [
        { id: 'p1-briefing', kind: 'scripted', title: '固定接班简报', entryNodeId: 'p1-brief' },
        {
          id: 'p1-late-pool',
          kind: 'case-pool',
          title: '晚段病例池（2–3 例）',
          phase: 'late',
          count: { min: 2, max: 3 },
        },
        { id: 'p1-handover', kind: 'scripted', title: '固定交班收尾', entryNodeId: 'p1-wrap' },
      ],
    },
    {
      id: 'pool-night-02',
      title: '[占位] 第 2 夜 · 续接与回环',
      order: 2,
      entryNodeId: 'p2-brief',
      nextNightId: null,
      nodes: [
        {
          id: 'p2-brief',
          title: '[占位节点] 第二夜简报',
          body: '占位文本：第二夜用两个各 2 例的病例池展示同夜多池配额，随后进入固定收尾。',
          choices: [
            {
              id: 'p2-begin',
              label: '[占位选项] 开始夜间查房',
              outcome: {
                nextNodeId: 'p2-ready',
                effects: [{ type: 'variable.add', variableId: 'fatigue', amount: 2 }],
              },
            },
          ],
        },
        {
          id: 'p2-ready',
          title: '[占位节点] 简报结束',
          body: '占位文本：接下来先进入“会诊/呼叫”池 2 例，再进入“查房/记录”池 2 例，整夜合计 4 例（开发占位）。',
          choices: [
            {
              id: 'p2-enter-pools',
              label: '[占位选项] 进入病例池',
              outcome: { nextNodeId: null },
            },
          ],
        },
        {
          id: 'p2-wrap',
          title: '[占位节点] 第二夜收尾',
          body: '占位文本：两池共 4 例结束。本夜结算会按优先级检查收束、循环与开放停顿条件。',
          choices: [
            {
              id: 'p2-finish',
              label: '[占位选项] 写完交班记录',
              outcome: {
                nextNodeId: null,
                effects: [{ type: 'variable.add', variableId: 'fatigue', amount: 2 }],
              },
            },
          ],
        },
      ],
      beats: [
        { id: 'p2-briefing', kind: 'scripted', title: '固定接班简报', entryNodeId: 'p2-brief' },
        {
          id: 'p2-consult-pool',
          kind: 'case-pool',
          title: '会诊与呼叫池（2 例）',
          phase: 'deep',
          count: { min: 2, max: 2 },
          filters: { tagsAny: ['consult', 'urgent'] },
        },
        {
          id: 'p2-ward-pool',
          kind: 'case-pool',
          title: '查房与记录池（2 例）',
          phase: 'deep',
          count: { min: 2, max: 2 },
          filters: { tagsAny: ['round', 'documentation', 'handover'] },
        },
        { id: 'p2-handover', kind: 'scripted', title: '固定交班收尾', entryNodeId: 'p2-wrap' },
      ],
    },
  ],
  endings: [
    {
      id: 'pool-final',
      kind: 'final',
      title: '[占位结局] 收束分支：占位记录充足',
      summary: '占位说明：第 2 夜结算且完成过占位观察记录（事实为真）并至少有 1 份占位记录时命中；这是开发用最低阈值，不是剧情目标。',
      nightId: 'pool-night-02',
      priority: 30,
      conditions: {
        type: 'all',
        conditions: [
          { type: 'fact', factId: 'placeholder_intake_checked', value: true },
          {
            type: 'compare',
            left: { kind: 'variable', id: 'notesCollected' },
            operator: 'gte',
            right: 1,
          },
        ],
      },
    },
    {
      id: 'pool-cycle',
      kind: 'cycle',
      title: '[占位结局] 循环分支：第二次回到第二夜',
      summary: '占位说明：第 2 夜结算且累计循环少于 2 时命中，保留跨夜状态并自动回到第二夜；达到上限后交给开放停顿。',
      nightId: 'pool-night-02',
      priority: 20,
      maxOccurrences: 2,
      nextNightId: 'pool-night-02',
      conditions: {
        type: 'compare',
        left: { kind: 'derived', id: 'loops' },
        operator: 'lt',
        right: 2,
      },
    },
    {
      id: 'pool-open',
      kind: 'open',
      title: '[占位结局] 开放停顿：夜班没有明确终点',
      summary: '占位说明：第 2 夜结算的兜底开放形态；玩家可停留在开放停顿，也可主动继续到下一轮第 2 夜。',
      nightId: 'pool-night-02',
      priority: 10,
      nextNightId: 'pool-night-02',
      conditions: {
        type: 'compare',
        left: { kind: 'derived', id: 'nightNumber' },
        operator: 'gte',
        right: 1,
      },
    },
  ],
} satisfies ContentPack;
