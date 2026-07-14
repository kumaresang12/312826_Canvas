import React, { useState } from "react";
import { ChevronDownIcon } from "../../icons";
import { cx } from "../../utils/cx";

export interface SidebarSectionProps {
  title: string;
  /** Start expanded (default: true). */
  defaultOpen?: boolean;
  /** Optional content rendered in the header to the right of the title (e.g., a + button). */
  headerAction?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

/**
 * Collapsible sidebar accordion section.
 * Renders a labelled header with a rotating chevron; clicking toggles visibility of children.
 * Part of @riai/canvas-ui (no router/auth deps) — shell wires data on top.
 *
 * Aligned with Untitled UI design system:
 * - 36px max height header, 8px padding, 6px border radius
 * - 16px chevron icon that rotates on toggle
 * - Semantic tokens for colors
 */
export const SidebarSection: React.FC<SidebarSectionProps> = ({
  title,
  defaultOpen = true,
  headerAction,
  children,
  className,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={cx("flex flex-col w-full", className)}>
      {/* Section header — flex row with toggle button + optional action */}
      <div className="flex items-center w-full">
        {/* Toggle button — takes available space */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={cx(
            // Layout
            "flex items-center gap-2 flex-1 min-w-0",
            // Sizing — matches nav item base from Figma
            "max-h-9 p-2",
            // Shape
            "rounded-md",
            // Typography — 14px, line-height 20px, normal weight
            "text-sm leading-5 font-normal",
            // Colors — semantic tokens
            "text-[var(--color-text-secondary)]",
            "bg-transparent",
            // Interactive
            "cursor-pointer border-none text-left",
            // Transitions
            "transition-colors duration-150 ease-out",
            // Hover state
            "hover:bg-[var(--color-bg-secondary)] hover:text-[var(--color-text-secondary)]",
          )}
        >
          {/* Title — flex-1 with ellipsis */}
          <span className="flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">
            {title}
          </span>

          {/* Chevron — 16px, rotates when open */}
          <ChevronDownIcon
            size={16}
            className={cx(
              "flex-shrink-0 text-[var(--color-fg-quaternary)]",
              "transition-transform duration-150 ease-out",
              open && "rotate-180",
            )}
          />
        </button>

        {/* Header action — e.g., + button */}
        {headerAction && (
          <span className="flex-shrink-0 flex items-center">
            {headerAction}
          </span>
        )}
      </div>

      {/* Section content — visible when open */}
      {open && <div className="flex flex-col gap-px pb-1">{children}</div>}
    </div>
  );
};
