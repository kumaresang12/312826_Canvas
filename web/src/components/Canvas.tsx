import { EllipseLoader } from '@reinvention-ai/canvas-core';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MdAdd, MdClose } from 'react-icons/md';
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
type DocTab = { id: string; title: string };
type ViewTab = 'journey-canvas' | 'preview';

const TOPBAR_ACTIONS = [
  { key: 'save', src: '/images/journey-save.svg', ariaLabel: 'Save' },
  { key: 'users', src: '/images/journey-users.svg', ariaLabel: 'Users' },
  { key: 'share', src: '/images/journey-share.svg', ariaLabel: 'Share' },
  { key: 'download', src: '/images/journey-download.svg', ariaLabel: 'Download' },
  { key: 'rocket', src: '/images/journey-rocket.svg', ariaLabel: 'Fullscreen' },
] as const;

const Canvas: React.FC<CanvasProps> = ({
  isLoading = false,
  error = null,
  onRetry,
  sessionTitle,
  onFullscreenToggle,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const defaultTitle = sessionTitle || 'Reinvent Strategy - Citibank Account';
  const [docTabs, setDocTabs] = useState<DocTab[]>(() => [{ id: 'default', title: defaultTitle }]);
  const [activeDocTabId, setActiveDocTabId] = useState<string>('default');
  const [viewTab, setViewTab] = useState<ViewTab>('journey-canvas');
  const [journeyRunStarted, setJourneyRunStarted] = useState(false);
  const lastSyncedTitleRef = useRef(defaultTitle);
  const { document: journeyDocument } = useStrategyFlowStore();

  const isPreviewEnabled = journeyRunStarted;

  // Keep the first/default tab title in sync with session title when it's the only tab (only when title actually changes)
  useEffect(() => {
    if (lastSyncedTitleRef.current === defaultTitle) return;
    lastSyncedTitleRef.current = defaultTitle;
    setDocTabs((prev) => {
      if (prev.length === 1 && prev[0].id === 'default') {
        return [{ id: 'default', title: defaultTitle }];
      }
      return prev;
    });
  }, [defaultTitle]);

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

      if (meta.event === 'journey_run_started') {
        setJourneyRunStarted(true);
      }

      // Load journey document when journey_created or journey_updated
      if (meta.event === 'journey_created' || meta.event === 'journey_updated') {
        if (meta.event === 'journey_created') setJourneyRunStarted(false);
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

  const handleNewDocTab = () => {
    const id = `tab-${Date.now()}`;
    setDocTabs((prev) => [...prev, { id, title: 'Untitled' }]);
    setActiveDocTabId(id);
  };

  const handleCloseDocTab = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation();
    setDocTabs((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((t) => t.id !== tabId);
      if (activeDocTabId === tabId) {
        const idx = prev.findIndex((t) => t.id === tabId);
        const newActive = next[Math.max(0, idx - 1)]?.id ?? next[0]?.id;
        setActiveDocTabId(newActive);
      }
      return next;
    });
  };

  const handleSelectDocTab = (tabId: string) => setActiveDocTabId(tabId);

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
      {/* Top bar: Chrome-style doc tabs + new tab, then actions */}
      <div className="app-canvas__topbar">
        <div className="app-canvas__topbar-left">
          <div className="app-canvas__tab-bar">
            <div className="app-canvas__doc-tabs" role="tablist" aria-label="Document tabs">
              {docTabs.map((tab) => (
                <div
                  key={tab.id}
                  role="tab"
                  aria-selected={activeDocTabId === tab.id}
                  aria-label={`Document: ${tab.title}`}
                  title={tab.title}
                  tabIndex={0}
                  className={`app-canvas__doc-tab app-canvas__doc-tab--selectable ${activeDocTabId === tab.id ? 'app-canvas__doc-tab--active' : ''}`}
                  onClick={() => handleSelectDocTab(tab.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectDocTab(tab.id);
                    }
                  }}
                >
                  <span className="app-canvas__doc-tab-title">{tab.title}</span>
                  <button
                    type="button"
                    className="app-canvas__doc-tab-close"
                    aria-label={`Close ${tab.title}`}
                    onClick={(e) => handleCloseDocTab(e, tab.id)}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <MdClose aria-hidden />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="app-canvas__doc-tab-new"
              aria-label="New tab"
              title="New tab"
              onClick={handleNewDocTab}
            >
              <MdAdd aria-hidden />
            </button>
          </div>
        </div>
      </div>

      {/* Main content area: view toggle (Preview | Journey) | action icons */}
      <div className="app-canvas__content">
        <div className="app-canvas__content-actions">
          <div className="app-canvas__view-toggle" role="group" aria-label="Canvas view">
            <span
              className={`app-canvas__view-toggle-label ${viewTab === 'preview' ? 'app-canvas__view-toggle-label--active' : ''} ${!isPreviewEnabled ? 'app-canvas__view-toggle-label--disabled' : ''}`}
              onClick={() => isPreviewEnabled && setViewTab('preview')}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && isPreviewEnabled) {
                  e.preventDefault();
                  setViewTab('preview');
                }
              }}
              role="button"
              tabIndex={isPreviewEnabled ? 0 : -1}
              aria-pressed={viewTab === 'preview'}
              aria-disabled={!isPreviewEnabled}
              title={!isPreviewEnabled ? 'Preview available when journey run starts' : 'Preview'}
            >
              Preview
            </span>
            <button
              type="button"
              className="app-canvas__view-toggle-switch"
              role="switch"
              aria-checked={viewTab === 'journey-canvas'}
              aria-label="Toggle between Preview and Journey"
              title="Toggle view"
              onClick={() =>
                setViewTab((prev) => (prev === 'journey-canvas' ? 'preview' : 'journey-canvas'))
              }
              disabled={!isPreviewEnabled}
            >
              <span className="app-canvas__view-toggle-track">
                <span
                  className="app-canvas__view-toggle-thumb"
                  style={{
                    transform: viewTab === 'preview' ? 'translateX(0)' : 'translateX(100%)',
                  }}
                />
              </span>
            </button>
            <span
              className={`app-canvas__view-toggle-label ${viewTab === 'journey-canvas' ? 'app-canvas__view-toggle-label--active' : ''}`}
              onClick={() => setViewTab('journey-canvas')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setViewTab('journey-canvas');
                }
              }}
              role="button"
              tabIndex={0}
              aria-pressed={viewTab === 'journey-canvas'}
              title="Journey"
            >
              Journey
            </span>
          </div>
          <span className="app-canvas__content-actions-separator" aria-hidden>
            |
          </span>
          <div className="app-canvas__content-actions-right">
            {TOPBAR_ACTIONS.map(({ key, src, ariaLabel }) => (
              <button
                key={key}
                type="button"
                className="app-canvas__action-icon"
                aria-label={
                  key === 'rocket' ? (isFullscreen ? 'Exit fullscreen' : 'Fullscreen') : ariaLabel
                }
                title={ariaLabel}
                onClick={
                  key === 'share'
                    ? handleShare
                    : key === 'rocket'
                      ? handleFullscreenToggle
                      : undefined
                }
              >
                <img src={src} alt="" aria-hidden className="app-canvas__action-icon-img" />
              </button>
            ))}
          </div>
        </div>
        {error ? (
          <div className="app-canvas__content-body app-canvas__content-body--error">
            <ErrorState error={error} onRetry={onRetry || (() => {})} />
          </div>
        ) : (
          <div className="app-canvas__content-body">
            <div
              className="app-canvas__flow-and-detail"
              style={{ display: viewTab === 'journey-canvas' ? 'flex' : 'none' }}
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
              style={{ display: viewTab === 'preview' ? 'flex' : 'none' }}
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
