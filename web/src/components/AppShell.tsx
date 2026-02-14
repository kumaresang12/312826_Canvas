import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

import { useGetJourneyDetails, useGetVisualizationByStepId } from '../api/session-api';
import {
  isJourneyEventPayload,
  JOURNEY_CREATED_FROM_STREAM_EVENT,
  normalizeToJourneyEventPayload,
  PREVIEW_REQUESTED_FROM_STREAM_EVENT,
  type JourneyCreatedFromStreamDetail,
} from '../constants/journeyEvents';
import { RightPanelProvider } from '../contexts/RightPanelContext';
import { StrategyFlowChannelProvider, useStrategyFlowChannel } from '../contexts/JourneyFlowChannelContext';
import { StrategyFlowStoreProvider } from '../contexts/JourneyFlowStoreContext';
import type { ChatMessage } from '../hooks/useSession';
import { useSession } from '../hooks/useSession';
import { parseAndValidateStrategyFlow } from '../utils/journeyFlowTypes';
import { stepsArrayToStrategyFlowDocument } from '../utils/journeyFlowFromSteps';

import Canvas from './Canvas';
import Header from './Header';
import RightPanel from './RightPanel';
import Sidebar from './Sidebar';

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
        loadStrategyFlowFromChat(strategyFlow);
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
  } = useSession();
  const [isCanvasFullscreen, setIsCanvasFullscreen] = useState(false);

  

  // Messages for emitting strategy flow from chat → canvas (incl. journey events → API → canvas)
  const activeTabMessagesForEmit = session?.messages || [];
  useEmitStrategyFlowFromChat(activeTabMessagesForEmit, session?.projectId);

  const getJourneyDetails = useGetJourneyDetails();
  const getVisualizationByStepId = useGetVisualizationByStepId();
  const { loadStrategyFlowFromChat } = useStrategyFlowChannel();

  // Listen for journey_created / step from stream: chat panel emits when SSE type is system_generated; canvas branches on journeyId vs step_UUID
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<JourneyCreatedFromStreamDetail>).detail;
      const { journeyId, step_UUID, projectId } = detail;
      console.log('[Canvas] Received event from chat panel', { event: JOURNEY_CREATED_FROM_STREAM_EVENT, detail: { journeyId, step_UUID, projectId } });

      if (step_UUID) {
        // Emit contained step_UUID → call GET /v1/visualization/{step_id}, load journey if present, and trigger agent preview
        const effectiveProjectId = projectId ?? session?.projectId;
        window.dispatchEvent(
          new CustomEvent(PREVIEW_REQUESTED_FROM_STREAM_EVENT, {
            detail: { step_UUID, projectId: effectiveProjectId },
          })
        );
        getVisualizationByStepId(step_UUID)
          .then((viz) => {
            const journeyIdFromViz = viz.journey_id ?? undefined;
            if (journeyIdFromViz && typeof journeyIdFromViz === 'string') {
              return getJourneyDetails(journeyIdFromViz, effectiveProjectId);
            }
            // Optional: if viz.data is a strategy flow, parse and load it
            if (viz.data && typeof viz.data === 'object' && viz.data !== null) {
              const parsed = parseAndValidateStrategyFlow(viz.data);
              if (parsed) {
                loadStrategyFlowFromChat(parsed);
                return;
              }
            }
            return undefined;
          })
          .then((doc) => {
            if (doc) {
              const parsed = parseAndValidateStrategyFlow(doc);
              if (parsed) loadStrategyFlowFromChat(parsed);
            }
          })
          .catch((err) => {
            console.warn('[AppShell] journey-created-from-stream (step_UUID): failed to fetch visualization/journey:', err);
          });
        return;
      }

      if (journeyId) {
        // Emit contained journey_id → existing flow: GET /v1/journeys/{journey_id}/draft
        getJourneyDetails(journeyId, projectId ?? session?.projectId)
          .then((doc) => {
            const parsed = parseAndValidateStrategyFlow(doc);
            if (parsed) loadStrategyFlowFromChat(parsed);
          })
          .catch((err) => {
            console.warn('[AppShell] journey-created-from-stream: failed to fetch journey:', err);
          });
      }
    };
    window.addEventListener(JOURNEY_CREATED_FROM_STREAM_EVENT, handler);
    return () => window.removeEventListener(JOURNEY_CREATED_FROM_STREAM_EVENT, handler);
  }, [getJourneyDetails, getVisualizationByStepId, loadStrategyFlowFromChat, session?.projectId]);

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
          console.log('[triggerJourneyEvent] Loaded journey into canvas. journeyId:', normalized.journeyId);
        } else {
          console.warn('[triggerJourneyEvent] API response failed validation.');
        }
      } catch (err) {
        console.error('[triggerJourneyEvent] Failed:', err);
      }
    };
    (window as Window & { __triggerJourneyEventImpl?: typeof impl }).__triggerJourneyEventImpl = impl;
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

  // Resume session if we have a sessionId from location state
  useEffect(() => {
    const locationState = (location.state as { sessionId?: string } | null)?.sessionId;
    if (locationState && status === 'idle' && !session) {
      resumeSession(locationState).catch(() => {
        // If resume fails, the error will be handled by useSession
      });
    }
  }, [location.state, status, session, resumeSession]);

  // Handle fullscreen toggle - only when user explicitly clicks
  const handleFullscreenToggle = (isFullscreen: boolean) => {
    setIsCanvasFullscreen(isFullscreen);
  };

  // Handle close chat - hide chat panel by entering fullscreen mode
  const handleCloseChat = () => {
    setIsCanvasFullscreen(true);
  };

  // Get messages from session
  const messages = session?.messages || [];

  // Get session title
  const getSessionTitle = () => {
    if (session?.journeyId) {
      return `Reinvent Strategy - ${session.journeyId}`;
    }
    return 'Reinvent Strategy - Citibank Account';
  };

  const sessionTitle = getSessionTitle();

  return (
    <RightPanelProvider>
      <div className={`app-shell ${isCanvasFullscreen ? 'app-shell--canvas-fullscreen' : ''}`}>
        <Header isFixed={false} />
        {!isCanvasFullscreen && <Sidebar />}
        <Canvas
          isLoading={isLoading}
          error={error}
          onRetry={retry}
          sessionTitle={sessionTitle}
          onFullscreenToggle={handleFullscreenToggle}
          canvasState={session?.canvasState}
        />
        {!isCanvasFullscreen && (
          <RightPanel
            chatProps={{
              messages,
              isLoading,
              isStreaming,
              onSendMessage: sendMessage,
              onCloseChat: handleCloseChat,
            }}
          />
        )}
      </div>
    </RightPanelProvider>
  );
};

/**
 * App shell with strategy flow store (single source of truth) and channel (chat → store).
 */
const AppShell: React.FC = () => (
  <StrategyFlowStoreProvider>
    <StrategyFlowChannelProvider>
      <AppShellInner />
    </StrategyFlowChannelProvider>
  </StrategyFlowStoreProvider>
);

export default AppShell;
