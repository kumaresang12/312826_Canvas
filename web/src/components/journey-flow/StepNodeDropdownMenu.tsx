import React, { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const MENU_ITEMS = [
  { id: "open", label: "Open" },
  { id: "add-sub-step", label: "Add Sub-Step" },
  { id: "assign-members", label: "Assign Members" },
  { id: "run", label: "Run" },
  { id: "delete", label: "Delete" },
] as const;

export type StepNodeMenuActionId = (typeof MENU_ITEMS)[number]['id'];

export interface StepNodeDropdownMenuProps {
  anchorEl: HTMLElement | null;
  isOpen: boolean;
  onClose: () => void;
  onAction?: (actionId: StepNodeMenuActionId) => void;
}

function computeDropdownPosition(anchorEl: HTMLElement) {
  const rect = anchorEl.getBoundingClientRect();
  const menuMinWidth = 160;
  const gap = 4;
  const padding = 16;
  const left = rect.right + gap;
  const top = rect.top;
  const maxLeft = window.innerWidth - menuMinWidth - padding;
  const maxTop = window.innerHeight - padding;
  return {
    left: Math.min(left, maxLeft),
    top: Math.min(top, Math.max(padding, maxTop - 300)),
  };
}

export default function StepNodeDropdownMenu({
  anchorEl,
  isOpen,
  onClose,
  onAction,
}: StepNodeDropdownMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  const handleAction = useCallback(
    (actionId: StepNodeMenuActionId) => {
      onAction?.(actionId);
      onClose();
    },
    [onAction, onClose]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    },
    [onClose]
  );

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  if (!isOpen || !anchorEl) return null;

  const { left, top } = computeDropdownPosition(anchorEl);

  const content = (
    <>
      <div
        role="presentation"
        className="step-node-dropdown__backdrop"
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 998,
          background: 'transparent',
        }}
        aria-hidden
      />
      <div
        ref={menuRef}
        className="step-node-dropdown nodrag"
        role="menu"
        aria-orientation="vertical"
        style={{
          position: 'fixed',
          left,
          top,
          zIndex: 999,
        }}
        onKeyDown={handleKeyDown}
      >
        {MENU_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            className="step-node-dropdown__item"
            onClick={(e) => {
              e.stopPropagation();
              handleAction(item.id);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
    </>
  );

  return createPortal(content, document.body);
}
