/**
 * 首波垂直切片 UI 的公共出口（仅原型，未接入 App.tsx）。
 * 样式随组件由使用方引入：`src/styles/slice.css`。
 */
export { SliceWorkbench } from './SliceWorkbench';
export { SliceCaseEncounter } from './SliceCaseEncounter';
export {
  SliceEducationDebrief,
  SLICE_DEBRIEF_FRAMINGS,
  SLICE_EDUCATION_FIELDS,
  SLICE_REVIEW_PRESENTATION,
} from './SliceEducationDebrief';
export { SlicePrototype } from './SlicePrototype';
export {
  buildSliceFixture,
  SLICE_FIXTURE_NOTICE,
  SLICE_PLACEHOLDER_EDUCATION,
} from './fixtures';
export {
  formatSliceLogicalMinute,
  formatSliceRemainingMinute,
  sliceAuthorizationActiveScope,
  sliceAuthorizationLabel,
  sliceShiftKindLabel,
  summarizeSliceTodos,
  SLICE_AUTHORIZATION_LABELS,
  SLICE_AUTHORIZATION_LEGEND,
  SLICE_OPTION_KIND_LABELS,
  SLICE_INFO_TONE_LABELS,
  SLICE_SHIFT_KIND_LABELS,
  SLICE_TODO_STATUS_LABELS,
} from './labels';
export type {
  SliceAuthorizationScope,
  SliceAuthorizationState,
  SliceCaseEncounterProps,
  SliceCaseFeedback,
  SliceCaseInfoItem,
  SliceCaseOption,
  SliceCaseOptionKind,
  SliceCaseUpdate,
  SliceEducationContent,
  SliceEducationDebriefProps,
  SliceEducationSourceRef,
  SliceIdentity,
  SliceLogicalClock,
  SlicePatientSummary,
  SlicePrototypePhase,
  SlicePrototypeProps,
  SliceReviewStatus,
  SliceShiftContext,
  SliceShiftKind,
  SliceSituationSummary,
  SliceTodoItem,
  SliceTodoPriority,
  SliceTodoStatus,
  SliceWorkbenchProps,
} from './types';
