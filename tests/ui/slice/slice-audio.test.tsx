import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  SLICE_AUDIO_CHANNELS,
  SLICE_AUDIO_CHANNEL_LABELS,
  SLICE_AUDIO_SCENE_LABELS,
  SLICE_DEFAULT_VOLUMES,
  SLICE_OPTION_AUDIO_EVENT,
  SLICE_SFX_BY_EVENT,
  SLICE_SFX_IDS,
  SliceAudioControls,
  SlicePrototype,
  SliceWorkbench,
  buildSliceFixture,
  clampSliceVolume,
  createSliceSfxPlayer,
  deriveSliceAudioScene,
  type SliceAudioBinding,
  type SliceAudioSceneInput,
  type SliceSfxId,
  type SliceUiAudioEvent,
} from '../../../src/ui/slice';
import { countOf, textOf } from './renderHelpers';

function makeAudio(overrides: Partial<SliceAudioBinding> = {}): SliceAudioBinding {
  return {
    enabled: false,
    scene: 'risk-tightening',
    volumes: { ...SLICE_DEFAULT_VOLUMES },
    error: null,
    enableFromUserGesture: vi.fn(),
    disable: vi.fn(),
    toggleFromUserGesture: vi.fn(() => false),
    setScene: vi.fn(),
    setVolume: vi.fn(),
    playSfx: vi.fn(() => false),
    ...overrides,
  };
}

function sceneInput(overrides: {
  phase?: SliceAudioSceneInput['phase'];
  shiftKind?: SliceAudioSceneInput['shift']['shiftKind'];
  isAnchorDepartment?: boolean;
  scope?: SliceAudioSceneInput['authorization']['scope'];
}): SliceAudioSceneInput {
  return {
    phase: overrides.phase ?? 'encounter',
    shift: {
      shiftKind: overrides.shiftKind ?? 'night',
      isAnchorDepartment: overrides.isAnchorDepartment ?? true,
    },
    authorization: { scope: overrides.scope ?? 'in-scope' },
  };
}

