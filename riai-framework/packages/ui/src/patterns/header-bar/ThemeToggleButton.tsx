import React from "react";
import { Sun, Moon01 } from "@untitledui/icons";
import { cx } from "../../utils/cx";
import type { ThemeMode } from "../../theme";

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
 * mode.
 */
export const ThemeToggleButton: React.FC<ThemeToggleButtonProps> = ({
  mode,
  onToggle,
  className,
}) => {
  const Icon = mode === "dark" ? Sun : Moon01;

  return (
    <button
      type="button"
      aria-label="Toggle dark mode"
      aria-pressed={mode === "dark"}
      onClick={onToggle}
      className={cx(
        "rounded-lg p-2 text-text-secondary transition-colors",
        "hover:bg-bg-secondary hover:text-text-primary",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
        className,
      )}
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  );
};
