import React, { useEffect, useRef } from 'react';

export interface ContextMenuItem {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  muted?: boolean;
}

export interface SidebarContextMenuProps {
  items: ContextMenuItem[];
  onClose: () => void;
}

/**
 * Dropdown context menu for sidebar items (rename, delete, archive, restore).
 * Must be rendered inside a `position: relative` container.
 * Closes when clicking outside.
 */
export const SidebarContextMenu: React.FC<SidebarContextMenuProps> = ({ items, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  return (
    <div className="sidebar-context-menu" ref={ref} role="menu">
      {items.map((item, i) => (
        <button
          key={i}
          type="button"
          role="menuitem"
          className={[
            'sidebar-context-menu__item',
            item.muted ? 'sidebar-context-menu__item--muted' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          disabled={item.disabled}
          onClick={() => {
            item.onClick();
            onClose();
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
};
