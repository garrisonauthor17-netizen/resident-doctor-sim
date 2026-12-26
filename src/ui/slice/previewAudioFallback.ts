import { useRef, useState } from 'react';
import {
  SLICE_DEFAULT_VOLUMES,
  clampSliceVolume,
  type SliceAudioBinding,
  type SliceAudioChannel,
  type SliceAudioScene,
} from './audioContract';

/**
 * 仅用于未合并音频模块的独立 UI 预览构建的降级绑定：
 * 界面诚实显示“音频未接入”，永不开启、不会创建/播放任何媒体；
 * 音量仅保存在本次预览内存里，供样式与布局演示。
 */
export function useSliceAudio(): SliceAudioBinding {
  const [volumes, setVolumes] = useState<Record<SliceAudioChannel, number>>(() => ({ ...SLICE_DEFAULT_VOLUMES }));
  const volumesRef = useRef(volumes);
  volumesRef.current = volumes;

  return {
    enabled: false,
    scene: 'night-quiet',
    volumes,
    error: null,
    available: false,
    enableFromUserGesture: () => undefined,
    disable: () => undefined,
    toggleFromUserGesture: () => false,
    setScene: (_scene: SliceAudioScene) => undefined,
    setVolume: (channel, value) => {
      setVolumes((previous) => ({
        ...previous,
        [channel]: clampSliceVolume(value),
      }));
    },
    playSfx: () => false,
  };
}
