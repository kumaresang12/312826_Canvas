import React from 'react';
import { componentOverrideRegistry } from '../../overrides/services/ComponentOverrideRegistry';
import { img } from '../../assets';
import { useTheme } from '../../theme';

export interface HeroBackgroundProps {
  /** Light-mode hero image URL (defaults to the bundled RIAI home-bg) */
  lightSrc?: string;
  /** Dark-mode hero image URL (defaults to the bundled RIAI home-bg-dark) */
  darkSrc?: string;
  className?: string;
}

/**
 * Centered hero/empty-state image, shown behind content on full-screen
 * (centered / full-bleed) layouts — ported from the RIAI web home/playground
 * backdrop (object-contain, centred). Theme-aware; core but overrideable via
 * the componentOverrideRegistry ('HeroBackground').
 */
export const HeroBackground: React.FC<HeroBackgroundProps> = (props) => {
  const Override = componentOverrideRegistry.resolve<Record<string, unknown>>(
    'HeroBackground',
  ) as React.ComponentType<HeroBackgroundProps> | null;
  if (Override) return <Override {...props} />;

  const { mode } = useTheme();
  const src =
    mode === 'dark'
      ? props.darkSrc ?? img('home-bg-dark.svg')
      : props.lightSrc ?? img('home-bg.svg');

  return (
    <div
      className={['canvas-hero-bg', props.className].filter(Boolean).join(' ')}
      aria-hidden="true"
    >
      <img src={src} alt="" />
    </div>
  );
};
