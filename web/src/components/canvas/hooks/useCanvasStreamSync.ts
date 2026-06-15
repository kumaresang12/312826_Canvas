import { useEffect, useRef } from 'react';
import type React from 'react';

import { useGetJourneyDetails } from '../../../api/session-api';
import type { RightPanelContentProps } from '../../../contexts/RightPanelContext';
import {
  useCanvasSessionStore,
  useStepProgress,
  useStrategyFlowChannel,
  useTabContentStore,
} from '../../../stores';
import { useConversationTitleStore } from '../../../stores';
import { useTabMetadataStore } from '../../../stores/useTabMetadataStore';
import { useTabUiStore, type ProjectConfigPanelMode } from '../../../stores/useTabUiStore';
import { parseAndValidateStrategyFlow } from '../../../utils/journeyFlowTypes';
import type { VideoItem } from '../../../mcp/components/McpVideoRenderer';
import type { ImageItem } from '../../../mcp/components/McpImageRenderer';
import { openVideoInNewTab } from '../canvasPanelSteps';
import type { AskModeItem, DocTab } from '../types';

export interface UseCanvasStreamSyncOptions {
  activeChatSessionId?: string;
  sessionJourneyId?: string;
  sessionProjectId?: string | null;
  resolvedJourneyId?: string;
  hasActiveDocTabSessionSnapshot: boolean;
  activeDocTabSessionSnapshot: ReturnType<
    ReturnType<typeof useTabContentStore.getState>['getSessionSnapshot']
  > | null;
  setDocTabs: React.Dispatch<React.SetStateAction<DocTab[]>>;
  setAskModeItemsByChatSession: React.Dispatch<
    React.SetStateAction<Record<string, AskModeItem[]>>
  >;
  setJourneyRunStarted: React.Dispatch<React.SetStateAction<boolean>>;
  setShowProjectConfigurationForActiveChat: (
    isOpen: boolean,
    mode?: ProjectConfigPanelMode,
  ) => void;
  openProjectConfigurationForActiveChat: (
    mode: ProjectConfigPanelMode,
    initialTab?:
      | 'general'
      | 'context'
      | 'team-members'
      | 'properties'
      | 'activity-log',
  ) => void;
  showProjectConfiguration: boolean;
  reloadHierarchicalJourney: () => void;
}

