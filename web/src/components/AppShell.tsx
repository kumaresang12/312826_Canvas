import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Toast } from "@reinvention-ai/canvas-core";
import { useLocation, useNavigate } from "react-router-dom";

import {
  useApproveJourneyTemplate,
  cancelTemplateReview,
  discardTemplate,
  useDenyJourneyTemplate,
  fetchJourneyTemplates,
  getJourneyTemplateDetails,
  JourneyTemplateDetailsResponse,
  useCreateChatSession,
  useDeleteChatSession,
  useGetJourneyDetails,
  usePostCustomChatMessage,
} from "../api/session-api";
import { authFetch, API_BASE_URL } from "../api/auth-fetch";
import { clearCachedWorkspaces } from "../api/workspacesService";
import { useAuth } from "../auth/hooks/useAuth";
import {
  isJourneyEventPayload,
  normalizeToJourneyEventPayload,
} from "../constants/journeyEvents";
import { CustomMessageProvider } from "../contexts/CustomMessageContext";
import type { ChatMessage, SendMessageOptions } from "../hooks/useSession";
import { useSession } from "../hooks/useSession";
import { useAmsHydrationRequest } from "../hooks/useAmsHydrationRequest";
import { ROUTE_PATHS } from "../router/paths";
import { getConfig } from "../config/runtime";
import {
  useCanvasSessionStore,
  clearCanvasTabPersistence,
} from "../stores/canvasSessionStore";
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
import { useTabMetadataStore } from "../stores/useTabMetadataStore";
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
import type { StrategyFlowDocumentV3 } from "../utils/journeyFlowTypesV3";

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
import TemplateStatusBar, { type TemplateContext } from "./TemplateStatusBar";
import TemplateRemovalDialog from "./TemplateRemovalDialog";

/** Sentinel ID used for an uncommitted draft tab before the user sends their first message. */
const DRAFT_TAB_ID = "__draft__";

/** Return a session id only for `/playground/:chatId`, never the route name itself. */
const getChatIdFromPlaygroundPath = (pathname: string): string | null => {
  const segments = pathname.split("/").filter(Boolean);
  const playgroundIndex = segments.lastIndexOf("playground");
  if (playgroundIndex < 0 || playgroundIndex >= segments.length - 1) {
    return null;
  }
  return segments[playgroundIndex + 1] ?? null;
};

const extractSourceTypeFromTags = (tags: unknown): string | undefined => {
  if (!tags) return undefined;

  if (Array.isArray(tags)) {
    const first = tags.find(
      (value): value is string =>
        typeof value === "string" && value.trim().length > 0,
    );
    return first?.trim();
  }

  if (typeof tags === "object") {
    const record = tags as Record<string, unknown>;
    const direct = record.source_type;
    if (typeof direct === "string" && direct.trim().length > 0) {
      return direct.trim();
    }
  }

  return undefined;
};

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
  sessionActiveVersionId?: string | null,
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
        // When session resume has seeded an active version (Phase 11), skip the
        // OC draft fetch. The ChatPanel mount effect loads the version draft instead.
        if (sessionActiveVersionId) {
          break;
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
  sharedTemplatePreview?: {
    templateId: string;
    templateName: string;
    document: StrategyFlowDocumentV3;
    templateContext: TemplateContext;
  };
}

