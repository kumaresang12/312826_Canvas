import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";

interface TemplateRemovalDialogProps {
  isOpen: boolean;
  templateName?: string;
  mode: "approve" | "reject"; // approve removal or reject removal
  isSubmitting?: boolean;
  title?: string;
  reasonRequired?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

const TemplateRemovalDialog: React.FC<TemplateRemovalDialogProps> = ({
  isOpen,
  templateName = "",
  mode,
  isSubmitting = false,
  title = "Template Removal",
  reasonRequired = true,
  onCancel,
  onConfirm,
}) => {
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!isOpen || isSubmitting) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCancel();
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isSubmitting, isOpen, onCancel]);

  const handleConfirm = () => {
    if (reasonRequired && !reason.trim()) {
      alert("Please enter a reason");
      return;
    }
    onConfirm(reason.trim());
    setReason("");
  };

  const handleCancel = () => {
    setReason("");
    onCancel();
  };

  if (!isOpen || typeof document === "undefined") return null;

  const isApproveMode = mode === "approve";
  const buttonLabel = isApproveMode ? "Proceed to Approval" : "Proceed to Rejection";
  const reasonPlaceholder = isApproveMode
    ? reasonRequired
      ? "Enter reason for approval"
      : "Enter reason (optional)"
    : "Enter reason for rejection";

  return createPortal(
    <div className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6 sm:px-6">
      <div
        className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]"
        onClick={isSubmitting ? undefined : handleCancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="template-removal-dialog-title"
        className="relative z-[1201] w-full max-w-[28.75rem] rounded-[0.75rem] bg-bg-white px-5 pb-5 pt-4 shadow-[0_16px_40px_rgba(15,23,42,0.16)] sm:px-6 sm:pb-6 sm:pt-5"
      >
        <button
          type="button"
          aria-label="Close template removal dialog"
          className="absolute right-3 top-3 flex size-[1.75rem] items-center justify-center rounded-full border border-border-default bg-bg-white text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-60 sm:right-4 sm:top-4 sm:size-[2rem]"
          onClick={handleCancel}
          disabled={isSubmitting}
        >
          <span className="text-[1.125rem] leading-none sm:text-[1.25rem]">
            ×
          </span>
        </button>

        <h2
          id="template-removal-dialog-title"
          className="mb-4 text-lg font-semibold text-text-primary"
        >
          {title}
        </h2>

        <div className="mb-4">
          <label className="mb-2 block text-sm font-medium text-text-primary">
            Name
          </label>
          <input
            type="text"
            value={templateName}
            disabled
            className="w-full rounded-lg border border-border-default bg-bg-muted px-3 py-2 text-sm text-text-secondary"
          />
        </div>

        <div className="mb-6">
          <label className="mb-2 block text-sm font-medium text-text-primary">
            {reasonRequired ? "Reason" : "Reason (Optional)"}
          </label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={reasonPlaceholder}
            disabled={isSubmitting}
            rows={4}
            className="w-full rounded-lg border border-border-default bg-bg-white px-3 py-2 text-sm placeholder-text-tertiary focus:border-border-focus focus:outline-none disabled:bg-bg-muted disabled:text-text-secondary"
          />
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={handleCancel}
            disabled={isSubmitting}
            className="rounded-lg border border-border-default bg-bg-white px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isSubmitting || (reasonRequired && !reason.trim())}
            className="rounded-lg bg-reinvent-gradient px-5 py-2 text-sm font-medium text-white shadow-md transition hover:opacity-90 disabled:cursor-not-allowed"
          >
            {buttonLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default TemplateRemovalDialog;
