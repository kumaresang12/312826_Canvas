import { useCallback, useRef, useState } from "react";

import {
  useCommitVersionDraft,
  useDiscardVersionChanges,
  useGetChatSessionHistory,
} from "../api/session-api";
import { versionHistoryMsgToChatMessage } from "./sessionHelpers";
import { useJourneyDraftDirtyStore } from "../stores/useJourneyDraftDirtyStore";
import type { ChatMessage } from "./useSession";

interface UseVersionDraftOptions {
  chatSessionId: string | null;
  journeyId: string | null;
  activeVersionId: string | null;
  setActiveVersionId: (id: string | null) => void;
  setIsVersionViewMode: (isView: boolean) => void;
  setVersionMessages: (msgs: ChatMessage[] | null) => void;
  setVersionHasDraftMessages: (has: boolean) => void;
  setHasLocalChatDirty: (dirty: boolean) => void;
  messagesRef: React.RefObject<ChatMessage[]>;
  sessionSnapshotIdsRef: React.MutableRefObject<Set<string>>;
  setActiveVersionLabel?: (label: string | null) => void;
}

export interface UseVersionDraftReturn {
  showDraftModal: boolean;
  setShowDraftModal: (show: boolean) => void;
  isDraftCommitting: boolean;
  draftResolutionCallbackRef: React.MutableRefObject<(() => Promise<void>) | null>;
  handleDraftModalCommit: () => void;
  handleDraftModalDiscard: () => Promise<void>;
  handleDraftModalCancel: () => void;
  showLabelDialog: boolean;
  handleLabelConfirm: (label: string | null) => Promise<void>;
  handleLabelCancel: () => void;
}

export function useVersionDraft({
  chatSessionId,
  journeyId,
  activeVersionId,
  setActiveVersionId,
  setIsVersionViewMode,
  setVersionMessages,
  setVersionHasDraftMessages,
  setHasLocalChatDirty,
  messagesRef,
  sessionSnapshotIdsRef,
  setActiveVersionLabel,
}: UseVersionDraftOptions): UseVersionDraftReturn {
  const [showDraftModal, setShowDraftModal] = useState(false);
  const [showLabelDialog, setShowLabelDialog] = useState(false);
  const [isDraftCommitting, setIsDraftCommitting] = useState(false);
  const draftResolutionCallbackRef = useRef<(() => Promise<void>) | null>(null);

  const commitVersionDraft = useCommitVersionDraft();
  const discardVersionChanges = useDiscardVersionChanges();
  const getChatSessionHistory = useGetChatSessionHistory();

  // Step 1: "Save" in UnsavedDraftModal → hide draft modal, show label dialog.
  const handleDraftModalCommit = useCallback(() => {
    setShowDraftModal(false);
    setShowLabelDialog(true);
  }, []);

  // Step 2: user confirms (or skips) a label in VersionLabelDialog → commit with label.
  const handleLabelConfirm = useCallback(async (label: string | null) => {
    setShowLabelDialog(false);
    if (!journeyId || !activeVersionId || !chatSessionId) return;
    setIsDraftCommitting(true);
    try {
      const newVersion = await commitVersionDraft(journeyId, activeVersionId, label);
      const newVersionId = newVersion.journey_version_id;
      // History only here. Draft reload is owned by journey-live-draft-refresh
      // (Canvas hierarchical). Versions fetch is owned by the resolution callback
      // (openVersionList) so we do not triple-hit /draft and double-hit /versions.
      const histRes = await getChatSessionHistory(chatSessionId);
      const msgs = (histRes.messages ?? []).flatMap(versionHistoryMsgToChatMessage);
      setVersionMessages(msgs);
      sessionSnapshotIdsRef.current = new Set((messagesRef.current ?? []).map((m) => m.id));
      setVersionHasDraftMessages((histRes.messages ?? []).some((m) => m.is_draft === true));
      setHasLocalChatDirty(false);
      useJourneyDraftDirtyStore.getState().setDirty(false);
      setActiveVersionId(newVersionId);
      setIsVersionViewMode(false);
      setActiveVersionLabel?.(
        newVersion.label ??
          (label && label.trim().length > 0 ? label : null) ??
          `Version ${newVersion.version_seq}`,
      );
      window.dispatchEvent(new CustomEvent("journey-live-draft-refresh"));
    } catch (err) {
      console.warn("[useVersionDraft] commit failed:", err);
    } finally {
      setIsDraftCommitting(false);
      const cb = draftResolutionCallbackRef.current;
      draftResolutionCallbackRef.current = null;
      await cb?.();
    }
  }, [
    journeyId,
    activeVersionId,
    chatSessionId,
    commitVersionDraft,
    getChatSessionHistory,
    setVersionMessages,
    setVersionHasDraftMessages,
    setHasLocalChatDirty,
    setActiveVersionId,
    setIsVersionViewMode,
    setActiveVersionLabel,
    messagesRef,
    sessionSnapshotIdsRef,
  ]);

  // Step 2 (cancel): user closes VersionLabelDialog without saving → reopen draft modal.
  const handleLabelCancel = useCallback(() => {
    setShowLabelDialog(false);
    setShowDraftModal(true);
  }, []);

  const handleDraftModalDiscard = useCallback(async () => {
    if (!journeyId || !activeVersionId || !chatSessionId) return;
    try {
      await discardVersionChanges(journeyId, activeVersionId);
      setVersionHasDraftMessages(false);
      setHasLocalChatDirty(false);
      useJourneyDraftDirtyStore.getState().setDirty(false);
      // Chat only here. Canvas reload is owned by journey-live-draft-refresh
      // (avoids a second GET /draft). Versions fetch is owned by the resolution
      // callback when opening the version list.
      const histRes = await getChatSessionHistory(chatSessionId);
      const msgs = (histRes.messages ?? []).flatMap(versionHistoryMsgToChatMessage);
      setVersionMessages(msgs);
      sessionSnapshotIdsRef.current = new Set((messagesRef.current ?? []).map((m) => m.id));
      window.dispatchEvent(new CustomEvent("journey-live-draft-refresh"));
    } catch (err) {
      console.warn("[useVersionDraft] discard failed:", err);
    } finally {
      setShowDraftModal(false);
      const cb = draftResolutionCallbackRef.current;
      draftResolutionCallbackRef.current = null;
      await cb?.();
    }
  }, [
    journeyId,
    activeVersionId,
    chatSessionId,
    discardVersionChanges,
    getChatSessionHistory,
    setVersionMessages,
    setVersionHasDraftMessages,
    setHasLocalChatDirty,
    messagesRef,
    sessionSnapshotIdsRef,
  ]);

  const handleDraftModalCancel = useCallback(() => {
    draftResolutionCallbackRef.current = null;
    setShowDraftModal(false);
  }, []);

  return {
    showDraftModal,
    setShowDraftModal,
    showLabelDialog,
    handleLabelConfirm,
    handleLabelCancel,
    isDraftCommitting,
    draftResolutionCallbackRef,
    handleDraftModalCommit,
    handleDraftModalDiscard,
    handleDraftModalCancel,
  };
}
