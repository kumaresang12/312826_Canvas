import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Toast } from '@reinvention-ai/canvas-core';
import { useLocation, useNavigate } from "react-router-dom";

import {
  useCreateChatSession,
  useDeleteChatSession,
  useGetJourneyDetails,
  usePostCustomChatMessage,
} from "../api/session-api";
import { useAuth } from "../auth/hooks/useAuth";
import {
  isJourneyEventPayload,
  normalizeToJourneyEventPayload,
} from "../constants/journeyEvents";
import { CustomMessageProvider } from "../contexts/CustomMessageContext";
import type { ChatMessage, SendMessageOptions } from "../hooks/useSession";
import { useSession } from "../hooks/useSession";
import { useAmsHydrationRequest } from "../hooks/useAmsHydrationRequest";
import { ROUTE_PATHS } from '../router/paths';
import { getConfig } from '../config/runtime';
import { useCanvasSessionStore, clearCanvasTabPersistence } from "../stores/canvasSessionStore";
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
import { useCanvasTabStore } from "../stores/useCanvasTabStore";
import { useCanvasStore } from "../stores/useCanvasStore";
import { useFlowKindStore } from "../stores/useFlowKindStore";
import { useTabContentStore } from "../stores/useTabContentStore";
import { useTabUiStore } from "../stores/useTabUiStore";
import { CUSTOM_MESSAGE_EVENT_NAME } from "../utils/customMessageUtils";
import { stepsArrayToStrategyFlowDocument } from "../utils/journeyFlowFromSteps";
import {
  normalizeStrategyFlowDocument,
  parseAndValidateStrategyFlow,
  type StrategyFlowDocument,
} from "../utils/journeyFlowTypes";

import { strategyFlowDocumentHasCanvasContent } from "../utils/journeyCanvasRefresh";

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

