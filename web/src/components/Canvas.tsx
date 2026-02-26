import { EllipseLoader, Toast, Typography } from '@reinvention-ai/canvas-core';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MdAdd, MdClose, MdDescription, MdOpenInFull, MdRefresh } from 'react-icons/md';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';

const JOURNEY_PREVIEW_ICON = '/images/journey-preview.svg';
const JOURNEY_ROUTE_ICON = '/images/journey-route.svg';

import { useGetJourneyDetails } from '../api/session-api';
import { useConversationTitle } from '../contexts/ConversationTitleContext';
import { useStrategyFlowChannel } from '../contexts/JourneyFlowChannelContext';
import { useStrategyFlowStore } from '../contexts/JourneyFlowStoreContext';
import { useRightPanel } from '../contexts/RightPanelContext';
import { parseAndValidateStrategyFlow } from '../utils/journeyFlowTypes';

import AgentMarketplacePanel from './AgentMarketplacePanel';
import ErrorState from './ErrorState';
import JourneyFlowView from './journey-flow/JourneyFlowView';
import Preview from './Preview';
import PreviewMarkdown from './PreviewMarkdown';
import ProjectConfigurationTabs from './project-configuration/ProjectConfigurationTabs';
import StepsList from './StepsList';

interface CanvasProps {
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  sessionTitle?: string;
  onFullscreenToggle?: (isFullscreen: boolean) => void;
  canvasState?: unknown;
  /** From session (avoids duplicate useSession() which caused stream to fire twice) */
  sessionJourneyId?: string;
  sessionProjectId?: string;
}

/**
 * Canvas Component
 *
 * Middle workspace area with:
 * - Loading state during session initialization
 * - Error state with retry option
 * - Default placeholder content when ready
 */
type DocTab = { id: string; title: string; isMarketplace?: boolean };
type ViewTab = 'journey-canvas' | 'preview';

const TOPBAR_ACTIONS = [
  { key: 'save', src: '/images/journey-save.svg', ariaLabel: 'Save' },
  { key: 'users', src: '/images/journey-users.svg', ariaLabel: 'Users' },
  { key: 'share', src: '/images/journey-share.svg', ariaLabel: 'Share' },
  { key: 'download', src: '/images/journey-download.svg', ariaLabel: 'Download' },
] as const;

const BOTTOM_PANEL_HEIGHT_DEFAULT_VH = 45;
const BOTTOM_PANEL_HEIGHT_MIN_VH = 20;
const BOTTOM_PANEL_HEIGHT_MAX_VH = 35;

const CONTENT_PANEL_HEIGHT_DEFAULT_VH = 20;
const CONTENT_PANEL_HEIGHT_MIN_VH = 15;
const CONTENT_PANEL_HEIGHT_MAX_VH = 35;

