import { useCallback, useRef } from "react";

import {
  useGetVersionHistory,
  useGetVersionDraft,
  useGetChatSessionHistory,
  useGetJourneyDraft,
  useRestoreActiveVersion,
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
  isVersionViewMode: boolean;
  setActiveVersionId: (id: string | null) => void;
  setIsVersionViewMode: (isView: boolean) => void;
  messagesRef: React.RefObject<ChatMessage[]>;
  setDocument: (doc: StrategyFlowDocument) => void;
  setVersionMessages: (msgs: ChatMessage[] | null) => void;
  setVersionHasDraftMessages: (has: boolean) => void;
  setHasLocalChatDirty?: (dirty: boolean) => void;
  /** Local chat dirty flag (new edits since last refresh) OR combined with is_draft. */
  hasUnsavedChanges: boolean;
  sessionSnapshotIdsRef: React.MutableRefObject<Set<string>>;
  setRestoringVersionId: (id: string | null) => void;
  setShowVersionHistory: (show: boolean) => void;
  onRestoreError: (title: string, message: string) => void;
  draftResolutionCallbackRef: React.MutableRefObject<(() => Promise<void>) | null>;
  setShowDraftModal: (show: boolean) => void;
}

export interface UseVersionRestoreReturn {
  handleViewVersion: (v: JourneyVersionItem) => Promise<void>;
  handleRestoreVersion: (v: JourneyVersionItem) => Promise<void>;
  handleExitVersionView: () => Promise<void>;
}

function applyHistoryToUi(
  histRes: { messages?: Array<{ is_draft?: boolean } & Record<string, unknown>> },
  setVersionMessages: (msgs: ChatMessage[] | null) => void,
  setVersionHasDraftMessages: (has: boolean) => void,
  sessionSnapshotIdsRef: React.MutableRefObject<Set<string>>,
  messagesRef: React.RefObject<ChatMessage[]>,
) {
  const msgs = (histRes.messages ?? []).flatMap(versionHistoryMsgToChatMessage);
  setVersionMessages(msgs);
  sessionSnapshotIdsRef.current = new Set((messagesRef.current ?? []).map((m) => m.id));
  setVersionHasDraftMessages((histRes.messages ?? []).some((m) => m.is_draft === true));
}