describe('音频契约 · 场景与事件映射（不依赖真实音频引擎）', () => {
  it('16 个 SFX 键与事件映射完整覆盖音频 catalog，且无重复键', () => {
    const expectedSfx: SliceSfxId[] = [
      'select',
      'confirm',
      'cancel',
      'notice',
      'page-turn',
      'time-advance',
      'check-result',
      'consult-request',
      'receipt-ack',
      'handover-complete',
      'clue-noticed',
      'reassess-reminder',
      'unavailable',
      'time-window',
      'review-enter',
      'review-complete',
    ];
    expect([...SLICE_SFX_IDS]).toEqual(expectedSfx);
    expect(new Set(SLICE_SFX_IDS).size).toBe(16);

    const mapped = Object.values(SLICE_SFX_BY_EVENT);
    expect(mapped).toHaveLength(Object.keys(SLICE_SFX_BY_EVENT).length);
    expect(new Set(mapped)).toEqual(new Set(SLICE_SFX_IDS));

    for (const sfx of SLICE_SFX_IDS) {
      const event = (Object.keys(SLICE_SFX_BY_EVENT) as SliceUiAudioEvent[]).find(
        (key) => SLICE_SFX_BY_EVENT[key] === sfx,
      );
      expect(event, `SFX「${sfx}」应有对应 UI 事件`).toBeTruthy();
    }
    expect(SLICE_SFX_BY_EVENT['option.escalation']).toBe('consult-request');
    expect(SLICE_SFX_BY_EVENT['option.consult']).toBe('consult-request');
    expect(SLICE_SFX_BY_EVENT['option.reassess']).toBe('check-result');
    expect(SLICE_SFX_BY_EVENT['debrief.skip']).toBe('review-complete');
    expect(SLICE_SFX_BY_EVENT['debrief.collapse']).toBe('cancel');
    expect(SLICE_SFX_BY_EVENT['debrief.reopen']).toBe('review-enter');
    expect(SLICE_SFX_BY_EVENT['ui.handover-complete']).toBe('handover-complete');
    expect(SLICE_SFX_BY_EVENT['ui.review-enter']).toBe('review-enter');
    expect(SLICE_SFX_BY_EVENT['ui.check-result']).toBe('check-result');
  });

  it('选项类别映射：一线=确认、请示/会诊=求助、待办=中性提示、复评=检查结果', () => {
    expect(SLICE_OPTION_AUDIO_EVENT).toEqual({
      'first-line': 'option.first-line',
      escalation: 'option.escalation',
      consult: 'option.consult',
      todo: 'option.todo',
      reassess: 'option.reassess',
      other: 'option.other',
    });
    expect(SLICE_SFX_BY_EVENT[SLICE_OPTION_AUDIO_EVENT['first-line']]).toBe('confirm');
    expect(SLICE_SFX_BY_EVENT[SLICE_OPTION_AUDIO_EVENT.escalation]).toBe('consult-request');
    expect(SLICE_SFX_BY_EVENT[SLICE_OPTION_AUDIO_EVENT.consult]).toBe('consult-request');
    expect(SLICE_SFX_BY_EVENT[SLICE_OPTION_AUDIO_EVENT.todo]).toBe('notice');
    expect(SLICE_SFX_BY_EVENT[SLICE_OPTION_AUDIO_EVENT.reassess]).toBe('check-result');
    expect(SLICE_SFX_BY_EVENT[SLICE_OPTION_AUDIO_EVENT.other]).toBe('confirm');
  });

  it('三通道默认值与标签：music 0.6 / ambience 0.5 / sfx 0.75', () => {
    expect([...SLICE_AUDIO_CHANNELS]).toEqual(['music', 'ambience', 'sfx']);
    expect(SLICE_DEFAULT_VOLUMES).toEqual({ music: 0.6, ambience: 0.5, sfx: 0.75 });
    expect(SLICE_AUDIO_CHANNEL_LABELS).toEqual({ music: '音乐', ambience: '环境声', sfx: '提示音' });
    expect(Object.keys(SLICE_AUDIO_SCENE_LABELS)).toEqual([
      'day-shift',
      'risk-tightening',
      'debrief',
      'ending',
      'night-quiet',
    ]);
  });

  it('音量裁剪：限制到 0–1、按 0.01 量化，非有限值回退为 0', () => {
    expect(clampSliceVolume(-0.5)).toBe(0);
    expect(clampSliceVolume(1.8)).toBe(1);
    expect(clampSliceVolume(0.604)).toBe(0.6);
    expect(clampSliceVolume(0.759)).toBe(0.76);
    expect(clampSliceVolume(Number.NaN)).toBe(0);
    expect(clampSliceVolume(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('场景推导：夜班急诊主轴=风险收紧，白班=白班日常，请示/回传=风险收紧，复盘/收束独立', () => {
    expect(deriveSliceAudioScene(sceneInput({ shiftKind: 'night', isAnchorDepartment: true }))).toBe('risk-tightening');
    expect(deriveSliceAudioScene(sceneInput({ shiftKind: 'day', isAnchorDepartment: false }))).toBe('day-shift');
    expect(deriveSliceAudioScene(sceneInput({ shiftKind: 'night', isAnchorDepartment: false }))).toBe('night-quiet');
    expect(deriveSliceAudioScene(sceneInput({ shiftKind: 'day', isAnchorDepartment: false, scope: 'needs-escalation' }))).toBe(
      'risk-tightening',
    );
    expect(deriveSliceAudioScene(sceneInput({ shiftKind: 'day', isAnchorDepartment: false, scope: 'pending-review' }))).toBe(
      'risk-tightening',
    );
    expect(deriveSliceAudioScene(sceneInput({ shiftKind: 'night', isAnchorDepartment: false, scope: 'pending-review' }))).toBe(
      'risk-tightening',
    );
    expect(deriveSliceAudioScene(sceneInput({ shiftKind: 'handover' }))).toBe('debrief');
    expect(deriveSliceAudioScene(sceneInput({ shiftKind: 'other' }))).toBe('night-quiet');
    expect(
      deriveSliceAudioScene(sceneInput({ phase: 'debrief', shiftKind: 'day', isAnchorDepartment: false, scope: 'needs-escalation' })),
    ).toBe('debrief');
    expect(deriveSliceAudioScene(sceneInput({ phase: 'closed', shiftKind: 'day', scope: 'needs-escalation' }))).toBe('ending');
  });
});

describe('SFX 派发器 createSliceSfxPlayer · 默认静音、去重与失败重试', () => {
  it('未注入绑定或未开启时永不调用 playSfx，返回 false', () => {
    const playSfx = vi.fn(() => true);
    const missing = createSliceSfxPlayer(() => null);
    expect(missing('ui.confirm')).toBe(false);

    const muted = createSliceSfxPlayer(() => ({ enabled: false, playSfx }));
    expect(muted('ui.confirm')).toBe(false);
    expect(playSfx).not.toHaveBeenCalled();
  });

  it('每个映射事件都调用 playSfx 并传入对应 SFX 键', () => {
    for (const [event, sfx] of Object.entries(SLICE_SFX_BY_EVENT) as Array<[SliceUiAudioEvent, SliceSfxId]>) {
      const playSfx = vi.fn(() => true);
      const player = createSliceSfxPlayer(() => ({ enabled: true, playSfx }));
      expect(player(event), `事件「${event}」应被派发`).toBe(true);
      expect(playSfx).toHaveBeenCalledTimes(1);
      expect(playSfx).toHaveBeenCalledWith(sfx);
    }
  });

  it('同一事件在 80ms 去重窗口内只受理一次，窗口结束后可再次触发，不同事件互不吞掉', () => {
    let now = 1000;
    const playSfx = vi.fn((_sfx: SliceSfxId) => true);
    const player = createSliceSfxPlayer(() => ({ enabled: true, playSfx }), { now: () => now, dedupeWindowMs: 80 });

    expect(player('option.escalation')).toBe(true);
    expect(player('option.escalation')).toBe(false);
    now += 79;
    expect(player('option.escalation')).toBe(false);
    expect(playSfx).toHaveBeenCalledTimes(1);
    expect(playSfx).toHaveBeenNthCalledWith(1, 'consult-request');

    expect(player('option.consult')).toBe(true);
    expect(playSfx).toHaveBeenNthCalledWith(2, 'consult-request');

    now += 80;
    expect(player('option.escalation')).toBe(true);
    expect(playSfx).toHaveBeenCalledTimes(3);
  });

  it('playSfx 未受理（返回 false）时不占用去重窗口，可立即重试', () => {
    const playSfx = vi.fn<(sfx: SliceSfxId) => boolean>().mockReturnValueOnce(false).mockReturnValueOnce(true);
    let now = 5;
    const player = createSliceSfxPlayer(() => ({ enabled: true, playSfx }), { now: () => now, dedupeWindowMs: 80 });

    expect(player('debrief.skip')).toBe(false);
    expect(player('debrief.skip')).toBe(true);
    expect(playSfx).toHaveBeenCalledTimes(2);
    expect(playSfx).toHaveBeenLastCalledWith('review-complete');
    expect(player('debrief.skip')).toBe(false);
  });

  it('总是读取最新的 audio 绑定（父层切换开启/关闭立即生效）', () => {
    let audio = { enabled: false, playSfx: vi.fn(() => true) };
    const player = createSliceSfxPlayer(() => audio);
    expect(player('ui.confirm')).toBe(false);
    audio = { enabled: true, playSfx: vi.fn(() => true) };
    expect(player('ui.confirm')).toBe(true);
    expect(audio.playSfx).toHaveBeenCalledWith('confirm');
  });
});

describe('SliceAudioControls SSR · 入口、三通道与诚实降级', () => {
  it('默认静音：入口可见、开启按钮 aria-pressed=false、三通道滑块与 role=status 文案齐全，且不自动调用任何绑定方法', () => {
    const audio = makeAudio();
    const html = renderToStaticMarkup(<SliceAudioControls audio={audio} scene="risk-tightening" />);
    const text = textOf(html);

    expect(html).toContain('data-slice-audio="true"');
    expect(html).toContain('data-audio-enabled="false"');
    expect(html).toContain('data-audio-available="true"');
    expect(html).toContain('data-audio-scene="risk-tightening"');
    expect(html).toContain('<details');
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain('aria-modal');

    for (const piece of ['音频设置', '默认静音', '开启声音', '场景：风险收紧', '三通道音量', '音乐', '环境声', '提示音', '60%', '50%', '75%', '默认静音：点击“开启声音”后才会播放。']) {
      expect(text, `应展示「${piece}」`).toContain(piece);
    }
    expect(html).toMatch(/<button[^>]*data-slice-action="audio-toggle"[^>]*aria-pressed="false"[^>]*>/);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-atomic="true"');
    expect(html).not.toContain('<fieldset class="slice-audio__mix" disabled');

    expect(countOf(html, 'type="range"')).toBe(3);
    expect(countOf(html, 'data-audio-channel=')).toBe(3);
    for (const channel of ['music', 'ambience', 'sfx']) {
      expect(html).toContain(`data-audio-channel="${channel}"`);
    }
    const music = html.match(/<input[^>]*data-audio-channel="music"[^>]*>/)?.[0] ?? '';
    expect(music).toContain('min="0"');
    expect(music).toContain('max="1"');
    expect(music).toContain('step="0.01"');
    expect(music).toContain('value="0.6"');
    expect(music).toContain('aria-label="音乐音量"');
    expect(music).toContain('aria-valuetext="60%"');
    expect(html).toMatch(/<input[^>]*data-audio-channel="ambience"[^>]*value="0.5"[^>]*>/);
    expect(html).toMatch(/<input[^>]*data-audio-channel="sfx"[^>]*value="0.75"[^>]*>/);

    // 渲染绝不等于用户手势：不自动 enable / playSfx / setVolume。
    expect(audio.enableFromUserGesture).not.toHaveBeenCalled();
    expect(audio.toggleFromUserGesture).not.toHaveBeenCalled();
    expect(audio.playSfx).not.toHaveBeenCalled();
    expect(audio.setVolume).not.toHaveBeenCalled();
  });

  it('已开启：显眼的关闭按钮、aria-pressed=true、当前场景文本与默认场景覆盖生效', () => {
    const html = renderToStaticMarkup(
      <SliceAudioControls
        audio={makeAudio({ enabled: true, scene: 'risk-tightening' })}
        scene="day-shift"
      />,
    );
    const text = textOf(html);
    expect(html).toContain('data-audio-enabled="true"');
    expect(html).toContain('data-audio-scene="day-shift"');
    expect(html).toMatch(/<button[^>]*data-slice-action="audio-toggle"[^>]*aria-pressed="true"[^>]*>/);
    expect(text).toContain('关闭声音');
    expect(text).toContain('声音已开启');
    expect(text).toContain('场景：白班日常');
    expect(text).toContain('声音已开启，当前场景：白班日常。');
  });

  it('播放错误：保留开启入口、显示可读错误文本并应用错误样式，不发出额外事件', () => {
    const audio = makeAudio({ enabled: false, error: 'playback-blocked' });
    const html = renderToStaticMarkup(<SliceAudioControls audio={audio} />);
    const text = textOf(html);
    expect(html).toContain('data-audio-enabled="false"');
    expect(html).toContain('slice-audio__feedback--error');
    expect(text).toContain('开启声音');
    expect(text).toContain('声音暂时未能播放，可稍后重新点击“开启声音”。');
    expect(text).toContain('场景：风险收紧');
    expect(audio.playSfx).not.toHaveBeenCalled();
  });

  it('降级预览 available=false：禁用按钮与三通道，明确说明不会播放，不伪造“已开启”', () => {
    const html = renderToStaticMarkup(
      <SliceAudioControls audio={makeAudio({ available: false, enabled: false })} scene="risk-tightening" />,
    );
    const text = textOf(html);
    expect(html).toContain('data-audio-available="false"');
    expect(html).toContain('data-audio-enabled="false"');
    expect(html).toContain('data-slice-action="audio-unavailable"');
    expect(html).not.toContain('data-slice-action="audio-toggle"');
    expect(html).toContain('<fieldset class="slice-audio__mix" disabled="">');
    expect(countOf(html, 'disabled=""')).toBe(4);
    expect(text).toContain('音频未接入');
    expect(text).toContain('音频引擎未接入 · 不会播放');
    expect(text).toContain('本构建未包含音频引擎，所以不会播放声音');
    expect(text).toContain('音频引擎尚未接入当前构建，本预览保持静音。');
    expect(text).not.toContain('声音已开启');
    expect(text).not.toContain('开启声音');
  });

  it('音量显示值做范围保护：越界裁剪、NaN 回退 0，aria-valuetext 与可见百分比一致', () => {
    const html = renderToStaticMarkup(
      <SliceAudioControls
        audio={makeAudio({ volumes: { music: 1.7, ambience: -0.2, sfx: Number.NaN } })}
      />,
    );
    const text = textOf(html);
    const inputOf = (channel: string) =>
      html.match(new RegExp(`<input[^>]*data-audio-channel="${channel}"[^>]*>`))?.[0] ?? '';
    expect(inputOf('music')).toContain('value="1"');
    expect(inputOf('music')).toContain('aria-valuetext="100%"');
    expect(inputOf('ambience')).toContain('value="0"');
    expect(inputOf('ambience')).toContain('aria-valuetext="0%"');
    expect(inputOf('sfx')).toContain('value="0"');
    expect(inputOf('sfx')).toContain('aria-valuetext="0%"');
    expect(text).toContain('100%');
  });
});

describe('SlicePrototype / SliceWorkbench 音频入口挂载（SSR）', () => {
  it('未传 audio：保持原有无音频 DOM，不渲染音频入口', () => {
    const html = renderToStaticMarkup(<SlicePrototype initialShiftKind="night" />);
    expect(html).not.toContain('data-slice-audio');
    expect(html).not.toContain('data-slice-action="audio-toggle"');
  });

  it('注入 audio：音频入口位于 HUD 且在三通道默认静音；夜班急诊初始场景=风险收紧', () => {
    const audio = makeAudio();
    const html = renderToStaticMarkup(<SlicePrototype initialShiftKind="night" audio={audio} />);
    const text = textOf(html);
    expect(countOf(html, 'data-slice-audio="true"')).toBe(1);
    expect(html.indexOf('data-slice-audio="true"')).toBeGreaterThan(html.indexOf('class="slice-stage"'));
    expect(html.indexOf('data-slice-audio="true"')).toBeLessThan(html.indexOf('class="slice-hud__card slice-hud__card--identity"'));
    expect(html).toContain('data-audio-scene="risk-tightening"');
    expect(html).toContain('data-audio-enabled="false"');
    expect(html).toContain('data-slice-action="audio-toggle"');
    expect(text).toContain('音频设置');
    expect(text).toContain('默认静音');
    expect(audio.toggleFromUserGesture).not.toHaveBeenCalled();
    expect(audio.enableFromUserGesture).not.toHaveBeenCalled();
    expect(audio.setScene).not.toHaveBeenCalled();
    expect(audio.playSfx).not.toHaveBeenCalled();
  });

  it('原型场景随夹具/阶段变化：白班心内=白班日常，直接进入复盘=科普复盘，小结=病例收束', () => {
    const day = renderToStaticMarkup(<SlicePrototype initialShiftKind="day" audio={makeAudio()} />);
    expect(day).toContain('data-audio-scene="day-shift"');
    expect(textOf(day)).toContain('场景：白班日常');

    const debrief = renderToStaticMarkup(
      <SlicePrototype initialShiftKind="day" initialPhase="debrief" audio={makeAudio()} />,
    );
    expect(debrief).toContain('data-audio-scene="debrief"');
    expect(textOf(debrief)).toContain('场景：科普复盘');

    const closed = renderToStaticMarkup(
      <SlicePrototype initialShiftKind="night" initialPhase="closed" audio={makeAudio()} />,
    );
    expect(closed).toContain('data-audio-scene="ending"');
    expect(textOf(closed)).toContain('场景：病例收束');
  });

  it('SliceWorkbench 可单独接入：传 audio+audioScene 时渲染入口并采用显式场景；不传时不渲染', () => {
    const fixture = buildSliceFixture('day');
    const base = {
      identity: fixture.identity,
      shift: fixture.shift,
      authorization: fixture.authorization,
      clock: fixture.clock,
      todos: fixture.todos,
    };
    const without = renderToStaticMarkup(
      <SliceWorkbench {...base}>
        <p>主区</p>
      </SliceWorkbench>,
    );
    expect(without).not.toContain('data-slice-audio');

    const withAudio = renderToStaticMarkup(
      <SliceWorkbench {...base} audio={makeAudio({ enabled: true })} audioScene="day-shift">
        <p>主区</p>
      </SliceWorkbench>,
    );
    expect(withAudio).toContain('data-slice-audio="true"');
    expect(withAudio).toContain('data-audio-enabled="true"');
    expect(withAudio).toContain('data-audio-scene="day-shift"');
    expect(withAudio).toContain('aria-pressed="true"');
    expect(textOf(withAudio)).toContain('声音已开启，当前场景：白班日常。');
  });
});
