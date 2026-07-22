import React, { useState } from "react";
import { createPortal } from "react-dom";
import { MdClose } from "react-icons/md";

interface VersionLabelDialogProps {
  onConfirm: (label: string | null) => void;
  onCancel: () => void;
}

const VersionLabelDialog: React.FC<VersionLabelDialogProps> = ({
  onConfirm,
  onCancel,
}) => {
  const [label, setLabel] = useState("");

  const handleConfirm = () => onConfirm(label.trim() || null);

  return createPortal(
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6"
    >
      <div
        className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]"
        onClick={onCancel}
      />
      <div
        className="relative z-[1201] w-80 rounded-xl border border-border-default bg-bg-white p-5 shadow-[0_16px_40px_rgba(15,23,42,0.16)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-semibold text-text-primary">
            Save journey version
          </span>
          <button
            className="rounded p-0.5 text-text-tertiary hover:text-text-primary"
            onClick={onCancel}
            aria-label="Cancel"
          >
            <MdClose size={16} />
          </button>
        </div>
        <input
          autoFocus
          className="w-full rounded-lg border border-border-default bg-bg-subtle px-3 py-2 text-sm text-text-primary placeholder:text-text-placeholder focus:outline-none focus:ring-1 focus:ring-border-brand"
          placeholder="Label (optional)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleConfirm();
            if (e.key === "Escape") onCancel();
          }}
          maxLength={255}
        />
        <p className="mt-1.5 text-xs text-text-tertiary">
          Press Enter to save. Leave blank to save without a label.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            className="rounded-lg border border-border-default px-3 py-1.5 text-sm text-text-secondary hover:bg-bg-muted"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            className="inline-flex h-[2rem] items-center justify-center rounded-lg bg-accent-teal px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-teal-hover"
            onClick={handleConfirm}
          >
            Save version
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default VersionLabelDialog;
