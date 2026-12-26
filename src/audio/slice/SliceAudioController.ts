import {
  SLICE_AMBIENCE_TRACKS,
  SLICE_AUDIO_STORAGE_KEY,
  SLICE_BGM_TRACKS,
  SLICE_SCENE_PRESETS,
  SLICE_SFX_TRACKS,
  isSliceAudioScene,
  isSliceSfxId,
  resolveSliceAudioUrl,
  type SliceAmbienceId,
  type SliceAudioScene,
  type SliceBgmId,
  type SliceSfxId,
} from './catalog';

export type SliceAudioChannel = 'music' | 'ambience' | 'sfx';

export interface SliceVolumeMap {
  music: number;
  ambience: number;
  sfx: number;
}

/** Linear HTMLMediaElement gain values for a calm first listen. */
export const DEFAULT_SLICE_VOLUMES: Readonly<SliceVolumeMap> = Object.freeze({
  music: 0.6,
  ambience: 0.5,
  sfx: 0.75,
});

/** Brief linear fade used only when a background loop enters. */
export const DEFAULT_FADE_IN_MS = 200;

export const SLICE_AUDIO_CHANNELS: readonly SliceAudioChannel[] = ['music', 'ambience', 'sfx'];

export type SliceAudioErrorCode =
  | 'audio-unavailable'
  | 'playback-blocked'
  | 'playback-failed'
  | 'sfx-playback-failed';

export interface SliceAudioSnapshot {
  /** Master gate. Never persisted: every page load starts silent. */
  readonly enabled: boolean;
  readonly scene: SliceAudioScene;
  readonly volumes: Readonly<SliceVolumeMap>;
  /** Most recent problem; null after a clean start/disable. */
  readonly error: SliceAudioErrorCode | null;
}

/** The small slice of HTMLAudioElement the controller depends on. */
export interface AudioElementLike {
  src: string;
  preload: string;
  loop: boolean;
  volume: number;
  currentTime: number;
  readonly paused: boolean;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: 'ended' | 'error', listener: () => void): void;
  removeEventListener(type: 'ended' | 'error', listener: () => void): void;
}

export type AudioElementFactory = (url: string, usage: 'background' | 'sfx') => AudioElementLike;

export interface SliceAudioStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SliceAudioControllerOptions {
  /** Injectable element factory for tests or a platform-specific audio shim. */
  createElement?: AudioElementFactory;
  /** Omit to use window.localStorage when available; null disables persistence. */
  storage?: SliceAudioStorage | null;
  storageKey?: string;
  /** Vite base URL; '/' in dev, './' for the relative production build. */
  baseUrl?: string;
  /** Background fade-in duration in milliseconds; 0 means immediate. */
  fadeInMs?: number;
  initialScene?: SliceAudioScene;
}

type BackgroundKind = 'music' | 'ambience';

interface BackgroundSlot {
  readonly kind: BackgroundKind;
  readonly file: string;
  readonly el: AudioElementLike;
  gain: number;
  timer: ReturnType<typeof setInterval> | null;
  onEnded: () => void;
  onError: () => void;
}

interface StoredVolumes {
  version: 1;
  volumes: SliceVolumeMap;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function quantizeVolume(value: number): number {
  return Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
}

function errorName(reason: unknown): string {
  if (isRecord(reason) && 'name' in reason && typeof reason.name === 'string') {
    return reason.name;
  }
  return '';
}

function defaultStorage(): SliceAudioStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Browser default. Audio is created lazily on the first play attempt, never
 * at module load or during construction. `play()` is always invoked in the
 * same call stack as enable()/toggle() so the first call has user activation.
 */
export function createHtmlAudioElement(url: string, usage: 'background' | 'sfx'): AudioElementLike {
  if (typeof Audio === 'undefined') {
    throw new Error('HTMLAudioElement is unavailable');
  }
  const element = new Audio();
  element.preload = 'auto';
  element.loop = usage === 'background';
  element.src = url;
  return element;
}

/**
 * Owns slice-01 playback only. It never touches App state, routing, global CSS
 * or prefers-reduced-motion; the host decides which cues to request.
 */
export class SliceAudioController {
  private readonly createElement: AudioElementFactory;
  private readonly storage: SliceAudioStorage | null;
  private readonly storageKey: string;
  private readonly baseUrl: string;
  private readonly fadeInMs: number;
  private readonly listeners = new Set<() => void>();
  private readonly sfxElements = new Map<SliceSfxId, AudioElementLike>();
  private musicSlot: BackgroundSlot | null = null;
  private ambienceSlot: BackgroundSlot | null = null;
  private snapshot: SliceAudioSnapshot;
  private hiddenSuspended = false;
  private visibilityAttached = false;

