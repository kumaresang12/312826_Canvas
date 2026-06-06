import { UmpBriefPanel } from '@riai/ump-brief';
import type { UmpBriefHostApi } from '@riai/shell-contracts';
import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

export interface UmpBriefModalProps {
  open: boolean;
  onClose: () => void;
}

/** Popup overlay for the UMP Brief feature module. */
export const UmpBriefModal: React.FC<UmpBriefModalProps> = ({ open, onClose }) => {
  const navigate = useNavigate();

  const hostApi = useMemo<UmpBriefHostApi>(
    () => ({
      openBrief: () => undefined,
      closeBrief: onClose,
      navigateTo: (path) => {
        onClose();
        navigate(path);
      },
    }),
    [navigate, onClose],
  );

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-bg-overlay p-spacing-lg"
      role="dialog"
      aria-modal="true"
      aria-label="UMP Brief"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg rounded-lg border border-border-default bg-bg-elevated shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="absolute right-spacing-md top-spacing-md text-text-secondary hover:text-text-primary text-2xl leading-none"
          aria-label="Close UMP Brief"
          onClick={onClose}
        >
          ×
        </button>
        <UmpBriefPanel hostApi={hostApi} />
      </div>
    </div>
  );
};

export default UmpBriefModal;
