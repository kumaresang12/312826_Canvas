import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router-dom";

import {
  useCreateChatSession,
  useGetJourneyDetails,
  usePostCustomChatMessage,
  postHitlResponse,
} from "../api/session-api";
import { useAuth } from "../auth/hooks/useAuth";
import {
  isJourneyEventPayload,
  normalizeToJourneyEventPayload,
} from "../constants/journeyEvents";
import { CustomMessageProvider } from "../contexts/CustomMessageContext";
import type { ChatMessage } from "../hooks/useSession";
import { useSession } from "../hooks/useSession";
import { ROUTE_PATHS } from "../router/routes";
import { useCanvasSessionStore } from "../stores/canvasSessionStore";
import { useConversationTitleByChatStore } from "../stores/conversationTitleByChatStore";
import { useEntitySyncStore } from "../stores/useEntitySyncStore";
import { useNotificationStore } from "../stores/notificationStore";
import {
  useStrategyFlowChannel,
  useStrategyFlowStore,
} from "../stores/strategyFlowStore";
import { useCanvasRuntimeStore } from "../stores/useCanvasRuntimeStore";
import { useStepProgressStore } from "../stores/stepProgressStore";
import { useChatSessionRuntimeStore } from "../stores/useChatSessionRuntimeStore";
import { useDraftStreamStore } from "../stores/useDraftStreamStore";
import { useTabContentStore } from "../stores/useTabContentStore";
import { useTabUiStore } from "../stores/useTabUiStore";
import { CUSTOM_MESSAGE_EVENT_NAME } from "../utils/customMessageUtils";
import { stepsArrayToStrategyFlowDocument } from "../utils/journeyFlowFromSteps";
import {
  normalizeStrategyFlowDocument,
  parseAndValidateStrategyFlow,
  type StrategyFlowDocument,
} from "../utils/journeyFlowTypes";

import { BackgroundGradient } from "./BackgroundGradient";
import Canvas from "./Canvas";
import ChatFloatingBubble from "./ChatFloatingBubble";
import Header from "./Header";
import { NotificationCenter } from "./NotificationCenter";
import RightPanel from "./RightPanel";
import Sidebar from "./Sidebar";
import { StepProgressEffects } from "./StepProgressEffects";
import { StrategyFlowChannelEffects } from "./StrategyFlowChannelEffects";
import UserMenu from "./UserMenu";

/** Breakpoint by viewport width (px). >= 1440: large desktop; 1200–<1440: desktop. */
function getPanelLimits(viewportWidth: number): {
  min: number;
  max: number;
  default: number;
} {
  if (viewportWidth >= 1440) return { min: 20, max: 30, default: 25 };
  if (viewportWidth >= 1200) return { min: 25, max: 35, default: 30 };
  return { min: 25, max: 35, default: 30 };
}

function getDefaultPanelPercent(viewportWidth: number): number {
  return getPanelLimits(viewportWidth).default;
}
type SessionWorkerData = Pick<
  ReturnType<typeof useSession>,
  "session" | "status" | "error" | "isLoading" | "isStreaming" | "activeStreams"
>;

type SessionWorkerActions = Pick<
  ReturnType<typeof useSession>,
  | "retry"
  | "initializeSession"
  | "sendMessage"
  | "handleMetadataSubmit"
  | "addFileUploadMessages"
  | "startTextStreamOnly"
  | "startUploadStream"
  | "processSSEMessage"
  | "clearUploadStreaming"
  | "failUploadStream"
  | "appendPPTArtifactMessage"
  | "addUserMessageOnly"
  | "addAssistantMessageOnly"
  | "addFileMessage"
>;

const SessionWorker: React.FC<{
  chatId: string;
  isPrimary: boolean;
  onUpdate: (
    chatId: string,
    data: SessionWorkerData,
    actions: SessionWorkerActions,
  ) => void;
}> = ({ chatId, isPrimary, onUpdate }) => {
  const worker = useSession({ activeChatId: chatId, isPrimary });

  useEffect(() => {
    const data: SessionWorkerData = {
      session: worker.session,
      status: worker.status,
      error: worker.error,
      isLoading: worker.isLoading,
      isStreaming: worker.isStreaming,
      activeStreams: worker.activeStreams,
    };

    const actions: SessionWorkerActions = {
      retry: worker.retry,
      initializeSession: worker.initializeSession,
      sendMessage: worker.sendMessage,
      handleMetadataSubmit: worker.handleMetadataSubmit,
      addFileUploadMessages: worker.addFileUploadMessages,
      startTextStreamOnly: worker.startTextStreamOnly,
      startUploadStream: worker.startUploadStream,
      processSSEMessage: worker.processSSEMessage,
      clearUploadStreaming: worker.clearUploadStreaming,
      failUploadStream: worker.failUploadStream,
      appendPPTArtifactMessage: worker.appendPPTArtifactMessage,
      addUserMessageOnly: worker.addUserMessageOnly,
      addAssistantMessageOnly: worker.addAssistantMessageOnly,
      addFileMessage: worker.addFileMessage,
    };

    onUpdate(chatId, data, actions);
  }, [
    chatId,
    onUpdate,
    worker.session,
    worker.status,
    worker.error,
    worker.isLoading,
    worker.isStreaming,
    worker.activeStreams,
    worker.retry,
    worker.initializeSession,
    worker.sendMessage,
    worker.handleMetadataSubmit,
    worker.addFileUploadMessages,
    worker.startTextStreamOnly,
    worker.startUploadStream,
    worker.processSSEMessage,
    worker.clearUploadStreaming,
    worker.failUploadStream,
    worker.appendPPTArtifactMessage,
    worker.addUserMessageOnly,
    worker.addAssistantMessageOnly,
    worker.addFileMessage,
  ]);

  return null;
};

