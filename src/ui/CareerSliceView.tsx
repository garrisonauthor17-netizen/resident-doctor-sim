import { useState } from 'react';
import {
  CAREER_SLICE_AUTO_SLOT,
  CAREER_SLICE_STAT_KEYS,
  CAREER_SLICE_STAT_LABELS,
  buildCareerTimeline,
  completeCareerSliceShift,
  createCareerSliceSession,
  demoCareerCatalog,
  demoCareerSlicePack,
  getCareerPracticeOverview,
  getCareerSliceChoiceAvailability,
  getCareerSliceEncounter,
  parseCareerSliceSave,
  resolveCareerSliceChoice,
  serializeCareerSliceSave,
  startCareerSliceShift,
  type CareerSliceChoice,
  type CareerSliceEncounter,
  type CareerSliceHistoryRecord,
  type CareerSlicePhase,
  type CareerSliceStatKey,
  type CareerSliceState,
  type SaveStore,
  type ShiftKind,
} from '../index';

/**
 * v0.10 职业主线垂直切片的专用界面（ARCH，D-024）。
 * 它只消费 career/slice + career 内核的纯投影；不读取临床参考内核，
 * 不把夜班引擎的“必读复盘”或结局规则偷偷套到职业切片上。
 */
interface CareerSliceViewProps {
  store: SaveStore | null;
  onExit: () => void;
  onSavedChange?: (hasSave: boolean) => void;
}

interface SliceBoot {
  session: CareerSliceState | null;
  errors: string[];
  notice: string | null;
}

const timeline = buildCareerTimeline(demoCareerCatalog);
const practice = getCareerPracticeOverview(demoCareerCatalog);

const PHASE_LABELS: Record<CareerSlicePhase, string> = {
  'between-shifts': '班次之间',
  decision: '等待选择',
  debrief: '待确认复盘',
  finished: '切片完成',
};

const KIND_LABELS: Record<ShiftKind, string> = {
  day: '白班',
  outpatient: '门诊',
  'ward-round': '查房',
  emergency: '急诊',
  'on-duty': '值班',
  night: '夜班',
  handover: '交接',
  rest: '休息',
  teaching: '教学',
  other: '其他',
};

const STAT_HINTS: Record<CareerSliceStatKey, string> = {
  trust: '同组愿意协作与交托的占位测量，达到部分门槛后才可选对应做法。',
  reputation: '他人眼中可靠与担当的占位测量，不等同于真实考核成绩。',
  fatigue: '跨班次累积的消耗占位；疲劳越高，部分硬撑式选择会锁住。',
};

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function loadBoot(store: SaveStore | null): SliceBoot {
  if (!store) {
    return {
      session: null,
      errors: [],
      notice: '当前环境无法使用本地存储；仍可试玩，但进度只在本次内存中保留。',
    };
  }
  try {
    const raw = store.load(CAREER_SLICE_AUTO_SLOT);
    if (raw === null || raw === undefined) {
      return { session: null, errors: [], notice: null };
    }
    const parsed = parseCareerSliceSave(raw, demoCareerSlicePack, demoCareerCatalog);
    if (parsed.ok) {
      return { session: parsed.state, errors: [], notice: '已读取本机的职业主线切片自动存档。' };
    }
    return {
      session: null,
      errors: parsed.errors.map((issue) => `${issue.path}：${issue.message}（${issue.code}）`),
      notice: '旧存档未被修改；可开始新一局，由你决定是否覆盖。',
    };
  } catch (error) {
    return {
      session: null,
      errors: [`读取职业切片自动存档失败：${errorText(error)}`],
      notice: '旧存档未被修改；可开始新一局，由你决定是否覆盖。',
    };
  }
}

function StatMeter(props: { stat: CareerSliceStatKey; value: number }) {
  const label = CAREER_SLICE_STAT_LABELS[props.stat];
  return (
    <div className="meter">
      <div className="meter__label">
        <span>{label}</span>
        <span className="meter__value">
          {props.value}
          <small> / 100</small>
        </span>
      </div>
      <div
        className="meter__track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={props.value}
      >
        <div className={`meter__fill meter__fill--${props.stat}`} style={{ width: `${props.value}%` }} />
      </div>
      <p className="meter__hint">{STAT_HINTS[props.stat]}</p>
    </div>
  );
}

function DeltaSummary(props: { choice: CareerSliceChoice }) {
  return (
    <ul className="career-delta" aria-label="本次选择的确定性状态变化">
      {CAREER_SLICE_STAT_KEYS.map((key) => {
        const value = props.choice.effects[key] ?? 0;
        if (value === 0) return null;
        return (
          <li key={key} data-stat={key} data-direction={value > 0 ? 'up' : 'down'}>
            <span>{CAREER_SLICE_STAT_LABELS[key]}</span>
            <strong>
              {value > 0 ? '+' : ''}
              {value}
            </strong>
          </li>
        );
      })}
    </ul>
  );
}

