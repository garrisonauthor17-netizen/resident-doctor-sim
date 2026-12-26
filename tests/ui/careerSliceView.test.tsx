import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  closeCareerSliceReview,
  completeCareerSliceShift,
  createCareerSliceSession,
  getCareerSliceChoiceAvailability,
  getCareerSliceEncounter,
  markCareerSliceIntroSeen,
  openCareerSliceReview,
  resolveCareerSliceChoice,
  startCareerSliceShift,
  type CareerSliceChoice,
  type CareerSliceState,
} from '../../src/career/slice';
import { demoCareerCatalog } from '../../src/content/demoCareerCatalog';
import { demoCareerSlicePack } from '../../src/content/demoCareerSlicePack';
import {
  buildCareerTimeline,
  getCareerPracticeOverview,
  type ScheduledCareerShift,
  type ShiftKind,
} from '../../src/domain/career';
import type { SaveStore } from '../../src/persistence/browserSaveStore';
import { parseCareerSliceSave, serializeCareerSliceSave } from '../../src/persistence/careerSliceSave';
import { CareerSliceView } from '../../src/ui/CareerSliceView';
import {
  CAREER_SLICE_KIND_LABELS,
  buildCareerSliceEncounterProps,
} from '../../src/ui/careerSliceAdapter';
import { countOf, textOf } from './slice/renderHelpers';

const pack = demoCareerSlicePack;
const catalog = demoCareerCatalog;
const timeline = buildCareerTimeline(catalog);
const practice = getCareerPracticeOverview(catalog)!;
const anchorDepartmentId = practice.shiftPolicy.anchorDepartmentId;

function shiftAt(index: number): ScheduledCareerShift {
  const shift = timeline[index];
  if (!shift) throw new Error(`fixture has no shift at index ${index}`);
  return shift;
}

class MemoryStore implements SaveStore {
  saves = 0;
  constructor(public value: string | null) {}
  listSlots(): string[] {
    return this.value === null ? [] : ['career-slice-auto'];
  }
  load(): string | null {
    return this.value;
  }
  save(_slot: string, serialized: string): void {
    this.saves += 1;
    this.value = serialized;
  }
  remove(): void {
    this.value = null;
  }
}

function firstAvailable(state: CareerSliceState): CareerSliceChoice {
  const active = state.career.activeShift!;
  const shift = shiftAt(active.shiftIndex);
  const encounter = getCareerSliceEncounter(pack, shift.shiftTemplateId);
  const choice = encounter.choices.find(
    (candidate) => getCareerSliceChoiceAvailability(state.stats, candidate).available,
  );
  if (!choice) throw new Error('fixture has no available choice');
  return choice;
}

function freshSession(): CareerSliceState {
  return createCareerSliceSession(pack, catalog);
}

function firstDecision(): CareerSliceState {
  return startCareerSliceShift(freshSession(), pack, catalog);
}

function firstDebrief(): CareerSliceState {
  const decision = firstDecision();
  return resolveCareerSliceChoice(decision, pack, catalog, firstAvailable(decision).id);
}

function firstBetween(): CareerSliceState {
  const debrief = firstDebrief();
  return completeCareerSliceShift(markCareerSliceIntroSeen(debrief, pack, catalog), pack, catalog);
}

function finishedSession(): CareerSliceState {
  let state = freshSession();
  while (state.phase !== 'finished') {
    if (state.phase === 'between-shifts') {
      state = startCareerSliceShift(state, pack, catalog);
    } else if (state.phase === 'decision') {
      state = resolveCareerSliceChoice(state, pack, catalog, firstAvailable(state).id);
    } else {
      state = completeCareerSliceShift(markCareerSliceIntroSeen(state, pack, catalog), pack, catalog);
    }
  }
  return state;
}

function renderView(state: CareerSliceState | null) {
  const store =
    state === null
      ? null
      : new MemoryStore(
          serializeCareerSliceSave(state, pack, catalog),
        );
  return renderToStaticMarkup(<CareerSliceView store={store} onExit={vi.fn()} />);
}

