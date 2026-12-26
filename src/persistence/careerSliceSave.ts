import {
  CareerSliceError,
  validateCareerSlicePack,
  validateCareerSliceState,
  type CareerSliceIssue,
  type CareerSlicePack,
  type CareerSliceState,
} from '../career/slice';
import type { CareerScheduleCatalog } from '../domain/career';

/**
 * 职业主线试玩切片的独立自动存档槽（D-024）。
 * 不读写旧夜班引擎的存档，也不迁移/借用旧档；内容包或存档版本不匹配时
 * 明确拒绝，交由 UI 报告并让玩家决定是否开始新一局。
 */
export const CAREER_SLICE_AUTO_SLOT = 'career-slice-auto';
export const CAREER_SLICE_SAVE_SCHEMA_VERSION = 1 as const;

export interface CareerSliceSaveEnvelope {
  schemaVersion: typeof CAREER_SLICE_SAVE_SCHEMA_VERSION;
  packId: string;
  packVersion: string;
  state: CareerSliceState;
}

export type CareerSliceParseResult =
  | { ok: true; state: CareerSliceState }
  | { ok: false; errors: CareerSliceIssue[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 只在运行态通过严格校验时序列化；这是带版本的完整 JSON 快照。 */
export function serializeCareerSliceSave(
  state: CareerSliceState,
  pack: CareerSlicePack,
  catalog: CareerScheduleCatalog,
): string {
  const issue = validateCareerSliceState(state, pack, catalog)[0];
  if (issue) {
    throw new CareerSliceError('CAREER_SLICE_INVALID_STATE', `${issue.path}：${issue.message}`, issue.path);
  }
  const envelope: CareerSliceSaveEnvelope = {
    schemaVersion: CAREER_SLICE_SAVE_SCHEMA_VERSION,
    packId: pack.id,
    packVersion: pack.version,
    state,
  };
  return JSON.stringify(envelope);
}

/**
 * 读档时把原始字符串当作不可信输入：校验 JSON、信封版本、内容包匹配，
 * 再重放历史校验 stats 与 career。任何失败都只返回问题列表，不抛异常。
 */
export function parseCareerSliceSave(
  raw: string,
  pack: CareerSlicePack,
  catalog: CareerScheduleCatalog,
): CareerSliceParseResult {
  const packIssue = validateCareerSlicePack(pack, catalog)[0];
  if (packIssue) {
    return {
      ok: false,
      errors: [
        {
          code: 'CAREER_SLICE_INVALID_PACK',
          path: `pack.${packIssue.path}`,
          message: packIssue.message,
        },
      ],
    };
  }
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      errors: [
        {
          code: 'CAREER_SLICE_SAVE_INVALID_JSON',
          path: 'save',
          message: '职业切片自动存档不是合法的 JSON。',
        },
      ],
    };
  }
  if (!isRecord(decoded)) {
    return {
      ok: false,
      errors: [
        {
          code: 'CAREER_SLICE_INVALID_SAVE',
          path: 'save',
          message: '职业切片自动存档必须是一个带版本的信封对象。',
        },
      ],
    };
  }
  const errors: CareerSliceIssue[] = [];
  if (decoded.schemaVersion !== CAREER_SLICE_SAVE_SCHEMA_VERSION) {
    errors.push({
      code: 'CAREER_SLICE_SAVE_VERSION_MISMATCH',
      path: 'save.schemaVersion',
      message: '职业切片自动存档版本不受支持，未覆盖原存档。',
    });
  }
  if (decoded.packId !== pack.id || decoded.packVersion !== pack.version) {
    errors.push({
      code: 'CAREER_SLICE_PACK_MISMATCH',
      path: 'save.packId',
      message: '自动存档属于不同的职业切片内容包或版本，未覆盖原存档。',
    });
  }
  if (errors.length > 0) return { ok: false, errors };
  const stateErrors = validateCareerSliceState(decoded.state, pack, catalog);
  if (stateErrors.length > 0) return { ok: false, errors: stateErrors };
  return { ok: true, state: decoded.state as CareerSliceState };
}
