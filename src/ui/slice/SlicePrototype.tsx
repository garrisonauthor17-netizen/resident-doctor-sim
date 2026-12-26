import { useEffect, useId, useMemo, useReducer, useRef } from 'react';
import { SLICE_OPTION_AUDIO_EVENT, deriveSliceAudioScene } from './audioContract';
import { useSliceSfx } from './audioEvents';
import { formatSliceLogicalMinute } from './labels';
import { buildSliceFixture } from './fixtures';
import { SliceCaseEncounter } from './SliceCaseEncounter';
import { SliceEducationDebrief } from './SliceEducationDebrief';
import { SliceWorkbench } from './SliceWorkbench';
import {
  canSelectSliceOption,
  createSlicePrototypeState,
  slicePrototypeReducer,
} from './slicePrototypeState';
import type {
  SliceAuthorizationState,
  SliceCaseOption,
  SlicePrototypeProps,
  SliceTodoItem,
} from './types';

function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

function deriveAuthorization(base: SliceAuthorizationState, option: SliceCaseOption | null): SliceAuthorizationState {
  if (!option) return base;
  if (option.kind === 'escalation') {
    return {
      ...base,
      scope: 'needs-escalation',
      label: '需请示审签',
      pendingReviewCount: 1,
      note: '超出当前判断范围的步骤已暂停；等待上级审签回传，回传前不视为已执行。',
    };
  }
  if (option.kind === 'consult') {
    return {
      ...base,
      scope: 'in-scope',
      label: '授权内一线',
      pendingReviewCount: 1,
      note: '会诊请求等待回传；其余授权内一线工作不受影响，超范围步骤仍须请示审签。',
    };
  }
  return { ...base, pendingReviewCount: 0 };
}

function deriveTodos(
  base: SliceTodoItem[],
  option: SliceCaseOption | null,
  nextReviewLabel: string,
): SliceTodoItem[] {
  if (!option) return base;
  switch (option.kind) {
    case 'first-line':
      return base.map((todo): SliceTodoItem =>
        todo.id === 'todo-first-line' ? { ...todo, status: 'done' } : todo,
      );
    case 'escalation':
      return [
        ...base,
        {
          id: 'todo-signoff',
          label: '等待上级审签回传（占位）',
          status: 'waiting',
          ownerLabel: '上级审签 · 占位',
          priority: 'escalated',
        },
      ];
    case 'consult':
      return [
        ...base,
        {
          id: 'todo-consult',
          label: '等待会诊回传（占位）',
          status: 'waiting',
          ownerLabel: '会诊 · 占位',
        },
      ];
    case 'todo':
      return [
        ...base,
        {
          id: 'todo-later',
          label: `稍后复评占位记录（${nextReviewLabel}）`,
          status: 'open',
          priority: 'time-sensitive',
          dueLabel: `计划复评 ${nextReviewLabel}（占位）`,
        },
      ];
    case 'reassess':
      return base.map((todo): SliceTodoItem =>
        todo.id === 'todo-verify' ? { ...todo, status: 'done' } : todo,
      );
    default:
      return base;
  }
}

/**
 * 首波垂直切片的自包含演示原型：不读存档、不调用引擎、不持久化。
 * 仅用于单独预览与截图；正式集成应由架构层把 onSelect/onSkip 接到引擎与存档。
 */