function choiceLabel(encounter: CareerSliceEncounter | undefined, choiceId: string): string {
  return encounter?.choices.find((choice) => choice.id === choiceId)?.label ?? choiceId;
}

function HistoryList(props: {
  history: CareerSliceHistoryRecord[];
  count: number;
}) {
  if (props.history.length === 0) {
    return <p className="save-hint">还没有结束的班次。第一班完成后，选择与结果会留在这里，成为跨班次记录。</p>;
  }
  return (
    <div className="career-history-wrap">
      <ol className="career-history" aria-label="已完成班次记录">
        {[...props.history].reverse().map((record) => {
          const shift = timeline[record.shiftIndex];
          if (!shift) return null;
          const encounter = getCareerSliceEncounter(demoCareerSlicePack, record.shiftTemplateId);
          const choice = encounter.choices.find((candidate) => candidate.id === record.choiceId);
          return (
            <li key={record.shiftIndex}>
              <div className="career-history__meta">
                <span>
                  #{String(record.shiftIndex + 1).padStart(2, '0')} · {KIND_LABELS[shift.kind]}
                </span>
                <span>{shift.departmentLabel}</span>
              </div>
              <strong>{encounter.title}</strong>
              <p>{choiceLabel(encounter, record.choiceId)}</p>
              {choice ? <small>{choice.outcome}</small> : null}
            </li>
          );
        })}
      </ol>
      <p className="save-hint">已保存 {props.count} 个已结束班次的确定性记录。</p>
    </div>
  );
}

