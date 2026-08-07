import React from 'react';
import { resolveIcon, type IconProps } from '@riai/canvas-ui';
import type { StudioAgentIconId } from '../../types/studio';

/**
 * Prefer @riai/canvas-ui `resolveIcon` when the name is registered.
 * Local stroke SVGs cover Identity icons not yet in the published ICONS map
 * (same currentColor / 1.5 stroke language as canvas-ui icons).
 */

const svgProps = (size: number | string, className?: string, title?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  xmlns: 'http://www.w3.org/2000/svg',
  className,
  role: title ? ('img' as const) : ('presentation' as const),
  'aria-hidden': title ? undefined : true,
  'aria-label': title,
});

const stroke = {
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const MessageHeartIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path
      d="M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.2 0-2.3-.25-3.3-.7L3 21l1.3-5.2A8.4 8.4 0 0 1 3.5 12 8.5 8.5 0 1 1 21 12Z"
      {...stroke}
    />
    <path
      d="M12.2 9.4c-.7-.9-2-.95-2.75-.2-.75.74-.8 2-.15 2.8L12.2 15l2.9-3c.65-.8.6-2.06-.15-2.8-.75-.75-2.05-.7-2.75.2Z"
      {...stroke}
    />
  </svg>
);

const HeartIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path
      d="M12 20.5s-7.5-4.4-7.5-9.7A4.1 4.1 0 0 1 12 8.2a4.1 4.1 0 0 1 7.5 2.6C19.5 16.1 12 20.5 12 20.5Z"
      {...stroke}
    />
  </svg>
);

const ZapIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" {...stroke} />
  </svg>
);

const BarChartIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path d="M4 20V10M10 20V4M16 20v-7M22 20V8" {...stroke} />
  </svg>
);

const StarIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path
      d="M12 3.2 14.4 9h6.1l-4.9 3.7 1.9 5.9L12 15.4 6.5 18.6l1.9-5.9L3.5 9h6.1L12 3.2Z"
      {...stroke}
    />
  </svg>
);

const LightbulbIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path
      d="M9 18h6M10 21h4M8.5 14.5A5.5 5.5 0 1 1 15.5 9a5.4 5.4 0 0 1-2 4.2c-.7.6-1.1 1.3-1.2 2.3H11.7c-.1-1-.5-1.7-1.2-2.3A5.4 5.4 0 0 1 8.5 9"
      {...stroke}
    />
  </svg>
);

const CompassIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <circle cx="12" cy="12" r="9" {...stroke} />
    <path d="m15.5 8.5-2.2 5.8-5.8 2.2 2.2-5.8 5.8-2.2Z" {...stroke} />
  </svg>
);

const RocketIconSvg: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path
      d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"
      {...stroke}
    />
    <path
      d="M12 15 9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"
      {...stroke}
    />
    <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" {...stroke} />
  </svg>
);

const GraduationIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path d="m22 10-10-5L2 10l10 5 10-5Z" {...stroke} />
    <path d="M6 12v5c0 1.1 2.7 3 6 3s6-1.9 6-3v-5" {...stroke} />
    <path d="M22 10v6" {...stroke} />
  </svg>
);

export const ImagePlusIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <rect x="3" y="5" width="14" height="14" rx="2" {...stroke} />
    <circle cx="9" cy="10" r="1.5" {...stroke} />
    <path d="m5.5 16.5 3.2-3.2 2.3 2.3 2.5-3.3L17 16.5" {...stroke} />
    <path d="M17 7h4M19 5v4" {...stroke} />
  </svg>
);

const LOCAL_ICONS: Partial<Record<StudioAgentIconId, React.FC<IconProps>>> = {
  messageHeart: MessageHeartIcon,
  heart: HeartIcon,
  zap: ZapIcon,
  barChart: BarChartIcon,
  star: StarIcon,
  lightbulb: LightbulbIcon,
  compass: CompassIcon,
  rocket: RocketIconSvg,
  graduation: GraduationIcon,
};

/** Resolve an agent icon: canvas-ui registry first, then local stroke SVGs. */
export function resolveStudioAgentIcon(
  id: string,
  props?: IconProps,
): React.ReactElement | null {
  const key = id.trim();
  if (!key) return null;
  const fromFramework = resolveIcon(key, props);
  if (fromFramework) return fromFramework;
  const Local = LOCAL_ICONS[key as StudioAgentIconId];
  return Local ? <Local {...props} /> : null;
}
