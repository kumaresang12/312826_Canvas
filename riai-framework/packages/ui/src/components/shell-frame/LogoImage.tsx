import React from 'react';
import { img } from '../../assets';
import type { ThemeMode } from '../../theme';

export interface LogoImageProps {
  /** Current theme mode — selects the light/dark logo variant */
  mode: ThemeMode;
  /** Light-mode logo URL; defaults to the bundled RIAI logo */
  lightSrc?: string;
  /** Dark-mode logo URL; defaults to lightSrc, then the bundled RIAI dark logo */
  darkSrc?: string;
  /** CSS height (defaults to the header logo token) */
  height?: string | number;
  className?: string;
  alt?: string;
}

/**
 * Theme-aware logo image. Presentational only — no router or auth. Defaults to
 * the bundled REINVENTION.AI wordmark, but a host app can pass its own
 * lightSrc/darkSrc (see ShellBranding) so e.g. an "ump" app shows its own logo.
 */
export const LogoImage: React.FC<LogoImageProps> = ({
  mode,
  lightSrc,
  darkSrc,
  height = 'var(--size-header-logo)',
  className,
  alt = 'REINVENTION.AI',
}) => {
  const light = lightSrc ?? img('re-ai-full-logo.svg');
  const dark = darkSrc ?? lightSrc ?? img('re-ai-full-logo-dark.svg');
  return (
    <img
      src={mode === 'dark' ? dark : light}
      alt={alt}
      className={className}
      style={{ height, width: 'auto', display: 'block' }}
    />
  );
};
