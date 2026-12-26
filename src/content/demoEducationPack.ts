import { casePoolDemoPack } from './demoPoolPack';
import type { CaseEducationDefinition, ContentPack } from './schema';

/**
 * D-023 开发占位：把旧病例池夹具包装成带可跳过科普复盘的试玩入口。
 * 只增加原创占位文本/元数据，不增加真实病例、医学结论或正式术语；
 * 旧 casePoolDemoPack 保持不变，继续作为 v0.1–v0.8 兼容回归夹具。
 */
export const CASE_EDUCATION_DEMO_PACK_ID = 'dev-case-education-pack' as const;

const PLACEHOLDER_REVIEW_STATUS = 'placeholder';

function placeholderEducation(caseTitle: string): CaseEducationDefinition {
  return {
    title: `【开发占位】病例复盘，可读可跳过`,
    diagnosis_plain:
      `[占位通俗解读] “${caseTitle}”是一例没有真实医学含义的合成占位病例。这里预留“病例结束后用通俗语言讲清楚发生了什么”的位置，当前不提供任何诊断、机制或健康结论。`,
    red_flags: [
      '[占位提醒] 这里预留需要留意并及时求助的警示表现；正式条目须由叙事内容与医学审校共同给出，当前没有真实医学提示。',
    ],
    reasoning: [
      '[占位推理复盘] 本例仅用于验证“做出选择 → 记录结果 → 后台排入复盘邀请”的工程顺序，不代表任何临床推理。',
      '[占位知识连接] 这里是后续把病例与少量知识解释相连的占位段落，不含真实医学知识。',
    ],
    pitfalls: [
      '[占位误区提醒] 这里预留容易忽略的环节或认知偏差；当前不陈述任何真实诊疗误区。',
    ],
    seek_care_now:
      '[占位求助提示] 本段不是就医指引，也不提供急救步骤。现实中如有健康担忧，请咨询合格的医疗专业人员或当地正规急救渠道，不要依据本占位文本作决定。',
    scope_disclaimer:
      '【开发占位 · 尚未审校】本页仅验证可快速跳过、不阻断行动的复盘界面流程，不是正式剧情、不是医学科普结论，也不构成诊断、治疗或就医建议。正式上线前须经内容与医学审校替换。',
    curiosities: [
      '[占位冷知识] 这里预留少量与病例相关的延伸知识；是否加入、加入多少由内容与医学审校决定，当前没有真实冷知识。',
    ],
    source_refs: [
      {
        id: 'placeholder-editorial-note',
        citation: '内部开发占位说明（非医学来源，无外部引用）',
        locator: 'docs/architecture.md §22 / docs/decisions.md D-023',
      },
    ],
    review_status: PLACEHOLDER_REVIEW_STATUS,
  };
}

export const caseEducationDemoPack: ContentPack = {
  ...casePoolDemoPack,
  id: CASE_EDUCATION_DEMO_PACK_ID,
  version: '0.2.0',
  title: '规培医生｜科普复盘占位试玩包（非正式剧情）',
  description:
    '在早期合成夜班病例池夹具上增加可跳过的“病例科普与复盘”占位旁白：病例最后一次处置照常结算，复盘邀请在后台排队，随时可读、确认或跳过，不阻断同夜队列与夜结算。所有解读、提醒与来源均为待审校的工程占位，不是正式剧情或医学建议。',
  cases: casePoolDemoPack.cases.map((definition) => ({
    ...definition,
    education: placeholderEducation(definition.title),
  })),
};
