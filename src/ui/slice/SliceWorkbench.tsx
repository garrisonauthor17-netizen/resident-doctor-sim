import { useId } from 'react';
import { SliceAudioControls } from './SliceAudioControls';
import { SliceAudioSceneSync } from './SliceAudioSceneSync';
import {
  SLICE_AUTHORIZATION_LEGEND,
  SLICE_TODO_STATUS_LABELS,
  formatSliceLogicalMinute,
  formatSliceRemainingMinute,
  sliceAuthorizationActiveScope,
  sliceAuthorizationLabel,
  sliceShiftKindLabel,
  summarizeSliceTodos,
} from './labels';
import type { SliceWorkbenchProps } from './types';

function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

/**
 * 工作台 / HUD 外壳：纯展示组件，不读存档、不推进逻辑时钟。
 * 身份、班次、授权、时钟与待办都由 props 注入；主区内容通过 children 传入。
 */
export function SliceWorkbench({
  identity,
  shift,
  authorization,
  clock,
  todos,
  children,
  reopenSlot,
  hudExtra,
  onExit,
  exitLabel,
  devNotice,
  audio,
  audioScene,
  className,
}: SliceWorkbenchProps) {
  const shiftHeadingId = useId();
  const authHeadingId = useId();
  const clockHeadingId = useId();
  const todoHeadingId = useId();

  const shiftKind = sliceShiftKindLabel(shift);
  const authLabel = sliceAuthorizationLabel(authorization);
  const activeScope = sliceAuthorizationActiveScope(authorization.scope);
  const pendingReviewCount = authorization.pendingReviewCount ?? 0;

  const clockLabel = formatSliceLogicalMinute(clock.elapsedMinutes);
  const duration =
    typeof clock.shiftDurationMinutes === 'number' && clock.shiftDurationMinutes > 0
      ? clock.shiftDurationMinutes
      : null;
  const elapsedClamped = duration !== null ? Math.min(Math.max(0, Math.round(clock.elapsedMinutes)), duration) : null;
  const progressPercent = duration !== null && elapsedClamped !== null ? Math.min(100, Math.max(0, (elapsedClamped / duration) * 100)) : null;

  const nextCheckIn =
    typeof clock.nextCheckInMinutes === 'number' && Number.isFinite(clock.nextCheckInMinutes)
      ? Math.max(0, Math.round(clock.nextCheckInMinutes))
      : null;
  const nextCheckInClock = nextCheckIn !== null ? formatSliceLogicalMinute(clock.elapsedMinutes + nextCheckIn) : null;

  const todoSummary = summarizeSliceTodos(todos);
  const departmentKindLabel = shift.departmentKindLabel ?? (shift.isAnchorDepartment ? '急诊主轴' : undefined);

  return (
    <div
      className={cx('slice-shell', className)}
      data-shift-kind={shift.shiftKind}
      data-anchor-department={shift.isAnchorDepartment ? 'true' : 'false'}
      data-authorization-scope={authorization.scope}
    >
      {audio && audioScene ? <SliceAudioSceneSync audio={audio} scene={audioScene} /> : null}
      <header className="slice-topbar">
        <div className="slice-brand">
          <span className="slice-brand__mark" aria-hidden="true">
            R/
          </span>
          <div className="slice-brand__copy">
            <p className="slice-brand__eyebrow">{identity.englishLabel ?? 'RESIDENT DOCTOR SIMULATOR · WARD SLICE'}</p>
            <p className="slice-brand__title">{identity.gameTitle ?? '规培医生'}</p>
          </div>
        </div>
        <div className="slice-topbar__meta">
          {devNotice ? <span className="slice-tag slice-tag--amber">{devNotice}</span> : null}
          <span className="slice-topbar__phase">
            <span className="slice-dot" aria-hidden="true" />
            {identity.phaseLabel}
          </span>
          {onExit ? (
            <button type="button" className="slice-btn slice-btn--ghost slice-btn--sm" onClick={onExit}>
              {exitLabel ?? '返回'}
            </button>
          ) : null}
        </div>
      </header>

      <section className="slice-runstrip" aria-label="当前班次概览">
        <div className="slice-runstrip__item">
          <span className="slice-kicker">规培身份</span>
          <strong>{identity.phaseLabel}</strong>
          <span className="slice-runstrip__sub">
            <span aria-hidden="true">→ </span>
            {identity.nextRoleLabel}
          </span>
        </div>
        <div className="slice-runstrip__item">
          <span className="slice-kicker">当前科室 / 班次</span>
          <span className="slice-runstrip__shiftline">
            <strong>{shift.departmentLabel}</strong>
            <span className={cx('slice-shift-badge', `slice-shift-badge--${shift.shiftKind}`)}>{shiftKind}</span>
            {departmentKindLabel ? (
              <span className={cx('slice-chip', shift.isAnchorDepartment && 'slice-chip--mint')}>{departmentKindLabel}</span>
            ) : null}
          </span>
          <span className="slice-runstrip__sub">
            {shift.shiftLabel}
            {shift.windowLabel ? ` · ${shift.windowLabel}` : ''}
          </span>
        </div>
        <div className="slice-runstrip__item">
          <span className="slice-kicker">逻辑时钟</span>
          <strong className="slice-runstrip__clock">{clockLabel}</strong>
          <span className="slice-runstrip__sub">
            {nextCheckIn !== null && nextCheckInClock !== null
              ? `距下次复评/回传 ${formatSliceRemainingMinute(nextCheckIn)}`
              : '非现实时间 · 仅随流程推进'}
          </span>
        </div>
      </section>

      <div className="slice-layout">
        <section className="slice-stage" aria-label="当前切片工作区">
          {children}
        </section>

        <aside className="slice-hud" aria-label="规培工作台 HUD">
          {audio ? <SliceAudioControls audio={audio} scene={audioScene} /> : null}
          <section className="slice-hud__card slice-hud__card--identity">
            <div className="slice-hud__head">
              <span className="slice-kicker">身份轨迹</span>
              <span className="slice-hud__stamp">SLICE · 01</span>
            </div>
            <p className="slice-hud__identity-phase">{identity.phaseLabel}</p>
            <p className="slice-hud__identity-next">
              <span aria-hidden="true">→</span> {identity.nextRoleLabel}
            </p>
            {identity.physicianLabel ? <p className="slice-hud__muted">{identity.physicianLabel}</p> : null}
            {identity.buildLabel ? <p className="slice-hud__stamp">{identity.buildLabel}</p> : null}
          </section>

          <section className="slice-hud__card" aria-labelledby={shiftHeadingId}>
            <div className="slice-hud__head">
              <h2 id={shiftHeadingId}>当前班次</h2>
              <span className={cx('slice-shift-badge', `slice-shift-badge--${shift.shiftKind}`)}>{shiftKind}</span>
            </div>
            <p className="slice-hud__strong">{shift.departmentLabel}</p>
            <p className="slice-hud__body">{shift.shiftLabel}</p>
            <div className="slice-hud__chips">
              {departmentKindLabel ? (
                <span className={cx('slice-chip', shift.isAnchorDepartment && 'slice-chip--mint')}>{departmentKindLabel}</span>
              ) : null}
              {shift.indexLabel ? <span className="slice-chip">班次 {shift.indexLabel}</span> : null}
              {shift.windowLabel ? <span className="slice-chip">{shift.windowLabel}</span> : null}
            </div>
            <p className="slice-hud__footnote">白班与夜班同为正式班次，权重与叙事机会同等。</p>
          </section>

          <section className="slice-hud__card slice-hud__card--auth" data-current-scope={authorization.scope}>
            <div className="slice-hud__head">
              <h2 id={authHeadingId}>授权状态</h2>
              {pendingReviewCount > 0 ? (
                <span className="slice-chip slice-chip--amber">待回传 {pendingReviewCount}</span>
              ) : null}
            </div>
            <div className="slice-auth-states" role="list" aria-labelledby={authHeadingId}>
              {SLICE_AUTHORIZATION_LEGEND.map((item) => {
                const active = item.scope === activeScope;
                return (
                  <div
                    key={item.scope}
                    role="listitem"
                    className="slice-auth-state"
                    data-active={active ? 'true' : 'false'}
                    data-scope={item.scope}
                  >
                    <span className="slice-auth-state__dot" aria-hidden="true" />
                    <span className="slice-auth-state__label">{item.label}</span>
                    {active ? <span className="slice-auth-state__flag">当前</span> : null}
                  </div>
                );
              })}
            </div>
            <p className="slice-auth-current">
              当前：<strong>{authLabel}</strong>
            </p>
            <p className="slice-hud__body">{authorization.note ?? '可在授权范围内承担一线工作；范围外须请示、会诊或上级审签。'}</p>
          </section>

          <section className="slice-hud__card" aria-labelledby={clockHeadingId}>
            <div className="slice-hud__head">
              <h2 id={clockHeadingId}>逻辑时钟</h2>
              <span className="slice-hud__stamp">非现实时间</span>
            </div>
            <p className="slice-clock__value">{clockLabel}</p>
            {duration !== null && elapsedClamped !== null && progressPercent !== null ? (
              <div
                className="slice-clock__bar"
                role="progressbar"
                aria-label="班次逻辑进度"
                aria-valuemin={0}
                aria-valuemax={duration}
                aria-valuenow={elapsedClamped}
                aria-valuetext={`已进行 ${clockLabel}，班次总逻辑时长 ${duration} 分钟`}
              >
                <span style={{ width: `${progressPercent}%` }} />
              </div>
            ) : null}
            <div className="slice-clock__meta">
              <span>起点 T+00:00</span>
              {duration !== null ? <span>逻辑时长 {duration} 分钟</span> : null}
            </div>
            {nextCheckIn !== null && nextCheckInClock !== null ? (
              <p className="slice-clock__next">
                <span className="slice-dot slice-dot--amber" aria-hidden="true" />
                {clock.nextCheckInLabel ?? '下一次复评 / 回传'}：{nextCheckInClock}（还有 {formatSliceRemainingMinute(nextCheckIn)}）
              </p>
            ) : null}
          </section>

          <section className="slice-hud__card" aria-labelledby={todoHeadingId}>
            <div className="slice-hud__head">
              <h2 id={todoHeadingId}>待办摘要</h2>
              <span className="slice-hud__count">{todoSummary.pending} 项未完成</span>
            </div>
            <div className="slice-todo-summary" aria-label="待办计数">
              <span className="slice-chip">
                未完成 {todoSummary.pending} / {todoSummary.total}
              </span>
              {todoSummary.waiting > 0 ? <span className="slice-chip slice-chip--amber">等待回传 {todoSummary.waiting}</span> : null}
              {todoSummary.overdue > 0 ? <span className="slice-chip slice-chip--danger">已超时 {todoSummary.overdue}</span> : null}
              {todoSummary.done > 0 ? <span className="slice-chip slice-chip--mint">已完成 {todoSummary.done}</span> : null}
            </div>
            {todos.length === 0 ? (
              <p className="slice-hud__muted">当前没有待办事项。</p>
            ) : (
              <ul className="slice-todos">
                {todos.map((todo) => (
                  <li key={todo.id} className={cx('slice-todo', `slice-todo--${todo.status}`)} data-todo-status={todo.status}>
                    <span className="slice-todo__dot" aria-hidden="true" />
                    <div className="slice-todo__main">
                      <p className="slice-todo__label">{todo.label}</p>
                      {todo.dueLabel || todo.ownerLabel || todo.priority === 'time-sensitive' || todo.priority === 'escalated' ? (
                        <p className="slice-todo__meta">
                          {todo.priority === 'time-sensitive' ? <span className="slice-todo__flag">时敏</span> : null}
                          {todo.priority === 'escalated' ? (
                            <span className="slice-todo__flag slice-todo__flag--amber">已升级</span>
                          ) : null}
                          {todo.dueLabel ? <span>{todo.dueLabel}</span> : null}
                          {todo.ownerLabel ? <span>{todo.ownerLabel}</span> : null}
                        </p>
                      ) : null}
                    </div>
                    <span className="slice-todo__status">{SLICE_TODO_STATUS_LABELS[todo.status]}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {hudExtra ? <div className="slice-hud__extra">{hudExtra}</div> : null}
          {reopenSlot ? <div className="slice-hud__slot">{reopenSlot}</div> : null}
        </aside>
      </div>
    </div>
  );
}
