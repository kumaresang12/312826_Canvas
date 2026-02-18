import { EllipseLoader, IconButton } from '@reinvention-ai/canvas-core';
import React, { useCallback, useEffect, useState } from 'react';
import {
  MdAccountTree,
  MdDescription,
  MdDownload,
  MdFullscreen,
  MdFullscreenExit,
  MdPersonAdd,
  MdShare,
  MdVisibility,
} from 'react-icons/md';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';

import { useGetJourneyDetails } from '../api/session-api';
import { useStrategyFlowChannel } from '../contexts/JourneyFlowChannelContext';
import { useStrategyFlowStore } from '../contexts/JourneyFlowStoreContext';
import { useRightPanel } from '../contexts/RightPanelContext';
import { useSession } from '../hooks/useSession';
import { parseAndValidateStrategyFlow } from '../utils/journeyFlowTypes';

import ErrorState from './ErrorState';
import JourneyFlowView from './journey-flow/JourneyFlowView';
import Preview from './Preview';
import StepsList from './StepsList';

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
type CanvasTab = 'journey-canvas' | 'preview';

const Canvas: React.FC<CanvasProps> = ({
  isLoading = false,
  error = null,
  onRetry,
  sessionTitle,
  onFullscreenToggle,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeTab, setActiveTab] = useState<CanvasTab>('journey-canvas');
  const [journeyRunStarted, setJourneyRunStarted] = useState(false);
  const { document: journeyDocument } = useStrategyFlowStore();

  // Reset journeyRunStarted when document changes to a new journey
  useEffect(() => {
    if (journeyDocument === null) {
      setJourneyRunStarted(false);
    }
  }, [journeyDocument]);

  // Preview tab enabled only when journey_run_started is received (not on journey_created/document load)
  const isPreviewEnabled = journeyRunStarted;
  const { projectId } = useParams<{ projectId?: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { session } = useSession();
  const { openStepConfig, serializePanelState, activeStepId } = useRightPanel();

  const _handleAddStep = useCallback(() => {
    openStepConfig({
      phaseId: projectId || undefined,
      journeyId: session?.journeyId ?? undefined,
    });
  }, [projectId, session?.journeyId, openStepConfig]);

  const getJourneyDetails = useGetJourneyDetails();
  const { loadStrategyFlowFromChat } = useStrategyFlowChannel();

  // Observer: handle llm-system-event (emitted by chat/useSSE when stream sends system_generated)
  useEffect(() => {
    const handler = (e: Event) => {
      const meta = (
        e as CustomEvent<{
          event?: string;
          journey_id?: string;
          journeyId?: string;
          step_uuid?: string;
          stepUuid?: string;
          project_id?: string;
          projectId?: string;
          message?: string;
        }>
      ).detail;
      if (!meta?.event) return;

      // Enable Preview tab when journey run has started
      if (meta.event === 'journey_run_started') {
        setJourneyRunStarted(true);
      }

      // Load journey document when journey_created or journey_updated
      if (meta.event === 'journey_created' || meta.event === 'journey_updated') {
        // Reset journey run state when a new journey is created
        if (meta.event === 'journey_created') {
          setJourneyRunStarted(false);
        }
        const journeyId = meta.journey_id ?? meta.journeyId;
        const effectiveProjectId = meta.project_id ?? meta.projectId ?? session?.projectId;

        if (journeyId && typeof journeyId === 'string' && journeyId.length > 0) {
          getJourneyDetails(journeyId, effectiveProjectId)
            .then((doc) => {
              const parsed = parseAndValidateStrategyFlow(doc);
              if (parsed) loadStrategyFlowFromChat(parsed);
            })
            .catch((err) => {
              console.warn('[Canvas] llm-system-event: failed to fetch journey:', err);
            });
        }
      }
    };
    window.addEventListener('llm-system-event', handler);
    return () => window.removeEventListener('llm-system-event', handler);
  }, [getJourneyDetails, loadStrategyFlowFromChat, session?.projectId]);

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

      {/* Main content area: tab toggle (top left) + journey canvas or preview */}
      <div className="app-canvas__content">
        <div className="app-canvas__content-tabs" role="tablist" aria-label="Canvas view">
          <button
            type="button"
            role="tab"
            className={`app-canvas__content-tab ${activeTab === 'preview' ? 'app-canvas__content-tab--active' : ''} ${!isPreviewEnabled ? 'app-canvas__content-tab--disabled' : ''}`}
            onClick={() => isPreviewEnabled && setActiveTab('preview')}
            aria-selected={activeTab === 'preview'}
            aria-disabled={!isPreviewEnabled}
            aria-label="Preview"
            title={
              !isPreviewEnabled
                ? 'Preview will be available once the journey run starts'
                : 'Preview'
            }
          >
            <MdVisibility className="app-canvas__content-tab-icon" aria-hidden />
          </button>
          <button
            type="button"
            role="tab"
            className={`app-canvas__content-tab ${activeTab === 'journey-canvas' ? 'app-canvas__content-tab--active' : ''}`}
            onClick={() => setActiveTab('journey-canvas')}
            aria-selected={activeTab === 'journey-canvas'}
            aria-label="Journey"
          >
            <MdAccountTree className="app-canvas__content-tab-icon" aria-hidden />
            <span className="app-canvas__content-tab-label">Journey</span>
          </button>
        </div>
        {error ? (
          <div className="app-canvas__content-body app-canvas__content-body--error">
            <ErrorState error={error} onRetry={onRetry || (() => {})} />
          </div>
        ) : (
          <div className="app-canvas__content-body">
            <div
              className="app-canvas__flow-and-detail"
              style={{ display: activeTab === 'journey-canvas' ? 'flex' : 'none' }}
            >
              <div className="app-canvas__journey-flow-wrapper">
                <JourneyFlowView />
                {journeyDocument !== null && activeStepId && (
                  <div
                    className={`relative w-full shrink-0 z-10 bg-[var(--color-bg-default)] border-t border-[var(--color-border-default)] flex flex-col h-[45vh]`}
                  >
                    <StepsList />
                  </div>
                )}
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
            </div>
            <div
              className="app-canvas__preview"
              style={{ display: activeTab === 'preview' ? 'flex' : 'none' }}
            >
              <Preview document={journeyDocument} />
            </div>
          </div>
        )}
      </div>
    </main>
  );
};

export default Canvas;
