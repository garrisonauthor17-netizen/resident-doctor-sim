import type { CompiledContentPack } from '../content/compile';
import {
  CASE_ENCOUNTER_STAGES,
  RNG_ALGORITHM,
  SAVE_SCHEMA_VERSION,
  cloneState,
  type GameState,
} from '../domain/state';
import { MAX_CASES_PER_POOLED_NIGHT } from '../content/schema';
import {
  CLUE_STATUSES,
  ENDING_KINDS,
  RUN_PHASES,
} from '../domain/types';
import { validateClinicalRunState } from '../clinical/validateState';
import { normalizeLegacyEducationState } from '../engine/engine';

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

function isUint32(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 0xffffffff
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
  const usesScheduler =
    compiled.cases.size > 0 ||
    compiled.pack.scheduler !== undefined ||
    [...compiled.nights.values()].some(
      (night) => night.beats !== undefined && night.beats.length > 0,
    );
  const validateEncounter = (
    raw: unknown,
    path: string,
  ): raw is {
    caseId: string;
    variantId: string;
    phase: string;
    nodeId: string;
    visitedNodeIds: string[];
    decisionsMade: number;
  } => {
    if (!isRecord(raw)) {
      add('INVALID_CASE_ENCOUNTER', path, '病例遭遇必须是对象。');
      return false;
    }
    let valid = true;
    const caseDefinition =
      typeof raw.caseId === 'string' ? compiled.cases.get(raw.caseId) : undefined;
    if (!caseDefinition) {
      add('INVALID_CASE_ENCOUNTER', `${path}.caseId`, '病例 id 未在内容包声明。');
      valid = false;
    }
    const variant =
      caseDefinition && typeof raw.variantId === 'string'
        ? caseDefinition.variants.find((item) => item.id === raw.variantId)
        : undefined;
    if (!variant) {
      add('INVALID_CASE_ENCOUNTER', `${path}.variantId`, '病例变体不存在于该病例。');
      valid = false;
    }
    if (!isNonEmptyString(raw.phase)) {
      add('INVALID_CASE_ENCOUNTER', `${path}.phase`, 'phase 必须是非空字符串。');
      valid = false;
    }
    if (typeof raw.nodeId !== 'string' || !variant?.nodes.some((node) => node.id === raw.nodeId)) {
      add('INVALID_CASE_ENCOUNTER', `${path}.nodeId`, '当前病例节点不存在于该变体。');
      valid = false;
    }
    if (!Array.isArray(raw.visitedNodeIds)) {
      add('INVALID_CASE_ENCOUNTER', `${path}.visitedNodeIds`, 'visitedNodeIds 必须是数组。');
      valid = false;
    } else {
      raw.visitedNodeIds.forEach((nodeId, index) => {
        if (typeof nodeId !== 'string' || !variant?.nodes.some((node) => node.id === nodeId)) {
          add('INVALID_CASE_ENCOUNTER', `${path}.visitedNodeIds[${index}]`, '病例节点不存在于该变体。');
          valid = false;
        }
      });
    }
    if (!isIntegerAtLeast(raw.decisionsMade, 0)) {
      add('INVALID_CASE_ENCOUNTER', `${path}.decisionsMade`, 'decisionsMade 必须是非负整数。');
      valid = false;
    }
    if (raw.stage !== undefined) {
      if (!isOneOf(raw.stage, CASE_ENCOUNTER_STAGES)) {
        add(
          'INVALID_CASE_ENCOUNTER',
          `${path}.stage`,
          `stage 必须是 ${CASE_ENCOUNTER_STAGES.join(' / ')}。`,
        );
        valid = false;
      } else if (raw.stage === 'awaiting-education' && caseDefinition?.education === undefined) {
        add(
          'INVALID_CASE_ENCOUNTER',
          `${path}.stage`,
          'awaiting-education 只能用于声明了 education 的病例。',
        );
        valid = false;
      }
    }
    return valid;
  };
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

    const rng = persistent.rng;
    if (rng === undefined) {
      if (usesScheduler) {
        add('MISSING_RNG_STATE', 'state.persistent.rng', '使用病例调度器的内容包必须保存 RNG 状态。');
      }
    } else if (!isRecord(rng)) {
      add('INVALID_RNG_STATE', 'state.persistent.rng', 'rng 必须是对象。');
    } else {
      if (rng.algorithm !== RNG_ALGORITHM) {
        add('INVALID_RNG_STATE', 'state.persistent.rng.algorithm', `仅支持 ${RNG_ALGORITHM}。`);
      }
      if (!isUint32(rng.seed)) {
        add('INVALID_RNG_STATE', 'state.persistent.rng.seed', 'seed 必须是 uint32。');
      }
      if (!isUint32(rng.state)) {
        add('INVALID_RNG_STATE', 'state.persistent.rng.state', 'state 必须是 uint32。');
      }
      if (!isIntegerAtLeast(rng.draws, 0)) {
        add('INVALID_RNG_STATE', 'state.persistent.rng.draws', 'draws 必须是非负整数。');
      }
    }

    const caseHistory = persistent.caseHistory;
    if (caseHistory === undefined) {
      if (usesScheduler) {
        add('MISSING_CASE_HISTORY', 'state.persistent.caseHistory', '使用病例调度器的内容包必须保存 caseHistory。');
      }
    } else if (!isRecord(caseHistory)) {
      add('INVALID_CASE_HISTORY', 'state.persistent.caseHistory', 'caseHistory 必须是对象。');
    } else {
      for (const [caseId, rawRecord] of Object.entries(caseHistory)) {
        const path = `state.persistent.caseHistory.${caseId}`;
        const caseDefinition = compiled.cases.get(caseId);
        if (!caseDefinition) {
          add('INVALID_CASE_HISTORY', path, `病例 "${caseId}" 未在当前内容包声明。`);
          continue;
        }
        if (!isRecord(rawRecord)) {
          add('INVALID_CASE_HISTORY', path, '病例历史记录必须是对象。');
          continue;
        }
        if (rawRecord.caseId !== caseId) {
          add('INVALID_CASE_HISTORY', `${path}.caseId`, 'caseId 必须与键名一致。');
        }
        if (!isIntegerAtLeast(rawRecord.timesEncountered, 1)) {
          add('INVALID_CASE_HISTORY', `${path}.timesEncountered`, 'timesEncountered 必须是 >=1 的整数。');
        }
        if (
          !isIntegerAtLeast(rawRecord.lastNightNumber, 1) ||
          rawRecord.lastNightNumber > nightsCompleted + 1
        ) {
          add('INVALID_CASE_HISTORY', `${path}.lastNightNumber`, 'lastNightNumber 超出已到达的夜序。');
        }
        if (
          typeof rawRecord.lastVariantId !== 'string' ||
          !caseDefinition.variants.some((variant) => variant.id === rawRecord.lastVariantId)
        ) {
          add('INVALID_CASE_HISTORY', `${path}.lastVariantId`, 'lastVariantId 不属于该病例。');
        }
      }
    }

    const facts = persistent.facts;
    if (facts === undefined) {
      if (usesScheduler) {
        add('MISSING_FACT_TABLE', 'state.persistent.facts', '使用病例调度器的内容包必须保存 facts 表。');
      }
    } else if (!isRecord(facts)) {
      add('INVALID_FACT_TABLE', 'state.persistent.facts', 'facts 必须是对象。');
    } else {
      for (const [factId, value] of Object.entries(facts)) {
        if (!compiled.facts.has(factId)) {
          add('UNKNOWN_FACT_IN_SAVE', `state.persistent.facts.${factId}`, `存档包含未声明的事实 "${factId}"。`);
        }
        if (typeof value !== 'boolean') {
          add('INVALID_FACT_VALUE', `state.persistent.facts.${factId}`, '事实值必须是布尔值。');
        }
      }
      if (usesScheduler || compiled.facts.size > 0) {
        for (const factId of compiled.facts.keys()) {
          if (!hasOwn(facts, factId)) {
            add('MISSING_FACT', `state.persistent.facts.${factId}`, `缺少事实 "${factId}"。`);
          }
        }
      }
    }
  }

  // D-023：可选的病例后科普复盘账本。旧档没有此字段；只接受已声明 education
  // 的病例邀请，且邀请保存的是已经结算完成的遭遇快照。
  const education = input.education;
  if (education !== undefined) {
    if (!isRecord(education)) {
      add('INVALID_EDUCATION_STATE', 'state.education', 'education 必须是对象。');
    } else {
      const pendingOffers = education.pending;
      if (!Array.isArray(pendingOffers)) {
        add('INVALID_EDUCATION_STATE', 'state.education.pending', 'pending 必须是数组。');
      } else {
        pendingOffers.forEach((offer, index) => {
          const path = `state.education.pending[${index}]`;
          if (!isRecord(offer)) {
            add('INVALID_EDUCATION_STATE', path, '待展示复盘邀请必须是对象。');
            return;
          }
          if (validateEncounter(offer.encounter, `${path}.encounter`)) {
            const encounter = offer.encounter;
            if ((encounter as unknown as Record<string, unknown>).stage !== undefined) {
              add(
                'INVALID_EDUCATION_STATE',
                `${path}.encounter.stage`,
                '已结算的复盘遭遇快照不应含 stage。',
              );
            }
            const definition = compiled.cases.get(encounter.caseId);
            if (definition && definition.education === undefined) {
              add(
                'INVALID_EDUCATION_STATE',
                `${path}.encounter.caseId`,
                '没有声明 education 的病例不能进入复盘队列。',
              );
            }
          }
          if (
            typeof offer.nightId !== 'string' ||
            !compiled.nights.has(offer.nightId)
          ) {
            add('INVALID_EDUCATION_STATE', `${path}.nightId`, '复盘来源夜班不存在。');
          }
          if (
            !isIntegerAtLeast(offer.nightNumber, 1) ||
            offer.nightNumber > nightsCompleted + 1
          ) {
            add(
              'INVALID_EDUCATION_STATE',
              `${path}.nightNumber`,
              '复盘来源夜序号超出已到达范围。',
            );
          }
        });
      }
      if (typeof education.introSeen !== 'boolean') {
        add('INVALID_EDUCATION_STATE', 'state.education.introSeen', 'introSeen 必须是布尔值。');
      }
      for (const field of ['acknowledgedCount', 'skippedCount'] as const) {
        if (!isIntegerAtLeast(education[field], 0)) {
          add(
            'INVALID_EDUCATION_STATE',
            `state.education.${field}`,
            `${field} 必须是非负整数。`,
          );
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
        const nightDefinition = compiled.nights.get(nightId)!;
        const beats = nightDefinition.beats ?? [];
        const hasBeats = beats.length > 0;
        const nodeIndex = compiled.nodes.get(nightId);
        let activeNodeId: string | null = null;
        if (hasBeats) {
          const schedule = night.schedule;
          if (!isRecord(schedule)) {
            add(
              'INVALID_NIGHT_RUNTIME',
              'state.night.schedule',
              '含 beats 的夜班必须保存 schedule 运行态。',
            );
          } else {
            const beatIndex = schedule.beatIndex;
            const beat =
              isIntegerAtLeast(beatIndex, 0) && beatIndex < beats.length
                ? beats[beatIndex]
                : undefined;
            if (!beat) {
              add('INVALID_NIGHT_RUNTIME', 'state.night.schedule.beatIndex', 'beatIndex 超出本夜拍点范围。');
            }
            const target = schedule.caseDrawTarget;
            const targetValid =
              target === null ||
              (isIntegerAtLeast(target, 2) && target <= MAX_CASES_PER_POOLED_NIGHT);
            if (!targetValid) {
              add(
                'INVALID_NIGHT_RUNTIME',
                'state.night.schedule.caseDrawTarget',
                'caseDrawTarget 必须是 null 或 2–4 的整数。',
              );
            }
            const casesDrawn = schedule.casesDrawn;
            const drawnValid =
              isIntegerAtLeast(casesDrawn, 0) && casesDrawn <= MAX_CASES_PER_POOLED_NIGHT;
            if (!drawnValid) {
              add('INVALID_NIGHT_RUNTIME', 'state.night.schedule.casesDrawn', 'casesDrawn 必须是 0–4 的整数。');
            }
            if (targetValid && drawnValid && target !== null && casesDrawn > target) {
              add('INVALID_NIGHT_RUNTIME', 'state.night.schedule.casesDrawn', 'casesDrawn 不能超过整夜目标。');
            }
            const active = schedule.activeCase;
            if (active !== null) {
              if (validateEncounter(active, 'state.night.schedule.activeCase')) {
                activeNodeId = active.nodeId as string;
                if (beat?.kind !== 'case-pool') {
                  add('INVALID_NIGHT_RUNTIME', 'state.night.schedule.activeCase', '固定拍点不能保留活动病例。');
                } else if (active.phase !== beat.phase) {
                  add('INVALID_NIGHT_RUNTIME', 'state.night.schedule.activeCase.phase', '活动病例 phase 与当前拍点不一致。');
                }
              }
            }
            let pendingCount = 0;
            if (!Array.isArray(schedule.pendingCases)) {
              add('INVALID_NIGHT_RUNTIME', 'state.night.schedule.pendingCases', 'pendingCases 必须是数组。');
            } else {
              pendingCount = schedule.pendingCases.length;
              schedule.pendingCases.forEach((rawEncounter, index) => {
                const path = `state.night.schedule.pendingCases[${index}]`;
                if (!isRecord(rawEncounter)) {
                  add('INVALID_CASE_ENCOUNTER', path, '待执行病例必须是对象。');
                  return;
                }
                const caseDefinition =
                  typeof rawEncounter.caseId === 'string' ? compiled.cases.get(rawEncounter.caseId) : undefined;
                if (!caseDefinition) {
                  add('INVALID_CASE_ENCOUNTER', `${path}.caseId`, '病例 id 未在内容包声明。');
                } else if (
                  typeof rawEncounter.variantId !== 'string' ||
                  !caseDefinition.variants.some((variant) => variant.id === rawEncounter.variantId)
                ) {
                  add('INVALID_CASE_ENCOUNTER', `${path}.variantId`, '病例变体不存在于该病例。');
                }
                if (!isNonEmptyString(rawEncounter.phase)) {
                  add('INVALID_CASE_ENCOUNTER', `${path}.phase`, 'phase 必须是非空字符串。');
                } else if (beat?.kind === 'case-pool' && rawEncounter.phase !== beat.phase) {
                  add('INVALID_CASE_ENCOUNTER', `${path}.phase`, '待执行病例 phase 与当前拍点不一致。');
                }
              });
            }
            if (active !== null && pendingCount > 0 && beat?.kind !== 'case-pool') {
              add('INVALID_NIGHT_RUNTIME', 'state.night.schedule.pendingCases', '固定拍点不能保留待执行病例。');
            }
            if (pendingCount > 0 && active === null) {
              add('INVALID_NIGHT_RUNTIME', 'state.night.schedule.pendingCases', '有待执行病例时必须存在活动病例。');
            }
            if ((active !== null || pendingCount > 0) && drawnValid) {
              const inFlight = pendingCount + (active !== null ? 1 : 0);
              if (casesDrawn < inFlight) {
                add('INVALID_NIGHT_RUNTIME', 'state.night.schedule.casesDrawn', 'casesDrawn 小于活动与待执行病例数。');
              }
              if (target === null) {
                add('INVALID_NIGHT_RUNTIME', 'state.night.schedule.caseDrawTarget', '已有病例遭遇时整夜目标不能为 null。');
              }
            }
            if (target === null && drawnValid && (casesDrawn !== 0 || active !== null || pendingCount > 0)) {
              add('INVALID_NIGHT_RUNTIME', 'state.night.schedule.caseDrawTarget', '尚未抽取时 casesDrawn、病例队列必须为空。');
            }
            if (beat?.kind === 'case-pool' && active === null) {
              if (beat.fallbackNodeId === undefined) {
                add('INVALID_NIGHT_RUNTIME', 'state.night.schedule.activeCase', '病例池无可回退节点时必须存在活动病例。');
              } else if (night.nodeId !== beat.fallbackNodeId) {
                add('INVALID_NIGHT_RUNTIME', 'state.night.nodeId', '无活动病例时必须位于当前拍点的回退节点。');
              }
            }
          }
        } else if (night.schedule !== undefined) {
          add('INVALID_NIGHT_RUNTIME', 'state.night.schedule', '不含 beats 的夜班不应保存 schedule。');
        }

        const isFixedNode =
          typeof night.nodeId === 'string' && nodeIndex?.has(night.nodeId) === true;
        if (activeNodeId !== null) {
          if (night.nodeId !== activeNodeId) {
            add('INVALID_NIGHT_RUNTIME', 'state.night.nodeId', '存在活动病例时，当前节点必须等于活动病例节点。');
          }
        } else if (!isFixedNode) {
          add('INVALID_NIGHT_RUNTIME', 'state.night.nodeId', '当前节点不存在于该夜班。');
        }
        if (!Array.isArray(night.visitedNodeIds)) {
          add('INVALID_NIGHT_RUNTIME', 'state.night.visitedNodeIds', 'visitedNodeIds 必须是数组。');
        } else {
          night.visitedNodeIds.forEach((nodeId, index) => {
            const knownCaseNode =
              hasBeats &&
              typeof nodeId === 'string' &&
              [...compiled.cases.values()].some((caseDefinition) =>
                caseDefinition.variants.some((variant) =>
                  variant.nodes.some((node) => node.id === nodeId),
                ),
              );
            if (typeof nodeId !== 'string' || (!nodeIndex?.has(nodeId) && !knownCaseNode)) {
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
  if (compiled.clinical !== undefined) {
    if (input.clinical === undefined) {
      add('MISSING_CLINICAL_STATE', 'state.clinical', '含 clinical 目录的内容包必须保存临床运行态。');
    } else {
      for (const issue of validateClinicalRunState(input.clinical, compiled.clinical)) {
        errors.push({ code: issue.code, path: `state.${issue.path}`, message: issue.message });
      }
    }
  } else if (input.clinical !== undefined) {
    add('UNKNOWN_CLINICAL_STATE', 'state.clinical', '当前内容包未声明 clinical 目录，不能载入临床运行态。');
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
 * 读取并校验存档。不信任外部 JSON；失败时返回全部问题。
 * D-023 唯一自动兼容迁移：v0.9.0 旧档的 awaiting-education 强制门控会被
 * 转换为一次待展示科普邀请，并按新规则完成该遭遇（不重放效果）。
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
  let envelope = parsed as unknown as SaveEnvelope;
  let state = envelope.state;
  if (state.night?.schedule?.activeCase?.stage === 'awaiting-education') {
    try {
      state = normalizeLegacyEducationState(state, compiled);
      envelope = { ...envelope, state: cloneState(state) };
    } catch (error) {
      return {
        ok: false,
        errors: [
          {
            code: 'LEGACY_EDUCATION_MIGRATION_FAILED',
            path: 'state.night.schedule.activeCase',
            message: error instanceof Error ? error.message : '旧版科普门控迁移失败。',
          },
        ],
      };
    }
  }
  return { ok: true, envelope, state: cloneState(state) };
}
