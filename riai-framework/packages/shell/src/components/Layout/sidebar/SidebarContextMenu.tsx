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
  // Keep a ref to onClose so the mousedown listener never needs to be
  // re-registered when the caller re-renders with a new inline arrow function.
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onCloseRef.current();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []); // empty — ref keeps the callback fresh without re-registering the listener

  return (
    <div className="sidebar-context-menu" ref={ref} role="menu">
      {items.map((item) => (
        <button
          key={item.label}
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
