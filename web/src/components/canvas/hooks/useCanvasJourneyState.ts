import { useCallback, useEffect, useMemo, useRef } from 'react';

import {
  useCreateJourneyVersion,
  type JourneyExecutionTimingResponse,
} from '../../../api/session-api';
import { useGetJourneyExecutionTiming } from '../../../api/session-api';
import { useHierarchicalJourneyFlow } from '../../../hooks/useHierarchicalJourneyFlow';
import {
  useCanvasSessionStore,
  useStepProgress,
  useStrategyFlowStore,
  useTabContentStore,
} from '../../../stores';
import type { DocTab } from '../types';
import type { CanvasToastState } from '../types';

export interface UseCanvasJourneyStateOptions {
  activeChatSessionId?: string;
  sessionJourneyId?: string;
  sessionProjectId?: string | null;
  journeyStatus?: string;
  docTabs: DocTab[];
  activeDocTabId: string;
  pendingChatBindingTabRef: React.RefObject<string | null>;
  journeyTimingById: Record<string, JourneyExecutionTimingResponse | null>;
  setJourneyTimingById: React.Dispatch<
    React.SetStateAction<Record<string, JourneyExecutionTimingResponse | null>>
  >;
  journeyRunStarted: boolean;
  setJourneyRunStarted: React.Dispatch<React.SetStateAction<boolean>>;
  isCanvasWorkspace: boolean;
  isAskModeSession: boolean;
  setJourneySaveToast: React.Dispatch<
    React.SetStateAction<CanvasToastState | null>
  >;
}

