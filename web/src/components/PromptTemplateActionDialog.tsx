import React from "react";
import { createPortal } from "react-dom";
import { LuX } from "react-icons/lu";

export type PromptTemplateActionDialogField = {
  id: string;
  label: string;
  value: string;
  multiline?: boolean;
  readOnly?: boolean;
  onChange?: (value: string) => void;
};

type PromptTemplateActionDialogProps = {
  isOpen: boolean;
  title: string;
  fields: PromptTemplateActionDialogField[];
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: () => void;
};

const PromptTemplateActionDialog: React.FC<PromptTemplateActionDialogProps> = ({
  isOpen,
  title,
  fields,
  confirmLabel = "Confirm",
  onClose,
  onConfirm,
}) => {
  React.useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div className="prompt-template-dialog-backdrop">
      <div
        className="prompt-template-dialog-overlay"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="prompt-template-dialog-title"
        className="prompt-template-dialog"
      >
        <header className="prompt-template-dialog-header">
          <h2 id="prompt-template-dialog-title">{title}</h2>
          <button
            type="button"
            className="prompt-template-dialog-close"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <LuX aria-hidden="true" />
          </button>
        </header>

        <div className="prompt-template-dialog-body">
          {fields.map((field) => (
            <label key={field.id} className="prompt-template-dialog-field">
              <span>{field.label}</span>
              {field.multiline ? (
                <textarea
                  value={field.value}
                  readOnly={field.readOnly}
                  onChange={(event) => field.onChange?.(event.target.value)}
                />
              ) : (
                <input
                  type="text"
                  value={field.value}
                  readOnly={field.readOnly}
                  onChange={(event) => field.onChange?.(event.target.value)}
                />
              )}
            </label>
          ))}
        </div>

        <footer className="prompt-template-dialog-footer">
          <button
            type="button"
            className="prompt-template-dialog-confirm"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
};

export default PromptTemplateActionDialog;
