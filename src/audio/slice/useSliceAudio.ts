import { useSyncExternalStore } from 'react';
import type {
  SliceAudioChannel,
  SliceAudioController,
} from './SliceAudioController';
import type { SliceAudioScene, SliceSfxId } from './catalog';
import { getSliceAudioController } from './defaultController';

export type SliceAudioReactBindings = {
  enabled: boolean;
  scene: SliceAudioScene;
  volumes: Readonly<Record<SliceAudioChannel, number>>;
  error: string | null;
  controller: SliceAudioController;
  /** Call directly from onClick/onPointerUp; never from useEffect/onLoad. */
  enableFromUserGesture: () => void;
  disable: () => void;
  toggleFromUserGesture: () => boolean;
  setScene: (scene: SliceAudioScene) => void;
  setVolume: (channel: SliceAudioChannel, value: number) => void;
  playSfx: (sfxId: SliceSfxId) => boolean;
};

/**
 * Minimal React adapter for UI Worker integration. No provider/context, CSS,
 * global side effects or motion logic. Pass a controller in tests/storybook;
 * the default resolves the lazy browser singleton.
 */
export function useSliceAudio(controller: SliceAudioController = getSliceAudioController()): SliceAudioReactBindings {
  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );

  return {
    enabled: snapshot.enabled,
    scene: snapshot.scene,
    volumes: snapshot.volumes,
    error: snapshot.error,
    controller,
    enableFromUserGesture: () => {
      void controller.enable();
    },
    disable: () => {
      controller.disable();
    },
    toggleFromUserGesture: () => controller.toggle(),
    setScene: (scene) => controller.setScene(scene),
    setVolume: (channel, value) => controller.setVolume(channel, value),
    playSfx: (sfxId) => controller.playSfx(sfxId),
  };
}