export function useVersionRestore({
  chatSessionId,
  journeyId,
  activeVersionId,
  isVersionViewMode,
  setActiveVersionId,
  setIsVersionViewMode,
  messagesRef,
  setDocument,
  setVersionMessages,
  setVersionHasDraftMessages,
  setHasLocalChatDirty,
  hasUnsavedChanges,
  sessionSnapshotIdsRef,
  setRestoringVersionId,
  setShowVersionHistory,
  onRestoreError,
  draftResolutionCallbackRef,
  setShowDraftModal,
}: UseVersionRestoreOptions): UseVersionRestoreReturn {
  const getVersionHistory = useGetVersionHistory();
  const getVersionDraft = useGetVersionDraft();
  const getChatSessionHistory = useGetChatSessionHistory();
  const getJourneyDraft = useGetJourneyDraft();
  const restoreActiveVersion = useRestoreActiveVersion();

  /** Live context before entering View — restored on exit View. */
  const liveVersionIdBeforeViewRef = useRef<string | null>(null);

  /** View: history+draft with ?version_id=&view=true. Does NOT call POST /restore. */
  const loadViewVersion = useCallback(
    async (v: JourneyVersionItem) => {
      if (!chatSessionId || !journeyId) return;
      setRestoringVersionId(v.journey_version_id);
      try {
        if (!isVersionViewMode) {
          liveVersionIdBeforeViewRef.current = activeVersionId;
        }
        const [histRes, draft] = await Promise.all([
          getVersionHistory(chatSessionId, v.journey_version_id, { view: true }),
          getVersionDraft(journeyId, v.journey_version_id, { view: true }).catch(() => null),
        ]);
        applyHistoryToUi(
          histRes,
          setVersionMessages,
          setVersionHasDraftMessages,
          sessionSnapshotIdsRef,
          messagesRef,
        );
        if (draft?.flow_json) {
          setDocument(normalizeStrategyFlowDocument(draft.flow_json as unknown as StrategyFlowDocument));
        }
        setActiveVersionId(v.journey_version_id);
        setIsVersionViewMode(true);
        setShowVersionHistory(false);
      } catch (err) {
        console.warn("[useVersionRestore] loadViewVersion failed:", err);
        onRestoreError("Failed to load version", "Could not load version history. Please try again.");
      } finally {
        setRestoringVersionId(null);
      }
    },
    [
      chatSessionId,
      journeyId,
      activeVersionId,
      isVersionViewMode,
      getVersionHistory,
      getVersionDraft,
      setDocument,
      setRestoringVersionId,
      setShowVersionHistory,
      onRestoreError,
      setActiveVersionId,
      setIsVersionViewMode,
      messagesRef,
      sessionSnapshotIdsRef,
      setVersionMessages,
      setVersionHasDraftMessages,
    ],
  );

  /** Live refresh: bare history + draft (no version_id / view). */
  const loadLiveContext = useCallback(
    async (versionIdForContext: string | null) => {
      if (!chatSessionId || !journeyId) return;
      setRestoringVersionId(versionIdForContext ?? "live");
      try {
        const [histRes, draftDoc] = await Promise.all([
          getChatSessionHistory(chatSessionId),
          getJourneyDraft(journeyId).catch(() => null),
        ]);
        applyHistoryToUi(
          histRes,
          setVersionMessages,
          setVersionHasDraftMessages,
          sessionSnapshotIdsRef,
          messagesRef,
        );
        if (draftDoc) {
          setDocument(normalizeStrategyFlowDocument(draftDoc));
        }
        setActiveVersionId(versionIdForContext);
        setIsVersionViewMode(false);
        setHasLocalChatDirty?.(false);
        setShowVersionHistory(false);
      } catch (err) {
        console.warn("[useVersionRestore] loadLiveContext failed:", err);
        onRestoreError("Failed to refresh", "Could not refresh chat and canvas. Please try again.");
      } finally {
        setRestoringVersionId(null);
      }
    },
    [
      chatSessionId,
      journeyId,
      getChatSessionHistory,
      getJourneyDraft,
      setDocument,
      setRestoringVersionId,
      setShowVersionHistory,
      onRestoreError,
      setActiveVersionId,
      setIsVersionViewMode,
      setHasLocalChatDirty,
      messagesRef,
      sessionSnapshotIdsRef,
      setVersionMessages,
      setVersionHasDraftMessages,
    ],
  );

  const gateIfUnsaved = useCallback(
    (next: () => Promise<void>) => {
      if (
        activeVersionId !== null &&
        hasUnsavedChanges &&
        !isVersionViewMode
      ) {
        draftResolutionCallbackRef.current = next;
        setShowDraftModal(true);
        return true;
      }
      return false;
    },
    [
      activeVersionId,
      hasUnsavedChanges,
      isVersionViewMode,
      draftResolutionCallbackRef,
      setShowDraftModal,
    ],
  );

  const handleViewVersion = useCallback(
    async (v: JourneyVersionItem) => {
      if (activeVersionId === v.journey_version_id && isVersionViewMode) return;
      if (
        activeVersionId !== null &&
        activeVersionId !== v.journey_version_id &&
        hasUnsavedChanges &&
        !isVersionViewMode
      ) {
        draftResolutionCallbackRef.current = () => loadViewVersion(v);
        setShowDraftModal(true);
        return;
      }
      await loadViewVersion(v);
    },
    [
      activeVersionId,
      isVersionViewMode,
      hasUnsavedChanges,
      draftResolutionCallbackRef,
      setShowDraftModal,
      loadViewVersion,
    ],
  );

  /** Restore: await POST /restore, then bare history + draft. */
  const handleRestoreVersion = useCallback(
    async (v: JourneyVersionItem) => {
      const doRestore = async () => {
        if (!journeyId) return;
        setRestoringVersionId(v.journey_version_id);
        try {
          await restoreActiveVersion(journeyId, v.journey_version_id);
          await loadLiveContext(v.journey_version_id);
        } catch (err) {
          console.warn("[useVersionRestore] handleRestoreVersion failed:", err);
          onRestoreError("Failed to restore version", "Could not restore this version. Please try again.");
          setRestoringVersionId(null);
        }
      };

      if (gateIfUnsaved(doRestore)) return;
      if (
        activeVersionId !== null &&
        activeVersionId !== v.journey_version_id &&
        hasUnsavedChanges &&
        isVersionViewMode
      ) {
        // Viewing a different version with no editable drafts — allow restore without modal.
      }
      await doRestore();
    },
    [
      journeyId,
      restoreActiveVersion,
      loadLiveContext,
      onRestoreError,
      setRestoringVersionId,
      gateIfUnsaved,
      activeVersionId,
      hasUnsavedChanges,
      isVersionViewMode,
    ],
  );

  /** Exit View via clock toggle: back to live context + bare refresh. */
  const handleExitVersionView = useCallback(async () => {
    if (!isVersionViewMode) {
      setShowVersionHistory(false);
      return;
    }
    const liveId = liveVersionIdBeforeViewRef.current;
    liveVersionIdBeforeViewRef.current = null;
    await loadLiveContext(liveId);
  }, [isVersionViewMode, loadLiveContext, setShowVersionHistory]);

  return {
    handleViewVersion,
    handleRestoreVersion,
    handleExitVersionView,
  };
}
