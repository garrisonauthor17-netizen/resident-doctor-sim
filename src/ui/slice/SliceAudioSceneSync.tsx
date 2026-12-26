import { useEffect, useRef } from 'react';
import type { SliceAudioBinding, SliceAudioScene } from './audioContract';

export interface SliceAudioSceneSyncProps {
  audio?: SliceAudioBinding | null;
  scene: SliceAudioScene;
}

/**
 * 仅同步音频场景（不创建媒体、不开启声音）。真实 controller 的 setScene 对相同场景是 no-op；
 * 默认静音时只更新场景记录，待用户首次点击开启后播放当前场景。
 */
export function SliceAudioSceneSync({ audio, scene }: SliceAudioSceneSyncProps) {
  const setSceneRef = useRef<SliceAudioBinding['setScene'] | undefined>(audio?.setScene);
  setSceneRef.current = audio?.setScene;
  const controller = audio?.controller;

  useEffect(() => {
    setSceneRef.current?.(scene);
  }, [scene, controller]);

  return null;
}
