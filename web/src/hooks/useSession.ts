import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import type { ChatSessionHistoryMessage } from '../api/session-api';
import { useGetChatSessionById, useGetChatSessionHistory } from '../api/session-api';
import { extractMetadataFromText } from '../llm-form-engine/formMetadataParser';
import {
  resetMetadataDetector,
  type MetadataDetectionState,
} from '../llm-form-engine/streamMetadataDetector';
import type { FormMetadata } from '../llm-form-engine/types';
import { useCanvasSessionStore } from '../stores/canvasSessionStore';
import { useConversationTitleStore } from '../stores/conversationTitleStore';
import { useStrategyFlowStore } from '../stores/strategyFlowStore';
import { debounce } from '../utils/debounce';
import { storeActiveSession, storeSessionData } from '../utils/sessionStorage';

import { getConversationTitleFromSessionMessages } from './sessionHelpers';
import {
  runInitializeSession,
  runResumeSession,
  type SessionInitResumeContext,
} from './sessionInitResume';
import { getSessionRouteParams } from './sessionRouteParams';
import {
  createHandleSSEComplete,
  createHandleSSEMessage,
  type SessionSSECompleteContext,
  type SessionStreamingContext,
} from './sessionStreaming';
import { createSessionUploadActions, type SessionUploadContext } from './sessionUpload';
import { useSSE, type SSEMessage } from './useSSE';

/**
 * Session state types
 */
export interface SessionData {
  sessionId: string;
  journeyId?: string;
  projectId?: string;
  /** Conversation title (e.g. from API or derived from messages) */
  title?: string | null;
  /** Journey status: journey_started, journey_completed, etc. */
  journeyStatus?: string;
  messages: ChatMessage[];
  canvasState?: unknown;
  metadata?: Record<string, unknown>;
}

export interface StepItem {
  'Step No.': string;
  'Step Name': string;
  Description: string;
  'Pre-Requisite': string | null;
}

export type MessagePart =
  | { type: 'text'; value: string }
  | { type: 'metadata'; value: FormMetadata };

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
  role: 'user' | 'assistant' | 'system';
  content: string; // Kept for backward compatibility, but parts is the source of truth
  parts?: MessagePart[]; // Sequential parts preserving stream order (text + metadata)
  fileUploads?: FileUploadItem[]; // File upload bubbles (file-only flow)
  /** Artifact message (PPT): direct tool invocation result */
  type?: 'artifact';
  artifactType?: 'ppt';
  url?: string;
  fileName?: string;
  timestamp: Date;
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
  /** True when user message created from Home initial flow (text+files); skip duplicate add in ChatPanel */
  isInitialCombined?: boolean;
}

export type SessionStatus = 'idle' | 'loading' | 'ready' | 'error';

const BULLET_LINE_START_TOKENS = new Set(['- ', '-- ', '— ']);
const PHASE_HEADING_START_PATTERN = /^\*\*Phase\b/i;
const CONVERSATION_TITLE_FIELD_PATTERN =
  /<field\b[^>]*name="ConversationTitle"[^>]*value="([^"]+)"[^>]*\/?>(?:<\/field>)?/gi;

const _ensureChunkFormattingForMarkdown = (chunk: string, existingText: string): string => {
  let formattedChunk = chunk;

  if (BULLET_LINE_START_TOKENS.has(formattedChunk)) {
    if (!existingText || existingText.endsWith('\n')) {
      return formattedChunk;
    }
    formattedChunk = `\n${formattedChunk}`;
  }

  // Add newline before double underscore (markdown bold with __)
  // Check if chunk starts with __ and existing text doesn't end with newline
  if (
    formattedChunk.trimStart().startsWith('\u2014') &&
    existingText &&
    !existingText.endsWith('\n')
  ) {
    formattedChunk = `\n${formattedChunk}`;
  }

  const trimmedChunk = formattedChunk.trimStart();
  if (!PHASE_HEADING_START_PATTERN.test(trimmedChunk)) {
    return formattedChunk;
  }

  if (!existingText) {
    return formattedChunk;
  }

  const endsWithBlankLine = /\n\s*\n\s*$/.test(existingText);
  if (endsWithBlankLine) {
    return formattedChunk;
  }

  return existingText.endsWith('\n') ? `\n${formattedChunk}` : `\n\n${formattedChunk}`;
};

