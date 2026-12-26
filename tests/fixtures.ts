import type { ContentPack } from '../src';

/** 一个可自然跨两夜、未声明任何结局的最小测试内容包。 */
export function naturalTwoNightPack(): ContentPack {
  return {
    schemaVersion: 1,
    id: 'test-natural-two-night',
    version: '1.0.0',
    title: '测试：自然续夜',
    entryNightId: 'n1',
    nights: [
      {
        id: 'n1',
        title: '测试第一夜',
        entryNodeId: 'start',
        nextNightId: 'n2',
        nodes: [
          {
            id: 'start',
            body: '测试节点一。',
            choices: [
              {
                id: 'finish',
                label: '结束第一夜',
                outcome: {
                  nextNodeId: null,
                  effects: [{ type: 'variable.add', variableId: 'fatigue', amount: 3 }],
                },
              },
            ],
          },
        ],
      },
      {
        id: 'n2',
        title: '测试第二夜',
        entryNodeId: 'start',
        nextNightId: null,
        nodes: [
          {
            id: 'start',
            body: '测试节点二。',
            choices: [
              {
                id: 'finish',
                label: '结束第二夜',
                outcome: { nextNodeId: null },
              },
            ],
          },
        ],
      },
    ],
    endings: [],
  };
}

/** 覆盖比较运算、剪裁、初始线索、多结局优先级与全部效果类型。 */
export function boundaryPack(): ContentPack {
  return {
    schemaVersion: 1,
    id: 'test-boundaries',
    version: '0.9.0',
    title: '测试：边界与优先级',
    entryNightId: 'n1',
    defaultNextNightId: null,
    variables: [
      {
        id: 'flag',
        label: '标记',
        kind: 'boolean',
        initial: false,
      },
      {
        id: 'stage',
        label: '阶段文本',
        kind: 'string',
        initial: 'initial',
      },
      {
        id: 'risk',
        label: '风险',
        kind: 'number',
        initial: 90,
        min: 0,
        max: 100,
      },
    ],
    relationships: [
      {
        id: 'mentor',
        label: '带教关系',
        initial: 95,
        min: 0,
        max: 100,
      },
    ],
    clues: [
      { id: 'ledger', label: '测试记录一' },
      { id: 'badge', label: '测试记录二' },
    ],
    initialState: {
      variables: { reputation: 55, flag: true, stage: 'seeded' },
      relationships: { mentor: 70 },
      clues: [{ clueId: 'ledger', status: 'open', note: '初始记录' }],
    },
    nights: [
      {
        id: 'n1',
        title: '测试夜',
        entryNodeId: 'start',
        nodes: [
          {
            id: 'start',
            body: '初始节点。',
            choices: [
              {
                id: 'apply-all',
                label: '结算全部效果',
                outcome: {
                  nextNodeId: null,
                  effects: [
                    { type: 'variable.add', variableId: 'reputation', amount: 60 },
                    { type: 'variable.add', variableId: 'fear', amount: -10 },
                    { type: 'variable.add', variableId: 'risk', amount: 25 },
                    { type: 'relationship.add', relationshipId: 'mentor', amount: 30 },
                    { type: 'variable.set', variableId: 'stage', value: 'settled' },
                    { type: 'variable.set', variableId: 'flag', value: false },
                    {
                      type: 'clue.discover',
                      clueId: 'badge',
                      note: '首次发现',
                    },
                    { type: 'clue.discover', clueId: 'ledger', note: '重复发现不重置状态' },
                    {
                      type: 'clue.update',
                      clueId: 'badge',
                      status: 'confirmed',
                      note: '已确认',
                    },
                    {
                      type: 'clue.update',
                      clueId: 'ledger',
                      status: 'dismissed',
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
    ],
    endings: [
      {
        id: 'low-priority',
        kind: 'open',
        title: '低优先级开放',
        priority: 1,
        conditions: { type: 'all', conditions: [] },
      },
      {
        id: 'high-priority-cycle',
        kind: 'cycle',
        title: '高优先级循环',
        priority: 50,
        nextNightId: 'n1',
        conditions: {
          type: 'all',
          conditions: [
            {
              type: 'compare',
              left: { kind: 'relationship', id: 'mentor' },
              operator: 'gte',
              right: 100,
            },
            {
              type: 'compare',
              left: { kind: 'derived', id: 'nightNumber' },
              operator: 'eq',
              right: 1,
            },
            { type: 'clue', clueId: 'badge', status: 'confirmed' },
          ],
        },
      },
      {
        id: 'same-priority-later',
        kind: 'final',
        title: '同优先级后声明',
        priority: 1,
        conditions: { type: 'clue', clueId: 'ledger', status: 'dismissed' },
      },
    ],
  };
}