export function useCanvasJourneyState({
  activeChatSessionId,
  sessionJourneyId,
  sessionProjectId,
  journeyStatus,
  docTabs,
  activeDocTabId,
  pendingChatBindingTabRef,
  journeyTimingById,
  setJourneyTimingById,
  journeyRunStarted,
  setJourneyRunStarted,
  isCanvasWorkspace,
  isAskModeSession,
  setJourneySaveToast,
}: UseCanvasJourneyStateOptions) {
  const getCachedSessionSnapshot = useTabContentStore((state) => state.getSessionSnapshot);
  const setTabSessionSnapshot = useTabContentStore((state) => state.setSessionSnapshot);
  const { document: journeyDocument } = useStrategyFlowStore();
  const persistedJourneyId = useCanvasSessionStore((s) => s.journeyId);
  const draftId = useCanvasSessionStore((s) => s.draftId);
  const createJourneyVersion = useCreateJourneyVersion();
  const fetchedJourneyTimingIdsRef = useRef<Set<string>>(new Set());
  const getJourneyExecutionTiming = useGetJourneyExecutionTiming();

  // Derive the active tab's own chatSessionId FIRST so we can gate journey
  // resolution on it. A pending new "+" tab has no chatSessionId yet — in that
  // window no journey should be resolved regardless of what the AppShell session
  // still holds (it still reflects the previous tab until the new session is
  // created, which is the root cause of journey bleed-through).
  const activeDocTabChatSessionId = docTabs.find(
    (tab) => tab.id === activeDocTabId,
  )?.chatSessionId;
  const isPendingBindingActiveTab =
    pendingChatBindingTabRef.current === activeDocTabId &&
    activeDocTabChatSessionId == null;
  const effectiveJourneyContextChatSessionId =
    activeDocTabChatSessionId ??
    (isPendingBindingActiveTab ? undefined : activeChatSessionId);
  const activeDocTabSessionSnapshot = effectiveJourneyContextChatSessionId
    ? getCachedSessionSnapshot(effectiveJourneyContextChatSessionId)
    : null;
  const hasActiveDocTabSessionSnapshot = activeDocTabSessionSnapshot !== null;
  const canUseSessionFallback =
    effectiveJourneyContextChatSessionId != null &&
    effectiveJourneyContextChatSessionId === activeChatSessionId;

  // Only resolve a journeyId when the active tab actually owns a chat session.
  // If activeDocTabChatSessionId is undefined (new/pending tab) we pass
  // undefined so useHierarchicalJourneyFlow shows an empty canvas immediately.
  const resolvedJourneyId = effectiveJourneyContextChatSessionId
    ? (activeDocTabSessionSnapshot?.journeyId ??
      (canUseSessionFallback ? sessionJourneyId : undefined) ??
      undefined)
    : undefined;
  const resolvedJourneyStatusForActiveTab = effectiveJourneyContextChatSessionId
    ? hasActiveDocTabSessionSnapshot
      ? (activeDocTabSessionSnapshot.journeyStatus ??
        (canUseSessionFallback ? journeyStatus : undefined) ??
        undefined)
      : canUseSessionFallback
        ? journeyStatus
        : undefined
    : undefined;

  // Keep journey id isolated per chat tab and reactive for first-load rendering.
  useEffect(() => {
    if (!activeChatSessionId || !sessionJourneyId) return;
    setTabSessionSnapshot(activeChatSessionId, {
      journeyId: sessionJourneyId,
    });
  }, [activeChatSessionId, sessionJourneyId, setTabSessionSnapshot]);

  // Persist journeyStatus in tab snapshot so it survives tab switches and
  // left-rail re-opens.
  useEffect(() => {
    if (!activeChatSessionId || journeyStatus == null) return;
    setTabSessionSnapshot(activeChatSessionId, {
      journeyStatus,
    });
  }, [activeChatSessionId, journeyStatus, setTabSessionSnapshot]);

  // Load hierarchical journey data (V3) from /drafts API only.
  // journeyId is undefined for pending tabs → hook returns null
  // immediately without hitting the API.
  const {
    document: hierarchicalDocument,
    isLoading: isHierarchicalLoading,
    reload: reloadHierarchicalJourney,
  } = useHierarchicalJourneyFlow({
      journeyId: resolvedJourneyId,
      contextKey: effectiveJourneyContextChatSessionId,
    });

  // Debug logging
  useEffect(() => {
    console.log("[Canvas] Journey state:", {
      sessionJourneyId,
      persistedJourneyId,
      resolvedJourneyId,
      hierarchicalDocument: hierarchicalDocument ? "present" : "null",
      isHierarchicalLoading,
      phasesCount: hierarchicalDocument?.phases?.length ?? 0,
      isPendingBindingActiveTab,
      isCanvasWorkspace,
      isAskModeSession,
      pendingChatBindingTab: !!pendingChatBindingTabRef.current,
    });
  }, [
    sessionJourneyId,
    persistedJourneyId,
    resolvedJourneyId,
    hierarchicalDocument,
    isHierarchicalLoading,
    isPendingBindingActiveTab,
    isCanvasWorkspace,
    isAskModeSession,
  ]);

  // Check journey_status from session API to enable preview.
  // Also resets journeyRunStarted when switching to a tab whose session has not started execution,
  // preventing state from tab 1 leaking into tab 2.
  useEffect(() => {
    if (resolvedJourneyStatusForActiveTab == null) return;
    if (
      resolvedJourneyStatusForActiveTab === "execution_started" ||
      resolvedJourneyStatusForActiveTab === "execution_completed" ||
      resolvedJourneyStatusForActiveTab === "execution_failed" ||
      resolvedJourneyStatusForActiveTab === "partially_executed"
    ) {
      setJourneyRunStarted(true);
    } else {
      setJourneyRunStarted(false);
    }
  }, [resolvedJourneyStatusForActiveTab]);

  const activeJourneyTiming = useMemo(() => {
    if (!resolvedJourneyId) {
      return null;
    }
    return journeyTimingById[resolvedJourneyId] ?? null;
  }, [journeyTimingById, resolvedJourneyId]);

  // Fetch journey timing once right after draft-backed journey is available in canvas.
  useEffect(() => {
    if (!resolvedJourneyId || !hierarchicalDocument) return;
    if (fetchedJourneyTimingIdsRef.current.has(resolvedJourneyId)) return;

    fetchedJourneyTimingIdsRef.current.add(resolvedJourneyId);

    let cancelled = false;
    void (async () => {
      try {
        const timing = await getJourneyExecutionTiming(resolvedJourneyId);
        if (cancelled) return;
        setJourneyTimingById((prev) => ({
          ...prev,
          [resolvedJourneyId]: timing,
        }));
      } catch {
        if (cancelled) return;
        setJourneyTimingById((prev) => ({
          ...prev,
          [resolvedJourneyId]: null,
        }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [getJourneyExecutionTiming, hierarchicalDocument, resolvedJourneyId]);

  // Re-fetch journey timing when execution completes so the timer shows final elapsed time.
  useEffect(() => {
    if (
      !resolvedJourneyId ||
      !resolvedJourneyStatusForActiveTab ||
      (resolvedJourneyStatusForActiveTab !== "execution_completed" &&
        resolvedJourneyStatusForActiveTab !== "partially_executed" &&
        resolvedJourneyStatusForActiveTab !== "execution_failed")
    ) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const timing = await getJourneyExecutionTiming(resolvedJourneyId);
        if (cancelled) return;
        setJourneyTimingById((prev) => ({
          ...prev,
          [resolvedJourneyId]: timing,
        }));
      } catch {
        // Keep existing timing data on failure
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    getJourneyExecutionTiming,
    resolvedJourneyId,
    resolvedJourneyStatusForActiveTab,
  ]);
  const handleJourneySave = useCallback(async () => {
    if (!resolvedJourneyId) {
      setJourneySaveToast({
        title: "Save failed",
        message: "Journey is not available yet. Please try again.",
        variant: "error",
      });
      return;
    }

    try {
      await createJourneyVersion(
        resolvedJourneyId,
        draftId ? { draft_id: draftId } : undefined,
      );
      setJourneySaveToast({
        title: "Journey saved",
        message: "A new version of this journey has been saved.",
        variant: "success",
      });
      window.dispatchEvent(new CustomEvent("journey-version-saved"));
    } catch (error) {
      console.warn("[Canvas] Failed to create journey version:", error);
      setJourneySaveToast({
        title: "Save failed",
        message: "Could not save the journey. Please try again.",
        variant: "error",
      });
    }
  }, [createJourneyVersion, draftId, resolvedJourneyId, setJourneySaveToast]);

  const activeJourneyHeaderTitle = (() => {
    const draftJourneyTitle = journeyDocument?.journey_title?.trim();
    if (draftJourneyTitle) return draftJourneyTitle;

    const activeTab = docTabs.find((tab) => tab.id === activeDocTabId);
    const currentTitle = activeTab?.title?.trim();
    if (!currentTitle) return 'Your Journey Plan';
    if (currentTitle.toLowerCase() === 'new tab') return 'Your Journey Plan';
    return currentTitle;
  })();

  return {
    resolvedJourneyId,
    resolvedJourneyStatusForActiveTab,
    isPendingBindingActiveTab,
    hierarchicalDocument,
    isHierarchicalLoading,
    activeJourneyTiming,
    activeJourneyHeaderTitle,
    journeyDocument,
    handleJourneySave,
    activeDocTabSessionSnapshot,
    hasActiveDocTabSessionSnapshot,
    reloadHierarchicalJourney,
  };
}
