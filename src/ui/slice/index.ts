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
export { SliceAudioControls } from './SliceAudioControls';
export type { SliceAudioControlsProps } from './SliceAudioControls';
export { SliceAudioSceneSync } from './SliceAudioSceneSync';
export type { SliceAudioSceneSyncProps } from './SliceAudioSceneSync';
export {
  clampSliceVolume,
  deriveSliceAudioScene,
  SLICE_AUDIO_CHANNELS,
  SLICE_AUDIO_CHANNEL_LABELS,
  SLICE_AUDIO_SCENE_LABELS,
  SLICE_DEFAULT_VOLUMES,
  SLICE_OPTION_AUDIO_EVENT,
  SLICE_SFX_BY_EVENT,
  SLICE_SFX_IDS,
} from './audioContract';
export type {
  SliceAudioBinding,
  SliceAudioChannel,
  SliceAudioScene,
  SliceAudioSceneInput,
  SliceSfxId,
  SliceUiAudioEvent,
} from './audioContract';
export { createSliceSfxPlayer, useSliceSfx } from './audioEvents';
export type { SliceSfxPlayer, SliceSfxPlayerOptions } from './audioEvents';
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
  SliceEducationFieldId,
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
