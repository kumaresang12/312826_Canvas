import { Typography } from '@reinvention-ai/canvas-core';
import React from 'react';
import { MdClose } from 'react-icons/md';

import { MarkdownRenderer } from '../chat/MarkdownRenderer';
import { AskModeToolbar } from '../AskModeToolbar';
import { McpVideoRenderer } from '../../mcp/components/McpVideoRenderer';
import { McpImageRenderer } from '../../mcp/components/McpImageRenderer';
import CanvasMcpPanel from '../../mcp/components/CanvasMcpPanel';
import ErrorState from '../ErrorState';
import FullScreenMarkdownPreview from '../FullScreenMarkdownPreview';
import JourneyFlowEmptyState from '../journey-flow/JourneyFlowEmptyState';
import HierarchicalJourneyFlowView from '../journey-flow/HierarchicalJourneyFlowView';
import CanvasWorkspaceView from '../canvas-workspace/CanvasWorkspaceView';
import MonacoExplorer from '../MonacoExplorer';
import Preview from '../Preview';
import PreviewMarkdown from '../PreviewMarkdown';
import ProjectConfigurationTabs from '../project-configuration/ProjectConfigurationTabs';
import ProjectDetailsPanel from '../project-configuration/ProjectDetailsDataView';
import StepsList from '../StepsList';
import type { StrategyFlowStep as StrategyFlowPanelStep } from '../../utils/journeyFlowTypes';
import { CanvasDocTabBar } from './CanvasDocTabBar';
import { CanvasEmbeddedTabContent } from './CanvasEmbeddedTabContent';
import { CanvasToasts } from './CanvasToasts';
import {
  BOTTOM_PANEL_HEIGHT_MAX_VH,
  BOTTOM_PANEL_HEIGHT_MIN_VH,
  CONTENT_PANEL_HEIGHT_MAX_VH,
  CONTENT_PANEL_HEIGHT_MIN_VH,
} from './constants';
import type { CanvasViewModel } from './useCanvasController';