/**
 * Emits strategy flow from chat messages to the canvas channel.
 * - When a message has structuredData.strategyFlow or structuredData.steps, load it into the channel.
 * - When a message has structuredData.journeyEvent (journey_created / journey_updated with journeyId),
 *   triggers API to get journey details and then loads the result into the channel.
 */
function useEmitStrategyFlowFromChat(
  messages: ChatMessage[],
  projectId?: string,
  chatSessionId?: string,
  setCanvasDocumentForChat?: (
    chatId: string,
    doc: StrategyFlowDocument | null,
  ) => void,
) {
  const { loadStrategyFlowFromChat } = useStrategyFlowChannel();
  const getJourneyDetails = useGetJourneyDetails();
  const lastEmittedMessageIdRef = useRef<string | null>(null);
  const lastEmittedJourneyEventIdRef = useRef<string | null>(null);

  useEffect(() => {
    const list = messages ?? [];

    for (let i = list.length - 1; i >= 0; i--) {
      const msg = list[i];
      if (msg.role !== "assistant" || !msg.structuredData) continue;

      const { strategyFlow, steps, journeyEvent } = msg.structuredData;

      if (strategyFlow) {
        if (lastEmittedMessageIdRef.current === msg.id) break;
        lastEmittedMessageIdRef.current = msg.id;
        // Normalize first so valid partial docs (e.g. missing phases/edges) are accepted;
        // channel then validates internally.
        const normalized = normalizeStrategyFlowDocument(strategyFlow);
        loadStrategyFlowFromChat(normalized);
        if (chatSessionId && setCanvasDocumentForChat) {
          setCanvasDocumentForChat(chatSessionId, normalized);
        }
        break;
      }

      if (steps && steps.length > 0) {
        if (lastEmittedMessageIdRef.current === msg.id) break;
        lastEmittedMessageIdRef.current = msg.id;
        const doc = stepsArrayToStrategyFlowDocument(steps);
        loadStrategyFlowFromChat(doc);
        if (chatSessionId && setCanvasDocumentForChat) {
          setCanvasDocumentForChat(chatSessionId, doc);
        }
        break;
      }

      if (isJourneyEventPayload(journeyEvent) && journeyEvent.journeyId) {
        if (lastEmittedJourneyEventIdRef.current === msg.id) break;
        lastEmittedJourneyEventIdRef.current = msg.id;
        // Sync journeyId so StepsList Save can call PUT /v1/journeys/{journey_id}/draft
        useCanvasSessionStore.getState().setJourneyId(journeyEvent.journeyId);
        getJourneyDetails(journeyEvent.journeyId, projectId)
          .then((doc) => {
            const parsed = parseAndValidateStrategyFlow(doc);
            if (parsed) {
              loadStrategyFlowFromChat(parsed);
              if (chatSessionId && setCanvasDocumentForChat) {
                setCanvasDocumentForChat(chatSessionId, parsed);
              }
            }
          })
          .catch((err) => {
            console.warn(
              "[useEmitStrategyFlowFromChat] Failed to fetch journey details:",
              err,
            );
          });
        break;
      }
    }
  }, [
    messages,
    loadStrategyFlowFromChat,
    getJourneyDetails,
    projectId,
    chatSessionId,
    setCanvasDocumentForChat,
  ]);
}

/**
 * Application Shell Layout Component
 *
 * Implements the main layout structure with:
 * - Header (56px fixed height)
 * - Left Sidebar (existing navigation)
 * - Middle Canvas Area (1fr)
 * - Right Chat Panel (360px fixed width)
 *
 * Integrates session management with single session support.
 * Establishes emit/listener connection: chat → strategy flow channel → canvas.
 */
interface AppShellInnerProps {
  currentChatID?: string;
  activeChatIDs?: string[];
  onCurrentChatCreated?: (
    chatId: string,
    initiator: "new-tab" | "home" | "journey-page",
  ) => void;
}

