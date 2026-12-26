/**
 * Slice-01 audio catalog — the single source of truth shared with the files
 * listed in docs/audio/slice01-manifest.json. Pure data + path helpers; no
 * side effects and no dependency on React or the DOM.
 */

export const SLICE_AUDIO_PACK_PATH = 'audio/slice-01';
export const SLICE_AUDIO_STORAGE_KEY = 'resident-doctor.audio.slice01.v1';

export interface SliceAudioAsset {
  readonly file: string;
  readonly durationMs: number;
  readonly title: string;
}

export const SLICE_BGM_TRACKS = {
  'day-shift': {
    file: 'bgm/bgm-day-shift.ogg',
    durationMs: 108000,
    title: '白班·日常底色',
  },
  'risk-tightening': {
    file: 'bgm/bgm-risk-tightening.ogg',
    durationMs: 60000,
    title: '风险收紧',
  },
  'review-warmth': {
    file: 'bgm/bgm-review-warmth.ogg',
    durationMs: 80000,
    title: '复盘·余温',
  },
} as const satisfies Record<string, SliceAudioAsset>;

export const SLICE_AMBIENCE_TRACKS = {
  'day-clinic-roomtone': {
    file: 'ambience/amb-day-clinic-roomtone.ogg',
    durationMs: 40000,
    title: '白班诊室底噪',
  },
  'waiting-time-bed': {
    file: 'ambience/amb-waiting-time-bed.ogg',
    durationMs: 24000,
    title: '等待/时间层',
  },
} as const satisfies Record<string, SliceAudioAsset>;

/** Ordered SFX-01…SFX-16, exactly matching the manifest. */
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

export const SLICE_SFX_TRACKS = {
  'select': { id: 'SFX-01', file: 'sfx/sfx-01-select.wav', durationMs: 60, title: '选择/聚焦' },
  'confirm': { id: 'SFX-02', file: 'sfx/sfx-02-confirm.wav', durationMs: 220, title: '确认/提交' },
  'cancel': { id: 'SFX-03', file: 'sfx/sfx-03-cancel.wav', durationMs: 150, title: '取消/返回' },
  'notice': { id: 'SFX-04', file: 'sfx/sfx-04-neutral-notice.wav', durationMs: 260, title: '中性提示' },
  'page-turn': { id: 'SFX-05', file: 'sfx/sfx-05-page-turn.wav', durationMs: 300, title: '翻页/纸卡' },
  'time-advance': { id: 'SFX-06', file: 'sfx/sfx-06-time-advance.wav', durationMs: 150, title: '时间推进' },
  'check-result': { id: 'SFX-07', file: 'sfx/sfx-07-check-result.wav', durationMs: 380, title: '检查/结果回报' },
  'consult-request': { id: 'SFX-08', file: 'sfx/sfx-08-consult-request.wav', durationMs: 360, title: '发起会诊/求助' },
  'receipt-ack': { id: 'SFX-09', file: 'sfx/sfx-09-receipt-ack.wav', durationMs: 200, title: '接收确认回执' },
  'handover-complete': { id: 'SFX-10', file: 'sfx/sfx-10-handover-complete.wav', durationMs: 480, title: '交接完成/归档' },
  'clue-noticed': { id: 'SFX-11', file: 'sfx/sfx-11-clue-noticed.wav', durationMs: 420, title: '线索被注意' },
  'reassess-reminder': { id: 'SFX-12', file: 'sfx/sfx-12-reassess-reminder.wav', durationMs: 480, title: '需复评提示' },
  'unavailable': { id: 'SFX-13', file: 'sfx/sfx-13-unavailable.wav', durationMs: 200, title: '当前不可用' },
  'time-window': { id: 'SFX-14', file: 'sfx/sfx-14-critical-time-window.wav', durationMs: 620, title: '危急升级/时间窗告急' },
  'review-enter': { id: 'SFX-15', file: 'sfx/sfx-15-review-enter.wav', durationMs: 420, title: '科普/复盘进入' },
  'review-complete': { id: 'SFX-16', file: 'sfx/sfx-16-review-complete.wav', durationMs: 760, title: '完成/收束' },
} as const satisfies Record<(typeof SLICE_SFX_IDS)[number], SliceAudioAsset & { readonly id: string }>;

export type SliceBgmId = keyof typeof SLICE_BGM_TRACKS;
export type SliceAmbienceId = keyof typeof SLICE_AMBIENCE_TRACKS;
export type SliceSfxId = (typeof SLICE_SFX_IDS)[number];

/**
 * Scene presets consumed by the controller. These names describe presentation
 * states only; they carry no clinical or narrative logic.
 */
export type SliceAudioScene =
  | 'day-shift'
  | 'risk-tightening'
  | 'debrief'
  | 'ending'
  | 'night-quiet';

export interface SliceScenePreset {
  readonly music: SliceBgmId;
  readonly ambience: SliceAmbienceId | null;
}

export const SLICE_SCENE_PRESETS = {
  'day-shift': { music: 'day-shift', ambience: 'day-clinic-roomtone' },
  'risk-tightening': { music: 'risk-tightening', ambience: 'waiting-time-bed' },
  'debrief': { music: 'review-warmth', ambience: null },
  'ending': { music: 'review-warmth', ambience: null },
  'night-quiet': { music: 'review-warmth', ambience: null },
} as const satisfies Record<SliceAudioScene, SliceScenePreset>;

export const SLICE_AUDIO_SCENES: readonly SliceAudioScene[] = [
  'day-shift',
  'risk-tightening',
  'debrief',
  'ending',
  'night-quiet',
];

export function isSliceAudioScene(value: unknown): value is SliceAudioScene {
  return typeof value === 'string' && (SLICE_AUDIO_SCENES as readonly string[]).includes(value);
}

export function isSliceSfxId(value: unknown): value is SliceSfxId {
  return typeof value === 'string' && (SLICE_SFX_IDS as readonly string[]).includes(value);
}

/**
 * Resolve a pack-relative audio path beneath the Vite base URL. Handles both
 * `'/'` (dev) and `'./'` (relative production build for GitHub Pages).
 */
export function resolveSliceAudioUrl(relativePath: string, baseUrl: string = './'): string {
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const cleanPath = relativePath.replace(/^\/+/, '');
  return `${cleanBase}${SLICE_AUDIO_PACK_PATH}/${cleanPath}`;
}