describe('v0.10 职业主线 · 引擎到 Slice UI 适配', () => {
  it('完整排班逐一映射为界面班种标签，白班与夜班各 5 个、急诊主轴 6 个', () => {
    const kinds: ShiftKind[] = [
      'day',
      'night',
      'handover',
      'outpatient',
      'ward-round',
      'emergency',
      'on-duty',
      'rest',
      'teaching',
      'other',
    ];
    for (const kind of kinds) expect(CAREER_SLICE_KIND_LABELS[kind]).toBeTruthy();
    expect(timeline).toHaveLength(16);
    expect(timeline.filter((shift) => shift.kind === 'day')).toHaveLength(5);
    expect(timeline.filter((shift) => shift.kind === 'night')).toHaveLength(5);
    expect(timeline.filter((shift) => shift.departmentId === anchorDepartmentId)).toHaveLength(6);
    expect(timeline.every((shift) => CAREER_SLICE_KIND_LABELS[shift.kind].length > 0)).toBe(true);
  });

  it('决策适配为无患者的工作情境：选项、确定性结算、可选/锁定数量来自真实状态', () => {
    const state = firstDecision();
    const shift = shiftAt(state.career.activeShift!.shiftIndex);
    const encounter = getCareerSliceEncounter(pack, shift.shiftTemplateId);
    const props = buildCareerSliceEncounterProps(state, pack, encounter, {
      shift,
      total: timeline.length,
      isAnchorDepartment: shift.departmentId === anchorDepartmentId,
      practice,
    });

    expect(props.presentation).toBe('work-situation');
    expect(props.patient).toBeUndefined();
    expect(props.situation?.heading).toBe('本班合成工作情境');
    expect(props.situation?.tags).toContain('无患者情境');
    expect(props.situation?.tags).toContain('急诊主轴');
    expect(props.caseTitle).toBe(encounter.title);
    expect(props.chiefComplaintLabel).toBe('情境说明');
    expect(props.chiefComplaint).toBe(encounter.body);
    expect(props.phaseLabel).toBe('等待选择');
    expect(props.options).toHaveLength(encounter.choices.length);
    expect(props.options.every((option) => option.kind === 'other')).toBe(true);
    expect(props.options.every((option) => (option.description ?? '').startsWith('[合成占位]'))).toBe(true);
    expect(props.options.every((option) => (option.description ?? '').includes('确定性结算：'))).toBe(true);
    expect(props.selectedOptionId).toBeNull();
    expect(props.infoItems.some((item) => item.id === 'slice-boundary')).toBe(true);
    expect(props.infoItems.find((item) => item.id === 'availability')?.value).toContain(
      `${encounter.choices.filter((choice) => getCareerSliceChoiceAvailability(state.stats, choice).available).length} / ${encounter.choices.length}`,
    );

    const gatedEncounter = pack.encounters.find((candidate) =>
      candidate.choices.some((choice) => choice.requires !== undefined),
    )!;
    const exhausted = buildCareerSliceEncounterProps(
      { ...state, stats: { trust: 0, reputation: 0, fatigue: 100 } },
      pack,
      gatedEncounter,
      {
        shift,
        total: timeline.length,
        isAnchorDepartment: true,
        practice,
      },
    );
    const locked = exhausted.options.filter((option) => option.disabled);
    expect(locked.length).toBeGreaterThan(0);
    expect(locked[0]?.disabledReason ?? '').toContain('疲劳');
    expect(exhausted.infoItems.some((item) => item.id.startsWith('locked-'))).toBe(true);
  });
});

