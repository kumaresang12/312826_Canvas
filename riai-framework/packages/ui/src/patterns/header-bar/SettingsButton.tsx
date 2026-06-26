import React from "react";
import { Settings01 } from "@untitledui/icons";
import { cx } from "../../utils/cx";

export interface SettingsButtonProps {
  onClick?: () => void;
  className?: string;
}

/**
 * Settings button for the header. Presentational only — the caller handles
 * the click action (e.g., opening a settings panel or navigating to settings).
 */
export const SettingsButton: React.FC<SettingsButtonProps> = ({
  onClick,
  className,
}) => (
  <button
    type="button"
    aria-label="Settings"
    onClick={onClick}
    className={cx(
      "rounded-lg p-2 text-text-secondary transition-colors",
      "hover:bg-bg-secondary hover:text-text-primary",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
      className,
    )}
  >
    <Settings01 className="size-5" aria-hidden="true" />
  </button>
);
