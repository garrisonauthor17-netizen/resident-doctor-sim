import type { CompiledContentPack } from '../content/compile';
import {
  SAVE_SCHEMA_VERSION,
  cloneState,
  type GameState,
} from '../domain/state';
import {
  CLUE_STATUSES,
  ENDING_KINDS,
  RUN_PHASES,
} from '../domain/types';

export const SAVE_FORMAT = 'night-shift-unfinished-save' as const;

export interface SaveEnvelope {
  format: typeof SAVE_FORMAT;
  schemaVersion: typeof SAVE_SCHEMA_VERSION;
  savedAt: string;
  packId: string;
  packVersion: string;
  state: GameState;
}

export interface SaveIssue {
  code: string;
  path: string;
  message: string;
}

export type SaveParseResult =
  | { ok: true; envelope: SaveEnvelope; state: GameState }
  | { ok: false; errors: SaveIssue[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOwn(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isIntegerAtLeast(value: unknown, minimum: number): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= minimum
  );
}

function isOneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
): value is T {
  return (
    typeof value === 'string' && (allowed as readonly string[]).includes(value)
  );
}

/**
 * 校验已解析的 GameState 与指定内容包是否一致。当前只接受
 * SAVE_SCHEMA_VERSION=1；未来迁移应在 parseSave 之前显式执行。
 */
