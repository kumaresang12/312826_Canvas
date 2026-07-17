import { useCallback } from "react";

import {
  useGetVersionHistory,
  useGetVersionDraft,
  useGetJourneyDetails,
  useRestoreActiveVersion,
  useClearActiveVersion,
  type JourneyVersionItem,
} from "../api/session-api";
import { versionHistoryMsgToChatMessage } from "./sessionHelpers";
import { normalizeStrategyFlowDocument } from "../utils/journeyFlowTypes";
import type { ChatMessage } from "./useSession";
import type { StrategyFlowDocument } from "../utils/journeyFlowTypes";

interface UseVersionRestoreOptions {
  chatSessionId: string | null;
  journeyId: string | null;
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
  handleViewVersion: (v: JourneyVersionItem) => Promise<void>;
  handleRestoreVersion: (v: JourneyVersionItem) => Promise<void>;
  handleSwitchToOriginalChat: () => Promise<void>;
}

export function useVersionRestore({
  chatSessionId,
  journeyId,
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
  const restoreActiveVersion = useRestoreActiveVersion();
  const clearActiveVersion = useClearActiveVersion();

  /** Shared: load history + draft into the playground without touching active_version_id on the server. */
  const loadVersion = useCallback(
    async (v: JourneyVersionItem) => {
      if (!chatSessionId || !journeyId) return;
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
        console.warn("[useVersionRestore] loadVersion failed:", err);
        onRestoreError("Failed to load version", "Could not restore version history. Please try again.");
      } finally {
        setRestoringVersionId(null);
      }
    },
    [
      chatSessionId, journeyId,
      getVersionHistory, getVersionDraft, setDocument, setRestoringVersionId,
      setShowVersionHistory, onRestoreError,
      setActiveVersionId, messagesRef, sessionSnapshotIdsRef, setVersionMessages,
      setVersionHasDraftMessages,
    ],
  );

  /** View: load history + draft into playground. Does NOT persist active_version_id. */
  const handleViewVersion = useCallback(
    async (v: JourneyVersionItem) => {
      if (activeVersionId !== null && activeVersionId !== v.journey_version_id && versionHasDraftMessages) {
        draftResolutionCallbackRef.current = () => loadVersion(v);
        setShowDraftModal(true);
        return;
      }
      await loadVersion(v);
    },
    [activeVersionId, versionHasDraftMessages, draftResolutionCallbackRef, setShowDraftModal, loadVersion],
  );

  /** Restore: load history + draft AND call POST /restore to persist active_version_id on the journey. */
  const handleRestoreVersion = useCallback(
    async (v: JourneyVersionItem) => {
      const doRestore = async () => {
        await loadVersion(v);
        // Fire-and-forget the persist call — version is already loaded into the UI.
        // Non-fatal if it fails; the user can retry via the restore button.
        if (journeyId) {
          restoreActiveVersion(journeyId, v.journey_version_id).catch((err) => {
            console.warn("[useVersionRestore] restoreActiveVersion failed (non-fatal):", err);
          });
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
      activeVersionId, versionHasDraftMessages, journeyId,
      restoreActiveVersion, draftResolutionCallbackRef, setShowDraftModal, loadVersion,
    ],
  );

  const handleSwitchToOriginalChat = useCallback(async () => {
    const doSwitch = async () => {
      setActiveVersionId(null);
      setVersionMessages(null);
      setVersionHasDraftMessages(false);
      sessionSnapshotIdsRef.current = new Set((messagesRef.current ?? []).map((m) => m.id));
      if (journeyId) {
        // Clear persisted active_version_id on the server (fire-and-forget).
        clearActiveVersion(journeyId).catch((err) => {
          console.warn("[useVersionRestore] clearActiveVersion failed (non-fatal):", err);
        });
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
    activeVersionId, versionHasDraftMessages, journeyId,
    clearActiveVersion, getJourneyDetails, setDocument,
    draftResolutionCallbackRef, setShowDraftModal, setActiveVersionId, messagesRef,
    setShowVersionHistory, sessionSnapshotIdsRef, setVersionMessages, setVersionHasDraftMessages,
  ]);

  return {
    handleViewVersion,
    handleRestoreVersion,
    handleSwitchToOriginalChat,
  };
}
