import React from 'react';
import { img } from '../../assets';
import type { ThemeMode } from '../../theme';

export interface ThemeToggleButtonProps {
  /** Current theme mode */
  mode: ThemeMode;
  /** Called when the user toggles the mode */
  onToggle: () => void;
  className?: string;
}

/**
 * Light/dark theme toggle button. Presentational only — the caller owns the
 * theme state. Renders the sun icon in dark mode and the moon icon in light
 * mode, matching web/src/components/Header.tsx.
 */
export const ThemeToggleButton: React.FC<ThemeToggleButtonProps> = ({
  mode,
  onToggle,
  className,
}) => (
  <button
    type="button"
    aria-label="Toggle dark mode"
    aria-pressed={mode === 'dark'}
    className={['canvas-header-action-btn', className].filter(Boolean).join(' ')}
    onClick={onToggle}
  >
    <img
      src={mode === 'dark' ? img('sun.svg') : img('moon.svg')}
      alt=""
      aria-hidden="true"
      width={20}
      height={20}
    />
  </button>
);