const AppShellInner: React.FC<AppShellInnerProps> = ({
  currentChatID,
  activeChatIDs,
  onCurrentChatCreated,
  onChatTabClosed,
  onActiveChatSelected,
  sharedTemplatePreview,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const createChatSession = useCreateChatSession();
  const deleteChatSession = useDeleteChatSession();
  const [currentChatIDState, setCurrentChatIDState] = useState<
    string | null | undefined
  >(currentChatID);
  const [
    isSharedTemplatePreviewTabActive,
    setIsSharedTemplatePreviewTabActive,
  ] = useState(Boolean(sharedTemplatePreview));
  const [isCreatingChatSession, setIsCreatingChatSession] = useState(false);

  useEffect(() => {
    if (!sharedTemplatePreview) setIsSharedTemplatePreviewTabActive(false);
  }, [sharedTemplatePreview]);
  const [pendingNewChatId, setPendingNewChatId] = useState<string | null>(null);
  const [knownChatIds, setKnownChatIds] = useState<string[]>([]);
  const [workerDataByChat, setWorkerDataByChat] = useState<
    Record<string, SessionWorkerData>
  >({});
  const workerActionsByChatRef = useRef<Record<string, SessionWorkerActions>>(
    {},
  );
  const knownChatIdsRef = useRef<string[]>([]);
  const currentChatIdRef = useRef<string | null | undefined>(undefined);
  const closedChatIdsRef = useRef<Set<string>>(new Set());
  const pendingUserChatSelectionRef = useRef<string | null>(null);
  const creatingChatSessionRef = useRef(false);
  /** Stores the first message queued while the session was being created from the draft tab. */
  const pendingDraftMessageRef = useRef<{
    content: string;
    model?: string;
    options?: SendMessageOptions;
  } | null>(null);
  /** Stores a pending file upload queued while a new session was being created from the draft tab. */
  const pendingDraftFileUploadRef = useRef<{
    files: File[];
    content: string;
    resolvedModel: string;
    projectId: string | null;
    askMode: boolean;
  } | null>(null);
  /** Tracks the chat_id just created from the draft tab so we can auto-delete it on stream failure. */
  const justCreatedChatIdRef = useRef<string | null>(null);
  const dashboardIntentBootstrapRef = useRef(false);
  const isRestoringCanvasRef = useRef(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [userMenuPosition, setUserMenuPosition] = useState({ x: 0, y: 0 });
  const [isCanvasFullscreen, setIsCanvasFullscreen] = useState(false);
  const inviteResponseToast = useNotificationStore(
    (s) => s.inviteResponseToast,
  );
  const setInviteResponseToast = useNotificationStore(
    (s) => s.setInviteResponseToast,
  );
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
  const [withdrawDialogTemplate, setWithdrawDialogTemplate] =
    useState<boolean>(false);
  const [isWithdrawing, setIsWithdrawing] = useState<boolean>(false);
  const [commentsState, setCommentsState] =
    useState<JourneyTemplateDetailsResponse | null>(null);
  const [commentsDialogTemplate, setCommentsDialogTemplate] =
    useState<boolean>(false);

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
  const clearCanvasSession = useCanvasSessionStore(
    (state) => state.clearSession,
  );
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

  const [activeTemplateContext, setActiveTemplateContext] =
    useState<TemplateContext | null>(() => {
      // Initialise from navigation state; fall back to sessionStorage for the
      // chat already in the URL (e.g. hard-refresh or direct URL open).
      const fromState =
        (location.state as { templateContext?: TemplateContext } | null)
          ?.templateContext ?? null;
      if (fromState) {
        return fromState;
      }

      const chatId = getChatIdFromPlaygroundPath(location.pathname);
      if (!chatId) return null;

      try {
        const stored = sessionStorage.getItem(`template_ctx_${chatId}`);
        return stored ? (JSON.parse(stored) as TemplateContext) : null;
      } catch {
        return null;
      }
    });

  const [enableActionsOnEditTemplate, setEnableActionsOnEditTemplate] =
    useState<boolean>(false);
  const [removalDialogOpen, setRemovalDialogOpen] = useState(false);
  const [removalDialogMode, setRemovalDialogMode] = useState<
    "approve" | "reject"
  >("approve");
  const [isSubmittingRemoval, setIsSubmittingRemoval] = useState(false);
  const [approvalDialogOpen, setApprovalDialogOpen] = useState(false);
  const [approvalDialogMode, setApprovalDialogMode] = useState<
    "approve" | "reject"
  >("approve");
  const [isSubmittingApproval, setIsSubmittingApproval] = useState(false);
  const [templateActionToast, setTemplateActionToast] = useState<{
    title: string;
    variant: "success" | "error";
  } | null>(null);
  const approveTemplate = useApproveJourneyTemplate();
  const denyTemplate = useDenyJourneyTemplate();

  const normalizeReEnableTemplateStatus = useCallback((status: unknown) => {
    const normalized = String(status ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_");

    if (normalized === "pending_approval") return "Pending Approval";
    if (normalized === "pending_removal") return "Pending Removal";
    if (normalized === "rejected") return "Rejected";
    return "Published";
  }, []);

  // Keep template context in sync whenever the active chat changes —
  // either by URL navigation or by tab switch (currentChatIDState changes
  // without the URL changing).
  useEffect(() => {
    const fromState =
      (location.state as { templateContext?: TemplateContext } | null)
        ?.templateContext ?? null;

    const urlChatId = getChatIdFromPlaygroundPath(location.pathname);

    if (fromState?.templateId && urlChatId) {
      // Fresh navigation from My Templates — persist and apply immediately
      // without waiting for currentChatIDState to catch up to the URL.
      sessionStorage.setItem(
        `template_ctx_${urlChatId}`,
        JSON.stringify(fromState),
      );
      setActiveTemplateContext(fromState);
      return;
    }

    // Tab switch or back-navigation: resolve the active chat from
    // currentChatIDState (tab switch) or URL (page load / direct nav).
    const activeChatId = urlChatId ?? currentChatIDState;

    // Draft tab should never display template status from persisted context.
    if (activeChatId === DRAFT_TAB_ID) {
      setActiveTemplateContext(null);
      return;
    }

    // Try to retrieve template context from sessionStorage using chatId
    let stored = activeChatId
      ? sessionStorage.getItem(`template_ctx_${activeChatId}`)
      : null;

    if (stored) {
      try {
        const parsed = JSON.parse(stored) as TemplateContext;
        setActiveTemplateContext(parsed);
      } catch {
        setActiveTemplateContext(null);
      }
    } else {
      setActiveTemplateContext(null);
    }
  }, [currentChatIDState, location.pathname, location.state]);

  // Re-persist template context when it changes (to survive tab switches)
  useEffect(() => {
    if (!activeTemplateContext?.templateId) return;

    const chatId =
      getChatIdFromPlaygroundPath(location.pathname) ?? currentChatIDState;
    if (!chatId) return;
    if (chatId === DRAFT_TAB_ID) return;

    try {
      sessionStorage.setItem(
        `template_ctx_${chatId}`,
        JSON.stringify(activeTemplateContext),
      );
    } catch {
      // Ignore quota errors
    }
  }, [activeTemplateContext, currentChatIDState, location.pathname]);

  const handleDiscard = useCallback(async () => {
    if (!activeTemplateContext?.templateId) return;
    try {
      const { sourceChatId } = activeTemplateContext;
      await discardTemplate(activeTemplateContext.templateId);
      const chatId =
        getChatIdFromPlaygroundPath(location.pathname) ?? currentChatIDState;
      if (chatId) sessionStorage.removeItem(`template_ctx_${chatId}`);
      setActiveTemplateContext(null);
      if (sourceChatId) {
        navigate(`${ROUTE_PATHS.PLAYGROUND}/${sourceChatId}`, {
          state: {
            sessionId: sourceChatId,
            chatInitiator: "template-discard", // keep this to initial old journey chat
          },
        });
      } else {
        navigate(`${ROUTE_PATHS.PROMPT_LIBRARY}?view=my`);
      }
    } catch (err) {
      console.error("Failed to discard template:", err);
    }
  }, [activeTemplateContext, currentChatIDState, location.pathname, navigate]);

  const persistTemplateContextForActiveChat = useCallback(
    (nextContext: TemplateContext) => {
      const chatId =
        getChatIdFromPlaygroundPath(location.pathname) ?? currentChatIDState;
      if (!chatId) return;
      if (chatId === DRAFT_TAB_ID) return;
      sessionStorage.setItem(
        `template_ctx_${chatId}`,
        JSON.stringify(nextContext),
      );
    },
    [currentChatIDState, location.pathname],
  );

  const handleTemplateApprove = useCallback(() => {
    if (!activeTemplateContext?.templateId) return;
    setApprovalDialogMode("approve");
    setApprovalDialogOpen(true);
  }, [activeTemplateContext?.templateId]);

  const handleTemplateReject = useCallback(() => {
    if (!activeTemplateContext?.templateId) return;
    setApprovalDialogMode("reject");
    setApprovalDialogOpen(true);
  }, [activeTemplateContext?.templateId]);

  const handleApprovalDialogConfirm = useCallback(
    async (reason: string) => {
      if (!activeTemplateContext?.templateId) return;

      setIsSubmittingApproval(true);
      try {
        if (approvalDialogMode === "approve") {
          await approveTemplate(
            activeTemplateContext.templateId,
            reason.trim() ? { comment: reason.trim() } : undefined,
          );
          // Re-fetch template details so approvedJourneyVersionId reflects the newly approved version.
          const freshDetails = await getJourneyTemplateDetails(activeTemplateContext.templateId).catch(() => null);
          const newApprovedVersionId = freshDetails?.approved_journey_version_id ?? null;
          setActiveTemplateContext((prev) => {
            if (!prev) return prev;
            const updated: TemplateContext = {
              ...prev,
              templateStatus: "Published",
              ...(newApprovedVersionId ? { approvedJourneyVersionId: newApprovedVersionId } : {}),
            };
            persistTemplateContextForActiveChat(updated);
            return updated;
          });
          // Refresh the version list in ChatPanel so the newly approved version appears.
          if (newApprovedVersionId) {
            window.dispatchEvent(
              new CustomEvent("journey-version-saved", {
                detail: { versionId: newApprovedVersionId },
              }),
            );
          }
          setTemplateActionToast({
            title: `${activeTemplateContext.templateName ?? "Template"} is now live.`,
            variant: "success",
          });
        } else {
          await denyTemplate(activeTemplateContext.templateId, {
            comment: reason.trim(),
          });
          setActiveTemplateContext((prev) => {
            if (!prev) return prev;
            const updated: TemplateContext = {
              ...prev,
              templateStatus: "Rejected",
            };
            persistTemplateContextForActiveChat(updated);
            return updated;
          });
          setTemplateActionToast({
            title: `${activeTemplateContext.templateName ?? "Template"} has been rejected.`,
            variant: "error",
          });
        }
        setApprovalDialogOpen(false);
      } catch (err) {
        console.error("Failed to submit template approval action:", err);
      } finally {
        setIsSubmittingApproval(false);
      }
    },
    [
      activeTemplateContext?.templateId,
      approvalDialogMode,
      approveTemplate,
      denyTemplate,
      persistTemplateContextForActiveChat,
    ],
  );

  const handleApproveRemoval = useCallback(() => {
    if (!activeTemplateContext?.templateId) return;
    setRemovalDialogMode("approve");
    setRemovalDialogOpen(true);
  }, [activeTemplateContext?.templateId]);

  const handleRejectRemoval = useCallback(() => {
    if (!activeTemplateContext?.templateId) return;
    setRemovalDialogMode("reject");
    setRemovalDialogOpen(true);
  }, [activeTemplateContext?.templateId]);

  const handleEnableTemplate = useCallback(async () => {
    if (!activeTemplateContext?.templateId) return;

    try {
      const response = await approveTemplate(activeTemplateContext.templateId);
      setActiveTemplateContext((prev) => {
        if (!prev) return prev;
        const updated: TemplateContext = {
          ...prev,
          templateStatus: normalizeReEnableTemplateStatus(response.status),
        };
        persistTemplateContextForActiveChat(updated);
        return updated;
      });
      setTemplateActionToast({
        title: `${activeTemplateContext.templateName ?? "Template"} was re-enabled.`,
        variant: "success",
      });
    } catch (err) {
      console.error("Failed to re-enable template:", err);
    }
  }, [
    activeTemplateContext?.templateId,
    activeTemplateContext?.templateName,
    persistTemplateContextForActiveChat,
    approveTemplate,
    normalizeReEnableTemplateStatus,
  ]);

  const handleRemovalDialogConfirm = useCallback(
    async (reason: string) => {
      if (!activeTemplateContext?.templateId) return;

      setIsSubmittingRemoval(true);
      try {
        if (removalDialogMode === "approve") {
          await approveTemplate(activeTemplateContext.templateId, {
            comment: reason,
          });
          setActiveTemplateContext((prev) => {
            if (!prev) return prev;
            const updated: TemplateContext = {
              ...prev,
              templateStatus: "Disabled",
            };
            persistTemplateContextForActiveChat(updated);
            return updated;
          });
          setTemplateActionToast({
            title: `${activeTemplateContext.templateName ?? "Template"} has been removed.`,
            variant: "success",
          });
        } else {
          await denyTemplate(activeTemplateContext.templateId, {
            comment: reason,
          });
          setActiveTemplateContext((prev) => {
            if (!prev) return prev;
            const updated: TemplateContext = {
              ...prev,
              templateStatus: "Published",
            };
            persistTemplateContextForActiveChat(updated);
            return updated;
          });
          setTemplateActionToast({
            title: `${activeTemplateContext.templateName ?? "Template"} removal was rejected.`,
            variant: "success",
          });
        }
        setRemovalDialogOpen(false);
      } catch (err) {
        console.error("Failed to process template removal action:", err);
      } finally {
        setIsSubmittingRemoval(false);
      }
    },
    [
      activeTemplateContext?.templateId,
      removalDialogMode,
      approveTemplate,
      denyTemplate,
      persistTemplateContextForActiveChat,
    ],
  );

  const handlePendingRemoval = () => {
    if (!withdrawDialogTemplate) {
      return;
    }
    setIsWithdrawing(true);
    cancelTemplateReview(activeTemplateContext?.templateId ?? "")
      .then((result) => {
        setActiveTemplateContext((prev) => {
          if (!prev) return prev;
          const updated: TemplateContext = {
            ...prev,
            templateStatus:
              result.status === "rejected" ? "Rejected" : "Published",
            // Withdrawing a re-submission returns the creator to the
            // editable rejected-template flow.
            ...(result.status === "rejected"
              ? { chatSessionType: "template" }
              : {}),
          };
          persistTemplateContextForActiveChat(updated);
          return updated;
        });
        setWithdrawDialogTemplate(false);
        setTemplateActionToast({
          title:
            result.status === "published"
              ? "Your template removal request has been withdrawn successfully."
              : "Your template review request has been withdrawn successfully.",
          variant: "success",
        });
        setIsWithdrawing(false);
      })
      .catch((err: unknown) => {
        console.error("Failed to withdraw removal request:", err);
        setIsWithdrawing(false);
      });
  };

  const closeWithdrawDialog = useCallback(() => {
    setWithdrawDialogTemplate(false);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as {
        templateId?: string;
        chatSessionId?: string;
        templateName?: string;
        templateDescription?: string;
        visibility?: string;
        buyerPersona?: Array<{
          group: string;
          cxo_level: string[];
          vp_level: string[];
        }>;
        role?: string[];
        industry?: string[];
        tags?: string[];
        sourceType?: string;
        chatSessionType?: string;
        isResubmission?: boolean;
      };
      setActiveTemplateContext((prev) => {
        if (!prev) return prev;
        const updated: TemplateContext = {
          ...prev,
          templateStatus: "Pending Approval",
          templateName: detail.templateName ?? prev.templateName,
          templateDescription:
            detail.templateDescription ?? prev.templateDescription,
          visibility: detail.visibility ?? prev.visibility,
          buyerPersona: detail.buyerPersona ?? prev.buyerPersona,
          role: detail.role ?? prev.role,
          industry: detail.industry ?? prev.industry,
          tags: detail.tags ?? prev.tags,
          sourceType: detail.sourceType ?? prev.sourceType,
          chatSessionType: detail.chatSessionType ?? prev.chatSessionType,
          isResubmission: detail.isResubmission ?? prev.isResubmission,
        };
        const chatId = detail.chatSessionId ?? currentChatIdRef.current;
        if (chatId)
          sessionStorage.setItem(
            `template_ctx_${chatId}`,
            JSON.stringify(updated),
          );
        return updated;
      });
    };
    window.addEventListener("canvas-template-published", handler);
    return () =>
      window.removeEventListener("canvas-template-published", handler);
  }, []);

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
    if (currentChatIDState && currentChatIDState !== DRAFT_TAB_ID)
      next.add(currentChatIDState);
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
  const activeVersionSeq = useTabMetadataStore(
    (s) => (currentChatIDState ? (s.tabs[currentChatIDState]?.activeVersionSeq ?? null) : null),
  );
  const tabIsVersionViewMode = useTabMetadataStore(
    (s) => (currentChatIDState ? (s.tabs[currentChatIDState]?.isVersionViewMode ?? false) : false),
  );
  const tabIsVersionHistoryOpen = useTabMetadataStore(
    (s) => (currentChatIDState ? (s.tabs[currentChatIDState]?.isVersionHistoryOpen ?? false) : false),
  );
  const status = activeWorkerData?.status ?? "idle";
  // Suppress a deleted/closed chat's error so the canvas ErrorState doesn't flash
  // for one tick while the active chat is switching to the fallback.
  const error =
    currentChatIDState && closedChatIdsRef.current.has(currentChatIDState)
      ? null
      : (activeWorkerData?.error ?? null);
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

  useEffect(() => {
    if (!session?.chatType || !activeTemplateContext) return;
    if (activeTemplateContext.chatSessionType === session.chatType) return;
    setActiveTemplateContext((prev) =>
      prev ? { ...prev, chatSessionType: session.chatType } : prev,
    );
  }, [session?.chatType]);

  // When the session loads and is NOT a template session, clear any stale template context
  // that may have been restored from sessionStorage (e.g. opening a journey from recents
  // after the same chatId was previously viewed as a template).
  // Worklist views always open via event dispatch (no ?templateId= in URL), so never
  // clear their context based on chatType — isWorklistView alone enforces read-only.
  useEffect(() => {
    if (status !== "ready") return;
    if (!activeTemplateContext?.templateId) return;
    if (activeTemplateContext?.isWorklistView) return;
    const templateIdFromUrl = new URLSearchParams(location.search).get(
      "templateId",
    );
    if (!templateIdFromUrl && !session?.chatType?.includes("template")) {
      const chatId =
        getChatIdFromPlaygroundPath(location.pathname) ?? currentChatIDState;
      if (chatId) sessionStorage.removeItem(`template_ctx_${chatId}`);
      setActiveTemplateContext(null);
    }
  }, [
    status,
    session?.chatType,
    location.search,
    currentChatIDState,
    location.pathname,
  ]);

  /** Creates the real session then queues the message so it fires once the worker is ready. */
  const handleFirstMessageOnDraftTab = useCallback(
    async (content: string, model?: string, options?: SendMessageOptions) => {
      if (creatingChatSessionRef.current) return;
      creatingChatSessionRef.current = true;
      setIsCreatingChatSession(true);
      pendingDraftMessageRef.current = { content, model, options };
      const draftSelectedAgent = useTabUiStore
        .getState()
        .getSelectedAgent(DRAFT_TAB_ID);
      const draftProjectId =
        getTabSessionSnapshot(DRAFT_TAB_ID)?.projectId ?? null;
      const draftSelectedModel = useTabUiStore
        .getState()
        .getSelectedModel(DRAFT_TAB_ID);
      try {
        const created = await createChatSession(
          draftProjectId ? { project_id: draftProjectId } : undefined,
        );
        const newChatId = created.chat_id;
        if (!newChatId)
          throw new Error("Chat session id missing in create response");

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
          return filtered.includes(newChatId)
            ? filtered
            : [...filtered, newChatId];
        });
        setCurrentChatIDState(newChatId);
        onCurrentChatCreated?.(newChatId, "new-tab");
      } catch (err) {
        console.error(
          "[AppShell] Failed to create chat session for first message:",
          err,
        );
        pendingDraftMessageRef.current = null;
        setPendingNewChatId(null);
        setIsCreatingChatSession(false);
        creatingChatSessionRef.current = false;
      }
    },
    [
      createChatSession,
      ensureTabContent,
      getTabSessionSnapshot,
      removeTabUi,
      setTabSessionSnapshot,
      setChatHistory,
      setCanvasDocument,
      onCurrentChatCreated,
    ],
  );

  const handleFirstFileUploadOnDraftTab = useCallback(
    async (
      files: File[],
      content: string,
      resolvedModel: string,
      projectId: string | undefined,
      askMode: boolean,
    ) => {
      if (creatingChatSessionRef.current) return;
      creatingChatSessionRef.current = true;
      setIsCreatingChatSession(true);
      pendingDraftFileUploadRef.current = {
        files,
        content,
        resolvedModel,
        projectId: projectId ?? null,
        askMode,
      };
      const draftProjectId =
        getTabSessionSnapshot(DRAFT_TAB_ID)?.projectId ?? null;
      const draftSelectedAgent = useTabUiStore
        .getState()
        .getSelectedAgent(DRAFT_TAB_ID);
      const draftSelectedModel = useTabUiStore
        .getState()
        .getSelectedModel(DRAFT_TAB_ID);
      try {
        const created = await createChatSession(
          draftProjectId ? { project_id: draftProjectId } : undefined,
        );
        const newChatId = created.chat_id;
        if (!newChatId)
          throw new Error("Chat session id missing in create response");

        justCreatedChatIdRef.current = newChatId;
        ensureTabContent(newChatId);
        if (draftSelectedAgent) {
          useTabUiStore.getState().setSelectedAgent(newChatId, draftSelectedAgent);
        }
        if (draftSelectedModel) {
          useTabUiStore.getState().setSelectedModel(newChatId, draftSelectedModel);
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
          return filtered.includes(newChatId)
            ? filtered
            : [...filtered, newChatId];
        });
        setCurrentChatIDState(newChatId);
        onCurrentChatCreated?.(newChatId, "new-tab");
      } catch (err) {
        console.error(
          "[AppShell] Failed to create chat session for file upload:",
          err,
        );
        pendingDraftFileUploadRef.current = null;
        setPendingNewChatId(null);
        setIsCreatingChatSession(false);
        creatingChatSessionRef.current = false;
      }
    },
    [
      createChatSession,
      ensureTabContent,
      getTabSessionSnapshot,
      removeTabUi,
      setTabSessionSnapshot,
      setChatHistory,
      setCanvasDocument,
      onCurrentChatCreated,
    ],
  );

  const sendMessage = isDraftTab
    ? handleFirstMessageOnDraftTab
    : activeWorkerActions?.sendMessage;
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
  const handleCreateNewChatTab = useCallback(
    (projectId?: string) => {
      if (creatingChatSessionRef.current) return;
      const nextProjectId = projectId ?? null;
      setIsChatPanelCollapsed(false);
      setActiveTemplateContext(null);
      sessionStorage.removeItem(`template_ctx_${DRAFT_TAB_ID}`);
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
    },
    [
      currentChatIDState,
      ensureTabContent,
      removeTabUi,
      setSessionProjectId,
      setTabSessionSnapshot,
    ],
  );

  const handleStartNewChatTab = () => {
    if (creatingChatSessionRef.current) return;
    // Clear globally persisted canvas state immediately so the UI doesn't
    // momentarily reuse the previous chat's journey/project state.
    clearCanvasSession();
    setStrategyFlowDocument(null);
    useStrategyFlowStore.getState().setDocumentFreeze(false);
    // Draft tab reuses a sentinel ID — reset mode before the tab is created.
    removeTabUi(DRAFT_TAB_ID);
    setActiveTemplateContext(null);
    sessionStorage.removeItem(`template_ctx_${DRAFT_TAB_ID}`);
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
      if (pendingDraftFileUploadRef.current) {
        // Queued file upload from draft tab: dispatch upload now that the session exists.
        const { files, content, resolvedModel, projectId, askMode } =
          pendingDraftFileUploadRef.current;
        pendingDraftFileUploadRef.current = null;
        creatingChatSessionRef.current = false;
        const actions = workerActionsByChatRef.current[pendingNewChatId];
        if (
          actions?.addFileUploadMessages &&
          actions?.startUploadStream &&
          actions?.processSSEMessage
        ) {
          actions.addFileUploadMessages(files, content || undefined, false);
          actions.startUploadStream();
          (async () => {
            try {
              const formData = new FormData();
              for (const f of files) formData.append("files", f);
              const params = new URLSearchParams();
              params.set("chat_id", pendingNewChatId);
              if (projectId) params.set("project_id", projectId);
              if (content) params.set("message", content);
              if (askMode) params.set("ask_mode", "true");
              params.set("model", resolvedModel);
              const url = `${API_BASE_URL}/v1/artifact/upload?${params.toString()}`;
              const res = await authFetch(url, {
                method: "POST",
                body: formData,
              });
              if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
              if (!res.body) return;
              const reader = res.body.getReader();
              const decoder = new TextDecoder();
              let buffer = "";
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() || "";
                for (const line of lines) {
                  if (!line.trim() || !line.startsWith("data: ")) continue;
                  if (line.trim() === "data: [DONE]") return;
                  try {
                    const data = JSON.parse(line.slice(6));
                    actions.processSSEMessage?.(data);
                  } catch {
                    // skip malformed SSE lines
                  }
                }
              }
            } catch (err) {
              console.error("[AppShell] Draft tab file upload failed:", err);
              actions.failUploadStream?.();
            } finally {
              actions.clearUploadStreaming?.();
            }
          })();
        }
      } else if (pendingDraftMessageRef.current) {
        // If there's a queued first-message from the draft tab, dispatch it now.
        const { content, model, options } = pendingDraftMessageRef.current;
        pendingDraftMessageRef.current = null;
        creatingChatSessionRef.current = false;
        workerActionsByChatRef.current[pendingNewChatId]?.sendMessage(
          content,
          model,
          options,
        );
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

  const mappedStatus = (rawStatus: string) => {
    return rawStatus === "pending_approval"
      ? "Pending Approval"
      : rawStatus === "pending_removal"
        ? "Pending Removal"
        : rawStatus === "rejected"
          ? "Rejected"
          : rawStatus === "disabled"
            ? "Disabled"
            : "Published";
  };

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const templateIdFromQuery = searchParams.get("templateId");
    if (status !== "ready" || !templateIdFromQuery) return;
    if (activeTemplateContext?.templateId === templateIdFromQuery) {
      return;
    }
    let cancelled = false;
    getJourneyTemplateDetails(templateIdFromQuery)
      .then((detail) => {
        if (cancelled) return;
        const rawStatus = String(detail.template_status ?? "")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, "_");

        const updated: TemplateContext = {
          chatSessionType: detail.chat_session_type,
          templateId: detail.template_id,
          templateName: detail.template_name ?? "",
          templateStatus: mappedStatus(rawStatus),
          creatorId: detail.creator_id ?? null,
          approverId: detail.approver_id ?? null,
          approverComments: detail.approver_comments ?? undefined,
          approvedJourneyVersionId: detail.approved_journey_version_id,
          creatorName: detail.creator_name ?? undefined,
          createdAt: detail.created_at ?? undefined,
          templateDescription: detail.template_description ?? undefined,
          visibility: detail.visibility ?? undefined,
          buyerPersona: Array.isArray(detail.buyer_persona)
            ? (
                detail.buyer_persona as Array<{
                  group?: unknown;
                  cxo_level?: unknown;
                  vp_level?: unknown;
                }>
              )
                .map((persona) => {
                  const group = String(persona.group ?? "").trim();
                  if (!group) return null;
                  const cxo_level = Array.isArray(persona.cxo_level)
                    ? persona.cxo_level.map((value) => String(value))
                    : [];
                  const vp_level = Array.isArray(persona.vp_level)
                    ? persona.vp_level.map((value) => String(value))
                    : [];
                  return { group, cxo_level, vp_level };
                })
                .filter(
                  (
                    value,
                  ): value is {
                    group: string;
                    cxo_level: string[];
                    vp_level: string[];
                  } => value !== null,
                )
            : undefined,
          role: detail.role ?? undefined,
          industry: detail.industry ?? undefined,
          tags: detail.tags ?? undefined,
          sourceType: detail.source_type ?? undefined,
          ticket_type: detail.ticket_type ?? undefined,
          tower: detail.tower ?? undefined,
          sub_type: detail.sub_type ?? undefined,
          tech_cluster: detail.tech_cluster ?? undefined,
          compliance: detail.compliance ?? undefined,
          environment: detail.environment ?? undefined,
          support_tier: detail.support_tier ?? undefined,
          criticality: detail.criticality ?? undefined,
          geography: detail.geography ?? undefined,
          autonomy_gate: detail.autonomy_gate ?? undefined,
        };
        setActiveTemplateContext(updated);
        persistTemplateContextForActiveChat(updated);
      })
      .catch(() => {
        // Non-fatal — keep existing context behavior.
      });

    return () => {
      cancelled = true;
    };
  }, [
    status,
    location.search,
    activeTemplateContext?.templateId,
    persistTemplateContextForActiveChat,
  ]);

  // Browser storage is only a tab-restoration aid. Once a template session is
  // loaded, its server-provided template id is authoritative and must replace
  // any stale context left by a previously opened template.
  useEffect(() => {
    const sessionTemplateId = session?.templateId;
    const urlChatId = getChatIdFromPlaygroundPath(location.pathname);
    if (status !== "ready" || !sessionTemplateId) return;
    if (!session?.chatType?.includes("template")) return;
    if (urlChatId && session.sessionId !== urlChatId) return;
    if (activeTemplateContext?.templateId === sessionTemplateId) return;

    let cancelled = false;
    getJourneyTemplateDetails(sessionTemplateId)
      .then((detail) => {
        if (cancelled) return;
        const rawStatus = String(detail.template_status ?? "")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, "_");
        const updated: TemplateContext = {
          chatSessionType: detail.chat_session_type,
          templateId: detail.template_id,
          templateName: detail.template_name ?? "",
          templateStatus: mappedStatus(rawStatus),
          creatorId: detail.creator_id ?? null,
          approverId: detail.approver_id ?? null,
          approverComments: detail.approver_comments ?? undefined,
          approvedJourneyVersionId: detail.approved_journey_version_id,
          creatorName: detail.creator_name ?? undefined,
          createdAt: detail.created_at ?? undefined,
          templateDescription: detail.template_description ?? undefined,
          visibility: detail.visibility ?? undefined,
          role: detail.role ?? undefined,
          industry: detail.industry ?? undefined,
          tags: detail.tags ?? undefined,
          sourceType: detail.source_type ?? undefined,
          ticket_type: detail.ticket_type ?? undefined,
          tower: detail.tower ?? undefined,
          sub_type: detail.sub_type ?? undefined,
          tech_cluster: detail.tech_cluster ?? undefined,
          compliance: detail.compliance ?? undefined,
          environment: detail.environment ?? undefined,
          support_tier: detail.support_tier ?? undefined,
          criticality: detail.criticality ?? undefined,
          geography: detail.geography ?? undefined,
          autonomy_gate: detail.autonomy_gate ?? undefined,
        };
        setActiveTemplateContext(updated);
        persistTemplateContextForActiveChat(updated);
      })
      .catch(() => {
        // Keep the current context if the details request is temporarily unavailable.
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeTemplateContext?.templateId,
    location.pathname,
    persistTemplateContextForActiveChat,
    session?.chatType,
    session?.sessionId,
    session?.templateId,
    status,
  ]);

  useEffect(() => {
    const templateId = session?.templateId;
    if (status !== "ready" || !templateId) return;
    if (!session?.chatType?.includes("template")) return;
    if (!activeTemplateContext?.templateId) return;
    if (activeTemplateContext.templateId !== templateId) return;

    const needsIdentityBackfill =
      !activeTemplateContext.creatorId || !activeTemplateContext.approverId;
    if (!needsIdentityBackfill) return;
    let cancelled = false;
    getJourneyTemplateDetails(templateId)
      .then((detail) => {
        if (cancelled) return;
        setActiveTemplateContext((prev) => {
          if (!prev || prev.templateId !== templateId) return prev;

          const updated: TemplateContext = {
            ...prev,
            creatorId: detail.creator_id ?? prev.creatorId ?? null,
            approverId: detail.approver_id ?? prev.approverId ?? null,
            creatorName: detail.creator_name ?? prev.creatorName,
          };

          persistTemplateContextForActiveChat(updated);
          return updated;
        });
      })
      .catch(() => {
        // Non-fatal — keep existing template context.
      });

    return () => {
      cancelled = true;
    };
  }, [
    status,
    session?.templateId,
    session?.chatType,
    activeTemplateContext?.templateId,
    activeTemplateContext?.creatorId,
    activeTemplateContext?.approverId,
    persistTemplateContextForActiveChat,
  ]);

  useEffect(() => {
    if (status !== "ready") return;
    if (!activeTemplateContext?.templateId) return;
    const templateIdFromUrl = new URLSearchParams(location.search).get(
      "templateId",
    );
    if (!session?.chatType?.includes("template") && !templateIdFromUrl) return;
    const templateFromState =
      (
        location.state as {
          templateDetailsFromApi?: JourneyTemplateDetailsResponse;
        } | null
      )?.templateDetailsFromApi ?? null;
    setCommentsState(templateFromState);
  }, [
    activeTemplateContext?.templateId,
    status,
    session?.chatType,
    location.search,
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
      return filtered.includes(DRAFT_TAB_ID)
        ? filtered
        : [...filtered, DRAFT_TAB_ID];
    });
    setCurrentChatIDState(DRAFT_TAB_ID);
    removeTabContent(chatId);
    removeTabUi(chatId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const effectiveActiveChatId =
    currentChatIDState === null
      ? undefined
      : (currentChatIDState ?? session?.sessionId);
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
    !isLoading &&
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
    canEmitFromCurrentTab ? (session?.journeyActiveVersionId ?? null) : null,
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

  // When project config is saved, send success message to chat with project context injected.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          message: string;
          ihMessage?: string;
          chatSessionId?: string;
        }>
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
      if (typeof apiMessage === "string" && apiMessage.trim() && sendMessage) {
        const targetChatId =
          detail?.chatSessionId ?? currentChatIDState ?? null;
        const selectedAgent = targetChatId
          ? useTabUiStore.getState().getSelectedAgent(targetChatId)
          : null;
        const isAskMode = selectedAgent === "Ask";
        sendMessage(apiMessage.trim(), undefined, {
          askMode: isAskMode,
          displayContent: displayMessage?.trim(),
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
    clearCachedWorkspaces();
    logout();
  };

  const handleSettings = () => {
    setIsUserMenuOpen(false);
    console.info("Navigate to settings");
  };

  const handleAboutReinvention = () => {
    setIsUserMenuOpen(false);
    const micrositeUrl = getConfig("VITE_MICROSITE_URL").trim();
    if (!micrositeUrl) {
      console.warn(
        "Missing VITE_MICROSITE_URL configuration for About Reinvention",
      );
      return;
    }
    window.open(micrositeUrl, "_blank", "noopener,noreferrer");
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
    : isCreatingPendingNewTab ||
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
  const rightPanelChatSessionId = isDraftTab
    ? DRAFT_TAB_ID
    : (effectiveActiveChatId ?? session?.sessionId);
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

  const templateVisibility = String(activeTemplateContext?.visibility ?? "")
    .trim()
    .toLowerCase();
  // A shared-preview shell may also contain normal chat tabs. Template context
  // restored during those tab transitions must not make those chats read-only.
  const appliesActiveTemplateRestrictions = !sharedTemplatePreview;
  const isActiveSessionTemplatePreview =
    appliesActiveTemplateRestrictions &&
    activeTemplateContext?.chatSessionType === "template-noedit" &&
    activeTemplateContext?.templateStatus !== "Published";

  const isDisabledPrivateTemplate =
    appliesActiveTemplateRestrictions &&
    activeTemplateContext?.templateStatus === "Disabled" &&
    (templateVisibility === "private" || templateVisibility === "");

  const isTemplateBarVisible =
    !sharedTemplatePreview &&
    !isDraftTab &&
    !tabIsVersionViewMode &&
    !tabIsVersionHistoryOpen &&
    activeTemplateContext?.templateId &&
    (activeTemplateContext?.chatSessionType === "template-noedit" ||
      activeTemplateContext?.isWorklistView === true) &&
    isJourneyTabActive &&
    (activeTemplateContext?.templateStatus !== "Published" ||
      activeTemplateContext?.isWorklistView === true);

  const isTaskViewTemplate =
    new URLSearchParams(location.search).get("viewTask") === "1";

  const shouldHideEnableInMyTemplatesView =
    activeTemplateContext?.templateStatus === "Disabled" &&
    activeTemplateContext?.chatSessionType === "template-noedit" &&
    !isTaskViewTemplate &&
    activeTemplateContext?.isWorklistView !== true;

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
        {templateActionToast && (
          <Toast
            title={templateActionToast.title}
            variant={templateActionToast.variant}
            position="bottom-left"
            onClose={() => setTemplateActionToast(null)}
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
              style={{
                display: "flex",
                flex: "1 1 auto",
                minWidth: 0,
                minHeight: 0,
                overflow: "hidden",
              }}
            >
              <div
                className="app-canvas-wrapper"
                style={{
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  flex: "1 1 auto",
                  minWidth: 0,
                }}
              >
                <Canvas
                  isLoading={isChatLoading}
                  error={error}
                  onRetry={retry}
                  onFullscreenToggle={handleFullscreenToggle}
                  canvasState={
                    canvasHasResolvedActiveSession ? session?.canvasState : null
                  }
                  sessionTitle={
                    canvasHasResolvedActiveSession
                      ? (session?.title ?? undefined)
                      : undefined
                  }
                  sessionJourneyId={
                    canvasHasResolvedActiveSession
                      ? session?.journeyId
                      : undefined
                  }
                  sessionProjectId={
                    canvasHasResolvedActiveSession
                      ? session?.projectId
                      : undefined
                  }
                  journeyActiveVersionId={
                    canvasHasResolvedActiveSession
                      ? (session?.journeyActiveVersionId ?? null)
                      : null
                  }
                  activeChatSessionId={canvasActiveChatSessionId}
                  allChatSessionIds={activeChatIDs}
                  activeStreams={activeStreams}
                  onRequestNewChatTabStart={handleStartNewChatTab}
                  onRequestNewChatTab={() => {
                    void handleCreateNewChatTab();
                  }}
                  onSelectChatTab={handleSelectChatTab}
                  onCloseChatTab={handleCloseChatTab}
                  journeyStatus={
                    canvasHasResolvedActiveSession
                      ? session?.journeyStatus
                      : undefined
                  }
                  onActiveTabChange={handleActiveTabChange}
                  isTemplatePreview={isActiveSessionTemplatePreview}
                  isTemplateReadOnly={
                    isDisabledPrivateTemplate ||
                    activeTemplateContext?.isWorklistView === true
                  }
                  templateName={activeTemplateContext?.templateName ?? ""}
                  templateStatus={activeTemplateContext?.templateStatus ?? ""}
                  templateId={activeTemplateContext?.templateId ?? ""}
                  isTemplateOpened={
                    activeTemplateContext?.chatSessionType || ""
                  }
                  worklistTemplateFlow={
                    activeTemplateContext?.isWorklistView
                      ? activeTemplateContext.reviewFlowJson
                      : null
                  }
                  sharedTemplatePreview={sharedTemplatePreview}
                  onSharedTemplatePreviewTabActiveChange={
                    setIsSharedTemplatePreviewTabActive
                  }
                  onViewComments={() => {
                    const templateIdToFetch = activeTemplateContext?.templateId;
                    if (templateIdToFetch) {
                      getJourneyTemplateDetails(templateIdToFetch)
                        .then((details) => {
                          setCommentsState(details);
                          setCommentsDialogTemplate(true);
                        })
                        .catch((err) => {
                          console.error(
                            "[AppShell] Failed to fetch template details for comments:",
                            err,
                          );
                          setCommentsDialogTemplate(true);
                        });
                    }
                  }}
                />
                {isTemplateBarVisible && (
                  <TemplateStatusBar
                    context={activeTemplateContext}
                    currentUserId={user?.id ?? null}
                    activeVersionLabel={
                      activeVersionSeq != null
                        ? `V${activeVersionSeq}`
                        : (session?.journeyActiveVersionLabel ?? null)
                    }
                    onDiscard={
                      activeTemplateContext.isWorklistView !== true &&
                      activeTemplateContext.templateStatus ===
                        "Pending Approval"
                        ? handleDiscard
                        : undefined
                    }
                    onApproveTemplate={handleTemplateApprove}
                    onRejectTemplate={handleTemplateReject}
                    onApproveRemoval={handleApproveRemoval}
                    onRejectRemoval={handleRejectRemoval}
                    onViewDetails={() => {
                      const openDetails = (context: TemplateContext) =>
                        window.dispatchEvent(
                          new CustomEvent("open-template-details-dialog", {
                            detail: context,
                          }),
                        );

                      // The persisted chat context can predate the template
                      // metadata. Fetch on click so View Details always shows
                      // the same tags/business context as the template list.
                      void getJourneyTemplateDetails(
                        activeTemplateContext.templateId!,
                      )
                        .then((detail) =>
                          openDetails({
                            ...activeTemplateContext,
                            templateName:
                              detail.template_name ??
                              activeTemplateContext.templateName,
                            templateDescription:
                              detail.template_description ??
                              activeTemplateContext.templateDescription,
                            visibility:
                              detail.visibility ??
                              activeTemplateContext.visibility,
                            createdAt:
                              detail.created_at ??
                              activeTemplateContext.createdAt,
                            tags: detail.tags ?? activeTemplateContext.tags,
                            ticket_type:
                              detail.ticket_type ??
                              activeTemplateContext.ticket_type,
                            tower: detail.tower ?? activeTemplateContext.tower,
                            sub_type:
                              detail.sub_type ?? activeTemplateContext.sub_type,
                            tech_cluster:
                              detail.tech_cluster ??
                              activeTemplateContext.tech_cluster,
                            compliance:
                              detail.compliance ??
                              activeTemplateContext.compliance,
                            environment:
                              detail.environment ??
                              activeTemplateContext.environment,
                            support_tier:
                              detail.support_tier ??
                              activeTemplateContext.support_tier,
                            criticality:
                              detail.criticality ??
                              activeTemplateContext.criticality,
                            geography:
                              detail.geography ??
                              activeTemplateContext.geography,
                            autonomy_gate:
                              detail.autonomy_gate ??
                              activeTemplateContext.autonomy_gate,
                          }),
                        )
                        .catch(() => openDetails(activeTemplateContext));
                    }}
                    onEditTemplateClick={() => {
                      // setEnableActionsOnEditTemplate(true)
                      setActiveTemplateContext((prev) =>
                        prev
                          ? {
                              ...prev,
                              chatSessionType: "template",
                            }
                          : null,
                      );
                      useTabContentStore
                        .getState()
                        .setSessionSnapshot(currentChatIDState ?? "", {
                          chatType: "template",
                        });
                    }}
                    onEnableTemplate={
                      shouldHideEnableInMyTemplatesView
                        ? undefined
                        : handleEnableTemplate
                    }
                    onWithdrawRemoval={
                      activeTemplateContext.templateStatus === "Pending Removal" ||
                      (activeTemplateContext.templateStatus === "Pending Approval" &&
                        (Boolean(activeTemplateContext.approverComments) ||
                          Boolean(activeTemplateContext.approvedJourneyVersionId)))
                        ? () => setWithdrawDialogTemplate(true)
                        : undefined
                    }
                    commentsDisabled={false}
                    onViewComments={() => {
                      const templateIdToFetch = activeTemplateContext?.templateId;
                      if (templateIdToFetch) {
                        getJourneyTemplateDetails(templateIdToFetch)
                          .then((details) => {
                            setCommentsState(details);
                            setCommentsDialogTemplate(true);
                          })
                          .catch((err) => {
                            console.error("[AppShell] Failed to fetch template details for comments:", err);
                            setCommentsDialogTemplate(true);
                          });
                      }
                    }}
                  />
                )}
                {isSharedTemplatePreviewTabActive && sharedTemplatePreview && (
                  <TemplateStatusBar
                    context={sharedTemplatePreview.templateContext}
                    currentUserId={user?.id ?? null}
                    onViewDetails={() =>
                      window.dispatchEvent(
                        new CustomEvent("open-template-details-dialog", {
                          detail: sharedTemplatePreview.templateContext,
                        }),
                      )
                    }
                  />
                )}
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
                        messages: isSharedTemplatePreviewTabActive
                          ? []
                          : messagesToRender,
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
                        onFirstFileUpload: isDraftTab
                          ? handleFirstFileUploadOnDraftTab
                          : undefined,
                        startTextStreamOnly,
                        onStartUploadStream: startUploadStream,
                        processSSEMessage,
                        clearUploadStreaming,
                        onFailUploadStream: failUploadStream,
                        onAppendPPTArtifact: appendPPTArtifactMessage,
                        onAddUserMessageOnly: addUserMessageOnly,
                        onAddAssistantMessageOnly: addAssistantMessageOnly,
                        initialAgent: isDraftTab ? "Agent" : historyAgentValue,
                        initialModel: isDraftTab ? "auto" : historyModelValue,
                        isReadOnly: isSharedTemplatePreviewTabActive
                          ? true
                          : isDraftTab
                            ? false
                            : isReadOnly ||
                              (appliesActiveTemplateRestrictions &&
                                activeTemplateContext?.templateStatus ===
                                  "Pending Removal") ||
                              isDisabledPrivateTemplate ||
                              activeTemplateContext?.isWorklistView === true,
                        previewEmptyState: isSharedTemplatePreviewTabActive ? (
                          <div className="flex h-full flex-col items-center justify-center px-8 text-center">
                            <p className="text-sm font-medium text-text-primary">
                              This template is view-only
                            </p>
                            <p className="mt-2 text-sm text-text-secondary">
                              Chat is available only to the template creator.
                            </p>
                          </div>
                        ) : undefined,
                        initialBoundaryMessageId: isDraftTab
                          ? undefined
                          : session?.boundaryMessageId,
                        isTemplateNoEdit:
                          isSharedTemplatePreviewTabActive ||
                          isDisabledPrivateTemplate ||
                          isActiveSessionTemplatePreview,
                        isTemplateReadOnly:
                          activeTemplateContext?.chatSessionType ===
                            "template-noedit" || false,
                        isTemplateChat: Boolean(activeTemplateContext?.templateId),
                        approvedVersionId: activeTemplateContext?.approvedJourneyVersionId ?? undefined,
                        templateStatus: activeTemplateContext?.templateStatus,
                        journeyActiveVersionId: isDraftTab
                          ? undefined
                          : session?.journeyActiveVersionId,
                        journeyActiveVersionLabel: isDraftTab
                          ? undefined
                          : session?.journeyActiveVersionLabel,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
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
      <TemplateRemovalDialog
        isOpen={removalDialogOpen}
        templateName={activeTemplateContext?.templateName}
        mode={removalDialogMode}
        isSubmitting={isSubmittingRemoval}
        reasonRequired={removalDialogMode === "reject"}
        onCancel={() => setRemovalDialogOpen(false)}
        onConfirm={handleRemovalDialogConfirm}
      />
      <TemplateRemovalDialog
        isOpen={approvalDialogOpen}
        templateName={activeTemplateContext?.templateName}
        mode={approvalDialogMode}
        isSubmitting={isSubmittingApproval}
        title={
          approvalDialogMode === "approve"
            ? "Template Approval"
            : "Template Rejection"
        }
        reasonRequired={approvalDialogMode === "reject"}
        onCancel={() => setApprovalDialogOpen(false)}
        onConfirm={handleApprovalDialogConfirm}
      />
      {withdrawDialogTemplate && (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6 sm:px-6">
          <div
            className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]"
            onClick={isWithdrawing ? undefined : closeWithdrawDialog}
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-[1201] w-full max-w-[25.5rem] rounded-[0.75rem] bg-bg-white px-5 pb-5 pt-4 shadow-[0_16px_40px_rgba(15,23,42,0.16)] sm:px-6 sm:pb-6 sm:pt-5"
          >
            <button
              type="button"
              aria-label="Close withdraw confirmation"
              className="absolute right-3 top-3 flex size-[1.75rem] items-center justify-center rounded-full border border-border-default bg-bg-white text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-60 sm:right-4 sm:top-4 sm:size-[2rem]"
              onClick={closeWithdrawDialog}
              disabled={isWithdrawing}
            >
              <span className="text-[1.125rem] leading-none sm:text-[1.25rem]">
                ×
              </span>
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="mt-6 flex size-[2.25rem] items-center justify-center rounded-full text-text-primary sm:mt-7 sm:size-[2.5rem]">
                <svg
                  viewBox="0 0 32 32"
                  width="32"
                  height="32"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle
                    cx="16"
                    cy="16"
                    r="14"
                    stroke="#FF6B6B"
                    strokeWidth="2"
                  />
                  <path
                    d="M16 10v8M16 22h0.01"
                    stroke="#FF6B6B"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <h2 className="text-[0.9375rem] font-semibold leading-[1.3] tracking-[-0.02em] text-text-primary sm:text-[1rem]">
                Withdraw Request!
              </h2>

              <p className="mt-2 max-w-[23rem] text-[0.75rem] font-normal leading-[1.45] text-text-secondary sm:mt-1 sm:max-w-[23rem] sm:text-[0.75rem]">
                Withdrawing the request will remove it from the approval queue.
              </p>

              <div className="mt-5 flex w-full max-w-[14.5rem] flex-col gap-2.5 sm:mt-6 sm:max-w-[15.5rem] sm:flex-row sm:justify-center sm:gap-3">
                <button
                  type="button"
                  className="inline-flex h-[2rem] flex-1 items-center justify-center rounded-[0.5rem] border border-text-primary bg-bg-white px-4 text-[0.75rem] font-semibold text-text-primary transition-colors hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-60 sm:h-[2rem] sm:text-[0.75rem]"
                  onClick={closeWithdrawDialog}
                  disabled={isWithdrawing}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="inline-flex h-[2rem] flex-1 items-center justify-center whitespace-nowrap rounded-[0.5rem] bg-accent-teal px-4 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-teal-hover disabled:cursor-not-allowed disabled:opacity-60 sm:h-[2rem] sm:text-[0.75rem]"
                  onClick={handlePendingRemoval}
                  disabled={isWithdrawing}
                >
                  {isWithdrawing ? "Withdrawing..." : "Withdraw Request"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {commentsDialogTemplate && (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center px-4 py-6 sm:px-6">
          <div
            className="absolute inset-0 bg-[#525252]/35 backdrop-blur-[2px]"
            onClick={() => setCommentsDialogTemplate(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-[1201] w-full max-w-[36rem] rounded-[0.75rem] bg-bg-white px-6 pb-6 pt-5 shadow-[0_16px_40px_rgba(15,23,42,0.16)]"
          >
            <div className="flex items-center justify-between border-b border-border-default pb-4">
              <h2 className="text-[1.125rem] font-semibold leading-[1.3] text-text-primary">
                View Comments
              </h2>
              <button
                type="button"
                aria-label="Close comments dialog"
                className="flex size-[1.75rem] items-center justify-center text-text-secondary transition-colors hover:text-text-primary"
                onClick={() => setCommentsDialogTemplate(false)}
              >
                <span className="text-[1.25rem] leading-none">x</span>
              </button>
            </div>

            <div className="mt-5">
              <div className="flex gap-3">
                <div className="flex size-[2.25rem] shrink-0 items-center justify-center rounded-full bg-[#C75EFF] text-[0.875rem] font-semibold text-white">
                  {(commentsState?.approver_name?.[0] || "A").toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[0.9375rem] text-text-primary">
                    {commentsState?.approver_name || "Admin"}
                  </p>
                  <p className="mt-2 text-[0.875rem] leading-[1.5] text-text-primary break-words">
                    <span className="font-semibold">Reason:</span>{" "}
                    {commentsState?.approver_comments}
                  </p>
                  <p className="mt-1 text-[0.875rem] text-text-primary">
                    <span className="font-semibold">Request Type:</span>{" "}
                    Approval Template
                  </p>
                  <div className="mt-3 flex items-center gap-2 text-[0.8125rem] text-text-secondary">
                    <span>
                      {mappedStatus(
                        commentsState?.template_status || "rejected",
                      )}
                    </span>
                    <span>•</span>
                    <span>{commentsState?.visibility || "Public"}</span>
                    <span>•</span>
                    <span>
                      {commentsState?.created_at
                        ? new Date(commentsState.created_at).toLocaleDateString(
                            "en-US",
                            {
                              month: "short",
                              day: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )
                        : ""}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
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
  sharedTemplatePreview?: {
    templateId: string;
    templateName: string;
    document: StrategyFlowDocumentV3;
    templateContext: TemplateContext;
  };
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
  sharedTemplatePreview,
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
          sharedTemplatePreview={sharedTemplatePreview}
        />
      </StepProgressEffects>
    </StrategyFlowChannelEffects>
  );
};

export default AppShell;
