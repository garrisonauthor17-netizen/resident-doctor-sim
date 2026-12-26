import type { SaveStore } from './browserSaveStore';
import { createVideoCaseSaveEnvelope, parseVideoCaseSave } from '../videoCases/kernel';
import type { VideoCaseIssue, VideoCasePack, VideoCaseState } from '../videoCases/types';

/** 视频病例切片独立自动存档；绝不读取或覆盖旧夜班 / 职业切片存档。 */
export const VIDEO_CASE_SAVE_SLOT = 'video-case-slice-auto';

export type VideoCaseLoadResult =
  | { status: 'empty' }
  | { status: 'loaded'; state: VideoCaseState; savedAt: string }
  | { status: 'invalid'; issues: VideoCaseIssue[] };

export function writeVideoCaseSave(store: SaveStore, state: VideoCaseState): void {
  store.save(VIDEO_CASE_SAVE_SLOT, JSON.stringify(createVideoCaseSaveEnvelope(state)));
}

/**
 * 读取并验证本切片的独立存档。空槽与无效存档分开报告；调用方不得用初始状态覆盖无效原档。
 */
export function readVideoCaseSave(store: SaveStore, pack: VideoCasePack): VideoCaseLoadResult {
  let raw: string | null;
  try {
    raw = store.load(VIDEO_CASE_SAVE_SLOT);
  } catch (error) {
    return {
      status: 'invalid',
      issues: [{ code: 'storage.read', path: 'storage', message: `无法读取本机存储：${error instanceof Error ? error.message : String(error)}` }],
    };
  }
  if (raw === null) return { status: 'empty' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return { status: 'invalid', issues: [{ code: 'save.json', path: 'save', message: '本机存档不是合法 JSON；原档保留未覆盖。' }] };
  }
  const result = parseVideoCaseSave(parsed, pack);
  if (!result.ok) return { status: 'invalid', issues: result.issues };
  return { status: 'loaded', state: result.value.state, savedAt: result.value.savedAt };
}
