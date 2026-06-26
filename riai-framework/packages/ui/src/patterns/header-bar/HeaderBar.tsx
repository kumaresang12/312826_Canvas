import React from "react";
import { cx } from "../../utils/cx";

export interface HeaderBarProps {
  /** Brand/left region (typically the logo) */
  left?: React.ReactNode;
  /** Optional center region (e.g. search, breadcrumbs) */
  center?: React.ReactNode;
  /** Action/right region (theme toggle, notifications, user, etc.) */
  right?: React.ReactNode;
  /** Show the brand gradient stripe at the top edge */
  showBrandStripe?: boolean;
  className?: string;
  "aria-label"?: string;
}

/**
 * Presentational slotted header bar — left / center / right regions.
 *
 * A flexible header layout built with Untitled UI tokens. The shell decides
 * what goes in each slot, so the header can be rearranged or restyled without
 * rewriting wiring. Swap the whole thing by passing a different `header` to
 * <Layout/>, or recompose the slots here.
 *
 * @example
 * ```tsx
 * <HeaderBar
 *   left={<Logo />}
 *   right={<HeaderActions />}
 * />
 * ```
 */
export const HeaderBar: React.FC<HeaderBarProps> = ({
  left,
  center,
  right,
  showBrandStripe = true,
  className,
  "aria-label": ariaLabel = "Primary navigation",
}) => (
  <nav
    aria-label={ariaLabel}
    className={cx(
      "relative flex h-14 w-full shrink-0 items-center px-6",
      "bg-bg-primary font-sans",
      className,
    )}
  >
    {/* Brand gradient stripe — teal→gold along the top edge */}
    {showBrandStripe && (
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brand-600 via-brand-400 to-[#e5c990]"
        aria-hidden="true"
      />
    )}

    {/* Left slot — logo / brand */}
    <div className="flex items-center gap-2">{left}</div>

    {/* Center slot — search, breadcrumbs, etc. (optional) */}
    {center != null && (
      <div className="flex flex-1 items-center justify-center">{center}</div>
    )}

    {/* Right slot — actions */}
    <div className="ml-auto flex items-center gap-3">{right}</div>
  </nav>
);