export function SlicePrototype({
  initialPhase = 'encounter',
  initialShiftKind = 'night',
  initialSelectedOptionId,
  audio,
  className,
}: SlicePrototypeProps) {
  const fixture = useMemo(() => buildSliceFixture(initialShiftKind), [initialShiftKind]);
  const firstEnabledId = useMemo(
    () => fixture.options.find((option) => !option.disabled)?.id ?? null,
    [fixture.options],
  );

  const [{ phase, selectedId, introSeen, reviewOutcome }, dispatch] = useReducer(
    slicePrototypeReducer,
    { initialPhase, initialSelectedOptionId, firstEnabledId },
    (init) => createSlicePrototypeState(init.initialPhase, init.initialSelectedOptionId, init.firstEnabledId),
  );
  const playSfx = useSliceSfx(audio);
  const summaryTitleId = useId();
  const summaryTitleRef = useRef<HTMLHeadingElement>(null);
  const previousPhaseRef = useRef(phase);

  useEffect(() => {
    if (previousPhaseRef.current === phase) return;
    previousPhaseRef.current = phase;
    // 跳过/收起后焦点跟随到小结标题；进入复盘时由 SliceEducationDebrief 自行接管焦点。
    if (phase === 'closed') summaryTitleRef.current?.focus({ preventScroll: true });
  }, [phase]);

  const selectedOption = selectedId ? (fixture.options.find((option) => option.id === selectedId) ?? null) : null;
  const authorization = deriveAuthorization(fixture.authorization, selectedOption);
  const nextReviewLabel = formatSliceLogicalMinute(
    fixture.clock.elapsedMinutes + (fixture.clock.nextCheckInMinutes ?? 0),
  );
  const todos = deriveTodos(fixture.todos, selectedOption, nextReviewLabel);
  const audioScene = deriveSliceAudioScene({ phase, shift: fixture.shift, authorization });

  const showReopenSlot = introSeen && phase !== 'debrief';
  const isNight = initialShiftKind === 'night';

  return (
    <SliceWorkbench
      className={cx('slice-prototype', className)}
      identity={fixture.identity}
      shift={fixture.shift}
      authorization={authorization}
      clock={fixture.clock}
      todos={todos}
      devNotice={fixture.devNotice}
      audio={audio}
      audioScene={audioScene}
      reopenSlot={
        showReopenSlot ? (
          <button
            type="button"
            className="slice-reopen"
            data-slice-action="reopen"
            aria-label="再次查看病例科普与复盘"
            onClick={() => {
              playSfx('debrief.reopen');
              dispatch({ type: 'reopen' });
            }}
          >
            <span className="slice-reopen__icon" aria-hidden="true">
              ↺
            </span>
            <span className="slice-reopen__copy">
              <span className="slice-reopen__title">再次查看病例科普与复盘</span>
              <span className="slice-reopen__hint" aria-hidden="true">
                HUD reopen slot · 演示入口
              </span>
            </span>
          </button>
        ) : undefined
      }
    >
      {phase === 'encounter' ? (
        <>
          <SliceCaseEncounter
            caseTitle={fixture.caseTitle}
            encounterLabel={fixture.encounterLabel}
            phaseLabel={fixture.phaseLabel}
            patient={fixture.patient}
            chiefComplaint={fixture.chiefComplaint}
            infoItems={fixture.infoItems}
            updates={fixture.updates}
            prompt={fixture.prompt}
            options={fixture.options}
            selectedOptionId={selectedId}
            onSelect={(option) => {
              if (!canSelectSliceOption(option, selectedId)) return;
              playSfx(SLICE_OPTION_AUDIO_EVENT[option.kind]);
              dispatch({ type: 'select', optionId: option.id });
            }}
            locked={selectedId !== null}
            lockedReason="本轮选择已记录，等待下一步流程。"
            footerNote={fixture.footerNote}
          />
          {selectedOption ? (
            <div className="slice-handoff" data-slice-handoff="true">
              <div className="slice-handoff__copy">
                <p className="slice-kicker">NEXT · 病例结束后的默认去向</p>
                <p>
                  本轮选择已记录。结束本例后将<strong>默认展示病例科普复盘</strong>：可阅读、可逐项折叠，也可以一键跳过。
                </p>
              </div>
              <button
                type="button"
                className="slice-btn slice-btn--primary slice-btn--lg"
                data-slice-action="finish-case"
                onClick={() => {
                  playSfx('encounter.finish');
                  dispatch({ type: 'finish-case' });
                }}
              >
                结束本例，查看科普复盘
                <span aria-hidden="true"> →</span>
              </button>
            </div>
          ) : null}
        </>
      ) : null}

      {phase === 'debrief' ? (
        <SliceEducationDebrief
          education={fixture.education}
          caseTitle={fixture.caseTitle}
          contextLabel={isNight ? '夜班复盘 · 占位病例 01' : '日间轮转复盘 · 占位病例 03'}
          introSeen={introSeen}
          onIntroSeen={() => dispatch({ type: 'dismiss-intro' })}
          onIntroDismiss={() => playSfx('debrief.intro-dismiss')}
          onFieldToggle={() => playSfx('debrief.field-toggle')}
          onSkip={() => {
            playSfx('debrief.skip');
            dispatch({ type: 'skip' });
          }}
          onCollapse={() => {
            playSfx('debrief.collapse');
            dispatch({ type: 'collapse' });
          }}
        />
      ) : null}

      {phase === 'closed' ? (
        <section
          className="slice-summary"
          aria-labelledby={summaryTitleId}
          data-review-outcome={reviewOutcome}
          data-slice-phase="closed"
        >
          <header className="slice-summary__head">
            <p className="slice-kicker">CASE CLOSED · 占位小结</p>
            <div className="slice-summary__titleline">
              <h1 id={summaryTitleId} ref={summaryTitleRef} tabIndex={-1} className="slice-summary__title">
                本例处置已结算（占位）
              </h1>
              <span className="slice-tag slice-tag--mint">原型流程</span>
            </div>
            <p className="slice-summary__lead">
              以下内容均为占位夹具，用于演示“病例结束 → 科普复盘 → 跳过/再次查看”的路径；不包含真实结算或医学结论。
            </p>
          </header>

          <div className="slice-summary__grid">
            <section className="slice-summary__block">
              <p className="slice-kicker">本轮选择</p>
              {selectedOption ? (
                <>
                  <h2>{selectedOption.label}</h2>
                  <p>{selectedOption.feedback?.title ?? '已记录本轮选择（占位）'}</p>
                  {selectedOption.feedback?.statusLabel ? (
                    <span className="slice-tag slice-tag--mint">{selectedOption.feedback.statusLabel}</span>
                  ) : null}
                </>
              ) : (
                <p>尚未选择任何占位选项。仍可直接查看科普复盘。</p>
              )}
            </section>
            <section className="slice-summary__block">
              <p className="slice-kicker">病例科普与复盘</p>
              <h2>{reviewOutcome === 'collapsed' ? '已收起整条科普复盘' : '已跳过科普'}</h2>
              <p>
                科普复盘不是锁死的弹窗，也不会阻止流程继续。之后可从工作台 HUD 的“再次查看病例科普与复盘”入口重新打开，首次提示不会重复出现。
              </p>
            </section>
          </div>

          <div className="slice-summary__actions">
            <button
              type="button"
              className="slice-btn slice-btn--primary"
              data-slice-action="reopen-inline"
              onClick={() => {
                playSfx('debrief.reopen');
                dispatch({ type: 'reopen' });
              }}
            >
              再次查看科普复盘
            </button>
            <button
              type="button"
              className="slice-btn slice-btn--ghost"
              data-slice-action="restart-demo"
              onClick={() => {
                playSfx('prototype.restart');
                dispatch({ type: 'reset' });
              }}
            >
              重新开始演示
            </button>
          </div>
          <p className="slice-summary__note">
            {selectedOption ? `已选选项：${selectedOption.label}。` : '尚未选择任何选项。'}
            逻辑时钟保持为 {formatSliceLogicalMinute(fixture.clock.elapsedMinutes)}（占位演示不推进时间）。
          </p>
        </section>
      ) : null}
    </SliceWorkbench>
  );
}
