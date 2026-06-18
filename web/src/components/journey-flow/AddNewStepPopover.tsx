import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { MdCheck, MdClose } from 'react-icons/md';

export interface AddNewStepPopoverProps {
  /** Anchor element to position the popover relative to (e.g. the "+ Add Step" button). */
  anchorEl: HTMLElement | null;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (stepName: string) => void;
  /** Placeholder text for the step name input. */
  placeholder?: string;
  /** Default step name used when user submits with empty input. */
  defaultStepName?: string;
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

export default function AddNewStepPopover({
  anchorEl,
  isOpen,
  onClose,
  onSubmit,
  placeholder,
  defaultStepName,
}: AddNewStepPopoverProps) {
  const { t } = useTranslation('journey');
  const resolvedPlaceholder = placeholder ?? t('placeholders?.stepName');
  const resolvedDefaultName = defaultStepName ?? t('labels?.newStep');
  const [stepName, setStepName] = useState('');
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
    const name = stepName.trim() || resolvedDefaultName;
    if (name) {
      onSubmit(name);
      setStepName('');
      onClose();
    } else {
      onSubmit(resolvedDefaultName);
      setStepName('');
      onClose();
    }
  }, [stepName, resolvedDefaultName, onSubmit, onClose]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Enter') handleSubmit();
    },
    [onClose, handleSubmit]
  );

  useEffect(() => {
    if (isOpen && anchorEl) {
      setStepName('');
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
        className="add-new-step-popover__backdrop"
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
        className="add-new-step-popover"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-new-step-title"
        aria-describedby="add-new-step-desc"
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
        <div className="add-new-step-popover__header">
          <h2 id="add-new-step-title" className="add-new-step-popover__title">
            {t('popover?.addStep?.title')}
          </h2>
          <button
            type="button"
            className="add-new-step-popover__close"
            onClick={onClose}
            aria-label={t('popover?.close')}
          >
            <MdClose size={20} />
          </button>
        </div>
        <p id="add-new-step-desc" className="add-new-step-popover__description">
          {t('popover?.addStep?.description')}
        </p>
        <label htmlFor="add-new-step-input" className="add-new-step-popover__label">
          {t('popover?.addStep?.label')}
        </label>
        <div className="add-new-step-popover__input-wrapper">
          <input
            ref={inputRef}
            id="add-new-step-input"
            type="text"
            className="add-new-step-popover__input"
            placeholder={resolvedPlaceholder}
            value={stepName}
            onChange={(e) => setStepName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleSubmit();
              }
            }}
            aria-describedby="add-new-step-desc"
          />
          <button
            type="button"
            className="add-new-step-popover__submit"
            onClick={handleSubmit}
            aria-label={t('popover?.addStep?.confirmAria')}
          >
            <MdCheck size={20} />
          </button>
        </div>
      </div>
    </>
  );

  return createPortal(content, document.body);
}
