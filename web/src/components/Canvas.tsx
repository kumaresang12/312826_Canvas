import { IconButton } from '@reinvention-ai/canvas-core';
import React, { useState } from 'react';
import {
  MdDescription,
  MdDownload,
  MdFullscreen,
  MdFullscreenExit,
  MdPersonAdd,
  MdShare,
} from 'react-icons/md';

import ErrorState from './ErrorState';
import LoadingSpinner from './LoadingSpinner';

interface CanvasProps {
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  sessionTitle?: string;
  onFullscreenToggle?: (isFullscreen: boolean) => void;
}

/**
 * Canvas Component
 *
 * Middle workspace area with:
 * - Loading state during session initialization
 * - Error state with retry option
 * - Default placeholder content when ready
 */
const Canvas: React.FC<CanvasProps> = ({
  isLoading = false,
  error = null,
  onRetry,
  sessionTitle,
  onFullscreenToggle,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const handleFullscreenToggle = () => {
    const newFullscreenState = !isFullscreen;
    setIsFullscreen(newFullscreenState);
    onFullscreenToggle?.(newFullscreenState);
  };

  return (
    <main className={`app-canvas ${isFullscreen ? 'app-canvas--fullscreen' : ''}`}>
      {/* Top bar */}
      <div className="app-canvas__topbar">
        <div className="app-canvas__topbar-left">
          <MdDescription className="app-canvas__document-icon" aria-hidden="true" />
          <span className="app-canvas__topbar-title">
            {sessionTitle || 'Reinvent Strategy - Citibank Account'}
          </span>
        </div>
        <div className="app-canvas__topbar-right">
          <IconButton
            icon={MdShare}
            aria-label="Share"
            size="sm"
            variant="default"
            shape="rounded"
            className="app-canvas__action-icon"
          />
          <IconButton
            icon={MdPersonAdd}
            aria-label="Add user"
            size="sm"
            variant="default"
            shape="rounded"
            className="app-canvas__action-icon"
          />
          <IconButton
            icon={MdDownload}
            aria-label="Download"
            size="sm"
            variant="default"
            shape="rounded"
            className="app-canvas__action-icon"
          />
          <IconButton
            icon={isFullscreen ? MdFullscreenExit : MdFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            size="sm"
            variant="default"
            shape="rounded"
            className="app-canvas__action-icon"
            onClick={handleFullscreenToggle}
          />
        </div>
      </div>

      {/* Main content area */}
      <div className="app-canvas__content">
        {isLoading ? (
          <LoadingSpinner />
        ) : error ? (
          <ErrorState error={error} onRetry={onRetry || (() => {})} />
        ) : (
          <>
            {/* Circular loader placeholder */}
            <div className="app-canvas__loader">
              <div className="app-canvas__loader-circle" />
            </div>

            {/* Main title */}
            <h2 className="app-canvas__title">Let's Build Your Strategy</h2>

            {/* Subtext */}
            <p className="app-canvas__subtitle">
              Answer the questions in the chat to unlock each step. As you progress, detailed canvas
              apps will appear here with your customized strategy.
            </p>
          </>
        )}
      </div>
    </main>
  );
};

export default Canvas;
