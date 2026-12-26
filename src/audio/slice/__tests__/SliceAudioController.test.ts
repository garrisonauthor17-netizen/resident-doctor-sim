import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SLICE_AUDIO_STORAGE_KEY,
  SLICE_SFX_IDS,
  SLICE_SFX_TRACKS,
  resolveSliceAudioUrl,
  type SliceAudioScene,
  type SliceSfxId,
} from '../catalog';
import {
  DEFAULT_SLICE_VOLUMES,
  SliceAudioController,
  type AudioElementLike,
  type SliceAudioChannel,
  type SliceAudioErrorCode,
  type SliceAudioStorage,
  type SliceVolumeMap,
} from '../SliceAudioController';

type Listener = () => void;
type Usage = 'background' | 'sfx';

class FakeAudioElement implements AudioElementLike {
  src: string;
  preload = 'metadata';
  loop = false;
  volume = 1;
  currentTime = 0;
  paused = true;
  playCalls = 0;
  pauseCalls = 0;
  private readonly listeners: Record<'ended' | 'error', Set<Listener>> = {
    ended: new Set<Listener>(),
    error: new Set<Listener>(),
  };
  private readonly playQueue: Array<() => Promise<void>> = [];

  constructor(url: string) {
    this.src = url;
  }

  queuePlay(behavior: () => Promise<void>): void {
    this.playQueue.push(behavior);
  }

  play(): Promise<void> {
    this.playCalls += 1;
    const queued = this.playQueue.shift();
    if (queued) {
      return queued();
    }
    this.paused = false;
    return Promise.resolve();
  }

  pause(): void {
    this.pauseCalls += 1;
    this.paused = true;
  }

  addEventListener(type: 'ended' | 'error', listener: Listener): void {
    this.listeners[type].add(listener);
  }

  removeEventListener(type: 'ended' | 'error', listener: Listener): void {
    this.listeners[type].delete(listener);
  }

  emit(type: 'ended' | 'error'): void {
    for (const listener of [...this.listeners[type]]) {
      listener();
    }
  }

  listenerCount(type: 'ended' | 'error'): number {
    return this.listeners[type].size;
  }
}

class MemoryStorage implements SliceAudioStorage {
  readonly values = new Map<string, string>();
  writes = 0;

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.writes += 1;
    this.values.set(key, value);
  }
}

class FakeDocument {
  visibilityState: 'visible' | 'hidden' = 'visible';
  private readonly listeners = new Set<Listener>();

  addEventListener(type: string, listener: Listener): void {
    if (type === 'visibilitychange') {
      this.listeners.add(listener);
    }
  }

  removeEventListener(type: string, listener: Listener): void {
    if (type === 'visibilitychange') {
      this.listeners.delete(listener);
    }
  }

  setVisibility(state: 'visible' | 'hidden'): void {
    this.visibilityState = state;
    for (const listener of [...this.listeners]) {
      listener();
    }
  }

  listenerCount(): number {
    return this.listeners.size;
  }
}

interface CreatedAudio {
  readonly url: string;
  readonly usage: Usage;
  readonly el: FakeAudioElement;
}

interface HarnessOptions {
  storage?: SliceAudioStorage | null;
  fadeInMs?: number;
  baseUrl?: string;
  initialScene?: SliceAudioScene;
  failCreate?: (url: string, usage: Usage, index: number) => boolean;
  onCreated?: (record: CreatedAudio, index: number) => void;
}

function harness(options: HarnessOptions = {}) {
  const created: CreatedAudio[] = [];
  const storage = options.storage !== undefined ? options.storage : new MemoryStorage();
  const controller = new SliceAudioController({
    createElement: (url, usage) => {
      const index = created.length;
      if (options.failCreate?.(url, usage, index)) {
        throw new Error('audio factory unavailable');
      }
      const el = new FakeAudioElement(url);
      const record: CreatedAudio = { url, usage, el };
      created.push(record);
      options.onCreated?.(record, index);
      return el;
    },
    storage,
    baseUrl: options.baseUrl ?? '/app/',
    fadeInMs: options.fadeInMs ?? 0,
    ...(options.initialScene ? { initialScene: options.initialScene } : {}),
  });
  return { controller, created, storage };
}

