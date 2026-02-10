import { EllipseLoader, IconButton } from '@reinvention-ai/canvas-core';
import React, { useState } from 'react';
import {
  MdClose,
  MdDescription,
  MdDownload,
  MdFullscreen,
  MdFullscreenExit,
  MdPersonAdd,
  MdShare,
} from 'react-icons/md';

import ErrorState from './ErrorState';
import StepConfigPanel from './StepConfigPanel';
import StrategyFlowView from './strategy-flow/StrategyFlowView';
import type { StrategyFlowStep } from '../utils/strategyFlowTypes';

interface CanvasProps {
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  sessionTitle?: string;
  onFullscreenToggle?: (isFullscreen: boolean) => void;
  canvasState?: unknown;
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
  const [selectedStep, setSelectedStep] = useState<StrategyFlowStep | null>(null);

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

      {/* Main content area: strategy flowchart (same as /strategy) in app-canvas__content */}
      <div className="app-canvas__content">
        {error ? (
          <ErrorState error={error} onRetry={onRetry || (() => {})} />
        ) : (
          <div className="app-canvas__flow-and-detail">
            <div className="app-canvas__strategy-flow-wrapper">
              <StrategyFlowView onStepSelect={setSelectedStep} />
            </div>
            {isLoading && (
              <div
                className="app-canvas__content-loading-overlay"
                aria-busy="true"
                aria-label="Loading session"
              >
                <EllipseLoader size={102} speed={2} />
              </div>
            )}
            {selectedStep && (
              <div className="app-canvas__step-detail-bottom">
                <div className="app-canvas__step-detail-bottom-header">
                  <span className="app-canvas__step-detail-bottom-title">Step details</span>
                  <button
                    type="button"
                    className="app-canvas__step-detail-bottom-close"
                    onClick={() => setSelectedStep(null)}
                    aria-label="Close step details"
                  >
                    <MdClose aria-hidden />
                  </button>
                </div>
                <div className="app-canvas__step-detail-bottom-content">
                  <StepConfigPanel
                    stepId={selectedStep.id}
                    phaseId={selectedStep.phaseId}
                    step={selectedStep}
                    onClose={() => setSelectedStep(null)}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
};

export default Canvas;
