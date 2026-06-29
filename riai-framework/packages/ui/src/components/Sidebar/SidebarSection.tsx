import React, { useState } from 'react';
import { ChevronDownIcon } from '../../icons';
import './styles.css';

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
 */
export const SidebarSection: React.FC<SidebarSectionProps> = ({
  title,
  defaultOpen = true,
  headerAction,
  children,
  className = '',
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className={['canvas-sidebar-section', open ? 'canvas-sidebar-section--open' : '', className]
        .filter(Boolean)
        .join(' ')}
    >
      <button
        type="button"
        className="canvas-sidebar-section__header"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="canvas-sidebar-section__title">{title}</span>
        {headerAction && (
          <span
            className="canvas-sidebar-section__action"
            onClick={(e) => e.stopPropagation()}
          >
            {headerAction}
          </span>
        )}
        <ChevronDownIcon size={14} className="canvas-sidebar-section__chevron" />
      </button>
      {open && <div className="canvas-sidebar-section__content">{children}</div>}
    </div>
  );
};
