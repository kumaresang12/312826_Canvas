import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

import { useCreateChatSession, useGetJourneyDetails } from '../api/session-api';
import { useAuth } from '../auth/hooks/useAuth';
import { isJourneyEventPayload, normalizeToJourneyEventPayload } from '../constants/journeyEvents';
import { ConversationTitleProvider } from '../contexts/ConversationTitleContext';
import {
  StrategyFlowChannelProvider,
  useStrategyFlowChannel,
} from '../contexts/JourneyFlowChannelContext';
import {
  StrategyFlowStoreProvider,
  useStrategyFlowStore,
} from '../contexts/JourneyFlowStoreContext';
import { RightPanelProvider } from '../contexts/RightPanelContext';
import { StepProgressProvider } from '../contexts/StepProgressContext';
import type { ChatMessage } from '../hooks/useSession';
import { useSession } from '../hooks/useSession';
import { ROUTE_PATHS } from '../router/routes';
import { useTabMetadataStore } from '../stores/useTabMetadataStore';
import { stepsArrayToStrategyFlowDocument } from '../utils/journeyFlowFromSteps';
import {
  normalizeStrategyFlowDocument,
  parseAndValidateStrategyFlow,
  type StrategyFlowDocument,
} from '../utils/journeyFlowTypes';

import { BackgroundGradient } from './BackgroundGradient';
import Canvas from './Canvas';
import Header from './Header';
import RightPanel from './RightPanel';
import Sidebar from './Sidebar';
import UserMenu from './UserMenu';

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
  setCanvasDocumentForChat?: (chatId: string, doc: StrategyFlowDocument | null) => void
) {
  const { loadStrategyFlowFromChat } = useStrategyFlowChannel();
  const getJourneyDetails = useGetJourneyDetails();
  const lastEmittedMessageIdRef = useRef<string | null>(null);
  const lastEmittedJourneyEventIdRef = useRef<string | null>(null);

  useEffect(() => {
    const list = messages ?? [];

    for (let i = list.length - 1; i >= 0; i--) {
      const msg = list[i];
      if (msg.role !== 'assistant' || !msg.structuredData) continue;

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
            console.warn('[useEmitStrategyFlowFromChat] Failed to fetch journey details:', err);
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
  onCurrentChatCreated?: (chatId: string, initiator: 'new-tab' | 'home' | 'journey-page') => void;
}

const AppShellInner: React.FC<AppShellInnerProps> = ({
  currentChatID,
  activeChatIDs,
  onCurrentChatCreated,
}) => {
  const location = useLocation();
  const { logout } = useAuth();
  const createChatSession = useCreateChatSession();
  const [currentChatIDState, setCurrentChatIDState] = useState<string | undefined>(currentChatID);
  const [isCreatingChatSession, setIsCreatingChatSession] = useState(false);
  const [pendingNewChatId, setPendingNewChatId] = useState<string | null>(null);
  const creatingChatSessionRef = useRef(false);
  const isRestoringCanvasRef = useRef(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [userMenuPosition, setUserMenuPosition] = useState({ x: 0, y: 0 });
  const userMenuRef = useRef<HTMLDivElement>(null);
  const {
    session,
    status,
    error,
    isLoading,
    retry,
    initializeSession,
    resumeSession,
    sendMessage,
    isStreaming,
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
  } = useSession(currentChatIDState);
  const [isCanvasFullscreen, setIsCanvasFullscreen] = useState(false);
  const { document: strategyFlowDocument, setDocument: setStrategyFlowDocument } =
    useStrategyFlowStore();
  const ensureTabMetadata = useTabMetadataStore((state) => state.ensureTabMetadata);
  const removeTabMetadata = useTabMetadataStore((state) => state.removeTabMetadata);
  const getCanvasDocument = useTabMetadataStore((state) => state.getCanvasDocument);
  const setCanvasDocument = useTabMetadataStore((state) => state.setCanvasDocument);
  const getChatHistory = useTabMetadataStore((state) => state.getChatHistory);
  const setChatHistory = useTabMetadataStore((state) => state.setChatHistory);
  const chatInitiator = (
    location.state as {
      chatInitiator?: 'home' | 'new-tab' | 'journey-page';
    } | null
  )?.chatInitiator;

  useEffect(() => {
    setCurrentChatIDState(currentChatID);
  }, [currentChatID]);

  useEffect(() => {
    if (!currentChatIDState) return;
    ensureTabMetadata(currentChatIDState);
    isRestoringCanvasRef.current = true;
    setStrategyFlowDocument(getCanvasDocument(currentChatIDState));
  }, [currentChatIDState, ensureTabMetadata, getCanvasDocument, setStrategyFlowDocument]);

  useEffect(() => {
    if (!currentChatIDState) return;
    if (isCreatingChatSession) return;
    if (isRestoringCanvasRef.current) {
      isRestoringCanvasRef.current = false;
      return;
    }
    setCanvasDocument(currentChatIDState, strategyFlowDocument ?? null);
  }, [currentChatIDState, strategyFlowDocument, setCanvasDocument, isCreatingChatSession]);

  useEffect(() => {
    if (!session?.sessionId) return;
    const nextMessages = session.messages ?? [];
    ensureTabMetadata(session.sessionId);
    const existingMessages = getChatHistory(session.sessionId);

    if (nextMessages.length === 0 && existingMessages.length > 0) {
      return;
    }

    if (existingMessages.length === 0) {
      setChatHistory(session.sessionId, nextMessages);
      return;
    }

    const existingById = new Map(existingMessages.map((message) => [message.id, message]));
    const mergedMessages = nextMessages.map((message) => {
      const existing = existingById.get(message.id);
      if (!existing) return message;
      return {
        ...existing,
        ...message,
      };
    });

    const mergedIds = new Set(mergedMessages.map((message) => message.id));
    const preservedOnlyInCache = existingMessages.filter((message) => !mergedIds.has(message.id));

    setChatHistory(
      session.sessionId,
      preservedOnlyInCache.length > 0
        ? [...preservedOnlyInCache, ...mergedMessages]
        : mergedMessages
    );
  }, [session?.sessionId, session?.messages, ensureTabMetadata, getChatHistory, setChatHistory]);

  useEffect(() => {
    console.info('[AppShell] current chat id:', currentChatIDState);
  }, [currentChatIDState]);

  useEffect(() => {
    console.info('[AppShell] active chat ids:', activeChatIDs ?? []);
  }, [activeChatIDs]);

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
        throw new Error('Chat session id missing in create response');
      }

      // Ensure this tab starts with isolated empty state.
      ensureTabMetadata(newChatId);
      setChatHistory(newChatId, []);
      setCanvasDocument(newChatId, null);
      setPendingNewChatId(newChatId);

      setCurrentChatIDState(newChatId);
      onCurrentChatCreated?.(newChatId, 'new-tab');
    } catch (err) {
      console.error('[AppShell] Failed to create chat session for new tab:', err);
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
      status === 'ready' && !isLoading && session?.sessionId === pendingNewChatId;

    if (isPendingTabReady) {
      setIsCreatingChatSession(false);
      setPendingNewChatId(null);
    }
  }, [isCreatingChatSession, pendingNewChatId, status, isLoading, session?.sessionId]);

  const handleSelectChatTab = (chatId: string) => {
    if (!chatId || chatId === currentChatIDState) return;
    setCurrentChatIDState(chatId);
  };

  const handleCloseChatTab = (chatId: string) => {
    if (!chatId) return;
    removeTabMetadata(chatId);
  };

  // Messages for emitting strategy flow from chat → canvas (incl. journey events → API → canvas)
  const effectiveActiveChatId = currentChatIDState ?? session?.sessionId;
  const canEmitFromCurrentTab =
    !isCreatingChatSession &&
    !!effectiveActiveChatId &&
    !!session?.sessionId &&
    session.sessionId === effectiveActiveChatId;
  const activeTabMessagesForEmit = canEmitFromCurrentTab ? session?.messages || [] : [];
  useEmitStrategyFlowFromChat(
    activeTabMessagesForEmit,
    canEmitFromCurrentTab ? session?.projectId : undefined,
    canEmitFromCurrentTab ? effectiveActiveChatId : undefined,
    setCanvasDocument
  );

  const getJourneyDetails = useGetJourneyDetails();
  const { loadStrategyFlowFromChat } = useStrategyFlowChannel();

  // Dev-only: real implementation for window.triggerJourneyEvent (stub is set in main.tsx so it's never "not defined")
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const impl = async (payload: unknown) => {
      const normalized = normalizeToJourneyEventPayload(payload);
      if (!normalized) {
        console.warn(
          '[triggerJourneyEvent] Invalid payload. Use { event: "journey_creation", id: string, message?: string } or { type: "journey_created" | "journey_updated", journeyId: string }. Example: { event: "journey_creation", id: "1b6931e3-ad07-4298-aa19-4cf25845f117", message: "Journey created successfully" }'
        );
        return;
      }
      try {
        const doc = await getJourneyDetails(normalized.journeyId, session?.projectId);
        const parsed = parseAndValidateStrategyFlow(doc);
        if (parsed) {
          loadStrategyFlowFromChat(parsed);
          console.info(
            '[triggerJourneyEvent] Loaded journey into canvas. journeyId:',
            normalized.journeyId
          );
        } else {
          console.warn('[triggerJourneyEvent] API response failed validation.');
        }
      } catch (err) {
        console.error('[triggerJourneyEvent] Failed:', err);
      }
    };
    (window as Window & { __triggerJourneyEventImpl?: typeof impl }).__triggerJourneyEventImpl =
      impl;
    return () => {
      delete (window as Window & { __triggerJourneyEventImpl?: unknown }).__triggerJourneyEventImpl;
    };
  }, [getJourneyDetails, loadStrategyFlowFromChat, session?.projectId]);

  // Initialize session on mount if no session exists
  // Only if we don't have a sessionId from location state (to prevent creating duplicate sessions)
  useEffect(() => {
    if (currentChatIDState) return;
    if (status === 'idle' && !isLoading && !session) {
      // Don't initialize if we're coming from HomePage with a sessionId
      // The useSession hook will handle resuming the session
      const locationState = (location.state as { sessionId?: string } | null)?.sessionId;
      if (!locationState) {
        initializeSession();
      }
    }
  }, [status, isLoading, session, initializeSession, location.state, currentChatIDState]);

  // When project config is saved, send success message to chat (render in UI + stream API)
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ message: string; chatSessionId?: string }>).detail;
      if (
        detail?.chatSessionId != null &&
        currentChatIDState != null &&
        detail.chatSessionId !== currentChatIDState
      ) {
        return;
      }
      const message = detail?.message;
      if (typeof message === 'string' && message.trim() && sendMessage) {
        sendMessage(message.trim()).catch((err) => {
          console.warn('[AppShell] project-saved-send-to-chat failed:', err);
        });
      }
    };
    window.addEventListener('project-saved-send-to-chat', handler);
    return () => window.removeEventListener('project-saved-send-to-chat', handler);
  }, [sendMessage, currentChatIDState]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (
        e as CustomEvent<{ stepName?: string; agentName?: string; chatSessionId?: string }>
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
        new CustomEvent('step-agent-assigned-stream', {
          detail: {
            stepName,
            agentName,
            chatSessionId: targetChatSessionId ?? currentChatIDState,
          },
        })
      );
    };

    window.addEventListener('step-agent-assigned-local-chat', handler);
    return () => window.removeEventListener('step-agent-assigned-local-chat', handler);
  }, [currentChatIDState]);

  // Resume session if we have a sessionId from location state
  useEffect(() => {
    if (currentChatIDState) return;
    const locationState = (location.state as { sessionId?: string } | null)?.sessionId;
    if (locationState && status === 'idle' && !session) {
      resumeSession(locationState).catch(() => {
        // If resume fails, the error will be handled by useSession
      });
    }
  }, [location.state, status, session, resumeSession, currentChatIDState]);

  // Handle fullscreen toggle - only when user explicitly clicks
  const handleFullscreenToggle = (isFullscreen: boolean) => {
    setIsCanvasFullscreen(isFullscreen);
  };

  // Handle close chat - hide chat panel by entering fullscreen mode
  const handleCloseChat = () => {
    setIsCanvasFullscreen(true);
  };

  const handleUserMenuToggle = (_event: React.MouseEvent, position: { x: number; y: number }) => {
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
    console.info('Navigate to settings');
  };

  const handleHelpSupport = () => {
    setIsUserMenuOpen(false);
    console.info('Navigate to help & support');
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    if (isUserMenuOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isUserMenuOpen]);

  // Get messages from session
  const messages = session?.messages || [];
  const cachedMessagesForCurrentChat = effectiveActiveChatId
    ? getChatHistory(effectiveActiveChatId)
    : [];
  const isSwitchingChatSession =
    !!effectiveActiveChatId && !!session?.sessionId && session.sessionId !== effectiveActiveChatId;
  const hasNoLiveMessages = messages.length === 0;
  const isTargetChatReady =
    !!effectiveActiveChatId &&
    !!session?.sessionId &&
    session.sessionId === effectiveActiveChatId &&
    status === 'ready' &&
    !isLoading;
  const shouldShowTabSwitchLoader =
    isCreatingChatSession ||
    (effectiveActiveChatId ? !isTargetChatReady : isLoading || status === 'loading');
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
  const showEmptyStateMessage = chatInitiator === 'home';
  const isPlaygroundRoute =
    location.pathname === ROUTE_PATHS.PLAYGROUND ||
    location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);
  const hasGradientBackground = isPlaygroundRoute;

  return (
    <RightPanelProvider>
      <div
        className={`app-shell ${hasGradientBackground ? 'app-shell--gradient-bg' : 'bg-bg-canvas'} ${isCanvasFullscreen ? 'app-shell--canvas-fullscreen' : ''}`}
      >
        {hasGradientBackground && <BackgroundGradient />}
        <Header isFixed={false} />
        {!isCanvasFullscreen && (
          <div className="h-[98%] min-h-0 mr-spacing-md flex flex-col">
            <Sidebar onUserMenuToggle={handleUserMenuToggle} isUserMenuOpen={isUserMenuOpen} />
          </div>
        )}
        <div className="app-shell__main">
          <Canvas
            isLoading={isChatLoading}
            error={error}
            onRetry={retry}
            onFullscreenToggle={handleFullscreenToggle}
            canvasState={session?.canvasState}
            sessionJourneyId={session?.journeyId}
            sessionProjectId={session?.projectId}
            activeChatSessionId={effectiveActiveChatId}
            onRequestNewChatTabStart={handleStartNewChatTab}
            onRequestNewChatTab={() => {
              void handleCreateNewChatTab();
            }}
            onSelectChatTab={handleSelectChatTab}
            onCloseChatTab={handleCloseChatTab}
          />
          {!isCanvasFullscreen && (
            <RightPanel
              chatProps={{
                messages: messagesToRender,
                isLoading: isChatLoading,
                isStreaming,
                activeStreams: activeStreams,
                onSendMessage: sendMessage,
                onCloseChat: handleCloseChat,
                onMetadataSubmit: handleMetadataSubmit,
                projectId: session?.projectId,
                chatSessionId: effectiveActiveChatId,
                onAddFileUploadMessages: addFileUploadMessages,
                startTextStreamOnly,
                onStartUploadStream: startUploadStream,
                processSSEMessage,
                clearUploadStreaming,
                onFailUploadStream: failUploadStream,
                onAppendPPTArtifact: appendPPTArtifactMessage,
                onAddUserMessageOnly: addUserMessageOnly,
                onAddAssistantMessageOnly: addAssistantMessageOnly,
                showEmptyStateMessage,
              }}
            />
          )}
        </div>
      </div>
      {isUserMenuOpen && (
        <div ref={userMenuRef}>
          <UserMenu
            position={userMenuPosition}
            onClose={handleCloseUserMenu}
            onLogout={handleLogout}
            onSettings={handleSettings}
            onHelpSupport={handleHelpSupport}
          />
        </div>
      )}
    </RightPanelProvider>
  );
};

interface AppShellProps {
  currentChatID?: string;
  activeChatIDs?: string[];
  onCurrentChatCreated?: (chatId: string, initiator: 'new-tab' | 'home' | 'journey-page') => void;
}

/**
 * App shell with unified journey flow context.
 * Journey flow actions (e.g. initialize flow) are handled directly by consumers
 * via useStrategyFlowStore.
 */
const AppShell: React.FC<AppShellProps> = ({
  currentChatID,
  activeChatIDs,
  onCurrentChatCreated,
}) => {
  return (
    <StrategyFlowStoreProvider>
      <StrategyFlowChannelProvider>
        <ConversationTitleProvider>
          <StepProgressProvider>
            <AppShellInner
              currentChatID={currentChatID}
              activeChatIDs={activeChatIDs}
              onCurrentChatCreated={onCurrentChatCreated}
            />
          </StepProgressProvider>
        </ConversationTitleProvider>
      </StrategyFlowChannelProvider>
    </StrategyFlowStoreProvider>
  );
};

export default AppShell;
