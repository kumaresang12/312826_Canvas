import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

import { RightPanelProvider } from '../contexts/RightPanelContext';
import { useSession } from '../hooks/useSession';

import Canvas from './Canvas';
import Header from './Header';
import RightPanel from './RightPanel';
import Sidebar from './Sidebar';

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
 */
const AppShell: React.FC = () => {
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
    handleMetadataSubmit,
  } = useSession();
  const [isCanvasFullscreen, setIsCanvasFullscreen] = useState(false);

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
        <Header />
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
              onMetadataSubmit: handleMetadataSubmit,
            }}
          />
        )}
      </div>
    </RightPanelProvider>
  );
};

export default AppShell;
