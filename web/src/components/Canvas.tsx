import { EllipseLoader, IconButton } from '@reinvention-ai/canvas-core';
import React, { useCallback, useState } from 'react';
import {
  MdClose,
  MdAdd,
  MdDescription,
  MdDownload,
  MdFullscreen,
  MdFullscreenExit,
  MdPersonAdd,
  MdShare,
} from 'react-icons/md';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';

import { useRightPanel } from '../contexts/RightPanelContext';
import { useSession } from '../hooks/useSession';
import type { StrategyFlowStep } from '../utils/strategyFlowTypes';

import ErrorState from './ErrorState';
import StepConfigPanel from './StepConfigPanel';
import StrategyFlowView from './strategy-flow/StrategyFlowView';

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
  canvasState,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedStep, setSelectedStep] = useState<StrategyFlowStep | null>(null);
  const { projectId: phaseId } = useParams<{ projectId?: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { session } = useSession();
  const { openStepConfig, serializePanelState } = useRightPanel();

  const handleAddStep = useCallback(() => {
    openStepConfig({
      phaseId: phaseId || undefined,
      journeyId: session?.journeyId ?? undefined,
    });
  }, [phaseId, session?.journeyId, openStepConfig]);

  const handleFullscreenToggle = () => {
    const newFullscreenState = !isFullscreen;
    setIsFullscreen(newFullscreenState);
    onFullscreenToggle?.(newFullscreenState);
  };

  const handleShare = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    const panelQuery = serializePanelState();
    if (panelQuery) {
      new URLSearchParams(panelQuery).forEach((value, key) => {
        next.set(key, value);
      });
    } else {
      // Remove panel-related params when panel is hidden or showing chat
      // to ensure share URL is canonical for current panel state
      next.delete('panel');
      next.delete('stepId');
      next.delete('phaseId');
    }
    const url = `${window.location.origin}${location.pathname}${next.toString() ? `?${next.toString()}` : ''}`;
    void navigator.clipboard?.writeText(url);
  }, [searchParams, location.pathname, serializePanelState]);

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
            icon={MdAdd}
            aria-label="Add Step"
            size="sm"
            variant="default"
            shape="rounded"
            className="app-canvas__action-icon"
            onClick={handleAddStep}
          />
          <IconButton
            icon={MdShare}
            aria-label="Share"
            size="sm"
            variant="default"
            shape="rounded"
            className="app-canvas__action-icon"
            onClick={handleShare}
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
          <EllipseLoader size={102} speed={2} />
        ) : error ? (
          <ErrorState error={error} onRetry={onRetry || (() => {})} />
        ) : canvasState ? (
          // TODO: Render actual canvas content when canvasState is available
          <div>Canvas content will be rendered here</div>
        ) : (
          <div className="app-canvas__flow-and-detail">
            <div className="app-canvas__strategy-flow-wrapper">
              <StrategyFlowView onStepSelect={setSelectedStep} />
            </div>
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