export function validateStoredState(
  input: unknown,
  compiled: CompiledContentPack,
): SaveIssue[] {
  const errors: SaveIssue[] = [];
  const add = (code: string, path: string, message: string): void => {
    errors.push({ code, path, message });
  };

  if (!isRecord(input)) {
    add('INVALID_STATE', 'state', 'state 必须是对象。');
    return errors;
  }
  if (input.schemaVersion !== SAVE_SCHEMA_VERSION) {
    add(
      'UNSUPPORTED_SAVE_SCHEMA',
      'state.schemaVersion',
      `仅支持 state.schemaVersion=${SAVE_SCHEMA_VERSION}。`,
    );
  }
  if (!isOneOf(input.phase, RUN_PHASES)) {
    add('INVALID_STATE', 'state.phase', 'phase 非法。');
  }

  const persistent = input.persistent;
  let nightsCompleted = 0;
  let loops = 0;
  if (!isRecord(persistent)) {
    add('INVALID_STATE', 'state.persistent', 'persistent 必须是对象。');
  } else {
    if (!isIntegerAtLeast(persistent.nightsCompleted, 0)) {
      add(
        'INVALID_STATE',
        'state.persistent.nightsCompleted',
        'nightsCompleted 必须是非负整数。',
      );
    } else {
      nightsCompleted = persistent.nightsCompleted;
    }
    if (!isIntegerAtLeast(persistent.loops, 0)) {
      add(
        'INVALID_STATE',
        'state.persistent.loops',
        'loops 必须是非负整数。',
      );
    } else {
      loops = persistent.loops;
    }

    const variables = persistent.variables;
    if (!isRecord(variables)) {
      add('INVALID_STATE', 'state.persistent.variables', 'variables 必须是对象。');
    } else {
      for (const [id, definition] of compiled.variables) {
        const path = `state.persistent.variables.${id}`;
        if (!hasOwn(variables, id)) {
          add('MISSING_VARIABLE', path, `缺少变量 "${id}"。`);
          continue;
        }
        const value = variables[id];
        const typeValid =
          (definition.kind === 'number' && isFiniteNumber(value)) ||
          (definition.kind === 'boolean' && typeof value === 'boolean') ||
          (definition.kind === 'string' && typeof value === 'string');
        if (!typeValid) {
          add('VARIABLE_TYPE_MISMATCH', path, `变量 "${id}" 类型应为 ${definition.kind}。`);
          continue;
        }
        if (
          definition.kind === 'number' &&
          typeof value === 'number' &&
          ((definition.min !== undefined && value < definition.min) ||
            (definition.max !== undefined && value > definition.max))
        ) {
          add('VARIABLE_OUT_OF_BOUNDS', path, `变量 "${id}" 超出声明边界。`);
        }
      }
      for (const id of Object.keys(variables)) {
        if (!compiled.variables.has(id)) {
          add(
            'UNKNOWN_VARIABLE_IN_SAVE',
            `state.persistent.variables.${id}`,
            `存档包含当前内容包未声明的变量 "${id}"。`,
          );
        }
      }
    }

    const relationships = persistent.relationships;
    if (!isRecord(relationships)) {
      add(
        'INVALID_STATE',
        'state.persistent.relationships',
        'relationships 必须是对象。',
      );
    } else {
      for (const [id, definition] of compiled.relationships) {
        const path = `state.persistent.relationships.${id}`;
        if (!hasOwn(relationships, id)) {
          add('MISSING_RELATIONSHIP', path, `缺少关系 "${id}"。`);
          continue;
        }
        const value = relationships[id];
        if (!isFiniteNumber(value)) {
          add('INVALID_RELATIONSHIP_VALUE', path, `关系 "${id}" 必须是有限数值。`);
        } else if (
          (definition.min !== undefined && value < definition.min) ||
          (definition.max !== undefined && value > definition.max)
        ) {
          add('RELATIONSHIP_OUT_OF_BOUNDS', path, `关系 "${id}" 超出声明边界。`);
        }
      }
      for (const id of Object.keys(relationships)) {
        if (!compiled.relationships.has(id)) {
          add(
            'UNKNOWN_RELATIONSHIP_IN_SAVE',
            `state.persistent.relationships.${id}`,
            `存档包含当前内容包未声明的关系 "${id}"。`,
          );
        }
      }
    }

    const clues = persistent.clues;
    if (!isRecord(clues)) {
      add('INVALID_STATE', 'state.persistent.clues', 'clues 必须是对象。');
    } else {
      for (const [id, rawClue] of Object.entries(clues)) {
        const path = `state.persistent.clues.${id}`;
        if (!compiled.clues.has(id)) {
          add('UNKNOWN_CLUE_IN_SAVE', path, `存档包含未声明的线索 "${id}"。`);
        }
        if (!isRecord(rawClue)) {
          add('INVALID_CLUE_RECORD', path, '线索记录必须是对象。');
          continue;
        }
        if (rawClue.clueId !== id) {
          add('INVALID_CLUE_RECORD', `${path}.clueId`, 'clueId 必须与键名一致。');
        }
        if (!isOneOf(rawClue.status, CLUE_STATUSES)) {
          add('INVALID_CLUE_RECORD', `${path}.status`, '线索状态非法。');
        }
        if (!isIntegerAtLeast(rawClue.discoveredOnNight, 1)) {
          add(
            'INVALID_CLUE_RECORD',
            `${path}.discoveredOnNight`,
            'discoveredOnNight 必须是 >=1 的整数。',
          );
        }
        if (!isIntegerAtLeast(rawClue.updatedOnNight, 1)) {
          add(
            'INVALID_CLUE_RECORD',
            `${path}.updatedOnNight`,
            'updatedOnNight 必须是 >=1 的整数。',
          );
        }
        if (
          isIntegerAtLeast(rawClue.discoveredOnNight, 1) &&
          isIntegerAtLeast(rawClue.updatedOnNight, 1) &&
          rawClue.updatedOnNight < rawClue.discoveredOnNight
        ) {
          add(
            'INVALID_CLUE_RECORD',
            `${path}.updatedOnNight`,
            'updatedOnNight 不能早于 discoveredOnNight。',
          );
        }
        if (rawClue.note !== undefined && typeof rawClue.note !== 'string') {
          add('INVALID_CLUE_RECORD', `${path}.note`, 'note 必须是字符串。');
        }
      }
    }
  }

  const endingHistory = input.endingHistory;
  let cycleRecords = 0;
  if (!Array.isArray(endingHistory)) {
    add('INVALID_STATE', 'state.endingHistory', 'endingHistory 必须是数组。');
  } else {
    endingHistory.forEach((raw, index) => {
      const path = `state.endingHistory[${index}]`;
      if (!isRecord(raw)) {
        add('INVALID_ENDING_RECORD', path, '结局记录必须是对象。');
        return;
      }
      const ending =
        typeof raw.endingId === 'string'
          ? compiled.endings.find((candidate) => candidate.id === raw.endingId)
          : undefined;
      if (!ending) {
        add('INVALID_ENDING_RECORD', `${path}.endingId`, '结局 id 不存在。');
      }
      if (!isOneOf(raw.kind, ENDING_KINDS)) {
        add('INVALID_ENDING_RECORD', `${path}.kind`, '结局种类非法。');
      } else {
        if (raw.kind === 'cycle') cycleRecords += 1;
        if (ending && raw.kind !== ending.kind) {
          add('INVALID_ENDING_RECORD', `${path}.kind`, '记录种类与结局定义不一致。');
        }
      }
      if (typeof raw.nightId !== 'string' || !compiled.nights.has(raw.nightId)) {
        add('INVALID_ENDING_RECORD', `${path}.nightId`, '结局发生的夜班不存在。');
      }
      if (!isIntegerAtLeast(raw.nightNumber, 1)) {
        add('INVALID_ENDING_RECORD', `${path}.nightNumber`, 'nightNumber 必须 >=1。');
      }
      if (!isIntegerAtLeast(raw.loopNumber, 0)) {
        add('INVALID_ENDING_RECORD', `${path}.loopNumber`, 'loopNumber 必须 >=0。');
      }
      if (!Array.isArray(raw.matchedEndingIds)) {
        add('INVALID_ENDING_RECORD', `${path}.matchedEndingIds`, 'matchedEndingIds 必须是数组。');
      } else {
        raw.matchedEndingIds.forEach((id, matchIndex) => {
          if (typeof id !== 'string' || !compiled.endingIndex.has(id)) {
            add(
              'INVALID_ENDING_RECORD',
              `${path}.matchedEndingIds[${matchIndex}]`,
              '匹配结局 id 不存在。',
            );
          }
        });
      }
    });
    if (cycleRecords !== loops) {
      add(
        'INVALID_STATE',
        'state.persistent.loops',
        'loops 与结局历史中的 cycle 次数不一致。',
      );
    }
  }

  const lastCompletion = input.lastCompletion;
  if (lastCompletion !== null) {
    if (!isRecord(lastCompletion)) {
      add('INVALID_STATE', 'state.lastCompletion', 'lastCompletion 必须是对象或 null。');
    } else {
      if (typeof lastCompletion.nightId !== 'string' || !compiled.nights.has(lastCompletion.nightId)) {
        add('INVALID_COMPLETION', 'state.lastCompletion.nightId', 'nightId 不存在。');
      }
      if (!isIntegerAtLeast(lastCompletion.nightNumber, 1)) {
        add('INVALID_COMPLETION', 'state.lastCompletion.nightNumber', 'nightNumber 必须 >=1。');
      }
      const endingId = lastCompletion.endingId;
      const kind = lastCompletion.kind;
      if (endingId === null) {
        if (kind !== null) {
          add('INVALID_COMPLETION', 'state.lastCompletion.kind', '无结局时 kind 必须为 null。');
        }
      } else if (typeof endingId !== 'string') {
        add('INVALID_COMPLETION', 'state.lastCompletion.endingId', 'endingId 必须是字符串或 null。');
      } else {
        const ending = compiled.endings.find((candidate) => candidate.id === endingId);
        if (!ending) {
          add('INVALID_COMPLETION', 'state.lastCompletion.endingId', '结局 id 不存在。');
        } else if (kind !== ending.kind) {
          add('INVALID_COMPLETION', 'state.lastCompletion.kind', 'kind 与结局定义不一致。');
        }
      }
      if (!Array.isArray(lastCompletion.matchedEndingIds)) {
        add(
          'INVALID_COMPLETION',
          'state.lastCompletion.matchedEndingIds',
          'matchedEndingIds 必须是数组。',
        );
      } else {
        lastCompletion.matchedEndingIds.forEach((id, matchIndex) => {
          if (typeof id !== 'string' || !compiled.endingIndex.has(id)) {
            add(
              'INVALID_COMPLETION',
              `state.lastCompletion.matchedEndingIds[${matchIndex}]`,
              '匹配结局 id 不存在。',
            );
          }
        });
      }
      if (
        lastCompletion.nextNightId !== null &&
        (typeof lastCompletion.nextNightId !== 'string' ||
          !compiled.nights.has(lastCompletion.nextNightId))
      ) {
        add('INVALID_COMPLETION', 'state.lastCompletion.nextNightId', 'nextNightId 不存在。');
      }
    }
  }

  const pending = input.pendingNextNightId;
  if (
    pending !== null &&
    (typeof pending !== 'string' || !compiled.nights.has(pending))
  ) {
    add('INVALID_STATE', 'state.pendingNextNightId', 'pendingNextNightId 不存在。');
  }

  const night = input.night;
  if (input.phase === 'in-night') {
    if (!isRecord(night)) {
      add('INVALID_STATE', 'state.night', 'in-night 阶段必须包含 night 运行态。');
    } else {
      const nightId = night.nightId;
      if (typeof nightId !== 'string' || !compiled.nights.has(nightId)) {
        add('INVALID_NIGHT_RUNTIME', 'state.night.nightId', '当前夜班不存在。');
      } else {
        const nodeIndex = compiled.nodes.get(nightId);
        if (typeof night.nodeId !== 'string' || !nodeIndex?.has(night.nodeId)) {
          add('INVALID_NIGHT_RUNTIME', 'state.night.nodeId', '当前节点不存在于该夜班。');
        }
        if (!Array.isArray(night.visitedNodeIds)) {
          add('INVALID_NIGHT_RUNTIME', 'state.night.visitedNodeIds', 'visitedNodeIds 必须是数组。');
        } else {
          night.visitedNodeIds.forEach((nodeId, index) => {
            if (typeof nodeId !== 'string' || !nodeIndex?.has(nodeId)) {
              add(
                'INVALID_NIGHT_RUNTIME',
                `state.night.visitedNodeIds[${index}]`,
                '访问记录包含不存在的节点。',
              );
            }
          });
        }
        if (!isIntegerAtLeast(night.decisionsMade, 0)) {
          add('INVALID_NIGHT_RUNTIME', 'state.night.decisionsMade', 'decisionsMade 必须是非负整数。');
        }
      }
    }
    if (pending !== null) {
      add('INVALID_STATE', 'state.pendingNextNightId', 'in-night 阶段 pendingNextNightId 必须为 null。');
    }
    if (nightsCompleted < 1) {
      // 初始夜班允许为 0，这里仅保留字段用于未来约束扩展。
    }
  } else if (night !== null) {
    add('INVALID_STATE', 'state.night', '非 in-night 阶段 night 必须为 null。');
  }
  if (input.phase === 'concluded' && pending !== null) {
    add('INVALID_STATE', 'state.pendingNextNightId', 'concluded 阶段不能有待续夜班。');
  }

  return errors;
}

