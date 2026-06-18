import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { MdCheck, MdClose } from 'react-icons/md';

export interface AddNewPhasePopoverProps {
  /** Anchor element to position the popover relative to (e.g. the "+ Add Phase" button). */
  anchorEl: HTMLElement | null;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (phaseName: string) => void;
  /** Placeholder text for the phase name input. */
  placeholder?: string;
  /** Default phase name used when user submits with empty input. */
  defaultPhaseName?: string;
}

function computePopoverPosition(anchorEl: HTMLElement) {
  const rect = anchorEl.getBoundingClientRect();
  const popoverWidth = 331;
  const popoverHeight = 148;
  const gap = 8;
  const viewportPadding = 16;
  const effectiveWidth = Math.min(popoverWidth, window.innerWidth - viewportPadding * 2);
  const effectiveHeight = Math.min(popoverHeight, window.innerHeight - viewportPadding * 2);
  let left = rect.left + rect.width / 2 - effectiveWidth / 2;
  left = Math.max(
    viewportPadding,
    Math.min(left, window.innerWidth - effectiveWidth - viewportPadding)
  );
  let top: number;
  if (rect.bottom + gap + effectiveHeight <= window.innerHeight - viewportPadding) {
    top = rect.bottom + gap;
  } else if (rect.top - gap - effectiveHeight >= viewportPadding) {
    top = rect.top - gap - effectiveHeight;
  } else {
    top = Math.max(
      viewportPadding,
      Math.min(rect.bottom + gap, window.innerHeight - effectiveHeight - viewportPadding)
    );
  }
  return { left, top, effectiveWidth, effectiveHeight };
}

export default function AddNewPhasePopover({
  anchorEl,
  isOpen,
  onClose,
  onSubmit,
  placeholder,
  defaultPhaseName,
}: AddNewPhasePopoverProps) {
  const { t } = useTranslation('journey');
  const resolvedPlaceholder = placeholder ?? t('placeholders?.phaseName');
  const resolvedDefaultName = defaultPhaseName ?? t('labels?.newPhase');
  const [phaseName, setPhaseName] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const positionRef = useRef<{
    left: number;
    top: number;
    effectiveWidth: number;
    effectiveHeight: number;
  } | null>(null);
  const submittedRef = useRef(false);

  const handleSubmit = useCallback(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    const name = phaseName.trim() || resolvedDefaultName;
    if (name) {
      onSubmit(name);
      setPhaseName('');
      onClose();
    } else {
      onSubmit(resolvedDefaultName);
      setPhaseName('');
      onClose();
    }
  }, [phaseName, resolvedDefaultName, onSubmit, onClose]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Enter') handleSubmit();
    },
    [onClose, handleSubmit]
  );

  useEffect(() => {
    if (isOpen && anchorEl) {
      setPhaseName('');
      submittedRef.current = false;
      positionRef.current = computePopoverPosition(anchorEl);
      inputRef.current?.focus();
    } else {
      positionRef.current = null;
    }
  }, [isOpen, anchorEl]);

  if (!isOpen || !anchorEl) return null;

  const position = positionRef.current ?? computePopoverPosition(anchorEl);
  const { left, top, effectiveWidth, effectiveHeight } = position;

  const content = (
    <>
      <div
        className="add-new-phase-popover__backdrop"
        role="presentation"
        onClick={onClose}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 999,
          background: 'transparent',
        }}
        aria-hidden
      />
      <div
        className="add-new-phase-popover"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-new-phase-title"
        aria-describedby="add-new-phase-desc"
        style={{
          position: 'fixed',
          left,
          top,
          width: effectiveWidth,
          height: effectiveHeight,
          zIndex: 1000,
        }}
        onKeyDown={handleKeyDown}
      >
        <div className="add-new-phase-popover__header">
          <h2 id="add-new-phase-title" className="add-new-phase-popover__title">
            {t('popover?.addPhase?.title')}
          </h2>
          <button
            type="button"
            className="add-new-phase-popover__close"
            onClick={onClose}
            aria-label={t('popover?.close')}
          >
            <MdClose size={20} />
          </button>
        </div>
        <p id="add-new-phase-desc" className="add-new-phase-popover__description">
          {t('popover?.addPhase?.description')}
        </p>
        <label htmlFor="add-new-phase-input" className="add-new-phase-popover__label">
          {t('popover?.addPhase?.label')}
        </label>
        <div className="add-new-phase-popover__input-wrapper">
          <input
            ref={inputRef}
            id="add-new-phase-input"
            type="text"
            className="add-new-phase-popover__input"
            placeholder={resolvedPlaceholder}
            value={phaseName}
            onChange={(e) => setPhaseName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleSubmit();
              }
            }}
            aria-describedby="add-new-phase-desc"
          />
          <button
            type="button"
            className="add-new-phase-popover__submit"
            onClick={handleSubmit}
            aria-label={t('popover?.addPhase?.confirmAria')}
          >
            <MdCheck size={20} />
          </button>
        </div>
      </div>
    </>
  );

  return createPortal(content, document.body);
}
