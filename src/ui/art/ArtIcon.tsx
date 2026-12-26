import brandMarkUrl from '../../assets/slice/brand/mark.svg';
import clockRaw from '../../assets/slice/icons/clock.svg?raw';
import consultRaw from '../../assets/slice/icons/consult.svg?raw';
import documentRaw from '../../assets/slice/icons/document.svg?raw';
import errorRaw from '../../assets/slice/icons/error.svg?raw';
import handoverRaw from '../../assets/slice/icons/handover.svg?raw';
import infoRaw from '../../assets/slice/icons/info.svg?raw';
import shieldRaw from '../../assets/slice/icons/shield.svg?raw';

/**
 * 仅登记随源码审阅、由 Vite `?raw` 内联的自有图标。
 * 不接收任意 SVG 字符串、网络资源或用户输入；所有路径都由静态 import 固定。
 */
const ICON_SVGS = {
  clock: clockRaw,
  consult: consultRaw,
  document: documentRaw,
  error: errorRaw,
  handover: handoverRaw,
  info: infoRaw,
  shield: shieldRaw,
} as const;

export type ArtIconName = keyof typeof ICON_SVGS;

export { brandMarkUrl };

export interface ArtIconProps {
  name: ArtIconName;
  /** 纯装饰时可省略；需要语义时传入文字标签，组件会暴露 role="img"。 */
  label?: string;
  className?: string;
}

export function ArtIcon({ name, label, className }: ArtIconProps) {
  const classes = ['rd-icon', `rd-icon--${name}`, className].filter(Boolean).join(' ');
  return (
    <span
      className={classes}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      dangerouslySetInnerHTML={{ __html: ICON_SVGS[name] }}
    />
  );
}
