import React from "react";
import { HelpCircle } from "@untitledui/icons";
import { cx } from "../../utils/cx";

export interface SupportIconProps {
  size?: number;
  className?: string;
}

/**
 * Help/support icon using Untitled UI's HelpCircle.
 * Presentational; inherits color via currentColor.
 */
export const SupportIcon: React.FC<SupportIconProps> = ({
  size = 16,
  className,
}) => (
  <HelpCircle
    className={cx("shrink-0", className)}
    width={size}
    height={size}
    aria-hidden="true"
  />
);
