/** canvas-ui ThemeProvider persistence key */
export const SHELL_MODE_KEY = 'app-mode';

/** legacy web ThemeProvider persistence key */
export const LEGACY_MODE_KEY = 'app-theme-mode';

export type ThemeMode = 'light' | 'dark';

export function isThemeMode(value: string | null | undefined): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

/**
 * Align shell + legacy mode keys before either ThemeProvider reads localStorage.
 * Prefers the shell key (chrome owner after sidebar/header migration); falls back
 * to the legacy key; defaults to light. Always writes both so they stay paired.
 */
export function alignThemeModeStorage(
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): ThemeMode {
  const shell = storage.getItem(SHELL_MODE_KEY);
  const legacy = storage.getItem(LEGACY_MODE_KEY);
  const mode: ThemeMode = isThemeMode(shell)
    ? shell
    : isThemeMode(legacy)
      ? legacy
      : 'light';

  storage.setItem(SHELL_MODE_KEY, mode);
  storage.setItem(LEGACY_MODE_KEY, mode);
  return mode;
}
