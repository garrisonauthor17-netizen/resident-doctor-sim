import { useState } from 'react';
import { DECISION_INTENT_LABELS } from '../../decisions/types';
import type { CaseDifficultyTier } from '../../content/schema';
import type { SaveStore } from '../../persistence/browserSaveStore';
import {
  readVideoCaseSave,
  writeVideoCaseSave,
  type VideoCaseLoadResult,
} from '../../persistence/videoCaseSave';
import { demoVideoCasePack } from '../../videoCases/demoPack';
import {
  confirmVideoCaseFeedback,
  continueAfterVideoCaseReview,
  createVideoCaseState,
  getVideoCaseCaseEntries,
  getVideoCaseOption,
  getVideoCaseOptionLockReason,
  getVideoCaseStep,
  selectVideoCaseOption,
  videoCaseOptionAllowed,
} from '../../videoCases/kernel';
import type {
  VideoCaseDefinition,
  VideoCaseHistoryEntry,
  VideoCaseOption,
  VideoCasePhase,
  VideoCaseStatKey,
  VideoCaseState,
  VideoCaseStep,
} from '../../videoCases/types';
import {
  VIDEO_CASE_STAT_HINTS,
  VIDEO_CASE_STAT_KEYS,
  VIDEO_CASE_STAT_LABELS,
  type VideoCaseIssue,
} from '../../videoCases/types';
import { ArtIcon, brandMarkUrl } from '../art/ArtIcon';

const pack = demoVideoCasePack;
const TOTAL_STEPS = pack.cases.reduce((total, definition) => total + definition.steps.length, 0);

const DIFFICULTY_LABELS: Readonly<Record<CaseDifficultyTier, string>> = {
  standard: '标准',
  hard: '高难',
  expert: '专家',
};

const PHASE_LABELS: Readonly<Record<VideoCasePhase, string>> = {
  decision: '等待选择',
  feedback: '已结算 · 待确认',
  'case-review': '本病例回顾',
  finished: '原型终点',
};

const OPTION_KIND_LABELS: Readonly<Record<VideoCaseOption['kind'], string>> = {
  'first-line': '一线处置',
  escalation: '请示协作',
  consult: '协作核对',
  todo: '待办安排',
  reassess: '再评估',
  other: '其他取舍',
};

type ArtTheme = 'day' | 'night' | 'review';
type BootState =
  | { kind: 'unavailable' }
  | { kind: 'empty' }
  | { kind: 'loaded'; state: VideoCaseState }
  | { kind: 'invalid'; issues: VideoCaseIssue[] };

function themeFor(state: VideoCaseState): ArtTheme {
  if (state.phase === 'case-review' || state.phase === 'finished') return 'review';
  // 第一例用日间纸面读结果，第二例的决策与结果用夜间主题；同一套 tokens 切换。
  return state.caseIndex === 0 ? 'day' : 'night';
}

function latestCaseDefinition(state: VideoCaseState): VideoCaseDefinition {
  return pack.cases[Math.min(state.caseIndex, pack.cases.length - 1)]!;
}