/** Sentinel ID used for an uncommitted draft tab before the user sends their first message. */
const DRAFT_TAB_ID = "__draft__";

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
  | "discardUploadStreamingBubble"
  | "failUploadStream"
  | "appendPPTArtifactMessage"
  | "addUserMessageOnly"
  | "addAssistantMessageOnly"
  | "setSessionJourneyId"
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
      discardUploadStreamingBubble: worker.discardUploadStreamingBubble,
      failUploadStream: worker.failUploadStream,
      appendPPTArtifactMessage: worker.appendPPTArtifactMessage,
      addUserMessageOnly: worker.addUserMessageOnly,
      addAssistantMessageOnly: worker.addAssistantMessageOnly,
      setSessionJourneyId: worker.setSessionJourneyId,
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
    worker.discardUploadStreamingBubble,
    worker.failUploadStream,
    worker.appendPPTArtifactMessage,
    worker.addUserMessageOnly,
    worker.addAssistantMessageOnly,
    worker.setSessionJourneyId,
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
  setSessionJourneyId?: (journeyId: string) => void,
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

        // Update the session object with journeyId so Canvas receives it via sessionJourneyId prop
        if (setSessionJourneyId) {
          setSessionJourneyId(journeyEvent.journeyId);
        }

        if (chatSessionId) {
          useTabContentStore.getState().setSessionSnapshot(chatSessionId, {
            journeyId: journeyEvent.journeyId,
          });
        }
        getJourneyDetails(journeyEvent.journeyId, projectId)
          .then((doc) => {
            const parsed = parseAndValidateStrategyFlow(doc);
            if (
              parsed &&
              ((parsed.phases?.length ?? 0) > 0 ||
                (parsed.steps?.length ?? 0) > 0)
            ) {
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
    setSessionJourneyId,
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
  onChatTabClosed?: (chatId: string) => void;
  onActiveChatSelected?: (chatId: string) => void;
}

const AppShellInner: React.FC<AppShellInnerProps> = ({
  currentChatID,
  activeChatIDs,
  onCurrentChatCreated,
  onChatTabClosed,
  onActiveChatSelected,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const createChatSession = useCreateChatSession();
  const deleteChatSession = useDeleteChatSession();
  const [currentChatIDState, setCurrentChatIDState] = useState<
    string | null | undefined
  >(currentChatID);
  const [isCreatingChatSession, setIsCreatingChatSession] = useState(false);
  const [pendingNewChatId, setPendingNewChatId] = useState<string | null>(null);
  const [knownChatIds, setKnownChatIds] = useState<string[]>([]);
  const [workerDataByChat, setWorkerDataByChat] = useState<
    Record<string, SessionWorkerData>
  >({});
  // Mirror of ``workerDataByChat`` for use inside long-lived closures
  // (e.g. the project-saved-send-to-chat poller) that need the LATEST
  // streaming state without re-subscribing on every render.
  const workerDataByChatRef = useRef<Record<string, SessionWorkerData>>({});
  useEffect(() => {
    workerDataByChatRef.current = workerDataByChat;
  }, [workerDataByChat]);
  const workerActionsByChatRef = useRef<Record<string, SessionWorkerActions>>(
    {},
  );
  const knownChatIdsRef = useRef<string[]>([]);
  const currentChatIdRef = useRef<string | undefined>(undefined);
  const closedChatIdsRef = useRef<Set<string>>(new Set());
  const pendingUserChatSelectionRef = useRef<string | null>(null);
  const creatingChatSessionRef = useRef(false);
  /** Stores the first message queued while the session was being created from the draft tab. */
  const pendingDraftMessageRef = useRef<{ content: string; model?: string; options?: SendMessageOptions } | null>(null);
  /** Tracks the chat_id just created from the draft tab so we can auto-delete it on stream failure. */
  const justCreatedChatIdRef = useRef<string | null>(null);
  const dashboardIntentBootstrapRef = useRef(false);
  const isRestoringCanvasRef = useRef(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [userMenuPosition, setUserMenuPosition] = useState({ x: 0, y: 0 });
  const [isCanvasFullscreen, setIsCanvasFullscreen] = useState(false);
  const inviteResponseToast = useNotificationStore((s) => s.inviteResponseToast);
  const setInviteResponseToast = useNotificationStore((s) => s.setInviteResponseToast);
  /** Chat panel minimized via header close; does not hide sidebar (unlike canvas fullscreen). */
  const [isChatPanelCollapsed, setIsChatPanelCollapsed] = useState(false);
  /** True when the active canvas tab is a journey tab — chat is hidden for all other tab types. */
  const [isJourneyTabActive, setIsJourneyTabActive] = useState(false);
  const [isAgentCreationTabActive, setIsAgentCreationTabActive] =
    useState(false);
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
  const getTabSessionSnapshot = useTabContentStore(
    (state) => state.getSessionSnapshot,
  );
  const setCanvasDocument = useTabContentStore(
    (state) => state.setCanvasDocument,
  );
  const getChatHistory = useTabContentStore((state) => state.getChatHistory);
  const setChatHistory = useTabContentStore((state) => state.setChatHistory);
  const setTabSessionSnapshot = useTabContentStore(
    (state) => state.setSessionSnapshot,
  );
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
  const clearCanvasSession = useCanvasSessionStore((state) => state.clearSession);
  const setSessionProjectId = useCanvasSessionStore(
    (state) => state.setProjectId,
  );
  const setSessionProjectName = useCanvasSessionStore(
    (state) => state.setProjectName,
  );
  const lastProjectUpdate = useEntitySyncStore(
    (state) => state.lastProjectUpdate,
  );
  const lastChatUpdate = useEntitySyncStore((state) => state.lastChatUpdate);
  const initialAskMode = (
    location.state as {
      askMode?: boolean | null;
    } | null
  )?.askMode;
  const initialHomeModel = (
    location.state as {
      model?: string;
    } | null
  )?.model?.trim();
  const isReadOnly =
    (
      location.state as {
        isReadOnly?: boolean;
      } | null
    )?.isReadOnly === true;

  useEffect(() => {
    if (pendingUserChatSelectionRef.current) {
      if (currentChatID === pendingUserChatSelectionRef.current) {
        pendingUserChatSelectionRef.current = null;
      } else {
        return;
      }
    }
    setCurrentChatIDState(currentChatID);
  }, [currentChatID]);

  useEffect(() => {
    knownChatIdsRef.current = knownChatIds;
  }, [knownChatIds]);

  useEffect(() => {
    currentChatIdRef.current = currentChatIDState ?? undefined;
  }, [currentChatIDState]);

  useEffect(() => {
    setKnownChatIds((prev) => {
      const next = new Set(prev);
      (activeChatIDs ?? []).forEach((id) => {
        if (id) next.add(id);
      });
      if (currentChatIDState) next.add(currentChatIDState);
      const nextArray = Array.from(next);
      if (
        nextArray.length === prev.length &&
        nextArray.every((id, index) => id === prev[index])
      ) {
        return prev;
      }
      return nextArray;
    });
  }, [activeChatIDs, currentChatIDState]);

  useEffect(() => {
    if (!lastProjectUpdate || lastProjectUpdate.kind !== "renamed") return;
    if (!sessionProjectId || lastProjectUpdate.projectId !== sessionProjectId)
      return;
    setSessionProjectName(lastProjectUpdate.project_name);
  }, [lastProjectUpdate, sessionProjectId, setSessionProjectName]);

  useEffect(() => {
    if (!lastChatUpdate || lastChatUpdate.kind !== "renamed") return;
    useConversationTitleByChatStore
      .getState()
      .setTitleForChat(lastChatUpdate.chatId, lastChatUpdate.title);
  }, [lastChatUpdate]);

  // Mark a chat as closed the instant its deletion event fires (synchronously,
  // before Canvas processes it in a microtask). This ensures the deleted chat's
  // 404 worker error is suppressed even if it lands in a render that happens
  // before onCloseChatTab runs — preventing the brief ErrorState flash.
  useEffect(() => {
    const handler = (e: Event) => {
      const id = (e as CustomEvent<{ chatSessionId?: string }>).detail
        ?.chatSessionId;
      if (id) closedChatIdsRef.current.add(id);
    };
    window.addEventListener("canvas-chat-session-deleted", handler);
    return () =>
      window.removeEventListener("canvas-chat-session-deleted", handler);
  }, []);

  const workerChatIds = useMemo(() => {
    const next = new Set<string>();
    knownChatIds.forEach((id) => {
      // Draft tab has no real session — never mount a worker for it.
      if (id && id !== DRAFT_TAB_ID) next.add(id);
    });
    if (currentChatIDState && currentChatIDState !== DRAFT_TAB_ID) next.add(currentChatIDState);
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

  /** True when the active tab is an uncommitted draft (no real session yet). */
  const isDraftTab = currentChatIDState === DRAFT_TAB_ID;

  const session = activeWorkerData?.session ?? null;
  const status = activeWorkerData?.status ?? "idle";
  // Suppress a deleted/closed chat's error so the canvas ErrorState doesn't flash
  // for one tick while the active chat is switching to the fallback.
  const error =
    currentChatIDState && closedChatIdsRef.current.has(currentChatIDState)
      ? null
      : activeWorkerData?.error ?? null;
  // Draft tab has no worker — treat it as not-loading so the empty composer renders.
  const isLoading = isDraftTab ? false : (activeWorkerData?.isLoading ?? true);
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
  const historyModelValue =
    typeof session?.metadata?.historyModelValue === "string" &&
    session.metadata.historyModelValue.trim()
      ? session.metadata.historyModelValue.trim()
      : initialHomeModel;
  const effectiveRightPanelProjectId = useMemo(() => {
    if (session?.projectId) {
      return session.projectId;
    }
    if (sessionProjectId) {
      return sessionProjectId;
    }
    const activeChatId = session?.sessionId ?? currentChatIDState ?? null;
    if (!activeChatId) {
      return undefined;
    }
    return getTabSessionSnapshot(activeChatId)?.projectId ?? undefined;
  }, [
    currentChatIDState,
    getTabSessionSnapshot,
    sessionProjectId,
    session?.projectId,
    session?.sessionId,
  ]);
  const retry = activeWorkerActions?.retry;
  const initializeSession = activeWorkerActions?.initializeSession;

  /** Creates the real session then queues the message so it fires once the worker is ready. */
  const handleFirstMessageOnDraftTab = useCallback(
    async (content: string, model?: string, options?: SendMessageOptions) => {
      if (creatingChatSessionRef.current) return;
      creatingChatSessionRef.current = true;
      setIsCreatingChatSession(true);
      pendingDraftMessageRef.current = { content, model, options };
      const draftSelectedAgent =
        useTabUiStore.getState().getSelectedAgent(DRAFT_TAB_ID);
      const draftProjectId =
        getTabSessionSnapshot(DRAFT_TAB_ID)?.projectId ?? null;
      const draftSelectedModel =
        useTabUiStore.getState().getSelectedModel(DRAFT_TAB_ID);
      try {
        const created = await createChatSession(
          draftProjectId ? { project_id: draftProjectId } : undefined,
        );
        const newChatId = created.chat_id;
        if (!newChatId) throw new Error("Chat session id missing in create response");

        justCreatedChatIdRef.current = newChatId;

        // Transition: swap DRAFT_TAB_ID → real chat_id.
        ensureTabContent(newChatId);
        if (draftSelectedAgent) {
          useTabUiStore
            .getState()
            .setSelectedAgent(newChatId, draftSelectedAgent);
        }
        if (draftSelectedModel) {
          useTabUiStore
            .getState()
            .setSelectedModel(newChatId, draftSelectedModel);
        }
        removeTabUi(DRAFT_TAB_ID);
        setTabSessionSnapshot(newChatId, {
          projectId: draftProjectId,
          journeyId: null,
          journeyStatus: null,
        });
        setChatHistory(newChatId, []);
        setCanvasDocument(newChatId, null);
        setPendingNewChatId(newChatId);
        setKnownChatIds((prev) => {
          const filtered = prev.filter((id) => id !== DRAFT_TAB_ID);
          return filtered.includes(newChatId) ? filtered : [...filtered, newChatId];
        });
        setCurrentChatIDState(newChatId);
        onCurrentChatCreated?.(newChatId, "new-tab");
      } catch (err) {
        console.error("[AppShell] Failed to create chat session for first message:", err);
        pendingDraftMessageRef.current = null;
        setPendingNewChatId(null);
        setIsCreatingChatSession(false);
        creatingChatSessionRef.current = false;
      }
    },
    [createChatSession, ensureTabContent, getTabSessionSnapshot, removeTabUi, setTabSessionSnapshot, setChatHistory, setCanvasDocument, onCurrentChatCreated],
  );

  const sendMessage = isDraftTab ? handleFirstMessageOnDraftTab : activeWorkerActions?.sendMessage;
  const handleMetadataSubmit = activeWorkerActions?.handleMetadataSubmit;
  const addFileUploadMessages = activeWorkerActions?.addFileUploadMessages;
  const startTextStreamOnly = activeWorkerActions?.startTextStreamOnly;
  const startUploadStream = activeWorkerActions?.startUploadStream;
  const processSSEMessage = activeWorkerActions?.processSSEMessage;
  const clearUploadStreaming = activeWorkerActions?.clearUploadStreaming;
  const discardUploadStreamingBubble = activeWorkerActions?.discardUploadStreamingBubble;
  const failUploadStream = activeWorkerActions?.failUploadStream;
  const appendPPTArtifactMessage =
    activeWorkerActions?.appendPPTArtifactMessage;
  const addUserMessageOnly = activeWorkerActions?.addUserMessageOnly;
  const addAssistantMessageOnly = activeWorkerActions?.addAssistantMessageOnly;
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

    useCanvasStore.getState().reset();
    const tabSnapshot = getTabSessionSnapshot(currentChatIDState);
    if (tabSnapshot?.flowName) {
      useFlowKindStore.getState().setFlowName(tabSnapshot.flowName);
    } else {
      useFlowKindStore.getState().reset();
    }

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
    getTabSessionSnapshot,
    setStrategyFlowDocument,
    setDocumentFreeze,
    setActiveRuntimeChatId,
    setActiveRuntimeCanvasDocument,
  ]);

  const { request, chatSessionId, isNewRequest } = useAmsHydrationRequest();

  useEffect(() => {
    // AMS hydration requests come from AmsIncidentDashboard when it loads a
    // remediate chat inside its own DocTab. We store per-tab journey data in the
    // content store keyed by chatSessionId, but we must NOT change
    // currentChatIDState here. Doing so would:
    //   1. Spawn a new SessionWorker → cascade of API calls
    //   2. Overwrite the normal-chat session in the chat panel
    //   3. Force tab focus to jump to the AMS tab on every hydration
    // Tab selection (and therefore currentChatIDState updates) happen through
    // Canvas → onSelectChatTab → handleSelectChatTab when the user clicks a tab.
    if (!isNewRequest || !chatSessionId) return;

    setIsChatPanelCollapsed(false);

    const statuses = request?.journeyStepStatuses;
    if (statuses && statuses.length > 0) {
      const mappedStatuses = statuses.map((status) => ({
        step_index: status.step_index,
        status: status.status,
        step_uuid: status.step_uuid,
      }));

      useTabContentStore
        .getState()
        .setJourneyStepStatuses(chatSessionId, mappedStatuses);
      useStepProgressStore
        .getState()
        .setProgressFromJourneyStepStatuses(mappedStatuses, chatSessionId);
    }
  }, [isNewRequest, chatSessionId, request]);

  useEffect(() => {
    if (!currentChatIDState) return;
    if (isCreatingChatSession) return;
    if (isRestoringCanvasRef.current) {
      isRestoringCanvasRef.current = false;
      return;
    }
    const nextDocument = strategyFlowDocument ?? null;
    const existingDocument = getCanvasDocument(currentChatIDState);
    const nextHasContent = strategyFlowDocumentHasCanvasContent(nextDocument);
    const existingHasContent =
      strategyFlowDocumentHasCanvasContent(existingDocument);
    // Do not regress per-tab cache to null/empty docs during follow-up chat streams.
    if (!nextHasContent && existingHasContent) {
      return;
    }
    setCanvasDocument(currentChatIDState, nextDocument);
    setActiveRuntimeCanvasDocument(nextDocument);
  }, [
    currentChatIDState,
    strategyFlowDocument,
    getCanvasDocument,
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

  /** Switches the UI to a draft tab immediately — no API call. The session is
   * created lazily when the user sends their first message. */
  const handleCreateNewChatTab = useCallback((projectId?: string) => {
    if (creatingChatSessionRef.current) return;
    const nextProjectId = projectId ?? null;
    setIsChatPanelCollapsed(false);
    const applyDraftProjectContext = () => {
      ensureTabContent(DRAFT_TAB_ID);
      setTabSessionSnapshot(DRAFT_TAB_ID, {
        projectId: nextProjectId,
        journeyId: null,
        journeyStatus: null,
      });
      setSessionProjectId(nextProjectId);
    };
    // Already on the draft tab — update its project context only.
    if (currentChatIDState === DRAFT_TAB_ID) {
      applyDraftProjectContext();
      return;
    }
    // Draft tab reuses a sentinel ID — clear stale mode/input from a prior draft.
    removeTabUi(DRAFT_TAB_ID);
    applyDraftProjectContext();
    setCurrentChatIDState(DRAFT_TAB_ID);
    setKnownChatIds((prev) =>
      prev.includes(DRAFT_TAB_ID) ? prev : [...prev, DRAFT_TAB_ID],
    );
    pendingDraftMessageRef.current = null;
  }, [
    currentChatIDState,
    ensureTabContent,
    removeTabUi,
    setSessionProjectId,
    setTabSessionSnapshot,
  ]);

  const handleStartNewChatTab = () => {
    if (creatingChatSessionRef.current) return;
    // Clear globally persisted canvas state immediately so the UI doesn't
    // momentarily reuse the previous chat's journey/project state.
    clearCanvasSession();
    setStrategyFlowDocument(null);
    useStrategyFlowStore.getState().setDocumentFreeze(false);
    // Draft tab reuses a sentinel ID — reset mode before the tab is created.
    removeTabUi(DRAFT_TAB_ID);
  };

  useEffect(() => {
    const routeState = location.state as {
      openDraftChatTab?: boolean;
      projectId?: string;
      project_id?: string;
    } | null;
    if (!routeState?.openDraftChatTab) return;

    handleCreateNewChatTab(routeState.projectId ?? routeState.project_id);

    const nextState = { ...(routeState ?? {}) };
    delete nextState.openDraftChatTab;
    navigate(location.pathname + location.search, {
      replace: true,
      state: nextState,
    });
  }, [
    handleCreateNewChatTab,
    location.pathname,
    location.search,
    location.state,
    navigate,
  ]);

  useEffect(() => {
    if (!isCreatingChatSession || !pendingNewChatId) {
      return;
    }

    const isPendingTabReady =
      status === "ready" &&
      !isLoading &&
      session?.sessionId === pendingNewChatId;

    if (isPendingTabReady) {
      // If there's a queued first-message from the draft tab, dispatch it now.
      if (pendingDraftMessageRef.current) {
        const { content, model, options } = pendingDraftMessageRef.current;
        pendingDraftMessageRef.current = null;
        creatingChatSessionRef.current = false;
        workerActionsByChatRef.current[pendingNewChatId]?.sendMessage(content, model, options);
      } else {
        creatingChatSessionRef.current = false;
      }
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

  // Auto-delete a just-created session if its first stream call fails (worker sets error).
  useEffect(() => {
    const chatId = justCreatedChatIdRef.current;
    if (!chatId || !error) return;
    // Only act when this is still the active chat.
    if (currentChatIDState !== chatId) return;
    justCreatedChatIdRef.current = null;
    pendingDraftMessageRef.current = null;
    // Reset "creating session" state so the UI unlocks and a new chat can be started.
    setPendingNewChatId(null);
    setIsCreatingChatSession(false);
    creatingChatSessionRef.current = false;
    // Best-effort delete the orphan session.
    void deleteChatSession(chatId).catch(() => {});
    // Revert the tab back to a fresh draft.
    setKnownChatIds((prev) => {
      const filtered = prev.filter((id) => id !== chatId);
      return filtered.includes(DRAFT_TAB_ID) ? filtered : [...filtered, DRAFT_TAB_ID];
    });
    setCurrentChatIDState(DRAFT_TAB_ID);
    removeTabContent(chatId);
    removeTabUi(chatId);
  }, [error]);

  // Clear the justCreatedChatIdRef once the session is used successfully.
  useEffect(() => {
    if (!justCreatedChatIdRef.current) return;
    if (session?.messages && session.messages.length > 0) {
      justCreatedChatIdRef.current = null;
    }
  }, [session?.messages]);

  const handleSelectChatTab = (chatId: string) => {
    if (!chatId || chatId === currentChatIDState) return;
    pendingUserChatSelectionRef.current = chatId;
    closedChatIdsRef.current.delete(chatId);
    setKnownChatIds((prev) =>
      prev.includes(chatId) ? prev : [...prev, chatId],
    );
    setCurrentChatIDState(chatId);
    onActiveChatSelected?.(chatId);
  };

  const handleCloseChatTab = (chatId: string) => {
    if (!chatId) return;

    // Draft tab has no real session — just remove it from the tab list.
    if (chatId === DRAFT_TAB_ID) {
      if (chatId === currentChatIDState) setCurrentChatIDState(undefined);
      setKnownChatIds((prev) => prev.filter((id) => id !== DRAFT_TAB_ID));
      pendingDraftMessageRef.current = null;
      removeTabUi(DRAFT_TAB_ID);
      onChatTabClosed?.(chatId);
      return;
    }

    // Mark as closed so its (possibly 404) worker error never surfaces as the
    // ErrorState during the brief transition before the active chat switches.
    closedChatIdsRef.current.add(chatId);
    requestStopStreamForChat(chatId);
    delete workerActionsByChatRef.current[chatId];
    setWorkerDataByChat((prev) => {
      if (!(chatId in prev)) return prev;
      const next = { ...prev };
      delete next[chatId];
      return next;
    });

    if (chatId === currentChatIDState) {
      // Active chat closed — Canvas picks the next tab; clear session worker only.
      // Use null (not undefined) so effectiveActiveChatId doesn't fall back to
      // session?.sessionId and resurrect the closed session in Canvas.
      setCurrentChatIDState(null);
    }

    setKnownChatIds((prev) => prev.filter((id) => id !== chatId));
    removeTabContent(chatId);
    removeTabUi(chatId);
    onChatTabClosed?.(chatId);
  };

  // Messages for emitting strategy flow from chat → canvas (incl. journey events → API → canvas)
  // null = explicitly no chat (tab was closed); undefined = not yet initialised (use fallback).
  const effectiveActiveChatId = currentChatIDState === null
    ? undefined
    : currentChatIDState ?? session?.sessionId;
  const canvasHasResolvedActiveSession =
    !isCreatingChatSession &&
    !!effectiveActiveChatId &&
    !!session?.sessionId &&
    session.sessionId === effectiveActiveChatId;
  const canvasActiveChatSessionId =
    // Draft tab has no real session ID to share with Canvas.
    isDraftTab || (isCreatingChatSession && !pendingNewChatId)
      ? undefined
      : effectiveActiveChatId;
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
    activeWorkerActions?.setSessionJourneyId,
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
        if (effectiveActiveChatId) {
          useTabContentStore
            .getState()
            .setSessionSnapshot(effectiveActiveChatId, {
              journeyId: normalized.journeyId,
            });
        }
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

  // Initialize session on mount if no session exists
  // Only if we don't have a sessionId from location state (to prevent creating duplicate sessions)
  useEffect(() => {
    const routeState = location.state as {
      sessionId?: string;
      openDashboard?: boolean;
      openDraftChatTab?: boolean;
    } | null;
    const isDashboardIntent =
      routeState?.openDashboard === true ||
      (
        window as Window & {
          __openDashboardIntent?: boolean;
        }
      ).__openDashboardIntent === true;

    if (isDashboardIntent) {
      dashboardIntentBootstrapRef.current = true;
    }

    if (dashboardIntentBootstrapRef.current && !currentChatIDState) {
      return;
    }

    if (routeState?.openDraftChatTab === true && !currentChatIDState) {
      return;
    }

    if (currentChatIDState) return;
    if (status === "idle" && !isLoading && !session) {
      // Don't initialize if we're coming from HomePage with a sessionId
      // The useSession hook will handle resuming the session
      const locationState = routeState?.sessionId;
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

  // When project config is saved, send success message to chat (render in UI
  // + stream API). The auto-message must NOT fire while another stream
  // (e.g. the user's own "Hello") is in-flight — ``useSSE.startStream``
  // aborts in-flight requests, which would silently kill the user's
  // response. We poll the worker's ``activeStreams`` count for the current
  // chat and only send once it drops to 0 (with a 30s safety cap).
  // shareProjectContext is intentionally omitted — only the plain confirmation
  // text is sent to IH; no project name, project ID, or client name is injected.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (
        e as CustomEvent<{ message: string; ihMessage?: string; chatSessionId?: string }>
      ).detail;
      if (
        detail?.chatSessionId != null &&
        currentChatIDState != null &&
        detail.chatSessionId !== currentChatIDState
      ) {
        return;
      }
      const displayMessage = detail?.message;
      const apiMessage = detail?.ihMessage ?? displayMessage;
      if (!(typeof apiMessage === "string" && apiMessage.trim() && sendMessage)) {
        return;
      }
      const trimmedApi = apiMessage.trim();
      const targetChatId = detail?.chatSessionId ?? currentChatIDState ?? null;
      const selectedAgent = targetChatId
        ? useTabUiStore.getState().getSelectedAgent(targetChatId)
        : null;
      const isAskMode = selectedAgent === "Ask";

      const sendWhenIdle = (attempt = 0) => {
        const targetChat = detail?.chatSessionId ?? currentChatIdRef.current;
        const data = targetChat
          ? workerDataByChatRef.current[targetChat]
          : undefined;
        const isBusy = !!data?.isStreaming || (data?.activeStreams ?? 0) > 0;
        // Safety cap: ~30s (60 × 500ms). Past that, just send and accept
        // that the in-flight stream may be aborted — beats hanging silently.
        if (isBusy && attempt < 60) {
          setTimeout(() => sendWhenIdle(attempt + 1), 500);
          return;
        }
        sendMessage(trimmedApi, undefined, {
          askMode: isAskMode,
          displayContent: displayMessage?.trim(),
          shareProjectContext: true,
        }).catch((err) => {
          console.warn("[AppShell] project-saved-send-to-chat failed:", err);
        });
      };
      sendWhenIdle();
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

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          payload?: unknown;
          chatSessionId?: string;
        }>
      ).detail;

      const payload = detail?.payload;
      if (payload == null || typeof payload !== "object") {
        console.warn(
          "[AppShell] inject-mcp-ui ignored: payload must be an object",
        );
        return;
      }

      if (
        detail?.chatSessionId != null &&
        currentChatIDState != null &&
        detail.chatSessionId !== currentChatIDState
      ) {
        return;
      }

      const process = activeWorkerActions?.processSSEMessage;
      if (!process) {
        console.warn("[AppShell] inject-mcp-ui ignored: no active chat worker");
        return;
      }

      process({
        type: "mcp-ui",
        content: JSON.stringify(payload),
      });
    };

    window.addEventListener("inject-mcp-ui", handler);
    return () => window.removeEventListener("inject-mcp-ui", handler);
  }, [activeWorkerActions, currentChatIDState]);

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

  const handleActiveTabChange = (
    isJourneyTab: boolean,
    isAgentCreation: boolean,
  ) => {
    setIsJourneyTabActive(isJourneyTab);
    setIsAgentCreationTabActive(isAgentCreation);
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
    clearCanvasTabPersistence();
    logout();
  };

  const handleSettings = () => {
    setIsUserMenuOpen(false);
    console.info("Navigate to settings");
  };

  const handleAboutReinvention = () => {
    setIsUserMenuOpen(false);
    const micrositeUrl = getConfig('VITE_MICROSITE_URL').trim();
    if (!micrositeUrl) {
      console.warn('Missing VITE_MICROSITE_URL configuration for About Reinvention');
      return;
    }
    window.open(micrositeUrl, '_blank', 'noopener,noreferrer');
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
  const isCreatingPendingNewTab =
    isCreatingChatSession &&
    (pendingNewChatId === null || effectiveActiveChatId === pendingNewChatId);
  // Draft tab: only show the loader while session creation is in flight (after first send).
  // Real tabs: show loader until the session worker is ready.
  const shouldShowTabSwitchLoader = isDraftTab
    ? isCreatingChatSession
    : (isCreatingPendingNewTab ||
        (effectiveActiveChatId
          ? !isTargetChatReady
          : isLoading || status === "loading"));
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
  const rightPanelChatSessionId = isDraftTab
    ? DRAFT_TAB_ID
    : effectiveActiveChatId ?? session?.sessionId;
  const isPlaygroundRoute = location.pathname === ROUTE_PATHS.PLAYGROUND;
  const hasGradientBackground = isPlaygroundRoute;
  const isExpanded = useNotificationStore((s) => s.isExpanded);

  const isDocViewerTabActive = useCanvasTabStore((s) => {
    const tabs = effectiveActiveChatId
      ? (s.tabsByChatId[effectiveActiveChatId] ?? [])
      : [];
    return tabs.some((t) => t.active && t.uiKind === "documentViewer");
  });

  const rightPanelWrapperWidth =
    !isCanvasFullscreen &&
    !isChatPanelCollapsed &&
    !isDocViewerTabActive &&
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
        {inviteResponseToast && (
          <Toast
            title={inviteResponseToast.title}
            message={inviteResponseToast.message}
            variant={inviteResponseToast.variant}
            onClose={() => setInviteResponseToast(null)}
          />
        )}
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
            <div
              className="app-canvas-wrapper"
              style={{ position: "relative", display: "flex", flex: "1 1 auto", minWidth: 0 }}
            >
              <Canvas
                isLoading={isChatLoading}
                error={error}
                onRetry={retry}
                onFullscreenToggle={handleFullscreenToggle}
                canvasState={canvasHasResolvedActiveSession ? session?.canvasState : null}
                sessionTitle={canvasHasResolvedActiveSession ? session?.title ?? undefined : undefined}
                sessionJourneyId={canvasHasResolvedActiveSession ? session?.journeyId : undefined}
                sessionProjectId={canvasHasResolvedActiveSession ? session?.projectId : undefined}
                activeChatSessionId={canvasActiveChatSessionId}
                allChatSessionIds={activeChatIDs}
                onRequestNewChatTabStart={handleStartNewChatTab}
                onRequestNewChatTab={handleCreateNewChatTab}
                onSelectChatTab={handleSelectChatTab}
                onCloseChatTab={handleCloseChatTab}
                journeyStatus={canvasHasResolvedActiveSession ? session?.journeyStatus : undefined}
                onActiveTabChange={handleActiveTabChange}
              />
            </div>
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
                      isAgentCreationTab: isAgentCreationTabActive,
                      isStreaming,
                      activeStreams: activeStreams,
                      onSendMessage: sendMessage,
                      onCloseChat: handleCloseChat,
                      onMetadataSubmit: handleMetadataSubmit,
                      projectId: effectiveRightPanelProjectId,
                      chatSessionId: rightPanelChatSessionId,
                      onAddFileUploadMessages: addFileUploadMessages,
                      startTextStreamOnly,
                      onStartUploadStream: startUploadStream,
                      processSSEMessage,
                      clearUploadStreaming,
                      discardUploadStreamingBubble,
                      onFailUploadStream: failUploadStream,
                      onAppendPPTArtifact: appendPPTArtifactMessage,
                      onAddUserMessageOnly: addUserMessageOnly,
                      onAddAssistantMessageOnly: addAssistantMessageOnly,
                      initialAgent: isDraftTab ? "Agent" : historyAgentValue,
                      initialModel: isDraftTab ? "auto" : historyModelValue,
                      isReadOnly: isDraftTab ? false : isReadOnly,
                      initialBoundaryMessageId: isDraftTab
                        ? undefined
                        : session?.boundaryMessageId,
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
          onAboutReinvention={handleAboutReinvention}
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
  onChatTabClosed?: (chatId: string) => void;
  onActiveChatSelected?: (chatId: string) => void;
}

/**
 * App shell with Zustand stores for flow, panel, conversation, step progress.
 * StrategyFlowChannelEffects and StepProgressEffects register window/event listeners.
 */
const AppShell: React.FC<AppShellProps> = ({
  currentChatID,
  activeChatIDs,
  onCurrentChatCreated,
  onChatTabClosed,
  onActiveChatSelected,
}) => {
  return (
    <StrategyFlowChannelEffects>
      <StepProgressEffects>
        <AppShellInner
          currentChatID={currentChatID}
          activeChatIDs={activeChatIDs}
          onCurrentChatCreated={onCurrentChatCreated}
          onChatTabClosed={onChatTabClosed}
          onActiveChatSelected={onActiveChatSelected}
        />
      </StepProgressEffects>
    </StrategyFlowChannelEffects>
  );
};

export default AppShell;
