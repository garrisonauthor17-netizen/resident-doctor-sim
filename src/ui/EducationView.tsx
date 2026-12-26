import type { PendingCaseEducation, ReviewStatus } from '../index';

const REVIEW_PRESENTATION: Record<
  ReviewStatus,
  { label: string; noteTitle: string; note: string }
> = {
  placeholder: {
    label: '开发占位',
    noteTitle: '尚未审校的占位文本，不是医学科普结论。',
    note: '本页只验证“病例结束 → 默认展示科普复盘 → 阅读或跳过”的流程，所有医学相关字段都是合成占位。',
  },
  draft: {
    label: '草稿',
    noteTitle: '内容仍是草稿，尚未完成医学审校。',
    note: '请勿把本页当作正式科普或诊疗依据；正式发布前须经内容与医学审校。',
  },
  'in-review': {
    label: '审校中',
    noteTitle: '内容正在接受审校，并非最终结论。',
    note: '审校意见可能修改或删除本页内容；当前版本不应作为诊疗或求助依据。',
  },
  approved: {
    label: '已标记审校通过',
    noteTitle: '本段元数据标记为审校通过。',
    note: '它仍是虚构故事中的科普复盘，不能替代合格医疗专业人员的面诊、诊断或治疗建议。',
  },
};

/**
 * D-023 B 版“病例科普与复盘”。病例结算后默认展示，但不再阻断游戏：
 * 首次出现时显示一次性提示；玩家可确认读完，也可显式跳过。两种操作都只
 * 移除这份展示邀请，不结算数值、不改变已经推进的游戏状态。
 */
export function EducationView(props: {
  pending: PendingCaseEducation;
  showIntroHint?: boolean;
  onAcknowledge: () => void;
  onSkip: () => void;
  onDismissHint: () => void;
}) {
  const { pending } = props;
  const education = pending.education;
  const review = REVIEW_PRESENTATION[education.review_status];
  return (
    <article
      className="education-card"
      aria-labelledby="education-title"
      data-review-status={education.review_status}
    >
      <header className="education-card__head">
        <div>
          <p className="kicker">CASE DEBRIEF · 病例后科普复盘 / OPTIONAL REVIEW</p>
          <h1 id="education-title">病例科普与复盘</h1>
          {education.title ? <p className="education-card__subtitle">{education.title}</p> : null}
        </div>
        <span className="education-status">{review.label} · {education.review_status}</span>
      </header>

      {props.showIntroHint ? (
        <div className="education-intro-hint" role="note" data-education-intro="true">
          <div>
            <strong>首次提示 · 科普复盘可以跳过</strong>
            <span>
              完成病例后会自动展示这份复盘，它不会拦着你继续游戏。可以读完再继续，也可以点「跳过科普」直接回到游戏。
            </span>
          </div>
          <button type="button" className="btn btn--ghost" onClick={props.onDismissHint}>
            知道了
          </button>
        </div>
      ) : null}

      <div className="education-review-note" role="note">
        <strong>{review.noteTitle}</strong>
        <span>{review.note}</span>
      </div>

      <p className="education-source-case">
        对应占位病例：{pending.definition.title} · 变体 {pending.variant.label ?? pending.variant.id} · 第 {pending.nightNumber} 夜
      </p>

      <p className="education-scope">{education.scope_disclaimer}</p>

      <div className="education-body">
        <section className="education-section education-section--lead">
          <h2>通俗解读</h2>
          <p>{education.diagnosis_plain}</p>
        </section>

        <div className="education-columns">
          <section className="education-section">
            <h2>需要留意的信号</h2>
            <ul className="education-list education-list--signals">
              {education.red_flags.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          <section className="education-section">
            <h2>常见误区</h2>
            <ul className="education-list">
              {education.pitfalls.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        </div>

        <section className="education-section">
          <h2>复盘思路</h2>
          <ol className="education-list education-list--ordered">
            {education.reasoning.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
        </section>

        <section className="education-section education-section--seek">
          <h2>何时应及时求助</h2>
          <p>{education.seek_care_now}</p>
        </section>

        {education.curiosities && education.curiosities.length > 0 ? (
          <section className="education-section education-section--curiosity">
            <h2>延伸一点 <small>可选冷知识，少量即可</small></h2>
            <ul className="education-list">
              {education.curiosities.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <section className="education-sources" aria-label="科普复盘参考来源">
        <h2>参考来源</h2>
        {education.source_refs.length === 0 ? (
          <p>尚未登记来源；当前内容不得视为已审校。</p>
        ) : (
          <ol>
            {education.source_refs.map((source) => (
              <li key={source.id}>
                <span>{source.citation}</span>
                {source.locator ? <small>{source.locator}</small> : null}
              </li>
            ))}
          </ol>
        )}
      </section>

      <footer className="education-footer">
        <div>
          <strong>已结算，可读可跳过</strong>
          <p>复盘默认展示，是否阅读不改变本次处置结果；确认读完与跳过都只关闭本页，不会再次结算。</p>
        </div>
        <div className="education-footer__actions">
          <button type="button" className="btn btn--ghost" onClick={props.onSkip}>
            跳过科普，继续
          </button>
          <button type="button" className="btn btn--primary" onClick={props.onAcknowledge}>
            我已读完，继续
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </footer>
    </article>
  );
}