function caseEntries(state: VideoCaseState, caseIndex: number): VideoCaseHistoryEntry[] {
  return getVideoCaseCaseEntries(state, caseIndex);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function phaseStepLabel(state: VideoCaseState, definition: VideoCaseDefinition): string {
  if (state.phase === 'finished') return '全部步骤已完成';
  if (state.phase === 'case-review') return '本病例步骤已完成';
  return `第 ${state.stepIndex + 1} 步 / 共 ${definition.steps.length} 步`;
}

function DeltaChips({ entry }: { entry: VideoCaseHistoryEntry }) {
  const changed = VIDEO_CASE_STAT_KEYS.filter((key) => {
    const value = entry.delta[key];
    return value !== undefined && value !== 0;
  });
  if (changed.length === 0) {
    return <p className="vc-delta-empty">本次选择没有改变三项长期状态。</p>;
  }
  return (
    <ul className="vc-delta-chips" aria-label="本次实际落盘的状态变化">
      {changed.map((key) => {
        const value = entry.delta[key] as number;
        return (
          <li key={key} data-stat={key} data-direction={value > 0 ? 'up' : 'down'}>
            <span>{VIDEO_CASE_STAT_LABELS[key]}</span>
            <strong>{value > 0 ? `+${value}` : value}</strong>
          </li>
        );
      })}
    </ul>
  );
}

function StatMeter({ stat, value }: { stat: VideoCaseStatKey; value: number }) {
  const width = Math.min(100, Math.max(0, value));
  return (
    <div className="vc-meter" data-stat={stat}>
      <div className="vc-meter__head">
        <span className="vc-meter__label">{VIDEO_CASE_STAT_LABELS[stat]}</span>
        <span className="vc-meter__value">
          <strong>{value}</strong>
          <small> / 100</small>
        </span>
      </div>
      <div
        className="vc-meter__track"
        role="progressbar"
        aria-label={VIDEO_CASE_STAT_LABELS[stat]}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
      >
        <i style={{ width: `${width}%` }} />
      </div>
      <p>{VIDEO_CASE_STAT_HINTS[stat]}</p>
    </div>
  );
}

function StatDeltaPanel({ entry }: { entry: VideoCaseHistoryEntry }) {
  return (
    <section className="vc-delta-panel" aria-labelledby="vc-delta-heading">
      <div className="vc-delta-panel__head">
        <h2 id="vc-delta-heading">确定性结算</h2>
        <span>仅由本次选择与内容包决定</span>
      </div>
      <DeltaChips entry={entry} />
      <dl className="vc-stat-trace">
        {VIDEO_CASE_STAT_KEYS.map((key) => (
          <div key={key} data-stat={key}>
            <dt>{VIDEO_CASE_STAT_LABELS[key]}</dt>
            <dd>
              <span>{entry.statsBefore[key]}</span>
              <b aria-hidden="true">→</b>
              <strong>{entry.statsAfter[key]}</strong>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function DecisionCard(props: {
  state: VideoCaseState;
  definition: VideoCaseDefinition;
  step: VideoCaseStep;
  onSelect: (optionId: string) => void;
  notice: string | null;
}) {
  const { state, definition, step } = props;
  return (
    <article className="vc-card vc-decision" data-phase="decision">
      <header className="vc-card__head">
        <div>
          <p className="vc-eyebrow">
            CASE {String(state.caseIndex + 1).padStart(2, '0')} / {String(pack.cases.length).padStart(2, '0')}
            <span aria-hidden="true"> · </span>
            STEP {String(state.stepIndex + 1).padStart(2, '0')}
          </p>
          <h1>{definition.title}</h1>
          {definition.subtitle ? <p className="vc-subtitle">{definition.subtitle}</p> : null}
        </div>
        <div className="vc-stamps">
          <span className="vc-stamp vc-stamp--tier" data-tier={definition.difficultyTier}>
            难度标签 · {DIFFICULTY_LABELS[definition.difficultyTier]}
          </span>
          <span className="vc-stamp">开发占位 · 待医学审校</span>
        </div>
      </header>

      <section className="vc-patient-card" aria-label="病例卡（全合成占位）">
        <div className="vc-patient-card__label">
          <ArtIcon name="document" />
          <span>病例卡</span>
          <small>全合成占位资料</small>
        </div>
        <dl>
          <div>
            <dt>占位对象</dt>
            <dd>{definition.patient.displayName}</dd>
          </div>
          <div>
            <dt>年龄 / 性别</dt>
            <dd>{definition.patient.ageLabel} · {definition.patient.sexLabel}</dd>
          </div>
          <div>
            <dt>编号</dt>
            <dd>{definition.patient.visitId}</dd>
          </div>
          <div>
            <dt>地点 / 等级</dt>
            <dd>{definition.patient.locationLabel} · {definition.patient.triageLabel ?? '未设置'}</dd>
          </div>
        </dl>
      </section>

      <section className="vc-situation" aria-labelledby="vc-situation-heading">
        <p className="vc-section-kicker">当前情境 · SITUATION</p>
        <h2 id="vc-situation-heading">{step.title}</h2>
        <p className="vc-situation__text">{step.situation}</p>
        <p className="vc-prompt">{step.prompt}</p>
      </section>

      {step.updates && step.updates.length > 0 ? (
        <div className="vc-updates" aria-label="本步信息更新">
          {step.updates.map((update) => (
            <div key={update.id} className="vc-update" data-tone={update.tone ?? 'routine'}>
              <ArtIcon name={update.tone === 'reassess' ? 'info' : 'document'} />
              <div>
                <span>本步信息更新</span>
                <strong>{update.title}</strong>
                <p>{update.text}</p>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <section className="vc-observations" aria-labelledby="vc-observations-heading">
        <div className="vc-section-head">
          <h2 id="vc-observations-heading">可确认的占位信息</h2>
          <span>只读 · 无真实医学含义</span>
        </div>
        <dl>
          {step.observations.map((observation) => (
            <div key={observation.id} data-tone={observation.tone ?? 'context'}>
              <dt>{observation.label}</dt>
              <dd>{observation.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="vc-choice" aria-labelledby="vc-choice-heading">
        <div className="vc-section-head">
          <h2 id="vc-choice-heading">你的决定</h2>
          <span>
            {step.options.length} 个方案 · 授权外的选项不可选
          </span>
        </div>
        <ol className="vc-options">
          {step.options.map((option, index) => {
            const allowed = videoCaseOptionAllowed(pack, option);
            const lockReason = getVideoCaseOptionLockReason(pack, option);
            return (
              <li key={option.id}>
                <button
                  type="button"
                  className="vc-option"
                  data-option-id={option.id}
                  data-kind={option.kind}
                  disabled={!allowed}
                  aria-describedby={!allowed ? `vc-lock-${option.id}` : undefined}
                  onClick={() => props.onSelect(option.id)}
                >
                  <span className="vc-option__index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="vc-option__body">
                    <span className="vc-option__meta">
                      <span>{option.kindLabel ?? OPTION_KIND_LABELS[option.kind]}</span>
                      <span>结构化决策：{DECISION_INTENT_LABELS[option.decision.intent]}</span>
                    </span>
                    <strong>{option.label}</strong>
                    {option.description ? <span className="vc-option__desc">{option.description}</span> : null}
                    {!allowed ? (
                      <span className="vc-option__lock" id={`vc-lock-${option.id}`}>
                        <ArtIcon name="shield" />
                        {lockReason ?? '当前授权不足'}
                      </span>
                    ) : null}
                  </span>
                  <span className="vc-option__action" aria-hidden={!allowed}>
                    {allowed ? (option.actionLabel ?? '选择此方案 →') : '不可选'}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <p className="vc-choice__hint">
          点击方案立即按内容包结算并写入本机；随后先读结果，再确认是否推进。本题不是医学考试。
        </p>
      </section>

      {props.notice ? (
        <p className="vc-inline-status" role="status">
          {props.notice}
        </p>
      ) : null}

      <footer className="vc-card__foot">
        所有病例、人物、观察项、方案与结果均为合成占位文本，不代表真实视频、真实患者或任何医学结论；正式内容须由内容与医学审校流程替换。
      </footer>
    </article>
  );
}

function FeedbackCard(props: {
  state: VideoCaseState;
  definition: VideoCaseDefinition;
  step: VideoCaseStep;
  entry: VideoCaseHistoryEntry;
  onConfirm: () => void;
  notice: string | null;
}) {
  const { state, definition, entry } = props;
  const option = getVideoCaseOption(pack, state, entry.optionId);
  const outcome = option?.outcome;
  if (!outcome) {
    return (
      <article className="vc-card vc-result">
        <h1>结果占位缺失</h1>
        <p>当前选择在内容包中没有对应结果，请返回标题并保留原档。</p>
      </article>
    );
  }
  const isLastStep = state.stepIndex + 1 >= definition.steps.length;
  return (
    <article className="vc-card vc-result" data-phase="feedback">
      <header className="vc-card__head">
        <div>
          <p className="vc-eyebrow">
            RESULT · CASE {String(state.caseIndex + 1).padStart(2, '0')} · STEP{' '}
            {String(state.stepIndex + 1).padStart(2, '0')}
          </p>
          <p className="vc-result__choice">
            <span>你的选择</span>
            {entry.optionLabel}
          </p>
          <h1>{outcome.title}</h1>
        </div>
        <div className="vc-stamps">
          <span className="vc-stamp vc-stamp--settled">已结算 · 待确认</span>
          {outcome.statusLabel ? <span className="vc-stamp">{outcome.statusLabel}</span> : null}
        </div>
      </header>

      <p className="vc-result__detail">{outcome.detail}</p>
      {outcome.tags && outcome.tags.length > 0 ? (
        <ul className="vc-tags" aria-label="结果标签">
          {outcome.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      ) : null}

      <StatDeltaPanel entry={entry} />

      {outcome.nextHint ? (
        <div className="vc-hint-card">
          <ArtIcon name="handover" />
          <div>
            <span>下一步提示 · 作者占位文案</span>
            <p>{outcome.nextHint}</p>
          </div>
        </div>
      ) : null}

      <div className="vc-confirm-row">
        <div>
          <strong>{isLastStep ? '这是本病例最后一步。' : `下一步：本病例第 ${state.stepIndex + 2} 步。`}</strong>
          <p>
            {isLastStep
              ? '确认后先进入本病例小结，不会直接跳去下一例。'
              : '确认后才会推进步骤；等待确认期间不能重复提交同一选择。'}
          </p>
        </div>
        <button type="button" className="vc-btn vc-btn--primary" onClick={props.onConfirm}>
          {isLastStep ? '确认结果，查看病例小结 →' : '确认结果，进入下一步 →'}
        </button>
      </div>

      {props.notice ? (
        <p className="vc-inline-status" role="status">
          {props.notice}
        </p>
      ) : null}

      <footer className="vc-card__foot">
        结算只读取内容包中写明的效果，按 0–100 夹取并记录实际差值；没有随机惩罚或隐藏倍率。结果仍为全合成占位，不构成医学结论。
      </footer>
    </article>
  );
}

function HistoryItem({ entry, index }: { entry: VideoCaseHistoryEntry; index?: number }) {
  return (
    <article className="vc-history-item">
      <header>
        <span>{index === undefined ? `STEP ${String(entry.stepIndex + 1).padStart(2, '0')}` : String(index + 1).padStart(2, '0')}</span>
        <strong>{entry.stepTitle}</strong>
      </header>
      <p>{entry.optionLabel}</p>
      <span>{entry.outcomeTitle}</span>
      <DeltaChips entry={entry} />
    </article>
  );
}

function CaseReviewCard(props: {
  state: VideoCaseState;
  definition: VideoCaseDefinition;
  onContinue: () => void;
  notice: string | null;
}) {
  const { state, definition } = props;
  const entries = caseEntries(state, state.caseIndex);
  const hasNext = state.caseIndex + 1 < pack.cases.length;
  return (
    <article className="vc-card vc-review" data-phase="case-review">
      <header className="vc-card__head">
        <div>
          <p className="vc-eyebrow">
            CASE SUMMARY · {String(state.caseIndex + 1).padStart(2, '0')} / {String(pack.cases.length).padStart(2, '0')}
          </p>
          <h1>病例小结：{definition.title}</h1>
          <p className="vc-subtitle">本病例的 {entries.length} 次选择已确认结算，长期状态保留。</p>
        </div>
        <div className="vc-stamps">
          <span className="vc-stamp">病例小结 · 非科普替代</span>
          <span className="vc-stamp vc-stamp--tier">难度标签 · {DIFFICULTY_LABELS[definition.difficultyTier]}</span>
        </div>
      </header>

      <div className="vc-review__note">
        <ArtIcon name="document" />
        <p>
          这里只回顾你在合成占位病例中的决定、结果与长期状态变化。它不是医学知识解释，也不替代今后的正式科普复盘或医学审校。
        </p>
      </div>

      <ol className="vc-review__list">
        {entries.map((entry, index) => (
          <li key={`${entry.stepId}-${entry.optionId}`}>
            <HistoryItem entry={entry} index={index} />
          </li>
        ))}
      </ol>

      <div className="vc-confirm-row">
        <div>
          <strong>
            {hasNext
              ? `下一例：${pack.cases[state.caseIndex + 1]!.title}`
              : '两例合成病例都已走完，接下来是原型终点。'}
          </strong>
          <p>
            {hasNext
              ? '进入下一例后仍保留三项长期状态、已作决策记录与逻辑时间。'
              : '终点只汇总本次试切片，不是本作的唯一或正式结局。'}
          </p>
        </div>
        <button type="button" className="vc-btn vc-btn--primary" onClick={props.onContinue}>
          {hasNext ? '继续下一例 →' : '完成首切片，查看总结 →'}
        </button>
      </div>

      {props.notice ? (
        <p className="vc-inline-status" role="status">
          {props.notice}
        </p>
      ) : null}
    </article>
  );
}

function FinishedCard(props: {
  state: VideoCaseState;
  onRestart: () => void;
  onExit: () => void;
  notice: string | null;
}) {
  const { state } = props;
  return (
    <article className="vc-card vc-finish" data-phase="finished">
      <header className="vc-card__head">
        <div>
          <p className="vc-eyebrow">SLICE COMPLETE · OPEN PROTOTYPE ENDPOINT</p>
          <h1>{pack.cases.length} 例合成病例走完了，决定与结果都留下了记录。</h1>
          <p className="vc-subtitle">这是视频病例首切片的试玩终点，不是正式结局。</p>
        </div>
        <div className="vc-stamps">
          <span className="vc-stamp vc-stamp--settled">原型终点 · 非正式结局</span>
        </div>
      </header>

      <p className="vc-finish__lead">
        你确认了每一步结果，也让上一例的长期状态、决策记录与逻辑时间进入下一例。这套切片只验证决策引擎与界面流程；完整疑难病例、更多夜班、关系与开放结局仍由后续内容与引擎工作包接入。
      </p>

      <dl className="vc-finish__stats">
        <div>
          <dt>已完成病例</dt>
          <dd>{pack.cases.length} / {pack.cases.length}</dd>
        </div>
        <div>
          <dt>已确认决策</dt>
          <dd>{state.history.length} / {TOTAL_STEPS}</dd>
        </div>
        {VIDEO_CASE_STAT_KEYS.map((key) => (
          <div key={key} data-stat={key}>
            <dt>{VIDEO_CASE_STAT_LABELS[key]}</dt>
            <dd>{state.stats[key]} <small>/ 100</small></dd>
          </div>
        ))}
        <div>
          <dt>逻辑用时</dt>
          <dd>{state.elapsedMinutes} <small>分钟（占位）</small></dd>
        </div>
      </dl>

      <div className="vc-finish__actions">
        <button type="button" className="vc-btn vc-btn--primary" onClick={props.onRestart}>
          重新开始首切片
        </button>
        <button type="button" className="vc-btn vc-btn--ghost" onClick={props.onExit}>
          返回标题（保留本局）
        </button>
      </div>
      {props.notice ? (
        <p className="vc-inline-status" role="status">
          {props.notice}
        </p>
      ) : null}

      <section className="vc-finish__log" aria-labelledby="vc-finish-log-heading">
        <h2 id="vc-finish-log-heading">你的决策记录</h2>
        {pack.cases.map((definition, caseIndex) => {
          const entries = caseEntries(state, caseIndex);
          return (
            <details key={definition.id} open={caseIndex === 0}>
              <summary>病例 {String(caseIndex + 1).padStart(2, '0')} · {definition.title}</summary>
              <ol className="vc-review__list">
                {entries.map((entry, index) => (
                  <li key={`${entry.stepId}-${entry.optionId}`}>
                    <HistoryItem entry={entry} index={index} />
                  </li>
                ))}
              </ol>
            </details>
          );
        })}
      </section>

      <footer className="vc-card__foot">
        本次数值、结果、难度标签与病例内容全部是开发占位，不代表真实患者、真实视频病例或任何医学结论；难度标签目前不改变结算，也不提供推荐诊疗方案。
      </footer>
    </article>
  );
}

function VideoCaseHome(props: {
  boot: BootState;
  errors: string[];
  status: string | null;
  onStart: () => void;
  onExit: () => void;
}) {
  const blockedByInvalid = props.boot.kind === 'invalid';
  const unavailable = props.boot.kind === 'unavailable';
  return (
    <main className="vc-home">
      {props.errors.length > 0 ? (
        <div className="vc-alert" role="alert">
          <ArtIcon name="error" />
          <div>
            <strong>{blockedByInvalid ? '检测到无效的本切片存档，原档保留未覆盖：' : '本切片提示：'}</strong>
            <ul>
              {props.errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      <section className="vc-home__card">
        <div className="vc-home__copy">
          <p className="vc-eyebrow">VIDEO CASE SLICE · FIRST PLAYABLE · v0.15</p>
          <h1>
            先做决定，
            <br />
            <em>再读结果。</em>
          </h1>
          <p className="vc-home__lead">
            《规培医生》的视频病例首切片：在虚构医院的授权边界内读一例合成占位病例，分清情境、观察项与可选方案；作出选择后先读确定性结算，再确认推进，直到本病例小结。
          </p>
          <ol className="vc-home__flow">
            <li><span>01</span><div><strong>读清情境</strong><p>病例卡、占位观察项与当前授权一并呈现。</p></div></li>
            <li><span>02</span><div><strong>作出决定</strong><p>授权外的方案明确禁用；点击即结算并写入独立存档。</p></div></li>
            <li><span>03</span><div><strong>确认 · 小结</strong><p>先看结果和实际差值，确认后再进入下一步或病例小结。</p></div></li>
          </ol>
          <div className="vc-home__actions">
            <button type="button" className="vc-btn vc-btn--primary vc-btn--large" onClick={props.onStart}>
              {blockedByInvalid ? '放弃无效存档并开始首切片' : '开始视频病例首切片'}
              <span aria-hidden="true"> →</span>
            </button>
            <button type="button" className="vc-btn vc-btn--ghost vc-btn--large" onClick={props.onExit}>
              ← 返回标题
            </button>
          </div>
          <p className="vc-home__save-note">
            {unavailable
              ? '当前环境无法使用本地存储：仍可内存试玩，但刷新或关闭页面后进度不会保留。'
              : blockedByInvalid
                ? '只有点击左侧按钮才会以新进度覆盖无效原档；其他入口与旧存档不会被读取或改写。'
                : '独立自动存档：每次选择与确认都会写入本浏览器；刷新后从最近已确认的进度继续，返回标题保留进度。'}
          </p>
          {props.status ? <p className="vc-inline-status" role="status">{props.status}</p> : null}
        </div>
        <aside className="vc-home__folio" aria-label="首切片范围说明">
          <div className="vc-home__seal"><ArtIcon name="document" /></div>
          <p className="vc-eyebrow">THIS SLICE</p>
          <dl>
            <div><dt>合成占位病例</dt><dd>{pack.cases.length} 例</dd></div>
            <div><dt>决策与确认步骤</dt><dd>{TOTAL_STEPS} 步</dd></div>
            <div><dt>长期状态</dt><dd>{VIDEO_CASE_STAT_KEYS.length} 项 · 0–100</dd></div>
            <div><dt>独立自动存档</dt><dd>1 个槽位</dd></div>
          </dl>
          <div className="vc-home__scope">
            <strong>先说清楚边界</strong>
            <p>本次全部病例、人物、观察项、方案、结果与进度数值都是工程占位，<u>不来自任何真实视频</u>，也不是正式病例、诊断或治疗建议。</p>
            <p>难度只有标签，不含随机惩罚；正式内容将由内容与医学审校流程另行提供。</p>
          </div>
          <p className="vc-home__source">包：{pack.id} · v{pack.version}<br />来源：内部合成夹具，非视频改编</p>
        </aside>
      </section>
      <p className="vc-home__foot">非商业原创项目 · 本地离线优先 · 占位原型不代表医学结论或真实医院制度</p>
    </main>
  );
}

export interface VideoCaseViewProps {
  store: SaveStore | null;
  onExit: () => void;
  onSavedChange?: (saved: boolean) => void;
}

/**
 * 视频病例首切片的 UI 整合层：只调用纯内核与独立存档适配器。
 * UI 不做规则结算，也不覆盖其它入口的存档槽位。
 */
export function VideoCaseView(props: VideoCaseViewProps) {
  const { store, onExit } = props;
  const [boot] = useState<BootState>(() => {
    if (!store) return { kind: 'unavailable' };
    const result: VideoCaseLoadResult = readVideoCaseSave(store, pack);
    if (result.status === 'loaded') return { kind: 'loaded', state: result.state };
    if (result.status === 'invalid') return { kind: 'invalid', issues: result.issues };
    return { kind: 'empty' };
  });
  const [state, setState] = useState<VideoCaseState | null>(
    boot.kind === 'loaded' ? boot.state : null,
  );
  const [errors, setErrors] = useState<string[]>(() => {
    if (boot.kind === 'invalid') {
      return boot.issues.map((issue) => `${issue.path}：${issue.message}`);
    }
    if (boot.kind === 'unavailable') {
      return ['当前环境无法使用本地存储：可以继续内存试玩，但刷新或关闭页面后进度不会保留。'];
    }
    return [];
  });
  const [status, setStatus] = useState<string | null>(() =>
    boot.kind === 'loaded' ? '已读取并校验本切片的独立自动存档。' : null,
  );

  function persist(next: VideoCaseState, note: string, savedNote: string): void {
    setState(next);
    setStatus(note);
    if (!store) {
      setErrors(['本机存储不可用：进度已更新在内存中，但刷新或关闭页面后会丢失。']);
      return;
    }
    try {
      writeVideoCaseSave(store, next);
      setErrors([]);
      props.onSavedChange?.(true);
      setStatus(`${note}${savedNote}`);
    } catch (error) {
      setErrors([
        `自动存档写入失败：${errorMessage(error)}。当前进度保留在本次内存中，但不能保证刷新后恢复。`,
      ]);
    }
  }

  function start(): void {
    let next: VideoCaseState;
    try {
      next = createVideoCaseState(pack);
    } catch (error) {
      setErrors([`无法创建首切片：${errorMessage(error)}`]);
      return;
    }
    persist(next, '首切片已开始（第 1 例 · 第 1 步）。', '已写入本切片独立自动存档。');
  }

  function restart(): void {
    start();
  }

  function select(optionId: string): void {
    if (!state) return;
    const result = selectVideoCaseOption(pack, state, optionId);
    if (!result.ok) {
      setErrors([`${result.message}（${result.code}）`]);
      return;
    }
    persist(result.state, '选择已结算，先读结果；确认前不会进入下一步。', '已写入本切片独立自动存档。');
  }

  function confirm(): void {
    if (!state) return;
    try {
      const next = confirmVideoCaseFeedback(pack, state);
      persist(
        next,
        next.phase === 'case-review' ? '结果已确认，已进入本病例小结。' : '结果已确认，进入下一步。',
        '已写入本切片独立自动存档。',
      );
    } catch (error) {
      setErrors([`无法确认结果：${errorMessage(error)}`]);
    }
  }

  function proceed(): void {
    if (!state) return;
    try {
      const next = continueAfterVideoCaseReview(pack, state);
      persist(
        next,
        next.phase === 'finished'
          ? '两例合成病例均已走完；首切片停在原型终点。'
          : '已进入下一例第 1 步；上一例的状态与记录保留。',
        '已写入本切片独立自动存档。',
      );
    } catch (error) {
      setErrors([`无法继续下一例：${errorMessage(error)}`]);
    }
  }

  const theme: ArtTheme = state ? themeFor(state) : 'day';
  const phaseLabel = state ? PHASE_LABELS[state.phase] : '尚未开始';

  return (
    <div
      className="app-shell app-shell--art video-case-shell"
      data-rd-theme={theme}
      data-art-entry="v0.15-video-case"
      data-vc-phase={state?.phase ?? 'home'}
    >
      <header className="vc-topbar">
        <div className="vc-brand">
          <img src={brandMarkUrl} width={42} height={42} alt="" />
          <div>
            <strong>规培医生</strong>
            <span>VIDEO CASE SLICE · 开发试玩</span>
          </div>
        </div>
        <div className="vc-topbar__meta">
          <span className="vc-chip">视频病例首切片 · 全合成占位</span>
          <span className="vc-phase-pill" data-phase={state?.phase ?? 'home'}>
            <i aria-hidden="true" />
            {phaseLabel}
          </span>
        </div>
        <button type="button" className="vc-exit" onClick={onExit}>
          ← 返回标题{state ? '（保留进度）' : ''}
        </button>
      </header>

      {!state ? (
        <VideoCaseHome
          boot={boot}
          errors={errors}
          status={status}
          onStart={start}
          onExit={onExit}
        />
      ) : (
        <VideoGame
          state={state}
          errors={errors}
          status={status}
          onSelect={select}
          onConfirm={confirm}
          onProceed={proceed}
          onRestart={restart}
          onExit={onExit}
        />
      )}
    </div>
  );
}

function VideoGame(props: {
  state: VideoCaseState;
  errors: string[];
  status: string | null;
  onSelect: (optionId: string) => void;
  onConfirm: () => void;
  onProceed: () => void;
  onRestart: () => void;
  onExit: () => void;
}) {
  const { state } = props;
  const definition = latestCaseDefinition(state);
  const step = state.phase === 'decision' || state.phase === 'feedback' ? getVideoCaseStep(pack, state) : undefined;
  const completedDecisions = state.history.length;
  const completedCases = state.phase === 'finished' ? pack.cases.length : state.caseIndex;

  return (
    <main className="vc-game">
      {props.errors.length > 0 ? (
        <div className="vc-alert" role="alert">
          <ArtIcon name="error" />
          <div>
            <strong>本切片提示：</strong>
            <ul>
              {props.errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <section className="vc-progress" aria-label="首切片进度">
        <div className="vc-progress__title">
          <p className="vc-eyebrow">PROGRESS · {pack.id}</p>
          <strong>{pack.title}</strong>
          <small>{pack.subtitle}</small>
        </div>
        <div className="vc-progress__track">
          <div className="vc-progress__caption">
            <span>{phaseStepLabel(state, definition)}</span>
            <span>{completedDecisions} / {TOTAL_STEPS} 个决策已落盘</span>
          </div>
          <ol aria-label="决策步骤完成情况">
            {Array.from({ length: TOTAL_STEPS }, (_, index) => {
              const done = index < completedDecisions;
              const current = index === completedDecisions && state.phase === 'decision';
              return (
                <li
                  key={index}
                  data-state={done ? 'done' : current ? 'current' : 'todo'}
                  aria-label={`步骤 ${index + 1}：${done ? '已结算' : current ? '当前' : '未到'}`}
                  aria-current={current ? 'step' : undefined}
                />
              );
            })}
          </ol>
        </div>
        <dl className="vc-progress__metrics">
          <div>
            <dt>当前病例</dt>
            <dd>{state.phase === 'finished' ? pack.cases.length : state.caseIndex + 1} <small>/ {pack.cases.length}</small></dd>
          </div>
          <div>
            <dt>已确认病例</dt>
            <dd>{completedCases} <small>/ {pack.cases.length}</small></dd>
          </div>
          <div>
            <dt>逻辑时间</dt>
            <dd>T+{String(state.elapsedMinutes).padStart(3, '0')} <small>分钟（占位）</small></dd>
          </div>
        </dl>
      </section>

      <div className="vc-layout">
        <div className="vc-stage">
          {state.phase === 'decision' && step ? (
            <DecisionCard
              state={state}
              definition={definition}
              step={step}
              onSelect={props.onSelect}
              notice={props.status}
            />
          ) : null}
          {state.phase === 'feedback' && step && state.pending ? (
            <FeedbackCard
              state={state}
              definition={definition}
              step={step}
              entry={state.pending}
              onConfirm={props.onConfirm}
              notice={props.status}
            />
          ) : null}
          {state.phase === 'case-review' ? (
            <CaseReviewCard
              state={state}
              definition={definition}
              onContinue={props.onProceed}
              notice={props.status}
            />
          ) : null}
          {state.phase === 'finished' ? (
            <FinishedCard
              state={state}
              onRestart={props.onRestart}
              onExit={props.onExit}
              notice={props.status}
            />
          ) : null}
          {state.phase === 'feedback' && (!step || !state.pending) ? (
            <div className="vc-alert" role="alert">
              <ArtIcon name="error" />
              <div><strong>等待确认的结果缺少内容包数据，请返回标题。</strong></div>
            </div>
          ) : null}
        </div>

        <aside className="vc-hud" aria-label="首切片状态与授权">
          <section className="vc-panel vc-stats">
            <div className="vc-panel__head">
              <h2>长期状态</h2>
              <span>跨病例保留</span>
            </div>
            {VIDEO_CASE_STAT_KEYS.map((key) => (
              <StatMeter key={key} stat={key} value={state.stats[key]} />
            ))}
            <p className="vc-panel__fine">三项均为合成占位的 0–100 整数；只由已选方案确定性改变，不代表真实临床安全、考核或健康指标。</p>
          </section>

          <section className="vc-panel vc-scope">
            <div className="vc-panel__head">
              <h2>当前定位与授权</h2>
              <span>规则只读</span>
            </div>
            <dl>
              <div><dt>角色</dt><dd>{pack.actor.roleLabel}</dd></div>
              <div><dt>当前病例</dt><dd>{state.phase === 'finished' ? '已完成全部合成病例' : definition.title}</dd></div>
              <div><dt>难度标签</dt><dd>{DIFFICULTY_LABELS[definition.difficultyTier]} · 不影响结算</dd></div>
              <div><dt>来源类型</dt><dd>内部合成夹具 · 非视频改编</dd></div>
            </dl>
            <div className="vc-permissions">
              <span className="vc-permissions__label">当前已授予</span>
              <ul>
                {pack.permissions.map((permission) => {
                  const granted = pack.actor.grantedPermissionIds.includes(permission.id);
                  return (
                    <li key={permission.id} data-granted={granted ? 'yes' : 'no'}>
                      <ArtIcon name={granted ? 'shield' : 'info'} />
                      <span>{permission.label}</span>
                      <b>{granted ? '已授予' : '未授予'}</b>
                    </li>
                  );
                })}
              </ul>
            </div>
            <p className="vc-panel__fine">
              缺少所需权限的方案在界面上禁用，直接调用内核也会被拒绝；请示、复评等选项不设专门权限。
            </p>
          </section>

          <section className="vc-panel vc-journal">
            <div className="vc-panel__head">
              <h2>决策记录</h2>
              <span>{state.history.length} 条 · 已落盘</span>
            </div>
            {state.history.length === 0 ? (
              <p className="vc-panel__fine">尚无已结算的选择。每一次选择都会带着当时的状态写给下一次复盘。</p>
            ) : (
              <ol className="vc-journal__list">
                {state.history.map((entry, index) => (
                  <li key={`${entry.decidedAtMinute}-${entry.stepId}-${entry.optionId}`}>
                    <span className="vc-journal__num">{String(index + 1).padStart(2, '0')}</span>
                    <div>
                      <strong>{entry.optionLabel}</strong>
                      <small>{entry.outcomeTitle} · +{entry.timeCostMinutes} 分钟</small>
                      <DeltaChips entry={entry} />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
      <p className="vc-game__foot">视频病例首切片 · 本地离线占位流程 · 本入口的独立存档不会覆盖职业主线或旧夜班进度</p>
    </main>
  );
}
