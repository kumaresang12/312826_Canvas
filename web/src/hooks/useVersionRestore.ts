import { useCallback, useEffect, useRef } from "react";

import {
  useGetVersionHistory,
  useGetVersionDraft,
  useGetJourneyDetails,
  type JourneyVersionItem,
} from "../api/session-api";
import { versionHistoryMsgToChatMessage } from "./sessionHelpers";
import { normalizeStrategyFlowDocument } from "../utils/journeyFlowTypes";
import type { ChatMessage } from "./useSession";
import type { StrategyFlowDocument } from "../utils/journeyFlowTypes";

interface UseVersionRestoreOptions {
  chatSessionId: string | null;
  journeyId: string | null;
  isActivelyStreaming: boolean;
  activeVersionId: string | null;
  setActiveVersionId: (id: string | null) => void;
  messagesRef: React.RefObject<ChatMessage[]>;
  setDocument: (doc: StrategyFlowDocument) => void;
  setVersionMessages: (msgs: ChatMessage[] | null) => void;
  setVersionHasDraftMessages: (has: boolean) => void;
  sessionSnapshotIdsRef: React.MutableRefObject<Set<string>>;
  setRestoringVersionId: (id: string | null) => void;
  setShowVersionHistory: (show: boolean) => void;
  onRestoreError: (title: string, message: string) => void;
  // From useVersionDraft — shared draft gate
  versionHasDraftMessages: boolean;
  draftResolutionCallbackRef: React.MutableRefObject<(() => Promise<void>) | null>;
  setShowDraftModal: (show: boolean) => void;
}

export interface UseVersionRestoreReturn {
  handleRestoreVersion: (v: JourneyVersionItem) => Promise<void>;
  handleSwitchToOriginalChat: () => Promise<void>;
}

export function useVersionRestore({
  chatSessionId,
  journeyId,
  isActivelyStreaming,
  activeVersionId,
  setActiveVersionId,
  messagesRef,
  setDocument,
  setVersionMessages,
  setVersionHasDraftMessages,
  sessionSnapshotIdsRef,
  setRestoringVersionId,
  setShowVersionHistory,
  onRestoreError,
  versionHasDraftMessages,
  draftResolutionCallbackRef,
  setShowDraftModal,
}: UseVersionRestoreOptions): UseVersionRestoreReturn {
  const getVersionHistory = useGetVersionHistory();
  const getVersionDraft = useGetVersionDraft();
  const getJourneyDetails = useGetJourneyDetails();

  const handleRestoreVersion = useCallback(
    async (v: JourneyVersionItem) => {
      if (!chatSessionId || !journeyId) return;

      const doRestore = async () => {
        setRestoringVersionId(v.journey_version_id);
        try {
          const [histRes, draft] = await Promise.all([
            getVersionHistory(chatSessionId, v.journey_version_id),
            getVersionDraft(journeyId, v.journey_version_id).catch(() => null),
          ]);
          const msgs = (histRes.messages ?? []).flatMap(versionHistoryMsgToChatMessage);
          setVersionMessages(msgs);
          sessionSnapshotIdsRef.current = new Set((messagesRef.current ?? []).map((m) => m.id));
          setVersionHasDraftMessages((histRes.messages ?? []).some((m) => m.is_draft === true));
          if (draft?.flow_json) {
            setDocument(normalizeStrategyFlowDocument(draft.flow_json as unknown as StrategyFlowDocument));
          }
          setActiveVersionId(v.journey_version_id);
          setShowVersionHistory(false);
        } catch (err) {
          console.warn("[useVersionRestore] handleRestoreVersion failed:", err);
          onRestoreError("Failed to load version", "Could not restore version history. Please try again.");
        } finally {
          setRestoringVersionId(null);
        }
      };

      if (activeVersionId !== null && activeVersionId !== v.journey_version_id && versionHasDraftMessages) {
        draftResolutionCallbackRef.current = doRestore;
        setShowDraftModal(true);
        return;
      }
      await doRestore();
    },
    [
      chatSessionId, journeyId, activeVersionId, versionHasDraftMessages,
      getVersionHistory, getVersionDraft, setDocument, setRestoringVersionId,
      setShowVersionHistory, onRestoreError, draftResolutionCallbackRef, setShowDraftModal,
      setActiveVersionId, messagesRef, sessionSnapshotIdsRef, setVersionMessages, setVersionHasDraftMessages,
    ],
  );

  const handleSwitchToOriginalChat = useCallback(async () => {
    const doSwitch = async () => {
      setActiveVersionId(null);
      setVersionMessages(null);
      setVersionHasDraftMessages(false);
      sessionSnapshotIdsRef.current = new Set((messagesRef.current ?? []).map((m) => m.id));
      if (journeyId) {
        try {
          const latestDoc = await getJourneyDetails(journeyId);
          setDocument(latestDoc);
        } catch {
          // Non-critical — canvas retains its current state.
        }
      }
      setShowVersionHistory(false);
    };

    if (activeVersionId !== null && versionHasDraftMessages) {
      draftResolutionCallbackRef.current = doSwitch;
      setShowDraftModal(true);
      return;
    }
    await doSwitch();
  }, [
    activeVersionId, versionHasDraftMessages, journeyId, getJourneyDetails, setDocument,
    draftResolutionCallbackRef, setShowDraftModal, setActiveVersionId, messagesRef,
    setShowVersionHistory, sessionSnapshotIdsRef, setVersionMessages, setVersionHasDraftMessages,
  ]);

  // Post-stream refresh: when a stream ends in version mode, re-fetch history so
  // newly-written draft rows appear in versionMessages.
  const prevIsActivelyStreamingRef = useRef(false);
  useEffect(() => {
    const wasStreaming = prevIsActivelyStreamingRef.current;
    prevIsActivelyStreamingRef.current = isActivelyStreaming;
    if (wasStreaming && !isActivelyStreaming && activeVersionId && chatSessionId) {
      void getVersionHistory(chatSessionId, activeVersionId)
        .then((histRes) => {
          const msgs = (histRes.messages ?? []).flatMap(versionHistoryMsgToChatMessage);
          setVersionMessages(msgs);
          setVersionHasDraftMessages((histRes.messages ?? []).some((m) => m.is_draft === true));
        })
        .catch((err) => {
          console.warn("[useVersionRestore] post-stream refresh failed:", err);
        });
    }
  }, [isActivelyStreaming, activeVersionId, chatSessionId, getVersionHistory, setVersionMessages, setVersionHasDraftMessages]);

  return {
    handleRestoreVersion,
    handleSwitchToOriginalChat,
  };
}
