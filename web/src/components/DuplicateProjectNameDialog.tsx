import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

export type DuplicateProjectContinueAction = 'saveAs' | 'createAs';

interface DuplicateProjectNameDialogProps {
  isOpen: boolean;
  enteredName: string;
  suggestedName: string;
  continueAction: DuplicateProjectContinueAction;
  onEditName: () => void;
  onContinue: () => void;
}

export default function DuplicateProjectNameDialog({
  isOpen,
  enteredName,
  suggestedName,
  continueAction,
  onEditName,
  onContinue,
}: DuplicateProjectNameDialogProps) {
  const { t } = useTranslation('dialogs');

  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onEditName();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onEditName]);

  if (!isOpen || typeof document === 'undefined') return null;

  const actionLabel = t(`duplicateProject?.actions?.${continueAction}`);

  return createPortal(
    <div className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6 sm:px-6">
      <div className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]" onClick={onEditName} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="duplicate-project-name-dialog-title"
        className="relative z-[1201] w-full max-w-[18.5rem] rounded-[0.75rem] bg-bg-white px-5 pb-5 pt-4 shadow-[0_16px_40px_rgba(15,23,42,0.16)] sm:max-w-[19.75rem] sm:px-6 sm:pb-6 sm:pt-5 md:max-w-[28.75rem]"
      >
        <button
          type="button"
          aria-label={t('duplicateProject?.closeAria')}
          className="absolute right-3 top-3 flex size-[1.75rem] items-center justify-center rounded-full border border-border-default bg-bg-white text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary sm:right-4 sm:top-4 sm:size-[2rem]"
          onClick={onEditName}
        >
          <span className="text-[1.125rem] leading-none sm:text-[1.25rem]">×</span>
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="mt-6 flex size-[2.25rem] items-center justify-center rounded-full sm:mt-7 sm:size-[2.5rem]">
            <svg viewBox="0 0 32 32" width="32" height="32" fill="none" aria-hidden="true">
              <path
                d="M16 2.667C8.636 2.667 2.667 8.636 2.667 16S8.636 29.333 16 29.333 29.333 23.364 29.333 16 23.364 2.667 16 2.667zm0 14.666a1.333 1.333 0 0 1-1.333-1.333V10.667a1.333 1.333 0 0 1 2.666 0V16A1.333 1.333 0 0 1 16 17.333zm1.333 4a1.333 1.333 0 1 1-2.666 0 1.333 1.333 0 0 1 2.666 0z"
                fill="#F59E0B"
              />
            </svg>
          </div>

          <h2
            id="duplicate-project-name-dialog-title"
            className="mt-3 text-[0.9375rem] font-semibold leading-[1.3] tracking-[-0.02em] text-text-primary sm:text-[1rem]"
          >
            {t('duplicateProject?.title')}
          </h2>

          <p className="mt-2 max-w-[22rem] text-[0.8125rem] leading-[1.5] text-text-secondary">
            {t('duplicateProject?.existingName', { name: enteredName })}
          </p>

          <p className="mt-1.5 max-w-[22rem] text-[0.75rem] leading-[1.45] text-text-secondary">
            {t('duplicateProject?.continueHintStart')}{' '}
            <span className="font-medium">{t('duplicateProject?.continueLabel')}</span>{' '}
            {t('duplicateProject?.continueHintWill')} {actionLabel}{' '}
            <span className="font-medium text-text-primary">
              &ldquo;{suggestedName}&rdquo;
            </span>
            .
          </p>

          <div className="mt-5 flex w-full max-w-[14.5rem] flex-col gap-2.5 sm:mt-6 sm:max-w-[15.5rem] sm:flex-row sm:justify-center sm:gap-3">
            <button
              type="button"
              className="inline-flex h-[2rem] flex-1 items-center justify-center rounded-[0.5rem] border border-text-primary bg-bg-white px-4 text-[0.75rem] font-semibold text-text-primary transition-colors hover:bg-bg-muted sm:h-[2.125rem] sm:text-[0.8125rem]"
              onClick={onEditName}
            >
              {t('duplicateProject?.editName')}
            </button>
            <button
              type="button"
              className="inline-flex h-[2rem] flex-1 items-center justify-center rounded-[0.5rem] bg-accent-teal px-4 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-teal-hover sm:h-[2.125rem] sm:text-[0.8125rem]"
              onClick={onContinue}
            >
              {t('duplicateProject?.continue')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
