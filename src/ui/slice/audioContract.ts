import type {
  SliceAuthorizationState,
  SliceCaseOptionKind,
  SlicePrototypePhase,
  SliceShiftContext,
} from './types';

/**
 * 切片 UI 与音频模块之间的结构契约（仅类型/常量，不加载任何音频实现）。
 * 字段与 resident-audio-dev 的 SliceAudioReactBindings / catalog 保持一致；
 * 架构层可直接把真实 useSliceAudio() 返回值传给 audio prop。
 */

export const SLICE_AUDIO_CHANNELS = ['music', 'ambience', 'sfx'] as const;
export type SliceAudioChannel = (typeof SLICE_AUDIO_CHANNELS)[number];

export type SliceAudioScene = 'day-shift' | 'risk-tightening' | 'debrief' | 'ending' | 'night-quiet';

/** 与音频 catalog 的 SLICE_SFX_IDS 同序的 16 个提示音键。 */
export const SLICE_SFX_IDS = [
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
] as const;

export type SliceSfxId = (typeof SLICE_SFX_IDS)[number];

/** 初听音量与音频模块 DEFAULT_SLICE_VOLUMES 一致；实际值始终以注入的绑定为准。 */
export const SLICE_DEFAULT_VOLUMES: Readonly<Record<SliceAudioChannel, number>> = Object.freeze({
  music: 0.6,
  ambience: 0.5,
  sfx: 0.75,
});

export const SLICE_AUDIO_CHANNEL_LABELS: Readonly<Record<SliceAudioChannel, string>> = Object.freeze({
  music: '音乐',
  ambience: '环境声',
  sfx: '提示音',
});

export const SLICE_AUDIO_SCENE_LABELS: Readonly<Record<SliceAudioScene, string>> = Object.freeze({
  'day-shift': '白班日常',
  'risk-tightening': '风险收紧',
  debrief: '科普复盘',
  ending: '病例收束',
  'night-quiet': '夜间静息',
});

/**
 * UI 需要的音频绑定形状。真实 useSliceAudio() 的返回对象可直接赋值；
 * available 省略视为 true（真实音频引擎），降级预览显式传 false。
 */
export interface SliceAudioBinding {
  readonly enabled: boolean;
  readonly scene: SliceAudioScene;
  readonly volumes: Readonly<Record<SliceAudioChannel, number>>;
  readonly error: string | null;
  readonly available?: boolean;
  readonly controller?: unknown;
  /** 仅由 onClick/指针手势同步调用；组件绝不在 effect 中调用。 */
  enableFromUserGesture: () => void;
  disable: () => void;
  toggleFromUserGesture: () => boolean;
  setScene: (scene: SliceAudioScene) => void;
  setVolume: (channel: SliceAudioChannel, value: number) => void;
  playSfx: (sfxId: SliceSfxId) => boolean;
}

export function clampSliceVolume(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
}

export interface SliceAudioSceneInput {
  phase: SlicePrototypePhase;
  shift: Pick<SliceShiftContext, 'shiftKind' | 'isAnchorDepartment'>;
  authorization: Pick<SliceAuthorizationState, 'scope'>;
}

/**
 * 纯展示规则：把当前 UI 阶段/班次/授权映射到音频场景。
 * 不读取引擎、不作临床判断；仅决定背景音乐与环境层的呈现。
 */
export function deriveSliceAudioScene({ phase, shift, authorization }: SliceAudioSceneInput): SliceAudioScene {
  if (phase === 'debrief') return 'debrief';
  if (phase === 'closed') return 'ending';
  if (authorization.scope !== 'in-scope') return 'risk-tightening';
  if (shift.shiftKind === 'day') return 'day-shift';
  if (shift.shiftKind === 'night') return shift.isAnchorDepartment ? 'risk-tightening' : 'night-quiet';
  if (shift.shiftKind === 'handover') return 'debrief';
  return 'night-quiet';
}

/**
 * UI 语义事件 → 音频 SFX 键的完整映射。
 * ui.* 是给架构层的通用入口（按钮/确认/检查/请示/交接/复盘等）；
 * 其余事件由切片原型内部在明确的用户动作后触发，绝不由渲染或自动播放触发。
 */
export const SLICE_SFX_BY_EVENT = {
  'option.first-line': 'confirm',
  'option.escalation': 'consult-request',
  'option.consult': 'consult-request',
  'option.todo': 'notice',
  'option.reassess': 'check-result',
  'option.other': 'confirm',
  'encounter.finish': 'review-enter',
  'debrief.skip': 'review-complete',
  'debrief.collapse': 'cancel',
  'debrief.reopen': 'review-enter',
  'debrief.field-toggle': 'page-turn',
  'debrief.intro-dismiss': 'notice',
  'prototype.restart': 'cancel',
  'ui.select': 'select',
  'ui.confirm': 'confirm',
  'ui.cancel': 'cancel',
  'ui.notice': 'notice',
  'ui.page-turn': 'page-turn',
  'ui.time-advance': 'time-advance',
  'ui.check-result': 'check-result',
  'ui.consult-request': 'consult-request',
  'ui.receipt-ack': 'receipt-ack',
  'ui.handover-complete': 'handover-complete',
  'ui.clue-noticed': 'clue-noticed',
  'ui.reassess-reminder': 'reassess-reminder',
  'ui.unavailable': 'unavailable',
  'ui.time-window': 'time-window',
  'ui.review-enter': 'review-enter',
  'ui.review-complete': 'review-complete',
} as const satisfies Record<string, SliceSfxId>;

export type SliceUiAudioEvent = keyof typeof SLICE_SFX_BY_EVENT;

/** 病例选项类别 → 选择确认后的提示音事件。 */
export const SLICE_OPTION_AUDIO_EVENT = {
  'first-line': 'option.first-line',
  escalation: 'option.escalation',
  consult: 'option.consult',
  todo: 'option.todo',
  reassess: 'option.reassess',
  other: 'option.other',
} as const satisfies Record<SliceCaseOptionKind, SliceUiAudioEvent>;
