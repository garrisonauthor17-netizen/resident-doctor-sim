import { useState, type ReactNode } from 'react';
import {
  CAREER_SLICE_AUTO_SLOT,
  CAREER_SLICE_STAT_KEYS,
  CAREER_SLICE_STAT_LABELS,
  buildCareerTimeline,
  closeCareerSliceReview,
  completeCareerSliceShift,
  createCareerSliceSession,
  demoCareerCatalog,
  demoCareerSlicePack,
  getCareerPracticeOverview,
  getCareerSliceEncounter,
  markCareerSliceIntroSeen,
  openCareerSliceReview,
  parseCareerSliceSave,
  resolveCareerSliceChoice,
  serializeCareerSliceSave,
  startCareerSliceShift,
  type CareerPracticeOverview,
  type CareerSliceChoice,
  type CareerSliceHistoryRecord,
  type CareerSliceState,
  type CareerSliceStats,
  type SaveStore,
} from '../index';
import {
  CAREER_SLICE_KIND_LABELS,
  buildCareerSliceAuthorization,
  buildCareerSliceClock,
  buildCareerSliceEducationContent,
  buildCareerSliceEncounterProps,
  buildCareerSliceIdentity,
  buildCareerSliceShiftContext,
  careerSliceShiftNumber,
} from './careerSliceAdapter';
import { SliceCaseEncounter } from './slice/SliceCaseEncounter';
import { SliceEducationDebrief } from './slice/SliceEducationDebrief';
import { SliceWorkbench } from './slice/SliceWorkbench';
import type { SliceCaseOption } from './slice/types';
import { ArtShiftBanner, type ArtTheme } from './art/ArtShiftBanner';

