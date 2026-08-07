import React from 'react';
import { Moon01, Sun } from '@untitledui/icons';
import { useTheme } from '@riai/canvas-ui';

/**
 * TEMPORARY (design alignment) — delete this file and switch AppHeader back to
 * `@riai/canvas-ui` `ThemeToggleButton` once Framework ships a currentColor /
 * properly themed theme toggle (and AppHeader chrome is handled properly).
 *
 * Inline Untitled UI moon-01 / sun with currentColor so stroke matches the bell;
 * canvas-ui ThemeToggleButton still loads moon/sun as image assets with hardcoded
 * strokes that wash out on light chrome.
 */
export const HeaderThemeToggle: React.FC = () => {
  const { mode, setMode } = useTheme();
  const isDark = mode === 'dark';

  return (
    <button
      type="button"
      className="canvas-header-action-btn"
      aria-label="Toggle dark mode"
      aria-pressed={isDark}
      onClick={() => setMode(isDark ? 'light' : 'dark')}
    >
      {isDark ? (
        <Sun
          size={20}
          color="currentColor"
          strokeWidth={1.6}
          aria-hidden="true"
        />
      ) : (
        <Moon01
          size={20}
          color="currentColor"
          strokeWidth={1.6}
          aria-hidden="true"
        />
      )}
    </button>
  );
};