const AppShellInner: React.FC<AppShellInnerProps> = ({
  currentChatID,
  activeChatIDs,
  onCurrentChatCreated,
}) => {
  const location = useLocation();
  const { logout } = useAuth();
  const createChatSession = useCreateChatSession();
  const [currentChatIDState, setCurrentChatIDState] = useState<
    string | undefined
  >(currentChatID);
  const [isCreatingChatSession, setIsCreatingChatSession] = useState(false);
  const [pendingNewChatId, setPendingNewChatId] = useState<string | null>(null);
  const [knownChatIds, setKnownChatIds] = useState<string[]>([]);
  const [workerDataByChat, setWorkerDataByChat] = useState<
    Record<string, SessionWorkerData>
  >({});
  const workerActionsByChatRef = useRef<Record<string, SessionWorkerActions>>(
    {},
  );
  const knownChatIdsRef = useRef<string[]>([]);
  const currentChatIdRef = useRef<string | undefined>(undefined);
  const creatingChatSessionRef = useRef(false);
  const isRestoringCanvasRef = useRef(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [userMenuPosition, setUserMenuPosition] = useState({ x: 0, y: 0 });
  const [isCanvasFullscreen, setIsCanvasFullscreen] = useState(false);
  /** Chat panel minimized via header close; does not hide sidebar (unlike canvas fullscreen). */
  const [isChatPanelCollapsed, setIsChatPanelCollapsed] = useState(false);
  /** True when the active canvas tab is a journey tab — chat is hidden for all other tab types. */
  const [isJourneyTabActive, setIsJourneyTabActive] = useState(true);
  const mainContentRef = useRef<HTMLDivElement>(null);
  const [mainContentWidth, setMainContentWidth] = useState<number | null>(null);
  const mainContentWidthRef = useRef<number | null>(null);
  const [panelWidthPercent, setPanelWidthPercent] = useState(() =>
    typeof window !== "undefined"
      ? getDefaultPanelPercent(window.innerWidth)
      : 25,
  );
  const resizeStartX = useRef(0);
  const resizeStartPercent = useRef(0);

  useEffect(() => {
    const el = mainContentRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const { width } = entries[0]?.contentRect ?? {};
      if (typeof width === "number" && width > 0) {
        mainContentWidthRef.current = width;
        setMainContentWidth(width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const viewportW = typeof window !== "undefined" ? window.innerWidth : 1440;
    const limits = getPanelLimits(viewportW);
    setPanelWidthPercent((p) => Math.min(limits.max, Math.max(limits.min, p)));
  }, [mainContentWidth]);

  const handleResizeStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const containerWidth =
        mainContentWidthRef.current ?? mainContentWidth ?? 0;
      if (containerWidth <= 0) return;
      const viewportW =
        typeof window !== "undefined" ? window.innerWidth : 1440;
      const limits = getPanelLimits(viewportW);
      resizeStartX.current = e.clientX;
      const clampedPercent = Math.min(
        limits.max,
        Math.max(limits.min, panelWidthPercent),
      );
      resizeStartPercent.current = clampedPercent;
      const onMouseMove = (moveEvent: MouseEvent) => {
        const delta = moveEvent.clientX - resizeStartX.current;
        const startPx = (containerWidth * resizeStartPercent.current) / 100;
        const newPx = startPx - delta;
        const newPercent = (newPx / containerWidth) * 100;
        const next = Math.min(limits.max, Math.max(limits.min, newPercent));
        setPanelWidthPercent(next);
      };
      const onMouseUp = () => {
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
    },
    [panelWidthPercent, mainContentWidth],
  );
  const {
    document: strategyFlowDocument,
    setDocument: setStrategyFlowDocument,
  } = useStrategyFlowStore();
  const ensureTabContent = useTabContentStore(
    (state) => state.ensureTabContent,
  );
  const getCanvasDocument = useTabContentStore(
    (state) => state.getCanvasDocument,
  );
  const setCanvasDocument = useTabContentStore(
    (state) => state.setCanvasDocument,
  );
  const getChatHistory = useTabContentStore((state) => state.getChatHistory);
  const setChatHistory = useTabContentStore((state) => state.setChatHistory);
  const removeTabContent = useTabContentStore(
    (state) => state.removeTabContent,
  );
  const removeTabUi = useTabUiStore((state) => state.removeTabUi);
  const requestStopStreamForChat = useChatSessionRuntimeStore(
    (state) => state.requestStopStream,
  );
  const setActiveRuntimeChatId = useCanvasRuntimeStore(
    (state) => state.setActiveChatId,
  );
  const setActiveRuntimeCanvasDocument = useCanvasRuntimeStore(
    (state) => state.setActiveCanvasDocument,
  );
  const sessionProjectId = useCanvasSessionStore((state) => state.projectId);
  const setSessionProjectName = useCanvasSessionStore(
    (state) => state.setProjectName,
  );
  const lastProjectUpdate = useEntitySyncStore((state) => state.lastProjectUpdate);
  const lastChatUpdate = useEntitySyncStore((state) => state.lastChatUpdate);
  const chatInitiator = (
    location.state as {
      chatInitiator?: "home" | "new-tab" | "journey-page";
    } | null
  )?.chatInitiator;
  const initialModel = (
    location.state as {
      model?: string;
    } | null
  )?.model;
  const initialAskMode = (
    location.state as {
      askMode?: boolean | null;
    } | null
  )?.askMode;
  const isReadOnly = (
    location.state as {
      isReadOnly?: boolean;
    } | null
  )?.isReadOnly === true;

  useEffect(() => {
    setCurrentChatIDState(currentChatID);
  }, [currentChatID]);

  useEffect(() => {
    knownChatIdsRef.current = knownChatIds;
  }, [knownChatIds]);

  useEffect(() => {
    currentChatIdRef.current = currentChatIDState;
  }, [currentChatIDState]);

  useEffect(() => {
    setKnownChatIds((prev) => {
      const next = new Set(prev);
      (activeChatIDs ?? []).forEach((id) => {
        if (id) next.add(id);
      });
      if (currentChatIDState) next.add(currentChatIDState);
      return Array.from(next);
    });
  }, [activeChatIDs, currentChatIDState]);

    useEffect(() => {
      if (!lastProjectUpdate || lastProjectUpdate.kind !== "renamed") return;
      if (!sessionProjectId || lastProjectUpdate.projectId !== sessionProjectId) return;
      setSessionProjectName(lastProjectUpdate.project_name);
    }, [lastProjectUpdate, sessionProjectId, setSessionProjectName]);

    useEffect(() => {
      if (!lastChatUpdate || lastChatUpdate.kind !== "renamed") return;
      useConversationTitleByChatStore
        .getState()
        .setTitleForChat(lastChatUpdate.chatId, lastChatUpdate.title);
    }, [lastChatUpdate]);

  const workerChatIds = useMemo(() => {
    const next = new Set<string>();
    knownChatIds.forEach((id) => {
      if (id) next.add(id);
    });
    if (currentChatIDState) next.add(currentChatIDState);
    return Array.from(next);
  }, [knownChatIds, currentChatIDState]);

  const handleSessionWorkerUpdate = useCallback(
    (
      chatId: string,
      data: SessionWorkerData,
      actions: SessionWorkerActions,
    ) => {
      const hasKnownChats =
        knownChatIdsRef.current.length > 0 || currentChatIdRef.current != null;
      const isKnownChat =
        !hasKnownChats ||
        knownChatIdsRef.current.includes(chatId) ||
        currentChatIdRef.current === chatId;
      if (!isKnownChat) {
        return;
      }

      workerActionsByChatRef.current[chatId] = actions;
      setWorkerDataByChat((prev) => {
        const existing = prev[chatId];
        if (
          existing &&
          existing.session === data.session &&
          existing.status === data.status &&
          existing.error === data.error &&
          existing.isLoading === data.isLoading &&
          existing.isStreaming === data.isStreaming &&
          existing.activeStreams === data.activeStreams
        ) {
          return prev;
        }
        return {
          ...prev,
          [chatId]: data,
        };
      });
    },
    [],
  );

  useEffect(() => {
    const allowed = new Set(workerChatIds);
    setWorkerDataByChat((prev) => {
      let changed = false;
      const next: Record<string, SessionWorkerData> = {};
      Object.entries(prev).forEach(([chatId, data]) => {
        if (allowed.has(chatId)) {
          next[chatId] = data;
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });

    const nextActions: Record<string, SessionWorkerActions> = {};
    Object.entries(workerActionsByChatRef.current).forEach(
      ([chatId, actions]) => {
        if (allowed.has(chatId)) nextActions[chatId] = actions;
      },
    );
    workerActionsByChatRef.current = nextActions;
  }, [workerChatIds]);

  const activeWorkerData = currentChatIDState
    ? workerDataByChat[currentChatIDState]
    : undefined;
  const activeWorkerActions = currentChatIDState
    ? workerActionsByChatRef.current[currentChatIDState]
    : undefined;

  const session = activeWorkerData?.session ?? null;
  const status = activeWorkerData?.status ?? "idle";
  const error = activeWorkerData?.error ?? null;
  const isLoading = activeWorkerData?.isLoading ?? true;
  const isStreaming = activeWorkerData?.isStreaming ?? false;
  const activeStreams = activeWorkerData?.activeStreams ?? 0;
  const historyAgentValue =
    typeof session?.metadata?.historyAgentValue === "string"
      ? session.metadata.historyAgentValue
      : initialAskMode === true
        ? "Ask"
        : initialAskMode === false
          ? "Agent"
          : undefined;
  const retry = activeWorkerActions?.retry;
  const initializeSession = activeWorkerActions?.initializeSession;
  const sendMessage = activeWorkerActions?.sendMessage;
  const handleMetadataSubmit = activeWorkerActions?.handleMetadataSubmit;
  const addFileUploadMessages = activeWorkerActions?.addFileUploadMessages;
  const startTextStreamOnly = activeWorkerActions?.startTextStreamOnly;
  const startUploadStream = activeWorkerActions?.startUploadStream;
  const processSSEMessage = activeWorkerActions?.processSSEMessage;
  const clearUploadStreaming = activeWorkerActions?.clearUploadStreaming;
  const failUploadStream = activeWorkerActions?.failUploadStream;
  const appendPPTArtifactMessage =
    activeWorkerActions?.appendPPTArtifactMessage;
  const addUserMessageOnly = activeWorkerActions?.addUserMessageOnly;
  const addAssistantMessageOnly = activeWorkerActions?.addAssistantMessageOnly;
  const addFileMessage = activeWorkerActions?.addFileMessage;
  const { loadStrategyFlowFromChat, setDocumentFreeze } =
    useStrategyFlowChannel();

  // Wire draft PUT stream handlers so add/delete step can show stream in chat panel
  useEffect(() => {
    if (
      processSSEMessage &&
      startUploadStream &&
      clearUploadStreaming &&
      failUploadStream
    ) {
      useDraftStreamStore.getState().wireDraftStream({
        processSSEMessage,
        startUploadStream,
        clearUploadStreaming,
        failUploadStream,
      });
      return () => useDraftStreamStore.getState().wireDraftStream(null);
    }
    useDraftStreamStore.getState().wireDraftStream(null);
    return undefined;
  }, [
    processSSEMessage,
    startUploadStream,
    clearUploadStreaming,
    failUploadStream,
  ]);

  useEffect(() => {
    if (!currentChatIDState) return;
    ensureTabContent(currentChatIDState);
    isRestoringCanvasRef.current = true;
    const restored = getCanvasDocument(currentChatIDState);
    // Always unfreeze on chat switch so a previously frozen journey does not block
    // rehydration of the newly active chat's canvas.
    setDocumentFreeze(false);
    setStrategyFlowDocument(restored);
    setActiveRuntimeChatId(currentChatIDState);
    setActiveRuntimeCanvasDocument(restored);
    // Restore step progress for the tab being switched into so stale state from another
    // tab's live execution does not bleed into the newly visible journey badges.
    // (resumeSession is only called on route changes, not on canvas doc-tab clicks.)
    const cachedStatuses =
      useTabContentStore.getState().contentByChatId[currentChatIDState]
        ?.journeyStepStatuses;
    if (Array.isArray(cachedStatuses) && cachedStatuses.length > 0) {
      useStepProgressStore
        .getState()
        .setProgressFromJourneyStepStatuses(cachedStatuses, currentChatIDState);
    } else {
      useStepProgressStore.getState().resetProgress(currentChatIDState);
    }
  }, [
    currentChatIDState,
    ensureTabContent,
    getCanvasDocument,
    setStrategyFlowDocument,
    setDocumentFreeze,
    setActiveRuntimeChatId,
    setActiveRuntimeCanvasDocument,
  ]);

  useEffect(() => {
    if (!currentChatIDState) return;
    if (isCreatingChatSession) return;
    if (isRestoringCanvasRef.current) {
      isRestoringCanvasRef.current = false;
      return;
    }
    const nextDocument = strategyFlowDocument ?? null;
    setCanvasDocument(currentChatIDState, nextDocument);
    setActiveRuntimeCanvasDocument(nextDocument);
  }, [
    currentChatIDState,
    strategyFlowDocument,
    setCanvasDocument,
    isCreatingChatSession,
    setActiveRuntimeCanvasDocument,
  ]);

  const mergeSessionMessagesIntoTabCache = useCallback(
    (chatId: string, nextMessages: ChatMessage[]) => {
      ensureTabContent(chatId);
      const existingMessages = getChatHistory(chatId);

      if (nextMessages.length === 0 && existingMessages.length > 0) {
        return;
      }

      if (existingMessages.length === 0) {
        setChatHistory(chatId, nextMessages);
        return;
      }

      const existingById = new Map(
        existingMessages.map((message) => [message.id, message]),
      );
      const mergedMessages = nextMessages.map((message) => {
        const existing = existingById.get(message.id);
        if (!existing) return message;
        return {
          ...existing,
          ...message,
        };
      });

      const mergedIds = new Set(mergedMessages.map((message) => message.id));
      const preservedOnlyInCache = existingMessages.filter(
        (message) => !mergedIds.has(message.id),
      );

      setChatHistory(
        chatId,
        preservedOnlyInCache.length > 0
          ? [...preservedOnlyInCache, ...mergedMessages]
          : mergedMessages,
      );
    },
    [ensureTabContent, getChatHistory, setChatHistory],
  );

  useEffect(() => {
    Object.entries(workerDataByChat).forEach(([chatId, data]) => {
      const workerSession = data.session;
      if (!workerSession?.sessionId || workerSession.sessionId !== chatId) {
        return;
      }
      mergeSessionMessagesIntoTabCache(chatId, workerSession.messages ?? []);
    });
  }, [workerDataByChat, mergeSessionMessagesIntoTabCache]);

  const handleCreateNewChatTab = async () => {
    if (creatingChatSessionRef.current) {
      return;
    }

    creatingChatSessionRef.current = true;
    setIsCreatingChatSession(true);
    try {
      const created = await createChatSession();
      const newChatId = created.chat_id;
      if (!newChatId) {
        throw new Error("Chat session id missing in create response");
      }

      // Ensure this tab starts with isolated empty state.
      ensureTabContent(newChatId);
      setChatHistory(newChatId, []);
      setCanvasDocument(newChatId, null);
      setPendingNewChatId(newChatId);
      setKnownChatIds((prev) =>
        prev.includes(newChatId) ? prev : [...prev, newChatId],
      );

      setCurrentChatIDState(newChatId);
      onCurrentChatCreated?.(newChatId, "new-tab");
    } catch (err) {
      console.error(
        "[AppShell] Failed to create chat session for new tab:",
        err,
      );
      setPendingNewChatId(null);
      setIsCreatingChatSession(false);
    } finally {
      creatingChatSessionRef.current = false;
    }
  };

  const handleStartNewChatTab = () => {
    if (creatingChatSessionRef.current) return;
    setIsCreatingChatSession(true);
    setPendingNewChatId(null);
  };

  useEffect(() => {
    if (!isCreatingChatSession || !pendingNewChatId) {
      return;
    }

    const isPendingTabReady =
      status === "ready" &&
      !isLoading &&
      session?.sessionId === pendingNewChatId;

    if (isPendingTabReady) {
      setIsCreatingChatSession(false);
      setPendingNewChatId(null);
    }
  }, [
    isCreatingChatSession,
    pendingNewChatId,
    status,
    isLoading,
    session?.sessionId,
  ]);

  const handleSelectChatTab = (chatId: string) => {
    if (!chatId || chatId === currentChatIDState) return;
    setKnownChatIds((prev) =>
      prev.includes(chatId) ? prev : [...prev, chatId],
    );
    setCurrentChatIDState(chatId);
  };

  const handleCloseChatTab = (chatId: string) => {
    if (!chatId) return;
    requestStopStreamForChat(chatId);
    delete workerActionsByChatRef.current[chatId];
    setWorkerDataByChat((prev) => {
      if (!(chatId in prev)) return prev;
      const next = { ...prev };
      delete next[chatId];
      return next;
    });

    if (chatId === currentChatIDState) {
      const fallbackId =
        (activeChatIDs ?? []).find((id) => id !== chatId) ??
        knownChatIdsRef.current.find((id) => id !== chatId);
      setCurrentChatIDState(fallbackId);
    }

    setKnownChatIds((prev) => prev.filter((id) => id !== chatId));
    removeTabContent(chatId);
    removeTabUi(chatId);
  };

  // Messages for emitting strategy flow from chat → canvas (incl. journey events → API → canvas)
  const effectiveActiveChatId = currentChatIDState ?? session?.sessionId;
  const canEmitFromCurrentTab =
    !isCreatingChatSession &&
    !!effectiveActiveChatId &&
    !!session?.sessionId &&
    session.sessionId === effectiveActiveChatId;
  const activeTabMessagesForEmit = canEmitFromCurrentTab
    ? session?.messages || []
    : [];
  useEmitStrategyFlowFromChat(
    activeTabMessagesForEmit,
    canEmitFromCurrentTab ? session?.projectId : undefined,
    canEmitFromCurrentTab ? effectiveActiveChatId : undefined,
    setCanvasDocument,
  );

  const getJourneyDetails = useGetJourneyDetails();
  const postCustomChatMessage = usePostCustomChatMessage();

  // Dev-only: real implementation for window.triggerJourneyEvent (stub is set in main.tsx so it's never "not defined")
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const impl = async (payload: unknown) => {
      const normalized = normalizeToJourneyEventPayload(payload);
      if (!normalized) {
        console.warn(
          '[triggerJourneyEvent] Invalid payload. Use { event: "journey_creation", id: string, message?: string } or { type: "journey_created" | "journey_updated", journeyId: string }. Example: { event: "journey_creation", id: "1b6931e3-ad07-4298-aa19-4cf25845f117", message: "Journey created successfully" }',
        );
        return;
      }
      try {
        useCanvasSessionStore.getState().setJourneyId(normalized.journeyId);
        const doc = await getJourneyDetails(
          normalized.journeyId,
          session?.projectId,
        );
        const parsed = parseAndValidateStrategyFlow(doc);
        if (parsed) {
          loadStrategyFlowFromChat(parsed);
          console.info(
            "[triggerJourneyEvent] Loaded journey into canvas. journeyId:",
            normalized.journeyId,
          );
        } else {
          console.warn("[triggerJourneyEvent] API response failed validation.");
        }
      } catch (err) {
        console.error("[triggerJourneyEvent] Failed:", err);
      }
    };
    (
      window as Window & { __triggerJourneyEventImpl?: typeof impl }
    ).__triggerJourneyEventImpl = impl;
    return () => {
      delete (window as Window & { __triggerJourneyEventImpl?: unknown })
        .__triggerJourneyEventImpl;
    };
  }, [getJourneyDetails, loadStrategyFlowFromChat, session?.projectId]);

  // Dev-only: expose __injectMcpUI on window so MCP card mockups can be triggered from the browser console.
  // Usage: window.__injectMcpUI(jsonString)  OR  window.__injectMcpUI(object)
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const inject = (payload: unknown) => {
      if (!processSSEMessage) {
        console.warn('[__injectMcpUI] No active session – open a chat tab first.');
        return;
      }
      let content: string;
      if (typeof payload === 'string') {
        content = payload;
      } else if (payload && typeof payload === 'object') {
        content = JSON.stringify(payload);
      } else {
        console.warn('[__injectMcpUI] Pass a JSON string or object.');
        return;
      }
      processSSEMessage({ type: 'mcp-ui', content } as import('../hooks/useSSE').SSEMessage);
      console.info('[__injectMcpUI] Injected MCP UI message.');
    };
    (window as unknown as Record<string, unknown>).__injectMcpUI = inject;
    return () => {
      delete (window as unknown as Record<string, unknown>).__injectMcpUI;
    };
  }, [processSSEMessage]);

  // Keep a stable ref to the active session so window.__inject can read it without re-registering.
  const activeSessionRef = useRef(session);
  useEffect(() => {
    activeSessionRef.current = session;
  }, [session]);

  // Usage: window.__injectSkip()
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const injectHitl = async (
      arg?: string | Record<string, unknown>,
    ) => {
      // Accept shorthand string ("skip" / "retry" / "abort") or a flat params object.
      // Any extra keys beyond the known ones are forwarded as-is to the BFF.
      const overrides: Record<string, unknown> = typeof arg === 'string' ? { decision: arg } : (arg ?? {});

      const messages = activeSessionRef.current?.messages ?? [];

      let workflow_id = overrides.workflow_id;
      let request_id = overrides.request_id;
      let step_id = overrides.step_id;
      let tool_name = overrides.tool_name;
      let detectedScenario: string | undefined;

      // Auto-detect from MCP_UI messages: pick the one with the highest step number
      // so that e.g. "Step: 2" is preferred over a later-arriving "Step: 1" re-request.
      if (!workflow_id || !step_id || !tool_name) {
        let bestStepNum = -1;
        for (let i = 0; i < messages.length; i++) {
          const msg = messages[i];
          if (msg.type !== 'MCP_UI' || !msg.content) continue;
          try {
            const p = JSON.parse(msg.content) as Record<string, unknown>;
            if (!p.workflow_id) continue;
            const rawStep = p.step_id as string | undefined;
            const stepNum = rawStep ? parseInt(rawStep.replace(/\D+/g, ''), 10) : -1;
            if (stepNum > bestStepNum) {
              bestStepNum = stepNum;
              step_id = rawStep;
              tool_name = p.tool_name as string | undefined;
              workflow_id = p.workflow_id as string | undefined;
              request_id = (p.request_id as string | undefined) ?? request_id;
              detectedScenario = p.scenario as string | undefined;
            }
          } catch {
            // skip unparseable messages
          }
        }
      }

      if (!workflow_id) {
        console.warn(
          '[__inject] No workflow_id found — ensure an active HITL card is visible in chat.\n' +
          'Usage: window.__inject("skip")  |  window.__inject("approve")',
        );
        return;
      }

      const scenario = overrides.scenario ?? detectedScenario ?? 'missing_input';
      const decision = overrides.decision ?? 'skip';

      // Strip auto-detected keys from overrides so only truly custom params remain.
      const { decision: _d, scenario: _s, workflow_id: _w, request_id: _r, step_id: _si, tool_name: _t, ...customParams } = overrides;

      try {
        await postHitlResponse({
          workflow_id: workflow_id as string | undefined,
          request_id: request_id as string | undefined,
          step_id: step_id as string | undefined,
          tool_name: tool_name as string | undefined,
          scenario: scenario as string,
          decision,
          ...customParams,
        });
        console.info('[__inject] HITL response sent.', { workflow_id, step_id, tool_name, scenario, decision, ...customParams });
      } catch (err) {
        console.error('[__inject] Failed to send HITL response:', err);
      }
    };

    (window as unknown as Record<string, unknown>).__injectSkip = (arg?: Record<string, unknown>) => injectHitl(arg ?? 'skip');
    return () => {
      delete (window as unknown as Record<string, unknown>).__injectSkip;
    };
  }, []);

  // Listen for mcp-card-action custom events (fired by McpRenderer on card View/Dismiss)
  // and forward them to processSSEMessage so a follow-up MCP_UI message appears in chat.
  useEffect(() => {
    if (!processSSEMessage) return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { type: string; content: string } | undefined;
      if (detail?.type === 'mcp-ui' && detail.content) {
        processSSEMessage(detail as import('../hooks/useSSE').SSEMessage);
      }
    };
    window.addEventListener('mcp-card-action', handler);
    return () => window.removeEventListener('mcp-card-action', handler);
  }, [processSSEMessage]);

  // Initialize session on mount if no session exists
  // Only if we don't have a sessionId from location state (to prevent creating duplicate sessions)
  useEffect(() => {
    if (currentChatIDState) return;
    if (status === "idle" && !isLoading && !session) {
      // Don't initialize if we're coming from HomePage with a sessionId
      // The useSession hook will handle resuming the session
      const locationState = (location.state as { sessionId?: string } | null)
        ?.sessionId;
      if (!locationState && initializeSession) {
        initializeSession();
      }
    }
  }, [
    status,
    isLoading,
    session,
    initializeSession,
    location.state,
    currentChatIDState,
  ]);

  // When project config is saved, send success message to chat (render in UI + stream API)
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (
        e as CustomEvent<{ message: string; chatSessionId?: string }>
      ).detail;
      if (
        detail?.chatSessionId != null &&
        currentChatIDState != null &&
        detail.chatSessionId !== currentChatIDState
      ) {
        return;
      }
      const message = detail?.message;
      if (typeof message === "string" && message.trim() && sendMessage) {
        sendMessage(message.trim(), undefined, {
          shareProjectContext: true,
        }).catch((err) => {
          console.warn("[AppShell] project-saved-send-to-chat failed:", err);
        });
      }
    };
    window.addEventListener("project-saved-send-to-chat", handler);
    return () =>
      window.removeEventListener("project-saved-send-to-chat", handler);
  }, [sendMessage, currentChatIDState]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          stepName?: string;
          agentName?: string;
          chatSessionId?: string;
        }>
      ).detail;
      const stepName = detail?.stepName?.trim();
      const agentName = detail?.agentName?.trim();
      const targetChatSessionId = detail?.chatSessionId;

      if (
        targetChatSessionId != null &&
        currentChatIDState != null &&
        targetChatSessionId !== currentChatIDState
      ) {
        return;
      }

      if (!stepName || !agentName) return;

      // Instead of relying on addAssistantMessageOnly which creates the bubble,
      // dispatch to the 'step-agent-assigned-stream' event that ChatPanel uses to render a simple grey bubble
      window.dispatchEvent(
        new CustomEvent("step-agent-assigned-stream", {
          detail: {
            stepName,
            agentName,
            chatSessionId: targetChatSessionId ?? currentChatIDState,
          },
        }),
      );
    };

    window.addEventListener("step-agent-assigned-local-chat", handler);
    return () =>
      window.removeEventListener("step-agent-assigned-local-chat", handler);
  }, [currentChatIDState]);

  // Generic: post custom message to conversation (custom API; optionally add user message in chat, no stream)
  const postCustomMessageImpl = useCallback(
    async (message: string, options?: { addToChat?: boolean }) => {
      const trimmed = message?.trim();
      if (!trimmed) return;
      const chatId = session?.sessionId;
      if (!chatId) return;
      const addToChat = options?.addToChat !== false;
      try {
        await postCustomChatMessage(chatId, trimmed);
        if (addToChat) addUserMessageOnly?.(trimmed);
      } catch (err) {
        console.warn("[AppShell] Failed to post custom chat message:", err);
      }
    },
    [session?.sessionId, postCustomChatMessage, addUserMessageOnly],
  );

  // Listen for generic event (for code that can't use usePostCustomMessage hook)
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (
        e as CustomEvent<{ message?: string; addToChat?: boolean }>
      ).detail;
      const message = detail?.message;
      if (message)
        void postCustomMessageImpl(message, { addToChat: detail?.addToChat });
    };
    window.addEventListener(CUSTOM_MESSAGE_EVENT_NAME, handler);
    return () => window.removeEventListener(CUSTOM_MESSAGE_EVENT_NAME, handler);
  }, [postCustomMessageImpl]);

  // Resume/hydrate is handled only by useSession's effect (when sessionId in URL/state and not new-chat-from-home).
  // Do not call resumeSession here — it caused duplicate GET /chat-sessions and /history calls.

  // Handle fullscreen toggle - only when user explicitly clicks
  const handleFullscreenToggle = (isFullscreen: boolean) => {
    setIsCanvasFullscreen(isFullscreen);
  };

  // Close chat panel only (sidebar stays visible); floating bubble restores the panel
  const handleCloseChat = () => {
    setIsChatPanelCollapsed(true);
  };

  const handleOpenChatFromBubble = () => {
    setIsChatPanelCollapsed(false);
  };

  const handleActiveTabChange = (isJourneyTab: boolean) => {
    setIsJourneyTabActive(isJourneyTab);
  };

  const handleUserMenuToggle = (
    _event: React.MouseEvent,
    position: { x: number; y: number },
  ) => {
    setUserMenuPosition(position);
    setIsUserMenuOpen((prev) => !prev);
  };

  const handleCloseUserMenu = () => {
    setIsUserMenuOpen(false);
  };

  const handleLogout = () => {
    setIsUserMenuOpen(false);
    logout();
  };

  const handleSettings = () => {
    setIsUserMenuOpen(false);
    console.info("Navigate to settings");
  };

  const handleHelpSupport = () => {
    setIsUserMenuOpen(false);
    console.info("Navigate to help & support");
  };

  // Get messages from session
  const messages = session?.messages || [];
  const cachedMessagesForCurrentChat = effectiveActiveChatId
    ? getChatHistory(effectiveActiveChatId)
    : [];
  const isSwitchingChatSession =
    !!effectiveActiveChatId &&
    !!session?.sessionId &&
    session.sessionId !== effectiveActiveChatId;
  const hasNoLiveMessages = messages.length === 0;
  const isTargetChatReady =
    !!effectiveActiveChatId &&
    !!session?.sessionId &&
    session.sessionId === effectiveActiveChatId &&
    status === "ready" &&
    !isLoading;
  const shouldShowTabSwitchLoader =
    isCreatingChatSession ||
    (effectiveActiveChatId
      ? !isTargetChatReady
      : isLoading || status === "loading");
  const shouldUseCachedMessages =
    !shouldShowTabSwitchLoader &&
    cachedMessagesForCurrentChat.length > 0 &&
    (isSwitchingChatSession || hasNoLiveMessages);
  const messagesToRender = shouldShowTabSwitchLoader
    ? []
    : shouldUseCachedMessages
      ? cachedMessagesForCurrentChat
      : messages;
  const isChatLoading = shouldShowTabSwitchLoader;
  const showEmptyStateMessage = chatInitiator === "home";
  const isPlaygroundRoute =
    location.pathname === ROUTE_PATHS.PLAYGROUND ||
    location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);
  const hasGradientBackground = isPlaygroundRoute;
  const isExpanded = useNotificationStore((s) => s.isExpanded);

  const rightPanelWrapperWidth =
    !isCanvasFullscreen &&
    !isChatPanelCollapsed &&
    isJourneyTabActive &&
    (() => {
      const containerW =
        mainContentWidth ??
        (typeof window !== "undefined" ? window.innerWidth : 1200);
      const viewportW =
        typeof window !== "undefined" ? window.innerWidth : 1440;
      const limits = getPanelLimits(viewportW);
      const clampedPercent = Math.min(
        limits.max,
        Math.max(limits.min, panelWidthPercent),
      );
      return (containerW * clampedPercent) / 100;
    })();

  return (
    <>
      <CustomMessageProvider postCustomMessage={postCustomMessageImpl}>
        <div
          className={`app-shell ${hasGradientBackground ? "app-shell--gradient-bg" : "bg-bg-canvas"} ${isCanvasFullscreen ? "app-shell--canvas-fullscreen" : ""}`}
        >
          {workerChatIds.map((chatId) => (
            <SessionWorker
              key={chatId}
              chatId={chatId}
              isPrimary={chatId === currentChatIDState}
              onUpdate={handleSessionWorkerUpdate}
            />
          ))}
          {hasGradientBackground && <BackgroundGradient />}
          <Header isFixed={false} />
          <NotificationCenter />
          {!isCanvasFullscreen && (
            <div className="app-shell__sidebar relative z-20 h-[calc(100%-20px)] min-h-0 mr-spacing-md flex flex-col overflow-visible">
              <Sidebar
                onUserMenuToggle={handleUserMenuToggle}
                isUserMenuOpen={isUserMenuOpen}
              />
            </div>
          )}
          {/* Main content: hidden when notification expanded (stays mounted so Canvas/RightPanel state is preserved). */}
          <div
            ref={mainContentRef}
            className="app-shell__main"
            style={isExpanded ? { display: "none" } : undefined}
          >
            <Canvas
              isLoading={isChatLoading}
              error={error}
              onRetry={retry}
              onFullscreenToggle={handleFullscreenToggle}
              canvasState={session?.canvasState}
              sessionTitle={session?.title ?? undefined}
              sessionJourneyId={session?.journeyId}
              sessionProjectId={session?.projectId}
              activeChatSessionId={effectiveActiveChatId}
              onRequestNewChatTabStart={handleStartNewChatTab}
              onRequestNewChatTab={() => {
                void handleCreateNewChatTab();
              }}
              onSelectChatTab={handleSelectChatTab}
              onCloseChatTab={handleCloseChatTab}
              journeyStatus={session?.journeyStatus}
              onActiveTabChange={handleActiveTabChange}
            />
            {typeof rightPanelWrapperWidth === "number" && (
              <div
                className="app-right-panel-resize-wrapper"
                style={{ width: rightPanelWrapperWidth }}
              >
                <div
                  className="app-right-panel-resize-handle"
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize chat panel"
                  onMouseDown={handleResizeStart}
                />
                <div className="app-right-panel-resize-panel">
                  <RightPanel
                    chatProps={{
                      messages: messagesToRender,
                      isLoading: isChatLoading,
                      showEmptyStateMessage,
                      isStreaming,
                      activeStreams: activeStreams,
                      onSendMessage: sendMessage,
                      onCloseChat: handleCloseChat,
                      onMetadataSubmit: handleMetadataSubmit,
                      projectId: session?.projectId,
                      chatSessionId: session?.sessionId,
                      onAddFileUploadMessages: addFileUploadMessages,
                      startTextStreamOnly,
                      onStartUploadStream: startUploadStream,
                      processSSEMessage,
                      clearUploadStreaming,
                      onFailUploadStream: failUploadStream,
                      onAppendPPTArtifact: appendPPTArtifactMessage,
                      onAddUserMessageOnly: addUserMessageOnly,
                      onAddAssistantMessageOnly: addAssistantMessageOnly,
                      initialAgent: historyAgentValue,
                      initialModel: initialModel,
                      onAddFileMessage: addFileMessage,
                      isReadOnly,
                    }}
                  />
                </div>
              </div>
            )}
          </div>
          {/* Slot for expanded notification view (NotificationCenter portals into here). */}
          <div
            id="notification-expanded-root"
            className="app-shell__notification-expanded"
            style={!isExpanded ? { display: "none" } : undefined}
            aria-hidden={!isExpanded}
          />
        </div>
        {isChatPanelCollapsed && !isCanvasFullscreen && isJourneyTabActive && (
          <ChatFloatingBubble onOpenChat={handleOpenChatFromBubble} />
        )}
      </CustomMessageProvider>
      {isUserMenuOpen && (
        <UserMenu
          position={userMenuPosition}
          onClose={handleCloseUserMenu}
          onLogout={handleLogout}
          onSettings={handleSettings}
          onHelpSupport={handleHelpSupport}
        />
      )}
    </>
  );
};

interface AppShellProps {
  currentChatID?: string;
  activeChatIDs?: string[];
  onCurrentChatCreated?: (
    chatId: string,
    initiator: "new-tab" | "home" | "journey-page",
  ) => void;
}

/**
 * App shell with Zustand stores for flow, panel, conversation, step progress.
 * StrategyFlowChannelEffects and StepProgressEffects register window/event listeners.
 */
const AppShell: React.FC<AppShellProps> = ({
  currentChatID,
  activeChatIDs,
  onCurrentChatCreated,
}) => {
  return (
    <StrategyFlowChannelEffects>
      <StepProgressEffects>
        <AppShellInner
          currentChatID={currentChatID}
          activeChatIDs={activeChatIDs}
          onCurrentChatCreated={onCurrentChatCreated}
        />
      </StepProgressEffects>
    </StrategyFlowChannelEffects>
  );
};

export default AppShell;