export function useCanvasStreamSync({
  activeChatSessionId,
  sessionJourneyId,
  sessionProjectId,
  resolvedJourneyId,
  hasActiveDocTabSessionSnapshot,
  activeDocTabSessionSnapshot,
  setDocTabs,
  setAskModeItemsByChatSession,
  setJourneyRunStarted,
  setShowProjectConfigurationForActiveChat,
  openProjectConfigurationForActiveChat,
  showProjectConfiguration,
  reloadHierarchicalJourney,
}: UseCanvasStreamSyncOptions) {
  const setConversationTitle = useConversationTitleStore((s) => s.setConversationTitle);
  const getCachedCanvasDocument = useTabContentStore((state) => state.getCanvasDocument);
  const getCachedSessionSnapshot = useTabContentStore((state) => state.getSessionSnapshot);
  const setTabSessionSnapshot = useTabContentStore((state) => state.setSessionSnapshot);
  const setCanvasDocument = useTabMetadataStore((state) => state.setCanvasDocument);
  const { resetProgress } = useStepProgress();
  const { loadStrategyFlowFromChat, setDocumentFreeze } = useStrategyFlowChannel();
  const getJourneyDetails = useGetJourneyDetails();

  // Keep a ref to the latest handler logic so the event listener never needs to be
  // re-registered when dependencies (e.g. activeChatSessionId) change.
  // Re-registering the listener caused a brief gap where events fired between the
  // removeEventListener / addEventListener calls were silently dropped — this was
  // the root cause of the one-prompt lag on the canvas.
  const llmSystemEventHandlerRef = useRef<(e: Event) => void>(() => {});

  // Assign on every render so the ref always closes over the latest values.
  llmSystemEventHandlerRef.current = (e: Event) => {
    const meta = (
      e as CustomEvent<{
        event?: string;
        chatSessionId?: string;
        chat_id?: string;
        title?: string;
        journey_id?: string;
        journeyId?: string;
        step_uuid?: string;
        stepUuid?: string;
        project_id?: string;
        projectId?: string;
        message?: string;
        markdown?: string;
        video_url?: string;
        videoUrl?: string;
        url?: string;
        replayedFromHistory?: boolean;
      }>
    ).detail;

    if (!meta?.event) {
      return;
    }

    // Handle ask_mode_context: render entity markdown in the left canvas panel
    if (meta.event === "ask_mode_context" && meta.markdown) {
      const targetSessionId = meta.chatSessionId ?? activeChatSessionId;
      if (targetSessionId) {
        const markdown = meta.markdown as string;
        setAskModeItemsByChatSession((prev) => {
          const existingItems = prev[targetSessionId] ?? [];
          const firstItem = existingItems[0];

          if (
            existingItems.length === 1 &&
            firstItem?.kind === "markdown" &&
            firstItem.content === markdown
          ) {
            return prev;
          }

          return {
            ...prev,
            [targetSessionId]: [{ kind: "markdown", content: markdown }],
          };
        });
      }
      // Update the active tab title dynamically from the first entity name
      if (meta.title) {
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.chatSessionId === targetSessionId
              ? { ...tab, title: meta.title! }
              : tab,
          ),
        );
      }
      return;
    }

    // Handle ask_mode_videos: append videos in arrival order on the canvas panel
    if (meta.event === "ask_mode_videos") {
      const targetSessionId = meta.chatSessionId ?? activeChatSessionId;
      const videos = (meta as unknown as { videos?: VideoItem[] }).videos ?? [];
      if (targetSessionId) {
        setAskModeItemsByChatSession((prev) => ({
          ...prev,
          [targetSessionId]: [
            ...(prev[targetSessionId] ?? []),
            { kind: "videos", items: videos },
          ],
        }));
      }
      return;
    }

    // Handle ask_mode_images: append images in arrival order on the canvas panel
    if (meta.event === "ask_mode_images") {
      const targetSessionId = meta.chatSessionId ?? activeChatSessionId;
      const images = (meta as unknown as { images?: ImageItem[] }).images ?? [];
      if (targetSessionId) {
        setAskModeItemsByChatSession((prev) => ({
          ...prev,
          [targetSessionId]: [
            ...(prev[targetSessionId] ?? []),
            { kind: "images", items: images },
          ],
        }));
      }
      return;
    }

    // Handle conversation_title from system_generated (backend extracts from stream)
    if (meta.event === "conversation_title" && meta.title) {
      const targetChatSessionId =
        meta.chatSessionId ?? meta.chat_id ?? activeChatSessionId;
      const titleStr = meta.title.trim();
      setConversationTitle(titleStr, targetChatSessionId ?? undefined);
      if (targetChatSessionId) {
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.chatSessionId === targetChatSessionId
              ? { ...tab, title: titleStr }
              : tab,
          ),
        );
      }
      return;
    }

    // Handle system-generated video events from stream metadata.
    if (
      meta.event === "system_generated_video" ||
      meta.event === "show_system_generated_video" ||
      meta.event === "video_generated"
    ) {
      const targetChatSessionId = meta.chatSessionId ?? meta.chat_id;
      if (
        targetChatSessionId != null &&
        activeChatSessionId != null &&
        targetChatSessionId !== activeChatSessionId
      ) {
        return;
      }

      const eventVideoUrl =
        meta.video_url ?? meta.videoUrl ?? meta.url ?? meta.message;
      if (eventVideoUrl && eventVideoUrl.trim().length > 0) {
        openVideoInNewTab(eventVideoUrl);
      }
      return;
    }

    const isJourneyEvent =
      meta.event === "journey_created" || meta.event === "journey_updated";
    const isChatMismatch =
      meta.chatSessionId != null &&
      activeChatSessionId != null &&
      meta.chatSessionId !== activeChatSessionId;

    if (isChatMismatch && !isJourneyEvent) {
      return;
    }

    // Handle journey events
    if (meta.event === "journey_run_started") {
      setJourneyRunStarted(true);
      // Freeze document so a subsequent load (e.g. from message effect) does not overwrite canvas with empty/minimal doc
      setDocumentFreeze(true);
    }

    if (meta.event === "journey_run_completed") {
      setJourneyRunStarted(true);
    }

    // Load journey document when journey_created or journey_updated
    if (meta.event === "journey_created" || meta.event === "journey_updated") {
      const isReplayedHistoryEvent = meta.replayedFromHistory === true;
      const journeyId = meta.journey_id ?? meta.journeyId;
      const effectiveProjectId =
        meta.project_id ?? meta.projectId ?? sessionProjectId;
      const targetChatSessionId = meta.chatSessionId ?? activeChatSessionId;
      const shouldRenderInActiveCanvas =
        targetChatSessionId == null ||
        targetChatSessionId === activeChatSessionId;

      if (shouldRenderInActiveCanvas) {
        setDocumentFreeze(false);
      }

      if (meta.event === "journey_created" && shouldRenderInActiveCanvas) {
        // Always reset journeyRunStarted for a newly created journey.
        // The journey_run_started event (which follows later) will set it back to true.
        // Keeping it true here caused cross-tab state collision: tab 1's completed
        // execution would keep journeyRunStarted=true when tab 2 created a fresh journey.
        setJourneyRunStarted(false);
        // Reset progress only for real-time creates. Skip replayed history events during hydration,
        // otherwise journey_step_statuses seeded from session API are wiped for resumed sessions.
        if (!isReplayedHistoryEvent) {
          resetProgress();
        }
        // Clear ask-mode markdown so the journey flow is visible (user may have switched
        // from ask mode to agent mode within the same chat session). Only clear the
        // target session's bucket so other tabs' ask-mode content is preserved.
        if (targetChatSessionId) {
          setAskModeItemsByChatSession((prev) => {
            if (!(targetChatSessionId in prev)) return prev;
            const next = { ...prev };
            delete next[targetChatSessionId];
            return next;
          });
        }
      }

      if (journeyId && typeof journeyId === "string" && journeyId.length > 0) {
        if (targetChatSessionId) {
          setTabSessionSnapshot(targetChatSessionId, {
            journeyId,
          });
        }
        // Sync journeyId to canvas session store so StepsList Save can call PUT /v1/journeys/{journey_id}/draft
        useCanvasSessionStore.getState().setJourneyId(journeyId);
        if (
          shouldRenderInActiveCanvas &&
          !isReplayedHistoryEvent &&
          journeyId === resolvedJourneyId
        ) {
          reloadHierarchicalJourney();
        }
        getJourneyDetails(journeyId, effectiveProjectId ?? undefined)
          .then((doc) => {
            const parsed = parseAndValidateStrategyFlow(doc);
            if (parsed) {
              if (targetChatSessionId) {
                setCanvasDocument(targetChatSessionId, parsed);
              }
              if (shouldRenderInActiveCanvas) {
                loadStrategyFlowFromChat(parsed);
              }
            }
          })
          .catch((err) => {
            console.warn(
              "[Canvas] llm-system-event: failed to fetch journey:",
              err,
            );
          });
      }
    }

    // Handle project-related events
    if (meta.event === "project_init_response") {
      // Always open the editable settings form — whether saving a new project
      // or editing an existing one (project already exists).
      setShowProjectConfigurationForActiveChat(true, "save");
    } else if (
      meta.event === "project_created" ||
      meta.event === "project_updated" ||
      meta.event === "project_configuration_requested" ||
      meta.event === "show_project_configuration"
    ) {
      const eventProjectId = meta.project_id ?? meta.projectId;
      setShowProjectConfigurationForActiveChat(
        true,
        eventProjectId ? "view" : "save",
      );
    }

    // Handle project save/close events
    if (
      meta.event === "project_saved" ||
      meta.event === "project_configuration_closed"
    ) {
      setShowProjectConfigurationForActiveChat(false);
    }
  };

  // Observer: handle llm-system-event (emitted by chat/useSSE when stream sends system_generated)
  // Registered once on mount and never torn down — the ref above always holds the latest logic.
  useEffect(() => {
    const stableHandler = (e: Event) => llmSystemEventHandlerRef.current(e);
    window.addEventListener("llm-system-event", stableHandler);
    return () => window.removeEventListener("llm-system-event", stableHandler);
  }, []); // empty — listener is stable; latest handler logic lives in the ref above

  // Listen for save-as-project requests dispatched by the chat panel reaction bar.
  useEffect(() => {
    const handleSaveAsProject = () => {
      openProjectConfigurationForActiveChat("save");
    };
    window.addEventListener("canvas-save-as-project-requested", handleSaveAsProject);
    return () => window.removeEventListener("canvas-save-as-project-requested", handleSaveAsProject);
  }, [openProjectConfigurationForActiveChat]);

  // When opening a session that has a journey (e.g. from Recent Sessions with journey_ids),
  // restore from zustand cache first and only fetch draft if cache is missing.
  const draftLoadedForChatKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeChatSessionId) {
      draftLoadedForChatKeyRef.current = null;
      return;
    }

    const journeyIdForActiveTab = hasActiveDocTabSessionSnapshot
      ? (activeDocTabSessionSnapshot?.journeyId ?? sessionJourneyId ?? null)
      : (sessionJourneyId ?? null);

    const draftLoadKey = `${activeChatSessionId}:${journeyIdForActiveTab ?? "no-journey"}`;
    if (draftLoadedForChatKeyRef.current === draftLoadKey) {
      return;
    }

    const cachedDocument = getCachedCanvasDocument(activeChatSessionId);
    const _cachedSessionSnapshot =
      getCachedSessionSnapshot(activeChatSessionId);

    if (cachedDocument) {
      draftLoadedForChatKeyRef.current = draftLoadKey;
      // Use cached canvas document to avoid overwriting user edits with stale draft fetches.
      loadStrategyFlowFromChat(cachedDocument);
      return;
    }

    if (!journeyIdForActiveTab) {
      draftLoadedForChatKeyRef.current = null;
      return;
    }

    draftLoadedForChatKeyRef.current = draftLoadKey;

    // If the tab was hydrated before but no cached document is available now,
    // refetch the draft so switching away and back can restore the journey.
    // This keeps the fast path when cache exists, but avoids a blank canvas when
    // the shared journey document was reset during a tab switch.

    if (activeChatSessionId) {
      setTabSessionSnapshot(activeChatSessionId, { draftHydrated: true });
    }

    getJourneyDetails(
      journeyIdForActiveTab,
      activeDocTabSessionSnapshot?.projectId ?? sessionProjectId ?? undefined,
    )
      .then((doc) => {
        const parsed = parseAndValidateStrategyFlow(doc);
        if (parsed) {
          loadStrategyFlowFromChat(parsed);
          if (activeChatSessionId) {
            setCanvasDocument(activeChatSessionId, parsed);
          }
          // Tab title and journey header are intentionally not updated from workflow.title;
          // they are driven by the chat session title set via the AI stream / session API.
        }
      })
      .catch((err) => {
        console.warn("[Canvas] Failed to load journey draft for session:", err);
        draftLoadedForChatKeyRef.current = null;
      });
  }, [
    activeChatSessionId,
    sessionJourneyId,
    activeDocTabSessionSnapshot,
    hasActiveDocTabSessionSnapshot,
    sessionProjectId,
    getCachedCanvasDocument,
    getCachedSessionSnapshot,
    setTabSessionSnapshot,
    getJourneyDetails,
    loadStrategyFlowFromChat,
    setCanvasDocument,
  ]);

  // Handle project-configuration event (for programmatic control)
  useEffect(() => {
    // Listen for custom 'project-configuration' event
    const handleProjectConfigurationEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{
        action?: "show" | "toggle" | "hide" | "close";
        mode?: ProjectConfigPanelMode;
      }>;
      const action = customEvent.detail?.action;
      const mode = customEvent.detail?.mode;

      if (action === "toggle") {
        if (showProjectConfiguration) {
          setShowProjectConfigurationForActiveChat(false);
        } else {
          setShowProjectConfigurationForActiveChat(true, mode ?? "save");
        }
      } else if (action === "hide" || action === "close") {
        setShowProjectConfigurationForActiveChat(false);
      } else {
        // Default to 'show'
        setShowProjectConfigurationForActiveChat(true, mode ?? "save");
      }
    };

    window.addEventListener(
      "project-configuration",
      handleProjectConfigurationEvent,
    );

    // Expose function to window for console access
    const triggerProjectConfiguration = (
      action: "show" | "toggle" | "hide" = "show",
      mode?: ProjectConfigPanelMode,
    ) => {
      window.dispatchEvent(
        new CustomEvent("project-configuration", {
          detail: { action, mode },
        }),
      );
    };

    const windowWithTrigger = window as Window & {
      triggerProjectConfiguration?: typeof triggerProjectConfiguration;
    };

    windowWithTrigger.triggerProjectConfiguration = triggerProjectConfiguration;

    return () => {
      window.removeEventListener(
        "project-configuration",
        handleProjectConfigurationEvent,
      );
      delete windowWithTrigger.triggerProjectConfiguration;
    };
  }, [showProjectConfiguration, setShowProjectConfigurationForActiveChat]);

  // Handle system-generated-video event (for programmatic control)
  useEffect(() => {
    const handleSystemGeneratedVideoEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{
        action?: "show" | "hide" | "close";
        videoUrl?: string;
      }>;
      const action = customEvent.detail?.action;
      const videoUrl = customEvent.detail?.videoUrl;

      if (
        action !== "hide" &&
        action !== "close" &&
        typeof videoUrl === "string" &&
        videoUrl.trim().length > 0
      ) {
        openVideoInNewTab(videoUrl);
      }
    };

    window.addEventListener(
      "system-generated-video",
      handleSystemGeneratedVideoEvent,
    );

    const triggerSystemGeneratedVideo = (
      action: "show" | "hide" | "close" = "show",
      videoUrl?: string,
    ) => {
      window.dispatchEvent(
        new CustomEvent("system-generated-video", {
          detail: { action, videoUrl },
        }),
      );
    };

    const windowWithTrigger = window as Window & {
      triggerSystemGeneratedVideo?: typeof triggerSystemGeneratedVideo;
    };

    windowWithTrigger.triggerSystemGeneratedVideo = triggerSystemGeneratedVideo;

    return () => {
      window.removeEventListener(
        "system-generated-video",
        handleSystemGeneratedVideoEvent,
      );
      delete windowWithTrigger.triggerSystemGeneratedVideo;
    };
  }, []);

  // Handle YouTube-video event (for programmatic control)
  useEffect(() => {
    const handleYouTubeVideoEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{
        action?: "show" | "hide" | "close";
        videoUrl?: string;
      }>;
      const action = customEvent.detail?.action;
      const videoUrl = customEvent.detail?.videoUrl;

      if (
        action !== "hide" &&
        action !== "close" &&
        typeof videoUrl === "string" &&
        videoUrl.trim().length > 0
      ) {
        openVideoInNewTab(videoUrl);
      }
    };

    window.addEventListener("youtube-video", handleYouTubeVideoEvent);

    const triggerYouTubeVideo = (
      action: "show" | "hide" | "close" = "show",
      videoUrl?: string,
    ) => {
      window.dispatchEvent(
        new CustomEvent("youtube-video", {
          detail: { action, videoUrl },
        }),
      );
    };

    const windowWithTrigger = window as Window & {
      triggerYouTubeVideo?: typeof triggerYouTubeVideo;
    };

    windowWithTrigger.triggerYouTubeVideo = triggerYouTubeVideo;

    return () => {
      window.removeEventListener("youtube-video", handleYouTubeVideoEvent);
      delete windowWithTrigger.triggerYouTubeVideo;
    };
  }, []);
}

