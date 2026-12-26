import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useSliceAudio } from '@slice-audio-runtime';
import '../../styles/slice.css';
import './preview.css';
import { SlicePrototype } from './SlicePrototype';
import type { SlicePrototypePhase, SliceShiftKind } from './types';

type PreviewSelection = 'auto' | 'first-line' | 'escalation' | 'consult' | 'todo';

type PreviewState = {
  phase: SlicePrototypePhase;
  shift: SliceShiftKind;
  selection: PreviewSelection;
  fontScale: number | null;
  fontFamily: 'sans' | 'serif';
  highContrast: boolean;
};

type PreviewLaunchState = Pick<PreviewState, 'phase' | 'shift' | 'selection'>;

const STORAGE_KEY = 'resident-ui-slice-preview-v1';
const PHASE_VALUES: SlicePrototypePhase[] = ['encounter', 'debrief', 'closed'];
const SELECTION_VALUES: PreviewSelection[] = ['auto', 'first-line', 'escalation', 'consult', 'todo'];

const FALLBACK_STATE: PreviewState = {
  phase: 'encounter',
  shift: 'night',
  selection: 'auto',
  fontScale: null,
  fontFamily: 'sans',
  highContrast: false,
};

function normalizeLaunch(value: unknown): PreviewLaunchState | null {
  if (!value || typeof value !== 'object') return null;
  const input = value as Record<string, unknown>;
  return {
    phase: PHASE_VALUES.includes(input.phase as SlicePrototypePhase)
      ? (input.phase as SlicePrototypePhase)
      : 'encounter',
    shift: input.shift === 'day' ? 'day' : 'night',
    selection: SELECTION_VALUES.includes(input.selection as PreviewSelection)
      ? (input.selection as PreviewSelection)
      : 'auto',
  };
}

function readFullState(): PreviewState {
  try {
    const raw = new URLSearchParams(window.location.search).get('state');
    if (!raw) return FALLBACK_STATE;
    const input = JSON.parse(raw) as Record<string, unknown>;
    const launch = normalizeLaunch(input) ?? FALLBACK_STATE;
    return {
      ...launch,
      fontScale:
        typeof input.fontScale === 'number' && Number.isFinite(input.fontScale)
          ? Math.min(2, Math.max(1, input.fontScale))
          : null,
      fontFamily: input.fontFamily === 'serif' ? 'serif' : 'sans',
      highContrast: input.highContrast === true,
    };
  } catch {
    return FALLBACK_STATE;
  }
}

function readHashLaunch(): PreviewLaunchState | null {
  try {
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) return null;
    return normalizeLaunch(JSON.parse(decodeURIComponent(raw)));
  } catch {
    return null;
  }
}

function applyPreferences(state: PreviewState, showBar: boolean) {
  if (state.fontScale !== null && state.fontScale !== 1) {
    document.documentElement.style.fontSize = `${Math.round(state.fontScale * 100)}%`;
  } else {
    document.documentElement.style.removeProperty('font-size');
  }
  document.documentElement.dataset.previewFont = state.fontFamily;
  document.documentElement.dataset.previewContrast = state.highContrast ? 'high' : 'normal';
  document.body.dataset.previewBar = showBar ? 'on' : 'off';
}

function optionIdFor(selection: PreviewSelection): string | undefined {
  if (selection === 'auto') return undefined;
  return selection;
}

