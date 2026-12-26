import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  completeCareerSliceShift,
  createCareerSliceSession,
  getCareerSliceChoiceAvailability,
  getCareerSliceEncounter,
  markCareerSliceIntroSeen,
  resolveCareerSliceChoice,
  startCareerSliceShift,
  type CareerSliceState,
} from '../../src/career/slice';
import { demoCareerCatalog } from '../../src/content/demoCareerCatalog';
import { demoCareerSlicePack } from '../../src/content/demoCareerSlicePack';
import {
  buildCareerTimeline,
  getCareerPracticeOverview,
} from '../../src/domain/career';
import type { SaveStore } from '../../src/persistence/browserSaveStore';
import { serializeCareerSliceSave } from '../../src/persistence/careerSliceSave';
import { ArtIcon } from '../../src/ui/art/ArtIcon';
import { ArtShiftBanner } from '../../src/ui/art/ArtShiftBanner';
import { CareerSliceView } from '../../src/ui/CareerSliceView';
import { TitleScreen } from '../../src/ui/App';

const pack = demoCareerSlicePack;
const catalog = demoCareerCatalog;
const timeline = buildCareerTimeline(catalog);
const anchorDepartmentId = getCareerPracticeOverview(catalog)!.shiftPolicy.anchorDepartmentId;

const baseTitleProps = {
  hasSave: false,
  hasCareerSave: false,
  hasVideoSave: false,
  storeAvailable: true,
  errors: [] as string[],
  status: null,
  seedInput: '',
  onSeedChange: vi.fn(),
  onStart: vi.fn(),
  onLoad: vi.fn(),
  onCareer: vi.fn(),
  onVideo: vi.fn(),
};

class MemoryStore implements SaveStore {
  constructor(private readonly value: string) {}

  listSlots(): string[] {
    return ['career-slice-auto'];
  }

  load(): string | null {
    return this.value;
  }

  save(): void {
    // Render-only test: interactions are covered by the slice/state suites.
  }

  remove(): void {
    // Not needed for static rendering.
  }
}

function renderCareer(state: CareerSliceState): string {
  const store = new MemoryStore(serializeCareerSliceSave(state, pack, catalog));
  return renderToStaticMarkup(<CareerSliceView store={store} onExit={vi.fn()} />);
}

function bannerOf(markup: string): string {
  const start = markup.indexOf('<aside class="art-shift-banner');
  const end = markup.indexOf('</aside>', start);
  if (start < 0 || end < 0) throw new Error('rendered art shift banner not found');
  return markup.slice(start, end + '</aside>'.length);
}

function decisionStates(): CareerSliceState[] {
  const states: CareerSliceState[] = [];
  let state = startCareerSliceShift(createCareerSliceSession(pack, catalog), pack, catalog);
  for (let guard = 0; guard < timeline.length + 1 && state.phase === 'decision'; guard += 1) {
    states.push(state);
    const active = state.career.activeShift;
    if (!active) throw new Error('decision state missing active shift');
    const shift = timeline[active.shiftIndex];
    if (!shift) throw new Error('active shift not found in timeline');
    const encounter = getCareerSliceEncounter(pack, shift.shiftTemplateId);
    const choice = encounter.choices.find(
      (candidate) => getCareerSliceChoiceAvailability(state.stats, candidate).available,
    );
    if (!choice) throw new Error('fixture has no available choice');
    state = resolveCareerSliceChoice(state, pack, catalog, choice.id);
    state = markCareerSliceIntroSeen(state, pack, catalog);
    state = completeCareerSliceShift(state, pack, catalog);
    if (state.phase === 'between-shifts') {
      state = startCareerSliceShift(state, pack, catalog);
    }
  }
  return states;
}

