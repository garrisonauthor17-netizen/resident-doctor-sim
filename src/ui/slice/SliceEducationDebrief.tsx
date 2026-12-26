import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type {
  SliceEducationContent,
  SliceEducationDebriefProps,
  SliceEducationFieldId,
  SliceEducationSourceRef,
  SliceReviewStatus,
} from './types';

function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

export interface SliceReviewPresentation {
  label: string;
  noteTitle: string;
  note: string;
}

/**
 * 审校状态展示映射。措辞与现有 EducationView 保持一致；组件不修改 review_status，
 * 也不参与审校流程。status 为 approved 时仅表示上游传入的标记，不代表本原型审校过任何内容。
 */
export const SLICE_REVIEW_PRESENTATION: Readonly<Record<SliceReviewStatus, SliceReviewPresentation>> = {
  placeholder: {
    label: '开发占位',
    noteTitle: '尚未审校的占位文本，不是医学科普结论。',
    note: '本页字段均为夹具注入的合成占位文案，仅用于验证“病例结束 → 科普复盘 → 跳过/继续”的界面流程。',
  },
  draft: {
    label: '草稿',
    noteTitle: '医学草稿，尚未完成审校。',
    note: '草稿文本在审校通过前不构成医学科普结论；请以医学审校后的版本为准。',
  },
  'in-review': {
    label: '审校中',
    noteTitle: '内容正在审校，尚不可当作正式结论。',
    note: '本页文本处于审校流程中，最终表述以审校通过版本为准。',
  },
  approved: {
    label: '已标记审校通过',
    noteTitle: '内容已由上游标记审校通过，但仍仅用于科普。',
    note: '科普内容不能替代面诊、检查或个体化医疗意见；界面本身不产生也不认证任何临床结论。',
  },
};

export interface SliceDebriefFraming {
  kicker: string;
  fallbackTitle: string;
  /** 关联标题前缀；空字符串表示直接展示已传入的标题。 */
  relatedPrefix: string;
  shortcut: string;
  continueLabel: string;
  intro: (skipLabel: string) => string;
  footer: string;
}

/**
 * 两种展示语域共用同一套 B 案交互与审校提示。shift 只改界面框架措辞，
 * 不改变 review_status 的含义，也不把任何内容认证为科普/医学结论。
 */
export const SLICE_DEBRIEF_FRAMINGS: Readonly<Record<'case' | 'shift', SliceDebriefFraming>> = {
  case: {
    kicker: 'CASE DEBRIEF · 病例结束后默认展示 · 可跳过',
    fallbackTitle: '病例科普与复盘',
    relatedPrefix: '对应病例：',
    shortcut: '八个字段默认展开，可逐项收起；按 Esc 可跳过并继续。',
    continueLabel: '继续（不强制阅读）',
    intro: (skipLabel) =>
      `第一次遇到病例科普复盘：内容默认展开，可逐项收起或展开；也可以随时点“${skipLabel}”直接继续。这条提示只出现一次。`,
    footer:
      '不强制阅读：可逐项收起、收起整条复盘，或直接继续。跳过不会改动已记录的病例结果，之后可从工作台再次查看科普。',
  },
  shift: {
    kicker: 'SHIFT DEBRIEF · 班次复盘占位 · 可跳过',
    fallbackTitle: '班次复盘与知识占位',
    relatedPrefix: '对应班次：',
    shortcut: '八个占位字段默认展开，可逐项收起；按 Esc 可跳过并继续。',
    continueLabel: '继续下一班（不强制阅读）',
    intro: (skipLabel) =>
      `第一次遇到班次复盘：这里只有未审校的工程占位，内容默认展开，可逐项收起或展开；也可以随时点“${skipLabel}”直接继续。这条提示只出现一次。`,
    footer:
      '不强制阅读：可逐项收起、收起整条复盘，或直接继续。跳过不会改动已结算的选择结果，之后可从工作台再次查看这份班次复盘占位。',
  },
};

