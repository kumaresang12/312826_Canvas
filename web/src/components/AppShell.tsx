import React, { useCallback, useEffect, useRef, useState } from 'react';

/** Breakpoint by viewport width (px). >= 1440: large desktop; 1200–<1440: desktop. */
function getPanelLimits(viewportWidth: number): { min: number; max: number; default: number } {
  if (viewportWidth >= 1440) return { min: 20, max: 30, default: 25 };
  if (viewportWidth >= 1200) return { min: 25, max: 35, default: 30 };
  return { min: 25, max: 35, default: 30 };
}

function getDefaultPanelPercent(viewportWidth: number): number {
  return getPanelLimits(viewportWidth).default;
}

import { useLocation } from 'react-router-dom';

import { useGetJourneyDetails, usePostCustomChatMessage } from '../api/session-api';
import { useAuth } from '../auth/hooks/useAuth';
import { CustomMessageProvider } from '../contexts/CustomMessageContext';
import { isJourneyEventPayload, normalizeToJourneyEventPayload } from '../constants/journeyEvents';
import type { ChatMessage } from '../hooks/useSession';
import { useSession } from '../hooks/useSession';
import { ROUTE_PATHS } from '../router/routes';
import { useStrategyFlowChannel } from '../stores/strategyFlowStore';
import { stepsArrayToStrategyFlowDocument } from '../utils/journeyFlowFromSteps';
import { CUSTOM_MESSAGE_EVENT_NAME } from '../utils/customMessageUtils';
import {
  normalizeStrategyFlowDocument,
  parseAndValidateStrategyFlow,
} from '../utils/journeyFlowTypes';

import { BackgroundGradient } from './BackgroundGradient';
import Canvas from './Canvas';
import Header from './Header';
import RightPanel from './RightPanel';
import Sidebar from './Sidebar';
import { StepProgressEffects } from './StepProgressEffects';
import { StrategyFlowChannelEffects } from './StrategyFlowChannelEffects';
import UserMenu from './UserMenu';

/**
 * Emits strategy flow from chat messages to the canvas channel.
 * - When a message has structuredData.strategyFlow or structuredData.steps, load it into the channel.
 * - When a message has structuredData.journeyEvent (journey_created / journey_updated with journeyId),
 *   triggers API to get journey details and then loads the result into the channel.
 */
