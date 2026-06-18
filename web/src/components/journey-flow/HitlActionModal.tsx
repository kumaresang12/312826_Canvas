import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { PendingHitlRequest } from '../../stores/useHitlStore';

interface HitlActionModalProps {
  request: PendingHitlRequest;
  onDecision: (decision: string) => Promise<void>;
}

const OPTION_STYLES: Record<string, string> = {
  retry:
    'bg-[var(--color-accent-primary,#46AFB8)] hover:bg-[var(--color-accent-primary-hover,#3a9aa3)] text-white',
  skip:
    'bg-[var(--color-bg-subtle,#f5f5f5)] hover:bg-[var(--color-bg-hover,#ebebeb)] text-[var(--color-text-primary)] border border-[var(--color-border-default)]',
  abort:
    'bg-red-600 hover:bg-red-700 text-white',
};

const DEFAULT_OPTION_STYLE =
  'bg-[var(--color-bg-subtle)] hover:bg-[var(--color-bg-hover)] text-[var(--color-text-primary)] border border-[var(--color-border-default)]';

export const HitlActionModal: React.FC<HitlActionModalProps> = ({ request, onDecision }) => {
  const { t } = useTranslation('dialogs');
  const [submitting, setSubmitting] = useState<string | null>(null);

  const handleClick = async (option: string) => {
    if (submitting) return;
    setSubmitting(option);
    try {
      await onDecision(option);
    } finally {
      setSubmitting(null);
    }
  };

  const getOptionLabel = (option: string): string => {
    const key = `hitl.options.${option.toLowerCase()}`;
    const translated = t(key, { defaultValue: '' });
    return translated || option;
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.45)' }}
    >
      <div
        className="bg-[var(--color-bg-default)] rounded-2xl shadow-2xl border border-[var(--color-border-default)] w-full max-w-md mx-4 p-6 flex flex-col gap-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hitl-modal-title"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 shrink-0 text-yellow-500">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M10 7V10M10 13H10.01M17.5 10C17.5 14.1421 14.1421 17.5 10 17.5C5.85786 17.5 2.5 14.1421 2.5 10C2.5 5.85786 5.85786 2.5 10 2.5C14.1421 2.5 17.5 5.85786 17.5 10Z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <div>
            <p
              id="hitl-modal-title"
              className="font-semibold text-[var(--color-text-primary)] text-sm leading-snug"
            >
              {t('hitl?.title')}
            </p>
            {request.step_name && (
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                {t('hitl?.step', { name: request.step_name })}
              </p>
            )}
          </div>
        </div>

        <p className="text-sm text-[var(--color-text-primary)] leading-relaxed">
          {request.message}
        </p>

        <div className="flex flex-wrap gap-2 pt-1">
          {request.options.map((option) => {
            const styleClass = OPTION_STYLES[option.toLowerCase()] ?? DEFAULT_OPTION_STYLE;
            const isSubmitting = submitting === option;
            return (
              <button
                key={option}
                onClick={() => void handleClick(option)}
                disabled={!!submitting}
                className={`
                  flex-1 min-w-[80px] px-4 py-2 rounded-lg text-sm font-medium
                  transition-colors capitalize
                  disabled:opacity-50 disabled:cursor-not-allowed
                  ${styleClass}
                `}
              >
                {isSubmitting ? '…' : getOptionLabel(option)}
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
};
