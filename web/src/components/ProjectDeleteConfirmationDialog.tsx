import { useEffect } from "react";
import { createPortal } from "react-dom";

interface ProjectDeleteConfirmationDialogProps {
  isOpen: boolean;
  projectName?: string | null;
  isDeleting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function ProjectDeleteConfirmationDialog({
  isOpen,
  isDeleting = false,
  onCancel,
  onConfirm,
}: ProjectDeleteConfirmationDialogProps) {
  useEffect(() => {
    if (!isOpen || isDeleting) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCancel();
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isDeleting, isOpen, onCancel]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6 sm:px-6">
      <div
        className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]"
        onClick={isDeleting ? undefined : onCancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-delete-dialog-title"
        className="relative z-[1201] w-full max-w-[18.5rem] rounded-[1.125rem] bg-bg-white px-5 pb-5 pt-4 shadow-[0_16px_40px_rgba(15,23,42,0.16)] sm:max-w-[19.75rem] sm:px-6 sm:pb-6 sm:pt-5 md:max-w-[20.75rem]"
      >
        <button
          type="button"
          aria-label="Close delete confirmation"
          className="absolute right-3 top-3 flex size-[1.75rem] items-center justify-center rounded-full border border-border-default bg-bg-white text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-60 sm:right-4 sm:top-4 sm:size-[2rem]"
          onClick={onCancel}
          disabled={isDeleting}
        >
          <span className="text-[1.125rem] leading-none sm:text-[1.25rem]">
            ×
          </span>
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="mt-6 flex size-[2.25rem] items-center justify-center rounded-full text-text-primary sm:mt-7 sm:size-[2.5rem]">
            <svg
              viewBox="0 0 40 40"
              width="40"
              height="40"
              fill="none"
              aria-hidden="true"
              className="sm:h-[2.5rem] sm:w-[2.5rem]"
            >
              <path
                d="M16.6583 5.83334H23.3416L28.1666 10.6583V17.3417L23.3416 22.1667H16.6583L11.8333 17.3417V10.6583L16.6583 5.83334Z"
                stroke="currentColor"
                strokeWidth="1.66667"
                strokeLinejoin="round"
              />
              <path
                d="M20 11.6667V15.8333"
                stroke="currentColor"
                strokeWidth="1.66667"
                strokeLinecap="round"
              />
              <path
                d="M20 19.1667H20.0167"
                stroke="currentColor"
                strokeWidth="2.08333"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <h2
            id="project-delete-dialog-title"
            className="text-[0.9375rem] font-semibold leading-[1.3] tracking-[-0.02em] text-text-primary sm:text-[1rem]"
          >
            Are you sure?
          </h2>

          <p className="mt-2 max-w-[18.5rem] text-[0.75rem] font-normal leading-[1.45] text-text-secondary sm:mt-1 sm:max-w-[18.5rem] sm:text-[0.8125rem]">
            Do you really want to delete these records?
            <br />
            This action cannot be undone.
          </p>

          <div className="mt-5 flex w-full max-w-[14.5rem] flex-col gap-2.5 sm:mt-6 sm:max-w-[15.5rem] sm:flex-row sm:justify-center sm:gap-3">
            <button
              type="button"
              className="inline-flex h-[2rem] flex-1 items-center justify-center rounded-[0.5rem] border border-text-primary bg-bg-white px-4 text-[0.75rem] font-semibold text-text-primary transition-colors hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-60 sm:h-[2.125rem] sm:text-[0.8125rem]"
              onClick={onCancel}
              disabled={isDeleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="inline-flex h-[2rem] flex-1 items-center justify-center rounded-[0.5rem] bg-accent-teal px-4 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-teal-hover disabled:cursor-not-allowed disabled:opacity-60 sm:h-[2.125rem] sm:text-[0.8125rem]"
              onClick={onConfirm}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
