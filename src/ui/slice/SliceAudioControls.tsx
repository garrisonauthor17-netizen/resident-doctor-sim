import { useState } from 'react';
import {
  SLICE_AUDIO_CHANNEL_LABELS,
  SLICE_AUDIO_CHANNELS,
  SLICE_AUDIO_SCENE_LABELS,
  clampSliceVolume,
  type SliceAudioBinding,
  type SliceAudioScene,
} from './audioContract';

export interface SliceAudioControlsProps {
  audio: SliceAudioBinding;
  /** 当前 UI 场景；省略时回退到绑定里的 scene。仅用于展示/冒烟观测。 */
  scene?: SliceAudioScene;
  className?: string;
}

interface ToggleNotice {
  /** 该反馈对应的 enabled 状态；绑定被外部改变时旧反馈自动失效。 */
  forEnabled: boolean;
  text: string;
}

function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

/**
 * 工作台 HUD 内的音频设置入口（原生 details，非模态、可键盘展开）。
 * - 默认静音；开启/关闭只发生在按钮 onClick 的用户手势里；
 * - 音乐 / 环境声 / 提示音三通道滑块，直接把 0–1 数值交给注入的绑定；
 * - 通过 role=status 文本反馈启停、当前场景与错误，不依赖声音传达信息；
 * - 不读取或更改 prefers-reduced-motion，不用动画传递状态。
 */
export function SliceAudioControls({ audio, scene, className }: SliceAudioControlsProps) {
  const [notice, setNotice] = useState<ToggleNotice | null>(null);
  const available = audio.available !== false;
  const activeScene = scene ?? audio.scene;
  const sceneLabel = SLICE_AUDIO_SCENE_LABELS[activeScene];
  const summaryStatus = !available ? '音频未接入' : audio.enabled ? '声音已开启' : '默认静音';

  let statusText: string;
  if (!available) {
    statusText = '音频引擎尚未接入当前构建，本预览保持静音。';
  } else if (audio.error) {
    statusText = '声音暂时未能播放，可稍后重新点击“开启声音”。';
  } else if (notice && notice.forEnabled === audio.enabled) {
    statusText = notice.text;
  } else if (audio.enabled) {
    statusText = `声音已开启，当前场景：${sceneLabel}。`;
  } else {
    statusText = '默认静音：点击“开启声音”后才会播放。';
  }
  const isError = available && Boolean(audio.error);

  function handleToggle() {
    if (!available) return;
    if (audio.enabled) {
      setNotice({ forEnabled: false, text: '声音已关闭，音量偏好已保留。' });
      audio.toggleFromUserGesture();
    } else {
      setNotice(null);
      audio.toggleFromUserGesture();
    }
  }

  return (
    <details
      className={cx('slice-audio', className)}
      data-slice-audio="true"
      data-audio-enabled={audio.enabled ? 'true' : 'false'}
      data-audio-available={available ? 'true' : 'false'}
      data-audio-scene={activeScene}
    >
      <summary className="slice-audio__summary">
        <span className="slice-audio__summary-main">
          <span className="slice-kicker">声音</span>
          <span className="slice-audio__title">音频设置</span>
        </span>
        <span className="slice-audio__summary-status">
          <span className="slice-audio__dot" aria-hidden="true" />
          {summaryStatus}
        </span>
        <span className="slice-audio__chevron" aria-hidden="true">
          ⌄
        </span>
      </summary>

      <div className="slice-audio__panel">
        <p className="slice-audio__note">
          {available
            ? '声音默认保持静音，只在你点击后播放。切换班次或阶段会同步场景；刷新页面后仍需重新开启。'
            : '当前是界面降级预览：本构建未包含音频引擎，所以不会播放声音；下方混音控件仅作展示，接入后生效。'}
        </p>

        <div className="slice-audio__control-row">
          {available ? (
            <button
              type="button"
              className="slice-btn slice-btn--primary slice-btn--sm slice-audio__toggle"
              data-slice-action="audio-toggle"
              aria-pressed={audio.enabled}
              onClick={handleToggle}
            >
              <span className="slice-audio__toggle-icon" aria-hidden="true">
                {audio.enabled ? '■' : '▶'}
              </span>
              {audio.enabled ? '关闭声音' : '开启声音'}
            </button>
          ) : (
            <span className="slice-audio__unavailable" data-slice-action="audio-unavailable">
              音频引擎未接入 · 不会播放
            </span>
          )}
          <span className="slice-audio__scene">场景：{sceneLabel}</span>
        </div>

        <fieldset className="slice-audio__mix" disabled={!available}>
          <legend>三通道音量</legend>
          {SLICE_AUDIO_CHANNELS.map((channel) => {
            const label = SLICE_AUDIO_CHANNEL_LABELS[channel];
            const rawVolume = audio.volumes[channel];
            const volume = clampSliceVolume(typeof rawVolume === 'number' ? rawVolume : 0);
            const percent = Math.round(volume * 100);
            return (
              <label key={channel} className="slice-audio__channel">
                <span className="slice-audio__channel-head">
                  <span>{label}</span>
                  <span className="slice-audio__percent" aria-hidden="true">
                    {percent}%
                  </span>
                </span>
                <input
                  type="range"
                  disabled={!available}
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  aria-label={`${label}音量`}
                  aria-valuetext={`${percent}%`}
                  data-audio-channel={channel}
                  onChange={(event) => audio.setVolume(channel, Number(event.currentTarget.value))}
                />
              </label>
            );
          })}
        </fieldset>

        <p
          className={cx('slice-audio__feedback', isError && 'slice-audio__feedback--error')}
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-audio-feedback="true"
        >
          {statusText}
        </p>
      </div>
    </details>
  );
}
