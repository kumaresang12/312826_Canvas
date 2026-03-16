import { EllipseLoader, Toast } from '@reinvention-ai/canvas-core';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MdAdd, MdClose } from 'react-icons/md';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';

import { useGetJourneyDetails } from '../api/session-api';
import Collections from '../pages/CollectionsPage';
import {
  useCanvasSessionStore,
  useConversationTitleStore,
  useRightPanel,
  useStepProgress,
  useStrategyFlowChannel,
  useStrategyFlowStore,
} from '../stores';
import { parseAndValidateStrategyFlow } from '../utils/journeyFlowTypes';

import AgentMarketplacePanel from './AgentMarketplacePanel';
import { MarketplaceDashboard } from './dashboard/MarketplaceDashboard';
import ErrorState from './ErrorState';
import FullScreenMarkdownPreview from './FullScreenMarkdownPreview';
import JourneyFlowDiagramReactFlowView from './journey-flow/JourneyFlowDiagramReactFlowView';
import Preview from './Preview';
import ProjectConfigurationTabs from './project-configuration/ProjectConfigurationTabs';
import StepsList from './StepsList';
import Worklist from './Worklist';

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
  /** Journey status from session API (journey_started, journey_completed, etc.) */
  journeyStatus?: string;
}

/**
 * Canvas Component
 *
 * Middle workspace area with:
 * - Loading state during session initialization
 * - Error state with retry option
 * - Default placeholder content when ready
 */
type DocTab = {
  id: string;
  title: string;
  isMarketplace?: boolean;
  isDashboard?: boolean;
  isWorklist?: boolean;
  isCollections?: boolean;
};
type ViewTab = 'journey-canvas' | 'preview';

const BOTTOM_PANEL_HEIGHT_DEFAULT_VH = 45;
const BOTTOM_PANEL_HEIGHT_MIN_VH = 20;
const BOTTOM_PANEL_HEIGHT_MAX_VH = 75;

const CONTENT_PANEL_HEIGHT_DEFAULT_VH = 20;
/** In Preview mode, content panel opens at min height (35vh) and can be extended up to 75vh via drag. */
const CONTENT_PANEL_HEIGHT_MIN_VH = 35;
const CONTENT_PANEL_HEIGHT_MAX_VH = 75;