interface EducationFieldMeta {
  id: SliceEducationFieldId;
  no: string;
  label: string;
  en: string;
  wide?: boolean;
  tone?: 'care' | 'sources' | 'scope';
}

/** 八字段按既有 EducationView 的阅读顺序排布；仅调整视觉分组，不增删字段。 */
export const SLICE_EDUCATION_FIELDS: readonly EducationFieldMeta[] = [
  { id: 'diagnosis_plain', no: '01', label: '通俗解读', en: 'PLAIN LANGUAGE', wide: true },
  { id: 'red_flags', no: '02', label: '需要留意的信号', en: 'SIGNALS TO NOTICE' },
  { id: 'pitfalls', no: '03', label: '常见误区', en: 'COMMON PITFALLS' },
  { id: 'reasoning', no: '04', label: '复盘思路', en: 'REASONING', wide: true },
  { id: 'seek_care_now', no: '05', label: '何时应及时求助', en: 'WHEN TO SEEK HELP', tone: 'care' },
  { id: 'curiosities', no: '06', label: '延伸一点 · 冷知识', en: 'A LITTLE MORE' },
  { id: 'source_refs', no: '07', label: '参考来源', en: 'SOURCES', wide: true, tone: 'sources' },
  { id: 'scope_disclaimer', no: '08', label: '适用范围与边界', en: 'SCOPE & LIMITS', wide: true, tone: 'scope' },
];

function renderText(text: string | undefined, emptyText: string): ReactNode {
  const trimmed = (text ?? '').trim();
  return trimmed ? <p>{trimmed}</p> : <p className="slice-edu-section__empty">{emptyText}</p>;
}

function renderStringList(items: readonly string[] | undefined, emptyText: string, ordered = false): ReactNode {
  const list = (items ?? []).filter((item) => item.trim().length > 0);
  if (list.length === 0) return <p className="slice-edu-section__empty">{emptyText}</p>;
  if (ordered) {
    return (
      <ol className="slice-edu-list slice-edu-list--numbered">
        {list.map((item, index) => (
          <li key={`${index}-${item}`}>{item}</li>
        ))}
      </ol>
    );
  }
  return (
    <ul className="slice-edu-list">
      {list.map((item, index) => (
        <li key={`${index}-${item}`}>{item}</li>
      ))}
    </ul>
  );
}

function renderSources(sources: readonly SliceEducationSourceRef[]): ReactNode {
  const list = (sources ?? []).filter((source) => source.citation.trim().length > 0);
  if (list.length === 0) return <p className="slice-edu-section__empty">尚未登记来源；当前内容不得视为已审校。</p>;
  return (
    <ol className="slice-edu-sources">
      {list.map((source) => (
        <li key={source.id}>
          <span className="slice-edu-sources__citation">{source.citation}</span>
          {source.locator ? <span className="slice-edu-sources__locator">{source.locator}</span> : null}
        </li>
      ))}
    </ol>
  );
}

function renderFieldBody(fieldId: SliceEducationFieldId, education: SliceEducationContent): ReactNode {
  switch (fieldId) {
    case 'diagnosis_plain':
      return renderText(education.diagnosis_plain, '尚未提供“通俗解读”文案。');
    case 'red_flags':
      return renderStringList(education.red_flags, '本例未列出需要留意的信号占位。');
    case 'pitfalls':
      return renderStringList(education.pitfalls, '本例未列出常见误区占位。');
    case 'reasoning':
      return renderStringList(education.reasoning, '本例未提供复盘思路占位。', true);
    case 'seek_care_now':
      return renderText(education.seek_care_now, '尚未提供“何时应及时求助”文案；正式内容须由医学审校提供。');
    case 'curiosities':
      return renderStringList(education.curiosities, '本例未附延伸冷知识。');
    case 'source_refs':
      return renderSources(education.source_refs);
    case 'scope_disclaimer':
      return renderText(education.scope_disclaimer, '尚未提供“适用范围与边界”说明。');
    default:
      return null;
  }
}

