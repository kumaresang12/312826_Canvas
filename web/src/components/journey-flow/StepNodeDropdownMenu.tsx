import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

const MENU_ITEM_IDS = [
  'open',
  'add-sub-step',
  'assign-members',
  'run',
  'delete',
] as const;

export type StepNodeMenuActionId = (typeof MENU_ITEM_IDS)[number];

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
  const { t } = useTranslation('journey');
  const menuRef = useRef<HTMLDivElement>(null);

  const menuItems = useMemo(
    () =>
      MENU_ITEM_IDS.map((id) => ({
        id,
        label:
          id === 'open'
            ? t('menu?.open')
            : id === 'add-sub-step'
              ? t('menu?.addSubStep')
              : id === 'assign-members'
                ? t('menu?.assignMembers')
                : id === 'run'
                  ? t('context?.run')
                  : t('context?.delete'),
      })),
    [t]
  );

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
        {menuItems.map((item) => (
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