function PreviewApp() {
  const showBar = new URLSearchParams(window.location.search).get('bar') !== '0';
  const audio = useSliceAudio();
  const [state, setState] = useState<PreviewState>(() => {
    const hash = readHashLaunch();
    return hash ? { ...readFullState(), ...hash } : readFullState();
  });
  const [mountKey, setMountKey] = useState(0);

  useEffect(() => {
    applyPreferences(state, showBar);
  }, [state, showBar]);

  useEffect(() => {
    const onHashChange = () => {
      const hash = readHashLaunch();
      if (!hash) return;
      setState((previous) => ({ ...previous, ...hash }));
      setMountKey((value) => value + 1);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // 仅预览用的本地偏好存储；在部分 file:// 或隐私模式下不可用，忽略即可。
    }
  }, [state]);

  function update<K extends keyof PreviewState>(key: K, value: PreviewState[K], remount = true) {
    setState((previous) => ({ ...previous, [key]: value }));
    if (remount) setMountKey((value) => value + 1);
  }

  function setPhase(phase: SlicePrototypePhase) {
    setState((previous) => ({
      ...previous,
      phase,
      selection: phase === 'encounter' ? 'auto' : previous.selection,
    }));
    setMountKey((value) => value + 1);
  }

  function updateSelection(selection: PreviewSelection) {
    setState((previous) => ({ ...previous, selection }));
    setMountKey((value) => value + 1);
  }

  function reset() {
    setState(FALLBACK_STATE);
    setMountKey((value) => value + 1);
  }

  return (
    <>
      <SlicePrototype
        key={mountKey}
        initialPhase={state.phase}
        initialShiftKind={state.shift === 'day' ? 'day' : 'night'}
        initialSelectedOptionId={optionIdFor(state.selection)}
        audio={audio}
      />

      {showBar ? (
        <aside className="preview-bar" aria-label="原型预览控制台（仅开发使用）">
          <div className="preview-bar__group">
            <span className="preview-bar__brand" aria-hidden="true">
              DEV
            </span>
            <span className="preview-bar__note">预览夹具 · 不接入 App / 不写存档</span>
          </div>

          <div className="preview-bar__group" role="group" aria-label="起始阶段">
            <span className="preview-bar__label" aria-hidden="true">
              起始阶段
            </span>
            <button type="button" aria-pressed={state.phase === 'encounter'} onClick={() => setPhase('encounter')}>
              遭遇
            </button>
            <button type="button" aria-pressed={state.phase === 'debrief'} onClick={() => setPhase('debrief')}>
              科普复盘
            </button>
            <button type="button" aria-pressed={state.phase === 'closed'} onClick={() => setPhase('closed')}>
              已跳过/小结
            </button>
          </div>

          <div className="preview-bar__group" role="group" aria-label="夹具班次">
            <span className="preview-bar__label" aria-hidden="true">
              夹具班次
            </span>
            <button
              type="button"
              aria-pressed={state.shift === 'night'}
              onClick={() => update('shift', 'night')}
            >
              夜班 · 急诊
            </button>
            <button type="button" aria-pressed={state.shift === 'day'} onClick={() => update('shift', 'day')}>
              白班 · 心内科
            </button>
          </div>

          <label className="preview-bar__select">
            <span>预选选项</span>
            <select
              value={state.selection}
              onChange={(event) => updateSelection(event.target.value as PreviewSelection)}
            >
              <option value="auto">自动（遭遇不预选）</option>
              <option value="first-line">授权内一线</option>
              <option value="escalation">请示审签</option>
              <option value="consult">会诊</option>
              <option value="todo">加入待办</option>
            </select>
          </label>

          <div className="preview-bar__group" role="group" aria-label="缩放预览">
            <span className="preview-bar__label" aria-hidden="true">
              缩放
            </span>
            <button type="button" aria-pressed={state.fontScale === null} onClick={() => update('fontScale', null, false)}>
              100%
            </button>
            <button type="button" aria-pressed={state.fontScale === 1.5} onClick={() => update('fontScale', 1.5, false)}>
              150%
            </button>
            <button type="button" aria-pressed={state.fontScale === 2} onClick={() => update('fontScale', 2, false)}>
              200%
            </button>
          </div>

          <div className="preview-bar__group" role="group" aria-label="阅读模拟">
            <span className="preview-bar__label" aria-hidden="true">
              阅读
            </span>
            <button
              type="button"
              aria-pressed={state.fontFamily === 'serif'}
              onClick={() => update('fontFamily', state.fontFamily === 'serif' ? 'sans' : 'serif', false)}
            >
              衬线正文
            </button>
            <button
              type="button"
              aria-pressed={state.highContrast}
              onClick={() => update('highContrast', !state.highContrast, false)}
            >
              高对比
            </button>
          </div>

          <button type="button" className="preview-bar__reset" onClick={reset}>
            重置演示
          </button>
        </aside>
      ) : null}
    </>
  );
}

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <StrictMode>
      <PreviewApp />
    </StrictMode>,
  );
}
