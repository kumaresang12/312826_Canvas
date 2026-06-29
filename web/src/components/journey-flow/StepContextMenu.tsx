import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface StepContextMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onAction: (action: string) => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
}

export const StepContextMenu: React.FC<StepContextMenuProps> = ({
  isOpen,
  onClose,
  onAction,
  triggerRef,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = useState({
    top: 0,
    left: 0,
    openUp: false,
  });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      onClose();
    };

    const updatePosition = () => {
      if (triggerRef.current && isOpen) {
        const triggerRect = triggerRef.current.getBoundingClientRect();
        const viewportHeight = window.innerHeight;
        const menuHeight = 280;
        const spaceBelow = viewportHeight - triggerRect.bottom;
        const openUp = spaceBelow < menuHeight && triggerRect.top > menuHeight;

        setMenuPosition({
          top: openUp ? triggerRect.top - menuHeight : triggerRect.bottom + 4,
          left: triggerRect.right - 180,
          openUp,
        });
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      updatePosition();
      window.addEventListener("scroll", updatePosition, true);
      window.addEventListener("resize", updatePosition);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [isOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  const menuItems = [
    { id: "run", label: "Run", enabled: true },
    { id: "configure", label: "Configure", enabled: true },
    { id: "duplicate", label: "Duplicate", enabled: false },
    { id: "add-sub-activity", label: "Add Sub-Activity", enabled: false },
    { id: "edit", label: "Edit", enabled: true },
    { id: "delete", label: "Delete", enabled: true },
  ];

  return createPortal(
    <div
      ref={menuRef}
      className="fixed z-[9999] bg-[var(--color-bg-default)] rounded-lg shadow-lg border border-[var(--color-border-default)] py-1 min-w-[180px]"
      style={{
        top: menuPosition.top,
        left: Math.max(8, menuPosition.left),
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {menuItems.map((item) => (
        <button
          key={item.id}
          className={`w-full flex items-center px-4 py-2.5 text-sm transition-colors text-left ${item.enabled ? "text-[var(--color-text-default)] hover:bg-[var(--color-bg-hover)]" : "text-[var(--color-text-muted)] cursor-not-allowed opacity-60"}`}
          disabled={!item.enabled}
          aria-disabled={!item.enabled}
          onClick={(e) => {
            e.stopPropagation();
            if (!item.enabled) {
              return;
            }
            onAction(item.id);
            onClose();
          }}
        >
          <span>{item.label}</span>
        </button>
      ))}
    </div>,
    document.body,
  );
};
