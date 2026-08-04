import { useEffect, useRef } from 'react';
import { useTheme as useShellTheme } from '@riai/canvas-ui';
import { useTheme as useLegacyTheme } from '@/theme';
import {
  LEGACY_MODE_KEY,
  SHELL_MODE_KEY,
  type ThemeMode,
} from './alignThemeModeStorage';

function persistBoth(mode: ThemeMode) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SHELL_MODE_KEY, mode);
  localStorage.setItem(LEGACY_MODE_KEY, mode);
}

/**
 * Keeps `@riai/canvas-ui` (shell chrome) and legacy web `ThemeProvider` (page
 * content) on the same light/dark mode after the sidebar/header migration.
 *
 * Must render inside **both** providers. On first mount, shell mode wins when
 * they differ (header toggle owns chrome). Later changes from either side are
 * mirrored to the other.
 */
export function ThemeModeBridge() {
  const { mode: shellMode, setMode: setShellMode } = useShellTheme();
  const { mode: legacyMode, setMode: setLegacyMode } = useLegacyTheme();
  const prevShell = useRef<ThemeMode | null>(null);
  const prevLegacy = useRef<ThemeMode | null>(null);

  useEffect(() => {
    // First run: reconcile to shell (chrome owner).
    if (prevShell.current === null) {
      prevShell.current = shellMode;
      prevLegacy.current = shellMode;
      if (legacyMode !== shellMode) {
        setLegacyMode(shellMode);
      }
      persistBoth(shellMode);
      return;
    }

    const shellChanged = shellMode !== prevShell.current;
    const legacyChanged = legacyMode !== prevLegacy.current;

    if (shellChanged) {
      prevShell.current = shellMode;
      prevLegacy.current = shellMode;
      if (legacyMode !== shellMode) {
        setLegacyMode(shellMode);
      }
      persistBoth(shellMode);
      return;
    }

    if (legacyChanged) {
      prevShell.current = legacyMode;
      prevLegacy.current = legacyMode;
      if (shellMode !== legacyMode) {
        setShellMode(legacyMode);
      }
      persistBoth(legacyMode);
    }
  }, [shellMode, legacyMode, setShellMode, setLegacyMode]);

  return null;
}