const Canvas: React.FC<CanvasProps> = ({
  isLoading = false,
  error = null,
  onRetry,
  sessionTitle,
  onFullscreenToggle,
  sessionJourneyId,
  sessionProjectId,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const defaultTitle = sessionTitle || 'New Tab';
  const [docTabs, setDocTabs] = useState<DocTab[]>(() => [{ id: 'default', title: defaultTitle }]);
  const [activeDocTabId, setActiveDocTabId] = useState<string>('default');
  const [viewTab, setViewTab] = useState<ViewTab>('journey-canvas');
  const [journeyRunStarted, setJourneyRunStarted] = useState(false);
  /** When true and execution has started: show only content panel in canvas (no route to Preview.tsx). */
  const [contentPanelOnly, setContentPanelOnly] = useState(false);
  const [bottomPanelHeightVh, setBottomPanelHeightVh] = useState(BOTTOM_PANEL_HEIGHT_DEFAULT_VH);
  const [contentPanelHeightVh, setContentPanelHeightVh] = useState(CONTENT_PANEL_HEIGHT_DEFAULT_VH);
  const [showProjectConfiguration, setShowProjectConfiguration] = useState(false);
  const [showProjectSavedToast, setShowProjectSavedToast] = useState(false);
  const lastSyncedTitleRef = useRef(defaultTitle);
  const dragStartRef = useRef<
    | { panel: 'content'; y: number; heightVh: number }
    | { panel: 'step'; y: number; heightVh: number }
    | null
  >(null);
  const { document: journeyDocument } = useStrategyFlowStore();
  // Value of metadata field name="ConversationTitle" – shown in app-canvas__doc-tab-title for the default tab
  const { conversationTitle } = useConversationTitle();

  /** After run: preview = content panel only in canvas. Before run: preview = Preview.tsx (toggle disabled). */
  const isPreviewSelected = viewTab === 'preview' || (journeyRunStarted && contentPanelOnly);

  const handleContentPanelDrag = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      dragStartRef.current = { panel: 'content', y: e.clientY, heightVh: contentPanelHeightVh };
    },
    [contentPanelHeightVh]
  );

  const handleBottomPanelDrag = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      dragStartRef.current = { panel: 'step', y: e.clientY, heightVh: bottomPanelHeightVh };
    },
    [bottomPanelHeightVh]
  );

  const handlePanelPointerMove = useCallback((e: PointerEvent) => {
    const start = dragStartRef.current;
    if (start === null) return;
    const deltaY = start.y - e.clientY;
    const deltaVh = (deltaY / window.innerHeight) * 100;
    if (start.panel === 'content') {
      const next = Math.min(
        CONTENT_PANEL_HEIGHT_MAX_VH,
        Math.max(CONTENT_PANEL_HEIGHT_MIN_VH, start.heightVh + deltaVh)
      );
      setContentPanelHeightVh(next);
    } else {
      const next = Math.min(
        BOTTOM_PANEL_HEIGHT_MAX_VH,
        Math.max(BOTTOM_PANEL_HEIGHT_MIN_VH, start.heightVh + deltaVh)
      );
      setBottomPanelHeightVh(next);
    }
  }, []);

  const handlePanelPointerUp = useCallback(() => {
    dragStartRef.current = null;
  }, []);

  useEffect(() => {
    document.addEventListener('pointermove', handlePanelPointerMove);
    document.addEventListener('pointerup', handlePanelPointerUp);
    document.addEventListener('pointercancel', handlePanelPointerUp);
    return () => {
      document.removeEventListener('pointermove', handlePanelPointerMove);
      document.removeEventListener('pointerup', handlePanelPointerUp);
      document.removeEventListener('pointercancel', handlePanelPointerUp);
    };
  }, [handlePanelPointerMove, handlePanelPointerUp]);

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
  const { openStepConfig, serializePanelState, activeStepId } = useRightPanel();

  const _handleAddStep = useCallback(() => {
    openStepConfig({
      phaseId: projectId || undefined,
      journeyId: sessionJourneyId ?? undefined,
    });
  }, [projectId, sessionJourneyId, openStepConfig]);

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

      // Handle journey events
      if (meta.event === 'journey_run_started') {
        setJourneyRunStarted(true);
      }

      // Load journey document when journey_created or journey_updated
      if (meta.event === 'journey_created' || meta.event === 'journey_updated') {
        if (meta.event === 'journey_created') setJourneyRunStarted(false);
        const journeyId = meta.journey_id ?? meta.journeyId;
        const effectiveProjectId = meta.project_id ?? meta.projectId ?? sessionProjectId;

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

      // Handle project-related events
      if (
        meta.event === 'project_init_response' ||
        meta.event === 'project_created' ||
        meta.event === 'project_updated' ||
        meta.event === 'project_configuration_requested' ||
        meta.event === 'show_project_configuration'
      ) {
        setShowProjectConfiguration(true);
      }

      // Handle project save/close events
      if (meta.event === 'project_saved' || meta.event === 'project_configuration_closed') {
        setShowProjectConfiguration(false);
      }
    };
    window.addEventListener('llm-system-event', handler);
    return () => window.removeEventListener('llm-system-event', handler);
  }, [getJourneyDetails, loadStrategyFlowFromChat, sessionProjectId]);

  // Handle project-configuration event (for programmatic control)
  useEffect(() => {
    // Listen for custom 'project-configuration' event
    const handleProjectConfigurationEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{ action?: 'show' | 'toggle' | 'hide' | 'close' }>;
      const action = customEvent.detail?.action;

      if (action === 'toggle') {
        setShowProjectConfiguration((prev) => !prev);
      } else if (action === 'hide' || action === 'close') {
        setShowProjectConfiguration(false);
      } else {
        // Default to 'show'
        setShowProjectConfiguration(true);
      }
    };

    window.addEventListener('project-configuration', handleProjectConfigurationEvent);

    // Expose function to window for console access
    const triggerProjectConfiguration = (action: 'show' | 'toggle' | 'hide' = 'show') => {
      window.dispatchEvent(
        new CustomEvent('project-configuration', {
          detail: { action },
        })
      );
    };

    (
      window as Window & { triggerProjectConfiguration?: typeof triggerProjectConfiguration }
    ).triggerProjectConfiguration = triggerProjectConfiguration;

    return () => {
      window.removeEventListener('project-configuration', handleProjectConfigurationEvent);
      delete (window as Window & { triggerProjectConfiguration?: unknown })
        .triggerProjectConfiguration;
    };
  }, []);

  // Handle project configuration save
  const handleProjectSave = useCallback(() => {
    // Dispatch event to notify other components
    window.dispatchEvent(
      new CustomEvent('project-saved', {
        detail: { projectId: sessionProjectId },
      })
    );
    // Show success toast
    setShowProjectSavedToast(true);
  }, [sessionProjectId]);

  // Handle project configuration close
  const handleProjectClose = useCallback(() => {
    setShowProjectConfiguration(false);
    // Dispatch event to notify other components
    window.dispatchEvent(
      new CustomEvent('project-configuration-closed', {
        detail: { projectId: sessionProjectId },
      })
    );
  }, [sessionProjectId]);

  const _handleFullscreenToggle = () => {
    const newFullscreenState = !isFullscreen;
    setIsFullscreen(newFullscreenState);
    onFullscreenToggle?.(newFullscreenState);
  };

  const handleNewDocTab = () => {
    const id = `tab-${Date.now()}`;
    setDocTabs((prev) => [...prev, { id, title: 'New Tab' }]);
    setActiveDocTabId(id);
  };

  const handleCloseDocTab = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation();
    setDocTabs((prev) => {
      const filtered = prev.filter((tab) => tab.id !== tabId);
      if (filtered.length === 0) {
        return [{ id: 'default', title: defaultTitle }];
      }
      return filtered;
    });

    if (activeDocTabId === tabId) {
      const remainingTabs = docTabs.filter((tab) => tab.id !== tabId);
      if (remainingTabs.length > 0) {
        setActiveDocTabId(remainingTabs[0].id);
      } else {
        setActiveDocTabId('default');
      }
    }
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

  const handleCloseMarketplace = () => {
    const marketplaceTab = docTabs.find((tab) => tab.isMarketplace);
    if (marketplaceTab) {
      const filtered = docTabs.filter((tab) => tab.id !== marketplaceTab.id);
      setDocTabs(filtered.length === 0 ? [{ id: 'default', title: defaultTitle }] : filtered);
      setActiveDocTabId(filtered.length > 0 ? filtered[0].id : 'default');
    }
  };

  useEffect(() => {
    const handleOpenMarketplace = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      // Check if marketplace tab already exists
      const existingMarketplaceTab = docTabs.find((tab) => tab.isMarketplace);
      if (existingMarketplaceTab) {
        setActiveDocTabId(existingMarketplaceTab.id);
        return;
      }

      // Create new marketplace tab
      setDocTabs((prev) => [...prev, { id: tabId, title: 'Marketplace', isMarketplace: true }]);
      setActiveDocTabId(tabId);
    };

    window.addEventListener('open-marketplace', handleOpenMarketplace);
    return () => window.removeEventListener('open-marketplace', handleOpenMarketplace);
  }, [docTabs]);

  const activeTab = docTabs.find((tab) => tab.id === activeDocTabId);
  const isMarketplaceActive = activeTab?.isMarketplace === true;

  return (
    <>
      <main className={`app-canvas ${isFullscreen ? 'app-canvas--fullscreen' : ''}`}>
        {/* Top bar: Chrome-style doc tabs + new tab, then actions */}
        <div className="app-canvas__topbar">
          <div className="app-canvas__topbar-left">
            <div className="app-canvas__tab-bar">
              <div className="app-canvas__doc-tabs" role="tablist" aria-label="Document tabs">
                {docTabs.map((tab) => {
                  const tabDisplayTitle =
                    tab.id === 'default' && conversationTitle != null && conversationTitle !== ''
                      ? conversationTitle
                      : tab.title;
                  return (
                    <div
                      key={tab.id}
                      role="tab"
                      aria-selected={activeDocTabId === tab.id}
                      aria-label={`Document: ${tabDisplayTitle}`}
                      title={tabDisplayTitle}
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
                      <span className="app-canvas__doc-tab-title">{tabDisplayTitle}</span>
                      {docTabs.length > 1 && (
                        <button
                          type="button"
                          className="app-canvas__doc-tab-close"
                          aria-label={`Close ${tabDisplayTitle}`}
                          onClick={(e) => handleCloseDocTab(e, tab.id)}
                          onMouseDown={(e) => e.stopPropagation()}
                        >
                          <MdClose aria-hidden />
                        </button>
                      )}
                    </div>
                  );
                })}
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

        {/* Main content area */}
        <div className="app-canvas__content">
          {isMarketplaceActive ? (
            <div
              className="w-full overflow-hidden -mt-spacing-xl"
              style={{ height: 'calc(100vh - var(--size-header-height))' }}
            >
              <AgentMarketplacePanel onBack={handleCloseMarketplace} embedded />
            </div>
          ) : (
            <>
              <div className="app-canvas__content-actions">
                <div className="app-canvas__view-toggle" role="group" aria-label="Canvas view">
                  <button
                    type="button"
                    className="app-canvas__view-toggle-pill"
                    role="switch"
                    aria-checked={!isPreviewSelected}
                    aria-label="Toggle between Preview and Journey"
                    title={
                      !journeyRunStarted
                        ? 'Preview available after journey run starts'
                        : isPreviewSelected
                          ? 'Preview (click for Journey)'
                          : 'Journey (click for Preview)'
                    }
                    onClick={() => {
                      if (!journeyRunStarted) return;
                      if (isPreviewSelected) {
                        setContentPanelOnly(false);
                        setViewTab('journey-canvas');
                      } else {
                        setViewTab('journey-canvas');
                        setContentPanelOnly(true);
                      }
                    }}
                    disabled={!journeyRunStarted}
                  >
                    <span className="app-canvas__view-toggle-track">
                      <span
                        className="app-canvas__view-toggle-thumb"
                        style={{
                          transform: isPreviewSelected
                            ? 'translateY(-50%) translateX(0)'
                            : 'translateY(-50%) translateX(30px)',
                        }}
                      >
                        {isPreviewSelected ? (
                          <img
                            src={JOURNEY_PREVIEW_ICON}
                            alt=""
                            className="app-canvas__view-toggle-thumb-icon"
                            aria-hidden
                          />
                        ) : (
                          <img
                            src={JOURNEY_ROUTE_ICON}
                            alt=""
                            className="app-canvas__view-toggle-thumb-icon"
                            aria-hidden
                          />
                        )}
                      </span>
                      <span className="app-canvas__view-toggle-zone app-canvas__view-toggle-zone--left">
                        <img src={JOURNEY_PREVIEW_ICON} alt="" aria-hidden />
                      </span>
                      <span className="app-canvas__view-toggle-zone app-canvas__view-toggle-zone--right">
                        <img src={JOURNEY_ROUTE_ICON} alt="" aria-hidden />
                      </span>
                    </span>
                  </button>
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
                      aria-label={ariaLabel}
                      title={ariaLabel}
                      onClick={
                        key === 'share'
                          ? handleShare
                          : key === 'save'
                            ? () => setShowProjectConfiguration(true)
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
                      {/* Project Configuration Panel */}
                      {showProjectConfiguration && (
                        <div className="relative w-full shrink-0 z-20 bg-[var(--color-bg-default)] border-t border-[var(--color-border-default)]">
                          <ProjectConfigurationTabs
                            onSave={handleProjectSave}
                            onClose={handleProjectClose}
                          />
                        </div>
                      )}
                      {journeyDocument !== null && activeStepId && (
                        <>
                          {/* Content panel – only when user has toggled to Preview mode (not on step click) */}
                          {contentPanelOnly && (
                            <div
                              className="relative w-full shrink-0 z-10 bg-[var(--color-bg-default)] border-t border-[var(--color-border-default)] flex flex-col"
                              style={{
                                height: `${contentPanelHeightVh}vh`,
                                minHeight: `${CONTENT_PANEL_HEIGHT_MIN_VH}vh`,
                                maxHeight: `${CONTENT_PANEL_HEIGHT_MAX_VH}vh`,
                              }}
                            >
                              <div
                                role="separator"
                                aria-label="Resize content panel"
                                tabIndex={0}
                                onPointerDown={handleContentPanelDrag}
                                className="absolute left-0 right-0 top-0 h-3 cursor-ns-resize flex items-center justify-center z-20 touch-none before:content-[''] before:absolute before:left-1/2 before:top-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:w-12 before:h-1 before:rounded-full before:bg-[var(--color-border-default)]"
                              />
                              <div className="flex flex-col flex-1 min-h-0 pt-3">
                                <div className="flex items-center justify-between shrink-0 px-4 py-2 border-b border-[var(--color-border-default)] bg-[var(--color-bg-default)]">
                                  <div className="flex items-center gap-2">
                                    <MdDescription
                                      className="w-5 h-5 shrink-0 text-[var(--color-text-secondary)]"
                                      aria-hidden
                                    />
                                    <Typography
                                      variant="body-md"
                                      as="h3"
                                      className="text-base font-bold text-[var(--color-text-primary)]"
                                    >
                                      Content
                                    </Typography>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      aria-label="Refresh content"
                                      className="flex items-center justify-center w-8 h-8 rounded border border-[var(--color-border-default)] p-0 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-muted)]"
                                    >
                                      <MdRefresh className="w-5 h-5" aria-hidden />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label="Expand content"
                                      className="flex items-center justify-center w-8 h-8 rounded border border-[var(--color-border-default)] p-0 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-muted)]"
                                    >
                                      <MdOpenInFull className="w-5 h-5" aria-hidden />
                                    </button>
                                  </div>
                                </div>
                                <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-4">
                                  <div className="w-full h-full flex items-center justify-center overflow-auto rounded-lg px-4 py-3 text-[var(--color-text-secondary)]">
                                    <PreviewMarkdown />
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                          {/* Step Configuration panel – always shown when a step is selected; collapsed to header when Preview mode */}
                          <div
                            className="relative w-full shrink-0 z-10 bg-[var(--color-bg-default)] border-t border-[var(--color-border-default)] flex flex-col"
                            style={{
                              height: contentPanelOnly ? undefined : `${bottomPanelHeightVh}vh`,
                              minHeight: contentPanelOnly
                                ? undefined
                                : `${BOTTOM_PANEL_HEIGHT_MIN_VH}vh`,
                              maxHeight: contentPanelOnly
                                ? undefined
                                : `${BOTTOM_PANEL_HEIGHT_MAX_VH}vh`,
                            }}
                          >
                            {!contentPanelOnly && (
                              <div
                                role="separator"
                                aria-label="Resize step configuration panel"
                                tabIndex={0}
                                onPointerDown={handleBottomPanelDrag}
                                className="absolute left-0 right-0 top-0 h-3 cursor-ns-resize flex items-center justify-center z-20 touch-none before:content-[''] before:absolute before:left-1/2 before:top-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:w-12 before:h-1 before:rounded-full before:bg-[var(--color-border-default)]"
                              />
                            )}
                            <div className="flex flex-col flex-1 min-h-0 pt-3">
                              <StepsList collapsed={contentPanelOnly} />
                            </div>
                          </div>
                        </>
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
                  {/* Full Preview.tsx only when not yet run; after run, preview = content panel only in canvas */}
                  <div
                    className="app-canvas__preview"
                    style={{
                      display: viewTab === 'preview' && !journeyRunStarted ? 'flex' : 'none',
                    }}
                  >
                    <Preview document={journeyDocument} />
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>
      {showProjectSavedToast && (
        <Toast
          title="Project saved successfully!"
          variant="success"
          projectName={sessionTitle}
          onClose={() => setShowProjectSavedToast(false)}
        />
      )}
    </>
  );
};

export default Canvas;