function namedError(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

function background(created: CreatedAudio[]): CreatedAudio[] {
  return created.filter((item) => item.usage === 'background');
}

function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) {
    throw new Error(`Missing fixture item at index ${index}`);
  }
  return item;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('slice-01 catalog and URL resolution', () => {
  it('exposes exactly 16 ordered one-shot cues and joins base URLs safely', () => {
    expect(SLICE_SFX_IDS).toHaveLength(16);
    expect(SLICE_SFX_IDS[0]).toBe('select');
    expect(SLICE_SFX_IDS[15]).toBe('review-complete');
    expect(SLICE_SFX_TRACKS.confirm.file).toBe('sfx/sfx-02-confirm.wav');
    expect(resolveSliceAudioUrl('bgm/bgm-day-shift.ogg', '/repo/')).toBe(
      '/repo/audio/slice-01/bgm/bgm-day-shift.ogg',
    );
    expect(resolveSliceAudioUrl('/sfx/sfx-01-select.wav', './')).toBe(
      './audio/slice-01/sfx/sfx-01-select.wav',
    );
    expect(resolveSliceAudioUrl('sfx/sfx-01-select.wav', '/subpath')).toBe(
      '/subpath/audio/slice-01/sfx/sfx-01-select.wav',
    );
  });
});

describe('SliceAudioController — default-silent and first gesture', () => {
  it('starts disabled with frozen defaults and creates no media until enabled', () => {
    const { controller, created } = harness();
    const snapshot = controller.getSnapshot();

    expect(snapshot).toEqual({
      enabled: false,
      scene: 'day-shift',
      volumes: { music: 0.6, ambience: 0.5, sfx: 0.75 },
      error: null,
    });
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.volumes)).toBe(true);
    expect(created).toHaveLength(0);
    expect(controller.playSfx('confirm')).toBe(false);
    expect(created).toHaveLength(0);
    expect(controller.getSnapshot()).toBe(snapshot);
  });

  it('creates only the two day-shift loops on enable, both native-looping at target gains', async () => {
    const { controller, created } = harness({ baseUrl: '/resident/' });

    await expect(controller.enable()).resolves.toBe(true);
    const snapshot = controller.getSnapshot();
    expect(snapshot.enabled).toBe(true);
    expect(snapshot.error).toBeNull();
    expect(created.map((item) => [item.usage, item.url])).toEqual([
      ['background', '/resident/audio/slice-01/bgm/bgm-day-shift.ogg'],
      ['background', '/resident/audio/slice-01/ambience/amb-day-clinic-roomtone.ogg'],
    ]);

    const music = at(created, 0);
    const ambience = at(created, 1);
    expect(music.el.loop).toBe(true);
    expect(ambience.el.loop).toBe(true);
    expect(music.el.preload).toBe('auto');
    expect(ambience.el.preload).toBe('auto');
    expect(music.el.paused).toBe(false);
    expect(ambience.el.paused).toBe(false);
    expect(music.el.playCalls).toBe(1);
    expect(ambience.el.playCalls).toBe(1);
    expect(music.el.volume).toBe(0.6);
    expect(ambience.el.volume).toBe(0.5);
    expect(created).toHaveLength(2);
    expect(controller.getSnapshot()).toBe(snapshot);
  });

  it('can preselect a presentation scene while muted; enable then uses only that scene', async () => {
    const { controller, created } = harness();

    controller.setScene('ending');
    expect(controller.getSnapshot().scene).toBe('ending');
    expect(created).toHaveLength(0);

    await controller.enable();
    expect(created.map((item) => item.url)).toEqual([
      '/app/audio/slice-01/bgm/bgm-review-warmth.ogg',
    ]);
    expect(at(created, 0).el.loop).toBe(true);
    expect(at(created, 0).el.paused).toBe(false);
  });

  it('notifies subscribers with new immutable snapshots and honors unsubscribe', async () => {
    const { controller } = harness();
    const seen: boolean[] = [];
    const listener = vi.fn(() => {
      seen.push(controller.getSnapshot().enabled);
    });

    const unsubscribe = controller.subscribe(listener);
    await controller.enable();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([true]);

    unsubscribe();
    controller.setVolume('music', 0.2);
    expect(listener).toHaveBeenCalledTimes(1);

    const beforeNoop = controller.getSnapshot();
    controller.setVolume('music', 0.2);
    expect(controller.getSnapshot()).toBe(beforeNoop);

    controller.setScene('debrief');
    expect(controller.getSnapshot()).not.toBe(beforeNoop);
    expect(Object.isFrozen(controller.getSnapshot())).toBe(true);
    controller.disable();
  });
});

