import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { LuCheck, LuCircleAlert, LuShare2, LuX } from "react-icons/lu";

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

type RecipientShareState = "queued" | "sharing" | "completed" | "failed";

const STATUS_PRIORITY: Record<RecipientShareState, number> = {
  sharing: 0,
  failed: 1,
  queued: 2,
  completed: 3,
};

const STAGE_LABELS: Record<string, string> = {
  share_snapshot_prepared: "Preparing shared snapshot…",
  source_workflow_resolved: "Workflow identified…",
  recipient_clone_started: "Starting shared copy…",
  workflow_clone_completed: "Workflow cloned…",
  recipient_chat_session_staged: "Creating recipient chat…",
  recipient_journey_staged: "Creating recipient journey…",
  journey_draft_staged: "Copying journey draft…",
  journey_chat_link_staged: "Linking journey to chat…",
  step_execution_records_staged: "Copying step execution records…",
  workflow_reference_staged: "Linking cloned workflow…",
  conversation_history_staged: "Copying conversation history…",
  document_references_staged: "Copying document references…",
  visualizations_staged: "Copying visualizations…",
  recipient_clone_committed: "Saving shared copy…",
  recipient_clone_failed: "Sharing failed",
};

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
  const [showProgress, setShowProgress] = useState(false);
  const [shareComplete, setShareComplete] = useState(false);
  const [recipientStates, setRecipientStates] = useState<Record<string, RecipientShareState>>({});
  const [recipientCurrentStage, setRecipientCurrentStage] = useState<Record<string, string>>({});
  const [recipientStageHistory, setRecipientStageHistory] = useState<Record<string, string[]>>({});
  const [showStageDetailsByRecipient, setShowStageDetailsByRecipient] = useState<Record<string, boolean>>({});
  const [shareChatEnabled, setShareChatEnabled] = useState<Record<string, boolean>>({});

  const selectedRecipients = useMemo(
    () => recipients.filter((r) => selectedIds.includes(r.user_id)),
    [recipients, selectedIds],
  );

  const failedRecipientIds = useMemo(
    () => selectedIds.filter((userId) => recipientStates[userId] === "failed"),
    [recipientStates, selectedIds],
  );

  const sortedProgressRecipients = useMemo(
    () => [...selectedRecipients].sort(
      (left, right) =>
        STATUS_PRIORITY[recipientStates[left.user_id] ?? "queued"]
        - STATUS_PRIORITY[recipientStates[right.user_id] ?? "queued"],
    ),
    [selectedRecipients, recipientStates],
  );

  const shareableRecipientIds = useMemo(
    () => selectedIds.filter((userId) => shareChatEnabled[userId] !== false),
    [selectedIds, shareChatEnabled],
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

  const hasSearchQuery = search.trim().length > 0;

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    setSelectedIds([]);
    setSearch("");
    setShowProgress(false);
    setShareComplete(false);
    setRecipientStates({});
    setRecipientCurrentStage({});
    setRecipientStageHistory({});
    setShowStageDetailsByRecipient({});
    setShareChatEnabled({});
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
    setSelectedIds((current) => {
      if (current.includes(userId)) {
        setShareChatEnabled((prev) => {
          const next = { ...prev };
          delete next[userId];
          return next;
        });
        setRecipientStageHistory((prev) => {
          const next = { ...prev };
          delete next[userId];
          return next;
        });
        setShowStageDetailsByRecipient((prev) => {
          const next = { ...prev };
          delete next[userId];
          return next;
        });
        return current.filter((id) => id !== userId);
      }
      setShareChatEnabled((prev) => ({ ...prev, [userId]: prev[userId] ?? true }));
      return [...current, userId];
    });
  };

  const handleShare = async (recipientIds = shareableRecipientIds) => {
    if (!chatId || recipientIds.length === 0 || isSharing) return;
    setIsSharing(true);
    setError(null);
    setShowProgress(true);
    setShareComplete(false);
    const alreadyCompletedRecipientIds = new Set(
      selectedIds.filter((userId) => recipientStates[userId] === "completed"),
    );
    setRecipientStates((current) => ({
      ...current,
      ...Object.fromEntries(recipientIds.map((userId) => [userId, "queued" as const])),
    }));
    let failure: string | null = null;
    const completedRecipientIds = new Set<string>();
    const markUnfinishedRecipientsAsFailed = () => {
      setRecipientStates((current) => recipientIds.reduce<Record<string, RecipientShareState>>(
        (next, userId) => {
          next[userId] = completedRecipientIds.has(userId) || current[userId] === "completed"
            ? "completed"
            : "failed";
          return next;
        },
        { ...current },
      ));
    };
    try {
      await shareChatSession(chatId, recipientIds, (event) => {
        const recipientUserId = event.metadata?.recipient_user_id;
        if (typeof recipientUserId === "string" && event.type !== "failed" && event.type !== "completed") {
          setRecipientCurrentStage((current) => ({ ...current, [recipientUserId]: event.type }));
          if (STAGE_LABELS[event.type]) {
            setRecipientStageHistory((current) => {
              const history = current[recipientUserId] ?? [];
              if (history.includes(event.type)) return current;
              return { ...current, [recipientUserId]: [...history, event.type] };
            });
          }
        }
        if (event.type === "recipient_clone_started" && typeof recipientUserId === "string") {
          setRecipientStates((current) => ({ ...current, [recipientUserId]: "sharing" }));
        }

        if (event.type === "recipient_clone_failed" || event.type === "share_request_failed") {
          failure = String(event.metadata?.detail ?? "Sharing failed for a recipient.");
          if (typeof recipientUserId === "string") {
            setRecipientStates((current) => ({ ...current, [recipientUserId]: "failed" }));
            setShowStageDetailsByRecipient((current) => ({ ...current, [recipientUserId]: true }));
          }
        }
        if (event.type === "recipient_clone_completed") {
          if (typeof recipientUserId === "string") {
            completedRecipientIds.add(recipientUserId);
            setRecipientStates((current) => ({ ...current, [recipientUserId]: "completed" }));
          }
        }
      });
      if (failure) {
        markUnfinishedRecipientsAsFailed();
        setError(failure);
        return;
      }
      if (completedRecipientIds.size !== recipientIds.length) {
        markUnfinishedRecipientsAsFailed();
        setError("Sharing did not complete for every selected recipient. Please try again.");
        return;
      }
      const allRecipientsCompleted = recipientIds.every(
        (userId) => alreadyCompletedRecipientIds.has(userId) || completedRecipientIds.has(userId),
      );
      if (allRecipientsCompleted) {
        onComplete(recipientIds.length);
        setShareComplete(true);
      }
    } catch (reason) {
      markUnfinishedRecipientsAsFailed();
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
        className={`flex max-h-[calc(100dvh-2rem)] w-full max-w-[600px] flex-col overflow-hidden rounded-lg bg-white shadow-xl ${showConfirm ? "invisible" : ""}`}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <LuShare2 className="text-[#46adb4]" size={15} />
            <h2 id="share-session-title" className="text-md font-semibold text-[#1d163d]">Share</h2>
          </div>
          <button className="text-lg leading-none text-gray-500" type="button" aria-label="Close" onClick={onClose} disabled={isSharing}><LuX size={16} /></button>
        </div>

        <div className="min-h-0 flex flex-1 flex-col overflow-hidden">
          {showProgress ? (
            <div className="flex min-h-0 flex-1 flex-col px-5 py-5">
              <div className="rounded-lg bg-[#f4f9f9] px-4 py-3">
                <h3 className="text-sm font-semibold text-[#1d163d]">
                  {shareComplete ? "Invitations sent" : "Sending invitations"}
                </h3>
                <p className="mt-1 text-xs text-gray-500">
                  {shareComplete
                    ? "Your shared copies are ready."
                    : "Creating an independent shared copy for each selected user."}
                </p>
              </div>

              <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1" aria-live="polite">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-gray-500">Recipients</p>
                  {sortedProgressRecipients.length > 0 ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="rounded-md border border-gray-200 px-2 py-1 text-xs font-medium text-[#1d163d] hover:bg-gray-50"
                        onClick={() => {
                          setShowStageDetailsByRecipient(
                            Object.fromEntries(
                              sortedProgressRecipients.map((recipient) => [recipient.user_id, true]),
                            ),
                          );
                        }}
                      >
                        Expand all
                      </button>
                      <button
                        type="button"
                        className="rounded-md border border-gray-200 px-2 py-1 text-xs font-medium text-[#1d163d] hover:bg-gray-50"
                        onClick={() => {
                          setShowStageDetailsByRecipient(
                            Object.fromEntries(
                              sortedProgressRecipients.map((recipient) => [recipient.user_id, false]),
                            ),
                          );
                        }}
                      >
                        Collapse all
                      </button>
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-col gap-2">
                  {sortedProgressRecipients.map((recipient) => {
                    const state = recipientStates[recipient.user_id] ?? "queued";
                    const isCompleted = state === "completed";
                    const isSharingRecipient = state === "sharing";
                    const isFailed = state === "failed";
                    const stageHistory = recipientStageHistory[recipient.user_id] ?? [];
                    const detailsOverride = showStageDetailsByRecipient[recipient.user_id];
                    const isDetailsOpen = detailsOverride ?? (isSharingRecipient || isFailed);
                    const statusLabel = isCompleted
                      ? "Invite sent"
                      : isFailed
                        ? "Unable to send"
                        : isSharingRecipient
                          ? (STAGE_LABELS[recipientCurrentStage[recipient.user_id] ?? ""] ?? "Sending…")
                          : "Waiting";
                    return (
                      <div
                        key={recipient.user_id}
                        className={`rounded-lg border px-4 py-3 shadow-sm ${
                          isCompleted
                            ? "border-emerald-200 bg-emerald-50"
                            : isFailed
                              ? "border-red-200 bg-red-50"
                              : "border-gray-200 bg-white"
                        }`}
                      >
                        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-[#99d8ea] text-sm font-semibold text-white">
                            {(recipient.name || recipient.email || "U").slice(0, 2).toUpperCase()}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-[#1d163d]">
                              {recipient.name || recipient.email || recipient.user_id}
                            </span>
                            {recipient.email ? <span className="block truncate text-xs text-gray-500">{recipient.email}</span> : null}
                          </span>
                          <span className={`flex min-w-[190px] shrink-0 items-center justify-end gap-1.5 text-xs font-medium ${
                            isCompleted ? "text-emerald-700" : isFailed ? "text-red-600" : "text-gray-500"
                          }`}>
                            {isCompleted ? <LuCheck size={16} /> : null}
                            {isFailed ? <LuCircleAlert size={16} /> : null}
                            {isSharingRecipient ? (
                              <span className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[#46adb4]/25 border-t-[#46adb4] animate-spin" />
                            ) : null}
                            {!isCompleted && !isFailed && !isSharingRecipient ? (
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gray-300 animate-pulse" />
                            ) : null}
                            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 transition-all duration-300 ${
                              isCompleted
                                ? "bg-emerald-100"
                                : isFailed
                                  ? "bg-red-100"
                                  : isSharingRecipient
                                    ? "bg-cyan-50 text-[#1d163d]"
                                    : "bg-gray-100"
                            }`}>{statusLabel}</span>
                          </span>
                        </div>
                        {(stageHistory.length > 0 || isSharingRecipient || isFailed) ? (
                          <div className={`ml-12 mt-2 border-t pt-2 ${isCompleted ? "border-emerald-200/70" : "border-gray-200"}`}>
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                className="text-xs font-medium text-[#1d163d] underline underline-offset-2"
                                onClick={() => {
                                  setShowStageDetailsByRecipient((current) => ({
                                    ...current,
                                    [recipient.user_id]: !isDetailsOpen,
                                  }));
                                }}
                              >
                                {isDetailsOpen ? "Hide details" : "View details"}
                              </button>
                              {stageHistory.length > 0 ? <span className="text-xs text-gray-500">{stageHistory.length} stage(s)</span> : null}
                            </div>
                            {isDetailsOpen ? (
                              <div className="mt-2 flex flex-col gap-1">
                                {stageHistory.length === 0 ? (
                                  <span className="flex items-center gap-1.5 text-xs text-gray-500">
                                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gray-300 animate-pulse" />
                                    <span>Waiting for first stage...</span>
                                  </span>
                                ) : null}
                                {stageHistory.map((stage) => {
                                  const isFailedStage = stage === "recipient_clone_failed";
                                  const isCurrentStage =
                                    !isCompleted
                                    && !isFailed
                                    && recipientCurrentStage[recipient.user_id] === stage;
                                  return (
                                    <span
                                      key={stage}
                                      className={`flex min-h-5 items-center gap-1.5 text-xs ${
                                        isFailedStage
                                          ? "text-red-700"
                                          : isCurrentStage
                                            ? "text-[#1d163d]"
                                            : "text-emerald-800"
                                      }`}
                                    >
                                      {isFailedStage ? (
                                        <LuX size={12} />
                                      ) : isCurrentStage ? (
                                        <span className="h-3 w-3 shrink-0 rounded-full border-2 border-[#46adb4]/25 border-t-[#46adb4] animate-spin" />
                                      ) : (
                                        <LuCheck size={12} />
                                      )}
                                      <span>{STAGE_LABELS[stage]}</span>
                                    </span>
                                  );
                                })}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
              {error ? <p className="mt-3 text-xs text-red-600">{error}</p> : null}
            </div>
          ) : (
            <>
          <div className="shrink-0 px-4 pb-4 pt-3">
            <div className="flex items-center gap-2 rounded bg-[#f6f8f8] px-3 py-2">
            <span className="flex w-9 min-h-6 self-stretch items-center justify-center rounded bg-[#eadc9c] text-xs font-semibold text-white">
              {(ownerName || ownerEmail || "Y").slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-[#1d163d]">{ownerName || "You"} (you)</span>
              {ownerEmail ? <span className="block text-xs text-gray-500">{ownerEmail}</span> : null}
            </span>
            <span className="text-xs text-gray-500">Owner</span>
            {projectName ? <span className="h-4 w-px bg-gray-300" aria-hidden /> : null}
            {projectName ? <span className="max-w-32 truncate text-xs text-gray-500">{projectName}</span> : null}
            </div>
            <div className="mt-3 border-b border-gray-200">
              <span className="inline-block border-b-2 border-[#46adb4] px-1 pb-2 text-xs font-medium text-[#1d163d]">Invite</span>
            </div>
            <label className="mt-4 block text-xs text-gray-500">Add Users</label>
            <div className="mt-2">
              <input
                className="h-10 w-full rounded-lg border border-gray-300 px-4 text-sm outline-none focus:border-[#1d163d]"
                placeholder="Search by name or email address ..."
                value={search}
                disabled={isLoading || isSharing}
                onChange={(event) => setSearch(event.target.value)}
              />
              {hasSearchQuery ? (
                <div className="mt-1 max-h-44 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                  {isLoading ? <p className="px-3 py-3 text-xs text-gray-500">Loading recipients...</p> : null}
                  {!isLoading && visibleRecipients.length === 0 ? (
                    <div className="flex min-h-10 items-center gap-2 px-3 py-2 text-sm text-gray-500">
                      <LuCircleAlert size={16} />
                      <span>No matching users are available.</span>
                    </div>
                  ) : null}
                  {!isLoading && visibleRecipients.map((recipient) => (
                    <button
                      key={recipient.user_id}
                      type="button"
                      className="flex w-full items-center gap-3 border-b border-gray-100 px-3 py-2 text-left transition-colors last:border-b-0 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={isSharing}
                      onClick={() => {
                        toggleRecipient(recipient.user_id);
                        setSearch("");
                      }}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[#99d8ea] text-xs font-semibold text-white">
                        {(recipient.name || recipient.email || "U").slice(0, 2).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[#1d163d]">{recipient.name || recipient.email || recipient.user_id}</span>
                        {recipient.email ? <span className="block truncate text-xs text-gray-500">{recipient.email}</span> : null}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pb-3">
          {!hasSearchQuery && selectedRecipients.length === 0 ? (
            <div className="mx-4 mt-3 rounded-lg bg-[#f4f7f7] px-3 py-3 text-sm text-gray-500">
              No recipients added yet - search above to add people.
            </div>
          ) : null}

          {selectedRecipients.length > 0 && (
            <div className="mx-4 mt-3">
              <div className="mb-2 grid grid-cols-[minmax(0,1fr)_96px_24px] items-center gap-3 px-1 text-xs font-medium text-gray-500">
                <span>User</span>
                <span className="text-center">Share Chat</span>
                <span aria-hidden />
              </div>
              <div className="flex max-h-44 flex-col overflow-y-auto rounded-lg border border-gray-200 bg-white">
              {selectedRecipients.map((recipient) => (
                <div
                  key={recipient.user_id}
                  className="grid grid-cols-[minmax(0,1fr)_96px_24px] items-center gap-3 border-b border-gray-100 px-3 py-3 last:border-b-0"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[#99d8ea] text-xs font-semibold text-white">
                      {(recipient.name || recipient.email || "U").slice(0, 2).toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-[#1d163d]">{recipient.name || recipient.email || recipient.user_id}</span>
                      {recipient.email ? <span className="block truncate text-xs text-gray-500">{recipient.email}</span> : null}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="relative h-3 w-10 justify-self-center overflow-visible rounded-full bg-[#eef8fa] transition-colors focus:outline-none"
                    onClick={() => {
                      setShareChatEnabled((current) => ({
                        ...current,
                        [recipient.user_id]: !(current[recipient.user_id] !== false),
                      }));
                    }}
                    disabled={isSharing}
                    aria-label={`Toggle chat sharing for ${recipient.name || recipient.email || recipient.user_id}`}
                    aria-pressed={shareChatEnabled[recipient.user_id] !== false}
                  >
                    <span
                      className={`absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full shadow-sm transition-transform ${shareChatEnabled[recipient.user_id] !== false ? "translate-x-2 bg-[#4fb8bf]" : "-translate-x-6 bg-[#b7c4cb]"}`}
                    />
                  </button>
                  <button
                    type="button"
                    className="flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:cursor-not-allowed"
                    aria-label={`Remove ${recipient.name || recipient.email}`}
                    disabled={isSharing}
                    onClick={() => toggleRecipient(recipient.user_id)}
                  >
                    <LuX size={16} />
                  </button>
                </div>
              ))}
              </div>
            </div>
          )}

          {error ? <p className="mx-4 mt-3 text-xs text-red-600">{error}</p> : null}
          </div>
            </>
          )}
        </div>

        <div className="flex shrink-0 justify-end border-t border-gray-200 px-4 py-5">
          {showProgress ? (
            <button
              type="button"
              className="rounded-lg bg-[#46adb4] px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => {
                if (!isSharing && failedRecipientIds.length > 0) {
                  void handleShare(failedRecipientIds);
                  return;
                }
                onClose();
              }}
              disabled={isSharing}
            >
              {isSharing ? "Sending…" : failedRecipientIds.length > 0 ? "Try again" : shareComplete ? "Done" : "Close"}
            </button>
          ) : (
            <button
              type="button"
              className="rounded-lg bg-[#46adb4] px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => setShowConfirm(true)}
              disabled={isLoading || isSharing || shareableRecipientIds.length === 0}
            >
              Send Invite
            </button>
          )}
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
