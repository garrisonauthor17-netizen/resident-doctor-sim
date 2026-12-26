import type { SliceCaseOption, SlicePrototypePhase } from './types';

export type SliceReviewOutcome = 'none' | 'skipped' | 'collapsed';

/**
 * 自包含演示原型的状态。正式接入后，phase / selectedOption / introSeen 由架构层与引擎、
 * 存档负责；reducer 仅用于在不改共享文件的前提下验证“遭遇 → 科普复盘 → 跳过/收起 → 再次查看”的交互。
 */
export interface SlicePrototypeState {
  phase: SlicePrototypePhase;
  selectedId: string | null;
  introSeen: boolean;
  reviewOutcome: SliceReviewOutcome;
}

export type SlicePrototypeAction =
  | { type: 'select'; optionId: string }
  | { type: 'finish-case' }
  | { type: 'reopen' }
  | { type: 'skip' }
  | { type: 'collapse' }
  | { type: 'dismiss-intro' }
  | { type: 'reset' };

export function canSelectSliceOption(option: SliceCaseOption, selectedId: string | null): boolean {
  return !option.disabled && selectedId === null;
}

export function createSlicePrototypeState(
  initialPhase: SlicePrototypePhase,
  initialSelectedOptionId: string | null | undefined,
  firstEnabledId: string | null,
): SlicePrototypeState {
  return {
    phase: initialPhase,
    selectedId:
      initialSelectedOptionId != null
        ? initialSelectedOptionId
        : initialPhase === 'encounter'
          ? null
          : firstEnabledId,
    introSeen: initialPhase === 'closed',
    reviewOutcome: initialPhase === 'closed' ? 'skipped' : 'none',
  };
}

export function slicePrototypeReducer(state: SlicePrototypeState, action: SlicePrototypeAction): SlicePrototypeState {
  switch (action.type) {
    case 'select':
      // 本轮选择只记录一次；已选择或非遭遇阶段一律忽略。
      if (state.phase !== 'encounter' || state.selectedId !== null) return state;
      return { ...state, selectedId: action.optionId };
    case 'finish-case':
      if (state.phase !== 'encounter' || state.selectedId === null) return state;
      return { ...state, phase: 'debrief' };
    case 'reopen':
      if (state.phase !== 'closed') return state;
      return { ...state, phase: 'debrief' };
    case 'skip':
      if (state.phase !== 'debrief') return state;
      return { ...state, phase: 'closed', introSeen: true, reviewOutcome: 'skipped' };
    case 'collapse':
      if (state.phase !== 'debrief') return state;
      return { ...state, phase: 'closed', introSeen: true, reviewOutcome: 'collapsed' };
    case 'dismiss-intro':
      if (state.introSeen) return state;
      return { ...state, introSeen: true };
    case 'reset':
      return { phase: 'encounter', selectedId: null, introSeen: false, reviewOutcome: 'none' };
    default:
      return state;
  }
}