describe('SliceAudioController — scenes, mute and independent volumes', () => {
  it('switches scenes by pausing old loops and reuses the shared review track', async () => {
    const { controller, created } = harness();
    await controller.enable();
    const dayMusic = at(created, 0);
    const dayAmbience = at(created, 1);

    controller.setScene('risk-tightening');
    expect(created).toHaveLength(4);
    expect(created.slice(2).map((item) => item.url)).toEqual([
      '/app/audio/slice-01/bgm/bgm-risk-tightening.ogg',
      '/app/audio/slice-01/ambience/amb-waiting-time-bed.ogg',
    ]);
    expect(dayMusic.el.paused).toBe(true);
    expect(dayAmbience.el.paused).toBe(true);
    expect(dayMusic.el.listenerCount('ended')).toBe(0);
    expect(dayAmbience.el.listenerCount('error')).toBe(0);
    const riskMusic = at(created, 2);
    const waitingAmbience = at(created, 3);
    expect(riskMusic.el.paused).toBe(false);
    expect(waitingAmbience.el.paused).toBe(false);

    controller.setScene('ending');
    expect(created).toHaveLength(5);
    expect(at(created, 4).url).toBe('/app/audio/slice-01/bgm/bgm-review-warmth.ogg');
    expect(riskMusic.el.paused).toBe(true);
    expect(waitingAmbience.el.paused).toBe(true);
    const reviewMusic = at(created, 4);
    expect(reviewMusic.el.paused).toBe(false);
    expect(reviewMusic.el.playCalls).toBe(1);

    // debrief -> ending -> night-quiet all share MUS-03 without a restart.
    for (const scene of ['debrief', 'ending', 'night-quiet'] as const) {
      controller.setScene(scene);
      expect(controller.getSnapshot().scene).toBe(scene);
      expect(created).toHaveLength(5);
      expect(reviewMusic.el.playCalls).toBe(1);
      expect(reviewMusic.el.paused).toBe(false);
    }

    controller.setScene('not-a-scene' as SliceAudioScene);
    expect(controller.getSnapshot().scene).toBe('night-quiet');

    controller.setScene('day-shift');
    expect(created).toHaveLength(7);
    expect(created.slice(5).map((item) => item.url)).toEqual([
      '/app/audio/slice-01/bgm/bgm-day-shift.ogg',
      '/app/audio/slice-01/ambience/amb-day-clinic-roomtone.ogg',
    ]);
    expect(reviewMusic.el.paused).toBe(true);
  });

  it('hard-mutes all media, keeps scene and volumes, and resumes only after another enable', async () => {
    const { controller, created } = harness();
    await controller.enable();
    controller.setScene('risk-tightening');
    expect(controller.playSfx('confirm')).toBe(true);
    controller.setVolume('sfx', 0.2);
    const sfx = at(created, created.length - 1);
    expect(sfx.usage).toBe('sfx');
    sfx.el.currentTime = 0.1;
    expect(controller.getSnapshot()).toEqual({
      enabled: true,
      scene: 'risk-tightening',
      volumes: { music: 0.6, ambience: 0.5, sfx: 0.2 },
      error: null,
    });

    controller.disable();
    expect(controller.getSnapshot()).toEqual({
      enabled: false,
      scene: 'risk-tightening',
      volumes: { music: 0.6, ambience: 0.5, sfx: 0.2 },
      error: null,
    });
    expect(created.every((item) => item.el.paused)).toBe(true);
    expect(sfx.el.currentTime).toBe(0);
    expect(background(created).every((item) => item.el.loop === false)).toBe(true);
    const countWhileMuted = created.length;

    expect(controller.playSfx('confirm')).toBe(false);
    expect(created).toHaveLength(countWhileMuted);
    expect(sfx.el.playCalls).toBe(1);

    await expect(controller.enable()).resolves.toBe(true);
    expect(created).toHaveLength(countWhileMuted + 2);
    expect(created.slice(-2).map((item) => item.el.paused)).toEqual([false, false]);
    expect(created.slice(-2).map((item) => item.el.loop)).toEqual([true, true]);
    expect(sfx.el.playCalls).toBe(1);

    expect(controller.playSfx('confirm')).toBe(true);
    expect(created).toHaveLength(countWhileMuted + 2);
    expect(sfx.el.playCalls).toBe(2);
    expect(sfx.el.volume).toBe(0.2);
  });

  it('keeps three volume channels independent and persists only sanitized volumes', async () => {
    const storage = new MemoryStorage();
    const { controller, created } = harness({ storage });
    await controller.enable();
    const music = at(created, 0);
    const ambience = at(created, 1);
    expect(controller.playSfx('notice')).toBe(true);
    const notice = at(created, 2);
    expect(notice.usage).toBe('sfx');
    expect(notice.url).toBe('/app/audio/slice-01/sfx/sfx-04-neutral-notice.wav');
    expect(notice.el.loop).toBe(false);
    expect(notice.el.volume).toBe(0.75);

    controller.setVolume('music', 0.3);
    expect(controller.getSnapshot().volumes).toEqual({ music: 0.3, ambience: 0.5, sfx: 0.75 });
    expect(music.el.volume).toBe(0.3);
    expect(ambience.el.volume).toBe(0.5);
    expect(notice.el.volume).toBe(0.75);

    controller.setVolume('sfx', 0.2);
    expect(notice.el.volume).toBe(0.2);
    expect(music.el.volume).toBe(0.3);
    expect(ambience.el.volume).toBe(0.5);

    controller.setVolume('ambience', 1.5);
    expect(controller.getSnapshot().volumes.ambience).toBe(1);
    expect(ambience.el.volume).toBe(1);
    controller.setVolume('ambience', -0.4);
    expect(controller.getSnapshot().volumes.ambience).toBe(0);
    expect(ambience.el.volume).toBe(0);
    controller.setVolume('ambience', 0.45);

    controller.setVolume('sfx', Number.NaN);
    expect(controller.getSnapshot().volumes.sfx).toBe(0.2);
    controller.setVolume('sfx', Number.POSITIVE_INFINITY);
    expect(controller.getSnapshot().volumes.sfx).toBe(0.2);
    controller.setVolume('unknown' as SliceAudioChannel, 0.5);
    expect(controller.getSnapshot().volumes).toEqual({ music: 0.3, ambience: 0.45, sfx: 0.2 });

    controller.setVolume('sfx', 0);
    expect(notice.el.volume).toBe(0);
    expect(controller.playSfx('select')).toBe(false);
    expect(created).toHaveLength(3);
    controller.setVolume('sfx', 0.55);
    expect(notice.el.volume).toBe(0.55);

    const raw = storage.getItem(SLICE_AUDIO_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const saved: unknown = JSON.parse(raw ?? 'null');
    expect(saved).toEqual({
      version: 1,
      volumes: { music: 0.3, ambience: 0.45, sfx: 0.55 },
    });
    expect(Object.keys(saved as Record<string, unknown>)).toEqual(['version', 'volumes']);
    controller.disable();
    controller.enable();

    // A fresh controller (new page load) reads volumes but starts silent.
    const restored = harness({ storage });
    expect(restored.controller.getSnapshot()).toEqual({
      enabled: false,
      scene: 'day-shift',
      volumes: { music: 0.3, ambience: 0.45, sfx: 0.55 },
      error: null,
    });
    expect(restored.created).toHaveLength(0);
  });

  it('tolerates corrupt or throwing storage and never writes enable/scene state', async () => {
    const corrupt = new MemoryStorage();
    corrupt.setItem(SLICE_AUDIO_STORAGE_KEY, '{not json');
    expect(harness({ storage: corrupt }).controller.getSnapshot().volumes).toEqual(
      DEFAULT_SLICE_VOLUMES,
    );

    corrupt.setItem(
      SLICE_AUDIO_STORAGE_KEY,
      JSON.stringify({ version: 1, volumes: { music: 'loud', ambience: 2, sfx: -1 } }),
    );
    expect(harness({ storage: corrupt }).controller.getSnapshot().volumes).toEqual({
      music: 0.6,
      ambience: 1,
      sfx: 0,
    } satisfies SliceVolumeMap);

    corrupt.setItem(SLICE_AUDIO_STORAGE_KEY, JSON.stringify({ version: 2, volumes: { music: 0.1 } }));
    expect(harness({ storage: corrupt }).controller.getSnapshot().volumes).toEqual(
      DEFAULT_SLICE_VOLUMES,
    );

    const throwing: SliceAudioStorage = {
      getItem: () => {
        throw new Error('storage denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    const tolerant = harness({ storage: throwing });
    expect(tolerant.controller.getSnapshot().volumes).toEqual(DEFAULT_SLICE_VOLUMES);
    await tolerant.controller.enable();
    expect(() => tolerant.controller.setVolume('music', 0.25)).not.toThrow();
    expect(tolerant.controller.getSnapshot().volumes.music).toBe(0.25);

    const memory = new MemoryStorage();
    const clean = harness({ storage: memory });
    await clean.controller.enable();
    expect(memory.writes).toBe(0);
    clean.controller.setScene('ending');
    clean.controller.disable();
    expect(memory.writes).toBe(0);

    // Explicit null storage is valid and simply disables persistence.
    const ephemeral = harness({ storage: null });
    await ephemeral.controller.enable();
    expect(() => ephemeral.controller.setVolume('ambience', 0.2)).not.toThrow();
  });
});

describe('SliceAudioController — one-shot SFX and catalog coverage', () => {
  it('lazily creates and reuses all 16 cues, resets replay and respects enabled/volume gates', async () => {
    const { controller, created } = harness();
    await controller.enable();
    expect(created).toHaveLength(2);

    for (const id of SLICE_SFX_IDS) {
      expect(controller.playSfx(id)).toBe(true);
    }
    expect(created).toHaveLength(2 + 16);
    for (const [index, id] of SLICE_SFX_IDS.entries()) {
      const record = at(created, 2 + index);
      expect(record.usage).toBe('sfx');
      expect(record.url).toBe(`/app/audio/slice-01/${SLICE_SFX_TRACKS[id].file}`);
      expect(record.el.loop).toBe(false);
      expect(record.el.preload).toBe('auto');
      expect(record.el.volume).toBe(0.75);
      expect(record.el.paused).toBe(false);
      expect(record.el.playCalls).toBe(1);
    }

    const confirm = at(created, 2 + SLICE_SFX_IDS.indexOf('confirm'));
    confirm.el.paused = true;
    confirm.el.currentTime = 0.123;
    expect(controller.playSfx('confirm')).toBe(true);
    expect(confirm.el.playCalls).toBe(2);
    expect(confirm.el.currentTime).toBe(0);
    expect(confirm.el.paused).toBe(false);
    expect(created).toHaveLength(18);

    expect(controller.playSfx('no-such-cue' as SliceSfxId)).toBe(false);
    const select = at(created, 2 + SLICE_SFX_IDS.indexOf('select'));
    controller.setVolume('sfx', 0);
    expect(controller.playSfx('select')).toBe(false);
    expect(select.el.playCalls).toBe(1);
    expect(created).toHaveLength(18);
    controller.disable();
    controller.setVolume('sfx', 0.75);
    expect(controller.playSfx('confirm')).toBe(false);
    expect(confirm.el.playCalls).toBe(2);
  });

  it('reports an SFX rejection without stopping the background loops', async () => {
    const { controller, created } = harness({
      onCreated: (record, index) => {
        if (index === 2) {
          record.el.queuePlay(() => Promise.reject(namedError('NotSupportedError')));
        }
      },
    });
    await controller.enable();
    expect(controller.playSfx('confirm')).toBe(true);
    await Promise.resolve();
    await Promise.resolve();

    expect(controller.getSnapshot().enabled).toBe(true);
    expect(controller.getSnapshot().error).toBe('sfx-playback-failed');
    expect(background(created).every((item) => item.el.paused === false)).toBe(true);
    expect(at(created, 2).el.playCalls).toBe(1);

    await expect(controller.enable()).resolves.toBe(true);
    expect(controller.getSnapshot().error).toBeNull();
  });
});

describe('SliceAudioController — failures and recovery', () => {
  it('maps NotAllowedError on enable to playback-blocked, pauses all, then retries cleanly', async () => {
    const { controller, created } = harness({
      onCreated: (record, index) => {
        if (index === 0) {
          record.el.queuePlay(() => Promise.reject(namedError('NotAllowedError')));
        }
      },
    });

    await expect(controller.enable()).resolves.toBe(false);
    expect(controller.getSnapshot()).toEqual({
      enabled: false,
      scene: 'day-shift',
      volumes: { music: 0.6, ambience: 0.5, sfx: 0.75 },
      error: 'playback-blocked' satisfies SliceAudioErrorCode,
    });
    expect(created).toHaveLength(2);
    expect(created.every((item) => item.el.paused)).toBe(true);
    expect(created.every((item) => item.el.listenerCount('ended') === 0)).toBe(true);
    expect(created.every((item) => item.el.listenerCount('error') === 0)).toBe(true);
    expect(at(created, 1).el.pauseCalls).toBeGreaterThanOrEqual(1);
    expect(controller.playSfx('confirm')).toBe(false);

    await expect(controller.enable()).resolves.toBe(true);
    expect(controller.getSnapshot().enabled).toBe(true);
    expect(controller.getSnapshot().error).toBeNull();
    expect(created).toHaveLength(4);
    expect(created.slice(2).map((item) => item.el.paused)).toEqual([false, false]);
  });

  it('maps other background failures and element error events to playback-failed', async () => {
    const rejected = harness({
      onCreated: (record, index) => {
        if (index === 1) {
          record.el.queuePlay(() => Promise.reject(new Error('decode failed')));
        }
      },
    });
    await expect(rejected.controller.enable()).resolves.toBe(false);
    expect(rejected.controller.getSnapshot().enabled).toBe(false);
    expect(rejected.controller.getSnapshot().error).toBe('playback-failed');
    expect(rejected.created.every((item) => item.el.paused)).toBe(true);

    const elementError = harness();
    await elementError.controller.enable();
    at(elementError.created, 0).el.emit('error');
    expect(elementError.controller.getSnapshot().enabled).toBe(false);
    expect(elementError.controller.getSnapshot().error).toBe('playback-failed');
    expect(elementError.created.every((item) => item.el.paused)).toBe(true);
    // A late event from a stopped slot is ignored.
    at(elementError.created, 0).el.emit('ended');
    expect(at(elementError.created, 0).el.playCalls).toBe(1);
  });

  it('reports an unavailable audio factory and does not create further media', async () => {
    const attempts: string[] = [];
    const { controller, created } = harness({
      failCreate: (_url, usage) => {
        attempts.push(usage);
        return true;
      },
    });
    await expect(controller.enable()).resolves.toBe(false);
    expect(controller.getSnapshot().enabled).toBe(false);
    expect(controller.getSnapshot().error).toBe('audio-unavailable');
    expect(attempts).toEqual(['background']);
    expect(created).toHaveLength(0);

    // An SFX-only factory failure is informational; loops keep playing.
    const sfxUnavailable = harness({
      failCreate: (_url, usage) => usage === 'sfx',
    });
    await sfxUnavailable.controller.enable();
    expect(sfxUnavailable.controller.playSfx('notice')).toBe(false);
    expect(sfxUnavailable.controller.getSnapshot().enabled).toBe(true);
    expect(sfxUnavailable.controller.getSnapshot().error).toBe('audio-unavailable');
    expect(sfxUnavailable.created.every((item) => item.el.paused === false)).toBe(true);
  });

  it('falls back gracefully when a background ends without native looping', async () => {
    const { controller, created } = harness();
    await controller.enable();
    const music = at(created, 0).el;
    music.currentTime = 42.5;

    music.emit('ended');
    expect(music.playCalls).toBe(2);
    expect(music.currentTime).toBe(0);
    expect(music.loop).toBe(true);
    expect(music.paused).toBe(false);

    controller.disable();
    expect(music.listenerCount('ended')).toBe(0);
    expect(music.listenerCount('error')).toBe(0);
    expect(music.loop).toBe(false);
    music.emit('ended');
    expect(music.playCalls).toBe(2);
  });
});

describe('SliceAudioController — visibility and fade-in', () => {
  it('pauses in a hidden tab, applies scene changes silently, and resumes only while enabled', async () => {
    const fakeDocument = new FakeDocument();
    vi.stubGlobal('document', fakeDocument);
    const { controller, created } = harness();
    expect(fakeDocument.listenerCount()).toBe(0);

    await controller.enable();
    expect(fakeDocument.listenerCount()).toBe(1);
    expect(controller.playSfx('confirm')).toBe(true);
    const sfx = at(created, 2);
    expect(sfx.usage).toBe('sfx');

    fakeDocument.setVisibility('hidden');
    expect(fakeDocument.listenerCount()).toBe(1);
    expect(controller.getSnapshot().enabled).toBe(true);
    expect(created.every((item) => item.el.paused)).toBe(true);
    expect(sfx.el.currentTime).toBe(0);
    expect(controller.playSfx('select')).toBe(false);
    expect(created).toHaveLength(3);

    controller.setScene('ending');
    expect(controller.getSnapshot().scene).toBe('ending');
    expect(created).toHaveLength(3);

    fakeDocument.setVisibility('visible');
    expect(created).toHaveLength(4);
    const reviewMusic = at(created, 3);
    expect(reviewMusic.url).toBe('/app/audio/slice-01/bgm/bgm-review-warmth.ogg');
    expect(reviewMusic.el.paused).toBe(false);
    expect(reviewMusic.el.playCalls).toBe(1);
    expect(reviewMusic.el.loop).toBe(true);
    expect(sfx.el.paused).toBe(true);

    fakeDocument.setVisibility('hidden');
    expect(reviewMusic.el.paused).toBe(true);
    controller.disable();
    expect(controller.getSnapshot().enabled).toBe(false);
    expect(fakeDocument.listenerCount()).toBe(0);

    fakeDocument.setVisibility('visible');
    expect(controller.getSnapshot().enabled).toBe(false);
    expect(created).toHaveLength(4);
    expect(reviewMusic.el.paused).toBe(true);
    expect(reviewMusic.el.playCalls).toBe(1);
  });

  it('does not create media when enabled while already hidden, then starts on visibility', async () => {
    const fakeDocument = new FakeDocument();
    fakeDocument.visibilityState = 'hidden';
    vi.stubGlobal('document', fakeDocument);
    const { controller, created } = harness();

    await expect(controller.enable()).resolves.toBe(true);
    expect(controller.getSnapshot().enabled).toBe(true);
    expect(created).toHaveLength(0);
    expect(fakeDocument.listenerCount()).toBe(1);

    fakeDocument.setVisibility('visible');
    expect(created).toHaveLength(2);
    expect(created.every((item) => item.el.paused === false)).toBe(true);
    expect(fakeDocument.listenerCount()).toBe(1);
  });

  it('fades backgrounds in linearly, respects mid-fade volume changes and clears its timers', async () => {
    vi.useFakeTimers();
    const { controller, created } = harness({ fadeInMs: 200 });
    await controller.enable();
    const music = at(created, 0).el;
    const ambience = at(created, 1).el;
    expect(music.volume).toBe(0);
    expect(ambience.volume).toBe(0);
    expect(music.paused).toBe(false);
    expect(ambience.paused).toBe(false);

    await vi.advanceTimersByTimeAsync(100);
    expect(music.volume).toBeCloseTo(0.3, 5);
    expect(ambience.volume).toBeCloseTo(0.25, 5);

    controller.setVolume('music', 0.8);
    expect(music.volume).toBeCloseTo(0.4, 5);
    expect(ambience.volume).toBeCloseTo(0.25, 5);

    await vi.advanceTimersByTimeAsync(100);
    expect(music.volume).toBeCloseTo(0.8, 5);
    expect(ambience.volume).toBeCloseTo(0.5, 5);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels pending fade timers on mute without later volume writes', async () => {
    vi.useFakeTimers();
    const { controller, created } = harness({ fadeInMs: 200 });
    await controller.enable();
    const music = at(created, 0).el;
    await vi.advanceTimersByTimeAsync(60);
    const frozenVolume = music.volume;
    expect(frozenVolume).toBeGreaterThan(0);
    expect(frozenVolume).toBeLessThan(0.6);

    controller.disable();
    expect(music.paused).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(music.volume).toBe(frozenVolume);
    expect(controller.getSnapshot().enabled).toBe(false);
  });
});
