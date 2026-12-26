import { useRef } from 'react';
import {
  SLICE_SFX_BY_EVENT,
  type SliceAudioBinding,
  type SliceUiAudioEvent,
} from './audioContract';

export type SliceSfxPlayer = (event: SliceUiAudioEvent) => boolean;

export interface SliceSfxPlayerOptions {
  /** 测试可注入的单调时钟；默认 Date.now。 */
  now?: () => number;
  /** 同一事件的最短重触发间隔（毫秒），避免双击/重复派发；默认 80。 */
  dedupeWindowMs?: number;
}

type SfxSource = Pick<SliceAudioBinding, 'enabled' | 'playSfx'>;

/**
 * 安全的事件 → playSfx 派发器：
 * - 未注入音频绑定或未开启（默认静音）时不调用 playSfx；
 * - 只有 playSfx 真正受理后才记录去重窗口；
 * - 相同事件在窗口内重复触发会被忽略，不同事件不受影响。
 */
export function createSliceSfxPlayer(
  getAudio: () => SfxSource | null | undefined,
  options: SliceSfxPlayerOptions = {},
): SliceSfxPlayer {
  const now = options.now ?? (() => Date.now());
  const windowMs = options.dedupeWindowMs ?? 80;
  let lastEvent: SliceUiAudioEvent | null = null;
  let lastAt = Number.NEGATIVE_INFINITY;

  return (event) => {
    const audio = getAudio();
    if (!audio || !audio.enabled) return false;
    const at = now();
    const elapsed = at - lastAt;
    if (lastEvent === event && elapsed >= 0 && elapsed < windowMs) return false;
    const played = audio.playSfx(SLICE_SFX_BY_EVENT[event]);
    if (played) {
      lastEvent = event;
      lastAt = at;
    }
    return played;
  };
}

/**
 * 返回在组件生命周期内稳定的 playSfx(event) 函数，总是读取最新的 audio 绑定。
 * 该函数只能在用户动作回调中调用，不可在渲染/effect 中调用。
 */
export function useSliceSfx(audio: SliceAudioBinding | null | undefined): SliceSfxPlayer {
  const audioRef = useRef<SliceAudioBinding | null | undefined>(audio);
  audioRef.current = audio;
  const playerRef = useRef<SliceSfxPlayer | null>(null);
  if (playerRef.current === null) {
    playerRef.current = createSliceSfxPlayer(() => audioRef.current);
  }
  return playerRef.current;
}
