import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";

import {
  useGetArchivedChatSessionById,
  useGetArchivedChatSessionHistory,
  useGetChatSessionById,
  useGetChatSessionHistory,
  useGetJourneyById,
  getDraftFromTemplateUrl,
} from "../api/session-api";
import type { CollabStepAccessFromApi } from "../api/session-api";
import {
  createMetadataDetector,
  processStreamChunk,
  resetMetadataDetector,
  type MetadataDetectionState,
} from "../llm-form-engine/streamMetadataDetector";
import type { FormMetadata } from "../llm-form-engine/types";
import { useCanvasSessionStore } from "../stores/canvasSessionStore";
import { useConversationTitleStore } from "../stores/conversationTitleStore";
import { useRightPanelStore } from "../stores/rightPanelStore";
import { useStepProgressStore } from "../stores/stepProgressStore";
import { useStrategyFlowStore } from "../stores/strategyFlowStore";
import { useChatSessionRuntimeStore } from "../stores/useChatSessionRuntimeStore";
import { useTabContentStore } from "../stores/useTabContentStore";
import { debounce } from "../utils/debounce";
import { parseLinkContent } from "../utils/parseLinkContent";
import { storeActiveSession, storeSessionData } from "../utils/sessionStorage";
import { processStreamedJSON } from "../utils/streamDecoder";

import { normalizeDurationSeconds } from "./duration";
import {
  ensureChunkFormattingForMarkdown,
  extractConversationTitleValues,
  buildHitlSubmissionMap,
  extractFlowNameFromHistory,
  extractMarkdownTitle,
  extractSnapBackSelectionsFromHistory,
  getConversationTitleFromSessionMessages,
  getLatestHistoryAgentValue,
  getLatestHistoryModelValue,
  historyApiMessageToChatMessages,
  isProjectInitHiddenOnlyMessage,
  stripConversationTitleFields,
} from "./sessionHelpers";
import { handleCanvasPayload } from "../mcp/utils/canvasOrchestrator";
import { classifyMcpUiKind } from "../mcp/utils/mcpUiKindClassifier";
import {
  runInitializeSession,
  runResumeSession,
  type SessionInitResumeContext,
} from "./sessionInitResume";
import { journeyIdFromLocationState, type SessionLocationState } from "./sessionRouteParams";
import {
  type SessionSSECompleteContext,
  type SessionStreamingContext,
} from "./sessionStreaming";
import {
  createSessionUploadActions,
  type SessionUploadContext,
} from "./sessionUpload";
import type { LinkItem } from "./sessionTypes";
import { useSSE, type SSEMessage } from "./useSSE";


/**
 * Session state types
 */
export interface SessionData {
  sessionId: string;
  journeyId?: string;
  projectId?: string;
  /** Chat session type (e.g. collab-chat) from chat session APIs. */
  chatType?: string | null;
  /** Per-step collaboration access for collab chats. */
  collab?: CollabStepAccessFromApi[] | null;
  /** Conversation title (e.g. from API or derived from messages) */
  title?: string | null;
  /** Journey status: journey_started, journey_completed, etc. */
  journeyStatus?: string;
  /** Template ID if this chat's backing journey belongs to a journey template. */
  templateId?: string | null;
  messages: ChatMessage[];
  canvasState?: unknown;
  metadata?: Record<string, unknown>;
  /** DB UUID of the chat-history context boundary message, if one has been set. */
  boundaryMessageId?: string | null;
  /** Server-side active_version_id from the Journey entity, set during session resume (Phase 11). */
  journeyActiveVersionId?: string | null;
  /** Cached label for the active journey version (from Journey.active_version_label). */
  journeyActiveVersionLabel?: string | null;
}

export interface StepItem {
  "Step No.": string;
  "Step Name": string;
  Description: string;
  "Pre-Requisite": string | null;
}

export type MessagePart =
  | { type: "text"; value: string }
  | { type: "metadata"; value: FormMetadata }
  | { type: "link"; value: LinkItem[] };

/** File upload item for user messages (file-only flow and history document type) */
export interface FileUploadItem {
  fileName: string;
  uploading: boolean;
  objectPath?: string;
  /** When set (e.g. from history type=document), show download button using this URL */
  downloadUrl?: string;
  /** History document from MinIO: bucket name for presigned-url API */
  minioBucketName?: string;
  /** History document from MinIO: document path for presigned-url API */
  documentPath?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string; // Kept for backward compatibility, but parts is the source of truth
  parts?: MessagePart[]; // Sequential parts preserving stream order (text + metadata)
  fileUploads?: FileUploadItem[]; // File upload bubbles (file-only flow)
  /** Artifact message (PPT): direct tool invocation result */
  /** MCP UI message: dynamic form UI from stringified JSON content */
  type?: "artifact" | "MCP_UI";
  artifactType?: string;
  url?: string;
  fileName?: string;
  /** For PPT artifact messages from history: MinIO bucket name for on-demand presigned URL */
  minioBucketName?: string;
  /** For PPT artifact messages from history: document path in bucket for on-demand presigned URL */
  documentPath?: string;
  timestamp: Date;
  /** Elapsed assistant response duration in seconds (derived from API `time_taken_ms`). */
  timeTakenSeconds?: number;
  isStreaming?: boolean; // Indicates if message is currently being streamed
  preMetadataText?: string; // DEPRECATED: Use parts instead
  postMetadataText?: string; // DEPRECATED: Use parts instead
  structuredData?: {
    steps?: StepItem[];
    strategyFlow?: unknown;
    journeyEvent?: unknown;
  }; // Parsed JSON structure (e.g., steps array)
  isFinal?: boolean; // Indicates if message is complete (streaming finished, no pending metadata)
  metadataSubmitted?: boolean; // Indicates if metadata form has been submitted
  hasMetadata?: boolean; // Indicates if message contains metadata forms
  submittedInputs?: Record<string, unknown>;
  /** True when user message created from Home initial flow (text+files); skip duplicate add in ChatPanel */
  isInitialCombined?: boolean;
  /** Accumulated reasoning/thinking thread from system_generated events during streaming */
  reasoningThread?: Array<{
    id?: string;
    subject: string;
    content: string;
    kind?: "journey_source";
    mode?: string;
    model?: string;
    links?: LinkItem[];
    eventSource?: string;
  }>;
  /** Canvas data attached to this message — present when message triggered a canvas update */
  canvasData?: {
    kind: "ask" | "journey";
    title: string;
    markdown?: string;
    journeyId?: string;
  };
  /** True when this message belongs to a version draft (not yet committed). */
  isDraft?: boolean;
  /** Version tag associated with this message, if any. */
  versionTag?: string;
}

export interface SendMessageOptions {
  shareProjectContext?: boolean;
  askMode?: boolean | null;
  versionId?: string | null;
  overrideUrl?: string;
  overrideBody?: Record<string, unknown>;
  /** Override the text shown in the chat bubble (API still receives the `content` argument). */
  displayContent?: string;
  /** Text to check against guardrails instead of the full message.
   * "" = system-generated message, skip guardrails. undefined/absent = check full message. */
  guardrails_message?: string;
}

interface UseSessionOptions {
  activeChatId?: string;
  isPrimary?: boolean;
}

export type SessionStatus = "idle" | "loading" | "ready" | "error";

interface UseSessionReturn {
  session: SessionData | null;
  status: SessionStatus;
  error: Error | null;
  isLoading: boolean;
  initializeSession: (journeyId?: string, projectId?: string) => Promise<void>;
  resumeSession: (sessionId: string) => Promise<void>;
  retry: () => Promise<void>;
  sendMessage: (
    content: string,
    model?: string,
    options?: SendMessageOptions,
  ) => Promise<void>;
  isStreaming: boolean;
  activeStreams: number;
  handleMetadataSubmit: (messageId: string) => void;
  addFileUploadMessages: (
    files: File[],
    content?: string,
    isInitialCombined?: boolean,
  ) => void;
  startTextStreamOnly: (
    content: string,
    onStreamComplete?: () => void,
    options?: SendMessageOptions,
  ) => void;
  startUploadStream: () => void;
  processSSEMessage: (event: SSEMessage) => void;
  clearUploadStreaming: () => void;
  discardUploadStreamingBubble: () => void;
  failUploadStream: (overrideContent?: string) => void;
  appendPPTArtifactMessage: (presignedUrl: string, key?: string) => void;
  /** Add a user message to chat without calling stream (e.g. for Generate PPT Yes flow) */
  addUserMessageOnly: (content: string) => void;
  /** Add an assistant message to chat without calling stream (e.g. system/agent notifications) */
  addAssistantMessageOnly: (content: string) => void;
  /** Update the session's journeyId (e.g. when journey event is received from stream) */
  setSessionJourneyId: (journeyId: string) => void;
}

/**
 * Hook for managing chat sessions
 * Handles initialization, resumption, and state management
 */
