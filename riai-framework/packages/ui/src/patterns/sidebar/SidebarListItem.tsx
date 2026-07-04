import React from "react";
import { cx } from "../../utils/cx";

export interface SidebarListItemProps {
  /** Main label — string for text, or a ReactNode (e.g. an <input> during rename). */
  label: React.ReactNode;
  /** Icon element rendered in the 20×20 icon cell. */
  icon?: React.ReactNode;
  isActive?: boolean;
  /** Indents the item one level (for nested chats under a project). */
  indent?: boolean;
  /** Slot for trailing content (expand toggle, ⋯ menu trigger). Hidden until hover. */
  trailing?: React.ReactNode;
  /** Force trailing to stay visible (use when context menu is open). */
  menuOpen?: boolean;
  /** Visually de-emphasises the item — use for read-only or non-actionable entries. */
  muted?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * Generic sidebar list row: [icon | label | trailing].
 * Part of @riai/canvas-ui (no router/auth deps) — shell section components compose on top.
 *
 * - `trailing` is hidden until hover (or when `menuOpen` is true).
 * - `indent` adds padding-left for nested hierarchy (project → chats).
 *
 * Aligned with Untitled UI design system:
 * - 36px max height, 8px padding, 6px border radius
 * - 20px icon, 8px gap to label
 * - Semantic tokens for colors
 */
export const SidebarListItem: React.FC<SidebarListItemProps> = ({
  label,
  icon,
  isActive,
  indent,
  trailing,
  menuOpen,
  muted,
  onClick,
  className,
}) => {
  return (
    <div
      role="button"
      tabIndex={muted ? -1 : 0}
      className={cx(
        // Base layout — flex row, centered items
        "group relative flex items-center gap-2 w-full",
        // Sizing — max-h-[36px] per Figma, p-2 (8px) padding
        "max-h-9 p-2",
        // Shape & cursor
        "rounded-md cursor-pointer",
        // Typography — 14px, line-height 20px
        "text-sm leading-5 font-normal",
        // Colors — semantic tokens
        "text-[var(--color-text-secondary)]",
        "bg-[var(--color-bg-primary)]",
        // Transitions
        "transition-colors duration-150 ease-out",
        // Hover state
        !muted &&
          "hover:bg-[var(--color-bg-secondary)] hover:text-[var(--color-text-secondary_hover)]",
        // Active state
        isActive &&
          "bg-[var(--color-bg-secondary)] text-[var(--color-text-secondary_hover)] font-medium",
        // Indented state — extra 16px left padding for nested items
        indent && "pl-6",
        // Muted state — reduced opacity, no pointer events
        muted && "opacity-55 cursor-default pointer-events-none",
        // Menu open state — for styling trailing visibility
        menuOpen && "sidebar-list-item--menu-open",
        // Custom className
        className,
      )}
      onClick={muted ? undefined : onClick}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && onClick && !muted) {
          e.preventDefault();
          onClick();
        }
      }}
    >
      {/* Icon — 20×20 per Figma design */}
      {icon && (
        <span className="flex-shrink-0 w-5 h-5 flex items-center justify-center text-[var(--color-fg-quaternary)]">
          {icon}
        </span>
      )}

      {/* Label — flex-1 with ellipsis overflow */}
      <span className="flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">
        {label}
      </span>

      {/* Trailing — hidden until hover or menuOpen */}
      {trailing && (
        <span
          className={cx(
            "flex-shrink-0 flex items-center",
            "opacity-0 transition-opacity duration-150",
            "group-hover:opacity-100",
            menuOpen && "opacity-100",
          )}
        >
          {trailing}
        </span>
      )}
    </div>
  );
};
