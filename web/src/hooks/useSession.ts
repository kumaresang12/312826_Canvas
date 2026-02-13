import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { extractAllMetadataBlocks } from '../llm-form-engine/formMetadataParser';
import {
  createMetadataDetector,
  resetMetadataDetector,
  type MetadataDetectionState,
} from '../llm-form-engine/streamMetadataDetector';
import { debounce } from '../utils/debounce';
import { getSessionData, storeActiveSession, storeSessionData } from '../utils/sessionStorage';
import type { StrategyFlowDocument } from '../utils/journeyFlowTypes';
import { processStreamedJSON } from '../utils/streamDecoder';

import { useSSE, type SSEMessage } from './useSSE';

/**
 * Session state types
 */
export interface SessionData {
  sessionId: string;
  journeyId?: string;
  projectId?: string;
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

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  isStreaming?: boolean; // Indicates if message is currently being streamed
  preMetadataText?: string; // Text that appears before metadata in stream
  postMetadataText?: string; // Text that appears after metadata in stream
  structuredData?: {
    steps?: StepItem[];
    /** Full strategy flow document (phases, steps, edges) – when set, canvas can load it */
    strategyFlow?: StrategyFlowDocument;
    /** Journey event: when set, UI triggers API to fetch journey details and load canvas (e.g. journey_created, journey_updated) */
    journeyEvent?: {
      type: 'journey_created' | 'journey_updated';
      journeyId: string;
      phaseId?: string;
    };
  };
}

export type SessionStatus = 'idle' | 'loading' | 'ready' | 'error';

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
}

/**
 * Hook for managing chat sessions
 * Handles initialization, resumption, and state management
 */
