import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { SLICE_INFO_TONE_LABELS, SLICE_OPTION_KIND_LABELS } from './labels';
import type { SliceCaseEncounterProps, SliceCaseFeedback, SliceCaseOption } from './types';

function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

function fallbackFeedback(option: SliceCaseOption): SliceCaseFeedback {
  return {
    optionId: option.id,
    title: '已记录本轮选择（占位）',
    body: '该选项未提供反馈文案；接入引擎后，由父层在 onSelect 中应用选择并回传结果。',
    statusLabel: '占位反馈',
  };
}

const NAV_KEYS = new Set(['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End']);

/**
 * 病例遭遇视图：患者概要、主诉/关键信息、更新与复评提示、决策选项与选择后反馈。
 * 纯展示；选项是否应用、是否锁定、后续推进均由父层通过 props 决定。
 */
export function SliceCaseEncounter({
  caseTitle,
  encounterLabel,
  presentation = 'clinical-case',
  phaseLabel,
  patient,
  situation,
  chiefComplaint,
  chiefComplaintLabel = '主诉',
  chiefComplaintCaption = 'CHIEF CONCERN',
  infoItems,
  updates = [],
  prompt,
  options,
  selectedOptionId,
  onSelect,
  feedback,
  locked = false,
  lockedReason,
  footerNote,
  className,
}: SliceCaseEncounterProps) {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const complaintHeadingId = `${baseId}-complaint`;
  const infoHeadingId = `${baseId}-info`;
  const updatesHeadingId = `${baseId}-updates`;
  const decisionHeadingId = `${baseId}-decision`;
  const hintId = `${baseId}-keys`;

  const isControlled = selectedOptionId !== undefined;
  const [innerSelectedId, setInnerSelectedId] = useState<string | null>(null);
  const activeSelectedId = isControlled ? selectedOptionId : innerSelectedId;
  const selectedOption = activeSelectedId ? (options.find((option) => option.id === activeSelectedId) ?? null) : null;

  const feedbackRef = useRef<HTMLElement>(null);
  const optionsListRef = useRef<HTMLOListElement>(null);
  const previousSelectedRef = useRef<string | null>(activeSelectedId);

  const derivedFeedback: SliceCaseFeedback | null =
    feedback !== undefined ? feedback : selectedOption ? (selectedOption.feedback ?? fallbackFeedback(selectedOption)) : null;

  useEffect(() => {
    if (activeSelectedId && activeSelectedId !== previousSelectedRef.current) {
      // 选择后把焦点移到 live region，键盘/读屏用户无需重新寻找反馈。
      feedbackRef.current?.focus();
    }
    previousSelectedRef.current = activeSelectedId;
  }, [activeSelectedId]);

  function handleSelect(option: SliceCaseOption) {
    if (locked || option.disabled) return;
    if (option.id === activeSelectedId) return;
    if (!isControlled) setInnerSelectedId(option.id);
    onSelect?.(option);
  }

  function handleOptionKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (!NAV_KEYS.has(event.key)) return;
    const list = optionsListRef.current;
    if (!list) return;
    const enabledButtons = Array.from(
      list.querySelectorAll<HTMLButtonElement>('button[data-option-id]:not(:disabled)'),
    );
    if (enabledButtons.length === 0) return;
    const currentIndex = enabledButtons.indexOf(event.currentTarget);
    let nextIndex = currentIndex < 0 ? 0 : currentIndex;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      nextIndex = (nextIndex + 1) % enabledButtons.length;
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      nextIndex = (nextIndex - 1 + enabledButtons.length) % enabledButtons.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = enabledButtons.length - 1;
    }
    event.preventDefault();
    enabledButtons[nextIndex]?.focus();
  }

  const reassessmentCount = updates.filter((update) => update.requiresReassessment).length;
  const isWorkSituation = presentation === 'work-situation';
  const summaryKicker = isWorkSituation
    ? (situation?.kicker ?? '情境概要 · SYNTHETIC WORK CONTEXT')
    : '患者概要 · SYNTHETIC PATIENT';
  const summaryName = isWorkSituation
    ? (situation?.heading ?? '合成工作情境')
    : (patient?.displayName ?? '合成患者');
  const summaryTags = isWorkSituation ? (situation?.tags ?? []) : (patient?.tags ?? []);
  const summaryFacts = isWorkSituation
    ? (situation?.facts ?? [])
    : [
        patient?.ageLabel ? { label: '年龄 / 阶段', value: patient.ageLabel } : null,
        patient?.sexLabel ? { label: '性别', value: patient.sexLabel } : null,
        patient?.visitId ? { label: '就诊号', value: patient.visitId, mono: true } : null,
        patient?.locationLabel ? { label: '当前地点', value: patient.locationLabel } : null,
        patient?.triageLabel ? { label: '分诊记录', value: patient.triageLabel } : null,
      ].filter((fact): fact is { label: string; value: string; mono?: boolean } => fact !== null);

  return (
    <article
      className={cx('slice-case', className)}
      aria-labelledby={titleId}
      data-selected-option={activeSelectedId ?? undefined}
      data-locked={locked ? 'true' : 'false'}
    >
      <header className="slice-case__head">
        <div>
          <p className="slice-kicker">{encounterLabel ?? 'CURRENT ENCOUNTER · PLACEHOLDER CASE'}</p>
          <h1 id={titleId} className="slice-case__title">
            {caseTitle}
          </h1>
        </div>
        {phaseLabel ? (
          <span className="slice-phase-pill">
            <span className="slice-dot" aria-hidden="true" />
            {phaseLabel}
          </span>
        ) : null}
      </header>

      <section className="slice-patient" aria-label={isWorkSituation ? '情境概要' : '患者概要'}>
        <div className="slice-patient__identity">
          <p className="slice-kicker">{summaryKicker}</p>
          <h2 className="slice-patient__name">{summaryName}</h2>
          {summaryTags.length > 0 ? (
            <ul className="slice-tags" aria-label={isWorkSituation ? '情境标签' : '患者标签'}>
              {summaryTags.map((tag) => (
                <li key={tag} className="slice-tag">
                  {tag}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <dl className="slice-patient__facts">
          {summaryFacts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd className={fact.mono ? 'slice-mono' : undefined}>{fact.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="slice-case__brief">
        <section className="slice-complaint" aria-labelledby={complaintHeadingId}>
          <div className="slice-section-title-row">
            <h2 id={complaintHeadingId} className="slice-section-title">
              {chiefComplaintLabel}
            </h2>
            <span className="slice-section-en">{chiefComplaintCaption}</span>
          </div>
          <p className="slice-complaint__quote">{chiefComplaint}</p>
        </section>

        <section className="slice-info" aria-labelledby={infoHeadingId}>
          <div className="slice-section-title-row">
            <h2 id={infoHeadingId} className="slice-section-title">
              关键信息
            </h2>
            <span className="slice-section-en">KEY INFORMATION</span>
          </div>
          {infoItems.length === 0 ? (
            <p className="slice-muted">暂无关键信息。</p>
          ) : (
            <dl className="slice-info__list">
              {infoItems.map((item) => {
                const tone = item.tone ?? 'context';
                return (
                  <div key={item.id} className={cx('slice-info__item', `slice-info__item--${tone}`)} data-info-tone={tone}>
                    <dt>
                      <span className="slice-info__marker" aria-hidden="true" />
                      {item.label}
                      <span className="slice-info__tone">{SLICE_INFO_TONE_LABELS[tone]}</span>
                    </dt>
                    <dd>{item.value}</dd>
                  </div>
                );
              })}
            </dl>
          )}
        </section>
      </div>

      {updates.length > 0 ? (
        <section className="slice-updates" aria-labelledby={updatesHeadingId}>
          <div className="slice-updates__head">
            <div className="slice-section-title-row">
              <h2 id={updatesHeadingId} className="slice-section-title">
                信息更新与复评
              </h2>
              <span className="slice-section-en">UPDATES</span>
            </div>
            {reassessmentCount > 0 ? (
              <span className="slice-chip slice-chip--amber">
                <span className="slice-dot slice-dot--amber" aria-hidden="true" />
                {reassessmentCount} 条更新需复评
              </span>
            ) : null}
          </div>
          <ol className="slice-update-list">
            {updates.map((update) => (
              <li
                key={update.id}
                className="slice-update"
                data-requires-reassessment={update.requiresReassessment ? 'true' : 'false'}
                data-update-new={update.isNew ? 'true' : 'false'}
              >
                <span className="slice-update__time">{update.timeLabel}</span>
                <div className="slice-update__body">
                  <div className="slice-update__titleline">
                    <strong>{update.title}</strong>
                    {update.isNew ? <span className="slice-tag slice-tag--mint">新信息</span> : null}
                    {update.requiresReassessment ? <span className="slice-tag slice-tag--amber">需复评</span> : null}
                  </div>
                  <p>{update.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="slice-decision" aria-labelledby={decisionHeadingId}>
        <div className="slice-decision__head">
          <div className="slice-section-title-row">
            <h2 id={decisionHeadingId} className="slice-section-title">
              你的决定
            </h2>
            <span className="slice-section-en">CHOICE</span>
          </div>
          <p className="slice-decision__prompt">{prompt}</p>
        </div>
        {locked && !selectedOption && lockedReason ? <p className="slice-muted">{lockedReason}</p> : null}
        <p id={hintId} className="slice-options__hint">
          键盘：Tab 进入选项，方向键 ↑ ↓ 在可用选项间移动，Enter 或空格选择。
        </p>
        <ol className="slice-options" ref={optionsListRef} aria-labelledby={decisionHeadingId}>
          {options.map((option, index) => {
            const selected = option.id === activeSelectedId;
            const isDisabled = Boolean(option.disabled) || locked;
            const reason = option.disabled
              ? (option.disabledReason ?? '当前不可选（未提供禁用理由）。')
              : locked
                ? (lockedReason ?? '本轮选择已记录，等待下一步流程。')
                : undefined;
            const reasonId = `${baseId}-option-${index}-reason`;
            return (
              <li key={option.id} className="slice-option-row">
                <button
                  type="button"
                  className={cx('slice-option', selected && 'slice-option--selected')}
                  data-option-id={option.id}
                  data-kind={option.kind}
                  data-selected={selected ? 'true' : 'false'}
                  disabled={isDisabled}
                  aria-pressed={selected}
                  aria-describedby={reason ? reasonId : undefined}
                  onClick={() => handleSelect(option)}
                  onKeyDown={handleOptionKeyDown}
                >
                  <span className="slice-option__index" aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="slice-option__main">
                    <span className="slice-option__kindrow">
                      <span className={cx('slice-option__kind', `slice-option__kind--${option.kind}`)}>
                        {option.kindLabel ?? SLICE_OPTION_KIND_LABELS[option.kind]}
                      </span>
                      {option.disabled && !locked ? <span className="slice-option__lock">不可选</span> : null}
                    </span>
                    <span className="slice-option__label">{option.label}</span>
                    {option.description ? <span className="slice-option__desc">{option.description}</span> : null}
                  </span>
                  <span className="slice-option__state" aria-hidden="true">
                    {selected ? '✓ 已选择' : isDisabled ? '—' : '选择 →'}
                  </span>
                </button>
                {reason ? (
                  <p id={reasonId} className="slice-option__reason" data-option-reason={option.id}>
                    <span className="slice-option__reason-icon" aria-hidden="true">
                      ↳
                    </span>
                    <span>
                      <span className="slice-option__reason-label">{option.disabled ? '禁用理由' : '已锁定'}：</span>
                      {reason}
                    </span>
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
        {footerNote ? <p className="slice-case__footnote">{footerNote}</p> : null}
      </section>

      <section
        ref={feedbackRef}
        className={cx('slice-feedback', derivedFeedback && `slice-feedback--${selectedOption?.kind ?? 'other'}`)}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-label="选择反馈"
        data-has-feedback={derivedFeedback ? 'true' : 'false'}
      >
        {derivedFeedback ? (
          <>
            <div className="slice-feedback__head">
              <p className="slice-kicker">已记录的选择 · FEEDBACK</p>
              {derivedFeedback.statusLabel ? <span className="slice-tag slice-tag--mint">{derivedFeedback.statusLabel}</span> : null}
            </div>
            {selectedOption ? (
              <p className="slice-feedback__choice">
                <span aria-hidden="true">▸ </span>
                {selectedOption.label}
              </p>
            ) : null}
            <h2 className="slice-feedback__title">{derivedFeedback.title}</h2>
            <p className="slice-feedback__body">{derivedFeedback.body}</p>
            {derivedFeedback.tags && derivedFeedback.tags.length > 0 ? (
              <ul className="slice-tags" aria-label="反馈标签">
                {derivedFeedback.tags.map((tag) => (
                  <li key={tag} className="slice-tag">
                    {tag}
                  </li>
                ))}
              </ul>
            ) : null}
            {derivedFeedback.nextHint ? (
              <p className="slice-feedback__next">
                <span className="slice-feedback__next-icon" aria-hidden="true">
                  ◷
                </span>
                {derivedFeedback.nextHint}
              </p>
            ) : null}
          </>
        ) : (
          <p className="slice-feedback__placeholder">选择后将在此显示反馈；当前尚未做出选择。</p>
        )}
      </section>
    </article>
  );
}