export function CareerSliceView(props: CareerSliceViewProps) {
  const [boot] = useState<SliceBoot>(() => loadBoot(props.store));
  const [session, setSession] = useState<CareerSliceState | null>(boot.session);
  const [errors, setErrors] = useState<string[]>(boot.errors);
  const [notice, setNotice] = useState<string | null>(boot.notice);

  function commit(next: CareerSliceState, note: string): void {
    setSession(next);
    setErrors([]);
    if (!props.store) {
      setNotice(`${note}；本机存储不可用，本次进度仅在内存中。`);
      return;
    }
    try {
      props.store.save(
        CAREER_SLICE_AUTO_SLOT,
        serializeCareerSliceSave(next, demoCareerSlicePack, demoCareerCatalog),
      );
      props.onSavedChange?.(true);
      setNotice(`${note}；已写入职业切片独立自动存档。`);
    } catch (error) {
      setNotice(`${note}；但自动存档写入失败：${errorText(error)}`);
    }
  }

  function startNew(): void {
    try {
      const next = createCareerSliceSession(demoCareerSlicePack, demoCareerCatalog);
      commit(next, '新的规培最后一周切片已就绪');
    } catch (error) {
      setErrors([errorText(error)]);
    }
  }

  function act(action: (current: CareerSliceState) => CareerSliceState, note: string): void {
    if (!session) return;
    try {
      const next = action(session);
      commit(next, note);
    } catch (error) {
      setErrors([errorText(error)]);
    }
  }

  if (!session) {
    return (
      <div className="app-shell career-slice">
        <header className="topbar">
          <button type="button" className="brand" onClick={props.onExit}>
            <span className="brand__mark" aria-hidden="true">
              R/
            </span>
            <span>
              <strong>规培医生</strong>
              <small>RESIDENT DOCTOR SIMULATOR · DEV BUILD</small>
            </span>
          </button>
          <div className="topbar__meta">
            <span className="dev-tag">职业主线试玩切片 · 全合成占位</span>
          </div>
        </header>

        <main className="career-intro">
          <p className="kicker">FINAL RESIDENCY WEEK · PLAYABLE CAREER SLICE</p>
          <h1>
            规培最后一周，
            <br />
            从第一班开始。
          </h1>
          <p className="career-intro__lead">
            你即将转为正式医师。接下来是 {timeline.length} 个白班、夜班与轮转班次：每班做一次合成占位选择，查看确定性结果，确认复盘后进入下一班。三项长期状态会跨班次保留，并随存档一起延续。
          </p>
          <div className="phase-note" role="note">
            <strong>可玩的是工程流程，不是正式病例或医学内容</strong>
            <span>{demoCareerSlicePack.disclaimer}</span>
          </div>
          {errors.length > 0 ? (
            <div className="alert alert--error" role="alert">
              <strong>未能读取职业切片存档：</strong>
              <ul>
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {notice ? <p className="status-line">{notice}</p> : null}
          <div className="career-intro__actions">
            <button type="button" className="btn btn--primary" onClick={startNew}>
              {errors.length > 0 ? '开始新的切片（覆盖无法读取的存档）' : '开始规培最后一周'}
              <span aria-hidden="true">→</span>
            </button>
            <button type="button" className="btn btn--ghost" onClick={props.onExit}>
              返回标题
            </button>
          </div>
          <p className="save-hint">
            职业切片使用独立自动存档位；不会覆盖或读取早期夜班占位切片的存档。当前版本只支持本机存储。
          </p>
        </main>
      </div>
    );
  }

  const active = session.career.activeShift;
  const focusIndex = active ? active.shiftIndex : session.career.nextShiftIndex;
  const currentShift = timeline[focusIndex] ?? null;
  const encounter = currentShift
    ? getCareerSliceEncounter(demoCareerSlicePack, currentShift.shiftTemplateId)
    : null;
  const pendingChoice =
    session.phase === 'debrief' && encounter && session.pendingChoiceId
      ? encounter.choices.find((choice) => choice.id === session.pendingChoiceId) ?? null
      : null;
  const done = session.history.length;
  const completedTimeline = timeline.slice(0, done);
  const dayDone = completedTimeline.filter((shift) => shift.kind === 'day').length;
  const nightDone = completedTimeline.filter((shift) => shift.kind === 'night').length;
  const currentStep = session.phase === 'finished' ? timeline.length : Math.min(timeline.length, done + 1);

  return (
    <div className="app-shell career-slice">
      <header className="topbar">
        <button type="button" className="brand" onClick={props.onExit}>
          <span className="brand__mark" aria-hidden="true">
            R/
          </span>
          <span>
            <strong>规培医生</strong>
            <small>RESIDENT DOCTOR SIMULATOR · CAREER SLICE</small>
          </span>
        </button>
        <div className="topbar__meta">
          <span className="dev-tag">职业主线试玩切片 · 全合成占位</span>
          <span className="phase-pill">
            <i aria-hidden="true" />
            {PHASE_LABELS[session.phase]}
          </span>
        </div>
      </header>

      <div className="run-strip career-run-strip">
        <div>
          <span>{active ? '正在进行 / 待确认' : session.phase === 'finished' ? '切片终点' : '下一班预览'}</span>
          <strong>{currentShift ? `${currentShift.label} · ${currentShift.departmentLabel}` : '排班已走完'}</strong>
        </div>
        <div className="beat-indicator" aria-label="职业切片班次进度">
          <span>最后一周排班进度</span>
          <strong>
            {session.phase === 'finished' ? timeline.length : currentStep} / {timeline.length} ·{' '}
            {currentShift ? KIND_LABELS[currentShift.kind] : '切片终点'}
          </strong>
          <div className="beat-track" aria-hidden="true">
            {timeline.map((shift, index) => (
              <i
                key={shift.index}
                data-kind={shift.kind}
                data-state={index < done ? 'done' : index === focusIndex && session.phase !== 'finished' ? 'current' : 'todo'}
              />
            ))}
          </div>
          <small>白班与夜班同等计入 · 按轨道逐班推进</small>
        </div>
        <dl>
          <div>
            <dt>已结束班次</dt>
            <dd>{String(done).padStart(2, '0')}</dd>
          </div>
          <div>
            <dt>已完成白班</dt>
            <dd>{dayDone}</dd>
          </div>
          <div>
            <dt>已完成夜班</dt>
            <dd>{nightDone}</dd>
          </div>
          <div>
            <dt>已做选择</dt>
            <dd>{done}</dd>
          </div>
        </dl>
      </div>

      {errors.length > 0 ? (
        <div className="alert alert--error" role="alert">
          <strong>操作未生效，当前进度保持不变：</strong>
          <ul>
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <main className="play-layout career-play-layout">
        <div className="stage">
          {session.phase === 'between-shifts' && currentShift && encounter ? (
            <article className="event-card career-card" key={`between-${currentShift.index}`}>
              <div className="event-card__meta">
                <span>SHIFT {String(currentShift.index + 1).padStart(2, '0')} / {timeline.length} · BETWEEN SHIFTS</span>
                <span>{currentShift.stageLabel} · {currentShift.departmentLabel}</span>
              </div>
              <h1>{currentShift.label}</h1>
              <p className="event-card__body">
                {currentShift.rotationLabel}的这一班已排入你的最后一周。下一班开始时，你会面对一份完全合成的占位遭遇；先看清楚班次类型，再决定如何分配自己的精力。
              </p>
              <dl className="career-brief">
                <div>
                  <dt>班次类型</dt>
                  <dd>{KIND_LABELS[currentShift.kind]}</dd>
                </div>
                <div>
                  <dt>科室 / 阶段</dt>
                  <dd>{currentShift.departmentLabel} · {currentShift.stageLabel}</dd>
                </div>
                <div>
                  <dt>计划时长</dt>
                  <dd>{Math.round(currentShift.durationMinutes / 60)} 小时（占位）</dd>
                </div>
                <div>
                  <dt>当前授权</dt>
                  <dd>{practice?.authorization.label ?? '规培末期 · 一线授权内工作'}</dd>
                </div>
              </dl>
              <div className="career-decision-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => act((current) => startCareerSliceShift(current, demoCareerSlicePack, demoCareerCatalog), '本班已开始，等待你的选择')}
                >
                  开始本班次
                  <span aria-hidden="true">→</span>
                </button>
                <span className="save-hint">开始后逻辑时钟停留本班起点；确认复盘时再推进并结束本班。</span>
              </div>
              <p className="event-card__foot">本班遭遇标题预告：{encounter.title}。这是占位试玩流程，不提供真实临床任务或医学结论。</p>
            </article>
          ) : null}

          {session.phase === 'decision' && currentShift && encounter ? (
            <article className="event-card career-card" key={`decision-${currentShift.index}`}>
              <div className="event-card__meta">
                <span>CAREER ENCOUNTER · SYNTHETIC PLACEHOLDER · {encounter.id}</span>
                <span>{KIND_LABELS[currentShift.kind]} · {currentShift.departmentLabel}</span>
              </div>
              <h1>{encounter.title}</h1>
              <p className="event-card__body">{encounter.body}</p>
              <div className="choices-heading">
                <span>你的决定</span>
                <small>确定性占位结果 · 门槛只读当前状态，不做随机惩罚</small>
              </div>
              <ol className="choices">
                {encounter.choices.map((choice, index) => {
                  const availability = getCareerSliceChoiceAvailability(session.stats, choice);
                  return (
                    <li key={choice.id}>
                      <button
                        type="button"
                        className="choice career-choice"
                        disabled={!availability.available}
                        title={availability.available ? undefined : availability.unmet.join('；')}
                        onClick={() => act((current) => resolveCareerSliceChoice(current, demoCareerSlicePack, demoCareerCatalog, choice.id), '选择已结算，等待确认复盘')}
                      >
                        <span className="choice__index">{String(index + 1).padStart(2, '0')}</span>
                        <span className="career-choice__text">
                          <span className="choice__label">{choice.label}</span>
                          {choice.detail ? <small className="career-choice__detail">{choice.detail}</small> : null}
                          {!availability.available ? (
                            <small className="career-choice__locked">当前不可选：{availability.unmet.join('；')}</small>
                          ) : null}
                        </span>
                        <span className="choice__state">{availability.available ? '选择 →' : '未满足门槛'}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <p className="event-card__foot">选择会立即结算长期状态并写入自动存档；你还需要在复盘页明确确认，才会结束本班并推进排班。</p>
            </article>
          ) : null}

          {session.phase === 'debrief' && currentShift && encounter && pendingChoice ? (
            <article className="event-card career-card career-card--debrief" key={`debrief-${currentShift.index}`}>
              <div className="event-card__meta">
                <span>SHIFT DEBRIEF · 等待确认 · {encounter.id}</span>
                <span>{currentShift.label}</span>
              </div>
              <p className="kicker career-debrief__kicker">本班占位复盘</p>
              <h1>{pendingChoice.label}</h1>
              <p className="event-card__body">{pendingChoice.outcome}</p>
              <div className="career-result">
                <div className="career-result__heading">
                  <span>确定性结算</span>
                  <small>结果仅来自你的选择；没有骰子、随机失误或隐藏惩罚。</small>
                </div>
                <DeltaSummary choice={pendingChoice} />
                <p className="save-hint">
                  长期状态已更新并写入存档。确认复盘前，逻辑时钟仍停在起点，本班尚未计入已完成班次与累计次数。
                </p>
              </div>
              <div className="career-decision-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => act((current) => completeCareerSliceShift(current, demoCareerSlicePack, demoCareerCatalog), '已确认复盘，本班结束并推进到下一班')}
                >
                  {done + 1 >= timeline.length ? '确认复盘，走完最后一周 →' : '确认复盘，结束本班 →'}
                </button>
              </div>
              <p className="event-card__foot">这里是职业切片的合成结算页，不是正式病例科普或医学结论，也不声称提供真实医院制度。</p>
            </article>
          ) : null}

          {session.phase === 'finished' ? (
            <article className="event-card career-card career-card--finished">
              <div className="event-card__meta">
                <span>SLICE COMPLETE · OPEN PROTOTYPE ENDING</span>
                <span>{practice?.phaseLabel} → {practice?.nextRoleLabel}</span>
              </div>
              <p className="kicker career-debrief__kicker">规培最后一周 · 合成试玩终点</p>
              <h1>{timeline.length} 个班次走完了，白班与夜班都算数。</h1>
              <p className="event-card__body">
                你走完了这条试玩排班：急诊为主轴，多个科室轮转，白班和夜班留下同等份量的记录。最后一周就此翻页，但这里不宣布唯一固定的正式结局，也不替你写好转正之后的故事——正式主线、病例、关系与多种收束仍由后续内容接入。
              </p>
              <dl className="career-final-stats">
                <div>
                  <dt>已结束班次</dt>
                  <dd>{done} / {timeline.length}</dd>
                </div>
                <div>
                  <dt>白班 / 夜班</dt>
                  <dd>{dayDone} / {nightDone}</dd>
                </div>
                {CAREER_SLICE_STAT_KEYS.map((key) => (
                  <div key={key}>
                    <dt>{CAREER_SLICE_STAT_LABELS[key]}</dt>
                    <dd>{session.stats[key]}</dd>
                  </div>
                ))}
              </dl>
              <div className="career-decision-actions">
                <button type="button" className="btn btn--primary" onClick={startNew}>
                  重新开始最后一周
                  <span aria-hidden="true">↻</span>
                </button>
                <button type="button" className="btn btn--ghost" onClick={props.onExit}>
                  返回标题（保留本局档案）
                </button>
              </div>
              <p className="event-card__foot">重新开始会用新一局的初始状态覆盖本切片的自动存档，不会影响旧夜班切片存档。当前原型不包含正式结局、真实病例或医学结论。</p>
            </article>
          ) : null}

          {!currentShift && session.phase !== 'finished' ? (
            <div className="alert alert--error" role="alert">没有可显示的排班班次；请返回标题后重试。</div>
          ) : null}

          {notice ? <p className="status-line status-line--run">{notice}</p> : null}
          <div className="run-actions">
            <button type="button" className="btn btn--text" onClick={props.onExit}>
              ← 返回标题（保留职业切片进度）
            </button>
            <span>职业主线试玩切片 · 独立本地自动存档 · 不读取旧夜班进度</span>
          </div>
        </div>

        <aside className="hud career-hud" aria-label="职业切片长期状态">
          <section className="panel">
            <div className="panel__heading">
              <h2>长期状态</h2>
              <span>跨班次保留</span>
            </div>
            <div className="meters">
              {CAREER_SLICE_STAT_KEYS.map((key) => (
                <StatMeter key={key} stat={key} value={session.stats[key]} />
              ))}
            </div>
            <p className="save-hint">三项均为合成占位的 0–100 整数测量，只由已选方案确定性改变；不代表真实心理测评、职业考核或健康指标。</p>
          </section>

          <section className="panel">
            <div className="panel__heading">
              <h2>当前定位</h2>
              <span>排班与授权</span>
            </div>
            <dl className="plain-values">
              <div>
                <dt>职业阶段</dt>
                <dd>{practice?.phaseLabel ?? '规培最后一周'} → {practice?.nextRoleLabel ?? '正式医师'}</dd>
              </div>
              <div>
                <dt>当前授权</dt>
                <dd>{practice?.authorization.label ?? '规培末期 · 一线授权内工作'}</dd>
              </div>
              <div>
                <dt>当前班次</dt>
                <dd>{currentShift ? `${currentShift.departmentLabel} · ${KIND_LABELS[currentShift.kind]}` : '已走完全部班次'}</dd>
              </div>
              <div>
                <dt>切片阶段</dt>
                <dd>{PHASE_LABELS[session.phase]}</dd>
              </div>
              <div>
                <dt>逻辑时钟</dt>
                <dd>{session.career.logicalMinute} 分钟（占位）</dd>
              </div>
            </dl>
            <p className="save-hint">授权口径沿用职业内核：初期规培受监督仅是前史，当前在授权内承担一线工作，超出范围仍应请示或协作。</p>
          </section>

          <section className="panel">
            <div className="panel__heading">
              <h2>班次记录</h2>
              <span>{done} / {timeline.length}</span>
            </div>
            <HistoryList history={session.history} count={done} />
          </section>
        </aside>
      </main>
    </div>
  );
}
