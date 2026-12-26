export type GameRuleErrorCode =
  | 'NOT_IN_NIGHT'
  | 'NODE_NOT_FOUND'
  | 'NIGHT_NOT_FOUND'
  | 'CHOICE_NOT_FOUND'
  | 'CHOICE_LOCKED'
  | 'NOT_OPEN_ENDED'
  | 'NO_PENDING_NIGHT'
  | 'UNKNOWN_VARIABLE'
  | 'UNKNOWN_RELATIONSHIP'
  | 'UNKNOWN_CLUE'
  | 'UNKNOWN_FACT'
  | 'UNKNOWN_EFFECT'
  | 'INVALID_CONDITION'
  | 'INVALID_STATE'
  | 'EFFECT_TYPE_MISMATCH'
  | 'CLUE_NOT_DISCOVERED'
  | 'INVALID_CASE_ENCOUNTER'
  | 'EDUCATION_NOT_ACKNOWLEDGED'
  | 'NO_PENDING_EDUCATION'
  | 'INVALID_CASE_COUNT'
  | 'INVALID_SEED';

export class GameRuleError extends Error {
  readonly code: GameRuleErrorCode;

  constructor(code: GameRuleErrorCode, message: string) {
    super(message);
    this.name = 'GameRuleError';
    this.code = code;
  }
}