export const useSession = (
  activeChatIdOrOptions?: string | UseSessionOptions,
): UseSessionReturn => {
  const activeChatId =
    typeof activeChatIdOrOptions === "string"
      ? activeChatIdOrOptions
      : activeChatIdOrOptions?.activeChatId;
  const isPrimarySession =
    typeof activeChatIdOrOptions === "string"
      ? true
      : (activeChatIdOrOptions?.isPrimary ?? true);
  const params = useParams<{
    sessionId?: string;
    journeyId?: string;
    projectId?: string;
    chatSessionId?: string;
  }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const getChatSessionById = useGetChatSessionById();
  const getArchivedChatSessionById = useGetArchivedChatSessionById();
  const getChatSessionHistory = useGetChatSessionHistory();
  const getArchivedChatSessionHistory = useGetArchivedChatSessionHistory();
  const [session, setSession] = useState<SessionData | null>(null);
  const [status, setStatus] = useState<SessionStatus>("idle");
  const [error, setError] = useState<Error | null>(null);
  const [isUploadStreaming, setIsUploadStreaming] = useState(false);
  const [activeStreams, setActiveStreams] = useState(0);
  const ensureChatRuntime = useChatSessionRuntimeStore((s) => s.ensureRuntime);
  const runtimeByChatId = useChatSessionRuntimeStore((s) => s.runtimeByChatId);
  const setChatRuntimeActiveStreams = useChatSessionRuntimeStore(
    (s) => s.setActiveStreams,
  );
  const setChatRuntimeUploadStreaming = useChatSessionRuntimeStore(
    (s) => s.setUploadStreaming,
  );
  const setChatRuntimeControllerOwner = useChatSessionRuntimeStore(
    (s) => s.setStreamControllerOwner,
  );
  const clearChatRuntimeIfOwner = useChatSessionRuntimeStore(
    (s) => s.clearRuntimeIfOwner,
  );

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const abortControllerRef = useRef<AbortController | null>(null);
  const previousLocationRef = useRef<string>("");
  const lastLoadedSessionIdRef = useRef<string | null>(null);
  /** Prevents duplicate resume API calls (e.g. from Strict Mode or effect re-runs) */
  const resumeInProgressRef = useRef<string | null>(null);
  const sessionRef = useRef<SessionData | null>(null);
  const statusRef = useRef<SessionStatus>("idle");
  const lastErrorStatusRef = useRef<number | null>(null);
  const streamingMessageIdRef = useRef<string | null>(null);
  /** Ref for upload module to call current processSSEMessage (avoids recreating upload actions when handleSSEMessage changes) */
  const processSSEMessageRef = useRef<(event: SSEMessage) => void>(() => {});
  const initialMessageTriggeredRef = useRef(false);
  const initialFilesTriggeredRef = useRef(false);
  const lastTriggeredSessionIdRef = useRef<string | null>(null);
  /** Deferred file upload: store files from route state, consumed only after session exists */
  const initialFilesRef = useRef<File[] | null>(null);
  /** When true, handleSSEComplete dispatches 'initial-stream-complete' for combined (text+files) bootstrap */
  const shouldDispatchInitialStreamCompleteRef = useRef(false);
  /** Optional callback when text stream (from startTextStreamOnly) completes — for ChatPanel combined flow */
  const pendingTextStreamCompleteCallbackRef = useRef<(() => void) | null>(
    null,
  );
  const streamingBufferRef = useRef<string>(""); // Accumulate streamed content (for backward compatibility)
  const streamingContentRef = useRef<string>(""); // Track progressive content for reliable appending
  const streamingPartsRef = useRef<MessagePart[]>([]); // Sequential parts preserving stream order
  const persistSessionDebouncedRef = useRef<ReturnType<typeof debounce> | null>(
    null,
  );
  const typingQueueRef = useRef<string[]>([]);
  const isTypingRef = useRef(false);
  const metadataDetectorRef = useRef<MetadataDetectionState | null>(null); // Metadata detection state
  const isInsideJsonBlockRef = useRef<boolean>(false); // Whether currently inside ```json code block
  const streamTimeTakenSecondsRef = useRef<number | undefined>(undefined);
  const streamEndedRef = useRef<boolean>(false); // True once the thinking phase ends (onComplete ran, e.g. after system_generated); keeps thinking loader hidden
  /** Prevents double-run of handleSSEComplete; cleared only after typing queue drains and finalizeStream runs */
  const streamCompletionInProgressRef = useRef<boolean>(false);
  /** Track if this is the first stream for the session - accumulate all chunks before rendering */
  const isFirstStreamRef = useRef<boolean>(true);
  /** Accumulate all chunks for the first stream */
  const firstStreamChunksRef = useRef<string[]>([]);
  const workerInstanceIdRef = useRef<string>(
    `worker-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );
  const lastHandledStopRequestRef = useRef<number>(0);
  /** Tracks the most recent assistant message id — survives after streamingMessageIdRef is cleared, used for journey_created canvasData attachment */
  const lastAssistantMessageIdRef = useRef<string | null>(null);
  /** Tracks the chat-panel bubble currently consuming `/v1/journeys/execute/step`
   *  content events. The Run-button path doesn't share state with the Ask-AI
   *  streaming refs, so it gets its own dedicated ref to avoid clobbering an
   *  in-flight Ask-AI stream that may still be active. */
  const executeStreamMessageIdRef = useRef<string | null>(null);
  /** Refs for resume/init so main effect does not depend on them (avoids cleanup aborting history fetch) */
  const resumeSessionRef = useRef<(id: string) => Promise<void>>(() =>
    Promise.resolve(),
  );
  const initializeSessionRef = useRef<() => Promise<void>>(() =>
    Promise.resolve(),
  );
  /** Current route/session (updated each render) so effect cleanup only cancels when user navigated away */
  const currentSessionIdRef = useRef<string | undefined>(undefined);

  // Extract route params (playground can be keyed by projectId or chatSessionId)
  const locationState = location.state as SessionLocationState | null;
  const journeyId =
    params.journeyId ||
    searchParams.get("journeyId") ||
    journeyIdFromLocationState(locationState) ||
    undefined;
  const projectId =
    params.projectId ||
    locationState?.projectId ||
    locationState?.project_id ||
    searchParams.get("projectId") ||
    undefined;
  const currentLocationKeyRef = useRef<string>("");

  // const { sessionId, journeyId, projectId, initialMessage, initialFiles, locationState } =
  //   getSessionRouteParams(location, params, searchParams);
  const sessionId =
    activeChatId ||
    params.chatSessionId ||
    locationState?.sessionId ||
    params.sessionId ||
    searchParams.get("sessionId") ||
    undefined;
  const initialMessage =
    locationState?.initialMessage ||
    searchParams.get("initialMessage") ||
    undefined;
  const initialFiles = locationState?.initialFiles;
  const chatInitiator = locationState?.chatInitiator;
  const initialModel = locationState?.model;
  const initialAskMode = locationState?.askMode;
  const shouldUseArchivedSessionApis = locationState?.isReadOnly === true;

  const getChatSessionByIdForCurrentContext = useCallback(
    async (chatId: string) => {
      return shouldUseArchivedSessionApis
        ? getArchivedChatSessionById(chatId)
        : getChatSessionById(chatId);
    },
    [
      getArchivedChatSessionById,
      getChatSessionById,
      shouldUseArchivedSessionApis,
    ],
  );

  const getChatSessionHistoryForCurrentContext = useCallback(
    async (chatId: string) => {
      return shouldUseArchivedSessionApis
        ? getArchivedChatSessionHistory(chatId)
        : getChatSessionHistory(chatId);
    },
    [
      getArchivedChatSessionHistory,
      getChatSessionHistory,
      shouldUseArchivedSessionApis,
    ],
  );

  // Populate initialFilesRef once when coming from Home with files (before session ready)
  // Prevents upload from running before chatSessionId exists; consumed only after session ready
  if (
    initialFiles?.length &&
    initialFilesRef.current === null &&
    !initialFilesTriggeredRef.current
  ) {
    initialFilesRef.current = initialFiles;
  }

  // Keep refs in sync so callbacks can read latest without being in dependency arrays (avoids effect loops)
  sessionRef.current = session;
  statusRef.current = status;
  currentSessionIdRef.current = sessionId;
  currentLocationKeyRef.current = location.pathname + location.search;

  // Network status monitoring
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);

    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);

      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Inject HITL MCP UI messages into the chat when the execute-steps stream fires them
  useEffect(() => {
    const handleHitlMcpMessage = (e: Event) => {
      const content = (e as CustomEvent<{ content: string }>).detail?.content;
      if (!content) return;
      const trimmedContent = content.trim();
      const mcpMessage: ChatMessage = {
        id: `hitl-mcp-${Date.now()}`,
        role: "assistant",
        type: "MCP_UI",
        content: trimmedContent,
        timestamp: new Date(),
        isStreaming: false,
        isFinal: true,
      };
      setSession((prev) => {
        if (!prev) return prev;
        // Deduplicate: the same mcp-ui event can arrive via both the SSE replay
        // buffer and the chat history load. Skip if an identical MCP_UI message
        // is already present in the session.
        const isDuplicate = prev.messages.some(
          (m) => m.type === "MCP_UI" && m.content === trimmedContent,
        );
        if (isDuplicate) return prev;
        const updated = { ...prev, messages: [...prev.messages, mcpMessage] };
        storeSessionData(updated.sessionId, updated);
        return updated;
      });
    };
    window.addEventListener("hitl-mcp-message", handleHitlMcpMessage);
    return () => {
      window.removeEventListener("hitl-mcp-message", handleHitlMcpMessage);
    };
  }, []);

  // Inject `/v1/journeys/execute/step` content events into the chat panel.
  // The Run-button path (HierarchicalJourneyFlowView -> consumeExecuteStepsSse)
  // dispatches one `journey-execute-content` per `{type:"content"}` SSE
  // chunk and a single `journey-execute-stream-end` when the stream
  // terminates. We coalesce all chunks of one run into a single assistant
  // bubble so the panel reads naturally instead of flooding with one bubble
  // per chunk.
  useEffect(() => {
    const handleExecuteContent = (e: Event) => {
      const content = (e as CustomEvent<{ content: string }>).detail?.content;
      if (!content) return;

      setSession((prev) => {
        if (!prev) return prev;

        // First chunk in this run — open a new streaming assistant bubble.
        if (!executeStreamMessageIdRef.current) {
          const messageId = `journey-execute-${Date.now()}`;
          executeStreamMessageIdRef.current = messageId;
          const message: ChatMessage = {
            id: messageId,
            role: "assistant",
            content,
            timestamp: new Date(),
            isStreaming: true,
          };
          const updated = { ...prev, messages: [...prev.messages, message] };
          storeSessionData(updated.sessionId, updated);
          return updated;
        }

        // Subsequent chunk — append to the existing bubble.
        const targetId = executeStreamMessageIdRef.current;
        const updated = {
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === targetId ? { ...m, content: m.content + content } : m,
          ),
        };
        storeSessionData(updated.sessionId, updated);
        return updated;
      });
    };

    const handleExecuteStreamEnd = () => {
      const targetId = executeStreamMessageIdRef.current;
      if (!targetId) return;
      executeStreamMessageIdRef.current = null;
      setSession((prev) => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === targetId
              ? { ...m, isStreaming: false, isFinal: true }
              : m,
          ),
        };
        storeSessionData(updated.sessionId, updated);
        return updated;
      });
    };

    window.addEventListener("journey-execute-content", handleExecuteContent);
    window.addEventListener(
      "journey-execute-stream-end",
      handleExecuteStreamEnd,
    );
    return () => {
      window.removeEventListener(
        "journey-execute-content",
        handleExecuteContent,
      );
      window.removeEventListener(
        "journey-execute-stream-end",
        handleExecuteStreamEnd,
      );
    };
  }, []);

  // Cancel in-flight requests
  const cancelRequest = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  // Initialize new session (legacy path - kept for reference)
  const initializeSessionLegacy = useCallback(
    async (journeyIdParam?: string, projectIdParam?: string) => {
      cancelRequest();
      setStatus("loading");
      setError(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        // Check network status
        if (!isOnline) {
          throw new Error(
            "Network is offline. Please check your internet connection.",
          );
        }

        // TODO: Replace with actual API call
        // const response = await fetch('/api/chat/sessions', {
        //   method: 'POST',
        //   headers: { 'Content-Type': 'application/json' },
        //   body: JSON.stringify({ journeyId: journeyIdParam || journeyId, projectId: projectIdParam || projectId }),
        //   signal: controller.signal,
        // });
        //
        // if (!response.ok) {
        //   // Handle 401/403 - redirect to login
        //   if (response.status === 401 || response.status === 403) {
        //     navigate('/login', { replace: true });
        //     return;
        //   }
        //   // Handle 500 - store status for auto-retry
        //   if (response.status === 500) {
        //     lastErrorStatusRef.current = 500;
        //     throw new Error(`Server error (${response.status}). Retrying...`);
        //   }
        //   throw new Error(`HTTP error ${response.status}`);
        // }
        // const data = await response.json();

        // Simulated API response

        await new Promise((resolve) => setTimeout(resolve, 1000));

        if (controller.signal.aborted) return;

        // Build messages array - include initial message if provided
        const messages: ChatMessage[] = [];

        const newSession: SessionData = {
          sessionId: `session-${Date.now()}`,
          journeyId: journeyIdParam || journeyId,
          projectId: projectIdParam || projectId,
          messages,
          canvasState: null,
        };

        setSession(newSession);
        setStatus("ready");
        lastLoadedSessionIdRef.current = newSession.sessionId;
        // Reset first stream flag for new session
        isFirstStreamRef.current = true;
        firstStreamChunksRef.current = [];

        // Sync current project, chat session, journey to Zustand so they persist and are available app-wide
        useCanvasSessionStore.getState().setSessionIds({
          projectId: newSession.projectId ?? null,
          chatId: newSession.sessionId,
          journeyId: newSession.journeyId ?? null,
          journeyIds: [],
        });

        // Store session for page refresh recovery
        storeActiveSession({
          sessionId: newSession.sessionId,
          journeyId: newSession.journeyId,
          projectId: newSession.projectId,
          timestamp: Date.now(),
        });
        storeSessionData(newSession.sessionId, newSession);
      } catch (err) {
        if (controller.signal.aborted) return;

        // Handle network offline
        if (err instanceof Error && err.message.includes("offline")) {
          const error = new Error(
            "Network is offline. Please check your internet connection.",
          );
          setError(error);
          setStatus("error");
          return;
        }

        const error =
          err instanceof Error
            ? err
            : new Error("Failed to initialize session");
        setError(error);
        setStatus("error");
      } finally {
        if (!controller.signal.aborted) {
          abortControllerRef.current = null;
        }
      }
    },
    [journeyId, projectId, initialMessage, cancelRequest, isOnline, navigate],
  );

  // Resume existing session (legacy path - kept for reference)
  const _resumeSessionLegacy = useCallback(
    async (sessionIdParam: string) => {
      const currentSession = sessionRef.current;
      const currentStatus = statusRef.current;

      // If session already exists and is ready with messages, don't reset it
      if (
        currentSession?.sessionId === sessionIdParam &&
        currentStatus === "ready" &&
        currentSession.messages &&
        currentSession.messages.length > 0
      ) {
        return;
      }

      // Prevent duplicate resume for same session (e.g. Strict Mode double-invoke or effect re-run)
      if (resumeInProgressRef.current === sessionIdParam) {
        return;
      }
      resumeInProgressRef.current = sessionIdParam;

      cancelRequest();
      setStatus("loading");
      setError(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        if (!isOnline) {
          throw new Error(
            "Network is offline. Please check your internet connection.",
          );
        }

        // Resolve project_id and journey_ids: validate session via API, fallback to location/params
        let resolvedProjectId: string | undefined =
          projectId ?? locationState?.projectId;
        let sessionResponse: Awaited<
          ReturnType<typeof getChatSessionById>
        > | null = null;
        try {
          sessionResponse = await getChatSessionById(sessionIdParam);
          if (controller.signal.aborted) return;
          // Respect server truth: explicit null means this chat has no linked project.
          // Only fallback to route/params when project_id is truly absent (undefined).
          if (sessionResponse.project_id !== undefined) {
            resolvedProjectId = sessionResponse.project_id ?? undefined;
          } else {
            resolvedProjectId = locationState?.projectId ?? projectId;
          }
        } catch {
          // If get-by-id fails (e.g. 404), keep resolvedProjectId from state/params; history may still work
        }

        const historyResponse = await getChatSessionHistory(sessionIdParam);
        if (controller.signal.aborted) return;

        const historyRaw = historyResponse.messages ?? [];
        const hitlSubmissions = buildHitlSubmissionMap(historyRaw);
        const flowNameFromHistory = extractFlowNameFromHistory(historyRaw);
        if (flowNameFromHistory) {
          void import("../stores/useFlowKindStore").then(({ useFlowKindStore }) => {
            useFlowKindStore.getState().setFlowName(flowNameFromHistory);
          });
        }
        const historyMessages: ChatMessage[] = historyRaw
          .filter(
            (msg) =>
              !isProjectInitHiddenOnlyMessage(msg) &&
              msg.type !== "visualization",
          )
          .flatMap((m) => historyApiMessageToChatMessages(m, hitlSubmissions));
        // TODO: Validate session belongs to current journey
        // if (data.journeyId && journeyId && data.journeyId !== journeyId) {
        //   const error = new Error('Session does not belong to current journey');
        //   error.name = 'SessionMismatchError';
        //   throw error;
        // }

        // Check if session already exists and has messages - if so, preserve them (use ref for latest)
        const messages = historyMessages;

        // Add default assistant message ONLY if:
        // 1. No existing messages (we're starting fresh)
        // 2. No initial message is provided (user hasn't entered a message from HomePage)
        // If initialMessage exists or messages already exist, we should NOT add the default message
        // This prevents the default message from overwriting the user's initial prompt
        // if (messages.length === 0 && !currentInitialMessage) {
        //   messages.push({
        //     id: '1',
        //     role: 'assistant',
        //     content:
        //       "Hi,  Would you like help identifying the next best strategic move for your requiremnet?",
        //     timestamp: new Date(),
        //   });
        // }

        const derivedAgentValue = getLatestHistoryAgentValue(historyRaw);
        const derivedModelValue = getLatestHistoryModelValue(historyRaw);
        const resumedSession: SessionData = {
          sessionId: sessionIdParam,
          journeyId,
          projectId: resolvedProjectId,
          chatType:
            typeof sessionResponse?.type === "string"
              ? sessionResponse.type
              : null,
          title: sessionResponse?.title ?? undefined,
          templateId: sessionResponse?.template_id ?? null,
          messages,
          canvasState: currentSession?.canvasState || null,
          ...(derivedAgentValue || derivedModelValue
            ? {
                metadata: {
                  ...(derivedAgentValue
                    ? { historyAgentValue: derivedAgentValue }
                    : {}),
                  ...(derivedModelValue
                    ? { historyModelValue: derivedModelValue }
                    : {}),
                },
              }
            : {}),
          boundaryMessageId: historyResponse.boundary_message_id ?? null,
        };

        setSession(resumedSession);
        setStatus("ready");
        lastLoadedSessionIdRef.current = resumedSession.sessionId;
        isFirstStreamRef.current = true;
        firstStreamChunksRef.current = [];

        // Sync current project, chat session, journey to Zustand so they persist and are available app-wide
        useCanvasSessionStore.getState().setSessionIds({
          projectId: resumedSession.projectId ?? null,
          chatId: resumedSession.sessionId,
          journeyId: resumedSession.journeyId ?? null,
          journeyIds:
            sessionResponse?.journey_ids ?? locationState?.journey_ids ?? [],
        });

        // Register metadata forms with LLMFormContext so DynamicFormRenderer can find them
        // (streaming flow does this via metadata-detected; hydration must do it explicitly)
        resumedSession.messages.forEach((msg) => {
          const metadataParts =
            msg.parts?.filter(
              (p): p is MessagePart & { type: "metadata" } =>
                p.type === "metadata",
            ) ?? [];
          if (metadataParts.length > 0) {
            window.dispatchEvent(
              new CustomEvent("metadata-detected", {
                detail: {
                  messageId: msg.id,
                  metadata: metadataParts.map((p) => p.value),
                  chatSessionId: resumedSession.sessionId,
                },
              }),
            );
          }
        });

        // Emit system_event from history the same way as stream (llm-system-event with detail = payload)
        (historyResponse.messages ?? []).forEach((apiMsg) => {
          const ev = apiMsg.system_event;
          if (ev && typeof ev === "object") {
            Object.values(ev).forEach((payload) => {
              if (payload != null && typeof payload === "object") {
                window.dispatchEvent(
                  new CustomEvent("llm-system-event", {
                    detail: {
                      ...payload,
                      chatSessionId: resumedSession.sessionId,
                    },
                  }),
                );
              }
            });
          }
        });

        const snapBackSelections = extractSnapBackSelectionsFromHistory(
          historyResponse.messages ?? [],
        );
        if (snapBackSelections.length > 0) {
          window.dispatchEvent(
            new CustomEvent("context-switch-selections-restored", {
              detail: { chatSessionId: resumedSession.sessionId, selections: snapBackSelections },
            }),
          );
        }

        storeActiveSession({
          sessionId: resumedSession.sessionId,
          journeyId: resumedSession.journeyId,
          projectId: resumedSession.projectId,
          timestamp: Date.now(),
        });
        storeSessionData(resumedSession.sessionId, resumedSession);
      } catch (err) {
        if (controller.signal.aborted) {
          if (resumeInProgressRef.current === sessionIdParam) {
            resumeInProgressRef.current = null;
          }
          return;
        }

        // Handle network offline
        if (err instanceof Error && err.message.includes("offline")) {
          const error = new Error(
            "Network is offline. Please check your internet connection.",
          );
          setError(error);
          setStatus("error");
          return;
        }

        // Handle session expiry (404/410) - graceful fallback to new session
        if (err instanceof Error) {
          const isExpired =
            err.message.includes("404") ||
            err.message.includes("410") ||
            err.message.includes("expired") ||
            err.name === "SessionMismatchError";

          if (isExpired) {
            // Session expired or mismatched - create new session instead
            setError(null);
            setStatus("loading");
            await initializeSessionLegacy();
            return;
          }
        }

        const error =
          err instanceof Error ? err : new Error("Failed to resume session");
        setError(error);
        setStatus("error");
      } finally {
        if (resumeInProgressRef.current === sessionIdParam) {
          resumeInProgressRef.current = null;
        }
        if (!controller.signal.aborted) {
          abortControllerRef.current = null;
        }
      }
    },
    [journeyId, projectId, locationState?.projectId],
  );
  void _resumeSessionLegacy;

  const getJourneyById = useGetJourneyById();

  const initResumeCtx = useMemo(
    (): SessionInitResumeContext => ({
      cancelRequest,
      setStatus,
      setError,
      setSession,
      abortControllerRef,
      getChatSessionById: getChatSessionByIdForCurrentContext,
      getChatSessionHistory: (chatId) =>
        getChatSessionHistoryForCurrentContext(chatId),
      getJourneyById,
      lastLoadedSessionIdRef,
      isFirstStreamRef,
      firstStreamChunksRef,
      resumeInProgressRef,
      sessionRef,
      statusRef,
      storeActiveSession,
      storeSessionData,
    }),
    [
      cancelRequest,

      setStatus,

      setError,

      setSession,

      getChatSessionByIdForCurrentContext,

      getChatSessionHistoryForCurrentContext,

      getJourneyById,
    ],
  );

  const initializeSession = useCallback(
    async (journeyIdParam?: string, projectIdParam?: string) => {
      await runInitializeSession(initResumeCtx, {
        journeyId: journeyIdParam ?? journeyId,
        projectId: projectIdParam ?? projectId,
        isOnline,
      });
    },
    [initResumeCtx, journeyId, projectId, isOnline],
  );

  const resumeSession = useCallback(
    async (sessionIdParam: string) => {
      // Skip if already resumed or currently resuming this session
      if (lastLoadedSessionIdRef.current === sessionIdParam) {
        return;
      }
      if (resumeInProgressRef.current === sessionIdParam) {
        return;
      }

      const cachedTab =
        useTabContentStore.getState().contentByChatId[sessionIdParam];
      if (cachedTab?.historyHydrated) {
        // Mark as in-progress to prevent duplicate calls
        resumeInProgressRef.current = sessionIdParam;

        const cachedHistoryAgentValue =
          cachedTab.historyAgentValue === "Ask" ||
          cachedTab.historyAgentValue === "Agent"
            ? cachedTab.historyAgentValue
            : undefined;
        const cachedHistoryModelValue =
          typeof cachedTab.historyModelValue === "string" &&
          cachedTab.historyModelValue.trim()
            ? cachedTab.historyModelValue.trim()
            : undefined;

        const hydratedSession: SessionData = {
          sessionId: sessionIdParam,
          journeyId: cachedTab.journeyId ?? undefined,
          // Keep cached tab project isolation; do not re-inject route projectId.
          projectId: cachedTab.projectId ?? undefined,
          chatType: cachedTab.chatType ?? undefined,
          templateId: cachedTab.templateId ?? null,
          collab: cachedTab.collab ?? undefined,
          title: cachedTab.title,
          journeyStatus: cachedTab.journeyStatus ?? undefined,
          messages: cachedTab.chatHistory ?? [],
          metadata:
            cachedHistoryAgentValue || cachedHistoryModelValue
              ? {
                  ...(cachedHistoryAgentValue
                    ? { historyAgentValue: cachedHistoryAgentValue }
                    : {}),
                  ...(cachedHistoryModelValue
                    ? { historyModelValue: cachedHistoryModelValue }
                    : {}),
                }
              : undefined,
          canvasState:
            sessionRef.current?.sessionId === sessionIdParam
              ? (sessionRef.current.canvasState ?? null)
              : null,
          boundaryMessageId: cachedTab.boundaryMessageId ?? null,
        };

        setSession(hydratedSession);
        setStatus("ready");
        setError(null);
        lastLoadedSessionIdRef.current = sessionIdParam;
        resumeInProgressRef.current = null;
        isFirstStreamRef.current = true;
        firstStreamChunksRef.current = [];

        useCanvasSessionStore.getState().setSessionIds({
          projectId: hydratedSession.projectId ?? null,
          chatId: hydratedSession.sessionId,
          journeyId: hydratedSession.journeyId ?? null,
          journeyIds: locationState?.journey_ids ?? [],
        });

        storeActiveSession({
          sessionId: hydratedSession.sessionId,
          journeyId: hydratedSession.journeyId,
          projectId: hydratedSession.projectId,
          timestamp: Date.now(),
        });
        storeSessionData(hydratedSession.sessionId, hydratedSession);
        // Restore step progress for this session so status badges remain correct after switching tabs.
        const cachedStepStatuses = cachedTab.journeyStepStatuses;
        if (
          Array.isArray(cachedStepStatuses) &&
          cachedStepStatuses.length > 0
        ) {
          useStepProgressStore
            .getState()
            .setProgressFromJourneyStepStatuses(
              cachedStepStatuses,
              sessionIdParam,
            );
        } else {
          useStepProgressStore.getState().resetProgress(sessionIdParam);
        }

        // Restore ask-mode canvas markdown from the tab store.
        // canvasData.kind === "ask" is never set by mergeHistoryCanvasData so scanning
        // chatHistory for it is dead code. The stored askModeMarkdown is written by
        // runResumeSession (API path) and is the reliable source for cached restores.
        // NOTE: do NOT gate on journey canvas data — askModeMarkdown is only stored when
        // the cold-path reverse scan confirmed markdown is MORE RECENT than any journey.
        // The old journey check caused cross-tab contamination: switching from a tab with
        // a journey in history would suppress the markdown restore on every subsequent switch.
        const storedMarkdown = useTabContentStore.getState().contentByChatId[sessionIdParam]?.askModeMarkdown;
        if (storedMarkdown) {
          window.dispatchEvent(
            new CustomEvent("llm-system-event", {
              detail: {
                event: "ask_mode_context",
                markdown: storedMarkdown.markdown,
                title: storedMarkdown.title,
                chatSessionId: sessionIdParam,
              },
            }),
          );
        }

        return;
      }

      await runResumeSession(initResumeCtx, {
        sessionIdParam,
        journeyId,
        projectId,
        locationState,
        isOnline,
        isPrimarySession,
        onSessionExpired: () =>
          runInitializeSession(initResumeCtx, {
            journeyId,
            projectId,
            isOnline,
          }),
      });
    },
    [initResumeCtx, journeyId, projectId, locationState, isOnline, isPrimarySession],
  );

  useEffect(() => {
    resumeSessionRef.current = resumeSession;
    initializeSessionRef.current = initializeSession;
  }, [resumeSession, initializeSession]);

  // Keep Zustand canvas session store in sync with current session (e.g. after streaming updates journeyId)
  useEffect(() => {
    if (!isPrimarySession) return;
    if (!session) return;
    useCanvasSessionStore.getState().setSessionIds({
      projectId: session.projectId ?? null,
      chatId: session.sessionId,
      journeyId: session.journeyId ?? null,
    });
  }, [
    session?.sessionId,
    session?.projectId,
    session?.journeyId,
    isPrimarySession,
  ]);

  // Keep per-tab chat cache hydrated in Zustand so tab switches can restore without API calls.
  useEffect(() => {
    if (!session?.sessionId) return;

    const tabContent = useTabContentStore.getState();
    tabContent.ensureTabContent(session.sessionId);
    tabContent.setChatHistory(session.sessionId, session.messages ?? []);
    tabContent.setSessionSnapshot(session.sessionId, {
      // Only write projectId when the session has a linked project.
      // When session.projectId is null the field is omitted so that any project
      // association saved via handleProjectSave (Canvas) is never overwritten by
      // repeated message-stream updates (session.messages dependency fires often).
      ...(session.projectId != null ? { projectId: session.projectId } : {}),
      ...(session.journeyId != null ? { journeyId: session.journeyId } : {}),
      ...(session.templateId != null ? { templateId: session.templateId } : {}),
      chatType: session.chatType ?? null,
      collab: session.collab ?? null,
      title: session.title ?? null,
      journeyStatus: session.journeyStatus ?? null,
      historyAgentValue:
        session.metadata?.historyAgentValue === "Ask" ||
        session.metadata?.historyAgentValue === "Agent"
          ? session.metadata.historyAgentValue
          : null,
      historyModelValue:
        typeof session.metadata?.historyModelValue === "string" &&
        session.metadata.historyModelValue.trim()
          ? session.metadata.historyModelValue.trim()
          : null,
      // Prefer the store's current boundaryMessageId over session.boundaryMessageId.
      // ChatPanel calls setBoundaryMessageId() directly to add/remove context; that
      // updates the store but not the session object. If the store already has a value
      // (including null set explicitly via remove), use it. Only fall back to
      // session.boundaryMessageId when the store entry doesn't exist yet (first load).
      boundaryMessageId: (() => {
        const storeEntry = useTabContentStore.getState().contentByChatId[session.sessionId];
        if (storeEntry?.historyHydrated) {
          // Store was already seeded — trust it (it reflects add/remove actions).
          return storeEntry.boundaryMessageId ?? null;
        }
        // First load: seed from session (which came from the history API).
        return session.boundaryMessageId ?? null;
      })(),
      historyHydrated: true,
    });
  }, [
    session?.sessionId,
    session?.messages,
    session?.projectId,
    session?.journeyId,
    session?.chatType,
    session?.collab,
    session?.title,
    session?.journeyStatus,
    session?.metadata,
  ]);

  // Mirror stream runtime per chat so tab switches can restore loader/stream counters by chatSessionId.
  useEffect(() => {
    if (!session?.sessionId) return;
    ensureChatRuntime(session.sessionId);
    setChatRuntimeActiveStreams(session.sessionId, activeStreams);
  }, [
    session?.sessionId,
    activeStreams,
    ensureChatRuntime,
    setChatRuntimeActiveStreams,
  ]);

  useEffect(() => {
    if (!session?.sessionId) return;
    ensureChatRuntime(session.sessionId);
    setChatRuntimeUploadStreaming(session.sessionId, isUploadStreaming);
  }, [
    session?.sessionId,
    isUploadStreaming,
    ensureChatRuntime,
    setChatRuntimeUploadStreaming,
  ]);

  // Sync journey_title into store for app-canvas__doc-tab-title: prefer session.title (API), then ConversationTitle from messages.
  // Do not overwrite with null when session exists (stream may have set title before message with metadata was appended).
  useEffect(() => {
    if (!isPrimarySession) return;
    const setConversationTitle =
      useConversationTitleStore.getState().setConversationTitle;
    if (!session) {
      setConversationTitle(null);
      return;
    }
    const journeyTitle =
      typeof session.title === "string" && session.title.trim()
        ? session.title.trim()
        : getConversationTitleFromSessionMessages(session.messages);
    if (journeyTitle != null && journeyTitle !== "") {
      setConversationTitle(journeyTitle, session.sessionId);
    }
    // When journeyTitle is null/empty but session exists, leave existing store value (set by stream) unchanged
  }, [session?.sessionId, session?.title, session?.messages, isPrimarySession]);

  // Debounced persistence function for streaming updates
  // Persists session to localStorage with a delay to avoid blocking UI during streaming
  // Currently unused but kept for future streaming persistence optimization

  const _persistSessionDebounced = useCallback((sessionData: SessionData) => {
    if (!persistSessionDebouncedRef.current) {
      persistSessionDebouncedRef.current = debounce(
        ((...args: unknown[]) => {
          const data = args[0] as SessionData;
          storeSessionData(data.sessionId, data);
        }) as (...args: unknown[]) => unknown,
        1000,
      ); // Persist every 1 second during streaming (throttled)
    }
    persistSessionDebouncedRef.current(sessionData);
  }, []);
  void _persistSessionDebounced;

  const sseCompleteCtx = useMemo(
    (): SessionSSECompleteContext => ({
      sessionRef,
      setSession,
      storeSessionData,
      setActiveStreams,
      setIsUploadStreaming,
      streamingMessageIdRef,
      streamingBufferRef,
      streamingContentRef,
      streamingPartsRef,
      metadataDetectorRef,
      isInsideJsonBlockRef,
      streamCompletionInProgressRef,
      streamEndedRef,
      isFirstStreamRef,
      firstStreamChunksRef,
      typingQueueRef,
      isTypingRef,
      shouldDispatchInitialStreamCompleteRef,
      pendingTextStreamCompleteCallbackRef,
    }),
    [setSession, setActiveStreams, setIsUploadStreaming],
  );
  void sseCompleteCtx;
  // const handleSSEComplete = useMemo(
  //   () => createHandleSSEComplete(sseCompleteCtx),
  //   [sseCompleteCtx]
  // );
  // SSE completion handler - must be defined before handleSSEMessage
  const handleSSEComplete = useCallback(() => {
    if (streamCompletionInProgressRef.current) return;

    const activeSession = sessionRef.current;

    const messageId = streamingMessageIdRef.current;

    if (!activeSession || !messageId) {
      // Even if session/messageId are gone, decrement activeStreams so the thinking loader hides
      setActiveStreams((prev) => Math.max(0, prev - 1));
      streamCompletionInProgressRef.current = false;
      streamEndedRef.current = false;
      return;
    }

    // 🔥 CRITICAL: For first stream, process all accumulated chunks at once
    if (isFirstStreamRef.current && firstStreamChunksRef.current.length > 0) {
      // Get accumulated chunks and clear
      const chunks = [...firstStreamChunksRef.current];
      firstStreamChunksRef.current = [];

      // Reset first stream flag for subsequent streams
      isFirstStreamRef.current = false;

      // Process each chunk in order (bypassing first stream check)
      // We need to process them through the same logic as handleSSEMessage
      // but we'll do it synchronously here
      chunks.forEach((chunkContent) => {
        // Process chunk through the same logic as handleSSEMessage content processing
        // This is a simplified version that processes chunks directly
        const rawChunk = chunkContent;
        const detectedTitles = extractConversationTitleValues(rawChunk);
        if (detectedTitles.length > 0) {
          const title = detectedTitles[detectedTitles.length - 1];
          window.dispatchEvent(
            new CustomEvent("conversation-title-detected", {
              detail: {
                title,
                chatSessionId: activeSession.sessionId,
              },
            }),
          );
        }

        const chunk = stripConversationTitleFields(rawChunk);
        const trimmed = chunk.trim();

        // Skip JSON blocks
        if (chunk.includes("```json")) {
          isInsideJsonBlockRef.current = true;
          return;
        }

        if (isInsideJsonBlockRef.current && trimmed.startsWith("```")) {
          isInsideJsonBlockRef.current = false;
          return;
        }

        if (isInsideJsonBlockRef.current) return;

        // Initialize metadata detector if needed
        if (!metadataDetectorRef.current) {
          metadataDetectorRef.current = createMetadataDetector();
        }

        const detectorResult = processStreamChunk(
          chunk,
          metadataDetectorRef.current,
        );

        // Process metadata if detected
        if (
          detectorResult.hasNewMetadata &&
          detectorResult.detectedMetadata.length > 0 &&
          streamingMessageIdRef.current
        ) {
          // Flush pending text before metadata
          if (typingQueueRef.current.length > 0) {
            const remainingText = typingQueueRef.current.join("");
            typingQueueRef.current = [];

            const lastPart =
              streamingPartsRef.current[streamingPartsRef.current.length - 1];

            if (lastPart && lastPart.type === "text") {
              lastPart.value += remainingText;
            } else {
              streamingPartsRef.current.push({
                type: "text",
                value: remainingText,
              });
            }
          }

          // Add text before <metadata>
          const metaIdx = chunk.toLowerCase().indexOf("<metadata>");
          if (metaIdx > 0) {
            const beforeMeta = ensureChunkFormattingForMarkdown(
              chunk.slice(0, metaIdx),
              streamingBufferRef.current,
            );
            if (beforeMeta.trim().length > 0) {
              const lastPart =
                streamingPartsRef.current[streamingPartsRef.current.length - 1];
              if (lastPart && lastPart.type === "text") {
                lastPart.value += beforeMeta;
              } else {
                streamingPartsRef.current.push({
                  type: "text",
                  value: beforeMeta,
                });
              }
              streamingBufferRef.current += beforeMeta;
            }
          }

          // Add metadata
          detectorResult.detectedMetadata.forEach((meta: FormMetadata) => {
            streamingPartsRef.current.push({
              type: "metadata",
              value: meta,
            });

            window.dispatchEvent(
              new CustomEvent("metadata-detected", {
                detail: {
                  messageId: streamingMessageIdRef.current,
                  metadata: [meta],
                  chatSessionId: activeSession.sessionId,
                },
              }),
            );
          });

          // Add text after </metadata>
          const metaEndIdx = chunk.toLowerCase().indexOf("</metadata>");
          if (metaEndIdx >= 0) {
            const afterMeta = ensureChunkFormattingForMarkdown(
              chunk.slice(metaEndIdx + "</metadata>".length),
              streamingBufferRef.current,
            );
            const afterTrimmed = afterMeta.trim();
            if (afterTrimmed.length > 0 && !/^\s*```\s*$/.test(afterTrimmed)) {
              typingQueueRef.current.push(afterMeta);
              streamingBufferRef.current += afterMeta;
            }
          }
        } else {
          // No metadata, process as regular content
          const capturing =
            metadataDetectorRef.current?.capturing ||
            !!metadataDetectorRef.current?.buffer?.includes("<metadata>");
          if (capturing) {
            return; // Skip if capturing metadata
          }

          const cleanChunk = ensureChunkFormattingForMarkdown(
            chunk.replace(/<metadata>/gi, "").replace(/<\/metadata>/gi, ""),
            streamingBufferRef.current,
          );

          if (
            cleanChunk &&
            cleanChunk.trim().length > 0 &&
            !/^\s*```\s*$/.test(cleanChunk.trim())
          ) {
            typingQueueRef.current.push(cleanChunk);
            streamingBufferRef.current += cleanChunk;
          }
        }
      });

      // Process all queued chunks at once (no typing animation for first stream)
      if (typingQueueRef.current.length > 0) {
        const allQueuedText = typingQueueRef.current.join("");
        typingQueueRef.current = [];

        const lastPart =
          streamingPartsRef.current[streamingPartsRef.current.length - 1];
        if (lastPart && lastPart.type === "text") {
          lastPart.value += allQueuedText;
        } else {
          streamingPartsRef.current.push({
            type: "text",
            value: allQueuedText,
          });
        }

        // Update message with all parts at once
        setSession((prev) => {
          if (!prev) return prev;
          const idx = prev.messages.findIndex((m) => m.id === messageId);
          if (idx === -1) return prev;

          const updatedMessages = [...prev.messages];
          updatedMessages[idx] = {
            ...updatedMessages[idx],
            content: streamingBufferRef.current,
            parts: [...streamingPartsRef.current],
            hasMetadata:
              (metadataDetectorRef.current?.detectedBlocks.length ?? 0) > 0,
          };

          return { ...prev, messages: updatedMessages };
        });
      }
    }

    // 🔐 Prevent double execution (do NOT null streamingMessageIdRef here — typeNext needs it until queue drains)
    streamCompletionInProgressRef.current = true;

    streamEndedRef.current = true;
    setIsUploadStreaming(false);
    setActiveStreams((prev) => Math.max(0, prev - 1));

    // Combined bootstrap (text+files): signal that stream UI is done so upload UI can render
    if (shouldDispatchInitialStreamCompleteRef.current) {
      shouldDispatchInitialStreamCompleteRef.current = false;
      window.dispatchEvent(new Event("initial-stream-complete"));
    }
    // ChatPanel combined flow: run upload after text stream completes
    const textStreamCb = pendingTextStreamCompleteCallbackRef.current;
    if (textStreamCb) {
      pendingTextStreamCompleteCallbackRef.current = null;
      textStreamCb();
    }

    // Hide thinking loader immediately when stream ends (message content may still be typing)
    setSession((prev) => {
      if (!prev) return prev;
      const idx = prev.messages.findIndex((msg) => msg.id === messageId);
      if (idx === -1) return prev;
      const updated = [...prev.messages];
      updated[idx] = { ...updated[idx], isStreaming: false };
      return { ...prev, messages: updated };
    });

    // 🚨 DO NOT clear queue here
    // let typing finish naturally

    const finalizeStream = () => {
      // Process any remaining metadata in detector buffer
      if (metadataDetectorRef.current && messageId) {
        const detector = metadataDetectorRef.current;
        // Process any remaining chunks in detector buffer
        if (detector.buffer) {
          const result = processStreamChunk("", detector);
          if (result.hasNewMetadata && result.detectedMetadata.length > 0) {
            window.dispatchEvent(
              new CustomEvent("metadata-detected", {
                detail: {
                  messageId,
                  metadata: result.detectedMetadata,
                  chatSessionId: activeSession.sessionId,
                },
              }),
            );
          }
        }
      }

      setSession((prev) => {
        if (!prev) return prev;

        const messageIndex = prev.messages.findIndex(
          (msg) => msg.id === messageId,
        );

        if (messageIndex === -1) {
          console.warn("handleSSEComplete: message not found", messageId);
          return prev;
        }

        const currentMessage = prev.messages[messageIndex];
        const updatedMessages = [...prev.messages];

        // Get full buffer: detector has complete stream with metadata blocks removed;
        // streamingBufferRef may miss text from chunks that contained metadata
        const rawBuffer =
          metadataDetectorRef.current?.buffer ?? streamingBufferRef.current;
        // Strip entire metadata blocks (do NOT just remove tags — that would leave raw JSON)
        // Keep untrimmed for final content to preserve markdown (leading/trailing newlines, code blocks)
        const strippedText = rawBuffer.replace(
          /<metadata>[\s\S]*?<\/metadata>/gi,
          "",
        );
        const trimmedForJson = strippedText.trim();

        // Check if metadata was detected by detector
        const hasMetadata =
          (metadataDetectorRef.current?.detectedBlocks.length ?? 0) > 0;
        const durationSeconds = streamTimeTakenSecondsRef.current;

        // 🔥 Finalize parts array (preserves stream order)
        const finalParts = [...streamingPartsRef.current];

        // Only try to parse JSON if there's actual content (not just metadata)
        // AND if it looks like JSON (starts with [ or {) — use trimmed only for detection/parsing
        const looksLikeJSON =
          trimmedForJson.startsWith("[") || trimmedForJson.startsWith("{");

        if (trimmedForJson.length > 0 && looksLikeJSON) {
          // Process final response: decode and parse JSON (trimmed is safe for JSON)
          const parseResult = processStreamedJSON(trimmedForJson);

          if (parseResult.success && parseResult.data) {
            // Check if it's a steps array
            const data = parseResult.data;
            if (
              Array.isArray(data) &&
              data.length > 0 &&
              typeof data[0] === "object" &&
              "Step No." in data[0]
            ) {
              // It's a steps array - store as structured data
              updatedMessages[messageIndex] = {
                ...currentMessage,
                content: "", // Don't show raw JSON
                parts: finalParts, // Preserve parts array
                isStreaming: false,
                isFinal: true, // Mark as final when streaming completes
                ...(durationSeconds
                  ? { timeTakenSeconds: durationSeconds }
                  : {}),
                hasMetadata, // Check if metadata exists
                structuredData: {
                  steps: data as StepItem[],
                },
                metadataSubmitted: false,
              };
            } else {
              // Not steps format - store as regular content (without metadata tags)
              // DO NOT blank content when hasMetadata - preserve text before metadata; use strippedText for formatting
              const existingContent = currentMessage.content || "";
              const finalContent =
                existingContent.trim().length > 0
                  ? existingContent
                  : strippedText;

              updatedMessages[messageIndex] = {
                ...currentMessage,
                content: finalContent,
                parts: finalParts, // Preserve parts array
                isStreaming: false,
                isFinal: true, // Mark as final when streaming completes
                ...(durationSeconds
                  ? { timeTakenSeconds: durationSeconds }
                  : {}),
                hasMetadata,
                metadataSubmitted: hasMetadata ? false : undefined, // Check if metadata exists
              };
            }
          } else {
            // Parsing failed - show raw buffer (decoded, without metadata)
            // Don't log warning for non-JSON content that we tried to parse
            // DO NOT blank content when hasMetadata - preserve text before metadata; use strippedText for formatting
            const existingContent = currentMessage.content || "";
            const finalContent =
              existingContent.trim().length > 0
                ? existingContent
                : strippedText;

            updatedMessages[messageIndex] = {
              ...currentMessage,
              content: finalContent,
              parts: finalParts, // Preserve parts array
              isStreaming: false,
              isFinal: true, // Mark as final when streaming completes
              ...(durationSeconds ? { timeTakenSeconds: durationSeconds } : {}),
              hasMetadata, // Check if metadata exists
              metadataSubmitted: hasMetadata ? false : undefined,
            };
          }
        } else {
          // Buffer is empty, only contains metadata, or is plain text (not JSON)
          // DO NOT blank content when hasMetadata - preserve text before metadata; use strippedText for formatting
          const existingContent = currentMessage.content || "";
          const finalContent =
            existingContent.trim().length > 0 ? existingContent : strippedText;

          updatedMessages[messageIndex] = {
            ...currentMessage,
            content: finalContent, // Fallback to existing if both empty
            parts: finalParts, // Preserve parts array
            isStreaming: false,
            isFinal: true, // Mark as final when streaming completes
            ...(durationSeconds ? { timeTakenSeconds: durationSeconds } : {}),
            hasMetadata, // Check if metadata exists
          };
        }

        const updated = {
          ...prev,
          messages: updatedMessages,
        };

        storeSessionData(updated.sessionId, updated);
        return updated;
      });

      // Clear refs after finalization (only now can we null streamingMessageIdRef — typing queue has drained)
      // Guard: only clear if still owned by this stream (a subsequent stream may have claimed the ref)
      if (streamingMessageIdRef.current === messageId) {
        streamingMessageIdRef.current = null;
      }
      streamCompletionInProgressRef.current = false;
      streamingBufferRef.current = "";
      streamingContentRef.current = "";
      isInsideJsonBlockRef.current = false; // Reset JSON block state
      streamTimeTakenSecondsRef.current = undefined;

      // Reset metadata detector
      if (metadataDetectorRef.current) {
        resetMetadataDetector(metadataDetectorRef.current);
        metadataDetectorRef.current = null;
      }

    };

    // ⏳ Wait until typing queue finishes
    const waitForTyping = () => {
      if (typingQueueRef.current.length === 0 && !isTypingRef.current) {
        finalizeStream();
      } else {
        setTimeout(waitForTyping, 40);
      }
    };

    waitForTyping();
  }, []);

  // Typing effect processor - renders chunks from queue with delay
  const processTypingQueue = useCallback(() => {
    if (isTypingRef.current) return;

    isTypingRef.current = true;

    const typeNext = () => {
      if (typingQueueRef.current.length === 0) {
        isTypingRef.current = false;
        return;
      }

      const nextChunk = typingQueueRef.current.shift();
      if (!nextChunk) {
        isTypingRef.current = false;
        return;
      }

      setSession((prev) => {
        if (!prev) return prev;

        const messageId = streamingMessageIdRef.current;
        let messageIndex = -1;

        if (messageId) {
          messageIndex = prev.messages.findIndex((msg) => msg.id === messageId);
        }

        if (messageIndex === -1) return prev;

        const targetMessage = prev.messages[messageIndex];

        // 🔥 append chunk progressively
        const existingContent = targetMessage.content || "";

        // prevent duplicate append when stream finalizing
        let updatedContent = existingContent;

        if (!existingContent.endsWith(nextChunk)) {
          updatedContent = existingContent + nextChunk;
        }

        // 🔥 update parts sequentially
        const lastPart =
          streamingPartsRef.current[streamingPartsRef.current.length - 1];

        if (lastPart && lastPart.type === "text") {
          if (!lastPart.value.endsWith(nextChunk)) {
            lastPart.value += nextChunk;
          }
        } else {
          streamingPartsRef.current.push({
            type: "text",
            value: nextChunk,
          });
        }

        const updatedMessage = {
          ...targetMessage,
          content: updatedContent,
          parts: [...streamingPartsRef.current],
          isStreaming: true,
        };

        const updatedMessages = [...prev.messages];
        updatedMessages[messageIndex] = updatedMessage;

        return {
          ...prev,
          messages: updatedMessages,
        };
      });

      setTimeout(typeNext, 18);
    };

    typeNext();
  }, []);

  // Update last user message with file uploads when upload_complete arrives
  const updateLastUploadingFileMessage = useCallback(
    (payload: {
      uploading: boolean;
      objectPath?: string;
      minioBucketName?: string;
      documentPath?: string;
      fileName: string;
    }) => {
      setSession((prev) => {
        if (!prev) return prev;
        // Find last user message with fileUploads
        for (let i = prev.messages.length - 1; i >= 0; i--) {
          const msg = prev.messages[i];
          if (msg.role !== "user" || !msg.fileUploads?.length) continue;
          // Match first still-uploading file with this name (handles duplicate filenames in one message)
          const idx = msg.fileUploads.findIndex(
            (f) => f.fileName === payload.fileName && f.uploading,
          );
          if (idx === -1) continue;
          const updated = [...prev.messages];
          const uploads = [...msg.fileUploads];
          uploads[idx] = {
            ...uploads[idx],
            uploading: payload.uploading,
            objectPath: payload.objectPath,
            minioBucketName: payload.minioBucketName,
            documentPath: payload.documentPath,
          };
          updated[i] = { ...msg, fileUploads: uploads };
          const updatedSession = { ...prev, messages: updated };
          storeSessionData(updatedSession.sessionId, updatedSession);
          return updatedSession;
        }
        return prev;
      });
    },
    [],
  );

  const streamingCtx = useMemo(
    (): SessionStreamingContext => ({
      sessionRef,
      setSession,
      storeSessionData,
      updateLastUploadingFileMessage,
      handleSSEComplete,
      processTypingQueue,
      streamingMessageIdRef,
      streamingBufferRef,
      streamingPartsRef,
      metadataDetectorRef,
      isInsideJsonBlockRef,
      typingQueueRef,
      isTypingRef,
      isFirstStreamRef,
      firstStreamChunksRef,
    }),
    [
      handleSSEComplete,
      processTypingQueue,
      updateLastUploadingFileMessage,
      setSession,
    ],
  );
  // const handleSSEMessage = useMemo(() => createHandleSSEMessage(streamingCtx), [streamingCtx]);
  //   [handleSSEComplete, processTypingQueue, updateLastUploadingFileMessage, setSession]

  void streamingCtx;
  // const handleSSEMessage = useMemo(
  //   () => createHandleSSEMessage(streamingCtx),    [streamingCtx]
  // );
  // SSE integration for streaming responses
  const handleSSEMessage = useCallback(
    (sseMessage: SSEMessage) => {
      const activeSession = sessionRef.current;
      if (!activeSession) return;

      // UPLOAD COMPLETE: update last file bubble (do not return; stream_start follows)
      if (
        sseMessage.type === "upload_complete" &&
        sseMessage.file_name != null
      ) {
        updateLastUploadingFileMessage({
          uploading: false,
          objectPath: sseMessage.object_path,
          minioBucketName: sseMessage.bucket,
          documentPath: sseMessage.object_path,
          fileName: sseMessage.file_name,
        });
        // DO NOT return - stream_start comes next
      }

      // STREAM START (e.g. from upload response for 2nd+ file): ensure assistant message exists
      if (
        sseMessage.type === "stream_start" &&
        !streamingMessageIdRef.current &&
        activeSession
      ) {
        const assistantMessageId = `assistant-${Date.now()}`;
        const assistantMessage: ChatMessage = {
          id: assistantMessageId,
          role: "assistant",
          content: "",
          parts: [],
          timestamp: new Date(),
          isStreaming: true,
        };
        streamingMessageIdRef.current = assistantMessageId;
        lastAssistantMessageIdRef.current = assistantMessageId;
        streamingBufferRef.current = "";
        streamingPartsRef.current = [];
        typingQueueRef.current = [];
        isTypingRef.current = false;
        // Reset first stream accumulation for new stream
        firstStreamChunksRef.current = [];
        streamTimeTakenSecondsRef.current = undefined;
        // Reset completion flags so content chunks from this stream are not dropped
        streamEndedRef.current = false;
        streamCompletionInProgressRef.current = false;
        setSession((prev) => {
          if (!prev) return prev;
          const updated = {
            ...prev,
            messages: [...prev.messages, assistantMessage],
          };
          storeSessionData(updated.sessionId, updated);
          return updated;
        });
        return;
      }

      // SYSTEM EVENTS
      if (sseMessage.type === "system_generated" && sseMessage.metadata) {
        const meta = sseMessage.metadata;
        const reasoningEvent = meta.event;
        const reasoningContent =
          typeof meta.content === "string" ? meta.content : "";

        // ingestion_status: emitted by the artifact upload stream once the
        // Enterprise Memory ingestion has finished (or timed out as PENDING).
        // Surface it as a global event so the UI can show the readiness state
        // for any uploaded files; no per-message state is mutated here.
        if (reasoningEvent === "ingestion_status") {
          window.dispatchEvent(
            new CustomEvent("artifact-ingestion-status", {
              detail: {
                ...meta,
                chatSessionId: activeSession.sessionId,
              },
            }),
          );
          return;
        }

        // Reasoning events are already forwarded from useSSE after dispatching llm-system-event there,
        // so only dispatch globally for non-reasoning / non-journey events (which never reach here).
        if (
          reasoningEvent !== "reasoning_content_subject" &&
          reasoningEvent !== "reasoning_content" &&
          reasoningEvent !== "journey_source"
        ) {
          window.dispatchEvent(
            new CustomEvent("llm-system-event", {
              detail: {
                ...meta,
                chatSessionId: activeSession.sessionId,
              },
            }),
          );
        }

        // journey_source: push an entry with mode/model extracted from source_attr.
        // Create an assistant bubble if the stream_start hasn't created one yet.
        if (reasoningEvent === "journey_source") {
          if (!streamingMessageIdRef.current && activeSession) {
            const assistantMessageId = `assistant-${Date.now()}`;
            const assistantMessage: ChatMessage = {
              id: assistantMessageId,
              role: "assistant",
              content: "",
              parts: [],
              timestamp: new Date(),
              isStreaming: true,
            };
            streamingMessageIdRef.current = assistantMessageId;
            lastAssistantMessageIdRef.current = assistantMessageId;
            streamingBufferRef.current = "";
            streamingPartsRef.current = [];
            typingQueueRef.current = [];
            isTypingRef.current = false;
            firstStreamChunksRef.current = [];
            setSession((prev) => {
              if (!prev) return prev;
              const updated = {
                ...prev,
                messages: [...prev.messages, assistantMessage],
              };
              storeSessionData(updated.sessionId, updated);
              return updated;
            });
          }

          if (!streamingMessageIdRef.current) return;
          const msgId = streamingMessageIdRef.current;
          const details = (meta.details ?? {}) as Record<string, unknown>;

          // source_attr may be a nested object OR a JSON string — normalize.
          let sourceAttr: Record<string, unknown> = {};
          const rawSourceAttr = details.source_attr;
          if (rawSourceAttr && typeof rawSourceAttr === "object") {
            sourceAttr = rawSourceAttr as Record<string, unknown>;
          } else if (typeof rawSourceAttr === "string") {
            try {
              const parsed = JSON.parse(rawSourceAttr);
              if (parsed && typeof parsed === "object") {
                sourceAttr = parsed as Record<string, unknown>;
              }
            } catch {
              /* leave empty */
            }
          }

          // `data` may also wrap fields when IH nests them.
          const data =
            details.data && typeof details.data === "object"
              ? (details.data as Record<string, unknown>)
              : {};

          const pickString = (
            ...candidates: Array<unknown>
          ): string | undefined => {
            for (const c of candidates) {
              if (typeof c === "string" && c.trim()) return c;
            }
            return undefined;
          };

          const flowNameRaw = pickString(
            sourceAttr.flow_name,
            sourceAttr.mode,
            details.flow_name,
            details.mode,
            data.flow_name,
            data.mode,
          );
          const modelRaw = pickString(
            sourceAttr.model,
            sourceAttr.model_name,
            details.model,
            details.model_name,
            data.model,
            data.model_name,
          );

          // Last-resort: recursively find a 'flow_name'/'mode' and 'model' anywhere in details.
          const deepFind = (
            node: unknown,
            keys: string[],
            depth = 0,
          ): string | undefined => {
            if (depth > 6 || node == null) return undefined;
            if (typeof node !== "object") return undefined;
            const obj = node as Record<string, unknown>;
            for (const k of keys) {
              const v = obj[k];
              if (typeof v === "string" && v.trim()) return v;
            }
            for (const v of Object.values(obj)) {
              if (v && typeof v === "object") {
                const found = deepFind(v, keys, depth + 1);
                if (found) return found;
              }
            }
            return undefined;
          };

          const finalFlow =
            flowNameRaw ?? deepFind(details, ["flow_name", "mode"]);
          const finalModel =
            modelRaw ?? deepFind(details, ["model", "model_name"]);
          const finalEventSource =
           deepFind(details, ["eventSource", "event_source", "eventName"]);

          // Debug: log the raw payload so we can verify the field path.
          console.debug("[journey_source] details:", details, {
            mode: finalFlow,
            model: finalModel,
            eventSource: finalEventSource,
          });

          const mode: "Ask" | "Agent" | undefined =
            typeof finalFlow === "string" && finalFlow.trim()
              ? finalFlow.trim().toLowerCase() === "ask"
                ? "Ask"
                : "Agent"
              : undefined;
          const model = finalModel;
          const eventSource = finalEventSource;
          setSession((prev) => {
            if (!prev) return prev;
            const idx = prev.messages.findIndex((m) => m.id === msgId);
            if (idx === -1) return prev;
            const msg = prev.messages[idx];
            const existingThread = msg.reasoningThread ?? [];
            // If a journey_source entry already exists (seeded at send time),
            // update it with the latest mode/model/eventSource from the SSE event so the
            // Sources/Model/Journey Origin info stays in sync. Otherwise append a new entry.
            let existingIdx = -1;
            for (let i = existingThread.length - 1; i >= 0; i--) {
              if (existingThread[i].kind === "journey_source") {
                existingIdx = i;
                break;
              }
            }
            let nextThread;
            if (existingIdx !== -1) {
              const existing = existingThread[existingIdx];
              nextThread = [...existingThread];
              nextThread[existingIdx] = {
                ...existing,
                mode: mode ?? existing.mode,
                model: model ?? existing.model,
                eventSource: eventSource ?? existing.eventSource,
              };
            } else {
              nextThread = [
                ...existingThread,
                {
                  subject: "Source",
                  content: "",
                  kind: "journey_source" as const,
                  mode,
                  model,
                  eventSource: eventSource ?? undefined,
                  links: [],
                },
              ];
            }
            const updatedMessages = [...prev.messages];
            updatedMessages[idx] = {
              ...msg,
              reasoningThread: nextThread,
            };
            return { ...prev, messages: updatedMessages };
          });
        } else if (
          reasoningEvent === "reasoning_content_subject" &&
          reasoningContent &&
          streamingMessageIdRef.current
        ) {
          const msgId = streamingMessageIdRef.current;
          setSession((prev) => {
            if (!prev) return prev;
            const idx = prev.messages.findIndex((m) => m.id === msgId);
            if (idx === -1) return prev;
            const msg = prev.messages[idx];
            const updatedMessages = [...prev.messages];
            updatedMessages[idx] = {
              ...msg,
              reasoningThread: [
                ...(msg.reasoningThread ?? []),
                { subject: reasoningContent, content: "" },
              ],
            };
            return { ...prev, messages: updatedMessages };
          });
        } else if (
          reasoningEvent === "reasoning_content" &&
          streamingMessageIdRef.current
        ) {
          const msgId = streamingMessageIdRef.current;
          setSession((prev) => {
            if (!prev) return prev;
            const idx = prev.messages.findIndex((m) => m.id === msgId);
            if (idx === -1) return prev;
            const msg = prev.messages[idx];
            const thread = [...(msg.reasoningThread ?? [])];
            if (thread.length > 0) {
              thread[thread.length - 1] = {
                ...thread[thread.length - 1],
                content: reasoningContent,
              };
            } else {
              thread.push({ subject: "", content: reasoningContent });
            }
            const updatedMessages = [...prev.messages];
            updatedMessages[idx] = { ...msg, reasoningThread: thread };
            return { ...prev, messages: updatedMessages };
          });
        }

        // journey_created: attach canvasData to the current (or last) assistant message
        if (reasoningEvent === "journey_created") {
          const journeyId =
            typeof meta.journey_id === "string" ? meta.journey_id : undefined;
          if (journeyId) {
            const targetId =
              streamingMessageIdRef.current ??
              lastAssistantMessageIdRef.current;
            if (targetId) {
              setSession((prev) => {
                if (!prev) return prev;
                const idx = prev.messages.findIndex((m) => m.id === targetId);
                if (idx === -1) return prev;
                const updatedMessages = [...prev.messages];
                updatedMessages[idx] = {
                  ...updatedMessages[idx],
                  canvasData: { kind: "journey", title: "Journey", journeyId },
                };
                const updated = { ...prev, messages: updatedMessages, journeyId };
                storeSessionData(updated.sessionId, updated);
                return updated;
              });
            } else {
              setSession((prev) => {
                if (!prev || prev.journeyId === journeyId) return prev;
                const updated = { ...prev, journeyId };
                storeSessionData(updated.sessionId, updated);
                return updated;
              });
            }
            useTabContentStore.getState().setSessionSnapshot(
              activeSession.sessionId,
              { journeyId },
            );
          }
        }

        return;
      }

      // STREAM END
      if (sseMessage.type === "stream_end") {
        const durationSeconds = normalizeDurationSeconds(
          sseMessage.time_taken_ms,
        );
        streamTimeTakenSecondsRef.current = durationSeconds;
        if (streamingMessageIdRef.current) {
          const activeMessageId = streamingMessageIdRef.current;
          setSession((prev) => {
            if (!prev) return prev;
            const idx = prev.messages.findIndex(
              (m) => m.id === activeMessageId,
            );
            if (idx === -1) return prev;
            const updatedMessages = [...prev.messages];
            const msg = updatedMessages[idx];
            const existingThread = msg.reasoningThread ?? [];
            // Append a synthetic "Done" entry so the user always sees a
            // completion marker (with check icon) at the end of the thread.
            const hasDone = existingThread.some(
              (e) => e.subject?.trim().toLowerCase() === "done",
            );
            const nextThread = hasDone
              ? existingThread
              : [...existingThread, { subject: "Done", content: "" }];
            updatedMessages[idx] = {
              ...msg,
              reasoningThread: nextThread,
              ...(durationSeconds
                ? { timeTakenSeconds: durationSeconds }
                : {}),
            };
            const updated = { ...prev, messages: updatedMessages };
            storeSessionData(updated.sessionId, updated);
            return updated;
          });
        }
        isInsideJsonBlockRef.current = false;
        handleSSEComplete();
        return;
      }

      // LINK EVENTS: render as link cards even when stream_start/content are absent
      if (sseMessage.type === "link" && sseMessage.content) {
        const links = parseLinkContent(sseMessage.content);
        if (links.length === 0) return;

        const existingMessageId = streamingMessageIdRef.current;
        if (!existingMessageId) {
          const assistantMessageId = `assistant-${Date.now()}`;
          const assistantMessage: ChatMessage = {
            id: assistantMessageId,
            role: "assistant",
            content: "",
            parts: [{ type: "link", value: links }],
            timestamp: new Date(),
            isStreaming: true,
          };
          streamingMessageIdRef.current = assistantMessageId;
          lastAssistantMessageIdRef.current = assistantMessageId;
          streamingBufferRef.current = "";
          streamingPartsRef.current = [{ type: "link", value: links }];
          typingQueueRef.current = [];
          isTypingRef.current = false;
          firstStreamChunksRef.current = [];

          setSession((prev) => {
            if (!prev) return prev;
            const updated = {
              ...prev,
              messages: [...prev.messages, assistantMessage],
            };
            storeSessionData(updated.sessionId, updated);
            return updated;
          });
          return;
        }

        streamingPartsRef.current.push({ type: "link", value: links });
        setSession((prev) => {
          if (!prev) return prev;
          const idx = prev.messages.findIndex((m) => m.id === existingMessageId);
          if (idx === -1) return prev;
          const msg = prev.messages[idx];
          // If a journey_source entry exists in reasoningThread, attach links to
          // it and DROP the link parts so links only appear inside the Source dropdown.
          let reasoningThread = msg.reasoningThread;
          let attachedToSource = false;
          if (reasoningThread) {
            let sourceIdx = -1;
            for (let i = reasoningThread.length - 1; i >= 0; i--) {
              if (reasoningThread[i].kind === "journey_source") {
                sourceIdx = i;
                break;
              }
            }
            if (sourceIdx !== -1) {
              const existingLinks = reasoningThread[sourceIdx].links ?? [];
              const mergedLinks = [...existingLinks];
              const seen = new Set(mergedLinks.map((l) => l.url));
              for (const l of links) {
                if (!seen.has(l.url)) {
                  mergedLinks.push(l);
                  seen.add(l.url);
                }
              }
              reasoningThread = reasoningThread.map((e, i) =>
                i === sourceIdx ? { ...e, links: mergedLinks } : e,
              );
              attachedToSource = true;
            }
          }
          if (attachedToSource) {
            // Remove the just-pushed link part from the in-flight parts buffer.
            streamingPartsRef.current = streamingPartsRef.current.filter(
              (p) => p.type !== "link" || p.value !== links,
            );
          }
          const updatedMessages = [...prev.messages];
          updatedMessages[idx] = {
            ...msg,
            parts: [...streamingPartsRef.current],
            ...(reasoningThread ? { reasoningThread } : {}),
          };
          return { ...prev, messages: updatedMessages };
        });
        return;
      }

      // MCP-UI: append assistant message with dynamic form (from API stream)
      const sseType = (sseMessage as { type: string }).type;
      if (sseType === "mcp-ui") {
        const mcpContent = (sseMessage as { content?: string }).content;

        // Canvas-placed payloads (AMS workspace) go to the canvas store, not chat.
        const placement = (sseMessage as { placement?: string }).placement;
        if (placement === "canvas" && mcpContent && mcpContent.trim() !== "") {
          try {
            const sseFields = sseMessage as unknown as Record<string, unknown>;
            const meta = {
              step_id:
                typeof sseFields.step_id === "string" ? (sseFields.step_id as string) : null,
              step_name:
                typeof sseFields.step_name === "string" ? (sseFields.step_name as string) : null,
              workflow_id:
                typeof sseFields.workflow_id === "string"
                  ? (sseFields.workflow_id as string)
                  : null,
              kind: typeof sseFields.kind === "string" ? (sseFields.kind as string) : null,
            };
            // Lazy import to avoid circular deps in this large file.
            import("../stores/useCanvasStore").then(({ useCanvasStore }) => {
              useCanvasStore.getState().push({
                id: `canvas-${Date.now()}`,
                content: mcpContent,
                meta,
              });
            });
          } catch {
            // ignore
          }
          return;
        }

        if (mcpContent != null && mcpContent.trim() !== "") {
          // mdRenderer = ask-mode canvas; attach canvasData to the current streaming message
          try {
            const parsed = JSON.parse(mcpContent) as {
              uiKind?: string;
              title?: string;
              data?: {
                markdown?: string;
                fields?: Array<Record<string, unknown>>;
              };
            };
            if (parsed.uiKind === "mdRenderer") {
              const md = parsed.data?.markdown ?? "";
              const title =
                parsed.title || extractMarkdownTitle(md) || "Details";
              const streamingId = streamingMessageIdRef.current;
              if (streamingId) {
                setSession((prev) => {
                  if (!prev) return prev;
                  const idx = prev.messages.findIndex(
                    (m) => m.id === streamingId,
                  );
                  if (idx === -1) return prev;
                  const updatedMessages = [...prev.messages];
                  const existing = updatedMessages[idx];
                  updatedMessages[idx] = {
                    ...existing,
                    canvasData: { kind: "ask", title, markdown: md },
                  };
                  const updated = { ...prev, messages: updatedMessages };
                  storeSessionData(updated.sessionId, updated);
                  return updated;
                });
              }
              // Dispatch ask_mode_context so Canvas renders markdown immediately.
              if (md) {
                window.dispatchEvent(
                  new CustomEvent("llm-system-event", {
                    detail: {
                      event: "ask_mode_context",
                      markdown: md,
                      title,
                      chatSessionId: activeSession.sessionId,
                    },
                  }),
                );
              }
              // Dispatch title event so sidebar can update the chat title
              if (title && title !== "Details") {
                window.dispatchEvent(
                  new CustomEvent("conversation-title-detected", {
                    detail: { title, chatSessionId: activeSession.sessionId },
                  }),
                );
              }
              return;
            }

            const renderTarget = classifyMcpUiKind(parsed.uiKind);
            if (renderTarget === "canvas") {
              handleCanvasPayload(activeSession.sessionId, {
                uiKind: parsed.uiKind ?? "",
                id: `mcp-${Date.now()}`,
                title: parsed.title,
                data: parsed.data ?? {},
              });
              return;
            }
            // videoRenderer = render below mdRenderer on the canvas panel
            if (parsed.uiKind === "videoRenderer") {
              const videos =
                (
                  parsed as unknown as {
                    data?: {
                      videos?: Array<{ heading?: string; url: string }>;
                    };
                  }
                ).data?.videos ?? [];
              window.dispatchEvent(
                new CustomEvent("llm-system-event", {
                  detail: {
                    event: "ask_mode_videos",
                    videos,
                    title: parsed.title,
                    chatSessionId: activeSession.sessionId,
                  },
                }),
              );
              return;
            }
            // imageRenderer = render below content on the canvas panel
            if (parsed.uiKind === "imageRenderer") {
              const images =
                (
                  parsed as unknown as {
                    data?: {
                      images?: Array<{
                        heading?: string;
                        url: string;
                        alt?: string;
                      }>;
                    };
                  }
                ).data?.images ?? [];
              window.dispatchEvent(
                new CustomEvent("llm-system-event", {
                  detail: {
                    event: "ask_mode_images",
                    images,
                    title: parsed.title,
                    chatSessionId: activeSession.sessionId,
                  },
                }),
              );
              return;
            }
          } catch {
            // fall through to default MCP_UI handling
          }

          const mcpMessage: ChatMessage = {
            id: `mcp-${Date.now()}`,
            role: "assistant",
            type: "MCP_UI",
            content: mcpContent.trim(),
            timestamp: new Date(),
            isStreaming: false,
            isFinal: true,
          };
          setSession((prev) => {
            if (!prev) return prev;
            const updated = {
              ...prev,
              messages: [...prev.messages, mcpMessage],
            };
            storeSessionData(updated.sessionId, updated);
            return updated;
          });
        }
        return;
      }

      // ERROR: finalize stream to preserve content received so far, then decrement
      if (sseMessage.type === "error") {
        handleSSEComplete();
        return;
      }

      // CONTENT STREAM
      // CONTENT STREAM
      if (sseMessage.type === "content" && sseMessage.content) {
        // Ignore late chunks after stream completion has started.
        if (streamCompletionInProgressRef.current || streamEndedRef.current) {
          return;
        }

        // Drop orphan chunks that arrive after stream ownership has been cleared.
        if (!streamingMessageIdRef.current) {
          return;
        }

        if (isFirstStreamRef.current) {
          isFirstStreamRef.current = false;
        }

        const rawChunk = sseMessage.content;
        const detectedTitles = extractConversationTitleValues(rawChunk);
        if (detectedTitles.length > 0) {
          const title = detectedTitles[detectedTitles.length - 1];
          window.dispatchEvent(
            new CustomEvent("conversation-title-detected", {
              detail: {
                title,
                chatSessionId: activeSession.sessionId,
              },
            }),
          );
        }

        const chunk = stripConversationTitleFields(rawChunk);
        const trimmed = chunk.trim();

        /**
         * Ignore ```json blocks
         */
        if (chunk.includes("```json")) {
          isInsideJsonBlockRef.current = true;
          return;
        }

        if (isInsideJsonBlockRef.current && trimmed.startsWith("```")) {
          isInsideJsonBlockRef.current = false;
          return;
        }

        if (isInsideJsonBlockRef.current) return;

        /**
         * METADATA DETECTOR (raw chunk)
         */
        if (!metadataDetectorRef.current) {
          metadataDetectorRef.current = createMetadataDetector();
        }

        const detectorResult = processStreamChunk(
          chunk,
          metadataDetectorRef.current,
        );

        /**
         * 1️⃣ PUSH METADATA → parts (preserve order)
         * 2️⃣ REGISTER WITH FORM ENGINE
         */
        if (
          detectorResult.hasNewMetadata &&
          detectorResult.detectedMetadata.length > 0 &&
          streamingMessageIdRef.current
        ) {
          // 🔥 CRITICAL: Flush pending text before metadata
          if (typingQueueRef.current.length > 0) {
            const remainingText = typingQueueRef.current.join("");
            typingQueueRef.current = [];

            const lastPart =
              streamingPartsRef.current[streamingPartsRef.current.length - 1];

            if (lastPart && lastPart.type === "text") {
              lastPart.value += remainingText;
            } else {
              streamingPartsRef.current.push({
                type: "text",
                value: remainingText,
              });
            }
          }

          // 🔥 CRITICAL: Add text before <metadata> from this chunk (preserves stream order)
          // This text was in the same chunk as metadata so it was never pushed to typing queue
          const metaIdx = chunk.toLowerCase().indexOf("<metadata>");
          if (metaIdx > 0) {
            const beforeMeta = ensureChunkFormattingForMarkdown(
              chunk.slice(0, metaIdx),
              streamingBufferRef.current,
            );
            if (beforeMeta.trim().length > 0) {
              const lastPart =
                streamingPartsRef.current[streamingPartsRef.current.length - 1];
              if (lastPart && lastPart.type === "text") {
                lastPart.value += beforeMeta;
              } else {
                streamingPartsRef.current.push({
                  type: "text",
                  value: beforeMeta,
                });
              }
              streamingBufferRef.current += beforeMeta;
            }
          }

          detectorResult.detectedMetadata.forEach((meta: FormMetadata) => {
            /**
             * Now insert metadata part
             */
            streamingPartsRef.current.push({
              type: "metadata",
              value: meta,
            });

            /**
             * Register with form engine
             */
            window.dispatchEvent(
              new CustomEvent("metadata-detected", {
                detail: {
                  messageId: streamingMessageIdRef.current,
                  metadata: [meta],
                  chatSessionId: activeSession.sessionId,
                },
              }),
            );
          });

          // Push text after </metadata> if complete block in same chunk (for next render)
          const metaEndIdx = chunk.toLowerCase().indexOf("</metadata>");
          if (metaEndIdx >= 0) {
            const afterMeta = ensureChunkFormattingForMarkdown(
              chunk.slice(metaEndIdx + "</metadata>".length),
              streamingBufferRef.current,
            );
            const afterTrimmed = afterMeta.trim();
            if (afterTrimmed.length > 0 && !/^\s*```\s*$/.test(afterTrimmed)) {
              streamingBufferRef.current += afterMeta;
              const lastPart =
                streamingPartsRef.current[streamingPartsRef.current.length - 1];
              if (lastPart && lastPart.type === "text") {
                lastPart.value += afterMeta;
              } else {
                streamingPartsRef.current.push({
                  type: "text",
                  value: afterMeta,
                });
              }
            }
          }

          // trigger rerender
          setSession((prev) => {
            if (!prev) return prev;

            const idx = prev.messages.findIndex(
              (m) => m.id === streamingMessageIdRef.current,
            );
            if (idx === -1) return prev;

            const updatedMessages = [...prev.messages];
            updatedMessages[idx] = {
              ...updatedMessages[idx],
              content: streamingBufferRef.current,
              parts: [...streamingPartsRef.current],
              hasMetadata: true,
            };

            return { ...prev, messages: updatedMessages };
          });
        }

        // 🔥 HARD STOP: never stream metadata text into chat
        const capturing =
          metadataDetectorRef.current?.capturing ||
          !!metadataDetectorRef.current?.buffer?.includes("<metadata>");
        if (
          capturing ||
          (detectorResult.hasNewMetadata &&
            detectorResult.detectedMetadata.length > 0)
        ) {
          return;
        }

        const cleanChunk = ensureChunkFormattingForMarkdown(
          chunk.replace(/<metadata>/gi, "").replace(/<\/metadata>/gi, ""),
          streamingBufferRef.current,
        );

        if (!cleanChunk || cleanChunk.trim().length === 0) return;

        // Ignore chunk that is only ``` (avoids empty pre/code block blank on UI)
        if (/^\s*```\s*$/.test(cleanChunk.trim())) return;

        // stream only real assistant text — append directly without typing delay
        streamingBufferRef.current += cleanChunk;
        const lastPart =
          streamingPartsRef.current[streamingPartsRef.current.length - 1];
        if (lastPart && lastPart.type === "text") {
          lastPart.value += cleanChunk;
        } else {
          streamingPartsRef.current.push({ type: "text", value: cleanChunk });
        }
        setSession((prev) => {
          if (!prev) return prev;
          const idx = prev.messages.findIndex(
            (m) => m.id === streamingMessageIdRef.current,
          );
          if (idx === -1) return prev;
          const updatedMessages = [...prev.messages];
          updatedMessages[idx] = {
            ...updatedMessages[idx],
            content: streamingBufferRef.current,
            parts: [...streamingPartsRef.current],
            isStreaming: true,
          };
          return { ...prev, messages: updatedMessages };
        });
      }
    },
    [session, handleSSEComplete, updateLastUploadingFileMessage],
  );

  const handleSSEError = useCallback(
    (error: Error) => {
      console.error("SSE stream error:", error);
      // Mark streaming as complete on error
      handleSSEComplete();
    },
    [handleSSEComplete],
  );

  // Use SSE hook for streaming (always call hook, but disable when not needed)
  const { startStream, stopStream } = useSSE({
    chatSessionId: session?.sessionId || "",
    onMessage: handleSSEMessage,
    onComplete: handleSSEComplete,
    onError: handleSSEError,
    enabled: !!session?.sessionId,
  });

  // Register stream controller ownership for this chat worker while mounted.
  useEffect(() => {
    const chatId = session?.sessionId;
    if (!chatId) return;

    ensureChatRuntime(chatId);
    setChatRuntimeControllerOwner(chatId, workerInstanceIdRef.current);

    return () => {
      const runtime =
        useChatSessionRuntimeStore.getState().runtimeByChatId[chatId];
      if (runtime?.streamControllerOwnerId === workerInstanceIdRef.current) {
        setChatRuntimeControllerOwner(chatId, null);
      }
      // Worker unmount means chat is no longer active in this session lifecycle.
      clearChatRuntimeIfOwner(chatId, workerInstanceIdRef.current);
    };
  }, [
    session?.sessionId,
    ensureChatRuntime,
    setChatRuntimeControllerOwner,
    clearChatRuntimeIfOwner,
  ]);

  const stopRequestVersionForSession = session?.sessionId
    ? (runtimeByChatId[session.sessionId]?.stopRequestVersion ?? 0)
    : 0;

  // Consume explicit stop requests for this chat only when this worker owns the controller.
  useEffect(() => {
    const chatId = session?.sessionId;
    if (!chatId) return;
    if (stopRequestVersionForSession === 0) return;
    if (lastHandledStopRequestRef.current === stopRequestVersionForSession)
      return;

    const runtime =
      useChatSessionRuntimeStore.getState().runtimeByChatId[chatId];
    if (runtime?.streamControllerOwnerId !== workerInstanceIdRef.current) {
      return;
    }

    lastHandledStopRequestRef.current = stopRequestVersionForSession;
    stopStream();
    streamingMessageIdRef.current = null;
    typingQueueRef.current = [];
    isTypingRef.current = false;
    streamingBufferRef.current = "";
    streamingContentRef.current = "";
    streamingPartsRef.current = [];
    firstStreamChunksRef.current = [];
    isFirstStreamRef.current = true;
    isInsideJsonBlockRef.current = false;
    streamCompletionInProgressRef.current = false;
    streamEndedRef.current = false;
    if (metadataDetectorRef.current) {
      resetMetadataDetector(metadataDetectorRef.current);
      metadataDetectorRef.current = null;
    }
    setActiveStreams(0);
    setIsUploadStreaming(false);
  }, [stopRequestVersionForSession, stopStream, session?.sessionId]);

  // Enhanced sendMessage that actually starts the stream
  const sendMessageWithStream = useCallback(
    async (content: string, model?: string, options?: SendMessageOptions) => {
      if (!session?.sessionId || !content.trim()) {
        return;
      }

      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: (options?.displayContent ?? content).trim(),
        timestamp: new Date(),
      };

      const assistantMessageId = `assistant-${Date.now()}`;
      const initialMode =
        options?.askMode === true
          ? "Ask"
          : options?.askMode === false
            ? "Build"
            : undefined;
      const assistantMessage: ChatMessage = {
        id: assistantMessageId,
        role: "assistant",
        content: "",
        parts: [], // Initialize parts array for new message
        timestamp: new Date(),
        isStreaming: true,
        reasoningThread: model
          ? [
              {
                subject: "Source",
                content: "",
                kind: "journey_source" as const,
                mode: initialMode,
                model,
                links: [],
              },
            ]
          : undefined,
      };

      // Reset streaming buffer, content ref, parts array, and metadata detector for new message
      streamingBufferRef.current = "";
      streamingContentRef.current = "";
      streamingPartsRef.current = [];
      if (metadataDetectorRef.current) {
        resetMetadataDetector(metadataDetectorRef.current);
        metadataDetectorRef.current = null;
      }
      isInsideJsonBlockRef.current = false;
      streamEndedRef.current = false;
      streamingMessageIdRef.current = assistantMessageId;
      lastAssistantMessageIdRef.current = assistantMessageId;
      typingQueueRef.current = [];
      isTypingRef.current = false;

      // Add user message and empty assistant message
      setSession((prev) => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          messages: [...prev.messages, userMessage, assistantMessage],
        };
        storeSessionData(updated.sessionId, updated);
        return updated;
      });

      // Start SSE stream (only if session exists)
      if (session?.sessionId) {
        streamCompletionInProgressRef.current = false;
        streamEndedRef.current = false;
        firstStreamChunksRef.current = [];
        setActiveStreams((prev) => prev + 1);
        startStream(content.trim(), model, options);
      }
    },
    [session, startStream],
  );

  // Start text stream only (no user message) — for combined bootstrap when user message already exists
  const startTextStreamOnly = useCallback(
    (
      content: string,
      onStreamComplete?: () => void,
      options?: SendMessageOptions,
    ) => {
      if (!session?.sessionId) return;
      if (!content.trim() && options?.askMode !== true) return;

      pendingTextStreamCompleteCallbackRef.current = onStreamComplete ?? null;

      const assistantMessageId = `assistant-${Date.now()}`;
      const assistantMessage: ChatMessage = {
        id: assistantMessageId,
        role: "assistant",
        content: "",
        parts: [],
        timestamp: new Date(),
        isStreaming: true,
      };

      streamingBufferRef.current = "";
      streamingContentRef.current = "";
      streamingPartsRef.current = [];
      if (metadataDetectorRef.current) {
        resetMetadataDetector(metadataDetectorRef.current);
        metadataDetectorRef.current = null;
      }
      isInsideJsonBlockRef.current = false;
      streamEndedRef.current = false;
      streamCompletionInProgressRef.current = false;
      firstStreamChunksRef.current = [];
      streamingMessageIdRef.current = assistantMessageId;
      lastAssistantMessageIdRef.current = assistantMessageId;
      typingQueueRef.current = [];
      isTypingRef.current = false;

      setSession((prev) => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          messages: [...prev.messages, assistantMessage],
        };
        storeSessionData(updated.sessionId, updated);
        return updated;
      });

      setActiveStreams((prev) => prev + 1);
      startStream(content.trim(), undefined, options);
    },
    [session, startStream],
  );

  // Expose handleSSEMessage for upload response SSE (ChatPanel feeds events from upload POST response)
  const processSSEMessage = useCallback(
    (event: SSEMessage) => {
      const normalizedEvent: SSEMessage =
        (event as { type: string }).type === "strem_end"
          ? { ...event, type: "stream_end" }
          : event;
      handleSSEMessage(normalizedEvent);
    },
    [handleSSEMessage],
  );
  processSSEMessageRef.current = processSSEMessage;

  const uploadCtx = useMemo(
    (): SessionUploadContext => ({
      setSession,
      setActiveStreams,
      setIsUploadStreaming,
      streamingMessageIdRef,
      storeSessionData,
      processSSEMessageRef,
      streamingBufferRef,
      streamingContentRef,
      streamingPartsRef,
      metadataDetectorRef,
      isInsideJsonBlockRef,
      streamEndedRef,
      typingQueueRef,
      isTypingRef,
    }),
    [setSession, setActiveStreams, setIsUploadStreaming],
  );
  const uploadActions = useMemo(
    () => createSessionUploadActions(uploadCtx),
    [uploadCtx],
  );
  const {
    addFileUploadMessages,
    startUploadStream,
    clearUploadStreaming,
    uploadFiles,
    failUploadStream,
    discardUploadStreamingBubble,
    appendPPTArtifactMessage,
  } = uploadActions;

  const addUserMessageOnly = useCallback((content: string) => {
    if (!content.trim()) return;
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: content.trim(),
      timestamp: new Date(),
    };
    setSession((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, messages: [...prev.messages, userMessage] };
      storeSessionData(updated.sessionId, updated);
      return updated;
    });
  }, []);

  const addAssistantMessageOnly = useCallback((content: string) => {
    if (!content.trim()) return;
    const assistantMessage: ChatMessage = {
      id: `assistant-${Date.now()}`,
      role: "assistant",
      content: content.trim(),
      parts: [
        {
          type: "text",
          value: content.trim(),
        },
      ],
      timestamp: new Date(),
      isFinal: true,
      isStreaming: false,
    };
    setSession((prev) => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        messages: [...prev.messages, assistantMessage],
      };
      storeSessionData(updated.sessionId, updated);
      return updated;
    });
  }, []);

  /**
   * Update the session's journeyId (e.g. when journey event is received from stream)
   */
  const setSessionJourneyId = useCallback((journeyId: string) => {
    setSession((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, journeyId };
      storeSessionData(updated.sessionId, updated);
      console.log("[useSession] Updated session journeyId:", journeyId);
      return updated;
    });
  }, []);

  // Cleanup streaming on unmount or when sessionId actually changes (not just session object reference)
  const previousSessionIdRef = useRef<string | null>(null);
  useEffect(() => {
    const currentSessionId = session?.sessionId || null;
    const previousSessionId = previousSessionIdRef.current;

    // Only cleanup if sessionId actually changed to a different value (not just object reference)
    if (
      previousSessionId !== null &&
      previousSessionId !== currentSessionId &&
      currentSessionId
    ) {
      // Session ID changed - stop the old stream
      stopStream();
      streamingMessageIdRef.current = null;
      typingQueueRef.current = [];
      isTypingRef.current = false;
      streamingBufferRef.current = "";
      streamingContentRef.current = "";
      streamingPartsRef.current = [];
      firstStreamChunksRef.current = [];
      isInsideJsonBlockRef.current = false;
      streamCompletionInProgressRef.current = false;
      streamEndedRef.current = false;
      if (metadataDetectorRef.current) {
        resetMetadataDetector(metadataDetectorRef.current);
        metadataDetectorRef.current = null;
      }
    }

    previousSessionIdRef.current = currentSessionId;

    // Cleanup on unmount
    return () => {
      stopStream();
      streamingMessageIdRef.current = null;
      typingQueueRef.current = [];
      isTypingRef.current = false;
      streamingBufferRef.current = "";
      streamingContentRef.current = "";
      streamingPartsRef.current = [];
      firstStreamChunksRef.current = [];
      isInsideJsonBlockRef.current = false;
      streamCompletionInProgressRef.current = false;
      streamEndedRef.current = false;
      if (metadataDetectorRef.current) {
        resetMetadataDetector(metadataDetectorRef.current);
        metadataDetectorRef.current = null;
      }
      // Cancel any pending debounced persistence
      if (persistSessionDebouncedRef.current) {
        persistSessionDebouncedRef.current = null;
      }
      // Persist current session state before cleanup (if session exists)
      if (session) {
        storeSessionData(session.sessionId, session);
      }
    };
  }, [stopStream, session?.sessionId]); // Only depend on sessionId, not the whole session object

  // Retry last operation (with debounce for 500 errors)
  const retry = useCallback(async () => {
    // Clear any pending debounced retry
    if (lastErrorStatusRef.current === 500) {
      lastErrorStatusRef.current = null;
    }

    if (sessionId) {
      await resumeSession(sessionId);
    } else {
      await initializeSession();
    }
  }, [sessionId, initializeSession, resumeSession]);

  // Auto-retry with debounce for 500 errors
  const debouncedRetry = useMemo(
    () =>
      debounce(() => {
        if (lastErrorStatusRef.current === 500) {
          retry();
        }
      }, 2000),
    [retry],
  );

  // Auto-retry on 500 errors
  useEffect(() => {
    if (error && lastErrorStatusRef.current === 500 && status === "error") {
      debouncedRetry();
    }
  }, [error, status, debouncedRetry]);

  // Journey bootstrap: initial message and/or files from Home — ONLY AFTER session exists
  useEffect(() => {
    if (!isPrimarySession) return;
    if (chatInitiator === "new-tab") {
      return;
    }

    const hasInitialText = !!initialMessage?.trim();
    const files = initialFilesRef.current;
    const hasInitialFiles = (files?.length ?? 0) > 0;

    if (
      status !== "ready" ||
      !session?.sessionId ||
      (!hasInitialText && !hasInitialFiles) ||
      (initialMessageTriggeredRef.current && initialFilesTriggeredRef.current)
    ) {
      return;
    }
    if (lastTriggeredSessionIdRef.current === session.sessionId) {
      return;
    }

    // Refresh/revisit: session already has messages (from history API); do not resend initial message
    if (session.messages.length > 0) {
      return;
    }

    // Claim immediately so a second run of this effect (same or next commit) cannot also send
    initialMessageTriggeredRef.current = true;
    lastTriggeredSessionIdRef.current = session.sessionId;

    // 🚀 Combined: text + files (Home bootstrap) — ONE user message, upload API ONLY with message param (no stream)
    if (hasInitialText && hasInitialFiles) {
      initialMessageTriggeredRef.current = true;
      initialFilesTriggeredRef.current = true;
      lastTriggeredSessionIdRef.current = session.sessionId;

      const filesToUpload = [...(files ?? [])];
      const content = initialMessage ?? "";
      initialFilesRef.current = null;

      navigate(location.pathname + location.search, {
        replace: true,
        state: {
          sessionId: session.sessionId,
          initialMessage: initialMessage || undefined,
          chatInitiator: "home",
          ...(typeof initialAskMode === "boolean" && {
            askMode: initialAskMode,
          }),
        },
      });

      // 1️⃣ Create ONLY ONE user message (content + files); skip ChatPanel duplicate
      addFileUploadMessages(filesToUpload, content, true);

      // 2️⃣ Upload API only — single batched request for all files; the
      // backend yields one ingestion_id covering the batch and streams the
      // upload + IH chat completion as a unified SSE response.
      // When the chat was created via the "Create new project" snap-back
      // path, carry forward the confidential/context-switch consent so
      // the user isn't re-prompted on a doc they already approved.
      const carryConfirmations =
        chatInitiator === "context-switch-new-chat"
          ? {
              guardrailsConfirmed: true,
              confidentialConfirmed: true,
            }
          : undefined;
      startUploadStream();
      (async () => {
        try {
          await uploadFiles(
            filesToUpload,
            session.sessionId,
            session.projectId,
            content || undefined,
            initialAskMode ?? false,
            initialModel,
            carryConfirmations,
          );
        } catch (err) {
          if (
            (err as Error & { isGuardrailsConfirmation?: boolean })
              ?.isGuardrailsConfirmation
          ) {
            // 409 confirmation — ChatPanel surfaces the warning card via
            // the window event. Remove the empty streaming bubble so the
            // user isn't shown a misleading "File upload failed." message.
            discardUploadStreamingBubble();
            return;
          }
          console.error("Failed to upload initial files:", err);
          failUploadStream(err instanceof Error ? err.message : undefined);
        } finally {
          clearUploadStreaming();
        }
      })();
      return;
    }

    // Text only
    if (hasInitialText && !hasInitialFiles) {
      initialMessageTriggeredRef.current = true;
      lastTriggeredSessionIdRef.current = session.sessionId;

      const messageExists = session.messages.some(
        (msg) => msg.role === "user" && msg.content === initialMessage,
      );
      if (!messageExists) {
        // If a templateId is present (Prompt Library card from API), call /draft instead of /stream
        const templateId = (location.state as { templateId?: string } | null)
          ?.templateId;
        const draftOverrides = templateId
          ? {
              overrideUrl: getDraftFromTemplateUrl(),
              overrideBody: {
                template_id: templateId,
                chat_id: session.sessionId,
              },
            }
          : {};

        sendMessageWithStream(initialMessage ?? "", initialModel, {
          ...(typeof initialAskMode === "boolean" && {
            askMode: initialAskMode,
          }),
          ...draftOverrides,
        }).catch((err) => {
          console.error("Failed to send initial message:", err);
          initialMessageTriggeredRef.current = false;
          lastTriggeredSessionIdRef.current = null;
        });
      }
      return;
    }

    // Files only
    if (!hasInitialText && hasInitialFiles) {
      if (initialFilesTriggeredRef.current) return;
      initialFilesTriggeredRef.current = true;
      lastTriggeredSessionIdRef.current = session.sessionId;

      initialFilesRef.current = null;
      navigate(location.pathname + location.search, {
        replace: true,
        state: {
          sessionId: session.sessionId,
          ...(typeof initialAskMode === "boolean" && {
            askMode: initialAskMode,
          }),
        },
      });

      const content = "";
      const filesList = files ?? [];
      addFileUploadMessages(filesList, content);
      const filesOnlyConfirmations =
        chatInitiator === "context-switch-new-chat"
          ? {
              guardrailsConfirmed: true,
              confidentialConfirmed: true,
            }
          : undefined;
      startUploadStream();
      (async () => {
        try {
          await uploadFiles(
            filesList,
            session.sessionId,
            session.projectId,
            undefined,
            initialAskMode ?? false,
            initialModel,
            filesOnlyConfirmations,
          );
        } catch (err) {
          if (
            (err as Error & { isGuardrailsConfirmation?: boolean })
              ?.isGuardrailsConfirmation
          ) {
            // 409 confirmation — see explanation in the combined path above.
            discardUploadStreamingBubble();
            return;
          }
          console.error("Failed to upload initial files:", err);
          failUploadStream();
        } finally {
          clearUploadStreaming();
        }
      })();
    }
  }, [
    isPrimarySession,
    chatInitiator,
    status,
    session,
    initialMessage,
    addFileUploadMessages,
    startUploadStream,
    startTextStreamOnly,
    uploadFiles,
    failUploadStream,
    discardUploadStreamingBubble,
    clearUploadStreaming,
    navigate,
    location.pathname,
    location.search,
    sendMessageWithStream,
    initialModel,
    initialAskMode,
  ]);

  // Stable location key so effect only re-runs when path/search actually change (avoids object reference churn)
  const locationKey = location.pathname + location.search;

  // Auto-initialize or resume on mount and route changes
  useEffect(() => {
    const effectSessionId = sessionId;
    const effectLocationKey = locationKey;

    // Cancel any in-flight requests only when route/session actually changed (not on Strict Mode re-run)
    const locationChanged = previousLocationRef.current !== locationKey;

    if (locationChanged) {
      cancelRequest();
      previousLocationRef.current = locationKey;
      resumeInProgressRef.current = null;
      // Only primary session worker controls global canvas reset behavior.
      // Skip wiping the store when resuming the same playground chat session
      // (e.g. history hydration re-runs) — tab snapshot + hook still hold journey.
      const playgroundSessionMatch = effectSessionId
        ? location.pathname.match(
            /^\/playground\/([^/]+)$/,
          )?.[1] === effectSessionId
        : false;
      const storeDoc = useStrategyFlowStore.getState().document;
      const storeHasJourney =
        (storeDoc?.phases?.length ?? 0) > 0 ||
        (storeDoc?.steps?.length ?? 0) > 0;
      if (isPrimarySession && !(playgroundSessionMatch && storeHasJourney)) {
        useStrategyFlowStore.getState().setDocument(null);
      }
      // Clear step config panel so it doesn't auto-open when the new journey loads
      useRightPanelStore.getState().setContentProps(undefined);
      // Reset trigger flags and loaded session ID on location change  (allows initial message for new session)
      initialMessageTriggeredRef.current = false;
      initialFilesTriggeredRef.current = false;
      lastTriggeredSessionIdRef.current = null;
      lastLoadedSessionIdRef.current = null;
      initialFilesRef.current = null;
      shouldDispatchInitialStreamCompleteRef.current = false;
      pendingTextStreamCompleteCallbackRef.current = null;
    }

    if (sessionId) {
      // Background workers should not replay history when another tab navigates
      // (e.g. "+" new tab) — that re-dispatches journey_created into the canvas.
      if (locationChanged && !isPrimarySession) {
        return () => {
          if (
            currentSessionIdRef.current !== effectSessionId ||
            currentLocationKeyRef.current !== effectLocationKey
          ) {
            cancelRequest();
          }
        };
      }
      // Always load from history when we have a sessionId (playground URL).
      // - Refresh or sidebar: history returns messages, we show them; initial message effect does not resend (guard).
      // - New chat from home: history returns empty, we set empty session, then initial message effect sends once.
      resumeSessionRef.current(sessionId);
    } else if (journeyId || projectId) {
      initializeSessionRef.current();
    } else {
      setStatus("idle");
      if (isPrimarySession) {
        useCanvasSessionStore.getState().clearSession();
      }
    }

    return () => {
      // Only cancel when user navigated to a different session/route (avoids aborting history fetch on Strict Mode re-run)
      if (
        currentSessionIdRef.current !== effectSessionId ||
        currentLocationKeyRef.current !== effectLocationKey
      ) {
        cancelRequest();
      }
    };
  }, [
    isPrimarySession,
    sessionId,
    journeyId,
    projectId,
    initialMessage,
    initialFiles?.length ?? 0,
    locationKey,
    cancelRequest,
  ]);

  // Handler for metadata form submission
  const handleMetadataSubmit = useCallback((messageId: string) => {
    setSession((prev) => {
      if (!prev) return prev;

      const messageIndex = prev.messages.findIndex(
        (msg) => msg.id === messageId,
      );
      if (messageIndex === -1) return prev;

      const updatedMessages = [...prev.messages];
      updatedMessages[messageIndex] = {
        ...updatedMessages[messageIndex],
        metadataSubmitted: true,
        isFinal: true,
      };

      const updated = {
        ...prev,
        messages: updatedMessages,
      };

      storeSessionData(updated.sessionId, updated);
      return updated;
    });
  }, []);

  return {
    session,
    status,
    error,
    isLoading: status === "loading",
    initializeSession,
    resumeSession,
    retry,
    sendMessage: sendMessageWithStream,
    isStreaming: activeStreams > 0,
    activeStreams,
    handleMetadataSubmit,
    addFileUploadMessages,
    startTextStreamOnly,
    startUploadStream,
    processSSEMessage,
    clearUploadStreaming,
    discardUploadStreamingBubble,
    failUploadStream,
    appendPPTArtifactMessage,
    addUserMessageOnly,
    addAssistantMessageOnly,
    setSessionJourneyId,
  };
};