describe('v0.10 职业主线 · 可玩的真实切片界面（SSR 读取独立存档）', () => {
  it('空存档先进入职业起点，而不是旧夜班选项或已开始的班次', () => {
    const html = renderView(null);
    const text = textOf(html);
    expect(html).toContain('career-slice-boot');
    expect(html).toContain('data-slice-action="start-new"');
    expect(text).toContain('规培最后一周');
    expect(text).toContain('开始规培最后一周');
    expect(html).not.toContain('data-slice-phase="decision"');
    expect(html).not.toContain('旧夜班占位切片');
  });

  it('进行中选择阶段使用 SliceWorkbench、中性情境卡与三项跨班次 HUD 状态', () => {
    const state = firstDecision();
    const html = renderView(state);
    const text = textOf(html);
    expect(html).toContain('career-slice-workbench');
    expect(html).toContain('career-slice-view');
    expect(html).toMatch(/data-slice-phase="decision"/);
    expect(html).toContain('data-stat="trust"');
    expect(html).toContain('data-stat="reputation"');
    expect(html).toContain('data-stat="fatigue"');
    expect(countOf(html, 'career-hud-stat__track" role="progressbar"')).toBe(3);
    expect(countOf(html, 'aria-label="团队信任" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"')).toBe(1);
    expect(countOf(html, 'aria-label="职业声誉" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"')).toBe(1);
    expect(countOf(html, 'aria-label="疲劳" aria-valuemin="0" aria-valuemax="100" aria-valuenow="20"')).toBe(1);
    expect(text).toContain('本班合成工作情境');
    expect(text).toContain('无患者合成情境');
    expect(text).toContain('情境说明');
    expect(text).toContain('确定性结算：');
    expect(text).toContain('团队信任 +');
    expect(countOf(html, 'data-option-id=')).toBe(
      getCareerSliceEncounter(pack, shiftAt(state.career.activeShift!.shiftIndex).shiftTemplateId).choices.length,
    );
    expect(html).not.toContain('data-slice-action="begin-shift"');
    expect(html).not.toContain('career-entry');
  });

  it('选后停在复盘待确认，显示 B 案首次提示与八字段占位，原数值更新但班次尚未完成', () => {
    const state = firstDebrief();
    const html = renderView(state);
    const text = textOf(html);
    expect(html).toMatch(/data-slice-phase="debrief"/);
    expect(html).toContain('data-review-status="placeholder"');
    expect(html).toContain('data-intro-visible="true"');
    expect(html).toContain('data-slice-action="dismiss-intro"');
    expect(html).toContain('data-slice-action="skip"');
    expect(countOf(html, 'data-slice-field=')).toBe(8);
    expect(text).toContain('跳过复盘，完成本班');
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain('aria-modal="true"');
    expect(html).not.toContain('data-slice-action="reopen"');
    expect(state.history).toHaveLength(0);
    expect(state.career.activeShift).not.toBeNull();
    expect(state.pendingChoiceId).not.toBeNull();
  });

  it('首次提示已读后仅隐藏提示，不复显；完成后出现下一班与再次查看入口', () => {
    const debrief = firstDebrief();
    const read = markCareerSliceIntroSeen(debrief, pack, catalog);
    const stillDebrief = renderView(read);
    expect(stillDebrief).toMatch(/data-slice-phase="debrief"/);
    expect(stillDebrief).toContain('data-intro-visible="false"');
    expect(stillDebrief).not.toContain('data-slice-intro="true"');
    expect(stillDebrief).toContain('data-slice-action="skip"');
    expect(read.stats).toEqual(debrief.stats);
    expect(read.career.activeShift?.startedAtMinute).toBe(debrief.career.activeShift?.startedAtMinute);

    const between = completeCareerSliceShift(read, pack, catalog);
    const html = renderView(between);
    expect(html).toMatch(/data-slice-phase="between-shifts"/);
    expect(html).toContain('career-summary');
    expect(html).toContain('data-slice-action="begin-shift"');
    expect(html).toContain('data-slice-action="reopen"');
    expect(html).toContain('data-slice-action="reopen-inline"');
    expect(html).toContain('career-delta-chips');
    expect(html).toContain('你的选择：先逐项核对便签，再决定顺序');
    expect(html).not.toContain('data-slice-action="skip-footer"');
  });

  it('再次查看上一条复盘不会阻止下一班，也不会改变跨班统计与逻辑时钟', () => {
    const between = firstBetween();
    const open = openCareerSliceReview(between, pack, catalog);
    const openHtml = renderView(open);
    expect(openHtml).toMatch(/data-slice-phase="archive-review"/);
    expect(openHtml).toMatch(/data-review-mode="archived"/);
    expect(openHtml).toMatch(/data-review-open="true"/);
    expect(openHtml).toContain('data-intro-visible="false"');
    expect(openHtml).not.toContain('data-slice-intro="true"');
    expect(openHtml).toContain('data-slice-action="skip"');
    expect(countOf(openHtml, 'data-slice-field=')).toBe(8);
    expect(openHtml).not.toContain('data-slice-action="begin-shift"');
    expect(openHtml).not.toContain('data-slice-action="reopen-inline"');
    expect(open.stats).toEqual(between.stats);
    expect(open.career.logicalMinute).toBe(between.career.logicalMinute);
    expect(open.history).toEqual(between.history);
    expect(open.career.nextShiftIndex).toBe(1);

    const closed = closeCareerSliceReview(open, pack, catalog);
    const closedHtml = renderView(closed);
    expect(closedHtml).toMatch(/data-review-open="false"/);
    expect(closedHtml).toContain('data-slice-action="begin-shift"');
    expect(closedHtml).toContain('data-slice-action="reopen-inline"');
    expect(closed.stats).toEqual(between.stats);
  });

  it('走完 16 班为开放原型终点：白夜各 5、三项状态跨班累积、可再次查看且不宣称唯一结局', () => {
    const finished = finishedSession();
    const html = renderView(finished);
    const text = textOf(html);
    expect(html).toMatch(/data-slice-phase="finished"/);
    expect(finished.history).toHaveLength(16);
    expect(finished.history.map((record) => record.shiftIndex)).toEqual(timeline.map((shift) => shift.index));
    expect(finished.career.completedShifts).toBe(16);
    expect(finished.career.completedByKind.day).toBe(5);
    expect(finished.career.completedByKind.night).toBe(5);
    expect(finished.career.logicalMinute).toBeGreaterThan(0);
    expect(text).toContain('16 个班次走完了，白班与夜班都算数。');
    expect(text).toContain('不宣布唯一固定的正式结局');
    expect(text).toContain('职业声誉');
    expect(html).toContain('data-slice-action="restart"');
    expect(html).toContain('data-slice-action="reopen"');
    expect(text).toContain('班次记录');
    expect(html).not.toContain('data-slice-action="begin-shift"');

    const archived = openCareerSliceReview(finished, pack, catalog);
    const archivedHtml = renderView(archived);
    expect(archivedHtml).toMatch(/data-review-open="true"/);
    expect(archivedHtml).toContain('data-intro-visible="false"');
    expect(archivedHtml).toContain('data-slice-action="skip"');
    expect(archivedHtml).not.toContain('data-slice-action="begin-shift"');
  });
});

