import { describe, expect, it } from 'vitest';
import {
  SAVE_FORMAT,
  SAVE_SCHEMA_VERSION,
  applyChoice,
  compileContentPack,
  continueFromOpenEnding,
  createBrowserSaveStore,
  createRun,
  createSaveEnvelope,
  parseSave,
  placeholderPack,
  serializeSave,
  type GameState,
  type SaveEnvelope,
  type StorageLike,
} from '../src';

const compiled = compileContentPack(placeholderPack);
const FIXED_TIME = new Date('2026-12-26T06:30:00.000Z');

function openPauseState(): GameState {
  let state = createRun(compiled);
  state = applyChoice(state, compiled, 'record');
  state = applyChoice(state, compiled, 'end-night');
  state = applyChoice(state, compiled, 'confirm');
  state = applyChoice(state, compiled, 'confirm');
  state = applyChoice(state, compiled, 'confirm');
  return state;
}

function concludedState(): GameState {
  let state = createRun(compiled);
  state = applyChoice(state, compiled, 'record');
  state = applyChoice(state, compiled, 'end-night');
  state = applyChoice(state, compiled, 'claim');
  return state;
}

function codesOf(raw: string, source = compiled): string[] {
  const result = parseSave(raw, source);
  expect(result.ok).toBe(false);
  return result.ok ? [] : result.errors.map((issue) => issue.code);
}

function tampered(mutator: (envelope: SaveEnvelope) => void): string {
  const envelope = createSaveEnvelope(openPauseState(), compiled, FIXED_TIME);
  mutator(envelope);
  return JSON.stringify(envelope);
}

describe('存档封套与跨夜状态往返', () => {
  it('createSaveEnvelope 写入元数据并深克隆状态', () => {
    const state = createRun(compiled);
    const envelope = createSaveEnvelope(state, compiled, FIXED_TIME);
    expect(envelope).toMatchObject({
      format: SAVE_FORMAT,
      schemaVersion: SAVE_SCHEMA_VERSION,
      savedAt: FIXED_TIME.toISOString(),
      packId: 'dev-placeholder-pack',
      packVersion: '0.1.0',
    });
    state.persistent.variables.reputation = 0;
    state.persistent.variables.fear = 99;
    expect(envelope.state.persistent.variables.reputation).toBe(50);
    expect(envelope.state.persistent.variables.fear).toBe(0);
  });

  it.each([
    ['刚开局（in-night）', createRun(compiled)],
    ['第一夜之后（in-night + 线索）', applyChoice(applyChoice(createRun(compiled), compiled, 'record'), compiled, 'end-night')],
    ['循环回到第二夜（in-night + 循环历史）', applyChoice(applyChoice(applyChoice(createRun(compiled), compiled, 'record'), compiled, 'end-night'), compiled, 'confirm')],
    ['开放停顿（open-ended + pending）', openPauseState()],
    ['从开放停顿续夜（in-night）', continueFromOpenEnding(openPauseState(), compiled)],
    ['收束（concluded）', concludedState()],
  ])('往返保持完全一致：%s', (_label, original) => {
    const envelope = createSaveEnvelope(original, compiled, FIXED_TIME);
    const serialized = serializeSave(envelope);
    expect(serialized.endsWith('\n')).toBe(true);
    const result = parseSave(serialized, compiled);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.envelope).toEqual(envelope);
    expect(result.state).toEqual(original);
    expect(result.state).not.toBe(original);
    expect(result.state).not.toBe(result.envelope.state);
    // 再次序列化稳定。
    expect(serializeSave(result.envelope)).toBe(serialized);
  });

  it('未命中任何结局的自然开放停顿也能保存和还原', () => {
    let state = createRun(compiled);
    state = applyChoice(state, compiled, 'skip');
    state = applyChoice(state, compiled, 'end-night');
    state = applyChoice(state, compiled, 'wait');
    expect(state.phase).toBe('open-ended');
    expect(state.pendingNextNightId).toBeNull();
    const result = parseSave(serializeSave(createSaveEnvelope(state, compiled, FIXED_TIME)), compiled);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.state).toEqual(state);
  });
});