const Canvas: React.FC<CanvasProps> = ({
  isLoading = false,
  error = null,
  onRetry,
  sessionTitle,
  onFullscreenToggle,
  sessionJourneyId,
  sessionProjectId,
  journeyStatus,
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
  const [_contentPanelHeightVh, setContentPanelHeightVh] = useState(
    CONTENT_PANEL_HEIGHT_DEFAULT_VH
  );
  const [showProjectConfiguration, setShowProjectConfiguration] = useState(false);
  const [showProjectSavedToast, setShowProjectSavedToast] = useState(false);
  const lastSyncedTitleRef = useRef(defaultTitle);
  const dragStartRef = useRef<
    | { panel: 'content'; y: number; heightVh: number }
    | { panel: 'step'; y: number; heightVh: number }
    | null
  >(null);
  const { document: journeyDocument } = useStrategyFlowStore();
  // journey_title for app-canvas__doc-tab-title: from draft workflow.title, session.title, or ConversationTitle in messages
  const conversationTitle = useConversationTitleStore((s) => s.conversationTitle);
  const { resetProgress } = useStepProgress();

  // Check journey_status from session API to enable preview
  useEffect(() => {
    if (journeyStatus === 'execution_started' || journeyStatus === 'execution_completed') {
      setJourneyRunStarted(true);
    }
  }, [journeyStatus]);

  /** After run: preview = content panel only in canvas. Before run: preview = Preview.tsx (toggle disabled). */
  const isPreviewSelected = viewTab === 'preview' || (journeyRunStarted && contentPanelOnly);

  // When true, Steps panel should render header-only (used in Preview and content-panel-only modes)
  // const shouldCollapseSteps = contentPanelOnly || (viewTab === 'preview' && !journeyRunStarted);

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
  const { loadStrategyFlowFromChat, setDocumentFreeze } = useStrategyFlowChannel();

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

      if (!meta?.event) {
        return;
      }

      // Handle journey events
      if (meta.event === 'journey_run_started') {
        setJourneyRunStarted(true);
        // Freeze document so a subsequent load (e.g. from message effect) does not overwrite canvas with empty/minimal doc
        setDocumentFreeze(true);
      }

      // Load journey document when journey_created or journey_updated
      if (meta.event === 'journey_created' || meta.event === 'journey_updated') {
        setDocumentFreeze(false);
        if (meta.event === 'journey_created') {
          // Only reset journeyRunStarted if it hasn't been started yet
          // If journey_run_started already happened, keep it true
          setJourneyRunStarted((prev) => {
            if (prev === true) {
              return true; // Keep it enabled if already started
            }
            return false; // Reset only if not started
          });
          // Reset progress for new journey to clear badges/localStorage from previous journey
          resetProgress();
        }
        const journeyId = meta.journey_id ?? meta.journeyId;
        const effectiveProjectId = meta.project_id ?? meta.projectId ?? sessionProjectId;

        if (journeyId && typeof journeyId === 'string' && journeyId.length > 0) {
          // Sync journeyId to canvas session store so StepsList Save can call PUT /v1/journeys/{journey_id}/draft
          useCanvasSessionStore.getState().setJourneyId(journeyId);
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
  }, [getJourneyDetails, loadStrategyFlowFromChat, setDocumentFreeze, sessionProjectId]);

  // When opening a session that has a journey (e.g. from Recent Sessions with journey_ids), load draft once and set tab title only from real journey_title
  const draftLoadedForJourneyIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!sessionJourneyId) {
      draftLoadedForJourneyIdRef.current = null;
      return;
    }
    if (sessionJourneyId === draftLoadedForJourneyIdRef.current) return;
    draftLoadedForJourneyIdRef.current = sessionJourneyId;
    getJourneyDetails(sessionJourneyId, sessionProjectId)
      .then((doc) => {
        const parsed = parseAndValidateStrategyFlow(doc);
        if (parsed) {
          loadStrategyFlowFromChat(parsed);
          // Set app-canvas__doc-tab-title only when draft has a real journey_title (not generic workflow placeholder)
          const raw =
            typeof parsed.workflow?.title === 'string' ? parsed.workflow.title.trim() : '';
          const genericWorkflowTitles = new Set([
            'strategy',
            'workflow',
            'journey initializing...',
          ]);
          const isRealJourneyTitle =
            raw.length > 0 && !genericWorkflowTitles.has(raw.toLowerCase());
          if (isRealJourneyTitle) {
            useConversationTitleStore.getState().setConversationTitle(raw);
          }
        }
      })
      .catch((err) => {
        console.warn('[Canvas] Failed to load journey draft for session:', err);
        draftLoadedForJourneyIdRef.current = null;
      });
  }, [sessionJourneyId, sessionProjectId, getJourneyDetails, loadStrategyFlowFromChat]);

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
    // Close project configuration panel
    setShowProjectConfiguration(false);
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

  const handleCloseMarketplaceTab = useCallback(() => {
    const marketplaceTab = docTabs.find((tab) => tab.isMarketplace);
    if (marketplaceTab) {
      const filtered = docTabs.filter((tab) => tab.id !== marketplaceTab.id);
      setDocTabs(filtered.length === 0 ? [{ id: 'default', title: defaultTitle }] : filtered);
      setActiveDocTabId(filtered.length > 0 ? filtered[0].id : 'default');
    }
  }, [docTabs, defaultTitle]);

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

  const handleTogglePreview = useCallback((toPreview: boolean) => {
    if (toPreview) {
      setViewTab('journey-canvas');
      setContentPanelOnly(true);
      setContentPanelHeightVh(CONTENT_PANEL_HEIGHT_MIN_VH);
    } else {
      setContentPanelOnly(false);
      setViewTab('journey-canvas');
    }
  }, []);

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
    const handleDashboard = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      // Check if dashboard tab already exists
      const existingDashboardTab = docTabs.find((tab) => tab.isDashboard);
      if (existingDashboardTab) {
        setActiveDocTabId(existingDashboardTab.id);
        return;
      }
      // Create new dashboard tab
      setDocTabs((prev) => [...prev, { id: tabId, title: 'Dashboard', isDashboard: true }]);
      setActiveDocTabId(tabId);
    };

    const handleOpenCollections = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      // Check if collections tab already exists
      const existingCollectionsTab = docTabs.find((tab) => tab.isCollections);
      if (existingCollectionsTab) {
        setActiveDocTabId(existingCollectionsTab.id);
        return;
      }
      // Create new collections tab
      setDocTabs((prev) => [...prev, { id: tabId, title: 'Collections', isCollections: true }]);
      setActiveDocTabId(tabId);
    };
    const handleWorklist = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      // Check if worklist tab already exists
      const existingWorklistTab = docTabs.find((tab) => tab.isWorklist);
      if (existingWorklistTab) {
        setActiveDocTabId(existingWorklistTab.id);
        return;
      }
      // Create new worklist tab
      setDocTabs((prev) => [...prev, { id: tabId, title: 'Worklist', isWorklist: true }]);
      setActiveDocTabId(tabId);
    };

    window.addEventListener('open-marketplace', handleOpenMarketplace);
    window.addEventListener('open-dashboard', handleDashboard);
    window.addEventListener('open-collections', handleOpenCollections);
    window.addEventListener('open-worklist', handleWorklist);
    return () => {
      window.removeEventListener('open-marketplace', handleOpenMarketplace);
      window.removeEventListener('open-dashboard', handleDashboard);
      window.removeEventListener('open-collections', handleOpenCollections);
      window.removeEventListener('open-worklist', handleWorklist);
    };
  }, [docTabs]);

  const activeTab = docTabs.find((tab) => tab.id === activeDocTabId);
  const isMarketplaceActive = activeTab?.isMarketplace === true;
  const isDashboardActive = activeTab?.isDashboard === true;
  const isCollectionsActive = activeTab?.isCollections === true;
  const isWorklistActive = activeTab?.isWorklist === true;

  return (
    <>
      <main className={`app-canvas ${isFullscreen ? 'app-canvas--fullscreen' : ''}`}>
        {/* Top bar: Chrome-style doc tabs + new tab, then actions */}
        <div className="app-canvas__topbar">
          <div className="app-canvas__topbar-left">
            <div className="app-canvas__tab-bar">
              <div className="app-canvas__doc-tabs" role="tablist" aria-label="Document tabs">
                {docTabs.map((tab) => {
                  // Bind journey_title to app-canvas__doc-tab-title for the default tab
                  const journeyTitle =
                    tab.id === 'default' && conversationTitle != null && conversationTitle !== ''
                      ? conversationTitle
                      : null;
                  const tabDisplayTitle = journeyTitle ?? tab.title;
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
                      {docTabs.length > 1 && tab.id !== 'default' && (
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
              className="w-full overflow-hidden"
              style={{ height: 'calc(100vh - var(--size-header-height))' }}
            >
              <AgentMarketplacePanel
                onBack={handleCloseMarketplaceTab}
                embedded={true}
                showHeader={false}
                headerVariant="compact"
              />
            </div>
          ) : isDashboardActive ? (
            <div
              className="w-full overflow-hidden"
              style={{ height: 'calc(100vh - var(--size-header-height))' }}
            >
              <MarketplaceDashboard inTab={true} />
            </div>
          ) : isCollectionsActive ? (
            <div
              className="w-full overflow-hidden"
              style={{ height: 'calc(100vh - var(--size-header-height))' }}
            >
              <Collections />
            </div>
          ) : isWorklistActive ? (
            <div
              className="w-full overflow-hidden"
              style={{ height: 'calc(100vh - var(--size-header-height))' }}
            >
              <Worklist />
            </div>
          ) : (
            <>
              {error ? (
                <div className="app-canvas__content-body app-canvas__content-body--error">
                  <ErrorState error={error} onRetry={onRetry || (() => {})} />
                </div>
              ) : (
                <div className="app-canvas__content-body">
                  <div
                    className="app-canvas__flow-and-detail"
                    style={{
                      display:
                        viewTab === 'journey-canvas' && !(journeyRunStarted && contentPanelOnly)
                          ? 'flex'
                          : 'none',
                    }}
                  >
                    <div className="app-canvas__journey-flow-wrapper">
                      <JourneyFlowDiagramReactFlowView
                        journeyRunStarted={journeyRunStarted}
                        isPreviewSelected={isPreviewSelected}
                        onTogglePreview={handleTogglePreview}
                        onShare={handleShare}
                        onOpenProjectConfig={() => setShowProjectConfiguration(true)}
                      />
                      {/* Project Configuration Panel */}
                      {showProjectConfiguration && (
                        <div className="relative w-full shrink-0 z-20 bg-[var(--color-bg-default)] border-t border-[var(--color-border-default)]">
                          <ProjectConfigurationTabs
                            onSave={handleProjectSave}
                            onClose={handleProjectClose}
                          />
                        </div>
                      )}
                      {journeyDocument !== null && (
                        <>
                          {/* Journey mode: step configuration panel when a step is selected */}
                          {activeStepId && (
                            <div
                              className="relative w-full shrink-0 z-10 bg-[var(--color-bg-default)] border-t border-[var(--color-border-default)] flex flex-col"
                              style={{
                                height: `${bottomPanelHeightVh}vh`,
                                minHeight: `${BOTTOM_PANEL_HEIGHT_MIN_VH}vh`,
                                maxHeight: `${BOTTOM_PANEL_HEIGHT_MAX_VH}vh`,
                              }}
                            >
                              <div
                                role="separator"
                                aria-label="Resize step configuration panel"
                                tabIndex={0}
                                onPointerDown={handleBottomPanelDrag}
                                className="absolute left-0 right-0 top-0 h-3 cursor-ns-resize flex items-center justify-center z-20 touch-none before:content-[''] before:absolute before:left-1/2 before:top-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:w-12 before:h-1 before:rounded-full before:bg-[var(--color-border-default)]"
                              />
                              <div className="flex flex-col flex-1 min-h-0 pt-3">
                                <StepsList collapsed={false} />
                              </div>
                            </div>
                          )}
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
                  {/* Full Preview.tsx only when not yet run; after run, full-screen markdown preview replaces canvas */}
                  <div
                    className="app-canvas__preview"
                    style={{
                      display: viewTab === 'preview' && !journeyRunStarted ? 'flex' : 'none',
                    }}
                  >
                    <Preview document={journeyDocument} />
                  </div>
                  {/* Full-screen markdown preview — shown after journey run starts and preview is toggled on */}
                  {journeyRunStarted && contentPanelOnly && (
                    <div
                      style={{
                        display: 'flex',
                        height: '100%',
                        width: '100%',
                        position: 'relative',
                        zIndex: 10,
                      }}
                    >
                      <FullScreenMarkdownPreview onClose={() => setContentPanelOnly(false)} />
                    </div>
                  )}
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