  constructor(options: SliceAudioControllerOptions = {}) {
    this.createElement = options.createElement ?? createHtmlAudioElement;
    this.storage = options.storage === undefined ? defaultStorage() : options.storage;
    this.storageKey = options.storageKey ?? SLICE_AUDIO_STORAGE_KEY;
    this.baseUrl = options.baseUrl ?? './';
    const requestedFade = options.fadeInMs ?? DEFAULT_FADE_IN_MS;
    this.fadeInMs = Number.isFinite(requestedFade) && requestedFade > 0 ? requestedFade : 0;
    const scene =
      options.initialScene !== undefined && isSliceAudioScene(options.initialScene)
        ? options.initialScene
        : 'day-shift';
    this.snapshot = Object.freeze({
      enabled: false,
      scene,
      volumes: Object.freeze(this.loadStoredVolumes()),
      error: null,
    });
  }

  /** Stable identity for React `useSyncExternalStore`. */
  readonly getSnapshot = (): SliceAudioSnapshot => this.snapshot;

  /** Subscribe to state changes; returns an unsubscribe function. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /**
   * First user gesture entry point. Creates/plays the current scene's loops
   * synchronously before awaiting their promises. Returns whether audio ended
   * up enabled (false for autoplay refusal, unsupported audio, etc.).
   */
  async enable(): Promise<boolean> {
    if (this.snapshot.enabled) {
      if (this.snapshot.error !== null) {
        this.emitState({ error: null });
      }
      return true;
    }

    this.hiddenSuspended = false;
    this.emitState({ enabled: true, error: null });
    this.attachVisibility();

    if (this.isDocumentHidden()) {
      // The tab is not audible right now. Wait for visibility instead of
      // creating media that would immediately play in the background.
      this.hiddenSuspended = true;
      return true;
    }

    const pending = this.startScene(this.snapshot.scene);
    await Promise.all(pending);
    return this.snapshot.enabled;
  }

  /** Hard mute: stops loops and SFX immediately, keeps scene and volumes. */
  disable(): void {
    const shouldPublish = this.snapshot.enabled || this.snapshot.error !== null;
    this.hiddenSuspended = false;
    this.detachVisibility();
    this.stopAllSlots();
    if (shouldPublish) {
      this.emitState({ enabled: false, error: null });
    }
  }

  /** Convenience for an enable/mute button driven by a user gesture. */
  toggle(): boolean {
    if (this.snapshot.enabled) {
      this.disable();
      return false;
    }
    void this.enable();
    return this.snapshot.enabled;
  }

  /** Change presentation scene. No-op for unknown or already-selected scenes. */
  setScene(scene: SliceAudioScene): void {
    if (!isSliceAudioScene(scene) || scene === this.snapshot.scene) {
      return;
    }
    this.emitState({ scene });
    if (this.snapshot.enabled && !this.hiddenSuspended) {
      void this.startScene(scene);
    }
  }

  /**
   * Independent linear gain per channel, clamped to [0, 1] and rounded to
   * 0.01. Non-finite values and unknown channels are ignored. Persists volumes
   * only; muted/enabled state and the current scene are never persisted.
   */
  setVolume(channel: SliceAudioChannel, value: number): void {
    if (!(SLICE_AUDIO_CHANNELS as readonly string[]).includes(channel)) {
      return;
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return;
    }
    const next = quantizeVolume(value);
    if (next === this.snapshot.volumes[channel]) {
      return;
    }
    const volumes: SliceVolumeMap = { ...this.snapshot.volumes, [channel]: next };
    this.emitState({ volumes });
    this.applyVolumes();
    this.persistVolumes();
  }