const _extractConversationTitleValues = (chunk: string): string[] => {
  if (!chunk) return [];
  const titles: string[] = [];
  for (const match of chunk.matchAll(CONVERSATION_TITLE_FIELD_PATTERN)) {
    const title = match[1]?.trim();
    if (title) titles.push(title);
  }
  return titles;
};

const _stripConversationTitleFields = (chunk: string): string => {
  if (!chunk) return chunk;
  return chunk.replace(CONVERSATION_TITLE_FIELD_PATTERN, '');
};

/**
 * True when the history message is only the ProjectInit HIDDEN metadata (no visible content).
 * Such messages are not rendered in the general flow; we skip them when hydrating from history too.
 */
function isProjectInitHiddenOnlyMessage(apiMessage: ChatSessionHistoryMessage): boolean {
  const content = (apiMessage.content ?? '').trim();
  if (!content) return false;
  // Only metadata block with ProjectInit HIDDEN value="true", no other text
  return /^<metadata>\s*<field\s+name="ProjectInit"\s+type="HIDDEN"\s+value="true"\s*\/?>\s*<\/metadata>$/is.test(
    content
  );
}

/**
 * Derive display file name from document_path (last segment after /).
 * Example: "eng-sandbox1/1430882e-.../Aviation_PHP_Legacy_Architecture_Document.xlsx" -> "Aviation_PHP_Legacy_Architecture_Document.xlsx"
 */
function fileNameFromDocumentPath(documentPath: string | undefined): string {
  if (!documentPath || !documentPath.trim()) return 'document';
  const segments = documentPath.trim().split('/').filter(Boolean);
  return segments.length > 0 ? segments[segments.length - 1]! : 'document';
}

/**
 * Map a history API message to ChatMessage for display. Uses extractMetadataFromText
 * so content with metadata blocks is split into text + metadata parts (same as stream flow).
 * When type is "document", maps to user message with fileUploads using minio_bucket_name and document_path;
 * file name is derived from document_path (last segment). Download is via presigned-url API on demand.
 */
function historyMessageToChatMessage(apiMessage: ChatSessionHistoryMessage): ChatMessage {
  const content = apiMessage.content ?? '';

  // History document type: MinIO bucket + document_path; file name from document_path; download via presigned-url API.
  if (apiMessage.type === 'document') {
    const documentPath = apiMessage.document_path ?? '';
    const fileName = fileNameFromDocumentPath(documentPath || undefined);
    const bucketName = apiMessage.minio_bucket_name ?? '';
    return {
      id: apiMessage.message_id,
      role: apiMessage.role as 'user' | 'assistant' | 'system',
      content,
      fileUploads: [
        {
          fileName,
          uploading: false,
          ...(bucketName && documentPath
            ? { minioBucketName: bucketName, documentPath }
            : {}),
        },
      ],
      parts: content.trim() ? [{ type: 'text', value: content.trim() }] : undefined,
      timestamp: new Date(apiMessage.created_at),
      isFinal: true,
    };
  }

  const { cleanText, metadata } = extractMetadataFromText(content);
  const parts: MessagePart[] = [];
  if (cleanText.trim()) {
    parts.push({ type: 'text', value: cleanText.trim() });
  }
  if (metadata?.metadata) {
    parts.push({ type: 'metadata', value: metadata.metadata });
  }
  return {
    id: apiMessage.message_id,
    role: apiMessage.role,
    content,
    parts: parts.length > 0 ? parts : undefined,
    timestamp: new Date(apiMessage.created_at),
    isFinal: true,
  };
}

interface UseSessionReturn {
  session: SessionData | null;
  status: SessionStatus;
  error: Error | null;
  isLoading: boolean;
  initializeSession: (journeyId?: string, projectId?: string) => Promise<void>;
  resumeSession: (sessionId: string) => Promise<void>;
  retry: () => Promise<void>;
  sendMessage: (content: string) => Promise<void>;
  isStreaming: boolean;
  activeStreams: number;
  handleMetadataSubmit: (messageId: string) => void;
  addFileUploadMessages: (files: File[], content?: string, isInitialCombined?: boolean) => void;
  startTextStreamOnly: (content: string, onStreamComplete?: () => void) => void;
  startUploadStream: () => void;
  processSSEMessage: (event: SSEMessage) => void;
  clearUploadStreaming: () => void;
  failUploadStream: () => void;
  appendPPTArtifactMessage: (presignedUrl: string, key?: string) => void;
  /** Add a user message to chat without calling stream (e.g. for Generate PPT Yes flow) */
  addUserMessageOnly: (content: string) => void;
  /** Add an assistant message to chat without calling stream (e.g. system/agent notifications) */
  addAssistantMessageOnly: (content: string) => void;
}

