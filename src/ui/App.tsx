import { useState, type ReactNode } from 'react';
import {
  CAREER_SLICE_AUTO_SLOT,
  GameRuleError,
  acknowledgeCaseEducation,
  applyChoice,
  buildCareerTimeline,
  caseEducationDemoPack,
  compileContentPack,
  continueFromOpenEnding,
  createBrowserSaveStore,
  createRun,
  createSaveEnvelope,
  demoCareerCatalog,
  getActiveBeat,
  getActiveCaseContext,
  getCareerPracticeOverview,
  getChoiceAvailability,
  getCurrentNode,
  getDisplayNightNumber,
  getPendingCaseEducation,
  markEducationIntroSeen,
  parseSave,
  serializeSave,
  skipCaseEducation,
  VIDEO_CASE_SAVE_SLOT,
  demoVideoCasePack,
  type EndingDefinition,
  type EndingKind,
  type EventNode,
  type GameState,
  type SaveStore,
  type ShiftKind,
} from '../index';
import { EducationView } from './EducationView';
import { CareerSliceView } from './CareerSliceView';
import { VideoCaseView } from './videoCases/VideoCaseView';
import { ArtIcon, brandMarkUrl } from './art/ArtIcon';
import heroTitleBg1920 from '../assets/slice/illustrations/hero-title-bg-1920.webp';
import heroTitleBg2560 from '../assets/slice/illustrations/hero-title-bg-2560.webp';

const compiled = compileContentPack(caseEducationDemoPack);
const careerPreview = buildCareerTimeline(demoCareerCatalog);
function requireCareerPractice() {
  const practice = getCareerPracticeOverview(demoCareerCatalog);
  if (!practice) throw new Error('内置职业目录缺少职业定位（practice）。');
  return practice;
}
const careerPractice = requireCareerPractice();
const dayShiftCount = careerPreview.filter((shift) => shift.kind === 'day').length;
const nightShiftCount = careerPreview.filter((shift) => shift.kind === 'night').length;
const emergencyShiftCount = careerPreview.filter((shift) => shift.departmentId === 'emergency').length;
const videoCaseCount = demoVideoCasePack.cases.length;
const videoDecisionCount = demoVideoCasePack.cases.reduce((total, item) => total + item.steps.length, 0);
const AUTO_SLOT = 'autosave';

const SHIFT_KIND_LABELS: Record<ShiftKind, string> = {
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

const KIND_LABELS: Record<EndingKind, string> = {
  final: '收束',
  open: '开放停顿',
  cycle: '循环',
};

type Screen = 'title' | 'game' | 'career' | 'video';

function errorText(error: unknown): string {
  if (error instanceof GameRuleError) return `${error.message}（${error.code}）`;
  if (error instanceof Error) return error.message;
  return '发生未知错误。';
}

function resolveStore(): SaveStore | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return createBrowserSaveStore(window.localStorage);
  } catch {
    return null;
  }
}

function endingTitle(endingId: string | null): string {
  if (!endingId) return '无结局命中';
  return compiled.endingIndex.get(endingId)?.title ?? endingId;
}

function endingSummary(endingId: string | null): string {
  if (!endingId) return '没有预设的最终结论；当前状态作为一次开放停顿被保留。';
  return compiled.endingIndex.get(endingId)?.summary ?? '';
}

function Meter(props: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  hint?: string;
}) {
  const min = props.min ?? 0;
  const max = props.max ?? 100;
  const ratio = max > min ? (props.value - min) / (max - min) : 0;
  const percentage = Math.min(100, Math.max(0, ratio * 100));
  const shown = Number.isInteger(props.value) ? props.value : props.value.toFixed(1);
  return (
    <div className="meter">
      <div className="meter__label">
        <span>{props.label}</span>
        <span className="meter__value">
          {shown}
          <small>
            {' '}
            / {max}
          </small>
        </span>
      </div>
      <div
        className="meter__track"
        role="progressbar"
        aria-label={props.label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={props.value}
      >
        <div className="meter__fill" style={{ width: `${percentage}%` }} />
      </div>
      {props.hint ? <p className="meter__hint">{props.hint}</p> : null}
    </div>
  );
}

function Section(props: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section className="panel">
      <div className="panel__heading">
        <h2>{props.title}</h2>
        {props.aside ? <span>{props.aside}</span> : null}
      </div>
      {props.children}
    </section>
  );
}

