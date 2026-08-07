import { useCallback, useRef } from "react";

import {
  useGetVersionHistory,
  useGetChatSessionHistory,
  useRestoreActiveVersion,
  type JourneyVersionItem,
} from "../api/session-api";
import { versionHistoryMsgToChatMessage } from "./sessionHelpers";
import type { ChatMessage } from "./useSession";

interface UseVersionRestoreOptions {
  chatSessionId: string | null;
  journeyId: string | null;
  activeVersionId: string | null;
  isVersionViewMode: boolean;
  setActiveVersionId: (id: string | null) => void;
  setIsVersionViewMode: (isView: boolean) => void;
  messagesRef: React.RefObject<ChatMessage[]>;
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
  /** When true, skip unsaved-changes modal — templates are read-only for reviewers. */
  isTemplateChat?: boolean;
  /** Updates the chat header title for the active/viewed version. */
  setActiveVersionLabel?: (label: string | null) => void;
  /** Current header label — captured when entering View so Exit can restore it. */
  activeVersionLabel?: string | null;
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
  isTemplateChat = false,
  setActiveVersionLabel,
  activeVersionLabel,
}: UseVersionRestoreOptions): UseVersionRestoreReturn {
  const getVersionHistory = useGetVersionHistory();
  const getChatSessionHistory = useGetChatSessionHistory();
  const restoreActiveVersion = useRestoreActiveVersion();

  /** Live context before entering View — restored on exit View. */
  const liveVersionIdBeforeViewRef = useRef<string | null>(null);
  const liveVersionLabelBeforeViewRef = useRef<string | null>(null);

  /**
   * View: history with ?version_id=&view=true. Does NOT call POST /restore.
   * Draft is loaded once by useHierarchicalJourneyFlow when view flags flip
   * (avoids duplicate GET /draft).
   */
  const loadViewVersion = useCallback(
    async (v: JourneyVersionItem) => {
      if (!chatSessionId || !journeyId) return;
      setRestoringVersionId(v.journey_version_id);
      try {
        if (!isVersionViewMode) {
          liveVersionIdBeforeViewRef.current = activeVersionId;
          liveVersionLabelBeforeViewRef.current = activeVersionLabel ?? null;
        }
        const histRes = await getVersionHistory(chatSessionId, v.journey_version_id, {
          view: true,
        });
        applyHistoryToUi(
          histRes,
          setVersionMessages,
          setVersionHasDraftMessages,
          sessionSnapshotIdsRef,
          messagesRef,
        );
        setActiveVersionId(v.journey_version_id);
        setIsVersionViewMode(true);
        setActiveVersionLabel?.(v.label ?? `Version ${v.version_seq}`);
        // The eye action is a view transition, not just a selection in the
        // version list. Once the version-scoped history has loaded, return the
        // right panel to the chat transcript so it matches the read-only canvas.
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
      activeVersionLabel,
      getVersionHistory,
      setRestoringVersionId,
      onRestoreError,
      setActiveVersionId,
      setIsVersionViewMode,
      setActiveVersionLabel,
      messagesRef,
      sessionSnapshotIdsRef,
      setVersionMessages,
      setVersionHasDraftMessages,
    ],
  );

  /**
   * Live refresh: bare history (+ optional bare draft).
   * When exiting View, skip draft here — hierarchical reload covers it.
   * When restoring while already live, fetch draft here (hierarchical scope stays "live").
   */
  const loadLiveContext = useCallback(
    async (
      versionIdForContext: string | null,
      options?: { fetchDraft?: boolean; versionLabel?: string | null },
    ) => {
      if (!chatSessionId || !journeyId) return;
      const fetchDraft = options?.fetchDraft ?? true;
      setRestoringVersionId(versionIdForContext ?? "live");
      try {
        const histRes = await getChatSessionHistory(chatSessionId);
        applyHistoryToUi(
          histRes,
          setVersionMessages,
          setVersionHasDraftMessages,
          sessionSnapshotIdsRef,
          messagesRef,
        );
        setActiveVersionId(versionIdForContext);
        setIsVersionViewMode(false);
        if (options?.versionLabel !== undefined) {
          setActiveVersionLabel?.(options.versionLabel);
        }
        setHasLocalChatDirty?.(false);
        setShowVersionHistory(false);
        // Live restore: one canvas GET /draft via refresh event.
        // Exit-view (fetchDraft=false): hierarchical reload is triggered by
        // draftScopeKey flipping view→live — do not dispatch a second fetch.
        if (fetchDraft) {
          window.dispatchEvent(new CustomEvent("journey-live-draft-refresh"));
        }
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
      setRestoringVersionId,
      setShowVersionHistory,
      onRestoreError,
      setActiveVersionId,
      setIsVersionViewMode,
      setActiveVersionLabel,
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
        !isTemplateChat &&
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
      isTemplateChat,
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
      // Any View while live with unsaved changes (including the active version).
      if (!isTemplateChat && activeVersionId !== null && hasUnsavedChanges && !isVersionViewMode) {
        draftResolutionCallbackRef.current = () => loadViewVersion(v);
        setShowDraftModal(true);
        return;
      }
      await loadViewVersion(v);
    },
    [
      isTemplateChat,
      activeVersionId,
      isVersionViewMode,
      hasUnsavedChanges,
      draftResolutionCallbackRef,
      setShowDraftModal,
      loadViewVersion,
    ],
  );

  /** Restore: await POST /restore, then bare history + draft (once). */
  const handleRestoreVersion = useCallback(
    async (v: JourneyVersionItem) => {
      const doRestore = async () => {
        if (!journeyId) return;
        setRestoringVersionId(v.journey_version_id);
        try {
          await restoreActiveVersion(journeyId, v.journey_version_id);
          // If we were viewing, hierarchical will reload bare draft when view→live.
          // If already live, hierarchical scope stays "live" so we fetch draft here.
          await loadLiveContext(v.journey_version_id, {
            fetchDraft: !isVersionViewMode,
            versionLabel: v.label ?? `Version ${v.version_seq}`,
          });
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

  /** Exit View via clock toggle: back to live context; hierarchical reloads draft. */
  const handleExitVersionView = useCallback(async () => {
    if (!isVersionViewMode) {
      setShowVersionHistory(false);
      return;
    }
    const liveId = liveVersionIdBeforeViewRef.current;
    const liveLabel = liveVersionLabelBeforeViewRef.current;
    liveVersionIdBeforeViewRef.current = null;
    liveVersionLabelBeforeViewRef.current = null;
    await loadLiveContext(liveId, {
      fetchDraft: false,
      versionLabel: liveLabel,
    });
  }, [isVersionViewMode, loadLiveContext, setShowVersionHistory]);

  return {
    handleViewVersion,
    handleRestoreVersion,
    handleExitVersionView,
  };
}