export const useSession = (): UseSessionReturn => {
  const params = useParams<{ sessionId?: string; journeyId?: string; projectId?: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState<SessionData | null>(null);
  const [status, setStatus] = useState<SessionStatus>('idle');
  const [error, setError] = useState<Error | null>(null);

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const abortControllerRef = useRef<AbortController | null>(null);
  const previousLocationRef = useRef<string>('');
  const lastErrorStatusRef = useRef<number | null>(null);
  const streamingMessageIdRef = useRef<string | null>(null);
  const initialMessageTriggeredRef = useRef(false);
  const streamingBufferRef = useRef<string>(''); // Accumulate streamed content
  const streamingContentRef = useRef<string>(''); // Track progressive content for reliable appending
  const persistSessionDebouncedRef = useRef<ReturnType<typeof debounce> | null>(null);
  const typingQueueRef = useRef<string[]>([]);
  const isTypingRef = useRef(false);
  const metadataDetectorRef = useRef<MetadataDetectionState | null>(null); // Metadata detection state
  const preMetadataTextRef = useRef<string>(''); // Text before metadata
  const postMetadataTextRef = useRef<string>(''); // Text after metadata
  const metadataBufferRef = useRef<string>(''); // Accumulated metadata content
  const isCapturingMetadataRef = useRef<boolean>(false); // Whether currently capturing metadata
  const isMetadataCompleteRef = useRef<boolean>(false); // Whether metadata block is complete
  const isInsideJsonBlockRef = useRef<boolean>(false); // Whether currently inside ```json code block

  // Extract route params
  const journeyId = params.journeyId || searchParams.get('journeyId') || undefined;
  const projectId = params.projectId || searchParams.get('projectId') || undefined;

  // Get sessionId and initial message from navigation state (preferred) or URL query param (fallback)
  const locationState = location.state as { sessionId?: string; initialMessage?: string } | null;
  const sessionId =
    locationState?.sessionId || params.sessionId || searchParams.get('sessionId') || undefined;
  const initialMessage =
    locationState?.initialMessage || searchParams.get('initialMessage') || undefined;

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

  // Initialize new session
  const initializeSession = useCallback(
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

        // If initialMessage is in navigation state or URL, add it as first user message
        if (initialMessage) {
          messages.push({
            id: `user-${Date.now()}`,
            role: 'user',
            content: initialMessage,
            timestamp: new Date(),
          });
        }

        const newSession: SessionData = {
          sessionId: `session-${Date.now()}`,
          journeyId: journeyIdParam || journeyId,
          projectId: projectIdParam || projectId,
          messages,
          canvasState: null,
        };

        setSession(newSession);
        setStatus('ready');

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

  // Resume existing session
  const resumeSession = useCallback(
    async (sessionIdParam: string) => {
      // If session already exists and is ready with messages, don't reset it
      // This prevents infinite loops and preserves user's messages
      if (
        session?.sessionId === sessionIdParam &&
        status === 'ready' &&
        session.messages &&
        session.messages.length > 0
      ) {
        return;
      }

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
        // const response = await fetch(`/api/chat/sessions/${sessionIdParam}`, {
        //   signal: controller.signal,
        // });
        // if (!response.ok) {
        //   // Handle 401/403 - redirect to login
        //   if (response.status === 401 || response.status === 403) {
        //     navigate('/login', { replace: true });
        //     return;
        //   }
        //   if (response.status === 404 || response.status === 410) {
        //     // Session expired or not found - fallback to new session
        //     throw new SessionExpiredError('Session expired or not found');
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

        // TODO: Validate session belongs to current journey
        // if (data.journeyId && journeyId && data.journeyId !== journeyId) {
        //   const error = new Error('Session does not belong to current journey');
        //   error.name = 'SessionMismatchError';
        //   throw error;
        // }

        // Get current initialMessage from location state to ensure we have the latest value
        // This is important because initialMessage might not be in the closure when resumeSession is called
        const currentInitialMessage =
          initialMessage ||
          ((location.state as { initialMessage?: string } | null)?.initialMessage ?? undefined);

        // Check if session already exists and has messages - if so, preserve them
        // This prevents overwriting the user's initial message when resumeSession is called multiple times
        const existingMessages =
          session?.sessionId === sessionIdParam && session?.messages?.length > 0
            ? session.messages
            : [];

        // Build messages array
        // If session already has messages, preserve them (don't reset)
        // Otherwise, start with empty array
        const messages: ChatMessage[] = existingMessages.length > 0 ? [...existingMessages] : [];

        // Add default assistant message ONLY if:
        // 1. No existing messages (we're starting fresh)
        // 2. No initial message is provided (user hasn't entered a message from HomePage)
        // If initialMessage exists or messages already exist, we should NOT add the default message
        // This prevents the default message from overwriting the user's initial prompt
        if (messages.length === 0 && !currentInitialMessage) {
          messages.push({
            id: '1',
            role: 'assistant',
            content:
              "I see you're currently working with the Citibank account. Would you like help identifying the next best strategic move for this client?",
            timestamp: new Date(),
          });
        }

        const resumedSession: SessionData = {
          sessionId: sessionIdParam,
          journeyId,
          projectId,
          messages,
          canvasState: session?.canvasState || null,
        };

        setSession(resumedSession);
        setStatus('ready');

        // Store session for page refresh recovery
        storeActiveSession({
          sessionId: resumedSession.sessionId,
          journeyId: resumedSession.journeyId,
          projectId: resumedSession.projectId,
          timestamp: Date.now(),
        });
        storeSessionData(resumedSession.sessionId, resumedSession);
      } catch (err) {
        if (controller.signal.aborted) return;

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
            await initializeSession();
            return;
          }
        }

        const error = err instanceof Error ? err : new Error('Failed to resume session');
        setError(error);
        setStatus('error');
      } finally {
        if (!controller.signal.aborted) {
          abortControllerRef.current = null;
        }
      }
    },
    [
      journeyId,
      projectId,
      cancelRequest,
      initializeSession,
      isOnline,
      navigate,
      initialMessage,
      location,
      session,
      status,
    ]
  );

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

  // SSE completion handler - must be defined before handleSSEMessage
  const handleSSEComplete = useCallback(() => {
    const messageId = streamingMessageIdRef.current;

    if (!session || !messageId) return;

    // 🚨 DO NOT clear queue here
    // let typing finish naturally

    const finalizeStream = () => {
      // Process any remaining complete metadata in buffer before clearing
      // CRITICAL: Only parse complete metadata blocks (those with closing </metadata> tag)
      const metadataBuffer = metadataBufferRef.current;
      if (
        metadataBuffer &&
        metadataBuffer.includes('<metadata>') &&
        metadataBuffer.includes('</metadata>')
      ) {
        try {
          const allBlocks = extractAllMetadataBlocks(metadataBuffer);

          if (allBlocks.length > 0 && messageId) {
            const validMetadata = allBlocks
              .map((b) => b.metadata)
              .filter((metadata) => metadata !== null && metadata !== undefined);

            if (validMetadata.length > 0) {
              // Dispatch event for any remaining complete metadata blocks
              window.dispatchEvent(
                new CustomEvent('metadata-detected', {
                  detail: {
                    messageId,
                    metadata: validMetadata,
                  },
                })
              );
            }
          }
        } catch (error) {
          console.error('Failed to parse remaining metadata block on stream end:', error);
        }
      }

      setSession((prev) => {
        if (!prev) return prev;

        const messageIndex = prev.messages.findIndex((msg) => msg.id === messageId);

        if (messageIndex === -1) {
          console.warn('handleSSEComplete: message not found', messageId);
          return prev;
        }

        const currentMessage = prev.messages[messageIndex];
        const updatedMessages = [...prev.messages];

        // Get final pre and post metadata text from refs
        // CRITICAL: Text buffers should already be clean (metadata never added during streaming)
        // But add safety check to ensure no metadata tags leaked in
        // CRITICAL: Do NOT trim or add spaces - use exact concatenation
        // Let backend formatting control layout, only remove metadata tags
        const finalPreMetadataText = preMetadataTextRef.current.replace(
          /<metadata[\s\S]*?<\/metadata>/gi,
          ''
        );
        const finalPostMetadataText = postMetadataTextRef.current.replace(
          /<metadata[\s\S]*?<\/metadata>/gi,
          ''
        );
        const combinedText = finalPreMetadataText + finalPostMetadataText;

        // Remove metadata tags from buffer for display (keep original for processing)
        // Use streamingBufferRef.current instead of undefined 'buffer' variable
        // CRITICAL: Do NOT trim - preserve exact formatting from backend
        const buffer = streamingBufferRef.current;
        const cleanBuffer = buffer.replace(/<metadata>[\s\S]*?<\/metadata>/gi, '');

        // Only try to parse JSON if there's actual content (not just metadata)
        // AND if it looks like JSON (starts with [ or {)
        const trimmedBuffer = cleanBuffer.trim();
        const looksLikeJSON = trimmedBuffer.startsWith('[') || trimmedBuffer.startsWith('{');

        if (cleanBuffer.length > 0 && looksLikeJSON) {
          // Process final response: decode and parse JSON
          const parseResult = processStreamedJSON(cleanBuffer);

          if (parseResult.success && parseResult.data) {
            // Check if it's a steps array
            const data = parseResult.data;
            if (
              Array.isArray(data) &&
              data.length > 0 &&
              typeof data[0] === 'object' &&
              'Step No.' in data[0]
            ) {
              // It's a steps array - store as structured data
              updatedMessages[messageIndex] = {
                ...currentMessage,
                content: '', // Don't show raw JSON
                preMetadataText: finalPreMetadataText,
                postMetadataText: finalPostMetadataText,
                isStreaming: false,
                structuredData: {
                  steps: data as StepItem[],
                },
              };
            } else if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
              // Object: may contain strategyFlow or journeyEvent for chat → canvas
              const obj = data as Record<string, unknown>;
              const structuredData: ChatMessage['structuredData'] = {};
              if (obj.strategyFlow && typeof obj.strategyFlow === 'object') {
                structuredData.strategyFlow = obj.strategyFlow as StrategyFlowDocument;
              }
              // Chat panel emit shape: { event: "journey_creation", id, message }
              if (obj.event === 'journey_creation' && typeof obj.id === 'string' && obj.id.length > 0) {
                structuredData.journeyEvent = {
                  type: 'journey_created',
                  journeyId: obj.id,
                };
              } else if (
                obj.journeyEvent &&
                typeof obj.journeyEvent === 'object' &&
                typeof (obj.journeyEvent as { journeyId?: string }).journeyId === 'string'
              ) {
                const je = obj.journeyEvent as { type?: string; journeyId: string; phaseId?: string };
                if (je.type === 'journey_created' || je.type === 'journey_updated') {
                  structuredData.journeyEvent = {
                    type: je.type,
                    journeyId: je.journeyId,
                    phaseId: je.phaseId,
                  };
                }
              }
              const hasStructured = Object.keys(structuredData).length > 0;
              const hasSeparateMetadata = finalPreMetadataText || finalPostMetadataText;
              const rawContent = hasSeparateMetadata
                ? finalPreMetadataText.replace(/<metadata>[\s\S]*?<\/metadata>/gi, '').trim()
                : (combinedText || cleanBuffer)
                    .replace(/<metadata>[\s\S]*?<\/metadata>/gi, '')
                    .trim();
              // When chat sends journey_creation, show message in bubble; otherwise avoid blank bubbles by using rawContent or a default
              const messageFromObj =
                obj.event === 'journey_creation' && typeof obj.message === 'string'
                  ? obj.message.trim()
                  : '';
              const displayContent = hasStructured
                ? messageFromObj || rawContent || 'Update received.'
                : rawContent;
              updatedMessages[messageIndex] = {
                ...currentMessage,
                content: displayContent,
                preMetadataText: finalPreMetadataText,
                postMetadataText: finalPostMetadataText,
                isStreaming: false,
                ...(hasStructured ? { structuredData } : {}),
              };
            } else {
              // Not steps or event object - store as regular content (without metadata tags)
              const hasSeparateMetadata = finalPreMetadataText || finalPostMetadataText;

              // CRITICAL: Preserve existing content from streaming - don't overwrite with empty refs
              // CRITICAL: Use exact concatenation - no trimming, no spaces
              const existingContent = currentMessage.content || '';
              const contentFromRefs = hasSeparateMetadata
                ? finalPreMetadataText.replace(/<metadata>[\s\S]*?<\/metadata>/gi, '')
                : (combinedText || cleanBuffer).replace(/<metadata>[\s\S]*?<\/metadata>/gi, '');

              // Use existing content if available, otherwise use refs
              // This prevents message from disappearing when system_generated appears
              const finalContent = existingContent || contentFromRefs;

              updatedMessages[messageIndex] = {
                ...currentMessage,
                content: finalContent,
                preMetadataText: finalPreMetadataText || currentMessage.preMetadataText,
                postMetadataText: finalPostMetadataText || currentMessage.postMetadataText,
                isStreaming: false,
              };
            }
          } else {
            // Parsing failed - show raw buffer (decoded, without metadata)
            // Don't log warning for non-JSON content that we tried to parse
            // If we have separate pre/post metadata text, only use pre-metadata in content
            const hasSeparateMetadata = finalPreMetadataText || finalPostMetadataText;

            // CRITICAL: Preserve existing content from streaming - don't overwrite with empty refs
            // CRITICAL: Use exact concatenation - no trimming, no spaces
            const existingContent = currentMessage.content || '';
            const contentFromRefs = hasSeparateMetadata
              ? finalPreMetadataText.replace(/<metadata>[\s\S]*?<\/metadata>/gi, '')
              : (combinedText || cleanBuffer).replace(/<metadata>[\s\S]*?<\/metadata>/gi, '');

            // Use existing content if available, otherwise use refs
            // This prevents message from disappearing when system_generated appears
            const finalContent = existingContent || contentFromRefs;

            updatedMessages[messageIndex] = {
              ...currentMessage,
              content: finalContent,
              preMetadataText: finalPreMetadataText || currentMessage.preMetadataText,
              postMetadataText: finalPostMetadataText || currentMessage.postMetadataText,
              isStreaming: false,
            };
          }
        } else {
          // Buffer is empty, only contains metadata, or is plain text (not JSON)
          // If we have separate pre/post metadata text, only use pre-metadata in content
          const hasSeparateMetadata = finalPreMetadataText || finalPostMetadataText;

          // CRITICAL: Preserve existing content if available, otherwise use refs
          // If message already has content from streaming, preserve it
          // This prevents message from disappearing when system_generated appears
          // CRITICAL: Use exact concatenation - no trimming, no spaces
          const existingContent = currentMessage.content || '';
          const contentFromRefs = hasSeparateMetadata
            ? finalPreMetadataText.replace(/<metadata>[\s\S]*?<\/metadata>/gi, '')
            : (combinedText || cleanBuffer).replace(/<metadata>[\s\S]*?<\/metadata>/gi, '');

          // Use existing content if it exists and is longer, otherwise use refs
          // This ensures we don't lose content when system_generated appears
          const finalContent =
            existingContent.length > contentFromRefs.length ? existingContent : contentFromRefs;

          updatedMessages[messageIndex] = {
            ...currentMessage,
            content: finalContent || existingContent, // Fallback to existing if both empty
            preMetadataText: finalPreMetadataText || currentMessage.preMetadataText,
            postMetadataText: finalPostMetadataText || currentMessage.postMetadataText,
            isStreaming: false,
          };
        }

        const updated = {
          ...prev,
          messages: updatedMessages,
        };

        storeSessionData(updated.sessionId, updated);
        return updated;
      });

      // Clear refs after finalization
      streamingMessageIdRef.current = null;
      streamingBufferRef.current = '';
      streamingContentRef.current = '';

      // Reset metadata tracking refs
      preMetadataTextRef.current = '';
      postMetadataTextRef.current = '';
      metadataBufferRef.current = '';
      isCapturingMetadataRef.current = false;
      isMetadataCompleteRef.current = false;
      isInsideJsonBlockRef.current = false; // Reset JSON block state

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
  }, [session]);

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

        let messageId = streamingMessageIdRef.current;
        let messageIndex = -1;

        if (messageId) {
          messageIndex = prev.messages.findIndex((msg) => msg.id === messageId);
        }

        if (messageIndex === -1) {
          for (let i = prev.messages.length - 1; i >= 0; i--) {
            const msg = prev.messages[i];
            if (msg.role === 'assistant' && msg.isStreaming) {
              messageIndex = i;
              messageId = msg.id;
              streamingMessageIdRef.current = messageId;
              break;
            }
          }
        }

        if (messageIndex === -1) return prev;

        const targetMessage = prev.messages[messageIndex];

        // Update appropriate text field based on metadata state
        const updatedMessage = {
          ...targetMessage,
          isStreaming: true,
        };

        // Remove any metadata tags from the chunk before adding to text
        const cleanChunk = nextChunk.replace(/<metadata>[\s\S]*?<\/metadata>/gi, '');

        // Safe merge helper: adds space only when needed to prevent word sticking
        // but preserves list formatting (e.g., "1. " + "Start" stays as "1. Start")
        const safeMerge = (prev: string, chunk: string): string => {
          if (!prev) return chunk;

          // Don't add space if:
          // - Previous text already ends with space
          // - Chunk starts with space
          // - Chunk starts with newline
          // - Previous text ends with newline (preserves list formatting)
          const needsSpace =
            !prev.endsWith(' ') &&
            !prev.endsWith('\n') &&
            !chunk.startsWith(' ') &&
            !chunk.startsWith('\n');

          return prev + (needsSpace ? ' ' : '') + chunk;
        };

        if (isMetadataCompleteRef.current) {
          // After metadata - update postMetadataText
          updatedMessage.postMetadataText = safeMerge(
            targetMessage.postMetadataText || '',
            cleanChunk
          );
          // Also update content for backward compatibility (combined for display, without metadata)
          // CRITICAL: Use safe merge - no newlines, smart spacing only when needed
          const preText = (targetMessage.preMetadataText || '').replace(
            /<metadata>[\s\S]*?<\/metadata>/gi,
            ''
          );
          const postText = (targetMessage.postMetadataText || '').replace(
            /<metadata>[\s\S]*?<\/metadata>/gi,
            ''
          );
          updatedMessage.content = safeMerge(preText + postText, cleanChunk);
        } else {
          // Before metadata - update preMetadataText
          updatedMessage.preMetadataText = safeMerge(
            targetMessage.preMetadataText || '',
            cleanChunk
          );
          // Also update content for backward compatibility (without metadata)
          // CRITICAL: Use safe merge - no newlines, smart spacing only when needed
          const preText = (targetMessage.preMetadataText || '').replace(
            /<metadata>[\s\S]*?<\/metadata>/gi,
            ''
          );
          updatedMessage.content = safeMerge(preText, cleanChunk);
        }

        const updatedMessages = [
          ...prev.messages.slice(0, messageIndex),
          updatedMessage,
          ...prev.messages.slice(messageIndex + 1),
        ];

        // 🔥 IMPORTANT: new session object identity
        return {
          ...prev,
          messages: updatedMessages,
        };
      });

      // Typing speed - 18ms for natural typing effect
      setTimeout(typeNext, 18);
    };

    typeNext();
  }, []);

  // SSE integration for streaming responses
  const handleSSEMessage = useCallback(
    (sseMessage: SSEMessage) => {
      // SSE chunk received for processing

      if (!session) {
        console.warn('handleSSEMessage called but no session');
        return;
      }

      // Handle system_generated events - emit global event and skip chat rendering
      // CRITICAL: system_generated must NOT modify chat message state
      // It must NOT: append to message, create new message, finalize streaming message,
      // clear streaming message, change isStreaming flag
      if (sseMessage.type === 'system_generated' && sseMessage.metadata) {
        // Debug logging: Log before emitting
        console.info('🚀 LLM SYSTEM EVENT EMITTED:', sseMessage.metadata);

        // Emit global event for other components to handle
        window.dispatchEvent(
          new CustomEvent('llm-system-event', {
            detail: sseMessage.metadata,
          })
        );
        // CRITICAL: Return immediately - DO NOT TOUCH CHAT STATE
        // Do NOT modify messages, streaming state, or any refs
        return;
      }

      // Handle stream_end - process accumulated buffer immediately
      if (sseMessage.type === 'stream_end') {
        // Reset JSON block state on stream end
        isInsideJsonBlockRef.current = false;
        handleSSEComplete();
        return;
      }

      // Handle content chunks - progressive rendering with typing effect + metadata detection
      if (sseMessage.type === 'content' && sseMessage.content) {
        const chunk = sseMessage.content;
        const trimmed = chunk.trim();

        // CRITICAL: Check for ```json code blocks - ignore completely
        // This must run BEFORE any other processing
        // Step 3: Detect start of JSON block
        if (chunk.includes('```json')) {
          isInsideJsonBlockRef.current = true;
          // Check if closing ``` is in the same chunk (edge case)
          const jsonStartIndex = chunk.indexOf('```json');
          const afterJsonStart = chunk.substring(jsonStartIndex + '```json'.length);
          // Check if closing tag appears after the opening tag in same chunk
          if (afterJsonStart.trim().startsWith('```')) {
            // Closing ``` found in same chunk - reset flag immediately
            isInsideJsonBlockRef.current = false;
          }
          // Ignore this chunk completely - do NOT append to message text
          return;
        }

        // Step 4: Detect end of JSON block
        // Closing tag may arrive as "```" or "``` " (with spaces)
        // So detection must check if trimmed starts with ```
        if (isInsideJsonBlockRef.current && trimmed.startsWith('```')) {
          // Found closing ``` - stop ignoring
          isInsideJsonBlockRef.current = false;
          // Ignore this chunk (the closing tag itself) - do NOT render closing tag
          return;
        }

        // Step 5: Ignore only JSON content (while inside block)
        if (isInsideJsonBlockRef.current) {
          // Still inside JSON block - ignore this chunk completely
          return;
        }

        // Step 6: Resume normal rendering (text before/after JSON block)

        // Accumulate in buffer for final processing
        streamingBufferRef.current += chunk;

        // Initialize metadata detector if not already initialized
        if (!metadataDetectorRef.current) {
          metadataDetectorRef.current = createMetadataDetector();
        }

        // Check for metadata start (handle tokenized metadata across chunks)
        // Check both current chunk and combined buffer to catch split tags
        const combinedBuffer = metadataBufferRef.current + chunk;
        const hasMetadataStart =
          chunk.includes('<metadata') ||
          chunk.includes('<metadata>') ||
          combinedBuffer.includes('<metadata') ||
          combinedBuffer.includes('<metadata>');

        let textBeforeMetadata = '';
        let metadataStartIndex = -1;

        if (hasMetadataStart && !isCapturingMetadataRef.current) {
          // Find where metadata starts in this chunk
          metadataStartIndex = chunk.indexOf('<metadata');
          if (metadataStartIndex === -1) {
            metadataStartIndex = chunk.indexOf('<metadata>');
          }

          if (metadataStartIndex !== -1) {
            // Extract text before <metadata> tag
            textBeforeMetadata = chunk.substring(0, metadataStartIndex);
            // Extract metadata part (from <metadata> to end of chunk, will be completed in subsequent chunks)
            const metadataPart = chunk.substring(metadataStartIndex);
            metadataBufferRef.current += metadataPart;
          } else {
            // Metadata start is in combined buffer but not in this chunk alone
            // This means previous chunks had partial metadata start
            metadataBufferRef.current += chunk;
          }

          isCapturingMetadataRef.current = true;
        }

        // CRITICAL: Do NOT parse metadata during streaming
        // processStreamChunk was parsing partial metadata and overwriting fields
        // We will parse ONLY when </metadata> tag is received (complete block)

        // Check for metadata end (handle tokenized metadata across chunks)
        // If we just detected metadata start in this chunk, check the metadata part, not the whole chunk
        const chunkToCheckForEnd =
          metadataStartIndex !== -1 ? chunk.substring(metadataStartIndex) : chunk;
        const hasMetadataEnd =
          chunkToCheckForEnd.includes('</metadata>') || combinedBuffer.includes('</metadata>');
        let textAfterMetadata = '';
        let chunkProcessed = false;

        if (hasMetadataEnd && isCapturingMetadataRef.current) {
          // Find where metadata ends in the chunk (accounting for potential split at start)
          let metadataEndIndex = chunk.indexOf('</metadata>');
          if (metadataEndIndex === -1 && metadataStartIndex !== -1) {
            // Check in the metadata part only
            const relativeEndIndex = chunkToCheckForEnd.indexOf('</metadata>');
            if (relativeEndIndex !== -1) {
              metadataEndIndex = metadataStartIndex + relativeEndIndex;
            }
          }

          if (metadataEndIndex !== -1) {
            // Extract text after </metadata> tag
            const afterTagIndex = metadataEndIndex + '</metadata>'.length;
            textAfterMetadata = chunk.substring(afterTagIndex);

            // Handle the part before end tag
            if (metadataStartIndex !== -1) {
              // Chunk was split at start - add the metadata portion (from start to end) to buffer
              const metadataPart = chunk.substring(metadataStartIndex, afterTagIndex);
              // We already added from metadataStartIndex to end of chunk above, so we need to adjust
              // Remove what we added and add the correct portion
              const previouslyAdded = chunk.substring(metadataStartIndex);
              metadataBufferRef.current = metadataBufferRef.current.slice(
                0,
                -previouslyAdded.length
              );
              metadataBufferRef.current += metadataPart;
            } else {
              // Normal case - add part before and including </metadata> to metadata buffer
              const chunkBeforeEnd = chunk.substring(0, afterTagIndex);
              metadataBufferRef.current += chunkBeforeEnd;
            }
            chunkProcessed = true; // Mark that we've handled this chunk

            // CRITICAL: Parse and dispatch metadata immediately when complete
            // Do NOT wait for stream_end
            const completeMetadataBuffer = metadataBufferRef.current;
            if (
              completeMetadataBuffer.includes('<metadata>') &&
              completeMetadataBuffer.includes('</metadata>')
            ) {
              try {
                // Get messageId from ref (required for event dispatch)
                const messageId = streamingMessageIdRef.current;
                const allBlocks = extractAllMetadataBlocks(completeMetadataBuffer);

                if (allBlocks.length > 0 && messageId) {
                  const validMetadata = allBlocks
                    .map((b) => b.metadata)
                    .filter((metadata) => metadata !== null && metadata !== undefined);

                  if (validMetadata.length > 0) {
                    // Dispatch event immediately when metadata completes
                    window.dispatchEvent(
                      new CustomEvent('metadata-detected', {
                        detail: {
                          messageId,
                          metadata: validMetadata,
                        },
                      })
                    );
                  }
                }
              } catch (error) {
                console.error('Failed to parse complete metadata block:', error);
              }
            }
          } else {
            // Metadata end is in combined buffer but not in this chunk alone
            // Add entire chunk (or remaining part) to metadata buffer
            if (metadataStartIndex !== -1) {
              // Already added metadata part above, nothing more to do
              chunkProcessed = true;
            } else {
              metadataBufferRef.current += chunk;
              chunkProcessed = true;
            }
          }

          // CRITICAL: Reset metadata capture state immediately when metadata ends
          // This ensures subsequent chunks are routed to post-metadata text
          isCapturingMetadataRef.current = false;
          isMetadataCompleteRef.current = true;

          // Debug logging to confirm state reset
          console.info('Metadata ended, state reset:', {
            isCapturing: isCapturingMetadataRef.current,
            isComplete: isMetadataCompleteRef.current,
          });
        } else if (metadataStartIndex !== -1 && !hasMetadataEnd) {
          // Chunk contains metadata start but not end - already handled above
          chunkProcessed = true;
        }

        // Handle text before metadata start tag (if chunk contained the opening tag)
        // CRITICAL: Only add CLEAN text - ensure no metadata tags leak in
        if (textBeforeMetadata) {
          const cleanTextBefore = textBeforeMetadata.replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
          if (cleanTextBefore) {
            preMetadataTextRef.current += cleanTextBefore;
            // Push to typing queue for display
            typingQueueRef.current.push(cleanTextBefore);
            processTypingQueue();
          }
        }

        // Route chunk to appropriate buffer based on metadata state
        // CRITICAL: After metadata ends, ALL subsequent chunks must be routed to post-metadata text
        // Skip only if chunk was already fully processed (contains metadata start/end and was split)
        if (!chunkProcessed) {
          // Debug logging to track metadata state
          console.info('metadata mode:', {
            isCapturing: isCapturingMetadataRef.current,
            isComplete: isMetadataCompleteRef.current,
            chunk: chunk.substring(0, 50),
          });

          if (isCapturingMetadataRef.current) {
            // DURING metadata - accumulate in metadata buffer (don't display)
            metadataBufferRef.current += chunk;
            // Do NOT push to typing queue - metadata should not appear in chat
          } else if (isMetadataCompleteRef.current) {
            // AFTER metadata - add to post-metadata text
            // This handles all chunks after metadata ends
            postMetadataTextRef.current += chunk;
            // Push to typing queue for display
            typingQueueRef.current.push(chunk);
            processTypingQueue();
          } else {
            // BEFORE metadata - add to pre-metadata text
            preMetadataTextRef.current += chunk;
            // Push to typing queue for display
            typingQueueRef.current.push(chunk);
            processTypingQueue();
          }
        }
        // Note: If chunk contains metadata start, it was already handled above
        // when metadataStartIndex was set and chunk was processed accordingly

        // Handle text after metadata end tag (if chunk contained the closing tag)
        // CRITICAL: Only add CLEAN text - ensure no metadata tags leak in
        if (textAfterMetadata) {
          const cleanTextAfter = textAfterMetadata.replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
          if (cleanTextAfter) {
            postMetadataTextRef.current += cleanTextAfter;
            // Push to typing queue for display
            typingQueueRef.current.push(cleanTextAfter);
            processTypingQueue();
          }
        }
      }
    },
    [session, handleSSEComplete, processTypingQueue]
  );

  const handleSSEError = useCallback(
    (error: Error) => {
      console.error('SSE stream error:', error);
      // Mark streaming as complete on error
      handleSSEComplete();
    },
    [handleSSEComplete]
  );

  // Use SSE hook for streaming (always call hook, but disable when not needed)
  const { isStreaming, startStream, stopStream } = useSSE({
    projectId: session?.projectId || projectId || '',
    chatSessionId: session?.sessionId || '',
    onMessage: handleSSEMessage,
    onComplete: handleSSEComplete,
    onError: handleSSEError,
    enabled: !!session?.sessionId && !!(session?.projectId || projectId),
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
        timestamp: new Date(),
        isStreaming: true,
      };

      // Reset streaming buffer, content ref, and metadata detector for new message
      streamingBufferRef.current = '';
      streamingContentRef.current = '';
      if (metadataDetectorRef.current) {
        resetMetadataDetector(metadataDetectorRef.current);
        metadataDetectorRef.current = null;
      }
      // Reset metadata tracking refs for new message
      preMetadataTextRef.current = '';
      postMetadataTextRef.current = '';
      metadataBufferRef.current = '';
      isCapturingMetadataRef.current = false;
      isMetadataCompleteRef.current = false;
      isInsideJsonBlockRef.current = false; // Reset JSON block state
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
        startStream(content.trim());
      }
    },
    [session, startStream]
  );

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

  // Auto-trigger chatbot with initial message (only once, not on refresh)
  useEffect(() => {
    // Only trigger if:
    // - Session is ready
    // - Initial message exists
    // - Hasn't been triggered yet
    // - Message is not already in chat history (prevents re-trigger on refresh)
    if (
      status === 'ready' &&
      session?.sessionId &&
      initialMessage &&
      !initialMessageTriggeredRef.current
    ) {
      // Check if message is already in chat history (page refresh scenario)
      const messageExists = session.messages.some(
        (msg) => msg.role === 'user' && msg.content === initialMessage
      );

      if (!messageExists) {
        // Trigger chatbot with initial message
        initialMessageTriggeredRef.current = true;
        sendMessageWithStream(initialMessage).catch((err) => {
          console.error('Failed to send initial message:', err);
          initialMessageTriggeredRef.current = false; // Allow retry on error
        });
      } else {
        // Message already exists, mark as triggered to prevent re-sending
        initialMessageTriggeredRef.current = true;
      }
    }
  }, [status, session, initialMessage, sendMessageWithStream]);

  // Reset trigger flag when location changes (new navigation from HomePage)
  useEffect(() => {
    const stateMessage = (location.state as { initialMessage?: string } | null)?.initialMessage;
    if (stateMessage) {
      initialMessageTriggeredRef.current = false;
    }
  }, [location.state]);

  // Auto-initialize or resume on mount and route changes
  useEffect(() => {
    // Cancel any in-flight requests when route params change
    const currentLocation = location.pathname + location.search;
    const locationChanged = previousLocationRef.current !== currentLocation;

    if (locationChanged) {
      cancelRequest();
      previousLocationRef.current = currentLocation;
      // Reset trigger flag on location change
      initialMessageTriggeredRef.current = false;
    }

    if (sessionId) {
      // If initialMessage is provided, always resume from API to add the message
      if (initialMessage) {
        resumeSession(sessionId);
      } else {
        // Try localStorage first for faster recovery (page refresh)
        const storedData = getSessionData<SessionData>(sessionId);
        if (storedData) {
          // Restore from localStorage immediately for instant UI
          setSession(storedData);
          setStatus('ready');
          // Still fetch from API in background to ensure data freshness
          resumeSession(sessionId).catch(() => {
            // If API fails, keep using localStorage data
          });
        } else {
          resumeSession(sessionId);
        }
      }
    } else if (journeyId || projectId) {
      initializeSession();
    } else {
      setStatus('idle');
    }

    return () => {
      cancelRequest();
    };
  }, [
    sessionId,
    journeyId,
    projectId,
    initialMessage,
    location,
    initializeSession,
    resumeSession,
    cancelRequest,
  ]);

  return {
    session,
    status,
    error,
    isLoading: status === 'loading',
    initializeSession,
    resumeSession,
    retry,
    sendMessage: sendMessageWithStream,
    isStreaming,
  };
};