describe('存档损坏与不兼容检测', () => {
  it('非法 JSON、非对象与错误封套元数据', () => {
    expect(codesOf('{not json')).toEqual(['INVALID_JSON']);
    expect(codesOf('[]')).toEqual(['INVALID_ENVELOPE']);
    expect(codesOf('null')).toEqual(['INVALID_ENVELOPE']);

    const valid = createSaveEnvelope(createRun(compiled), compiled, FIXED_TIME);
    expect(codesOf(JSON.stringify({ ...valid, format: 'other-game-save' }))).toContain('INVALID_SAVE_FORMAT');
    expect(codesOf(JSON.stringify({ ...valid, schemaVersion: 2 }))).toContain('UNSUPPORTED_SAVE_SCHEMA');
    expect(codesOf(JSON.stringify({ ...valid, savedAt: 'not-a-date' }))).toContain('INVALID_SAVED_AT');
    expect(codesOf(JSON.stringify({ ...valid, state: null }))).toContain('INVALID_STATE');
  });

  it('内容包 id 或版本不匹配时拒绝读取，不做隐式迁移', () => {
    const envelope = createSaveEnvelope(createRun(compiled), compiled, FIXED_TIME);

    const otherPack = compileContentPack({ ...placeholderPack, id: 'another-pack' });
    const wrongId = parseSave(serializeSave(envelope), otherPack);
    expect(wrongId.ok).toBe(false);
    if (!wrongId.ok) expect(wrongId.errors.map((issue) => issue.code)).toEqual(['PACK_MISMATCH']);

    const nextVersion = compileContentPack({ ...placeholderPack, version: '0.2.0' });
    const wrongVersion = parseSave(serializeSave(envelope), nextVersion);
    expect(wrongVersion.ok).toBe(false);
    if (!wrongVersion.ok) expect(wrongVersion.errors.map((issue) => issue.code)).toEqual(['PACK_VERSION_MISMATCH']);
  });

  it('篡改变量、关系或删除声明字段均被拒绝', () => {
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.variables.reputation = 101;
    }))).toContain('VARIABLE_OUT_OF_BOUNDS');
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.variables.fear = Number.NaN;
    }))).toContain('VARIABLE_TYPE_MISMATCH');
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.variables.fatigue = -1;
    }))).toContain('VARIABLE_OUT_OF_BOUNDS');
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.variables.notesCollected = '1';
    }))).toContain('VARIABLE_TYPE_MISMATCH');
    expect(codesOf(tampered((envelope) => {
      delete envelope.state.persistent.variables.fear;
    }))).toContain('MISSING_VARIABLE');
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.variables.injected = 1;
    }))).toContain('UNKNOWN_VARIABLE_IN_SAVE');
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.relationships.placeholder_colleague = 101;
    }))).toContain('RELATIONSHIP_OUT_OF_BOUNDS');
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.relationships.placeholder_colleague = '50' as unknown as number;
    }))).toContain('INVALID_RELATIONSHIP_VALUE');
    expect(codesOf(tampered((envelope) => {
      delete envelope.state.persistent.relationships.placeholder_colleague;
    }))).toContain('MISSING_RELATIONSHIP');
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.relationships.injected = 1;
    }))).toContain('UNKNOWN_RELATIONSHIP_IN_SAVE');
  });

  it('篡改线索、夜班运行态或历史记录均被拒绝', () => {
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.clues.injected = {
        clueId: 'injected',
        status: 'open',
        discoveredOnNight: 1,
        updatedOnNight: 1,
      };
    }))).toContain('UNKNOWN_CLUE_IN_SAVE');
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.clues.placeholder_clue!.status = 'forgotten' as never;
    }))).toContain('INVALID_CLUE_RECORD');
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.clues.placeholder_clue!.updatedOnNight = 0;
    }))).toContain('INVALID_CLUE_RECORD');
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.clues.placeholder_clue!.clueId = 'other';
    }))).toContain('INVALID_CLUE_RECORD');
    expect(codesOf(tampered((envelope) => {
      envelope.state.persistent.loops = 9;
    }))).toContain('INVALID_STATE');
    expect(codesOf(tampered((envelope) => {
      envelope.state.pendingNextNightId = 'no-such-night';
    }))).toContain('INVALID_STATE');
    expect(codesOf(tampered((envelope) => {
      envelope.state.phase = 'in-night';
      envelope.state.night = {
        nightId: 'night-02',
        nodeId: 'no-such-node',
        visitedNodeIds: ['n2-start'],
        decisionsMade: 0,
      };
    }))).toEqual(expect.arrayContaining(['INVALID_NIGHT_RUNTIME', 'INVALID_STATE']));
    expect(codesOf(tampered((envelope) => {
      envelope.state.endingHistory[0]!.endingId = 'missing-ending';
    }))).toContain('INVALID_ENDING_RECORD');
    expect(codesOf(tampered((envelope) => {
      envelope.state.lastCompletion!.kind = 'final';
    }))).toContain('INVALID_COMPLETION');
    expect(codesOf(tampered((envelope) => {
      envelope.state.phase = 'concluded';
    }))).toEqual(expect.arrayContaining(['INVALID_STATE']));
  });
});

class MemoryStorage implements StorageLike {
  private readonly data = new Map<string, string>();

  get length(): number {
    return this.data.size;
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
}

describe('浏览器存档适配器', () => {
  it('只列出本命名空间的存档槽，并支持读写、覆盖、删除', () => {
    const storage = new MemoryStorage();
    const primary = createBrowserSaveStore(storage);
    const secondary = createBrowserSaveStore(storage, 'other-project');

    storage.setItem('unrelated', 'keep');
    primary.save('slot-b', '{"second":true}');
    primary.save('slot-a', '{"first":true}');
    secondary.save('slot-a', '{"other":true}');
    expect(primary.listSlots()).toEqual(['slot-a', 'slot-b']);
    expect(secondary.listSlots()).toEqual(['slot-a']);
    expect(primary.load('slot-a')).toBe('{"first":true}');
    expect(secondary.load('slot-a')).toBe('{"other":true}');
    expect(primary.load('missing')).toBeNull();

    primary.save('slot-a', '{"updated":true}');
    expect(primary.load('slot-a')).toBe('{"updated":true}');
    primary.remove('slot-a');
    expect(primary.load('slot-a')).toBeNull();
    expect(secondary.load('slot-a')).toBe('{"other":true}');
    expect(primary.listSlots()).toEqual(['slot-b']);
    expect(storage.getItem('unrelated')).toBe('keep');
  });

  it('适配器原样存取，存档合法性仍由 parseSave 判定', () => {
    const storage = new MemoryStorage();
    const adapter = createBrowserSaveStore(storage, 'night-shift-test');
    adapter.save('autosave', 'tampered');
    const raw = adapter.load('autosave');
    expect(raw).toBe('tampered');
    const parsed = parseSave(raw ?? '', compiled);
    expect(parsed.ok).toBe(false);
  });
});