  /**
   * Fire a short SFX. Returns whether playback was requested; the request is
   * refused while disabled, while the tab is hidden, at sfx volume 0, or for
   * an unknown cue id. No SFX is ever created before the first play request.
   */
  playSfx(sfxId: SliceSfxId): boolean {
    if (!isSliceSfxId(sfxId) || !this.snapshot.enabled || this.hiddenSuspended) {
      return false;
    }
    if (this.isDocumentHidden() || this.snapshot.volumes.sfx <= 0) {
      return false;
    }

    let el = this.sfxElements.get(sfxId);
    if (!el) {
      let created: AudioElementLike;
      try {
        created = this.createElement(
          resolveSliceAudioUrl(SLICE_SFX_TRACKS[sfxId].file, this.baseUrl),
          'sfx',
        );
      } catch {
        this.emitState({ error: 'audio-unavailable' });
        return false;
      }
      try {
        created.preload = 'auto';
        created.loop = false;
      } catch {
        // Property assignment is best-effort for non-browser shims.
      }
      el = created;
      this.sfxElements.set(sfxId, el);
    }

    el.loop = false;
    el.volume = this.snapshot.volumes.sfx;
    try {
      el.currentTime = 0;
    } catch {
      // Some platforms disallow seeking before metadata is loaded.
    }

    const raw = this.playElement(el);
    void raw.catch((reason: unknown) => {
      if (!this.snapshot.enabled) {
        return;
      }
      this.emitState({
        error: errorName(reason) === 'NotAllowedError' ? 'playback-blocked' : 'sfx-playback-failed',
      });
    });
    return true;
  }

  /** Release listeners and media. Useful for tests/HMR hosts; never auto-called. */
  dispose(): void {
    this.disable();
    this.listeners.clear();
    this.sfxElements.clear();
  }

  // ---------------------------------------------------------------------------
  // Internals

  private emitState(
    patch: Partial<Pick<SliceAudioSnapshot, 'enabled' | 'scene' | 'volumes' | 'error'>>,
  ): void {
    const next: SliceAudioSnapshot = {
      enabled: patch.enabled ?? this.snapshot.enabled,
      scene: patch.scene ?? this.snapshot.scene,
      volumes: patch.volumes ? Object.freeze({ ...patch.volumes }) : this.snapshot.volumes,
      error: patch.error !== undefined ? patch.error : this.snapshot.error,
    };
    this.snapshot = Object.freeze(next);
    for (const listener of [...this.listeners]) {
      listener();
    }
  }