/**
 * 方案 B「病例科普与复盘」：默认展示八字段内容，inline 区域而非全屏锁死弹窗。
 * - 顶部与底部都有可立即触发的“跳过/继续”按钮，Escape 同样可跳过；
 * - 首次出现提示一次（由 introSeen + onIntroSeen 与父层持久化配合）；
 * - 八个字段各自可折叠/展开，默认全部展开；不做不可关闭的 modal。
 */
export function SliceEducationDebrief({
  education,
  framing = 'case',
  caseTitle,
  contextLabel,
  introSeen = false,
  onIntroSeen,
  onIntroDismiss,
  onFieldToggle,
  onSkip,
  skipLabel,
  onCollapse,
  collapseLabel,
  className,
}: SliceEducationDebriefProps) {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const reviewNoteId = `${baseId}-review-note`;
  const rootRef = useRef<HTMLElement>(null);
  const firstFieldToggleRef = useRef<HTMLButtonElement>(null);

  const [collapsedFields, setCollapsedFields] = useState<ReadonlySet<SliceEducationFieldId>>(() => new Set<SliceEducationFieldId>());
  const [introDismissedLocally, setIntroDismissedLocally] = useState(false);
  const introVisible = !introSeen && !introDismissedLocally;

  // 复盘作为病例结束后的默认落点：挂载时把焦点交给本区域，读屏会播报标题与审校提示。
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  // 跳过入口不依赖焦点位置：即使焦点还在预览控制台或刚被卸载的按钮上，Esc 同样可用。
  useEffect(() => {
    function handleWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      event.preventDefault();
      handleSkip();
    }
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  });

  const presentation = SLICE_REVIEW_PRESENTATION[education.review_status];
  const frame = SLICE_DEBRIEF_FRAMINGS[framing];
  const resolvedSkipLabel = skipLabel ?? (framing === 'shift' ? '跳过复盘，继续' : '跳过科普，继续');

  function markIntroSeen() {
    if (!introVisible) return;
    setIntroDismissedLocally(true);
    onIntroSeen?.();
  }

  function handleDismissIntro() {
    markIntroSeen();
    onIntroDismiss?.();
    // 提示条移除后不让焦点掉回 body：直接交给第一个科普字段，键盘可继续操作。
    firstFieldToggleRef.current?.focus();
  }

  function handleSkip() {
    markIntroSeen();
    onSkip();
  }

  function handleCollapse() {
    markIntroSeen();
    onCollapse?.();
  }

  function toggleField(fieldId: SliceEducationFieldId) {
    const nextExpanded = collapsedFields.has(fieldId);
    setCollapsedFields((previous) => {
      const next = new Set(previous);
      if (next.has(fieldId)) next.delete(fieldId);
      else next.add(fieldId);
      return next;
    });
    onFieldToggle?.(fieldId, nextExpanded);
  }

  return (
    <article
      ref={rootRef}
      className={cx('slice-debrief', className)}
      tabIndex={-1}
      aria-labelledby={titleId}
      aria-describedby={reviewNoteId}
      aria-keyshortcuts="Escape"
      data-review-status={education.review_status}
      data-intro-visible={introVisible ? 'true' : 'false'}
    >
      <header className="slice-debrief__head">
        <div className="slice-debrief__heading">
          <p className="slice-kicker">{frame.kicker}</p>
          <div className="slice-debrief__titleline">
            <h1 id={titleId} className="slice-debrief__title">
              {education.title ?? frame.fallbackTitle}
            </h1>
            <span className={cx('slice-review-badge', `slice-review-badge--${education.review_status}`)}>
              {presentation.label}
            </span>
          </div>
          {contextLabel || caseTitle ? (
            <p className="slice-debrief__context">
              {contextLabel}
              {contextLabel && caseTitle ? ' · ' : ''}
              {caseTitle ? `${frame.relatedPrefix}${caseTitle}` : ''}
            </p>
          ) : null}
          <p className="slice-debrief__shortcut">{frame.shortcut}</p>
        </div>
        <div className="slice-debrief__actions">
          <button
            type="button"
            className="slice-btn slice-btn--primary slice-btn--skip"
            data-slice-action="skip"
            onClick={handleSkip}
            aria-keyshortcuts="Escape"
          >
            {resolvedSkipLabel}
            <span aria-hidden="true"> →</span>
          </button>
          {onCollapse ? (
            <button
              type="button"
              className="slice-btn slice-btn--ghost"
              data-slice-action="collapse"
              onClick={handleCollapse}
            >
              {collapseLabel ?? '收起复盘'}
            </button>
          ) : null}
        </div>
      </header>

      <div id={reviewNoteId} className="slice-debrief__review-note" role="note">
        <span className="slice-debrief__review-icon" aria-hidden="true">
          !
        </span>
        <div>
          <p className="slice-debrief__review-title">{presentation.noteTitle}</p>
          <p className="slice-debrief__review-text">{presentation.note}</p>
        </div>
      </div>

      {introVisible ? (
        <div className="slice-debrief__intro" data-slice-intro="true" role="note">
          <div className="slice-debrief__intro-copy">
            <span className="slice-tag slice-tag--amber">首次提示</span>
            <p>{frame.intro(resolvedSkipLabel)}</p>
          </div>
          <button
            type="button"
            className="slice-btn slice-btn--ghost slice-btn--sm"
            data-slice-action="dismiss-intro"
            onClick={handleDismissIntro}
          >
            知道了
          </button>
        </div>
      ) : null}

      <div className="slice-debrief__grid">
        {SLICE_EDUCATION_FIELDS.map((field) => {
          const expanded = !collapsedFields.has(field.id);
          const bodyId = `${baseId}-${field.id}-body`;
          const toggleId = `${baseId}-${field.id}-toggle`;
          return (
            <section
              key={field.id}
              className={cx(
                'slice-edu-section',
                field.wide && 'slice-edu-section--wide',
                field.tone && `slice-edu-section--${field.tone}`,
              )}
              data-slice-field={field.id}
              data-expanded={expanded ? 'true' : 'false'}
            >
              <h3 className="slice-edu-section__heading">
                <button
                  type="button"
                  id={toggleId}
                  className="slice-edu-section__toggle"
                  aria-expanded={expanded}
                  aria-controls={bodyId}
                  data-slice-field-toggle={field.id}
                  ref={field.id === 'diagnosis_plain' ? firstFieldToggleRef : undefined}
                  onClick={() => toggleField(field.id)}
                >
                  <span className="slice-edu-section__num" aria-hidden="true">
                    {field.no}
                  </span>
                  <span className="slice-edu-section__labels">
                    <span className="slice-edu-section__label">{field.label}</span>
                    <span className="slice-edu-section__en">{field.en}</span>
                  </span>
                  <span className="slice-edu-section__chevron" aria-hidden="true">
                    {expanded ? '−' : '+'}
                  </span>
                  <span className="slice-sr-only">{expanded ? '，已展开，按下可收起' : '，已收起，按下可展开'}</span>
                </button>
              </h3>
              <div id={bodyId} className="slice-edu-section__body" hidden={!expanded}>
                {renderFieldBody(field.id, education)}
              </div>
            </section>
          );
        })}
      </div>

      <footer className="slice-debrief__foot">
        <p>{frame.footer}</p>
        <button
          type="button"
          className="slice-btn slice-btn--primary"
          data-slice-action="skip-footer"
          onClick={handleSkip}
        >
          {frame.continueLabel}
          <span aria-hidden="true"> →</span>
        </button>
      </footer>
    </article>
  );
}