/**
 * v0.10 职业主线垂直切片入口（ARCH，D-025）。
 *
 * 主区域使用 resident-ui-dev 的 SliceWorkbench / SliceCaseEncounter / SliceEducationDebrief；
 * 状态只来自 career/slice 纯函数。此为全合成职业试玩，不含患者与医学内容：
 * - 白班与夜班同等推进，急诊为主轴、多科室轮转；
 * - 每个班次：开始 → 一次合成选择（立即确定性结算）→ 非模态复盘（可跳过）→ 确认后归档并推进；
 * - 首次复盘提示、已确认/跳过与主动“再次查看”通过 debrief 字段存入独立自动存档。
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

function requirePractice(): CareerPracticeOverview {
  const value = getCareerPracticeOverview(demoCareerCatalog);
  if (!value) throw new Error('演示职业目录缺少 practice 声明。');
  return value;
}

const practice = requirePractice();
const TOTAL_SHIFTS = timeline.length;
const ANCHOR_DEPARTMENT_ID = practice.shiftPolicy.anchorDepartmentId;

const STAT_HINTS: Record<(typeof CAREER_SLICE_STAT_KEYS)[number], string> = {
  trust: '同组愿意协作与交托的合成占位；只由所选的合成方案改变。',
  reputation: '他人眼中可靠与担当的合成占位；不等同于真实考核成绩。',
  fatigue: '跨班次累积的耗占位；部分硬撑式选项会被当前数值锁住。',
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

function choiceOf(choiceId: string | null, choices: CareerSliceChoice[]): CareerSliceChoice | null {
  if (choiceId === null) return null;
  return choices.find((choice) => choice.id === choiceId) ?? null;
}

function StatMeter(props: { stat: (typeof CAREER_SLICE_STAT_KEYS)[number]; value: number }) {
  const label = CAREER_SLICE_STAT_LABELS[props.stat];
  const width = Math.min(100, Math.max(0, props.value));
  return (
    <div className="career-hud-stat" data-stat={props.stat}>
      <div className="career-hud-stat__head">
        <span>{label}</span>
        <span className="career-hud-stat__value">
          <strong>{props.value}</strong>
          <small> / 100</small>
        </span>
      </div>
      <div
        className="career-hud-stat__track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={props.value}
      >
        <span className={`career-hud-stat__fill career-hud-stat__fill--${props.stat}`} style={{ width: `${width}%` }} />
      </div>
      <p className="career-hud-stat__hint">{STAT_HINTS[props.stat]}</p>
    </div>
  );
}

function CareerStatsHud(props: { stats: CareerSliceStats }) {
  return (
    <section className="slice-hud__card career-hud-stats" aria-labelledby="career-long-term-state-heading">
      <div className="slice-hud__head">
        <h2 id="career-long-term-state-heading">长期状态</h2>
        <span className="slice-hud__stamp">跨班次保留</span>
      </div>
      {CAREER_SLICE_STAT_KEYS.map((key) => (
        <StatMeter key={key} stat={key} value={props.stats[key]} />
      ))}
      <p className="career-hud-stats__note">
        三项均为合成占位的 0–100 整数测量，只由已选方案确定性改变；不代表真实心理测评、职业考核或健康指标。
      </p>
    </section>
  );
}

function DeltaChips(props: { delta: CareerSliceStats }) {
  const changed = CAREER_SLICE_STAT_KEYS.filter((key) => props.delta[key] !== 0);
  if (changed.length === 0) {
    return <p className="career-delta-empty">本次选择未改变长期状态。</p>;
  }
  return (
    <ul className="career-delta-chips" aria-label="已落盘的长期状态变化">
      {changed.map((key) => {
        const value = props.delta[key];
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

function CareerHistory(props: { history: CareerSliceHistoryRecord[] }) {
  return (
    <ol className="career-record-list" aria-label="已完成班次记录">
      {[...props.history].reverse().map((record) => {
        const shift = timeline[record.shiftIndex];
        if (!shift) return null;
        const encounter = getCareerSliceEncounter(demoCareerSlicePack, record.shiftTemplateId);
        const choice = choiceOf(record.choiceId, encounter.choices);
        return (
          <li key={record.shiftIndex} data-shift-index={record.shiftIndex}>
            <div className="career-record__meta">
              <span>
                #{String(record.shiftIndex + 1).padStart(2, '0')} · {CAREER_SLICE_KIND_LABELS[shift.kind]} · {shift.departmentLabel}
              </span>
              <span>{careerSliceShiftNumber(shift.index, TOTAL_SHIFTS)}</span>
            </div>
            <strong>{encounter.title}</strong>
            <p>你的选择：{choice?.label ?? record.choiceId}</p>
            {choice ? <p className="career-record__outcome">{choice.outcome}</p> : null}
            <div className="career-record__delta">
              <span>确定性结算</span>
              <DeltaChips delta={record.delta} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function SliceMessages(props: { notice: string | null; errors: string[] }) {
  if (!props.notice && props.errors.length === 0) return null;
  return (
    <div className="career-slice-messages" aria-live="polite">
      {props.errors.length > 0 ? (
        <div className="career-slice-messages__errors" role="alert">
          <strong>操作未完成</strong>
          <ul>
            {props.errors.map((message, index) => (
              <li key={`${index}-${message}`}>{message}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {props.notice ? <p className="career-slice-messages__notice">{props.notice}</p> : null}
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

  function act(action: (current: CareerSliceState) => CareerSliceState, note: string): boolean {
    if (!session) return false;
    try {
      const next = action(session);
      commit(next, note);
      return true;
    } catch (error) {
      setErrors([errorText(error)]);
      return false;
    }
  }

  if (!session) {
    return (
      <div className="slice-shell career-slice-boot" data-slice-phase="boot">
        <section className="slice-summary career-slice-boot__card" aria-labelledby="career-slice-boot-title">
          <header className="slice-summary__head">
            <p className="slice-kicker">FINAL RESIDENCY WEEK · 规培最后一周</p>
            <div className="slice-summary__titleline">
              <h1 id="career-slice-boot-title" className="slice-summary__title">
                规培最后一周，从第一班开始。
              </h1>
              <span className="slice-tag slice-tag--amber">全合成占位</span>
            </div>
            <p className="slice-summary__lead">
              你是正处在规培最后一周的住院医师，马上要转为正式医师。接下来试玩 16 个全合成占位班次：
              白班与夜班同等重要，以急诊科为主轴，依次轮转六个科室。选择在授权范围内的一线工作取舍，结果由你确认。
            </p>
          </header>

          <div className="career-boot-facts">
            <div>
              <span>职业阶段</span>
              <strong>{practice.phaseLabel} → {practice.nextRoleLabel}</strong>
            </div>
            <div>
              <span>当前授权</span>
              <strong>{practice.authorization.label}</strong>
            </div>
            <div>
              <span>排班结构</span>
              <strong>16 班次 · 白班 5 / 夜班 5 · 急诊主轴</strong>
            </div>
          </div>

          <div className="slice-summary__actions">
            <button type="button" className="slice-btn slice-btn--primary" data-slice-action="start-new" onClick={startNew}>
              开始规培最后一周
              <span aria-hidden="true"> →</span>
            </button>
            <button type="button" className="slice-btn slice-btn--ghost" onClick={props.onExit}>
              返回标题
            </button>
          </div>
          <SliceMessages notice={notice} errors={errors} />
          <p className="slice-summary__note">
            当前只开放早期合成夜班兼容切片与职业主线合成切片；这不是正式剧情或医学模拟。
            职业切片使用独立自动存档，不读取或覆盖旧夜班切片。初期规培受监督仅是前史与权限对照，当前阶段在授权范围内承担一线工作。
          </p>
        </section>
      </div>
    );
  }

  const { career, stats, phase, history } = session;
  const activeReview = phase === 'debrief' && career.activeShift !== null;
  const reviewingArchive =
    (phase === 'between-shifts' || phase === 'finished') &&
    career.activeShift === null &&
    history.length > 0 &&
    session.debrief?.reviewOpen === true;
  const canReopen =
    history.length > 0 &&
    (phase === 'between-shifts' || phase === 'finished') &&
    career.activeShift === null;

  const lastRecord = history.length > 0 ? history[history.length - 1] : null;
  let displayShift = timeline[Math.min(career.nextShiftIndex, TOTAL_SHIFTS - 1)];
  if (reviewingArchive && lastRecord) {
    displayShift = timeline[lastRecord.shiftIndex];
  } else if (career.activeShift) {
    displayShift = timeline[career.activeShift.shiftIndex];
  } else if (phase === 'finished') {
    displayShift = timeline[TOTAL_SHIFTS - 1];
  }

  const archivedShift = reviewingArchive && lastRecord ? timeline[lastRecord.shiftIndex] : null;
  if (!displayShift) {
    throw new Error('演示职业目录没有可显示的班次。');
  }

  // 美术只跟随展示状态：复盘/终点用 review；夜班永不复用白班场景；其余用 day。
  const artTheme: ArtTheme =
    activeReview || reviewingArchive || phase === 'finished'
      ? 'review'
      : displayShift.kind === 'night'
        ? 'night'
        : 'day';
  const showDayScene =
    artTheme === 'day' &&
    phase === 'decision' &&
    displayShift.kind === 'day' &&
    displayShift.departmentId === ANCHOR_DEPARTMENT_ID;

  let elapsedMinutes: number;
  if (reviewingArchive || phase === 'finished') {
    elapsedMinutes = displayShift.durationMinutes;
  } else if (career.activeShift) {
    elapsedMinutes = career.logicalMinute - career.activeShift.startedAtMinute;
  } else {
    elapsedMinutes = Math.max(0, career.logicalMinute - displayShift.startMinute);
  }

  const identityBase = buildCareerSliceIdentity(practice, phase);
  const identity = reviewingArchive && lastRecord
    ? {
        ...identityBase,
        phaseLabel: `${practice.phaseLabel} · 回看第 ${String(lastRecord.shiftIndex + 1).padStart(2, '0')} 班复盘`,
      }
    : identityBase;
  const shiftContext = buildCareerSliceShiftContext(displayShift, TOTAL_SHIFTS, {
    isAnchorDepartment: displayShift.departmentId === ANCHOR_DEPARTMENT_ID,
    archivedReview: reviewingArchive,
    completed: phase === 'finished',
  });
  const clock = buildCareerSliceClock(displayShift, elapsedMinutes);

  function selectOption(option: SliceCaseOption): void {
    if (!session || session.phase !== 'decision') return;
    act(
      (current) => resolveCareerSliceChoice(current, demoCareerSlicePack, demoCareerCatalog, option.id),
      '选择已按合成效果结算，等待你确认复盘',
    );
  }

  function beginShift(): void {
    if (!session || session.phase !== 'between-shifts') return;
    act((current) => startCareerSliceShift(current, demoCareerSlicePack, demoCareerCatalog), '本班已开始等待选择');
  }

  function acknowledgeIntro(): void {
    if (!session) return;
    act(
      (current) => markCareerSliceIntroSeen(current, demoCareerSlicePack, demoCareerCatalog),
      '已记录首次复盘提示已确认，本班仍等待确认',
    );
  }

  function finishActiveReview(endTitle: string): void {
    if (!session || session.phase !== 'debrief') return;
    act(
      (current) =>
        completeCareerSliceShift(
          markCareerSliceIntroSeen(current, demoCareerSlicePack, demoCareerCatalog),
          demoCareerSlicePack,
          demoCareerCatalog,
        ),
      endTitle,
    );
  }

  function reopenArchivedReview(): void {
    if (!session) return;
    act(
      (current) => openCareerSliceReview(current, demoCareerSlicePack, demoCareerCatalog),
      '已打开上一班的归档复盘，不推进时钟',
    );
  }

  function closeArchivedReview(): void {
    if (!session) return;
    act(
      (current) => closeCareerSliceReview(current, demoCareerSlicePack, demoCareerCatalog),
      '已收起归档复盘，保留当前进度',
    );
  }

  let mainContent: ReactNode;
  let reviewMode: 'active' | 'archived' | null = null;
  let visiblePhase: string = phase;

  if (phase === 'decision' && career.activeShift) {
    const encounter = getCareerSliceEncounter(demoCareerSlicePack, displayShift.shiftTemplateId);
    mainContent = (
      <SliceCaseEncounter
        {...buildCareerSliceEncounterProps(session, demoCareerSlicePack, encounter, {
          shift: displayShift,
          total: TOTAL_SHIFTS,
          isAnchorDepartment: displayShift.departmentId === ANCHOR_DEPARTMENT_ID,
          practice,
        })}
        onSelect={selectOption}
      />
    );
  } else if (activeReview && career.activeShift) {
    reviewMode = 'active';
    const encounter = getCareerSliceEncounter(demoCareerSlicePack, displayShift.shiftTemplateId);
    const choice = choiceOf(session.pendingChoiceId, encounter.choices);
    if (!choice) throw new Error('当前待确认复盘缺少对应的合成选择。');
    const introSeen = session.debrief?.introSeen ?? false;
    mainContent = (
      <SliceEducationDebrief
        framing="shift"
        education={buildCareerSliceEducationContent(encounter, choice)}
        caseTitle={encounter.title}
        contextLabel={`第 ${careerSliceShiftNumber(displayShift.index, TOTAL_SHIFTS)} 班 · ${displayShift.departmentLabel} · ${CAREER_SLICE_KIND_LABELS[displayShift.kind]} · 已结算待确认`}
        introSeen={introSeen}
        onIntroSeen={acknowledgeIntro}
        onSkip={() => finishActiveReview('已跳过逐项阅读并确认结束本班')}
        skipLabel="跳过复盘，完成本班"
        onCollapse={() => finishActiveReview('已收起复盘并确认结束本班')}
        collapseLabel="收起复盘，完成本班"
      />
    );
  } else if (reviewingArchive && archivedShift && lastRecord) {
    reviewMode = 'archived';
    visiblePhase = 'archive-review';
    const encounter = getCareerSliceEncounter(demoCareerSlicePack, lastRecord.shiftTemplateId);
    const choice = choiceOf(lastRecord.choiceId, encounter.choices);
    if (!choice) throw new Error('归档班次记录缺少对应的合成选择。');
    mainContent = (
      <SliceEducationDebrief
        framing="shift"
        education={buildCareerSliceEducationContent(encounter, choice)}
        caseTitle={encounter.title}
        contextLabel={`已归档 · 第 ${careerSliceShiftNumber(archivedShift.index, TOTAL_SHIFTS)} 班 · ${archivedShift.departmentLabel} · ${CAREER_SLICE_KIND_LABELS[archivedShift.kind]} · 再次查看`}
        introSeen={session.debrief?.introSeen ?? true}
        onIntroSeen={acknowledgeIntro}
        onSkip={closeArchivedReview}
        skipLabel={phase === 'finished' ? '关闭复盘，回到切片终点' : '关闭复盘，返回班次之间'}
        onCollapse={closeArchivedReview}
        collapseLabel="收起归档复盘"
      />
    );
  } else if (phase === 'finished') {
    const dayCount = history.filter((record) => timeline[record.shiftIndex]?.kind === 'day').length;
    const nightCount = history.filter((record) => timeline[record.shiftIndex]?.kind === 'night').length;
    mainContent = (
      <section className="slice-summary career-summary" aria-labelledby="career-finished-title" data-slice-phase="finished">
        <header className="slice-summary__head">
          <p className="slice-kicker">SLICE COMPLETE · OPEN PROTOTYPE ENDING · 规培最后一周</p>
          <div className="slice-summary__titleline">
            <h1 id="career-finished-title" className="slice-summary__title">
              {TOTAL_SHIFTS} 个班次走完了，白班与夜班都算数。
            </h1>
            <span className="slice-tag slice-tag--mint">合成试玩终点</span>
          </div>
          <p className="slice-summary__lead">
            你走完了这条试玩排班：急诊为主轴，多个科室轮转，白班和夜班留下同等份量的记录。规培最后一周就此翻页，
            但这里不宣布唯一固定的正式结局，也不替你写好转正之后的故事——正式主线、病例、关系与多种收束仍由后续内容接入。
          </p>
        </header>

        <dl className="career-result-grid" aria-label="职业切片合成结果概览">
          <div>
            <dt>已结束班次</dt>
            <dd>{history.length} / {TOTAL_SHIFTS}</dd>
          </div>
          <div>
            <dt>白班 / 夜班</dt>
            <dd>{dayCount} / {nightCount}</dd>
          </div>
          <div>
            <dt>团队信任</dt>
            <dd>{stats.trust} / 100</dd>
          </div>
          <div>
            <dt>职业声誉</dt>
            <dd>{stats.reputation} / 100</dd>
          </div>
          <div>
            <dt>疲劳</dt>
            <dd>{stats.fatigue} / 100</dd>
          </div>
        </dl>

        <div className="slice-summary__actions">
          <button type="button" className="slice-btn slice-btn--primary" data-slice-action="restart" onClick={startNew}>
            重新开始最后一周
            <span aria-hidden="true"> ↺</span>
          </button>
          {canReopen ? (
            <button type="button" className="slice-btn slice-btn--ghost" data-slice-action="reopen-inline" onClick={reopenArchivedReview}>
              再次查看上轮复盘
            </button>
          ) : null}
        </div>
        <p className="slice-summary__note">
          重新开始会用新一局的初始状态覆盖本切片独立自动存档，不影响旧夜班占位切片存档。
          这是开放的原型停止点：未接入正式临床内核、正式病例或唯一主线结局，所有数值与文案均为合成占位。
        </p>
        <details className="career-history-details">
          <summary>已完成的班次记录 · {history.length} 条</summary>
          <CareerHistory history={history} />
        </details>
      </section>
    );
  } else if (phase === 'between-shifts') {
    const latest = lastRecord ? timeline[lastRecord.shiftIndex] : null;
    const latestEncounter = lastRecord
      ? getCareerSliceEncounter(demoCareerSlicePack, lastRecord.shiftTemplateId)
      : null;
    const latestChoice = lastRecord && latestEncounter ? choiceOf(lastRecord.choiceId, latestEncounter.choices) : null;
    mainContent = (
      <section className="slice-summary career-summary" aria-labelledby="career-between-title" data-slice-phase="between-shifts">
        <header className="slice-summary__head">
          <p className="slice-kicker">
            {lastRecord ? 'SHIFT COMPLETE · 班次已归档' : 'FINAL RESIDENCY WEEK · 规培最后一周'}
          </p>
          <div className="slice-summary__titleline">
            <h1 id="career-between-title" className="slice-summary__title">
              {lastRecord ? '这一班已经归档，下一班等你开始。' : '规培最后一周，从第一班开始。'}
            </h1>
            <span className="slice-tag slice-tag--mint">{lastRecord ? '班次之间' : '排班起点'}</span>
            <span className="slice-tag slice-tag--amber">全合成占位</span>
          </div>
          <p className="slice-summary__lead">
            {lastRecord && latest && latestEncounter && latestChoice
              ? `上一班是第 ${careerSliceShiftNumber(latest.index, TOTAL_SHIFTS)} 班 · ${latest.departmentLabel} · ${CAREER_SLICE_KIND_LABELS[latest.kind]}。` +
                '你的选择和结果已经写入独立自动存档；复盘可以随时从右侧再次打开，首次提示不会重复出现。'
              : `你是规培最后一年的住院医师，马上转为正式医师。接下来 ${TOTAL_SHIFTS} 个合成占位班次中，白班与夜班同等重要，急诊科为主轴、多科室轮转。` +
                '每班只有一次确定性合成取舍，结果由你确认后归档。'}
          </p>
        </header>

        {lastRecord && latest && latestEncounter && latestChoice ? (
          <div className="slice-summary__grid">
            <section className="slice-summary__block">
              <p className="slice-kicker">上一班 · {careerSliceShiftNumber(latest.index, TOTAL_SHIFTS)}</p>
              <h2>{latestEncounter.title}</h2>
              <p>你的选择：{latestChoice.label}</p>
            </section>
            <section className="slice-summary__block">
              <p className="slice-kicker">确定性结算 · 已落盘</p>
              <DeltaChips delta={lastRecord.delta} />
              <p>{latestChoice.outcome}</p>
            </section>
          </div>
        ) : (
          <div className="career-boot-facts">
            <div>
              <span>职业阶段</span>
              <strong>{practice.phaseLabel} → {practice.nextRoleLabel}</strong>
            </div>
            <div>
              <span>当前授权</span>
              <strong>{practice.authorization.label}</strong>
            </div>
            <div>
              <span>班次结构</span>
              <strong>{TOTAL_SHIFTS} 班次 · 白班 5 / 夜班 5 · 急诊主轴</strong>
            </div>
          </div>
        )}

        <div className="slice-summary__actions">
          <button type="button" className="slice-btn slice-btn--primary" data-slice-action="begin-shift" onClick={beginShift}>
            {lastRecord ? '开始下一班' : '开始第一班'}
            <span aria-hidden="true"> →</span>
          </button>
          {canReopen ? (
            <button type="button" className="slice-btn slice-btn--ghost" data-slice-action="reopen-inline" onClick={reopenArchivedReview}>
              再次查看上轮复盘
            </button>
          ) : null}
        </div>
        <p className="slice-summary__note">
          {lastRecord
            ? '下一班在确认复盘后才会成为当前班次；现在仍停留在班次之间，逻辑时钟不自动流逝。'
            : '仅初期规培受监督是前史与权限对照；当前阶段在授权范围内承担一线工作，超出范围仍须请示、会诊或审核。'}
          这里是职业主线合成试玩，不是正式剧情或医学模拟。
        </p>
      </section>
    );
  } else {
    mainContent = (
      <section className="slice-summary career-summary" aria-live="polite">
        <p className="slice-kicker">职业主线切片</p>
        <h1 className="slice-summary__title">当前进度暂不可显示。</h1>
        <p className="slice-summary__lead">请返回标题后重新进入，或使用主按钮重新开始最后一周。</p>
        <div className="slice-summary__actions">
          <button type="button" className="slice-btn slice-btn--primary" data-slice-action="restart" onClick={startNew}>
            重新开始最后一周
          </button>
        </div>
      </section>
    );
  }

  const reopenSlot =
    canReopen && !reviewingArchive ? (
      <button
        type="button"
        className="slice-reopen"
        data-slice-action="reopen"
        aria-label="再次查看上轮复盘"
        onClick={reopenArchivedReview}
      >
        <span className="slice-reopen__icon" aria-hidden="true">
          ↺
        </span>
        <span className="slice-reopen__copy">
          <span className="slice-reopen__title">再次查看上轮复盘</span>
          <span className="slice-reopen__hint" aria-hidden="true">
            已归档 · 第 {String((lastRecord?.shiftIndex ?? 0) + 1).padStart(2, '0')} 班 · 合成占位
          </span>
        </span>
      </button>
    ) : undefined;

  return (
    <SliceWorkbench
      className="career-slice-workbench"
      identity={identity}
      shift={shiftContext}
      authorization={buildCareerSliceAuthorization()}
      clock={clock}
      todos={[]}
      hudExtra={<CareerStatsHud stats={stats} />}
      reopenSlot={reopenSlot}
      onExit={props.onExit}
      exitLabel="返回标题（保留切片进度）"
      devNotice="职业主线试玩切片 · 全合成占位"
    >
      <div
        className="career-slice-view"
        data-slice-phase={visiblePhase}
        data-review-mode={reviewMode ?? 'none'}
        data-review-open={reviewMode !== null ? 'true' : 'false'}
        data-art-theme={artTheme}
      >
        <ArtShiftBanner
          theme={artTheme}
          departmentLabel={displayShift.departmentLabel}
          shiftLabel={CAREER_SLICE_KIND_LABELS[displayShift.kind]}
          showDayScene={showDayScene}
        />
        {mainContent}
        <SliceMessages notice={notice} errors={errors} />
      </div>
    </SliceWorkbench>
  );
}