  private loadStoredVolumes(): SliceVolumeMap {
    const fallback: SliceVolumeMap = { ...DEFAULT_SLICE_VOLUMES };
    if (!this.storage) {
      return fallback;
    }
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) {
        return fallback;
      }
      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.volumes)) {
        return fallback;
      }
      for (const channel of SLICE_AUDIO_CHANNELS) {
        const value = parsed.volumes[channel];
        if (typeof value === 'number' && Number.isFinite(value)) {
          fallback[channel] = quantizeVolume(value);
        }
      }
      return fallback;
    } catch {
      return { ...DEFAULT_SLICE_VOLUMES };
    }
  }

  private persistVolumes(): void {
    if (!this.storage) {
      return;
    }
    try {
      const payload: StoredVolumes = {
        version: 1,
        volumes: { ...this.snapshot.volumes },
      };
      this.storage.setItem(this.storageKey, JSON.stringify(payload));
    } catch {
      // Private mode / quota errors must never break playback.
    }
  }

  private applyVolumes(): void {
    for (const kind of ['music', 'ambience'] as const) {
      const slot = this.getBackground(kind);
      if (slot) {
        this.applyGain(slot);
      }
    }
    for (const el of this.sfxElements.values()) {
      try {
        el.volume = this.snapshot.volumes.sfx;
      } catch {
        // Ignore read-only shims.
      }
    }
  }

  private playElement(el: AudioElementLike): Promise<void> {
    try {
      const result = el.play();
      return result && typeof result.then === 'function' ? result : Promise.resolve();
    } catch (reason) {
      return Promise.reject(reason);
    }
  }

  private getBackground(kind: BackgroundKind): BackgroundSlot | null {
    return kind === 'music' ? this.musicSlot : this.ambienceSlot;
  }

  private setBackground(kind: BackgroundKind, slot: BackgroundSlot | null): void {
    if (kind === 'music') {
      this.musicSlot = slot;
    } else {
      this.ambienceSlot = slot;
    }
  }

  private startScene(scene: SliceAudioScene): Promise<void>[] {
    const preset = SLICE_SCENE_PRESETS[scene];
    const pending: Promise<void>[] = [];

    const music = this.ensureBackground(
      'music',
      preset.music !== null ? (SLICE_BGM_TRACKS[preset.music as SliceBgmId]?.file ?? null) : null,
    );
    if (music) {
      pending.push(music);
    }

    const ambience = this.ensureBackground(
      'ambience',
      preset.ambience !== null
        ? (SLICE_AMBIENCE_TRACKS[preset.ambience as SliceAmbienceId]?.file ?? null)
        : null,
    );
    if (ambience) {
      pending.push(ambience);
    }
    return pending;
  }

  /**
   * Reuse a still-selected track across scene changes (review-warmth for
   * debrief -> ending -> night-quiet), otherwise pause the old and start anew.
   */
  private ensureBackground(kind: BackgroundKind, file: string | null): Promise<void> | null {
    if (!this.snapshot.enabled || this.hiddenSuspended) {
      return null;
    }
    const current = this.getBackground(kind);
    if (file === null) {
      if (current) {
        this.stopBackground(kind);
      }
      return null;
    }
    if (current && current.file === file) {
      if (!current.el.paused) {
        return null;
      }
      this.startFadeIn(current);
      const raw = this.playElement(current.el);
      return raw.catch((reason: unknown) => {
        this.handleBackgroundFailure(current, reason);
      });
    }
    if (current) {
      this.stopBackground(kind);
    }
    return this.startBackground(kind, file);
  }

  private startBackground(kind: BackgroundKind, file: string): Promise<void> | null {
    const url = resolveSliceAudioUrl(file, this.baseUrl);
    let el: AudioElementLike;
    try {
      el = this.createElement(url, 'background');
    } catch {
      this.failEnabled('audio-unavailable');
      return null;
    }

    const slot: BackgroundSlot = {
      kind,
      file,
      el,
      gain: 0,
      timer: null,
      onEnded: () => undefined,
      onError: () => undefined,
    };

    try {
      el.preload = 'auto';
      el.loop = true;
      el.volume = 0;
    } catch {
      this.failEnabled('audio-unavailable');
      return null;
    }
    try {
      el.currentTime = 0;
    } catch {
      // Seeking before metadata is optional for the loop start.
    }

    slot.onEnded = (): void => {
      if (this.getBackground(kind) !== slot || !this.snapshot.enabled || this.hiddenSuspended) {
        return;
      }
      try {
        el.currentTime = 0;
      } catch {
        // Fallback loop still calls play() on the same element.
      }
      this.startFadeIn(slot);
      const raw = this.playElement(el);
      void raw.catch((reason: unknown) => {
        this.handleBackgroundFailure(slot, reason);
      });
    };
    slot.onError = (): void => {
      if (this.getBackground(kind) !== slot) {
        return;
      }
      this.handleBackgroundFailure(slot, { name: 'NotSupportedError' });
    };

    el.addEventListener('ended', slot.onEnded);
    el.addEventListener('error', slot.onError);
    this.setBackground(kind, slot);
    this.startFadeIn(slot);

    const raw = this.playElement(el);
    return raw.catch((reason: unknown) => {
      this.handleBackgroundFailure(slot, reason);
    });
  }

  private stopBackground(kind: BackgroundKind): void {
    const slot = this.getBackground(kind);
    if (!slot) {
      return;
    }
    if (slot.timer !== null) {
      clearInterval(slot.timer);
      slot.timer = null;
    }
    try {
      slot.el.removeEventListener('ended', slot.onEnded);
      slot.el.removeEventListener('error', slot.onError);
    } catch {
      // Ignore broken shims while still pausing below.
    }
    try {
      slot.el.pause();
    } catch {
      // Best-effort pause; the slot is dropped either way.
    }
    try {
      slot.el.loop = false;
    } catch {
      // Ignore read-only shims.
    }
    this.setBackground(kind, null);
  }

  private stopAllSlots(): void {
    this.stopBackground('music');
    this.stopBackground('ambience');
    for (const el of this.sfxElements.values()) {
      try {
        el.pause();
      } catch {
        // Best-effort pause; no SFX is currently playing.
      }
      try {
        el.currentTime = 0;
      } catch {
        // Ignore seeking restrictions on test/platform shims.
      }
    }
  }

  private startFadeIn(slot: BackgroundSlot): void {
    if (slot.timer !== null) {
      clearInterval(slot.timer);
      slot.timer = null;
    }
    if (this.fadeInMs <= 0) {
      slot.gain = 1;
      this.applyGain(slot);
      return;
    }

    slot.gain = 0;
    this.applyGain(slot);
    const startedAt = Date.now();
    const duration = this.fadeInMs;
    const period = Math.max(4, Math.min(20, Math.floor(duration / 10)));
    slot.timer = setInterval(() => {
      if (this.getBackground(slot.kind) !== slot) {
        if (slot.timer !== null) {
          clearInterval(slot.timer);
          slot.timer = null;
        }
        return;
      }
      const progress = Math.min(1, Math.max(0, (Date.now() - startedAt) / duration));
      slot.gain = progress;
      this.applyGain(slot);
      if (progress >= 1 && slot.timer !== null) {
        clearInterval(slot.timer);
        slot.timer = null;
      }
    }, period);
  }

  private applyGain(slot: BackgroundSlot): void {
    const target = this.snapshot.volumes[slot.kind] * slot.gain;
    try {
      slot.el.volume = Math.min(1, Math.max(0, target));
    } catch {
      // Ignore read-only shims.
    }
  }

  private handleBackgroundFailure(slot: BackgroundSlot, reason: unknown): void {
    if (this.getBackground(slot.kind) !== slot || !this.snapshot.enabled) {
      return;
    }
    const code: SliceAudioErrorCode =
      errorName(reason) === 'NotAllowedError' ? 'playback-blocked' : 'playback-failed';
    this.failEnabled(code);
  }

  private failEnabled(code: SliceAudioErrorCode): void {
    this.hiddenSuspended = false;
    this.detachVisibility();
    this.stopAllSlots();
    if (this.snapshot.enabled || this.snapshot.error !== code) {
      this.emitState({ enabled: false, error: code });
    }
  }

  private isDocumentHidden(): boolean {
    return typeof document !== 'undefined' && document.visibilityState === 'hidden';
  }

  private attachVisibility(): void {
    if (this.visibilityAttached || typeof document === 'undefined') {
      return;
    }
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.visibilityAttached = true;
  }

  private detachVisibility(): void {
    if (!this.visibilityAttached || typeof document === 'undefined') {
      return;
    }
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.visibilityAttached = false;
  }

  /**
   * A hidden tab pauses everything without forgetting that the player opted
   * in. On return, replay the latest scene with the normal fade-in; turn it
   * off first if the player disabled audio while hidden.
   */
  private readonly onVisibilityChange = (): void => {
    if (!this.snapshot.enabled) {
      return;
    }
    if (this.isDocumentHidden()) {
      if (!this.hiddenSuspended) {
        this.hiddenSuspended = true;
        this.stopAllSlots();
      }
      return;
    }
    if (this.hiddenSuspended) {
      this.hiddenSuspended = false;
      void this.startScene(this.snapshot.scene);
    }
  };
}
