import type { CareerSlicePack } from '../career/slice';

/**
 * v0.10 职业主线可玩切片的合成示例（ARCH，D-024）。
 *
 * 全部文本只用于验证“排班班次 → 选择 → 确定性结果 → 确认复盘 → 跨班次长期
 * 状态”的流程，是工程占位而非正式剧情、医院制度、临床决策或医学结论。
 * 每个遭遇都绑定 demoCareerCatalog 中实际排入轨道的班次模板。
 */
export const demoCareerSlicePack: CareerSlicePack = {
  schemaVersion: 1,
  id: 'demo-career-final-week-slice',
  version: '1.0.0',
  catalogId: 'demo-resident-final-week',
  label: '《规培医生》职业主线 · 规培最后一周合成试玩切片',
  disclaimer:
    '全合成工程占位：本切片的班次遭遇、选择反馈、数值变化均为试玩流程示例，不是正式剧情、真实医院制度、医疗建议或医学结论。具体病例与临床机制尚未接入此切片。',
  startingStats: { trust: 50, reputation: 50, fatigue: 20 },
  encounters: [
    {
      id: 'slice-er-day-first-notes',
      shiftTemplateId: 'er-day',
      title: '白班开场：三张不同颜色的占位便签',
      body: '你刚在急诊一线白班签到，任务板已经贴了三张颜色不同的便签。它们没有真实医学含义，只用来试玩你在繁忙开场里的取舍。',
      choices: [
        {
          id: 'check-first',
          label: '先逐项核对便签，再决定顺序',
          detail: '把不确定的内容圈出来，照流程开局。',
          effects: { trust: 2, reputation: 1, fatigue: 3 },
          outcome: '同组同事看见你的清单，知道该从哪里接手核对。',
        },
        {
          id: 'visible-first',
          label: '先挑最显眼的一张做完',
          effects: { reputation: 2, trust: -1, fatigue: 4 },
          outcome: '你很快清空了最显眼的位置，但其余便签仍需要别人补问。',
        },
        {
          id: 'ask-senior',
          label: '把不确定的条目列给当班上级确认',
          detail: '先明确自己的权限边界。',
          effects: { trust: 3, fatigue: 1 },
          outcome: '你把边界写清楚再行动，团队知道哪些事仍需要一起确认。',
        },
      ],
    },
    {
      id: 'slice-er-night-blinking-lamp',
      shiftTemplateId: 'er-night',
      title: '夜班开场：一盏闪烁的占位灯',
      body: '急诊夜班还很长，走廊尽头的一盏占位灯不停闪烁。真正要处理的只是一个没有医学含义的合成任务卡，而你的体力正在被夜色慢慢计费。',
      choices: [
        {
          id: 'document-and-pair',
          label: '按流程核对、留痕，再请同组协作',
          effects: { trust: 2, reputation: 1, fatigue: 5 },
          outcome: '每一步都有记录，也有人与你交叉确认，只是夜里多花了几分精力。',
        },
        {
          id: 'carry-alone',
          label: '不打扰别人，一个人硬扛下全部',
          detail: '只有精力还撑得住时，才能选择独自包揽。',
          effects: { trust: -2, fatigue: 9 },
          outcome: '进度暂时握在你手里，但没人知道还剩下多少，疲劳也明显攀升。',
          requires: { fatigue: { max: 60 } },
        },
        {
          id: 'breathe-then-continue',
          label: '先安排短暂休息，再按优先级逐项推进',
          effects: { trust: 1, reputation: -1, fatigue: -3 },
          outcome: '你没有把困倦藏起来，而是留出喘息，按顺序继续。有人觉得节奏慢了半拍。',
        },
      ],
    },
    {
      id: 'slice-er-handover-blank-lines',
      shiftTemplateId: 'er-handover',
      title: '交接台：空白的三行记录',
      body: '白班与夜班在同一张交接台上碰面。轮到你补全三行占位记录：写细会多花几分钟，写少会让人多问一句。',
      choices: [
        {
          id: 'write-clearly',
          label: '把已做、未做与下一步都写清楚',
          effects: { trust: 2, reputation: 1, fatigue: 2 },
          outcome: '下一班接过记录时没有反复追问，你的交接清楚而稳当。',
        },
        {
          id: 'short-summary',
          label: '只留最短的摘要，赶着去下一项',
          effects: { reputation: 1, trust: -1, fatigue: 1 },
          outcome: '摘要看起来利落，但同组同事不得不再核对一遍空白处。',
        },
        {
          id: 'team-voice',
          label: '请同组先核对，再代表小组口头补充',
          detail: '需要团队已经对你形成足够信任。',
          effects: { trust: 2, reputation: 2, fatigue: 2 },
          outcome: '你没有把团队的功劳说成自己的，交接台前的补充也更有分量。',
          requires: { trust: { min: 55 } },
        },
      ],
    },
    {
      id: 'slice-cardiology-day-whiteboard',
      shiftTemplateId: 'cardiology-day',
      title: '心内科白班：陌生的白板',
      body: '轮转到心血管内科的第一个白班，你面对一块排满缩写的占位白板。这里没有真实诊疗内容，只有如何熟悉新流程的合成情境。',
      choices: [
        {
          id: 'checklist',
          label: '按检查清单逐项确认，先弄清规则',
          effects: { trust: 2, reputation: 1, fatigue: 2 },
          outcome: '你用清单把陌生流程拆成小步，虽然不快，却没有漏掉明显的起点。',
        },
        {
          id: 'ask-rhythm',
          label: '主动向同事请教本轮的协作习惯',
          effects: { trust: 3, fatigue: 1 },
          outcome: '同事告诉你哪些地方容易想当然。你把提问记下来，也更快融入了团队。',
        },
        {
          id: 'pretend-familiar',
          label: '不懂也先装熟，直接上手抢进度',
          effects: { trust: -2, reputation: 1, fatigue: 5 },
          outcome: '你看起来动作很快，但几个步骤顺序颠倒，只能悄悄返工。',
        },
      ],
    },
    {
      id: 'slice-cardiology-night-call-bell',
      shiftTemplateId: 'cardiology-night',
      title: '心内科夜班：陌生的呼叫铃',
      body: '夜班同事临时离开片刻，一个占位呼叫铃响了起来。你拥有授权内的基础权限，但这条合成请求看起来并不在你熟悉的范围内。',
      choices: [
        {
          id: 'verify-and-ask',
          label: '先核对请求内容，超出范围就请示',
          effects: { trust: 3, reputation: 1, fatigue: 4 },
          outcome: '你没有越过自己的边界，而是把信息整理清楚后请上级确认，团队接住了这条请求。',
        },
        {
          id: 'guess-yes',
          label: '不确认也不请示，凭感觉先应下来',
          detail: '只有精力还算充足时，才敢这样跳过确认。',
          effects: { trust: -3, reputation: -1, fatigue: 7 },
          outcome: '你答应得很快，却发现请求远超出自己能承担的范围，最后只能尴尬地回头求助。',
          requires: { fatigue: { max: 55 } },
        },
        {
          id: 'within-scope-log',
          label: '按授权边界处理可做的部分，把其余写进交班',
          effects: { trust: 2, fatigue: 3 },
          outcome: '你完成了权限内的事，也没让不确定的部分消失在夜色里。',
        },
      ],
    },
    {
      id: 'slice-neurology-day-mismatch',
      shiftTemplateId: 'neurology-day',
      title: '神内白班：两份对不上的占位交班',
      body: '神经内科白班交接后，你发现两份合成记录的时间不一致。它们不影响任何真实患者，只是专门留给你判断如何对待矛盾的占位线索。',
      choices: [
        {
          id: 'trace-original',
          label: '回到原始记录核对时间线，再向同事求证',
          effects: { trust: 2, reputation: 2, fatigue: 4 },
          outcome: '对照原始时间后，你找到了抄写时的错位，也把核对方法记在了本子上。',
        },
        {
          id: 'pick-convenient',
          label: '选一份看起来顺眼的，照它继续',
          effects: { trust: -2, reputation: -1, fatigue: 2 },
          outcome: '你选了省事的那份，后面的人却不得不在两个版本之间来回猜测。',
        },
        {
          id: 'flag-together',
          label: '把矛盾写进交班，并请当班团队一起确认',
          effects: { trust: 3, reputation: 1, fatigue: 2 },
          outcome: '你没有假装没有看见矛盾，团队很快一起对上了口径，也记住了你的细心。',
        },
      ],
    },
    {
      id: 'slice-neurology-night-last-hour',
      shiftTemplateId: 'neurology-night',
      title: '神内夜班：最后一小时的追加条目',
      body: '距离本班结束只剩一小时，一条新的占位任务被放到你的列表末尾。它不在你已安排好的节奏里。',
      choices: [
        {
          id: 'triage-and-finish',
          label: '先判断必要范围，能收尾的按流程做完并留痕',
          effects: { trust: 2, reputation: 1, fatigue: 6 },
          outcome: '你给最后一小时留出了清楚的收尾，也诚实地标出了边界。',
        },
        {
          id: 'handover-unfinished',
          label: '明确记录未完成部分，完整交给下一班',
          effects: { trust: 1, fatigue: 1 },
          outcome: '你没有为了看起来全做完而勉强硬撑，下一班接到了一份可信的清单。',
        },
        {
          id: 'silently-omit',
          label: '悄悄漏记，祈祷没人发现',
          effects: { trust: -3, reputation: -1, fatigue: 2 },
          outcome: '列表上空白的那一行暂时没人追问，但你整晚都在担心它被翻出来。',
        },
      ],
    },
    {
      id: 'slice-pediatric-clinic-long-queue',
      shiftTemplateId: 'pediatric-clinic',
      title: '儿科门诊：长队与三分钟沟通',
      body: '儿科门诊跟诊的占位队伍排到了走廊。每位家属都想多问几句，而你的跟诊老师正在隔壁处理另一个合成任务。',
      choices: [
        {
          id: 'plain-next-step',
          label: '用平实的话说明当前步骤与下一步去哪里',
          effects: { trust: 2, reputation: 1, fatigue: 4 },
          outcome: '你把占位流程说得更容易听懂，队伍里的焦虑少了一点点。',
        },
        {
          id: 'move-queue',
          label: '加快节奏，先让队伍往前挪',
          effects: { reputation: 2, trust: -1, fatigue: 5 },
          outcome: '队伍确实挪得更快，只是有些人刚张开嘴，就已经轮到了下一位。',
        },
        {
          id: 'ask-team-flow',
          label: '发现积压，主动请团队一起分流',
          effects: { trust: 2, reputation: 1, fatigue: 2 },
          outcome: '团队临时调整了占位分流，走廊不再只靠一个人的声音维持秩序。',
        },
      ],
    },
    {
      id: 'slice-pediatric-teaching-question',
      shiftTemplateId: 'pediatric-teaching',
      title: '儿科教学查房：突然被点名',
      body: '教学查房时，带教老师指着一条你没有准备过的占位条目问：“你怎么看？”周围的目光都转了过来。',
      choices: [
        {
          id: 'admit-unsure',
          label: '坦白还不确定，说出自己会去哪里核对',
          effects: { trust: 2, reputation: 1, fatigue: 2 },
          outcome: '你没有硬装懂。老师点了点头，让你把核对的路径讲完。',
        },
        {
          id: 'bluff',
          label: '先编一个听起来很确定的答案',
          effects: { trust: -2, reputation: -2, fatigue: 1 },
          outcome: '答案听起来响亮，但追问一句就露出了空白。你只能承认刚才是在硬编。',
        },
        {
          id: 'known-and-unknown',
          label: '先讲已知与未知，再请老师指出思考的盲点',
          effects: { trust: 2, reputation: 2, fatigue: 3 },
          outcome: '你把自己的思路摊开，老师顺势补上了关键一环。被问住变成了真正的练习。',
        },
      ],
    },
    {
      id: 'slice-diagnostics-day-return-window',
      shiftTemplateId: 'diagnostics-day',
      title: '检验影像平台白班：排成一列的回传窗口',
      body: '日间窗口的占位队列比平时更长。你负责核对合成条目与回传标记，没有真实检验结果或医学判断。',
      choices: [
        {
          id: 'batch-check',
          label: '逐批核对再回传，宁可慢一点',
          effects: { trust: 2, reputation: 1, fatigue: 3 },
          outcome: '队列前进得不快，但每一批都有清楚的核对痕迹。',
        },
        {
          id: 'visible-batch',
          label: '先处理最显眼的批次，建立节奏',
          effects: { reputation: 1, fatigue: 4 },
          outcome: '最显眼的位置很快清空了，你也逐渐找到了这一班的节奏。',
        },
        {
          id: 'skip-markers',
          label: '跳过标记核对，先把队列清空',
          effects: { trust: -3, reputation: -1, fatigue: 1 },
          outcome: '窗口看起来轻松了，随后却有人不得不把混合的批次重新拆开。',
        },
      ],
    },
    {
      id: 'slice-diagnostics-night-waiting-light',
      shiftTemplateId: 'diagnostics-night',
      title: '检验影像平台夜班：迟迟不亮的回传灯',
      body: '夜间窗口亮着一盏不灭的等待灯，一条占位回传迟迟没有出现。你能做的只是沟通、记录与在权限边界内协调。',
      choices: [
        {
          id: 'inform-delay',
          label: '告知相关同事预计延迟，并记录当前状态',
          effects: { trust: 2, reputation: 2, fatigue: 4 },
          outcome: '等待不再只是你一个人的秘密，相关同事据此调整了自己的占位安排。',
        },
        {
          id: 'wait-alone',
          label: '不声张，一个人守着灯等下去',
          effects: { reputation: -1, fatigue: 4 },
          outcome: '灯还是迟迟不亮，你在沉默里消耗了精力，其他人并不知道窗口还卡着。',
        },
        {
          id: 'escalate-capacity',
          label: '评估等待超出本班处理能力，按流程上报',
          effects: { trust: 2, reputation: 1, fatigue: 2 },
          outcome: '你没有把超出能力的等待说成当然，而是按流程交给了能协调的人。',
        },
      ],
    },
    {
      id: 'slice-surgery-clinic-last-entry',
      shiftTemplateId: 'surgery-clinic',
      title: '普外科门诊：下班前的最后一条追加',
      body: '普外科门诊跟诊临近结束，队列末尾又追加了一条合成占位记录。你已经在评估自己的疲劳与边界。',
      choices: [
        {
          id: 'scope-and-handover',
          label: '确认任务范围，把必要事项做完后明确交接',
          effects: { trust: 2, reputation: 1, fatigue: 5 },
          outcome: '你把能做的和该交接的分得清楚，临走前没有留下含糊的空白。',
        },
        {
          id: 'take-everything',
          label: '主动留下，把所有额外条目都包下来',
          detail: '只有疲劳还没有逼近上限时，才能选择全部包揽。',
          effects: { trust: 1, reputation: 3, fatigue: 9 },
          outcome: '你留到了最后，也收获了“靠得住”的评价；只是走出门口时，脚步比来时沉了许多。',
          requires: { fatigue: { max: 65 } },
        },
        {
          id: 'leave-unrecorded',
          label: '不留记录就直接离开',
          effects: { trust: -2, reputation: -2 },
          outcome: '你准时离开了，但下一位同事面对一条来历不明的追加记录，只能从头猜起。',
        },
      ],
    },
  ],
};
