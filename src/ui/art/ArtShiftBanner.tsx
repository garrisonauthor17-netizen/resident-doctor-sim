import edDayScene1280 from '../../assets/slice/illustrations/ed-day-scene-1280.webp';
import edDayScene1920 from '../../assets/slice/illustrations/ed-day-scene-1920.webp';
import { ArtIcon, type ArtIconName } from './ArtIcon';

export type ArtTheme = 'day' | 'night' | 'review';

export interface ArtShiftBannerProps {
  theme: ArtTheme;
  departmentLabel: string;
  shiftLabel: string;
  /** 仅急诊白班、且处于等待选择时使用带环境氛围的白班场景；其余情形不借用该图。 */
  showDayScene?: boolean;
}

const THEME_COPY: Record<
  ArtTheme,
  { eyebrow: string; icon: ArtIconName; note: string }
> = {
  day: {
    eyebrow: 'DAYLIGHT · 白班现场',
    icon: 'handover',
    note: '合成医院场景仅作环境氛围，不承载分诊、诊断或任何医学结论。',
  },
  night: {
    eyebrow: 'NIGHT WATCH · 夜班现场',
    icon: 'clock',
    note: '夜班与白班同等正式；夜间以深色、文字与纸徽章表达，不挪用白班场景。',
  },
  review: {
    eyebrow: 'REVIEW · 复盘时刻',
    icon: 'document',
    note: '复盘是阅读时刻，不是新的处置；不催促、不替代临床判断或医学结论。',
  },
};

/**
 * 职业主线内的氛围带：只呈现当前主题与班次标签，不读写存档，也不参与任何结算。
 * 外层 workbench 保持原深色临床工作台；主题色只作用于这一块局部面板。
 */
export function ArtShiftBanner({
  theme,
  departmentLabel,
  shiftLabel,
  showDayScene = false,
}: ArtShiftBannerProps) {
  const copy = THEME_COPY[theme];
  const withScene = theme === 'day' && showDayScene;
  const classes = [
    'art-shift-banner',
    `art-shift-banner--${theme}`,
    withScene ? 'art-shift-banner--scene' : 'art-shift-banner--paper',
  ].join(' ');

  return (
    <aside
      className={classes}
      data-rd-theme={theme}
      data-art-scene={withScene ? 'ed-day' : 'none'}
      aria-label={`当前氛围：${departmentLabel} · ${shiftLabel}`}
    >
      {withScene ? (
        <picture className="art-shift-banner__picture" aria-hidden="true">
          <source media="(max-width: 720px)" srcSet={edDayScene1280} />
          <img
            src={edDayScene1920}
            width={1920}
            height={768}
            alt=""
            loading="eager"
            decoding="async"
          />
        </picture>
      ) : null}
      <div className="art-shift-banner__copy">
        <p className="art-shift-banner__eyebrow">
          <span className="art-shift-banner__seal" aria-hidden="true">
            <ArtIcon name={copy.icon} />
          </span>
          {copy.eyebrow}
        </p>
        <p className="art-shift-banner__title">
          {departmentLabel}
          <span aria-hidden="true"> · </span>
          {shiftLabel}
        </p>
        <p className="art-shift-banner__note">{copy.note}</p>
      </div>
    </aside>
  );
}