describe('v0.13 美术首切片 · 正式入口与 UI 主题', () => {
  it('ArtIcon 仅暴露白名单图标：装饰默认 aria-hidden，语义图标有可读标签', () => {
    const decorative = renderToStaticMarkup(<ArtIcon name="shield" />);
    expect(decorative).toContain('class="rd-icon rd-icon--shield"');
    expect(decorative).toContain('aria-hidden="true"');
    expect(decorative).toContain('<svg');

    const semantic = renderToStaticMarkup(<ArtIcon name="clock" label="下一班剩余时间" />);
    expect(semantic).toContain('role="img"');
    expect(semantic).toContain('aria-label="下一班剩余时间"');
    expect(semantic).not.toContain('aria-hidden="true"');
  });

  it('标题页使用无字标背景与真实 DOM 标题，不使用带字内置图', () => {
    const markup = renderToStaticMarkup(<TitleScreen {...baseTitleProps} />);
    expect(markup).toContain('class="title-screen title-screen--art"');
    expect(markup).toContain('data-rd-theme="day"');
    expect(markup).toContain('data-art-entry="v0.15"');
    expect(markup).toContain('aria-labelledby="resident-doctor-title"');
    expect(markup).toContain('<h1 id="resident-doctor-title"');
    expect(markup).toContain('规培');
    expect(markup).toContain('医生');
    expect(markup).toContain('hero-title-bg-1920.webp');
    expect(markup).toContain('hero-title-bg-2560.webp');
    expect(markup).not.toContain('hero-title-1440.webp');
    expect(markup).not.toContain('hero-title-1920.webp');
    expect(markup).not.toContain('title-art__ring');
  });

  it('标题页以视频病例为首要入口，并保留职业主线/旧入口/读档按钮、种子字段、动态数值与占位声明', () => {
    const markup = renderToStaticMarkup(
      <TitleScreen {...baseTitleProps} hasSave hasCareerSave hasVideoSave />,
    );
    expect(markup).toContain('data-art-action="video"');
    expect(markup).toContain('进入视频病例首切片');
    expect(markup).toContain('检测到本机视频病例切片进度');
    expect(markup.indexOf('data-art-action="video"')).toBeLessThan(
      markup.indexOf('data-art-action="career"'),
    );
    expect(markup.indexOf('data-art-action="career"')).toBeLessThan(
      markup.indexOf('data-art-action="legacy-start"'),
    );
    expect(markup).toContain('data-art-action="career"');
    expect(markup).toContain('data-art-action="legacy-start"');
    expect(markup).toContain('进入职业主线试玩切片');
    expect(markup).toContain('用新种子重启占位切片');
    expect(markup).toContain('读取自动存档');
    expect(markup).toContain('aria-label="随机种子"');
    expect(markup).toContain('placeholder="留空 = 内容包默认种子 1314080847"');
    expect(markup).toContain('检测到本机职业切片进度');
    expect(markup).toContain('内容包 dev-case-education-pack · v0.2.0）');
    expect(markup).toContain('工程占位 · 视频病例首切片 + 职业主线试玩 + 旧夜班兼容入口');
    expect(markup).toContain('所有数值、遭遇、病例与结局仍是工程占位');
    expect(markup).toContain('不是正式剧情或医学结论');
    expect(markup).toContain('彼此独立的自动存档');
  });

  it('标题页错误与状态有可访问提示，旧入口只写占位不引入真实病例', () => {
    const markup = renderToStaticMarkup(
      <TitleScreen
        {...baseTitleProps}
        errors={['示例占位错误']}
        status="示例占位状态"
        seedInput="not-a-number"
      />,
    );
    expect(markup).toContain('role="alert"');
    expect(markup).toContain('示例占位错误');
    expect(markup).toContain('class="status-line art-legacy__status"');
    expect(markup).toContain('示例占位状态');
    expect(markup).toContain('value="not-a-number"');
    expect(markup).toContain('rd-icon--error');
    expect(markup).toContain('rd-icon--handover');
  });

  it('白班、夜班与复盘横幅各自使用正确主题；只有急诊白班决策可用白班场景', () => {
    const dayScene = renderToStaticMarkup(
      <ArtShiftBanner theme="day" departmentLabel="急诊科" shiftLabel="白班" showDayScene />,
    );
    expect(dayScene).toContain('data-rd-theme="day"');
    expect(dayScene).toContain('data-art-scene="ed-day"');
    expect(dayScene).toContain('art-shift-banner--scene');
    expect(dayScene).toContain('<picture');
    expect(dayScene).toContain('ed-day-scene-1280.webp');
    expect(dayScene).toContain('ed-day-scene-1920.webp');
    expect(dayScene).toContain('合成医院场景仅作环境氛围');
    expect(dayScene).toContain('不承载分诊、诊断或任何医学结论');

    const night = renderToStaticMarkup(
      <ArtShiftBanner theme="night" departmentLabel="急诊科" shiftLabel="夜班" />,
    );
    expect(night).toContain('data-rd-theme="night"');
    expect(night).toContain('data-art-scene="none"');
    expect(night).toContain('art-shift-banner--night');
    expect(night).not.toContain('<picture');
    expect(night).not.toContain('ed-day-scene');
    expect(night).toContain('夜班与白班同等正式');
    expect(night).toContain('不挪用白班场景');

    const review = renderToStaticMarkup(
      <ArtShiftBanner theme="review" departmentLabel="急诊科" shiftLabel="白班" />,
    );
    expect(review).toContain('data-rd-theme="review"');
    expect(review).toContain('data-art-scene="none"');
    expect(review).toContain('art-shift-banner--review');
    expect(review).not.toContain('<picture');
    expect(review).toContain('复盘是阅读时刻，不是新的处置');

    const dayPaper = renderToStaticMarkup(
      <ArtShiftBanner theme="day" departmentLabel="心内科" shiftLabel="白班" />,
    );
    expect(dayPaper).toContain('data-rd-theme="day"');
    expect(dayPaper).toContain('art-shift-banner--paper');
    expect(dayPaper).not.toContain('<picture');
  });

  it('引擎到界面仍保留结算与科普 B 案；复盘只改变视觉主题，不改变交互文本', () => {
    const decisions = decisionStates();
    const emergencyDay = decisions.find((state) => {
      const shift = timeline[state.career.activeShift!.shiftIndex]!;
      return shift.kind === 'day' && shift.departmentId === anchorDepartmentId;
    });
    const nightDecision = decisions.find(
      (state) => timeline[state.career.activeShift!.shiftIndex]!.kind === 'night',
    );
    const otherDay = decisions.find((state) => {
      const shift = timeline[state.career.activeShift!.shiftIndex]!;
      return shift.kind === 'day' && shift.departmentId !== anchorDepartmentId;
    });
    expect(emergencyDay).toBeDefined();
    expect(nightDecision).toBeDefined();
    expect(otherDay).toBeDefined();

    const sceneMarkup = renderCareer(emergencyDay!);
    expect(sceneMarkup).toContain('data-art-theme="day"');
    expect(sceneMarkup).toContain('data-art-scene="ed-day"');
    expect(sceneMarkup).toContain('art-shift-banner--scene');
    expect(sceneMarkup).toContain('ed-day-scene-1920.webp');
    expect(sceneMarkup).toContain('团队信任');

    const nightMarkup = renderCareer(nightDecision!);
    const nightBanner = bannerOf(nightMarkup);
    expect(nightMarkup).toContain('data-art-theme="night"');
    expect(nightBanner).toContain('data-rd-theme="night"');
    expect(nightBanner).toContain('art-shift-banner--night');
    expect(nightBanner).toContain('data-art-scene="none"');
    expect(nightBanner).not.toContain('<picture');
    expect(nightBanner).not.toContain('ed-day-scene');
    expect(nightBanner).toContain('夜班');
    expect(nightMarkup).toContain('团队信任');
    expect(nightMarkup).toContain('data-option-id="document-and-pair"');

    const otherDayMarkup = renderCareer(otherDay!);
    const otherDayBanner = bannerOf(otherDayMarkup);
    expect(otherDayMarkup).toContain('data-art-theme="day"');
    expect(otherDayBanner).toContain('data-rd-theme="day"');
    expect(otherDayBanner).toContain('art-shift-banner--paper');
    expect(otherDayBanner).not.toContain('<picture');
    expect(otherDayBanner).not.toContain('ed-day-scene');
    expect(otherDayBanner).not.toContain('急诊科');
  });

  it('确认复盘/回顾档案/走完切片时改用 calm review，不把复盘伪装成白班场景', () => {
    const decisions = decisionStates();
    const firstDecision = decisions[0]!;
    const active = firstDecision.career.activeShift!;
    const shift = timeline[active.shiftIndex]!;
    const encounter = getCareerSliceEncounter(pack, shift.shiftTemplateId);
    const choice = encounter.choices.find(
      (candidate) => getCareerSliceChoiceAvailability(firstDecision.stats, candidate).available,
    )!;
    const debrief = resolveCareerSliceChoice(firstDecision, pack, catalog, choice.id);
    expect(debrief.phase).toBe('debrief');

    const debriefMarkup = renderCareer(debrief);
    const debriefBanner = bannerOf(debriefMarkup);
    expect(debriefMarkup).toContain('data-art-theme="review"');
    expect(debriefBanner).toContain('data-rd-theme="review"');
    expect(debriefBanner).toContain('art-shift-banner--review');
    expect(debriefBanner).not.toContain('<picture');
    expect(debriefBanner).not.toContain('ed-day-scene');
    expect(debriefBanner).toContain('复盘是阅读时刻');
    // resident-ui-dev 的 B 案契约仍由原组件产生（现有 30 条专项测试亦覆盖交互）。
    expect(debriefMarkup).toContain('data-slice-action="skip"');
    expect(debriefMarkup).not.toContain('role="dialog"');

    let end = markCareerSliceIntroSeen(debrief, pack, catalog);
    end = completeCareerSliceShift(end, pack, catalog);
    let guard = 0;
    // 每个后续班次依次经历 between-shifts → decision → debrief，三次循环推进一班。
    while (end.phase !== 'finished' && guard < timeline.length * 4) {
      guard += 1;
      if (end.phase === 'between-shifts') {
        end = startCareerSliceShift(end, pack, catalog);
      } else if (end.phase === 'decision') {
        const current = timeline[end.career.activeShift!.shiftIndex]!;
        const currentEncounter = getCareerSliceEncounter(pack, current.shiftTemplateId);
        const selected = currentEncounter.choices.find(
          (candidate) => getCareerSliceChoiceAvailability(end.stats, candidate).available,
        )!;
        end = resolveCareerSliceChoice(end, pack, catalog, selected.id);
      } else if (end.phase === 'debrief') {
        end = completeCareerSliceShift(markCareerSliceIntroSeen(end, pack, catalog), pack, catalog);
      }
    }
    expect(end.phase).toBe('finished');
    const endMarkup = renderCareer(end);
    expect(endMarkup).toContain('data-art-theme="review"');
    expect(bannerOf(endMarkup)).toContain('data-rd-theme="review"');
    expect(bannerOf(endMarkup)).not.toContain('<picture');
    expect(endMarkup).toContain('切片完成');
    expect(endMarkup).toContain('data-slice-phase="finished"');
    expect(endMarkup).toContain('合成试玩终点');
  });

  it('正式入口加载 tokens 与整合层，保留旧路径样式顺序与自有 favicon', () => {
    const main = readFileSync(new URL('../../src/main.tsx', import.meta.url), 'utf8');
    const order = [
      './assets/slice/tokens/slice01.css',
      './styles/base.css',
      './styles/slice.css',
      './styles/career-slice.css',
      './styles/art-integration.css',
      './styles/video-case.css',
    ].map((specifier) => main.indexOf(`import '${specifier}';`));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);

    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    expect(html).toContain('./src/assets/slice/brand/favicon.svg');
    expect(html).toContain('./src/assets/slice/brand/favicon-32.png');
    expect(html).toContain('./src/assets/slice/brand/favicon-512.png');
    expect(html).not.toContain('href="./icon.svg"');
    expect(html).toContain('<title>规培医生 · 开发试玩</title>');
  });
});
