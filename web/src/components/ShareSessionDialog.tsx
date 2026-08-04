import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { LuCircleAlert, LuShare2 } from "react-icons/lu";

import {
  shareChatSession,
  type ShareRecipient,
} from "../api/session-api";

interface ShareSessionDialogProps {
  chatId: string | undefined;
  isOpen: boolean;
  onClose: () => void;
  onComplete: (recipientCount: number) => void;
  loadRecipients: () => Promise<ShareRecipient[]>;
  ownerName?: string | null;
  ownerEmail?: string | null;
  projectName?: string | null;
}

/** Select recipients and invoke the transactional share-session SSE pipeline. */
export function ShareSessionDialog({
  chatId,
  isOpen,
  onClose,
  onComplete,
  loadRecipients,
  ownerName,
  ownerEmail,
  projectName,
}: ShareSessionDialogProps) {
  const [recipients, setRecipients] = useState<ShareRecipient[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);

  const selectedRecipients = useMemo(
    () => recipients.filter((r) => selectedIds.includes(r.user_id)),
    [recipients, selectedIds],
  );

  const visibleRecipients = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];
    return recipients.filter(
      (recipient) =>
        !selectedIds.includes(recipient.user_id) &&
        `${recipient.name ?? ""} ${recipient.email ?? ""}`.toLowerCase().includes(query),
    );
  }, [recipients, search, selectedIds]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    setSelectedIds([]);
    setSearch("");
    void loadRecipients()
      .then((items) => {
        if (!cancelled) setRecipients(items);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setRecipients([]);
          setError(reason instanceof Error ? reason.message : "Unable to load recipients.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, loadRecipients]);

  if (!isOpen) return null;

  const toggleRecipient = (userId: string) => {
    setSelectedIds((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId],
    );
  };

  const handleShare = async () => {
    if (!chatId || selectedIds.length === 0 || isSharing) return;
    setIsSharing(true);
    setError(null);
    let failure: string | null = null;
    try {
      await shareChatSession(chatId, selectedIds, (event) => {
        if (event.type === "failed") {
          failure = String(event.metadata?.detail ?? "Sharing failed for a recipient.");
        }
      });
      if (failure) {
        setError(failure);
        return;
      }
      onComplete(selectedIds.length);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to share this session.");
    } finally {
      setIsSharing(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/45 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-session-title"
        className={`w-full max-w-[560px] overflow-hidden rounded-none bg-white shadow-xl ${showConfirm ? "invisible" : ""}`}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <LuShare2 className="text-[#46adb4]" size={15} />
            <h2 id="share-session-title" className="text-sm font-semibold text-[#1d163d]">Share</h2>
          </div>
          <button className="text-lg leading-none text-gray-500" type="button" aria-label="Close" onClick={onClose} disabled={isSharing}>×</button>
        </div>

        <div className="px-4 pt-3">
          <div className="flex items-center gap-2 rounded bg-[#f6f8f8] px-3 py-2">
            <span className="flex h-6 w-6 items-center justify-center rounded bg-[#eadc9c] text-[10px] font-semibold text-white">
              {(ownerName || ownerEmail || "Y").slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-[#1d163d]">{ownerName || "You"} (you)</span>
              {ownerEmail ? <span className="block text-[10px] text-gray-500">{ownerEmail}</span> : null}
            </span>
            <span className="text-[10px] text-gray-500">Owner</span>
            {projectName ? <span className="h-4 w-px bg-gray-300" aria-hidden /> : null}
            {projectName ? <span className="max-w-32 truncate text-[10px] text-gray-500">{projectName}</span> : null}
          </div>
          <div className="mt-3 border-b border-gray-200">
            <span className="inline-block border-b-2 border-[#46adb4] px-1 pb-2 text-xs font-medium text-[#1d163d]">Invite</span>
          </div>
          <label className="mt-4 block text-sm text-gray-500">Add Users</label>
          <input
            className="mt-2 h-12 w-full rounded-lg border border-gray-300 px-4 text-sm outline-none focus:border-[#1d163d]"
            placeholder="Search by name or email address ..."
            value={search}
            disabled={isLoading || isSharing}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <div className={`mx-4 ${search.trim() ? "mt-0" : "mt-3"} max-h-48 overflow-y-auto`}>
          {isLoading ? <p className="py-4 text-xs text-gray-500">Loading recipients…</p> : null}
          {!isLoading && visibleRecipients.length === 0 ? (
            <div className="flex min-h-12 items-center gap-2 rounded-lg bg-[#f4f7f7] px-3 text-sm text-gray-500">
              <LuCircleAlert size={17} />
              <span>
              {search.trim()
                ? "No matching users are available."
                : "No recipients added yet — search above to add people."}
              </span>
            </div>
          ) : null}
          {!isLoading && visibleRecipients.map((recipient) => (
            <button
              key={recipient.user_id}
              type="button"
              className="flex w-full items-center gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 text-left shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={isSharing}
              onClick={() => toggleRecipient(recipient.user_id)}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[#99d8ea] text-xs font-semibold text-white">
                {(recipient.name || recipient.email || "U").slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-[#1d163d]">{recipient.name || recipient.email || recipient.user_id}</span>
                {recipient.email ? <span className="block truncate text-xs text-gray-500">{recipient.email}</span> : null}
              </span>
            </button>
          ))}
        </div>

        {selectedRecipients.length > 0 && (
          <div className="mx-4 mt-3">
            <p className="mb-2 text-xs text-gray-500">User</p>
            <div className="flex flex-col gap-2">
              {selectedRecipients.map((recipient) => (
                <div
                  key={recipient.user_id}
                  className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[#99d8ea] text-xs font-semibold text-white">
                    {(recipient.name || recipient.email || "U").slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[#1d163d]">{recipient.name || recipient.email || recipient.user_id}</span>
                    {recipient.email ? <span className="block truncate text-xs text-gray-500">{recipient.email}</span> : null}
                  </span>
                  <button
                    type="button"
                    className="flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:cursor-not-allowed"
                    aria-label={`Remove ${recipient.name || recipient.email}`}
                    disabled={isSharing}
                    onClick={() => toggleRecipient(recipient.user_id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {error ? <p className="mx-4 mt-3 text-xs text-red-600">{error}</p> : null}

        <div className="mt-6 flex justify-end border-t border-gray-200 px-4 py-5">
          <button
            type="button"
            className="rounded-lg bg-[#46adb4] px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => setShowConfirm(true)}
            disabled={isLoading || isSharing || selectedIds.length === 0}
          >
            Send Invite
          </button>
        </div>
      </div>

      {showConfirm && (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/45 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-share-title"
            className="w-full max-w-[420px] rounded-2xl bg-white px-8 py-8 shadow-xl text-center"
          >
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border-2 border-red-400 text-red-400">
              <span className="text-xl font-bold leading-none">!</span>
            </div>
            <h3 id="confirm-share-title" className="mb-3 text-lg font-bold text-[#1d163d]">Confirm Sharing</h3>
            <p className="mb-2 text-sm text-gray-500">
              The shared link will include the chat history and generated artefacts. Activity assignees will not be included.
            </p>
            <p className="mb-7 text-sm text-gray-500">
              Please review what will be shared before confirming. This action cannot be undone.
            </p>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                className="rounded-lg border border-[#46adb4] px-6 py-2 text-sm font-medium text-[#1d163d] hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => setShowConfirm(false)}
                disabled={isSharing}
              >
                Cancel
              </button>
              <button
                type="button"
                className="rounded-lg bg-[#46adb4] px-6 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => { setShowConfirm(false); void handleShare(); }}
                disabled={isSharing}
              >
                {isSharing ? "Sending…" : "Send link"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