export function CanvasView(props: CanvasViewModel) {
  const {
    error,
    onRetry,
    onRequestNewChatTabStart,
    sessionTitle,
    isFullscreen,
    docTabs,
    activeDocTabId,
    getConversationTitle,
    handleSelectDocTab,
    handleCloseDocTab,
    handleNewDocTab,
    activeTab,
    isMarketplaceActive,
    isCollectionsActive,
    isProjectsActive,
    isWorklistActive,
    isFavoritesActive,
    isDashboardActive,
    isUserDashboardActive,
    activeMicroFrontendId,
    isAmsDashboardActive,
    isAgentsActive,
    isAgentCreationActive,
    handleCloseMarketplaceTab,
    handleAmsDashboardActiveTabChange,
    handleAmsIncidentChatSessionChange,
    isMonacoExplorerOpen,
    activeChatSessionId,
    monacoExplorerSource,
    publishedFolderPath,
    publishedExplorerSource,
    toggleMonacoExplorer,
    viewTab,
    journeyRunStarted,
    contentPanelOnly,
    previewPublishedCodeSource,
    askModeItems,
    askModeCopied,
    effectiveProjectId,
    sessionProjectId,
    isAskModeSession,
    openProjectConfigurationForActiveChat,
    askModePanelBodyRef,
    setAskModeCopyToast,
    setAskModeCopied,
    askModeCopyTimeoutRef,
    isPendingBindingActiveTab,
    pendingChatBindingTabRef,
    isCanvasWorkspace,
    hierarchicalDocument,
    resolvedJourneyId,
    activeJourneyTiming,
    activeJourneyHeaderTitle,
    resolvedJourneyStatusForActiveTab,
    handleHierarchicalStepClick,
    handleHierarchicalSubStepClick,
    handleJourneySave,
    openPublishedCodeInPreviewPanel,
    isReadOnly,
    isCollabChat,
    previewPublishedCodeRequest,
    previewPublishedCodeLabel,
    setPreviewPanelForActiveChat,
    mountedProjectConfigByChatId,
    tabMetadataByChatId,
    locationState,
    tabSessionSnapshotByChatId,
    projectConfigInitialTab,
    projectConfigInitialTabVersion,
    handleProjectSave,
    handleProjectClose,
    journeyDocument,
    contentPanelHeightVh,
    handleContentPanelDrag,
    CONTENT_PANEL_HEIGHT_MIN_VH,
    CONTENT_PANEL_HEIGHT_MAX_VH,
    mountedStepConfigByChatId,
    showProjectConfiguration,
    bottomPanelHeightVh,
    handleBottomPanelDrag,
    BOTTOM_PANEL_HEIGHT_MIN_VH,
    BOTTOM_PANEL_HEIGHT_MAX_VH,
    contentProps,
    showProjectSavedToast,
    setShowProjectSavedToast,
    askModeCopyToast,
    journeySaveToast,
    setJourneySaveToast,
    isHierarchicalLoading,
  } = props;

  return (
    <>
      <main
        className={`app-canvas ${isFullscreen ? "app-canvas--fullscreen" : ""}`}
      >
        <CanvasDocTabBar
          docTabs={docTabs}
          activeDocTabId={activeDocTabId}
          getConversationTitle={getConversationTitle}
          onSelectDocTab={handleSelectDocTab}
          onCloseDocTab={handleCloseDocTab}
          onNewDocTab={handleNewDocTab}
          onRequestNewChatTabStart={onRequestNewChatTabStart}
        />

        {/* Main content area */}
        <div className="app-canvas__content">
          <CanvasEmbeddedTabContent
            activeTab={activeTab}
            isMarketplaceActive={isMarketplaceActive}
            isCollectionsActive={isCollectionsActive}
            isProjectsActive={isProjectsActive}
            isWorklistActive={isWorklistActive}
            isFavoritesActive={isFavoritesActive}
            isDashboardActive={isDashboardActive}
            isUserDashboardActive={isUserDashboardActive}
            activeMicroFrontendId={activeMicroFrontendId}
            isAmsDashboardActive={isAmsDashboardActive}
            isAgentsActive={isAgentsActive}
            isAgentCreationActive={isAgentCreationActive}
            onCloseMarketplaceTab={handleCloseMarketplaceTab}
            onCloseAgentCreationTab={(tabId) =>
              handleCloseDocTab(
                { stopPropagation: () => {} } as React.MouseEvent,
                tabId,
              )
            }
            onAmsDashboardActiveTabChange={handleAmsDashboardActiveTabChange}
            onAmsIncidentChatSessionChange={handleAmsIncidentChatSessionChange}
          >
              {error ? (
                <div className="app-canvas__content-body app-canvas__content-body--error">
                  <ErrorState error={error} onRetry={onRetry || (() => {})} />
                </div>
              ) : (
                <div className="app-canvas__content-body relative">
                  {isMonacoExplorerOpen && activeChatSessionId ? (
                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                      <MonacoExplorer
                        key={`${activeChatSessionId}:${monacoExplorerSource}`}
                        className="min-h-0 flex-1 rounded-none border-0 shadow-none"
                        source={monacoExplorerSource}
                        publishedFolderPath={publishedFolderPath}
                        publishedSource={publishedExplorerSource}
                        sessionKey={activeChatSessionId}
                        onClose={toggleMonacoExplorer}
                      />
                    </div>
                  ) : (
                    <div
                      className="app-canvas__flow-and-detail"
                      style={{
                        display:
                          viewTab === "journey-canvas" &&
                          (!(journeyRunStarted && contentPanelOnly) ||
                            previewPublishedCodeSource)
                            ? "flex"
                            : "none",
                      }}
                    >
                      <div className="app-canvas__journey-flow-wrapper">
                        {askModeItems.length > 0 && (
                          <div className="app-canvas__ask-mode-panel">
                            <AskModeToolbar
                              isCopied={askModeCopied}
                              isProjectLinked={Boolean(
                                effectiveProjectId ?? sessionProjectId,
                              )}
                              isAskMode={isAskModeSession}
                              onOpenProject={() =>
                                openProjectConfigurationForActiveChat("view")
                              }
                              onSaveAsProject={() =>
                                openProjectConfigurationForActiveChat("save")
                              }
                              onCopy={async () => {
                                const el = askModePanelBodyRef.current;
                                if (!el?.innerText?.trim()) {
                                  setAskModeCopyToast({
                                    title: "Nothing to copy",
                                    message:
                                      "This message has no text content to copy.",
                                    variant: "info",
                                  });
                                  return;
                                }
                                try {
                                  await navigator.clipboard.write([
                                    new ClipboardItem({
                                      "text/html": new Blob([el.innerHTML], {
                                        type: "text/html",
                                      }),
                                      "text/plain": new Blob([el.innerText], {
                                        type: "text/plain",
                                      }),
                                    }),
                                  ]);
                                  setAskModeCopyToast({
                                    title: "Copied",
                                    message:
                                      "Assistant message copied to clipboard.",
                                    variant: "success",
                                  });
                                  if (askModeCopyTimeoutRef.current) {
                                    clearTimeout(askModeCopyTimeoutRef.current);
                                  }
                                  setAskModeCopied(true);
                                  askModeCopyTimeoutRef.current = setTimeout(
                                    () => {
                                      setAskModeCopied(false);
                                      askModeCopyTimeoutRef.current = null;
                                    },
                                    3000,
                                  );
                                } catch {
                                  setAskModeCopyToast({
                                    title: "Copy failed",
                                    message:
                                      "Could not access the clipboard. Check your browser permissions.",
                                    variant: "error",
                                  });
                                }
                              }}
                            />
                            <div
                              ref={askModePanelBodyRef}
                              className="app-canvas__ask-mode-panel-body"
                            >
                              <div className="app-canvas__ask-mode-panel-content">
                                {askModeItems.map((item, i) => {
                                  if (item.kind === "markdown")
                                    return (
                                      <MarkdownRenderer
                                        key={i}
                                        content={item.content}
                                      />
                                    );
                                  if (item.kind === "videos")
                                    return (
                                      <McpVideoRenderer
                                        key={i}
                                        videos={item.items}
                                      />
                                    );
                                  if (item.kind === "images")
                                    return (
                                      <McpImageRenderer
                                        key={i}
                                        images={item.items}
                                      />
                                    );
                                  return null;
                                })}
                              </div>
                            </div>
                          </div>
                        )}
                        {isPendingBindingActiveTab ? (
                          <div className="flex min-h-0 flex-1 items-center justify-center">
                            <Typography color="secondary">
                              Loading journey flow...
                            </Typography>
                          </div>
                        ) : pendingChatBindingTabRef.current ? null : isCanvasWorkspace ? (
                          <CanvasWorkspaceView />
                        ) : isAskModeSession ? (
                          <div className="flex min-h-0 flex-1" />
                        ) : hierarchicalDocument ? (
                          <HierarchicalJourneyFlowView
                            key={activeDocTabId}
                            document={hierarchicalDocument}
                            journeyId={resolvedJourneyId}
                            journeyTiming={activeJourneyTiming}
                            journeyTitle={activeJourneyHeaderTitle}
                            journeyStatus={resolvedJourneyStatusForActiveTab}
                            onStepClick={handleHierarchicalStepClick}
                            onSubStepClick={handleHierarchicalSubStepClick}
                            onFileExplorerClick={() =>
                              openProjectConfigurationForActiveChat("view")
                            }
                            onSaveJourney={handleJourneySave}
                            onOpenPublishedCode={
                              openPublishedCodeInPreviewPanel
                            }
                            isReadOnly={isReadOnly}
                            isCollabChat={isCollabChat}
                            journeyRunStarted={journeyRunStarted}
                            chatSessionId={activeChatSessionId}
                            projectId={sessionProjectId}
                            onShowNotificationToast={setJourneySaveToast}
                          />
                        ) : isHierarchicalLoading ? (
                          <div className="flex min-h-0 flex-1 items-center justify-center">
                            <Typography color="secondary">
                              Loading journey flow...
                            </Typography>
                          </div>
                        ) : (
                          <div className="flex min-h-0 flex-1">
                            <JourneyFlowEmptyState />
                          </div>
                        )}
                        {/* MonacoExplorer overlay on top of journey flow (opened from "Go to editor") */}
                        {previewPublishedCodeSource && activeChatSessionId && (
                          <div className="absolute inset-0 z-30 flex flex-col overflow-hidden bg-[var(--color-bg-default)]">
                            <MonacoExplorer
                              key={`${activeChatSessionId}:overlay:${previewPublishedCodeSource}`}
                              className="min-h-0 flex-1 rounded-none border-0 shadow-none"
                              source="published"
                              publishedFolderPath={
                                previewPublishedCodeRequest?.folderPath ??
                                publishedFolderPath
                              }
                              publishedSource={previewPublishedCodeSource}
                              publishedRepoId={
                                previewPublishedCodeRequest?.repoId
                              }
                              publishedRef={previewPublishedCodeRequest?.ref}
                              publishedStepId={
                                previewPublishedCodeRequest?.stepId
                              }
                              publishedHeaderTitle={
                                previewPublishedCodeLabel?.phaseTitle
                              }
                              publishedHeaderSubtitle={
                                previewPublishedCodeLabel?.stepTitle
                              }
                              sessionKey={activeChatSessionId}
                              onClose={() =>
                                setPreviewPanelForActiveChat(false)
                              }
                            />
                          </div>
                        )}
                        {/* Project Configuration Panel */}
                        {Object.keys(mountedProjectConfigByChatId).map(
                          (chatId) => {
                            const chatMetadata = tabMetadataByChatId[chatId];
                            const isProjectConfigOpenForChat =
                              chatMetadata?.ui.isProjectConfigOpen ?? false;
                            const modeForChat =
                              chatMetadata?.ui.projectConfigMode ?? "save";
                            const isActiveProjectChat =
                              chatId === activeChatSessionId;
                            const shouldShowPanel =
                              isActiveProjectChat && isProjectConfigOpenForChat;

                            if (!chatMetadata) {
                              return null;
                            }

                            const requestedProjectIdFromLocation =
                              isActiveProjectChat
                                ? (locationState?.projectId ??
                                  locationState?.project_id)
                                : undefined;
                            const isForcedCreateFromNavigation =
                              isActiveProjectChat &&
                              locationState?.openProjectConfiguration ===
                                true &&
                              (locationState?.projectConfigMode ?? "save") ===
                                "save" &&
                              !requestedProjectIdFromLocation;

                            const sessionProjectIdForChat =
                              tabSessionSnapshotByChatId[chatId]?.projectId ??
                              undefined;
                            const resolvedProjectId =
                              isForcedCreateFromNavigation
                                ? undefined
                                : isActiveProjectChat
                                  ? (effectiveProjectId ??
                                    requestedProjectIdFromLocation ??
                                    sessionProjectIdForChat)
                                  : sessionProjectIdForChat;

                            const shouldShowDetailsPanel =
                              modeForChat === "view" &&
                              Boolean(resolvedProjectId);

                            return (
                              <div
                                key={chatId}
                                className="relative w-full shrink-0 z-20 bg-[var(--color-bg-default)] border-t border-[var(--color-border-default)]"
                                aria-hidden={!shouldShowPanel}
                                style={
                                  shouldShowPanel
                                    ? undefined
                                    : { display: "none" }
                                }
                              >
                                {/* Render both panels simultaneously and toggle with display:none.
                                  Using a ternary would unmount the hidden panel and discard
                                  unsaved form edits whenever the user switches between view
                                  mode (ProjectDetailsPanel) and edit/create mode
                                  (ProjectConfigurationTabs). */}
                                <div
                                  style={
                                    shouldShowDetailsPanel
                                      ? { display: "none" }
                                      : undefined
                                  }
                                >
                                  <ProjectConfigurationTabs
                                    chatSessionId={chatId}
                                    onSave={handleProjectSave}
                                    onClose={handleProjectClose}
                                    existingProjectId={resolvedProjectId}
                                    initialTab={projectConfigInitialTab}
                                    initialTabVersion={projectConfigInitialTabVersion}
                                  />
                                </div>
                                <div
                                  style={
                                    !shouldShowDetailsPanel
                                      ? { display: "none" }
                                      : undefined
                                  }
                                >
                                  <ProjectDetailsPanel
                                    projectId={resolvedProjectId}
                                    onClose={handleProjectClose}
                                    isReadOnly={isReadOnly}
                                    onEdit={(tabId) =>
                                      openProjectConfigurationForActiveChat(
                                        "save",
                                        tabId === "chat-sessions"
                                          ? "general"
                                          : tabId,
                                      )
                                    }
                                  />
                                </div>
                              </div>
                            );
                          },
                        )}
                        {journeyDocument !== null && (
                          <>
                            {/* Preview mode: only content panel (no step configuration) */}
                            {contentPanelOnly && (
                              <div
                                className="relative w-full shrink-0 z-10 bg-[var(--color-bg-default)] border-t border-[var(--color-border-default)] flex flex-col"
                                style={{
                                  height: `calc(var(--os-vh, 1vh) * ${contentPanelHeightVh})`,
                                  minHeight: `calc(var(--os-vh, 1vh) * ${CONTENT_PANEL_HEIGHT_MIN_VH})`,
                                  maxHeight: `calc(var(--os-vh, 1vh) * ${CONTENT_PANEL_HEIGHT_MAX_VH})`,
                                }}
                              >
                                <div
                                  role="separator"
                                  aria-label="Resize content panel"
                                  tabIndex={0}
                                  onPointerDown={handleContentPanelDrag}
                                  className="absolute left-0 right-0 top-0 h-spacing-12 cursor-ns-resize flex items-center justify-center z-20 touch-none before:content-[''] before:absolute before:left-1/2 before:top-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:w-size-48 before:h-spacing-4 before:rounded-full before:bg-[var(--color-border-default)]"
                                />
                                <div className="flex flex-col flex-1 min-h-0 pt-spacing-12">
                                  <div className="flex items-center justify-between shrink-0 px-spacing-16 py-spacing-8 border-b border-[var(--color-border-default)] bg-[var(--color-bg-default)]">
                                    <div className="flex items-center gap-spacing-8">
                                      <Typography
                                        variant="body-md"
                                        as="h3"
                                        className="text-base font-bold text-[var(--color-text-primary)]"
                                      >
                                        Content
                                      </Typography>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewPanelForActiveChat(false)
                                      }
                                      aria-label="Close content panel"
                                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-border-default)]"
                                    >
                                      <MdClose
                                        className="w-5 h-5"
                                        aria-hidden
                                      />
                                    </button>
                                  </div>
                                  <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-spacing-16">
                                    <div className="w-full h-full flex items-center justify-center overflow-auto rounded-lg px-spacing-16 py-spacing-12 text-[var(--color-text-secondary)]">
                                      <PreviewMarkdown
                                        chatSessionId={activeChatSessionId}
                                      />
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}
                            {/* Journey mode: step configuration panels are mounted per chat and hidden when inactive */}
                            {Object.keys(mountedStepConfigByChatId).map(
                              (chatId) => {
                                const chatMetadata =
                                  tabMetadataByChatId[chatId];
                                const isActiveStepChat =
                                  chatId === activeChatSessionId;
                                const stepConfigForChat = isActiveStepChat
                                  ? (contentProps ??
                                    chatMetadata?.ui.stepConfig)
                                  : chatMetadata?.ui.stepConfig;
                                const stepId =
                                  stepConfigForChat?.stepId ?? undefined;
                                if (!stepId) {
                                  return null;
                                }
                                const shouldShowStepPanel =
                                  !contentPanelOnly &&
                                  isActiveStepChat &&
                                  !showProjectConfiguration;

                                return (
                                  <div
                                    key={chatId}
                                    className="relative w-full shrink-0 z-10 bg-[var(--color-bg-default)] border-t border-[var(--color-border-default)] flex flex-col"
                                    aria-hidden={!shouldShowStepPanel}
                                    style={
                                      shouldShowStepPanel
                                        ? {
                                            height: `calc(var(--os-vh, 1vh) * ${bottomPanelHeightVh})`,
                                            minHeight: `calc(var(--os-vh, 1vh) * ${BOTTOM_PANEL_HEIGHT_MIN_VH})`,
                                            maxHeight: `calc(var(--os-vh, 1vh) * ${BOTTOM_PANEL_HEIGHT_MAX_VH})`,
                                          }
                                        : { display: "none" }
                                    }
                                  >
                                    <div
                                      role="separator"
                                      aria-label="Resize step configuration panel"
                                      tabIndex={0}
                                      onPointerDown={handleBottomPanelDrag}
                                      className="absolute left-0 right-0 top-0 h-3 cursor-ns-resize flex items-center justify-center z-20 touch-none before:content-[''] before:absolute before:left-1/2 before:top-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:w-12 before:h-1 before:rounded-full before:bg-[var(--color-border-default)]"
                                    />
                                    <div className="flex flex-col flex-1 min-h-0 pt-3">
                                      <StepsList
                                        key={`${chatId}:${stepConfigForChat?.stepId ?? "no-step"}:${stepConfigForChat?.selectionToken ?? "no-token"}`}
                                        collapsed={false}
                                        selectedStepId={stepId}
                                        selectionToken={
                                          stepConfigForChat?.selectionToken ??
                                          null
                                        }
                                        chatSessionId={chatId}
                                        stepFallback={
                                          (stepConfigForChat?.step as StrategyFlowPanelStep) ??
                                          null
                                        }
                                      />
                                    </div>
                                  </div>
                                );
                              },
                            )}
                          </>
                        )}
                      </div>
                      {activeTab?.isMcpCanvas === true && (
                        <CanvasMcpPanel chatSessionId={activeChatSessionId} />
                      )}
                    </div>
                  )}
                  {/* Full Preview.tsx only when not yet run; after run, full-screen markdown preview replaces canvas */}
                  <div
                    className="app-canvas__preview"
                    style={{
                      display:
                        viewTab === "preview" && !journeyRunStarted
                          ? "flex"
                          : "none",
                    }}
                  >
                    <Preview document={journeyDocument} />
                  </div>
                  {/* Full-screen markdown preview — shown after journey run starts and preview is toggled on */}
                  {journeyRunStarted &&
                    contentPanelOnly &&
                    !previewPublishedCodeSource && (
                      <div
                        style={{
                          display: "flex",
                          height: "100%",
                          width: "100%",
                          position: "relative",
                          zIndex: 10,
                        }}
                      >
                        <FullScreenMarkdownPreview
                          chatSessionId={activeChatSessionId}
                          projectId={sessionProjectId}
                          onOpenPublishedCode={openPublishedCodeInPreviewPanel}
                          onClose={() => setPreviewPanelForActiveChat(false)}
                        />
                      </div>
                    )}
                </div>
              )}
          </CanvasEmbeddedTabContent>
        </div>
      </main>
      <CanvasToasts
        showProjectSavedToast={showProjectSavedToast}
        sessionTitle={sessionTitle}
        onCloseProjectSavedToast={() => setShowProjectSavedToast(false)}
        askModeCopyToast={askModeCopyToast}
        onCloseAskModeCopyToast={() => setAskModeCopyToast(null)}
        journeySaveToast={journeySaveToast}
        onCloseJourneySaveToast={() => setJourneySaveToast(null)}
      />
    </>
  );
}
