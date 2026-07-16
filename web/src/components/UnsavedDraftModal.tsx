import { createPortal } from "react-dom";

interface UnsavedDraftModalProps {
  isCommitting: boolean;
  onCancel: () => void;
  onDiscard: () => void;
  onCommit: () => void;
}

export default function UnsavedDraftModal({
  isCommitting,
  onCancel,
  onDiscard,
  onCommit,
}: UnsavedDraftModalProps) {
  return createPortal(
    <div className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6">
      <div
        className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]"
        onClick={isCommitting ? undefined : onCancel}
      />
      <div
        role="dialog"
        aria-modal={true}
        aria-label="Unsaved draft changes"
        className="relative z-[1201] mx-4 w-full max-w-sm rounded-2xl bg-bg-white p-6 shadow-[0_16px_40px_rgba(15,23,42,0.16)]"
      >
        <p className="mb-5 text-sm text-text-primary">
          You have unsaved draft changes in this version. Save them as a new version or discard before switching?
        </p>
        <div className="flex gap-2 justify-end">
          <button
            type="button"
            className="rounded-lg border border-border-default px-3 py-1.5 text-sm text-text-secondary hover:bg-bg-muted disabled:opacity-50"
            disabled={isCommitting}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="rounded-lg border border-border-default px-3 py-1.5 text-sm text-text-secondary hover:bg-bg-muted disabled:opacity-50"
            disabled={isCommitting}
            onClick={onDiscard}
          >
            Discard
          </button>
          <button
            type="button"
            className="inline-flex h-[2rem] min-w-[7.5rem] items-center justify-center rounded-lg bg-accent-teal px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-teal-hover disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isCommitting}
            onClick={onCommit}
          >
            {isCommitting ? "Saving…" : "Save version"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
