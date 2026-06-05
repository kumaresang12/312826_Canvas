import { useEffect } from "react";
import { createPortal } from "react-dom";

interface UnsavedChangesDialogProps {
  isOpen: boolean;
  /** Disables interactions and shows the busy label while the save is in flight. */
  isSaving?: boolean;
  /** Left button — keeps the user on the current screen with their changes intact. */
  onCancel: () => void;
  /** Right button — saves the changes and proceeds with the intended action. */
  onConfirm: () => void;
  title?: string;
  description?: string;
  subDescription?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busyLabel?: string;
}

export default function UnsavedChangesDialog({
  isOpen,
  isSaving = false,
  onCancel,
  onConfirm,
  title = "Discard Unsaved Changes?",
  description = "You have unsaved changes in this step configuration.",
  subDescription = "Closing now will permanently discard them.",
  confirmLabel = "Yes, Proceed",
  cancelLabel = "No, Cancel",
  busyLabel = "Saving...",
}: UnsavedChangesDialogProps) {
  useEffect(() => {
    if (!isOpen || isSaving) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCancel();
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isSaving, isOpen, onCancel]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6 sm:px-6">
      <div
        className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]"
        onClick={isSaving ? undefined : onCancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="unsaved-changes-dialog-title"
        className="relative z-[1201] w-full max-w-[25.5rem] rounded-[0.75rem] bg-bg-white px-5 pb-5 pt-4 shadow-[0_16px_40px_rgba(15,23,42,0.16)] sm:px-6 sm:pb-6 sm:pt-5"
      >
        <button
          type="button"
          aria-label="Close unsaved changes confirmation"
          className="absolute right-3 top-3 flex size-[1.75rem] items-center justify-center rounded-full border border-border-default bg-bg-white text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-60 sm:right-4 sm:top-4 sm:size-[2rem]"
          onClick={onCancel}
          disabled={isSaving}
        >
          <span className="text-[1.125rem] leading-none sm:text-[1.25rem]">
            ×
          </span>
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="mt-6 flex size-[2.25rem] items-center justify-center rounded-full text-text-primary sm:mt-7 sm:size-[2.5rem]">
            <svg
              viewBox="0 0 32 32"
              width="32"
              height="32"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M16.0002 10.6663L16.0002 15.9997M16.0002 21.333L15.9868 21.333M2.66683 15.9997C2.66683 8.63588 8.63637 2.66634 16.0002 2.66634C23.364 2.66634 29.3335 8.63588 29.3335 15.9997C29.3335 23.3635 23.364 29.333 16.0002 29.333C8.63637 29.333 2.66683 23.3635 2.66683 15.9997Z"
                stroke="#FF6B6B"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <h2
            id="unsaved-changes-dialog-title"
            className="text-[0.9375rem] font-semibold leading-[1.3] tracking-[-0.02em] text-text-primary sm:text-[1rem]"
          >
            {title}
          </h2>

          <p className="mt-2 max-w-[23rem] text-[0.75rem] font-normal leading-[1.45] text-text-secondary sm:mt-1 sm:max-w-[23rem] sm:text-[0.75rem]">
            <span className="block">{description}</span>
            <span className="block">{subDescription}</span>
          </p>

          <div className="mt-5 flex w-full max-w-[14.5rem] flex-col gap-2.5 sm:mt-6 sm:max-w-[15.5rem] sm:flex-row sm:justify-center sm:gap-3">
            <button
              type="button"
              className="inline-flex h-[2rem] flex-1 items-center justify-center rounded-[0.5rem] border border-text-primary bg-bg-white px-4 text-[0.75rem] font-semibold text-text-primary transition-colors hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-60 sm:h-[2rem] sm:text-[0.75rem]"
              onClick={onCancel}
              disabled={isSaving}
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              className="inline-flex h-[2rem] flex-1 items-center justify-center rounded-[0.5rem] bg-accent-teal px-4 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-teal-hover disabled:cursor-not-allowed disabled:opacity-60 sm:h-[2rem] sm:text-[0.75rem]"
              onClick={onConfirm}
              disabled={isSaving}
            >
              {isSaving ? busyLabel : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