export function createSaveEnvelope(
  state: GameState,
  compiled: CompiledContentPack,
  savedAt: Date = new Date(),
): SaveEnvelope {
  return {
    format: SAVE_FORMAT,
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt: savedAt.toISOString(),
    packId: compiled.pack.id,
    packVersion: compiled.pack.version,
    state: cloneState(state),
  };
}

export function serializeSave(envelope: SaveEnvelope): string {
  return `${JSON.stringify(envelope, null, 2)}\n`;
}

/**
 * 读取并校验存档。不自动迁移、不信任外部 JSON；失败时返回全部问题。
 */
export function parseSave(
  raw: string,
  compiled: CompiledContentPack,
): SaveParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      errors: [{ code: 'INVALID_JSON', path: '$', message: '存档不是合法 JSON。' }],
    };
  }

  const errors: SaveIssue[] = [];
  const add = (code: string, path: string, message: string): void => {
    errors.push({ code, path, message });
  };
  if (!isRecord(parsed)) {
    add('INVALID_ENVELOPE', '$', '存档顶层必须是对象。');
    return { ok: false, errors };
  }
  if (parsed.format !== SAVE_FORMAT) {
    add('INVALID_SAVE_FORMAT', 'format', `format 必须为 "${SAVE_FORMAT}"。`);
  }
  if (parsed.schemaVersion !== SAVE_SCHEMA_VERSION) {
    add(
      'UNSUPPORTED_SAVE_SCHEMA',
      'schemaVersion',
      `仅支持存档 schemaVersion=${SAVE_SCHEMA_VERSION}。`,
    );
  }
  if (!isNonEmptyString(parsed.savedAt) || Number.isNaN(Date.parse(parsed.savedAt))) {
    add('INVALID_SAVED_AT', 'savedAt', 'savedAt 必须是可解析的时间字符串。');
  }
  if (parsed.packId !== compiled.pack.id) {
    add(
      'PACK_MISMATCH',
      'packId',
      `存档属于内容包 "${String(parsed.packId)}"，当前为 "${compiled.pack.id}"。`,
    );
  }
  if (parsed.packVersion !== compiled.pack.version) {
    add(
      'PACK_VERSION_MISMATCH',
      'packVersion',
      `存档内容包版本为 "${String(parsed.packVersion)}"，当前为 "${compiled.pack.version}"。`,
    );
  }

  const stateErrors = validateStoredState(parsed.state, compiled);
  for (const issue of stateErrors) {
    errors.push({
      code: issue.code,
      path: issue.path === 'state' ? 'state' : `state.${issue.path.replace(/^state\./, '')}`,
      message: issue.message,
    });
  }

  if (errors.length > 0) return { ok: false, errors };
  const envelope = parsed as unknown as SaveEnvelope;
  return { ok: true, envelope, state: cloneState(envelope.state) };
}