function useEmitStrategyFlowFromChat(messages: ChatMessage[], projectId?: string) {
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
        break;
      }

      if (steps && steps.length > 0) {
        if (lastEmittedMessageIdRef.current === msg.id) break;
        lastEmittedMessageIdRef.current = msg.id;
        const doc = stepsArrayToStrategyFlowDocument(steps);
        loadStrategyFlowFromChat(doc);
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
            }
          })
          .catch((err) => {
            console.warn('[useEmitStrategyFlowFromChat] Failed to fetch journey details:', err);
          });
        break;
      }
    }
  }, [messages, loadStrategyFlowFromChat, getJourneyDetails, projectId]);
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
const AppShellInner: React.FC = () => {
  const location = useLocation();
  const { logout } = useAuth();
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
  } = useSession();
  const [isCanvasFullscreen, setIsCanvasFullscreen] = useState(false);
  const mainContentRef = useRef<HTMLDivElement>(null);
  const [mainContentWidth, setMainContentWidth] = useState<number | null>(null);
  const mainContentWidthRef = useRef<number | null>(null);
  const [panelWidthPercent, setPanelWidthPercent] = useState(() =>
    typeof window !== 'undefined' ? getDefaultPanelPercent(window.innerWidth) : 25
  );
  const resizeStartX = useRef(0);
  const resizeStartPercent = useRef(0);

  useEffect(() => {
    const el = mainContentRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const { width } = entries[0]?.contentRect ?? {};
      if (typeof width === 'number' && width > 0) {
        mainContentWidthRef.current = width;
        setMainContentWidth(width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const limits = getPanelLimits(viewportW);
    setPanelWidthPercent((p) => Math.min(limits.max, Math.max(limits.min, p)));
  }, [mainContentWidth]);

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const containerWidth = mainContentWidthRef.current ?? mainContentWidth ?? 0;
    if (containerWidth <= 0) return;
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const limits = getPanelLimits(viewportW);
    resizeStartX.current = e.clientX;
    const clampedPercent = Math.min(limits.max, Math.max(limits.min, panelWidthPercent));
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
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }, [panelWidthPercent, mainContentWidth]);

  // Messages for emitting strategy flow from chat → canvas (incl. journey events → API → canvas)
  const activeTabMessagesForEmit = session?.messages || [];
  useEmitStrategyFlowFromChat(activeTabMessagesForEmit, session?.projectId);

  const getJourneyDetails = useGetJourneyDetails();
  const postCustomChatMessage = usePostCustomChatMessage();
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
    if (status === 'idle' && !isLoading && !session) {
      // Don't initialize if we're coming from HomePage with a sessionId
      // The useSession hook will handle resuming the session
      const locationState = (location.state as { sessionId?: string } | null)?.sessionId;
      if (!locationState) {
        initializeSession();
      }
    }
  }, [status, isLoading, session, initializeSession, location.state]);

  // When project config is saved, send success message to chat (render in UI + stream API)
  useEffect(() => {
    const handler = (e: Event) => {
      const message = (e as CustomEvent<{ message: string }>).detail?.message;
      if (typeof message === 'string' && message.trim() && sendMessage) {
        sendMessage(message.trim()).catch((err) => {
          console.warn('[AppShell] project-saved-send-to-chat failed:', err);
        });
      }
    };
    window.addEventListener('project-saved-send-to-chat', handler);
    return () => window.removeEventListener('project-saved-send-to-chat', handler);
  }, [sendMessage]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ stepName?: string; agentName?: string }>).detail;
      const stepName = detail?.stepName?.trim();
      const agentName = detail?.agentName?.trim();
      if (!stepName || !agentName) return;

      // Instead of relying on addAssistantMessageOnly which creates the bubble,
      // dispatch to the 'step-agent-assigned-stream' event that ChatPanel uses to render a simple grey bubble
      window.dispatchEvent(
        new CustomEvent('step-agent-assigned-stream', {
          detail: { stepName, agentName },
        })
      );
    };

    window.addEventListener('step-agent-assigned-local-chat', handler);
    return () => window.removeEventListener('step-agent-assigned-local-chat', handler);
  }, []);

  // Generic: post custom message to conversation (custom API; optionally add user message in chat, no stream)
  const postCustomMessageImpl = useCallback(
    async (
      message: string,
      options?: { addToChat?: boolean }
    ) => {
      const trimmed = message?.trim();
      if (!trimmed) return;
      const chatId = session?.sessionId;
      if (!chatId) return;
      const addToChat = options?.addToChat !== false;
      try {
        await postCustomChatMessage(chatId, trimmed);
        if (addToChat) addUserMessageOnly(trimmed);
      } catch (err) {
        console.warn('[AppShell] Failed to post custom chat message:', err);
      }
    },
    [session?.sessionId, postCustomChatMessage, addUserMessageOnly]
  );

  // Listen for generic event (for code that can't use usePostCustomMessage hook)
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ message?: string; addToChat?: boolean }>).detail;
      const message = detail?.message;
      if (message) void postCustomMessageImpl(message, { addToChat: detail?.addToChat });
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
  const isPlaygroundRoute =
    location.pathname === ROUTE_PATHS.PLAYGROUND ||
    location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);
  const hasGradientBackground = isPlaygroundRoute;

  const rightPanelWrapperWidth =
    !isCanvasFullscreen &&
    (() => {
      const containerW = mainContentWidth ?? (typeof window !== 'undefined' ? window.innerWidth : 1200);
      const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const limits = getPanelLimits(viewportW);
      const clampedPercent = Math.min(limits.max, Math.max(limits.min, panelWidthPercent));
      return (containerW * clampedPercent) / 100;
    })();

  return (
    <>
      <CustomMessageProvider postCustomMessage={postCustomMessageImpl}>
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
          <div ref={mainContentRef} className="app-shell__main">
            <Canvas
              isLoading={isLoading}
            error={error}
            onRetry={retry}
            onFullscreenToggle={handleFullscreenToggle}
            canvasState={session?.canvasState}
            sessionTitle={session?.title ?? undefined}
            sessionJourneyId={session?.journeyId}
            sessionProjectId={session?.projectId}
            journeyStatus={session?.journeyStatus}
          />
          {typeof rightPanelWrapperWidth === 'number' && (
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
                    messages,
                    isLoading,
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
                  }}
                />
              </div>
            </div>
          )}
          </div>
        </div>
      </CustomMessageProvider>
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
    </>
  );
};

/**
 * App shell with Zustand stores for flow, panel, conversation, step progress.
 * StrategyFlowChannelEffects and StepProgressEffects register window/event listeners.
 */
const AppShell: React.FC = () => {
  return (
    <StrategyFlowChannelEffects>
      <StepProgressEffects>
        <AppShellInner />
      </StepProgressEffects>
    </StrategyFlowChannelEffects>
  );
};

export default AppShell;
