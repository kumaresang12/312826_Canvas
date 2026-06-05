import { useMemo } from 'react';

import { useTheme } from '../contexts/ThemeProvider';
import { img } from '../utils/assets';
import type { ThemeMode } from './types';

/**
 * Resolve logo URL from the active themes.ts config (not hardcoded paths).
 */
export function useThemeLogoSrc(mode?: ThemeMode): string {
  const { currentTheme, mode: contextMode } = useTheme();
  const activeMode = mode ?? contextMode;
  const file =
    activeMode === 'dark'
      ? currentTheme.assets.logoDark
      : currentTheme.assets.logoLight;

  return useMemo(() => img(file), [file]);
}

export function useThemeLogoAlt(): string {
  const { currentTheme } = useTheme();
  return currentTheme.assets.logoAlt ?? currentTheme.name;
}
