import type { ContentPack } from './schema';

/**
 * 开发占位包：只验证多夜、线索与三种结束形态的接线，不是正式剧情或医学内容。
 * 正式内容由独立内容包替换；UI 必须显式展示本包的“开发占位”标记。
 */
export const PLACEHOLDER_PACK_ID = 'dev-placeholder-pack' as const;

export const placeholderPack = {
  schemaVersion: 1,
  id: PLACEHOLDER_PACK_ID,
  version: '0.1.0',
  title: '规培医生｜早期夜班切片开发占位包（非正式剧情）',
  description:
    '仅用于工程联调：两段占位夜班、一条占位线索、三个占位结局。所有文本、数值与规则均为占位，须由内容与医学审校工作包替换。',
  entryNightId: 'night-01',
  variables: [
    {
      id: 'notesCollected',
      label: '占位记录数',
      description: '仅用于演示内容包变量可跨夜累积。',
      kind: 'number',
      initial: 0,
      min: 0,
      max: 99,
    },
  ],
  relationships: [
    {
      id: 'placeholder_colleague',
      label: '占位同事关系',
      description: '仅用于演示关系数值与边界截断。',
      initial: 50,
      min: 0,
      max: 100,
    },
  ],
  clues: [
    {
      id: 'placeholder_clue',
      label: '占位线索',
      description: '仅用于验证线索可被发现、更新并跨夜保留。',
    },
  ],
  nights: [
    {
      id: 'night-01',
      title: '[占位] 第 1 夜 · 交接',
      order: 1,
      entryNodeId: 'n1-start',
      nextNightId: 'night-02',
      nodes: [
        {
          id: 'n1-start',
          title: '[占位节点] 交接台',
          body:
            '这是开发占位文本，不是剧情。此处只模拟一次“记录 / 跳过”的选择，用来检查变量与线索是否写入跨夜状态。',
          choices: [
            {
              id: 'record',
              label: '[占位选项] 留下记录',
              outcome: {
                nextNodeId: 'n1-followup',
                effects: [
                  { type: 'variable.add', variableId: 'notesCollected', amount: 1 },
                  { type: 'relationship.add', relationshipId: 'placeholder_colleague', amount: 5 },
                  { type: 'clue.discover', clueId: 'placeholder_clue', note: '占位备注：已在第 1 夜记录。' },
                  { type: 'variable.add', variableId: 'fear', amount: 5 },
                ],
              },
            },
            {
              id: 'skip',
              label: '[占位选项] 暂不记录',
              outcome: {
                nextNodeId: 'n1-followup',
                effects: [{ type: 'variable.add', variableId: 'fatigue', amount: 5 }],
              },
            },
          ],
        },
        {
          id: 'n1-followup',
          title: '[占位节点] 本夜收尾',
          body: '占位文本：这一步只负责让第一夜自然结束。是否存下“占位线索”，会改变第二夜可选的选项与可命中的结局。',
          choices: [
            {
              id: 'end-night',
              label: '[占位选项] 进入下一夜',
              outcome: {
                nextNodeId: null,
                effects: [{ type: 'variable.add', variableId: 'fatigue', amount: 5 }],
              },
            },
          ],
        },
      ],
    },
    {
      id: 'night-02',
      title: '[占位] 第 2 夜 · 续接',
      order: 2,
      entryNodeId: 'n2-start',
      // 未命中结局时自然收束为开放停顿；只有 open / cycle 结局才显式给出下一夜。
      nextNightId: null,
      nodes: [
        {
          id: 'n2-start',
          title: '[占位节点] 第二夜检查点',
          body:
            '这里是第二段占位夜班。所有数值、线索和已出现的结局都由引擎从跨夜状态读取，界面没有写死单夜流程。',
          choices: [
            {
              id: 'confirm',
              label: '[占位选项] 确认占位线索',
              conditions: { type: 'clue', clueId: 'placeholder_clue' },
              outcome: {
                nextNodeId: null,
                effects: [
                  { type: 'clue.update', clueId: 'placeholder_clue', status: 'confirmed', note: '占位备注：已在第 2 夜确认。' },
                  { type: 'variable.add', variableId: 'fatigue', amount: 5 },
                ],
              },
            },
            {
              id: 'claim',
              label: '[占位选项] 借助占位线索争取声誉',
              conditions: { type: 'clue', clueId: 'placeholder_clue' },
              outcome: {
                nextNodeId: null,
                effects: [{ type: 'variable.add', variableId: 'reputation', amount: 15 }],
              },
            },
            {
              id: 'wait',
              label: '[占位选项] 暂不处理，交班',
              outcome: { nextNodeId: null },
            },
          ],
        },
      ],
    },
  ],
  endings: [
    {
      id: 'placeholder-final',
      kind: 'final',
      title: '[占位结局] 收束分支：声誉达标',
      summary: '占位说明：仅当在第二夜结算且声誉为 60 或以上时命中；不表示正式故事的固定结局。',
      nightId: 'night-02',
      priority: 30,
      conditions: {
        type: 'compare',
        left: { kind: 'variable', id: 'reputation' },
        operator: 'gte',
        right: 60,
      },
    },
    {
      id: 'placeholder-cycle',
      kind: 'cycle',
      title: '[占位结局] 循环分支：第二次回到同一夜',
      summary: '占位说明：线索已确认、尚未完成两轮循环时回到第二夜；第三次结算不再命中它，避免无限强制循环。',
      nightId: 'night-02',
      priority: 20,
      maxOccurrences: 2,
      nextNightId: 'night-02',
      conditions: {
        type: 'all',
        conditions: [
          { type: 'clue', clueId: 'placeholder_clue', status: 'confirmed' },
          {
            type: 'compare',
            left: { kind: 'derived', id: 'loops' },
            operator: 'lt',
            right: 2,
          },
        ],
      },
    },
    {
      id: 'placeholder-open',
      kind: 'open',
      title: '[占位结局] 开放停顿：夜班没有明确终点',
      summary: '占位说明：第二夜结算、线索已发现但未触发更高优先级结局时进入开放停顿，玩家可主动继续。',
      nightId: 'night-02',
      priority: 10,
      nextNightId: 'night-02',
      conditions: { type: 'clue', clueId: 'placeholder_clue' },
    },
  ],
} satisfies ContentPack;