describe('v0.10 职业主线 · B 案 UI 元数据的兼容与不影响结算', () => {
  it('v0.10 初版缺少 debrief 的待确认存档仍可读取和继续，下一次标记只补 UI 元数据', () => {
    const legacy = { ...firstDebrief() };
    delete legacy.debrief;
    const raw = serializeCareerSliceSave(legacy, pack, catalog);
    expect(Object.prototype.hasOwnProperty.call(JSON.parse(raw).state, 'debrief')).toBe(false);
    const parsed = parseCareerSliceSave(raw, pack, catalog);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.state.stats).toEqual(legacy.stats);
    expect(parsed.state.debrief).toBeUndefined();
    expect(renderView(parsed.state)).toContain('data-intro-visible="true"');

    const marked = markCareerSliceIntroSeen(parsed.state, pack, catalog);
    expect(marked.debrief).toEqual({ introSeen: true, reviewOpen: false });
    expect(marked.stats).toEqual(legacy.stats);
    expect(marked.history).toEqual(legacy.history);
    expect(marked.career).toEqual(legacy.career);
    expect(markCareerSliceIntroSeen(marked, pack, catalog)).toBe(marked);
  });

  it('拒绝非法的 debrief 形状与没有可回看历史的打开标记', () => {
    const state = firstDebrief();
    const invalid: unknown[] = [
      null,
      [],
      { introSeen: true },
      { introSeen: true, reviewOpen: false, extra: true },
      { introSeen: 1, reviewOpen: false },
      { introSeen: 'true', reviewOpen: false },
      { introSeen: false, reviewOpen: true },
      { ...state, debrief: { introSeen: true, reviewOpen: true } },
    ];
    for (const debrief of invalid) {
      expect(() =>
        serializeCareerSliceSave({ ...state, debrief } as unknown as CareerSliceState, pack, catalog),
      ).toThrow();
    }
    const between = firstBetween();
    const emptyHistory = { ...between, history: [], debrief: { introSeen: true, reviewOpen: true } };
    expect(() => serializeCareerSliceSave(emptyHistory, pack, catalog)).toThrow();
    expect(() => openCareerSliceReview(firstDebrief(), pack, catalog)).toThrow();
    expect(() => openCareerSliceReview(freshSession(), pack, catalog)).toThrow();
  });

  it('确认提示、再次打开和收起归档都幂等，且不改三状态、历史、排班时钟或完成计数', () => {
    const debrief = firstDebrief();
    const read = markCareerSliceIntroSeen(debrief, pack, catalog);
    const between = completeCareerSliceShift(read, pack, catalog);
    const open = openCareerSliceReview(between, pack, catalog);
    expect(open.debrief).toEqual({ introSeen: true, reviewOpen: true });
    expect(openCareerSliceReview(open, pack, catalog)).toBe(open);
    const closed = closeCareerSliceReview(open, pack, catalog);
    expect(closed.debrief).toEqual({ introSeen: true, reviewOpen: false });
    expect(closeCareerSliceReview(closed, pack, catalog)).toBe(closed);
    for (const state of [between, open, closed]) {
      expect(state.stats).toEqual(between.stats);
      expect(state.history).toEqual(between.history);
      expect(state.career).toEqual(between.career);
      expect(state.phase).toBe('between-shifts');
      expect(state.pendingChoiceId).toBeNull();
    }
  });
});
