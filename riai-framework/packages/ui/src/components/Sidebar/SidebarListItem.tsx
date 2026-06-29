import React from 'react';
import './styles.css';

export interface SidebarListItemProps {
  /** Main label — string for text, or a ReactNode (e.g. an <input> during rename). */
  label: React.ReactNode;
  /** Icon element rendered in the 16×16 icon cell. */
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
  className = '',
}) => {
  const cls = [
    'canvas-sidebar-list-item',
    isActive ? 'canvas-sidebar-list-item--active' : '',
    indent ? 'canvas-sidebar-list-item--indented' : '',
    menuOpen ? 'canvas-sidebar-list-item--menu-open' : '',
    muted ? 'canvas-sidebar-list-item--muted' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type="button" className={cls} onClick={onClick}>
      {icon && <span className="canvas-sidebar-list-item__icon">{icon}</span>}
      <span className="canvas-sidebar-list-item__label">{label}</span>
      {trailing && (
        // onMouseDown+preventDefault stops the outer button's click from firing
        // before the trailing element's own click handler (e.g. a context menu trigger).
        // Using mousedown instead of click also works correctly for keyboard users since
        // keyboard activation goes through the nested button directly, not the outer one.
        <span
          className="canvas-sidebar-list-item__trailing"
          role="presentation"
          onMouseDown={(e) => e.preventDefault()}
        >
          {trailing}
        </span>
      )}
    </button>
  );
};