export function TitleScreen(props: {
  hasSave: boolean;
  hasCareerSave: boolean;
  hasVideoSave: boolean;
  storeAvailable: boolean;
  errors: string[];
  status: string | null;
  seedInput: string;
  onSeedChange: (value: string) => void;
  onStart: () => void;
  onLoad: () => void;
  onCareer: () => void;
  onVideo: () => void;
}) {
  return (
    <main className="title-screen title-screen--art" data-rd-theme="day" data-art-entry="v0.15">
      <section className="art-title-hero" aria-labelledby="resident-doctor-title">
        <img
          className="art-title-hero__bg"
          src={heroTitleBg1920}
          srcSet={`${heroTitleBg1920} 1920w, ${heroTitleBg2560} 2560w`}
          sizes="(max-width: 720px) 100vw, min(92vw, 1440px)"
          width={1920}
          height={1080}
          alt=""
          loading="eager"
          decoding="async"
        />
        <div className="art-title-hero__copy">
          <div className="art-title-hero__masthead">
            <img className="art-title-hero__mark" src={brandMarkUrl} width={52} height={52} alt="" />
            <p className="kicker">ORIGINAL · NON-COMMERCIAL · PC BROWSER</p>
          </div>
          <h1 id="resident-doctor-title" className="art-title-hero__heading">
            规培
            <br />
            医生
            <span className="title-dot">。</span>
          </h1>
          <p className="art-title-hero__en">RESIDENT DOCTOR SIMULATOR</p>
          <p className="art-title-hero__lead">
            虚构医院里，你是规培最后一周的住院医师，马上转为正式医师。白班与夜班同样重要；以急诊科为主轴轮换多个科室，在授权范围内承担一线工作。
          </p>
          <div className="title-actions title-actions--career title-actions--video">
            <button
              type="button"
              className="btn btn--primary"
              data-art-action="video"
              onClick={props.onVideo}
            >
              进入视频病例首切片
              <span aria-hidden="true">→</span>
            </button>
            <span className="save-hint">
              {!props.storeAvailable
                ? '当前环境无法使用本地存储，视频病例切片也只能在本次内存试玩。'
                : props.hasVideoSave
                  ? '检测到本机视频病例切片进度；独立自动存档，每次选择与确认都会写入，刷新后接着上次进度。'
                  : `从 ${videoCaseCount} 例全合成占位病例开始：先做决定、再读结果、确认推进，${videoDecisionCount} 个决策步骤，独立自动存档。`}
            </span>
          </div>
        </div>
      </section>

      <div className="art-title-flow">
        {props.errors.length > 0 ? (
          <div className="alert alert--error art-alert" role="alert">
            <span className="art-alert__icon" aria-hidden="true">
              <ArtIcon name="error" />
            </span>
            <div>
              <strong>未能读取或执行：</strong>
              <ul>
                {props.errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        <div className="phase-note art-notice" role="note">
          <span className="art-notice__icon" aria-hidden="true">
            <ArtIcon name="info" />
          </span>
          <div className="art-notice__copy">
            <strong>工程占位 · 视频病例首切片 + 职业主线试玩 + 旧夜班兼容入口</strong>
            <span>
              正式入口现在是“视频病例首切片”：两例全合成占位病例，先做决定、再读结果、确认后进入病例小结，三项长期状态跨病例保留；职业主线仍可试玩最后一周的 16 个合成班次，旧夜班占位引擎保留用于抽取、病例池与可跳过科普复盘。所有数值、遭遇、病例与结局仍是工程占位，不是正式剧情或医学结论。
            </span>
          </div>
        </div>

        <section className="art-legacy art-career-entry" aria-labelledby="career-entry-title">
          <p id="career-entry-title" className="title-legacy-label">
            <span className="art-legacy__icon" aria-hidden="true">
              <ArtIcon name="consult" />
            </span>
            保留入口 · 规培最后一周职业主线试玩切片
          </p>
          <div className="title-actions title-actions--career">
            <button
              type="button"
              className="btn btn--primary"
              data-art-action="career"
              onClick={props.onCareer}
            >
              进入职业主线试玩切片
              <span aria-hidden="true">→</span>
            </button>
            <span className="save-hint">
              {!props.storeAvailable
                ? '当前环境无法使用本地存储，职业切片也只能在本次内存试玩。'
                : props.hasCareerSave
                  ? '检测到本机职业切片进度；独立自动存档，每次选择与确认都会写入。'
                  : '从规培最后一周开始：16 班次、全合成占位遭遇、独立自动存档。'}
            </span>
          </div>
        </section>

        <section className="art-legacy" aria-labelledby="legacy-entry-title">
          <p id="legacy-entry-title" className="title-legacy-label">
            <span className="art-legacy__icon" aria-hidden="true">
              <ArtIcon name="handover" />
            </span>
            旧兼容入口 · 早期夜班占位引擎与可跳过科普复盘
          </p>
          <div className="title-actions title-actions--legacy">
            <label className="seed-field">
              <span>随机种子（可选，0–4294967295 的整数）</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={props.seedInput}
                onChange={(event) => props.onSeedChange(event.target.value)}
                placeholder="留空 = 内容包默认种子 1314080847"
                aria-label="随机种子"
              />
              <small>种子与选择序列会写入存档；读档后沿用存档中的随机进度。</small>
            </label>
            <button type="button" className="btn btn--primary" data-art-action="legacy-start" onClick={props.onStart}>
              {props.hasSave ? '用新种子重启占位切片' : '进入占位切片'}
              <span aria-hidden="true">→</span>
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              data-art-action="legacy-load"
              onClick={props.onLoad}
              disabled={!props.hasSave}
            >
              读取自动存档
            </button>
            <span className="save-hint">
              {!props.storeAvailable
                ? '当前环境无法使用本地存储，只能内存试玩。'
                : props.hasSave
                  ? `检测到本机自动存档（内容包 ${compiled.pack.id} · v${compiled.pack.version}）`
                  : '尚无自动存档；进行中的每次选择都会写入本机。'}
            </span>
          </div>
          {props.status ? <p className="status-line art-legacy__status">{props.status}</p> : null}
        </section>

        <div className="art-section-head">
          <p className="kicker">WHY THIS NIGHT IS DIFFERENT</p>
          <h2>最后一周，三件重要的事</h2>
        </div>
        <div className="title-features art-features">
          <article>
            <div className="art-feature__mark">
              <span className="art-feature__icon" aria-hidden="true">
                <ArtIcon name="shield" />
              </span>
              <span className="feature-index">01</span>
            </div>
            <h2>规培最后一周，即将转正</h2>
            <p>当前是{careerPractice.phaseLabel}，下一步为{careerPractice.nextRoleLabel}。初期规培的受监督只作前史与对照；现在可承担授权范围内的一线工作，超出范围仍须请示、会诊或上级审核。</p>
          </article>
          <article>
            <div className="art-feature__mark">
              <span className="art-feature__icon" aria-hidden="true">
                <ArtIcon name="clock" />
              </span>
              <span className="feature-index">02</span>
            </div>
            <h2>白班与夜班，同等重要</h2>
            <p>占位轨道 {careerPreview.length} 个班次中，显式白班 {dayShiftCount} 个、夜班 {nightShiftCount} 个；两者在排班、状态与记录中同等正式，不把任何一方当作附属场景。</p>
          </article>
          <article>
            <div className="art-feature__mark">
              <span className="art-feature__icon" aria-hidden="true">
                <ArtIcon name="consult" />
              </span>
              <span className="feature-index">03</span>
            </div>
            <h2>急诊主轴，多科室轮换</h2>
            <p>覆盖 {demoCareerCatalog.departments.length} 个科室；急诊科安排 {emergencyShiftCount} 个班次，为各科最多。门诊、查房、教学、交接与轮转休息也保留独立状态，职业状态跨班次延续。</p>
          </article>
        </div>
        <section className="title-track art-track" aria-label="职业轨道预览">
          <div className="title-track__head">
            <div>
              <span className="kicker">FINAL RESIDENCY WEEK · SYNTHETIC FIXTURE</span>
              <h2>规培最后一周的急诊主轴轮换预览</h2>
            </div>
            <p>
              规培职业轨道已接入上方纸卡中的<strong>职业主线保留入口</strong>；下面是开发夹具的排班预览，实际推进以切片内逻辑时钟与存档为准。
            </p>
          </div>
          <ol className="track-preview">
            {careerPreview.map((shift, index) => (
              <li key={shift.index} data-kind={shift.kind}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <b>{shift.label}</b>
                <small>{shift.departmentLabel} · {SHIFT_KIND_LABELS[shift.kind]}</small>
              </li>
            ))}
          </ol>
          <p className="title-track__foot">
            预览为当前阶段的合成占位排班，不代表真实医院制度、规培方案或医学结论；初期受监督阶段仅作前史/对照，未排入当前轨道。职业切片目前每班呈现一份合成占位遭遇，尚未接入正式病例、临床事务内核或正式结局；临床事务 UI 由后续工作包接入。
          </p>
        </section>
        <p className="title-foot art-foot">
          视频病例首切片、职业主线切片与旧夜班引擎使用彼此独立的自动存档：开始或重启对应入口只会覆盖自己的进度。旧版本地夜班存档仍按原存储键兼容读取。
        </p>
      </div>
    </main>
  );
}

function RunHud(props: { state: GameState }) {
  const { persistent } = props.state;
  const numericVariables = [...compiled.variables.values()].filter(
    (definition) => definition.kind === 'number',
  );
  const nonNumericVariables = [...compiled.variables.values()].filter(
    (definition) => definition.kind !== 'number',
  );
  const clues = Object.values(persistent.clues);
  const facts = Object.entries(persistent.facts ?? {});

  return (
    <aside className="hud" aria-label="医生状态">
      <Section title="医生体征" aside="跨班次保留">
        <div className="meters">
          {numericVariables.map((definition) => (
            <Meter
              key={definition.id}
              label={definition.label}
              value={persistent.variables[definition.id] as number}
              min={definition.min}
              max={definition.max}
              hint={definition.description}
            />
          ))}
        </div>
        {nonNumericVariables.length > 0 ? (
          <dl className="plain-values">
            {nonNumericVariables.map((definition) => (
              <div key={definition.id}>
                <dt>{definition.label}</dt>
                <dd>{String(persistent.variables[definition.id])}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Section>

      <Section title="关系" aside="占位关系值">
        <div className="meters">
          {[...compiled.relationships.values()].map((definition) => (
            <Meter
              key={definition.id}
              label={definition.label}
              value={persistent.relationships[definition.id] ?? 0}
              min={definition.min}
              max={definition.max}
              hint={definition.description}
            />
          ))}
        </div>
      </Section>

      {facts.length > 0 ? (
        <Section title="长期事实" aside="跨夜保留">
          <dl className="plain-values">
            {facts.map(([factId, value]) => (
              <div key={factId}>
                <dt>{compiled.facts.get(factId)?.label ?? factId}</dt>
                <dd>{value ? '已成立' : '未成立'}</dd>
              </div>
            ))}
          </dl>
        </Section>
      ) : null}

      <Section title="长期线索" aside={`${clues.length} / ${compiled.clues.size}`}>
        {clues.length === 0 ? (
          <p className="empty-note">尚未记录线索。未记录时仍可自然进入开放停顿。</p>
        ) : (
          <ul className="clue-list">
            {clues.map((clue) => {
              const definition = compiled.clues.get(clue.clueId);
              return (
                <li key={clue.clueId}>
                  <div className="clue-list__top">
                    <strong>{definition?.label ?? clue.clueId}</strong>
                    <span className={`clue-tag clue-tag--${clue.status}`}>
                      {clue.status === 'open'
                        ? '待确认'
                        : clue.status === 'confirmed'
                          ? '已确认'
                          : '暂不采信'}
                    </span>
                  </div>
                  {definition?.description ? (
                    <p className="clue-list__desc">{definition.description}</p>
                  ) : null}
                  {clue.note ? <p className="clue-list__note">{clue.note}</p> : null}
                  <small>
                    第 {clue.discoveredOnNight} 夜记录 · 第 {clue.updatedOnNight} 夜更新
                  </small>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="结局档案" aside={`${props.state.endingHistory.length} 条记录`}>
        {props.state.endingHistory.length === 0 ? (
          <p className="empty-note">还没有完成任何一夜。</p>
        ) : (
          <ol className="history-list">
            {props.state.endingHistory.map((record, index) => (
              <li key={`${record.endingId}-${index}`}>
                <span className="history-list__index">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <strong>{endingTitle(record.endingId)}</strong>
                  <small>
                    第 {record.nightNumber} 夜结算 · {KIND_LABELS[record.kind]} · 累计循环{' '}
                    {record.loopNumber}
                  </small>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Section>

      <details className="pack-details">
        <summary>内容包与规则索引</summary>
        <dl>
          <div>
            <dt>内容包</dt>
            <dd>{compiled.pack.id}</dd>
          </div>
          <div>
            <dt>版本</dt>
            <dd>{compiled.pack.version}</dd>
          </div>
          <div>
            <dt>夜班 / 节点 / 结局 / 病例</dt>
            <dd>
              {compiled.nights.size} / {compiled.nodes.size} / {compiled.endings.length} /{' '}
              {compiled.cases.size}
            </dd>
          </div>
          <div>
            <dt>已完成 / 循环</dt>
            <dd>
              {persistent.nightsCompleted} / {persistent.loops}
            </dd>
          </div>
        </dl>
        <p>所有数值均为占位默认值，正式平衡由后续内容包与审校流程决定。</p>
      </details>
    </aside>
  );
}

function EndingView(props: {
  state: GameState;
  onContinue: () => void;
  onRestart: () => void;
}) {
  const { state } = props;
  const completion = state.lastCompletion;
  const ending: EndingDefinition | undefined = completion?.endingId
    ? compiled.endingIndex.get(completion.endingId)
    : undefined;
  const kind = completion?.kind ?? null;

  return (
    <section className={`ending ending--${kind ?? 'pause'}`} aria-live="polite">
      <p className="kicker">
        {kind ? `${KIND_LABELS[kind]} / ${kind.toUpperCase()}` : 'OPEN PAUSE / NO ENDING MATCHED'}
      </p>
      <h2>{ending ? ending.title : '夜班停在未被定义的地方'}</h2>
      <p className="ending__summary">{endingSummary(completion?.endingId ?? null)}</p>
      {ending ? (
        <p className="ending__meta">
          第 {completion?.nightNumber} 夜结算 · 已完整经历 {state.persistent.nightsCompleted} 夜 · 已
          记录 {state.endingHistory.length} 次结束形态
        </p>
      ) : null}
      {kind === 'open' ? (
        <div className="ending__framing">
          <strong>开放不是失败，也不是强制终局。</strong>
          <p>
            本段占位流程没有把故事写死为单一结局。你可以停在这里，也可以在下一步选择继续；是否继续只由当前开放状态与待续夜班决定。
          </p>
        </div>
      ) : null}
      {kind === 'cycle' ? (
        <div className="ending__framing">
          <strong>循环已被计数，而不是隐藏。</strong>
          <p>
            引擎按优先级结算循环结局并自动回到下一夜，同时保留此前所有变量、关系、线索与结局档案。达到占位上限后，将由下一优先级条件接管。
          </p>
        </div>
      ) : null}
      {kind === 'final' ? (
        <div className="ending__framing">
          <strong>这是本内容包声明的其中一个收束分支。</strong>
          <p>
            它不是唯一写法：同一引擎还支持开放停顿与循环。换一份内容包，或走另一组条件，结束形态可以完全不同。
          </p>
        </div>
      ) : null}
      {kind === null ? (
        <div className="ending__framing">
          <strong>没有硬造最终结局。</strong>
          <p>
            本次结算没有结局条件成立，当前夜班也没有登记下一夜。引擎保留全部跨夜状态，并将控制权交还给玩家。
          </p>
        </div>
      ) : null}

      <div className="ending__actions">
        {state.phase === 'open-ended' && state.pendingNextNightId ? (
          <button type="button" className="btn btn--primary" onClick={props.onContinue}>
            主动继续到下一夜
            <span aria-hidden="true">→</span>
          </button>
        ) : null}
        <button type="button" className="btn btn--ghost" onClick={props.onRestart}>
          从第一夜重新开始
        </button>
      </div>
      {state.phase === 'open-ended' && !state.pendingNextNightId ? (
        <p className="save-hint">当前状态没有登记的下一夜；可以重新开始，或返回标题保留这份档案。</p>
      ) : null}
    </section>
  );
}

export default function App() {
  const [store] = useState<SaveStore | null>(() => resolveStore());
  const [screen, setScreen] = useState<Screen>('title');
  const [state, setState] = useState<GameState | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [seedInput, setSeedInput] = useState('');
  const [hasSave, setHasSave] = useState<boolean>(() => {
    try {
      return store?.load(AUTO_SLOT) !== null && store?.load(AUTO_SLOT) !== undefined;
    } catch {
      return false;
    }
  });
  const [hasCareerSave, setHasCareerSave] = useState<boolean>(() => {
    try {
      return store?.load(CAREER_SLICE_AUTO_SLOT) !== null && store?.load(CAREER_SLICE_AUTO_SLOT) !== undefined;
    } catch {
      return false;
    }
  });
  const [hasVideoSave, setHasVideoSave] = useState<boolean>(() => {
    try {
      return store?.load(VIDEO_CASE_SAVE_SLOT) !== null && store?.load(VIDEO_CASE_SAVE_SLOT) !== undefined;
    } catch {
      return false;
    }
  });

  function commit(next: GameState, note: string): void {
    setState(next);
    setErrors([]);
    if (!store) {
      setStatus(`${note}；本机存储不可用，本次进度仅在内存中。`);
      return;
    }
    try {
      store.save(AUTO_SLOT, serializeSave(createSaveEnvelope(next, compiled)));
      setHasSave(true);
      setStatus(`${note}；已写入本机自动存档。`);
    } catch (error) {
      setStatus(`${note}；但自动存档写入失败：${errorText(error)}`);
    }
  }

  function startNew(): void {
    let seed: number | undefined;
    const trimmed = seedInput.trim();
    if (trimmed !== '') {
      if (!/^\d+$/.test(trimmed)) {
        setErrors(['随机种子必须是 0–4294967295 的十进制整数，或留空使用内容包默认种子。']);
        return;
      }
      const parsed = Number(trimmed);
      if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 0xffffffff) {
        setErrors(['随机种子超出范围：必须是 0–4294967295 的十进制整数。']);
        return;
      }
      seed = parsed;
    }
    let next: GameState;
    try {
      next = createRun(compiled, seed === undefined ? {} : { seed });
    } catch (error) {
      setErrors([errorText(error)]);
      return;
    }
    setState(next);
    setErrors([]);
    setStatus(
      `新的一局已就绪（种子 ${next.persistent.rng?.seed ?? '不适用'}）；第一次选择后写入自动存档。`,
    );
    setScreen('game');
  }

  function loadSave(): void {
    if (!store) {
      setErrors(['当前环境无法读取本地自动存档。']);
      return;
    }
    let raw: string | null;
    try {
      raw = store.load(AUTO_SLOT);
    } catch (error) {
      setErrors([`无法访问本地存储：${errorText(error)}`]);
      return;
    }
    if (raw === null) {
      setErrors(['没有找到自动存档。']);
      return;
    }
    const result = parseSave(raw, compiled);
    if (!result.ok) {
      setErrors(
        result.errors.map(
          (issue) => `${issue.path}：${issue.message} [${issue.code}]`,
        ),
      );
      return;
    }
    setState(result.state);
    setErrors([]);
    setStatus('已读取并校验自动存档。');
    setScreen('game');
  }

  function choose(choiceId: string): void {
    if (!state) return;
    try {
      const next = applyChoice(state, compiled, choiceId);
      if (getPendingCaseEducation(next, compiled)) {
        commit(next, '本例处置已结算；已展示可跳过的“病例科普与复盘”，也可以继续当前流程。');
      } else if (next.phase === 'in-night' && next.night) {
        const node = getCurrentNode(next, compiled);
        commit(next, node ? `已进入「${node.title ?? node.id}」。` : '已记录选择。');
      } else if (next.phase === 'in-night') {
        commit(next, '已进入下一夜。');
      } else {
        commit(next, '本夜已结算，跨夜状态保留。');
      }
    } catch (error) {
      setErrors([errorText(error)]);
    }
  }

  function acknowledgeEducation(): void {
    if (!state) return;
    try {
      const next = acknowledgeCaseEducation(state, compiled);
      commit(
        next,
        next.phase === 'in-night'
          ? '已确认读完病例科普与复盘，回到当前病例流程。'
          : '已确认读完病例科普与复盘，本段夜班已结算。',
      );
    } catch (error) {
      setErrors([errorText(error)]);
    }
  }

  function skipEducation(): void {
    if (!state) return;
    try {
      const next = skipCaseEducation(state, compiled);
      commit(
        next,
        next.phase === 'in-night'
          ? '已跳过本次科普复盘，不扣数值、不重复结算；继续当前游戏。'
          : '已跳过本次科普复盘；本段夜班已结算。',
      );
    } catch (error) {
      setErrors([errorText(error)]);
    }
  }

  function dismissEducationIntro(): void {
    if (!state) return;
    commit(markEducationIntroSeen(state), '已了解：病例后的科普复盘默认展示，也可以跳过。');
  }

  function resume(): void {
    if (!state) return;
    try {
      commit(continueFromOpenEnding(state, compiled), '已从开放停顿继续到下一夜。');
    } catch (error) {
      setErrors([errorText(error)]);
    }
  }

  if (screen === 'video') {
    return (
      <VideoCaseView
        store={store}
        onExit={() => setScreen('title')}
        onSavedChange={setHasVideoSave}
      />
    );
  }

  if (screen === 'career') {
    return (
      <CareerSliceView
        store={store}
        onExit={() => setScreen('title')}
        onSavedChange={setHasCareerSave}
      />
    );
  }

  if (screen === 'title' || !state) {
    return (
      <div className="app-shell app-shell--art">
        <TitleScreen
          hasSave={hasSave}
          hasCareerSave={hasCareerSave}
          hasVideoSave={hasVideoSave}
          storeAvailable={store !== null}
          errors={errors}
          status={status}
          seedInput={seedInput}
          onSeedChange={setSeedInput}
          onStart={startNew}
          onLoad={loadSave}
          onCareer={() => setScreen('career')}
          onVideo={() => setScreen('video')}
        />
      </div>
    );
  }

  const active = state.phase === 'in-night' && state.night !== null;
  let currentNode: EventNode | null = null;
  let choices: ReturnType<typeof getChoiceAvailability> = [];
  let activeBeat: ReturnType<typeof getActiveBeat> = null;
  let activeCaseContext: ReturnType<typeof getActiveCaseContext> = null;
  let pendingEducation: ReturnType<typeof getPendingCaseEducation> = null;
  try {
    pendingEducation = getPendingCaseEducation(state, compiled);
    if (active) {
      currentNode = getCurrentNode(state, compiled);
      choices = getChoiceAvailability(state, compiled);
      activeBeat = getActiveBeat(state, compiled);
      activeCaseContext = getActiveCaseContext(state, compiled);
    }
  } catch (error) {
    choices = [];
    currentNode = null;
    pendingEducation = null;
  }
  const phaseLabel =
    pendingEducation
      ? '科普复盘可跳过'
      : state.phase === 'in-night'
      ? '班次进行中'
      : state.phase === 'open-ended'
        ? '开放停顿'
        : '已收束';
  const currentNight = state.night
    ? compiled.nights.get(state.night.nightId)
    : state.lastCompletion
      ? compiled.nights.get(state.lastCompletion.nightId)
      : undefined;

  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          type="button"
          className="brand"
          onClick={() => {
            setScreen('title');
            setErrors([]);
          }}
        >
          <span className="brand__mark" aria-hidden="true">
            R/
          </span>
          <span>
            <strong>规培医生</strong>
            <small>RESIDENT DOCTOR SIMULATOR · DEV BUILD</small>
          </span>
        </button>
        <div className="topbar__meta">
          <span className="dev-tag">早期夜班切片 · 科普复盘可选</span>
          <span className="phase-pill">
            <i aria-hidden="true" />
            {phaseLabel}
          </span>
        </div>
      </header>

      <div className="run-strip">
        <div>
          <span>当前 / 最近班次</span>
          <strong>{currentNight?.title ?? '—'}</strong>
        </div>
        <div className="beat-indicator" aria-label="当前夜班拍点">
          <span>当前拍点</span>
          {activeBeat && currentNight?.beats ? (
            <>
              <strong>
                {activeBeat.beatIndex + 1} / {currentNight.beats.length} ·{' '}
                {activeBeat.beat.title ??
                  (activeBeat.beat.kind === 'scripted' ? '固定主线' : '病例池')}
              </strong>
              <div className="beat-track" aria-hidden="true">
                {currentNight.beats.map((beat, index) => (
                  <i
                    key={beat.id}
                    data-kind={beat.kind}
                    data-state={
                      index < activeBeat!.beatIndex
                        ? 'done'
                        : index === activeBeat!.beatIndex
                          ? 'current'
                          : 'todo'
                    }
                  />
                ))}
              </div>
              <small>
                {activeBeat.beat.kind === 'scripted'
                  ? '固定拍点 · 选项链走完后进入下一拍'
                  : `病例池 · ${activeBeat.beat.phase}`}
              </small>
            </>
          ) : (
            <strong className="beat-indicator__idle">尚未开始或已结算</strong>
          )}
        </div>
        <dl>
          <div>
            <dt>展示夜序</dt>
            <dd>{String(getDisplayNightNumber(state)).padStart(2, '0')}</dd>
          </div>
          <div>
            <dt>已完成夜班</dt>
            <dd>{state.persistent.nightsCompleted}</dd>
          </div>
          <div>
            <dt>累计循环</dt>
            <dd>{state.persistent.loops}</dd>
          </div>
          <div>
            <dt>本夜决策</dt>
            <dd>{state.night?.decisionsMade ?? '—'}</dd>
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

      <main className="play-layout">
        <div className="stage">
          {pendingEducation ? (
            <EducationView
              pending={pendingEducation}
              showIntroHint={state.education?.introSeen === false}
              onAcknowledge={acknowledgeEducation}
              onSkip={skipEducation}
              onDismissHint={dismissEducationIntro}
            />
          ) : active && currentNode ? (
            <article className="event-card">
              {activeCaseContext ? (
                <section className="case-card" aria-label="当前病例遭遇">
                  <div className="case-card__head">
                    <div>
                      <span className="case-card__eyebrow">
                        CURRENT CASE · CASE POOL ENCOUNTER · 开发占位病例
                      </span>
                      <h2>{activeCaseContext.definition.title}</h2>
                    </div>
                    <span className="case-card__difficulty">
                      权重 {activeCaseContext.definition.weight} · 冷却{' '}
                      {activeCaseContext.definition.cooldownNights} 夜
                    </span>
                  </div>
                  {activeCaseContext.definition.summary ? (
                    <p className="case-card__summary">{activeCaseContext.definition.summary}</p>
                  ) : null}
                  <div className="case-card__chips">
                    {activeCaseContext.definition.tags.map((tag) => (
                      <span key={tag}>#{tag}</span>
                    ))}
                    <span>{activeCaseContext.definition.severity}</span>
                    <span>{activeCaseContext.definition.rarity}</span>
                    <span>难度 {activeCaseContext.definition.difficulty}</span>
                    <span>{activeCaseContext.encounter.phase}</span>
                  </div>
                  <dl className="case-card__progress">
                    <div>
                      <dt>当前变体</dt>
                      <dd>
                        {activeCaseContext.variant.label ?? activeCaseContext.variant.id}
                      </dd>
                    </div>
                    <div>
                      <dt>本夜已抽 / 目标</dt>
                      <dd>
                        {state.night?.schedule?.casesDrawn ?? '—'} /{' '}
                        {state.night?.schedule?.caseDrawTarget ?? '待抽'}
                      </dd>
                    </div>
                    <div>
                      <dt>同夜队列剩余</dt>
                      <dd>{state.night?.schedule?.pendingCases.length ?? 0}</dd>
                    </div>
                    <div>
                      <dt>本病例决策</dt>
                      <dd>{activeCaseContext.encounter.decisionsMade}</dd>
                    </div>
                  </dl>
                </section>
              ) : (
                <div className="scripted-banner">
                  <span>FIXED BEAT</span>
                  <strong>固定拍点 · 主线/简报/收尾</strong>
                </div>
              )}
              <div className="event-card__meta">
                <span>NODE // {currentNode.id.toUpperCase()}</span>
                <span>{currentNight?.title ?? state.night?.nightId}</span>
              </div>
              <h1>{currentNode.title ?? '未命名占位节点'}</h1>
              <p className="event-card__body">{currentNode.body}</p>
              <div className="choices-heading">
                <span>你的决定</span>
                <small>选项条件不满足时将锁定；引擎会拒绝绕过界面的非法选择。</small>
              </div>
              <ol className="choices">
                {choices.map((choice, index) => (
                  <li key={choice.choiceId}>
                    <button
                      type="button"
                      className="choice"
                      disabled={!choice.available}
                      onClick={() => choose(choice.choiceId)}
                    >
                      <span className="choice__index">{String(index + 1).padStart(2, '0')}</span>
                      <span className="choice__label">{choice.label}</span>
                      <span className="choice__state">
                        {choice.available ? '选择 →' : '条件未满足'}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className="event-card__foot">
                占位文本仅用于验证界面与流程，不代表正式剧情或任何医学判断。
              </p>
            </article>
          ) : (
            <EndingView state={state} onContinue={resume} onRestart={startNew} />
          )}

          {status ? <p className="status-line status-line--run">{status}</p> : null}
          <div className="run-actions">
            <button
              type="button"
              className="btn btn--text"
              onClick={() => {
                setScreen('title');
                setErrors([]);
              }}
            >
              ← 返回标题（保留自动存档）
            </button>
            <span>本地离线占位流程 · 存档仅在当前浏览器可用</span>
          </div>
        </div>

        <RunHud state={state} />
      </main>
    </div>
  );
}