/**
 * Hook for managing chat sessions
 * Handles initialization, resumption, and state management
 */
export const useSession = (): UseSessionReturn => {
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
  const getChatSessionHistory = useGetChatSessionHistory();
  const [session, setSession] = useState<SessionData | null>(null);
  const [status, setStatus] = useState<SessionStatus>('idle');
  const [error, setError] = useState<Error | null>(null);
  const [_isUploadStreaming, setIsUploadStreaming] = useState(false);
  const [activeStreams, setActiveStreams] = useState(0);

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const abortControllerRef = useRef<AbortController | null>(null);
  const previousLocationRef = useRef<string>('');
  const lastLoadedSessionIdRef = useRef<string | null>(null);
  /** Prevents duplicate resume API calls (e.g. from Strict Mode or effect re-runs) */
  const resumeInProgressRef = useRef<string | null>(null);
  const sessionRef = useRef<SessionData | null>(null);
  const statusRef = useRef<SessionStatus>('idle');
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
  const pendingTextStreamCompleteCallbackRef = useRef<(() => void) | null>(null);
  const streamingBufferRef = useRef<string>(''); // Accumulate streamed content (for backward compatibility)
  const streamingContentRef = useRef<string>(''); // Track progressive content for reliable appending
  const streamingPartsRef = useRef<MessagePart[]>([]); // Sequential parts preserving stream order
  const persistSessionDebouncedRef = useRef<ReturnType<typeof debounce> | null>(null);
  const typingQueueRef = useRef<string[]>([]);
  const isTypingRef = useRef(false);
  const metadataDetectorRef = useRef<MetadataDetectionState | null>(null); // Metadata detection state
  const isInsideJsonBlockRef = useRef<boolean>(false); // Whether currently inside ```json code block
  const streamEndedRef = useRef<boolean>(false); // True once the thinking phase ends (onComplete ran, e.g. after system_generated); keeps thinking loader hidden
  /** Prevents double-run of handleSSEComplete; cleared only after typing queue drains and finalizeStream runs */
  const streamCompletionInProgressRef = useRef<boolean>(false);
  /** Track if this is the first stream for the session - accumulate all chunks before rendering */
  const isFirstStreamRef = useRef<boolean>(true);
  /** Accumulate all chunks for the first stream */
  const firstStreamChunksRef = useRef<string[]>([]);
  /** Refs for resume/init so main effect does not depend on them (avoids cleanup aborting history fetch) */
  const resumeSessionRef = useRef<(id: string) => Promise<void>>(() => Promise.resolve());
  const initializeSessionRef = useRef<() => Promise<void>>(() => Promise.resolve());
  /** Current route/session (updated each render) so effect cleanup only cancels when user navigated away */
  const currentSessionIdRef = useRef<string | undefined>(undefined);
  const currentLocationKeyRef = useRef<string>('');

  const { sessionId, journeyId, projectId, initialMessage, initialFiles, locationState } =
    getSessionRouteParams(location, params, searchParams);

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

    window.addEventListener('online', handleOnline);

    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);

      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Cancel in-flight requests
  const cancelRequest = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const _getChatHistory = getChatSessionHistory;

  // Initialize new session (legacy path - kept for reference)
  const initializeSessionLegacy = useCallback(
    async (journeyIdParam?: string, projectIdParam?: string) => {
      cancelRequest();
      setStatus('loading');
      setError(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        // Check network status
        if (!isOnline) {
          throw new Error('Network is offline. Please check your internet connection.');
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
        setStatus('ready');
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
        if (err instanceof Error && err.message.includes('offline')) {
          const error = new Error('Network is offline. Please check your internet connection.');
          setError(error);
          setStatus('error');
          return;
        }

        const error = err instanceof Error ? err : new Error('Failed to initialize session');
        setError(error);
        setStatus('error');
      } finally {
        if (!controller.signal.aborted) {
          abortControllerRef.current = null;
        }
      }
    },
    [journeyId, projectId, initialMessage, cancelRequest, isOnline, navigate]
  );

  // Resume existing session (legacy path - kept for reference)
  const _resumeSessionLegacy = useCallback(
    async (sessionIdParam: string) => {
      const currentSession = sessionRef.current;
      const currentStatus = statusRef.current;

      // If session already exists and is ready with messages, don't reset it
      if (
        currentSession?.sessionId === sessionIdParam &&
        currentStatus === 'ready' &&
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
      setStatus('loading');
      setError(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        if (!isOnline) {
          throw new Error('Network is offline. Please check your internet connection.');
        }

        // Resolve project_id and journey_ids: validate session via API, fallback to location/params
        let resolvedProjectId: string | undefined = projectId ?? locationState?.projectId;
        let sessionResponse: Awaited<ReturnType<typeof getChatSessionById>> | null = null;
        try {
          sessionResponse = await getChatSessionById(sessionIdParam);
          if (controller.signal.aborted) return;
          resolvedProjectId = sessionResponse.project_id ?? locationState?.projectId ?? projectId;
        } catch {
          // If get-by-id fails (e.g. 404), keep resolvedProjectId from state/params; history may still work
        }

        const historyResponse = await getChatSessionHistory(sessionIdParam);
        if (controller.signal.aborted) return;

        const messages: ChatMessage[] = (historyResponse.messages ?? [])
          .filter((msg) => !isProjectInitHiddenOnlyMessage(msg) && msg.type !== 'visualization')
          .map(historyMessageToChatMessage);

        const resumedSession: SessionData = {
          sessionId: sessionIdParam,
          journeyId,
          projectId: resolvedProjectId,
          title: sessionResponse?.title ?? undefined,
          messages,
          canvasState: currentSession?.canvasState || null,
        };

        setSession(resumedSession);
        setStatus('ready');
        lastLoadedSessionIdRef.current = resumedSession.sessionId;
        isFirstStreamRef.current = true;
        firstStreamChunksRef.current = [];

        // Sync current project, chat session, journey to Zustand so they persist and are available app-wide
        useCanvasSessionStore.getState().setSessionIds({
          projectId: resumedSession.projectId ?? null,
          chatId: resumedSession.sessionId,
          journeyId: resumedSession.journeyId ?? null,
          journeyIds: sessionResponse?.journey_ids ?? locationState?.journey_ids ?? [],
        });

        // Register metadata forms with LLMFormContext so DynamicFormRenderer can find them
        // (streaming flow does this via metadata-detected; hydration must do it explicitly)
        resumedSession.messages.forEach((msg) => {
          const metadataParts =
            msg.parts?.filter(
              (p): p is MessagePart & { type: 'metadata' } => p.type === 'metadata'
            ) ?? [];
          if (metadataParts.length > 0) {
            window.dispatchEvent(
              new CustomEvent('metadata-detected', {
                detail: { messageId: msg.id, metadata: metadataParts.map((p) => p.value) },
              })
            );
          }
        });

        // Emit system_event from history the same way as stream (llm-system-event with detail = payload)
        (historyResponse.messages ?? []).forEach((apiMsg) => {
          const ev = apiMsg.system_event;
          if (ev && typeof ev === 'object') {
            Object.values(ev).forEach((payload) => {
              if (payload != null && typeof payload === 'object') {
                console.log('llm-system-event', payload);
                window.dispatchEvent(new CustomEvent('llm-system-event', { detail: payload }));
              }
            });
          }
        });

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
        if (err instanceof Error && err.message.includes('offline')) {
          const error = new Error('Network is offline. Please check your internet connection.');
          setError(error);
          setStatus('error');
          return;
        }

        // Handle session expiry (404/410) - graceful fallback to new session
        if (err instanceof Error) {
          const isExpired =
            err.message.includes('404') ||
            err.message.includes('410') ||
            err.message.includes('expired') ||
            err.name === 'SessionMismatchError';

          if (isExpired) {
            // Session expired or mismatched - create new session instead
            setError(null);
            setStatus('loading');
            await initializeSessionLegacy();
            return;
          }
        }

        const error = err instanceof Error ? err : new Error('Failed to resume session');
        setError(error);
        setStatus('error');
      } finally {
        if (resumeInProgressRef.current === sessionIdParam) {
          resumeInProgressRef.current = null;
        }
        if (!controller.signal.aborted) {
          abortControllerRef.current = null;
        }
      }
    },
    [journeyId, projectId, locationState?.projectId]
  );

  const initResumeCtx = useMemo(
    (): SessionInitResumeContext => ({
      cancelRequest,
      setStatus,
      setError,
      setSession,
      abortControllerRef,
      getChatSessionById,
      getChatSessionHistory,
      lastLoadedSessionIdRef,
      isFirstStreamRef,
      firstStreamChunksRef,
      resumeInProgressRef,
      sessionRef,
      statusRef,
      storeActiveSession,
      storeSessionData,
    }),
    [cancelRequest, setStatus, setError, setSession, getChatSessionById, getChatSessionHistory]
  );

  const initializeSession = useCallback(
    async (journeyIdParam?: string, projectIdParam?: string) => {
      await runInitializeSession(initResumeCtx, {
        journeyId: journeyIdParam ?? journeyId,
        projectId: projectIdParam ?? projectId,
        isOnline,
      });
    },
    [initResumeCtx, journeyId, projectId, isOnline]
  );

  const resumeSession = useCallback(
    async (sessionIdParam: string) => {
      await runResumeSession(initResumeCtx, {
        sessionIdParam,
        journeyId,
        projectId,
        locationState,
        isOnline,
        onSessionExpired: () =>
          runInitializeSession(initResumeCtx, { journeyId, projectId, isOnline }),
      });
    },
    [initResumeCtx, journeyId, projectId, locationState, isOnline]
  );

  useEffect(() => {
    resumeSessionRef.current = resumeSession;
    initializeSessionRef.current = initializeSession;
  }, [resumeSession, initializeSession]);

  // Keep Zustand canvas session store in sync with current session (e.g. after streaming updates journeyId)
  useEffect(() => {
    if (!session) return;
    useCanvasSessionStore.getState().setSessionIds({
      projectId: session.projectId ?? null,
      chatId: session.sessionId,
      journeyId: session.journeyId ?? null,
    });
  }, [session?.sessionId, session?.projectId, session?.journeyId]);

  // Sync journey_title into store for app-canvas__doc-tab-title: prefer session.title (API), then ConversationTitle from messages.
  // Do not overwrite with null when session exists (stream may have set title before message with metadata was appended).
  useEffect(() => {
    const setConversationTitle = useConversationTitleStore.getState().setConversationTitle;
    if (!session) {
      setConversationTitle(null);
      return;
    }
    const journeyTitle =
      typeof session.title === 'string' && session.title.trim()
        ? session.title.trim()
        : getConversationTitleFromSessionMessages(session.messages);
    if (journeyTitle != null && journeyTitle !== '') {
      setConversationTitle(journeyTitle);
    }
    // When journeyTitle is null/empty but session exists, leave existing store value (set by stream) unchanged
  }, [session?.sessionId, session?.title, session?.messages]);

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
        1000
      ); // Persist every 1 second during streaming (throttled)
    }
    persistSessionDebouncedRef.current(sessionData);
  }, []);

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
    [setSession, setActiveStreams, setIsUploadStreaming]
  );
  const handleSSEComplete = useMemo(
    () => createHandleSSEComplete(sseCompleteCtx),
    [sseCompleteCtx]
  );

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
        const existingContent = targetMessage.content || '';

        // prevent duplicate append when stream finalizing
        let updatedContent = existingContent;

        if (!existingContent.endsWith(nextChunk)) {
          updatedContent = existingContent + nextChunk;
        }

        // 🔥 update parts sequentially
        const lastPart = streamingPartsRef.current[streamingPartsRef.current.length - 1];

        if (lastPart && lastPart.type === 'text') {
          if (!lastPart.value.endsWith(nextChunk)) {
            lastPart.value += nextChunk;
          }
        } else {
          streamingPartsRef.current.push({
            type: 'text',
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
    (payload: { uploading: boolean; objectPath?: string; fileName: string }) => {
      setSession((prev) => {
        if (!prev) return prev;
        // Find last user message with fileUploads
        for (let i = prev.messages.length - 1; i >= 0; i--) {
          const msg = prev.messages[i];
          if (msg.role !== 'user' || !msg.fileUploads?.length) continue;
          // Match first still-uploading file with this name (handles duplicate filenames in one message)
          const idx = msg.fileUploads.findIndex(
            (f) => f.fileName === payload.fileName && f.uploading
          );
          if (idx === -1) continue;
          const updated = [...prev.messages];
          const uploads = [...msg.fileUploads];
          uploads[idx] = {
            ...uploads[idx],
            uploading: payload.uploading,
            objectPath: payload.objectPath,
          };
          updated[i] = { ...msg, fileUploads: uploads };
          const updatedSession = { ...prev, messages: updated };
          storeSessionData(updatedSession.sessionId, updatedSession);
          return updatedSession;
        }
        return prev;
      });
    },
    []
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
    [handleSSEComplete, processTypingQueue, updateLastUploadingFileMessage, setSession]
  );
  const handleSSEMessage = useMemo(() => createHandleSSEMessage(streamingCtx), [streamingCtx]);

  const handleSSEError = useCallback(
    (error: Error) => {
      console.error('SSE stream error:', error);
      // Mark streaming as complete on error
      handleSSEComplete();
    },
    [handleSSEComplete]
  );

  // Use SSE hook for streaming (always call hook, but disable when not needed)
  const { startStream, stopStream } = useSSE({
    chatSessionId: session?.sessionId || '',
    onMessage: handleSSEMessage,
    onComplete: handleSSEComplete,
    onError: handleSSEError,
    enabled: !!session?.sessionId,
  });

  // Enhanced sendMessage that actually starts the stream
  const sendMessageWithStream = useCallback(
    async (content: string) => {
      if (!session?.sessionId || !content.trim()) {
        return;
      }

      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: content.trim(),
        timestamp: new Date(),
      };

      const assistantMessageId = `assistant-${Date.now()}`;
      const assistantMessage: ChatMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: '',
        parts: [], // Initialize parts array for new message
        timestamp: new Date(),
        isStreaming: true,
      };

      // Reset streaming buffer, content ref, parts array, and metadata detector for new message
      streamingBufferRef.current = '';
      streamingContentRef.current = '';
      streamingPartsRef.current = []; // Initialize parts array for new message
      if (metadataDetectorRef.current) {
        resetMetadataDetector(metadataDetectorRef.current);
        metadataDetectorRef.current = null;
      }
      isInsideJsonBlockRef.current = false; // Reset JSON block state
      streamEndedRef.current = false;
      streamingMessageIdRef.current = assistantMessageId;
      // Clear typing queue for new message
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
        setActiveStreams((prev) => prev + 1);
        startStream(content.trim());
      }
    },
    [session, startStream]
  );

  // Start text stream only (no user message) — for combined bootstrap when user message already exists
  const startTextStreamOnly = useCallback(
    (content: string, onStreamComplete?: () => void) => {
      if (!session?.sessionId || !content.trim()) return;

      pendingTextStreamCompleteCallbackRef.current = onStreamComplete ?? null;

      const assistantMessageId = `assistant-${Date.now()}`;
      const assistantMessage: ChatMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: '',
        parts: [],
        timestamp: new Date(),
        isStreaming: true,
      };

      streamingBufferRef.current = '';
      streamingContentRef.current = '';
      streamingPartsRef.current = [];
      if (metadataDetectorRef.current) {
        resetMetadataDetector(metadataDetectorRef.current);
        metadataDetectorRef.current = null;
      }
      isInsideJsonBlockRef.current = false;
      streamEndedRef.current = false;
      streamingMessageIdRef.current = assistantMessageId;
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
      startStream(content.trim());
    },
    [session, startStream]
  );

  // Expose handleSSEMessage for upload response SSE (ChatPanel feeds events from upload POST response)
  const processSSEMessage = useCallback(
    (event: SSEMessage) => {
      const normalizedEvent: SSEMessage =
        (event as { type: string }).type === 'strem_end' ? { ...event, type: 'stream_end' } : event;
      handleSSEMessage(normalizedEvent);
    },
    [handleSSEMessage]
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
    [setSession, setActiveStreams, setIsUploadStreaming]
  );
  const uploadActions = useMemo(() => createSessionUploadActions(uploadCtx), [uploadCtx]);
  const {
    addFileUploadMessages,
    startUploadStream,
    clearUploadStreaming,
    uploadSingleFile,
    failUploadStream,
    appendPPTArtifactMessage,
  } = uploadActions;

  const addUserMessageOnly = useCallback((content: string) => {
    if (!content.trim()) return;
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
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
      role: 'assistant',
      content: content.trim(),
      parts: [
        {
          type: 'text',
          value: content.trim(),
        },
      ],
      timestamp: new Date(),
      isFinal: true,
      isStreaming: false,
    };
    setSession((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, messages: [...prev.messages, assistantMessage] };
      storeSessionData(updated.sessionId, updated);
      return updated;
    });
  }, []);

  // Cleanup streaming on unmount or when sessionId actually changes (not just session object reference)
  const previousSessionIdRef = useRef<string | null>(null);
  useEffect(() => {
    const currentSessionId = session?.sessionId || null;
    const previousSessionId = previousSessionIdRef.current;

    // Only cleanup if sessionId actually changed to a different value (not just object reference)
    if (previousSessionId !== null && previousSessionId !== currentSessionId && currentSessionId) {
      // Session ID changed - stop the old stream
      stopStream();
      streamingMessageIdRef.current = null;
    }

    previousSessionIdRef.current = currentSessionId;

    // Cleanup on unmount
    return () => {
      stopStream();
      streamingMessageIdRef.current = null;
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
    [retry]
  );

  // Auto-retry on 500 errors
  useEffect(() => {
    if (error && lastErrorStatusRef.current === 500 && status === 'error') {
      debouncedRetry();
    }
  }, [error, status, debouncedRetry]);

  // Journey bootstrap: initial message and/or files from Home — ONLY AFTER session exists
  useEffect(() => {
    const hasInitialText = !!initialMessage?.trim();
    const files = initialFilesRef.current;
    const hasInitialFiles = (files?.length ?? 0) > 0;

    if (
      status !== 'ready' ||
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
      const content = initialMessage ?? '';
      initialFilesRef.current = null;

      navigate(location.pathname + location.search, {
        replace: true,
        state: { sessionId: session.sessionId, initialMessage: initialMessage || undefined },
      });

      // 1️⃣ Create ONLY ONE user message (content + files); skip ChatPanel duplicate
      addFileUploadMessages(filesToUpload, content, true);

      // 2️⃣ Upload API only — message param on first file; upload SSE handles message + file response
      startUploadStream();
      (async () => {
        try {
          for (let i = 0; i < filesToUpload.length; i++) {
            await uploadSingleFile(
              filesToUpload[i],
              session.sessionId,
              session.projectId,
              i === 0 ? content : undefined
            );
          }
        } catch (err) {
          console.error('Failed to upload initial files:', err);
          failUploadStream();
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
        (msg) => msg.role === 'user' && msg.content === initialMessage
      );
      if (!messageExists) {
        sendMessageWithStream(initialMessage ?? '').catch((err) => {
          console.error('Failed to send initial message:', err);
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
        state: { sessionId: session.sessionId },
      });

      const content = '';
      const filesList = files ?? [];
      addFileUploadMessages(filesList, content);
      startUploadStream();
      (async () => {
        try {
          for (const file of filesList) {
            await uploadSingleFile(file, session.sessionId, session.projectId);
          }
        } catch (err) {
          console.error('Failed to upload initial files:', err);
          failUploadStream();
        } finally {
          clearUploadStreaming();
        }
      })();
    }
  }, [
    status,
    session,
    initialMessage,
    addFileUploadMessages,
    startUploadStream,
    startTextStreamOnly,
    uploadSingleFile,
    failUploadStream,
    clearUploadStreaming,
    navigate,
    location.pathname,
    location.search,
    sendMessageWithStream,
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
      // Clear React Flow canvas so we don't show the previous journey when navigating (back, home, or recent session)
      useStrategyFlowStore.getState().setDocument(null);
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
      // Always load from history when we have a sessionId (playground URL).
      // - Refresh or sidebar: history returns messages, we show them; initial message effect does not resend (guard).
      // - New chat from home: history returns empty, we set empty session, then initial message effect sends once.
      resumeSessionRef.current(sessionId);
    } else if (journeyId || projectId) {
      initializeSessionRef.current();
    } else {
      setStatus('idle');
      useCanvasSessionStore.getState().clearSession();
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

      const messageIndex = prev.messages.findIndex((msg) => msg.id === messageId);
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
    isLoading: status === 'loading',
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
    failUploadStream,
    appendPPTArtifactMessage,
    addUserMessageOnly,
    addAssistantMessageOnly,
  };
};
