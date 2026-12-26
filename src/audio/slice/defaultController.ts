import { SliceAudioController } from './SliceAudioController';

let sharedController: SliceAudioController | null = null;

/**
 * Lazy browser singleton for the host app. Construction reads only stored
 * volumes and creates no media; nothing plays until the host calls
 * `enableFromUserGesture()` (or `toggleFromUserGesture()`) in a click handler.
 */
export function getSliceAudioController(): SliceAudioController {
  if (!sharedController) {
    sharedController = new SliceAudioController({ baseUrl: import.meta.env.BASE_URL });
  }
  return sharedController;
}
