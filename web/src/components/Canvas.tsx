import { Toast, Typography } from "@reinvention-ai/canvas-core";
import VersionLabelDialog from "./VersionLabelDialog";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { MdAdd, MdClose } from "react-icons/md";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";

import {
  useCreateJourneyVersion,
  useDeleteChatSession,
  useGetProject,
  type JourneyExecutionTimingResponse,
  useGetJourneyDetails,
  useGetJourneyExecutionTiming,
  useListUsers,
  type PublishedCodeSource,
  type ShareRecipient,
} from "../api/session-api";
import { useAuth } from "../auth/hooks/useAuth";
import type { RightPanelContentProps } from "../contexts/RightPanelContext";
import { CreateAgentPage } from "./agent/create";
import Collections from "../pages/CollectionsPage";
import FavoritesPage from "../pages/FavoritesPage";
import AgentsPage from "../pages/AgentsPage";
import ProjectsPage from "../pages/ProjectsPage";
import {
  getAgentStatus,
  type AgentStatusResponse,
} from "../api/agent-api";
import {
  useCanvasSessionStore,
  chatTabIdForSession,
  CANVAS_ACTIVE_CHAT_TAB_KEY,
  CANVAS_PROJECT_CONFIG_KEY,
  clearCanvasTabPersistence,
  getBootstrapChatIdFromPersistence,
  readPersistedProjectConfig,
  restorePlaygroundTabsFromStorage,
  journeyTabIdForJourney,
  clearPlaygroundShellIntentGlobals,
  toPersistedActiveTabKey,
  toPersistedTabEntry,
  useConversationTitleByChatStore,
  useConversationTitleStore,
  useRightPanel,
  useStepProgress,
  useStrategyFlowChannel,
  useStrategyFlowStore,
  useTabContentStore,
} from "../stores";
import {
  buildChatTabMetadata,
  buildDraftTabMetadata,
  buildJourneyOnlyTabMetadata,
  buildShellTabMetadata,
  docTabWithMetadata,
  enrichDocTabWithMetadata,
  getTabMetadata,
  isJourneyOnlyDocTab,
  playgroundTabFromLocationState,
  type PlaygroundRouterName,
  type PlaygroundTabMetadata,
} from "../playground";
import { journeyIdFromLocationState } from "../hooks/sessionRouteParams";
import { shouldPushDocTabChatToSession } from "../utils/shouldPushDocTabChatToSession";
import { ROUTE_PATHS } from "../router/paths";
import { useEntitySyncStore } from "../stores/useEntitySyncStore";
import { useCanvasTabStore } from "../stores/useCanvasTabStore";
import type { TabMetadataStore } from "../stores/useTabMetadataStore";
import { useTabMetadataStore } from "../stores/useTabMetadataStore";
import {
  useTabUiStore,
  type ProjectConfigPanelMode,
} from "../stores/useTabUiStore";
import {
  getStepDisplayDescription,
  parseAndValidateStrategyFlow,
} from "../utils/journeyFlowTypes";
import type { StrategyFlowStep as StrategyFlowPanelStep } from "../utils/journeyFlowTypes";
import type {
  StrategyFlowPhase,
  StrategyFlowDocumentV3,
  StrategyFlowStep as StrategyFlowStepV3,
  StrategyFlowSubStep as StrategyFlowSubStepV3,
} from "../utils/journeyFlowTypesV3";
import { migrateToV3 } from "../utils/journeyFlowTypesV3";
import { findGenericAmsDashboardTab } from "../utils/amsDashboardTab";

import { MarkdownRenderer } from "./chat/MarkdownRenderer";
import { AskModeToolbar } from "./AskModeToolbar";
import { ShareSessionDialog } from "./ShareSessionDialog";
import { McpVideoRenderer } from "../mcp/components/McpVideoRenderer";
import type { VideoItem } from "../mcp/components/McpVideoRenderer";
import { McpImageRenderer } from "../mcp/components/McpImageRenderer";
import type { ImageItem } from "../mcp/components/McpImageRenderer";
import AgentMarketplacePanel from "./AgentMarketplacePanel";
import AppTooltip from "./AppTooltip";
import CanvasMcpPanel from "../mcp/components/CanvasMcpPanel";
import { AmsIncidentDashboard } from "./dashboard/AmsIncidentDashboard";
import { DashboardGallery } from "./dashboard/DashboardGallery";
import { MicroFrontendHost } from "../micro-frontends/MicroFrontendHost";
import {
  registerMicroFrontendTabListeners,
  type MicroFrontendId,
} from "../micro-frontends/registry";
import { MarketplaceDashboard } from "./dashboard/MarketplaceDashboard";
import ErrorState from "./ErrorState";
import FullScreenMarkdownPreview from "./FullScreenMarkdownPreview";
import JourneyFlowEmptyState from "./journey-flow/JourneyFlowEmptyState";
import HierarchicalJourneyFlowView from "./journey-flow/HierarchicalJourneyFlowView";
import CanvasWorkspaceView from "./canvas-workspace/CanvasWorkspaceView";
import { useFlowKindStore } from "../stores/useFlowKindStore";
import { useCanvasStore } from "../stores/useCanvasStore";
import MonacoExplorer from "./MonacoExplorer";
import { useHierarchicalJourneyFlow } from "../hooks/useHierarchicalJourneyFlow";
import { useJourneyExecutionReconnect } from "../hooks/useJourneyExecutionReconnect";
import Preview from "./Preview";
import PreviewMarkdown from "./PreviewMarkdown";
import { deriveDeliverablesHost } from "../utils/deriveDeliverablesHost";
import ProjectConfigurationTabs from "./project-configuration/ProjectConfigurationTabs";
import ProjectDetailsPanel from "./project-configuration/ProjectDetailsDataView";
import StepsList from "./StepsList";
import Worklist from "./WorklistView";

interface PublishedCodeLaunchRequest {
  source: PublishedCodeSource;
  folderPath?: string;
  repoId?: string;
  ref?: string;
  /** step_id for backend PAT resolution (GitHub reverse-engineering repos) */
  stepId?: string;
  phaseTitle: string;
  stepTitle: string;
}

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
  activeChatSessionId?: string;
  /** All open chat session IDs — used to restore tabs on refresh */
  allChatSessionIds?: string[];
  onRequestNewChatTabStart?: () => void;
  onRequestNewChatTab?: (projectId?: string) => void;
  onSelectChatTab?: (chatSessionId: string) => void;
  onCloseChatTab?: (chatSessionId: string) => void;
  /** Journey status from session API (journey_started, journey_completed, etc.) */
  journeyStatus?: string;
  /** Called whenever the active canvas tab changes — true when it is a journey tab, false for marketplace/projects/etc. */
  onActiveTabChange?: (isJourneyTab: boolean, isAgentCreation: boolean) => void;
  /** Number of active chat streams — version save is blocked while this is > 0. */
  activeStreams?: number;
  /** True when viewing a template in pending-approval state — hides edit/run/save toolbar buttons */
  isTemplatePreview: boolean;
  /** Template name to display in the canvas heading and tab title during template preview */
  templateName?: string;
  templateStatus: string; // from chat session API "template_status" field
  templateId: string; // from chat session API "template_id" field
  isTemplateOpened: string; // from chat session API "type" field
  /** Forces journey/editor surfaces into read-only mode for template contexts. */
  isTemplateReadOnly?: boolean;
  /** Immutable snapshot rendered for a worklist template review. */
  worklistTemplateFlow?: Record<string, unknown> | null;
  /**
   * Server-reported active_version_id from session resume. Used to gate execution
   * stream reconnect until version context is known (avoids reconnect race on refresh).
   */
  journeyActiveVersionId?: string | null;
  /** A shared published template displayed without a requester chat session. */
  sharedTemplatePreview?: {
    templateId: string;
    templateName: string;
    document: StrategyFlowDocumentV3;
  };
  /** Reports whether the read-only shared-template tab is the selected tab. */
  onSharedTemplatePreviewTabActiveChange?: (active: boolean) => void;
  onViewComments?: () => void;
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
  chatSessionId?: string;
  /** A public template flow that intentionally has no chat session. */
  isSharedTemplatePreview?: boolean;
  projectId?: string;
  journeyId?: string;
  isMcpCanvas?: boolean;
  isMarketplace?: boolean;
  isWorklist?: boolean;
  isCollections?: boolean;
  isProjects?: boolean;
  isFavorites?: boolean;
  isDashboard?: boolean;
  isAmsDashboard?: boolean;
  isUserDashboard?: boolean;
  microFrontendId?: MicroFrontendId;
  amsForceAskAi?: boolean;
  amsDisableDashboardTab?: boolean;
  amsInitialChatSessionId?: string;
  isAgentCreation?: boolean;
  isAgents?: boolean;
  editAgentId?: string;
  /** Canonical tab metadata; legacy flags kept for shell renderers. */
  metadata?: PlaygroundTabMetadata;
};

function shellTabTitle(routerName: PlaygroundRouterName): string {
  switch (routerName) {
    case 'overview-dashboard':
      return 'Dashboard';
    case 'worklist':
      return 'Worklist';
    case 'marketplace':
      return 'Marketplace';
    case 'collections':
      return 'Collections';
    case 'projects':
      return 'Projects';
    case 'favorites':
      return 'Favorites';
    case 'agents':
      return 'Agents';
    case 'ams':
      return 'AMS Dashboard';
    case 'em':
      return 'Enterprise Memory';
    default:
      return 'Tab';
  }
}

function createShellDocTab(
  tabId: string,
  routerName: PlaygroundRouterName,
  extra?: Partial<DocTab>,
): DocTab {
  const metadata = buildShellTabMetadata(routerName);
  return docTabWithMetadata(
    {
      id: tabId,
      title: shellTabTitle(routerName),
      ...extra,
    },
    metadata,
  );
}

/** Restorable UI shell tabs (Dashboard, Worklist, …) — no backing chat session. */
function isUiShellDocTab(tab: DocTab | undefined): boolean {
  if (!tab || tab.chatSessionId) return false;
  return (
    tab.isDashboard === true ||
    tab.isUserDashboard === true ||
    tab.isMarketplace === true ||
    tab.isCollections === true ||
    tab.isProjects === true ||
    tab.isWorklist === true ||
    tab.isFavorites === true ||
    tab.isAgents === true
  );
}

function isDraftDocTab(tab: DocTab | undefined): boolean {
  if (!tab || tab.chatSessionId) return false;
  return (
    !tab.isSharedTemplatePreview &&
    !tab.isMcpCanvas &&
    !tab.isMarketplace &&
    !tab.isWorklist &&
    !tab.isFavorites &&
    !tab.isCollections &&
    !tab.isProjects &&
    !tab.isAgents &&
    !tab.isAgentCreation &&
    !tab.isDashboard &&
    !tab.isUserDashboard &&
    !tab.isAmsDashboard &&
    !tab.microFrontendId
  );
}

const CANVAS_EMPTY_DRAFT_RELOAD_REDIRECT_KEY =
  "canvas-empty-draft-reload-redirect";

type ViewTab = "journey-canvas" | "preview";

const BOTTOM_PANEL_HEIGHT_DEFAULT_VH = 50;
const BOTTOM_PANEL_HEIGHT_MIN_VH = 20;
const BOTTOM_PANEL_HEIGHT_MAX_VH = 75;

const PROJECT_PANEL_HEIGHT_DEFAULT_PX = 426;
const PROJECT_PANEL_HEIGHT_MIN_PX = 426;
const PROJECT_PANEL_HEIGHT_MAX_PERCENT = 60;

const CONTENT_PANEL_HEIGHT_DEFAULT_VH = 20;
/** In Preview mode, content panel opens at min height (35vh) and can be extended up to 75vh via drag. */
const CONTENT_PANEL_HEIGHT_MIN_VH = 35;
const CONTENT_PANEL_HEIGHT_MAX_VH = 75;

const openVideoInNewTab = (url: string) => {
  if (!url.trim()) return;
  window.open(url, "_blank", "noopener,noreferrer");
};

function createPanelStepFromHierarchicalStep(
  step: StrategyFlowStepV3,
  phaseId?: string | null,
): StrategyFlowPanelStep {
  const resolvedDescription = getStepDisplayDescription(
    step as Record<string, unknown>,
  );

  // Spread the full V3 step first so every extra field — agent_matches, agentMatches,
  // agentId, primaryAgent, primaryAgentId, primaryAgentName, etc. — is preserved on
  // the panel step. StepAgent relies on these fields to resolve the assigned agent;
  // omitting them causes "No agent assigned" even when the draft has agent data.
  return {
    ...(step as unknown as StrategyFlowPanelStep),
    // Override only the fields that need processing or canonical naming:
    id: step.id,
    phaseId: phaseId ?? step.phaseId ?? "",
    parentStepId: step.parentStepId ?? null,
    title: step.title,
    description: resolvedDescription,
    count: step.count ?? null,
    order: step.order,
    stepIndex: step.stepIndex,
    stepUuid: step.stepUuid,
    status: step.status,
    stepType: step.stepType,
    mapStepId: step.mapStepId ?? null,
    hasActions: step.hasActions,
    layout: step.layout,
    agent: step.agent ?? null,
    users: step.users,
    documents: step.documents,
    icon: step.icon,
  };
}

function createPanelStepFromHierarchicalSubStep(
  subStep: StrategyFlowSubStepV3,
  parentStep: StrategyFlowStepV3,
  fallbackDescription?: string,
): StrategyFlowPanelStep {
  const resolvedSubStepDescription = getStepDisplayDescription(
    subStep as Record<string, unknown>,
  );
  const resolvedParentDescription = getStepDisplayDescription(
    parentStep as Record<string, unknown>,
  );

  // Spread parentStep first then subStep so extra fields (agent_matches, agentId,
  // primaryAgent, etc.) are preserved. SubStep fields win over parentStep fields,
  // and the explicit overrides below win over both.
  return {
    ...(parentStep as unknown as StrategyFlowPanelStep),
    ...(subStep as unknown as StrategyFlowPanelStep),
    id: subStep.id,
    phaseId: parentStep.phaseId ?? "",
    parentStepId: subStep.parentStepId ?? parentStep.id,
    title: subStep.title,
    description:
      resolvedSubStepDescription ||
      resolvedParentDescription ||
      fallbackDescription ||
      "",
    order: subStep.order,
    status: subStep.status,
    stepType: subStep.stepType,
    mapStepId: null,
    agent: subStep.agent ?? parentStep.agent ?? null,
    documents: subStep.documents,
  };
}

const arePanelPropsEquivalent = (
  a?: RightPanelContentProps,
  b?: RightPanelContentProps,
): boolean => {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;

  const aStep = a.step as Record<string, unknown> | null | undefined;
  const bStep = b.step as Record<string, unknown> | null | undefined;

  return (
    (a.stepId ?? null) === (b.stepId ?? null) &&
    (a.phaseId ?? null) === (b.phaseId ?? null) &&
    (a.selectionToken ?? null) === (b.selectionToken ?? null) &&
    (a.journeyId ?? null) === (b.journeyId ?? null) &&
    (a.step?.id ?? null) === (b.step?.id ?? null) &&
    (aStep?.stepUuid ?? null) === (bStep?.stepUuid ?? null) &&
    (aStep?.parentStepId ?? null) === (bStep?.parentStepId ?? null)
  );
};

const Canvas: React.FC<CanvasProps> = ({
  error = null,
  onRetry,
  sessionTitle,
  onFullscreenToggle,
  sessionJourneyId,
  sessionProjectId,
  activeChatSessionId,
  allChatSessionIds: _allChatSessionIds,
  onRequestNewChatTabStart,
  onRequestNewChatTab,
  onSelectChatTab,
  onCloseChatTab,
  journeyStatus,
  onActiveTabChange,
  activeStreams = 0,
  isTemplatePreview,
  templateName,
  templateStatus,
  templateId,
  isTemplateOpened,
  isTemplateReadOnly = false,
  worklistTemplateFlow = null,
  journeyActiveVersionId: sessionJourneyActiveVersionId = null,
  sharedTemplatePreview,
  onSharedTemplatePreviewTabActiveChange,
  onViewComments,
}) => {
  const { user: currentUser } = useAuth();
  const getProject = useGetProject();
  const listUsers = useListUsers();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [journeyTimingById, setJourneyTimingById] = useState<
    Record<string, JourneyExecutionTimingResponse | null>
  >({});
  const defaultTitle =
    sharedTemplatePreview?.templateName ||
    (isTemplatePreview && templateName
      ? templateName
      : sessionTitle || "New tab");
  const isCanvasWorkspaceFlow = useFlowKindStore((s) => s.isCanvasWorkspace);
  const hasCanvasViews = useCanvasStore((s) => s.views.length > 0);

  const [initialTabState] = useState(() => {
    const routeState = (
      window.history.state as { usr?: Record<string, unknown> } | null
    )?.usr;
    const queryParams = new URLSearchParams(window.location.search);
    const isQueryAmsRemediateIntent =
      queryParams.get("openAmsRemediateChat") === "1";
    const queryAmsChatSessionId =
      queryParams.get("amsChatSessionId")?.trim() ?? "";
    const stateAmsChatSessionId =
      typeof routeState?.amsChatSessionId === "string"
        ? routeState.amsChatSessionId.trim()
        : "";
    const bootstrapAmsChatSessionId =
      stateAmsChatSessionId || queryAmsChatSessionId;
    const isAmsRemediateBootstrap =
      (routeState?.openAmsRemediateChat === true ||
        isQueryAmsRemediateIntent) &&
      bootstrapAmsChatSessionId.length > 0;
    const isAgentCreation = routeState?.openAgentCreation === true;
    const draftProjectId =
      routeState?.openDraftChatTab === true
        ? typeof routeState?.projectId === "string"
          ? routeState.projectId
          : typeof routeState?.project_id === "string"
            ? routeState.project_id
            : undefined
        : undefined;

    if (isAgentCreation) {
      return {
        docTabs: [
          { id: "default", title: "Agent creation", isAgentCreation: true },
        ] as DocTab[],
        activeDocTabId: "default",
      };
    }

    if (isAmsRemediateBootstrap) {
      const amsTab = docTabWithMetadata(
        {
          id: "default",
          title: "AMS Dashboard",
          isAmsDashboard: true,
          chatSessionId: bootstrapAmsChatSessionId,
          amsInitialChatSessionId: bootstrapAmsChatSessionId,
          amsForceAskAi: true,
        },
        buildShellTabMetadata("ams", {
          chatId: bootstrapAmsChatSessionId,
          entryScenario: "ams-remediate",
        }),
      );
      return {
        docTabs: [amsTab],
        activeDocTabId: "default",
      };
    }

    const sessionRouteState = routeState as import("../hooks/sessionRouteParams").SessionLocationState | undefined;
    const bootstrapJourneyId =
      typeof sessionRouteState?.journeyId === "string"
        ? sessionRouteState.journeyId.trim()
        : journeyIdFromLocationState(sessionRouteState ?? null);

    const bootstrapChatId =
      activeChatSessionId ?? getBootstrapChatIdFromPersistence() ?? undefined;
    // When navigating to the dashboard from outside the playground, skip tab restoration
    // and immediately initialize as a "Dashboard" tab so no prior project tabs appear.
    if (routeState?.openDashboard === true) {
      return {
        docTabs: [{ id: "default", title: "Dashboard", isDashboard: true }],
        activeDocTabId: "default",
      };
    }
    const restored = sharedTemplatePreview
      ? null
      : restorePlaygroundTabsFromStorage({
          activeChatSessionId: bootstrapChatId,
          defaultTitle,
        });
    if (restored) {
      return {
        docTabs: restored.tabs.map((tab) =>
          enrichDocTabWithMetadata(tab as DocTab),
        ),
        activeDocTabId: restored.activeTabId,
      };
    }

    if (bootstrapJourneyId && sessionRouteState?.chatPanel === false) {
      const tabId = journeyTabIdForJourney(bootstrapJourneyId);
      const tabMetadata =
        playgroundTabFromLocationState(sessionRouteState) ??
        buildJourneyOnlyTabMetadata(bootstrapJourneyId, "journey-only");
      const journeyTab = docTabWithMetadata(
        { id: tabId, title: "Journey", journeyId: bootstrapJourneyId },
        tabMetadata,
      );
      return {
        docTabs: [journeyTab],
        activeDocTabId: tabId,
      };
    }

    const tabMetadata =
      playgroundTabFromLocationState(sessionRouteState ?? null) ??
      (draftProjectId != null
        ? buildDraftTabMetadata(draftProjectId)
        : activeChatSessionId
          ? buildChatTabMetadata({
              chatId: activeChatSessionId,
              projectId: draftProjectId,
              entryScenario: "first-visit-auto-chat",
            })
          : undefined);

    const defaultTab: DocTab = tabMetadata
      ? docTabWithMetadata(
          {
            id: "default",
            title: defaultTitle,
            chatSessionId: activeChatSessionId,
            projectId: draftProjectId,
            isSharedTemplatePreview: Boolean(sharedTemplatePreview),
          },
          tabMetadata,
        )
      : {
          id: "default",
          title: defaultTitle,
          chatSessionId: activeChatSessionId,
          projectId: draftProjectId,
          isSharedTemplatePreview: Boolean(sharedTemplatePreview),
        };

    return {
      docTabs: [defaultTab],
      activeDocTabId: "default",
    };
  });

  const [docTabs, setDocTabs] = useState<DocTab[]>(initialTabState.docTabs);
  const [activeDocTabId, setActiveDocTabId] = useState<string>(
    initialTabState.activeDocTabId,
  );
  /** Gate persist until after mount (sync restore already applied in useState). */
  const [persistReady, setPersistReady] = useState(false);
  const [isAmsAskAiTabActive, setIsAmsAskAiTabActive] = useState(false);
  const handleAmsDashboardActiveTabChange = useCallback(
    (tab: "dashboard" | "ask-ai") => {
      setIsAmsAskAiTabActive(tab === "ask-ai");
    },
    [],
  );
  const [viewTab, setViewTab] = useState<ViewTab>("journey-canvas");
  const [journeyRunStarted, setJourneyRunStarted] = useState(false);
  /** When true and execution has started: show only content panel in canvas (no route to Preview.tsx). */
  const [contentPanelOnly, setContentPanelOnly] = useState(false);
  const [
    isMonacoExplorerOpenByChatSessionId,
    setIsMonacoExplorerOpenByChatSessionId,
  ] = useState<Record<string, boolean>>({});
  const [
    monacoExplorerSourceByChatSessionId,
    _setMonacoExplorerSourceByChatSessionId,
  ] = useState<Record<string, "local" | "published">>({});
  const [
    previewPublishedCodeSourceByChatSessionId,
    setPreviewPublishedCodeSourceByChatSessionId,
  ] = useState<Record<string, PublishedCodeSource | null>>({});
  const [
    previewPublishedCodeLabelByChatSessionId,
    setPreviewPublishedCodeLabelByChatSessionId,
  ] = useState<
    Record<string, { phaseTitle: string; stepTitle: string } | null>
  >({});
  const [
    previewPublishedCodeRequestByChatSessionId,
    setPreviewPublishedCodeRequestByChatSessionId,
  ] = useState<Record<string, PublishedCodeLaunchRequest | null>>({});
  const [
    publishedExplorerSourceByChatSessionId,
    _setPublishedExplorerSourceByChatSessionId,
  ] = useState<Record<string, PublishedCodeSource>>({});
  const [bottomPanelHeightVh, setBottomPanelHeightVh] = useState(
    BOTTOM_PANEL_HEIGHT_DEFAULT_VH,
  );
  const [contentPanelHeightVh, setContentPanelHeightVh] = useState(
    CONTENT_PANEL_HEIGHT_DEFAULT_VH,
  );
  type AskModeItem =
    | { kind: "markdown"; content: string }
    | { kind: "videos"; items: VideoItem[] }
    | { kind: "images"; items: ImageItem[] };
  // Keyed by chatSessionId so ask-mode content survives tab switches.
  // The previous flat-array state was wiped on every activeChatSessionId change,
  // which made content disappear when returning to an Ask-mode tab.
  const [askModeItemsByChatSession, setAskModeItemsByChatSession] = useState<
    Record<string, AskModeItem[]>
  >({});
  const askModeItems = useMemo<AskModeItem[]>(() => {
    if (!activeChatSessionId) return [];
    return askModeItemsByChatSession[activeChatSessionId] ?? [];
  }, [askModeItemsByChatSession, activeChatSessionId]);
  const [projectPanelHeightPx, setProjectPanelHeightPx] = useState(
    PROJECT_PANEL_HEIGHT_DEFAULT_PX,
  );
  const [mountedProjectConfigByChatId, setMountedProjectConfigByChatId] =
    useState<Record<string, boolean>>({});
  const [mountedStepConfigByChatId, setMountedStepConfigByChatId] = useState<
    Record<string, boolean>
  >({});
  const [sharedTemplateStepConfig, setSharedTemplateStepConfig] = useState<
    RightPanelContentProps | null
  >(null);

  const [showProjectSavedToast, setShowProjectSavedToast] = useState(false);
  const [askModeCopied, setAskModeCopied] = useState(false);
  const [isShareSessionDialogOpen, setIsShareSessionDialogOpen] =
    useState(false);
  const [shareProjectContext, setShareProjectContext] = useState<{
    projectId: string;
    projectName: string;
  } | null>(null);
  const [askModeCopyToast, setAskModeCopyToast] = useState<{
    title: string;
    message: string;
    variant: "success" | "error" | "info";
  } | null>(null);
  const [journeySaveToast, setJourneySaveToast] = useState<{
    title: string;
    message: string;
    variant: "success" | "error" | "info" | "warning";
  } | null>(null);
  const [showVersionLabelPrompt, setShowVersionLabelPrompt] = useState(false);
  const activateCanvasMcpTab = useCanvasTabStore((s) => s.activateTab);
  const closeCanvasMcpTab = useCanvasTabStore((s) => s.closeTab);
  const deactivateAllCanvasMcpTabs = useCanvasTabStore(
    (s) => s.deactivateAllTabs,
  );
  const askModeCopyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const [effectiveProjectId, setEffectiveProjectId] = useState<
    string | null | undefined
  >(sessionProjectId);
  const loadShareRecipients = useCallback(async (): Promise<ShareRecipient[]> => {
    if (effectiveProjectId) {
      const project = await getProject(effectiveProjectId);
      setShareProjectContext({
        projectId: effectiveProjectId,
        projectName: project.project_name,
      });
      return (project.team_members ?? [])
        .map((member) => ({
          user_id: member.user_id ?? member.id ?? "",
          name: `${member.first_name ?? ""} ${member.last_name ?? ""}`.trim() || null,
          email: member.email ?? null,
        }))
        .filter(
          (member) =>
            member.user_id && member.user_id !== currentUser?.id,
        );
    }

    setShareProjectContext(null);
    return (await listUsers())
      .map((user) => ({
        user_id: user.user_id,
        name: user.name || null,
        email: user.email || null,
      }))
      .filter((user) => user.user_id !== currentUser?.id);
  }, [currentUser?.id, effectiveProjectId, getProject, listUsers]);
  const lastSyncedTitleRef = useRef(defaultTitle);
  const pendingChatBindingTabRef = useRef<string | null>(null);
  const handledAgentCreationLocationKeyRef = useRef<string | null>(null);
  const handledSidebarIntentLocationKeyRef = useRef<string | null>(null);
  const projectCreationTriggeredByRef = useRef<
    | "sidebar_create_project"
    | "projects_page_create_project"
    | "home_create_project"
    | null
  >(null);
  const closingActiveChatSessionIdRef = useRef<string | null>(null);
  const tabBarLeadPushRef = useRef<string | null>(null);
  const pendingShellFollowChatIdRef = useRef<string | null>(null);
  const lastActiveChatSessionIdRef = useRef<string | undefined>(
    activeChatSessionId,
  );
  const stepSelectionCounterRef = useRef(0);
  const isRestoringStepPanelRef = useRef(false);
  const lastRestoredStepPanelChatRef = useRef<string | undefined>(undefined);
  const autoReloadedJourneyKeyRef = useRef<string | null>(null);
  const dragStartRef = useRef<
    | { panel: "content"; y: number; heightVh: number }
    | { panel: "step"; y: number; heightVh: number }
    | { panel: "project"; y: number; heightPx: number }
    | null
  >(null);
  const docTabsRef = useRef(docTabs);
  const activeDocTabIdRef = useRef(activeDocTabId);
  const askModePanelBodyRef = useRef<HTMLDivElement>(null);
  const { document: journeyDocument } = useStrategyFlowStore();
  const ensureTabMetadata = useTabMetadataStore(
    (state: TabMetadataStore) => state.ensureTabMetadata,
  );
  const removeTabMetadata = useTabMetadataStore(
    (state: TabMetadataStore) => state.removeTabMetadata,
  );
  const setProjectConfigOpen = useTabMetadataStore(
    (state: TabMetadataStore) => state.setProjectConfigOpen,
  );
  const setProjectConfigMode = useTabMetadataStore(
    (state: TabMetadataStore) => state.setProjectConfigMode,
  );
  const setPreviewPanelOpen = useTabMetadataStore(
    (state: TabMetadataStore) => state.setPreviewPanelOpen,
  );
  const setStepConfig = useTabMetadataStore(
    (state: TabMetadataStore) => state.setStepConfig,
  );
  const setCanvasDocument = useTabMetadataStore(
    (state: TabMetadataStore) => state.setCanvasDocument,
  );
  const getCachedCanvasDocument = useTabContentStore(
    (state) => state.getCanvasDocument,
  );
  const getCachedSessionSnapshot = useTabContentStore(
    (state) => state.getSessionSnapshot,
  );
  const setTabSessionSnapshot = useTabContentStore(
    (state) => state.setSessionSnapshot,
  );
  const activeTabSessionSnapshot = useTabContentStore((state) =>
    activeChatSessionId
      ? state.contentByChatId[activeChatSessionId]
      : undefined,
  );
  const tabSessionSnapshotByChatId = useTabContentStore(
    (state) => state.contentByChatId,
  );
  const tabMetadataByChatId = useTabMetadataStore(
    (state: TabMetadataStore) => state.tabs,
  );
  const activeTabMetadata = useTabMetadataStore((state: TabMetadataStore) =>
    activeChatSessionId ? state.tabs[activeChatSessionId] : undefined,
  );
  // Subscribe to persisted title map so tab bar re-renders when sessionStorage rehydrates after refresh.
  useConversationTitleByChatStore((s) => s.titleByChatId);
  // Value of metadata field name="ConversationTitle" – resolved per chat tab
  const getConversationTitle = useConversationTitleStore(
    (s) => s.getConversationTitle,
  );
  const setConversationTitle = useConversationTitleStore(
    (s) => s.setConversationTitle,
  );
  const resetActivityLogState = useCanvasSessionStore(
    (s) => s.resetActivityLogState,
  );
  const draftId = useCanvasSessionStore((s) => s.draftId);
  const createJourneyVersion = useCreateJourneyVersion();
  const deleteChatSession = useDeleteChatSession();
  const { resetProgress } = useStepProgress();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as {
    sessionId?: string;
    conversationTitle?: string;
    openProjectConfiguration?: boolean;
    openAgentCreation?: boolean;
    editAgentId?: string;
    projectConfigMode?: ProjectConfigPanelMode;
    projectId?: string;
    project_id?: string;
    journey_ids?: string[] | string;
    isViewTask?: boolean;
    isReadOnly?: boolean;
    chatType?: string;
    openAmsRemediateChat?: boolean;
    amsChatSessionId?: string;
    openAmsDashboard?: boolean;
    openDashboard?: boolean;
    projectCreationTriggeredBy?:
      | "sidebar_create_project"
      | "projects_page_create_project"
      | "home_create_project";
  } | null;
  const bootstrapEditAgentId =
    locationState?.openAgentCreation === true &&
    typeof locationState?.editAgentId === "string" &&
    locationState.editAgentId.trim().length > 0
      ? locationState.editAgentId.trim()
      : undefined;
  const [agentCreationInitial, setAgentCreationInitial] = useState<
    AgentStatusResponse | undefined
  >(undefined);
  const [agentCreationLoading, setAgentCreationLoading] = useState(
    Boolean(bootstrapEditAgentId),
  );
  const [agentCreationError, setAgentCreationError] = useState<string | null>(
    null,
  );
  const [agentCreationKey, setAgentCreationKey] = useState(
    bootstrapEditAgentId ?? "new",
  );
  const navigationJourneyId = useMemo(
    () => journeyIdFromLocationState(locationState),
    [locationState],
  );
  const isReadOnly = locationState?.isReadOnly === true;
  const effectiveIsReadOnly =
    isReadOnly ||
    isTemplateReadOnly ||
    Boolean(sharedTemplatePreview && activeDocTabId === "default");
  const worklistTemplateDocument = useMemo(() => {
    if (!worklistTemplateFlow) return null;
    return migrateToV3(
      worklistTemplateFlow as Parameters<typeof migrateToV3>[0],
    );
  }, [worklistTemplateFlow]);
  const activeSelectedAgent = useTabUiStore((state) =>
    activeChatSessionId
      ? (state.uiByChatId[activeChatSessionId]?.selectedAgent ?? null)
      : null,
  );
  const isAskModeSession =
    activeSelectedAgent === "Ask" || askModeItems.length > 0;
  const isCollabChatFromNavigation =
    locationState?.chatType === "collab-chat" &&
    (!locationState?.sessionId ||
      locationState.sessionId === activeChatSessionId);
  const isCollabChat = useTabContentStore(
    (state) =>
      isCollabChatFromNavigation ||
      (activeChatSessionId
        ? (state.contentByChatId[activeChatSessionId]?.chatType ?? null) ===
          "collab-chat"
        : false),
  );
  const isAmsRemediateIntent = locationState?.openAmsRemediateChat === true;
  const requestedSidebarChatId = locationState?.sessionId;

  // Check if location state targets the active chat session
  const isMonacoExplorerOpen = activeChatSessionId
    ? isMonacoExplorerOpenByChatSessionId[activeChatSessionId] === true
    : false;
  const monacoExplorerSource = activeChatSessionId
    ? (monacoExplorerSourceByChatSessionId[activeChatSessionId] ?? "local")
    : "local";
  const previewPublishedCodeSource = activeChatSessionId
    ? (previewPublishedCodeSourceByChatSessionId[activeChatSessionId] ?? null)
    : null;
  const previewPublishedCodeLabel = activeChatSessionId
    ? (previewPublishedCodeLabelByChatSessionId[activeChatSessionId] ?? null)
    : null;
  const previewPublishedCodeRequest = activeChatSessionId
    ? (previewPublishedCodeRequestByChatSessionId[activeChatSessionId] ?? null)
    : null;
  const deliverablesHost = useMemo(
    () =>
      deriveDeliverablesHost({
        journeyRunStarted,
        contentPanelOnly,
        previewPublishedCodeSource,
      }),
    [journeyRunStarted, contentPanelOnly, previewPublishedCodeSource],
  );
  const publishedExplorerSource = activeChatSessionId
    ? (publishedExplorerSourceByChatSessionId[activeChatSessionId] ?? "minio")
    : "minio";
  const publishedJourneyId =
    sessionJourneyId ??
    (activeChatSessionId
      ? getCachedSessionSnapshot(activeChatSessionId)?.journeyId
      : undefined) ??
    undefined;
  const publishedFolderPath = publishedJourneyId
    ? `source-code/${publishedJourneyId}`
    : undefined;
  const locationStateTargetsActiveChat =
    !requestedSidebarChatId || requestedSidebarChatId === activeChatSessionId;
  const handledAmsRemediateLocationKeyRef = useRef<string | null>(null);
  const handledAmsDashboardLocationKeyRef = useRef<string | null>(null);
  const handledDashboardLocationKeyRef = useRef<string | null>(null);
  const pendingDashboardConsumeNavigateRef = useRef<(() => void) | null>(null);
  // Stores the intent-consume navigate so it fires AFTER the setDocTabs update
  // commits. Calling navigate() in the same effect tick as setDocTabs() causes
  // React Router to re-render before docTabs reflects the new AMS tab, which
  // tricks the activeChatSessionId sync effect into creating a spurious normal
  // journey tab for the AMS session id.
  const pendingAmsConsumeNavigateRef = useRef<(() => void) | null>(null);

  // Derive the active tab's own chatSessionId FIRST so we can gate journey
  // resolution on it. A pending new "+" tab has no chatSessionId yet — in that
  // window no journey should be resolved regardless of what the AppShell session
  // still holds (it still reflects the previous tab until the new session is
  // created, which is the root cause of journey bleed-through).
  const activeDocTab = docTabs.find((tab) => tab.id === activeDocTabId);
  const activeDocTabChatSessionId = activeDocTab?.chatSessionId;
  const isSharedTemplatePreviewTab =
    Boolean(sharedTemplatePreview) &&
    activeDocTab?.isSharedTemplatePreview === true;
  useEffect(() => {
    onSharedTemplatePreviewTabActiveChange?.(isSharedTemplatePreviewTab);
  }, [isSharedTemplatePreviewTab, onSharedTemplatePreviewTabActiveChange]);
  const isPendingBindingActiveTab =
    !isSharedTemplatePreviewTab &&
    pendingChatBindingTabRef.current === activeDocTabId &&
    activeDocTabChatSessionId == null;
  const effectiveJourneyContextChatSessionId =
    activeDocTabChatSessionId ??
    (isPendingBindingActiveTab ? undefined : activeChatSessionId);
  const isCanvasWorkspace =
    effectiveJourneyContextChatSessionId != null &&
    (isCanvasWorkspaceFlow || hasCanvasViews);
  const activeDocTabSessionSnapshot = effectiveJourneyContextChatSessionId
    ? getCachedSessionSnapshot(effectiveJourneyContextChatSessionId)
    : null;
  const hasActiveDocTabSessionSnapshot = activeDocTabSessionSnapshot !== null;
  const canUseSessionFallback =
    effectiveJourneyContextChatSessionId != null &&
    effectiveJourneyContextChatSessionId === activeChatSessionId;

  const isActiveJourneyOnlyTab = isJourneyOnlyDocTab(activeDocTab);
  const activePlaygroundTabMetadata = getTabMetadata(activeDocTab);

  // Active tab metadata drives journey resolution — not stale route state.
  // Snapshot journeyId: null means "no journey" — do not `null ?? otherId`
  // (that reuses the previous chat's journey after a shell-tab switch).
  const snapshotJourneyIdForResolve = hasActiveDocTabSessionSnapshot
    ? activeDocTabSessionSnapshot?.journeyId
    : undefined;
  const resolvedJourneyId = isActiveJourneyOnlyTab
    ? activeDocTab?.journeyId ?? activePlaygroundTabMetadata?.journeyId ?? undefined
    : effectiveJourneyContextChatSessionId
      ? typeof snapshotJourneyIdForResolve === "string" &&
        snapshotJourneyIdForResolve.trim()
        ? snapshotJourneyIdForResolve
        : snapshotJourneyIdForResolve === null && hasActiveDocTabSessionSnapshot
          ? canUseSessionFallback
            ? sessionJourneyId ?? undefined
            : undefined
          : activeDocTab?.journeyId ??
            activePlaygroundTabMetadata?.journeyId ??
            (canUseSessionFallback ? sessionJourneyId : undefined) ??
            undefined
      : activeDocTab?.journeyId ?? activePlaygroundTabMetadata?.journeyId ?? undefined;
  const resolvedJourneyStatusForActiveTab = isActiveJourneyOnlyTab
    ? resolvedJourneyId
      ? (journeyTimingById[resolvedJourneyId]?.journey_status ??
        journeyTimingById[resolvedJourneyId]?.status ??
        undefined)
      : undefined
    : effectiveJourneyContextChatSessionId
    ? hasActiveDocTabSessionSnapshot
      ? (activeDocTabSessionSnapshot.journeyStatus ??
        (canUseSessionFallback ? journeyStatus : undefined) ??
        undefined)
      : canUseSessionFallback
        ? journeyStatus
        : undefined
    : undefined;

  // Keep journey id isolated per chat tab and reactive for first-load rendering.
  // Only stamp when this chat owns the primary session — otherwise a shell-tab
  // navigate race writes the previous chat's journey onto the new tab.
  useEffect(() => {
    if (!activeChatSessionId || !sessionJourneyId) return;
    if (!canUseSessionFallback) return;
    setTabSessionSnapshot(activeChatSessionId, {
      journeyId: sessionJourneyId,
    });
  }, [
    activeChatSessionId,
    sessionJourneyId,
    canUseSessionFallback,
    setTabSessionSnapshot,
  ]);

  // Persist journeyStatus in tab snapshot so it survives tab switches and
  // left-rail re-opens.
  useEffect(() => {
    if (!activeChatSessionId || journeyStatus == null) return;
    if (!canUseSessionFallback) return;
    setTabSessionSnapshot(activeChatSessionId, {
      journeyStatus,
    });
  }, [
    activeChatSessionId,
    journeyStatus,
    canUseSessionFallback,
    setTabSessionSnapshot,
  ]);

  // Read the active version id for the current tab early so useHierarchicalJourneyFlow
  // can fetch the correct draft (view vs live) before other hooks run.
  const activeVersionIdForHierarchicalLoad = useTabMetadataStore(
    (s) => effectiveJourneyContextChatSessionId ? (s.tabs[effectiveJourneyContextChatSessionId]?.activeVersionId ?? null) : null,
  );
  const isVersionViewModeForHierarchicalLoad = useTabMetadataStore(
    (s) => effectiveJourneyContextChatSessionId ? (s.tabs[effectiveJourneyContextChatSessionId]?.isVersionViewMode ?? false) : false,
  );

  // Load hierarchical journey data (V3) from /drafts API only.
  // journeyId is undefined for pending tabs → hook returns null
  // immediately without hitting the API.
  const {
    document: hierarchicalDocument,
    isLoading: isHierarchicalLoading,
    reload: reloadHierarchicalJourney,
  } = useHierarchicalJourneyFlow({
    journeyId: resolvedJourneyId,
    activeVersionId: activeVersionIdForHierarchicalLoad,
    isVersionViewMode: isVersionViewModeForHierarchicalLoad,
    contextKey: effectiveJourneyContextChatSessionId,
    useSampleData: false, // Never use sample data - wait for API response only
  });

  // After discard/commit, ChatPanel refreshes strategy store + fires this so the
  // canvas hierarchical document reloads from live GET /draft. Remount the view
  // after reload so local currentDocument cannot keep stale CRUD state.
  const [liveDraftEpoch, setLiveDraftEpoch] = useState(0);
  useEffect(() => {
    const onLiveDraftRefresh = () => {
      void Promise.resolve(reloadHierarchicalJourney()).finally(() => {
        setLiveDraftEpoch((n) => n + 1);
      });
    };
    window.addEventListener("journey-live-draft-refresh", onLiveDraftRefresh);
    return () =>
      window.removeEventListener("journey-live-draft-refresh", onLiveDraftRefresh);
  }, [reloadHierarchicalJourney]);

  // Debug logging
  // useEffect(() => {
  //   console.log("[Canvas] Journey state:", {
  //     sessionJourneyId,
  //     persistedJourneyId,
  //     resolvedJourneyId,
  //     hierarchicalDocument: hierarchicalDocument ? "present" : "null",
  //     isHierarchicalLoading,
  //     phasesCount: hierarchicalDocument?.phases?.length ?? 0,
  //     isPendingBindingActiveTab,
  //     isCanvasWorkspace,
  //     isAskModeSession,
  //     pendingChatBindingTab: !!pendingChatBindingTabRef.current,
  //   });
  // }, [
  //   sessionJourneyId,
  //   persistedJourneyId,
  //   resolvedJourneyId,
  //   hierarchicalDocument,
  //   isHierarchicalLoading,
  //   isPendingBindingActiveTab,
  //   isCanvasWorkspace,
  //   isAskModeSession,
  // ]);

  // Check journey_status from session API to enable preview.
  // Also resets journeyRunStarted when switching to a tab whose session has not started execution,
  // preventing state from tab 1 leaking into tab 2.
  useEffect(() => {
    if (resolvedJourneyStatusForActiveTab == null) return;
    if (
      resolvedJourneyStatusForActiveTab === "execution_started" ||
      resolvedJourneyStatusForActiveTab === "execution_paused" ||
      resolvedJourneyStatusForActiveTab === "execution_completed" ||
      resolvedJourneyStatusForActiveTab === "execution_failed" ||
      resolvedJourneyStatusForActiveTab === "partially_executed"
    ) {
      setJourneyRunStarted(true);
    } else {
      setJourneyRunStarted(false);
    }
  }, [resolvedJourneyStatusForActiveTab]);

  // When true, Steps panel should render header-only (used in Preview and content-panel-only modes)
  // const shouldCollapseSteps = contentPanelOnly || (viewTab === 'preview' && !journeyRunStarted);

  const handleContentPanelDrag = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      dragStartRef.current = {
        panel: "content",
        y: e.clientY,
        heightVh: contentPanelHeightVh,
      };
    },
    [contentPanelHeightVh],
  );

  const handleBottomPanelDrag = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      dragStartRef.current = {
        panel: "step",
        y: e.clientY,
        heightVh: bottomPanelHeightVh,
      };
    },
    [bottomPanelHeightVh],
  );

  const _handleProjectPanelDrag = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      dragStartRef.current = {
        panel: "project",
        y: e.clientY,
        heightPx: projectPanelHeightPx,
      };
    },
    [projectPanelHeightPx],
  );

  const handlePanelPointerMove = useCallback((e: PointerEvent) => {
    const start = dragStartRef.current;
    if (start === null) return;
    const deltaY = start.y - e.clientY;

    if (start.panel === "project") {
      const deltaPx = deltaY;
      const newHeightPx = start.heightPx + deltaPx;
      const canvasElement = document.querySelector(
        ".app-canvas__flow-and-detail",
      );
      const maxHeightPx = canvasElement
        ? canvasElement.clientHeight * (PROJECT_PANEL_HEIGHT_MAX_PERCENT / 100)
        : window.innerHeight * 0.6;
      const clampedHeight = Math.max(
        PROJECT_PANEL_HEIGHT_MIN_PX,
        Math.min(newHeightPx, maxHeightPx),
      );
      setProjectPanelHeightPx(clampedHeight);
    } else {
      const deltaVh = (deltaY / window.innerHeight) * 100;
      if (start.panel === "content") {
        const next = Math.min(
          CONTENT_PANEL_HEIGHT_MAX_VH,
          Math.max(CONTENT_PANEL_HEIGHT_MIN_VH, start.heightVh + deltaVh),
        );
        setContentPanelHeightVh(next);
      } else {
        const next = Math.min(
          BOTTOM_PANEL_HEIGHT_MAX_VH,
          Math.max(BOTTOM_PANEL_HEIGHT_MIN_VH, start.heightVh + deltaVh),
        );
        setBottomPanelHeightVh(next);
      }
    }
  }, []);

  const handlePanelPointerUp = useCallback(() => {
    dragStartRef.current = null;
  }, []);

  const toggleMonacoExplorer = useCallback(() => {
    if (!activeChatSessionId) return;
    setIsMonacoExplorerOpenByChatSessionId((prev) => ({
      ...prev,
      [activeChatSessionId]: !prev[activeChatSessionId],
    }));
  }, [activeChatSessionId]);

  useEffect(() => {
    document.addEventListener("pointermove", handlePanelPointerMove);
    document.addEventListener("pointerup", handlePanelPointerUp);
    document.addEventListener("pointercancel", handlePanelPointerUp);
    return () => {
      document.removeEventListener("pointermove", handlePanelPointerMove);
      document.removeEventListener("pointerup", handlePanelPointerUp);
      document.removeEventListener("pointercancel", handlePanelPointerUp);
    };
  }, [handlePanelPointerMove, handlePanelPointerUp]);

  useEffect(() => {
    return () => {
      if (askModeCopyTimeoutRef.current) {
        clearTimeout(askModeCopyTimeoutRef.current);
      }
    };
  }, []);

  // Keep the first/default tab title in sync with session title when it's the only tab (only when title actually changes)
  useEffect(() => {
    if (lastSyncedTitleRef.current === defaultTitle) return;
    lastSyncedTitleRef.current = defaultTitle;
    setDocTabs((prev) => {
      if (
        prev.length === 1 &&
        prev[0].id === "default" &&
        !prev[0].isAmsDashboard &&
        !prev[0].isDashboard &&
        !prev[0].isUserDashboard &&
        !prev[0].microFrontendId &&
        !prev[0].isMarketplace &&
        !prev[0].isProjects &&
        !prev[0].isWorklist &&
        !prev[0].isFavorites &&
        !prev[0].isAgentCreation &&
        !prev[0].isAgents
      ) {
        return [
          {
            ...prev[0],
            title: defaultTitle,
            chatSessionId: prev[0].chatSessionId ?? activeChatSessionId,
          },
        ];
      }
      return prev;
    });
  }, [defaultTitle, activeChatSessionId]);

  // Keep docTabsRef and activeDocTabIdRef in sync for use in event listeners
  useEffect(() => {
    docTabsRef.current = docTabs;
  }, [docTabs]);

  useEffect(() => {
    activeDocTabIdRef.current = activeDocTabId;
  }, [activeDocTabId]);

  // Dev reference: log playground tab metadata whenever the tab bar changes.
  useEffect(() => {
    if (!import.meta.env.DEV) return;

    console.groupCollapsed(
      `[Playground tabs] ${docTabs.length} tab(s), active: ${activeDocTabId}`,
    );
    for (const tab of docTabs) {
      const isActive = tab.id === activeDocTabId;
      console.log(
        `${isActive ? "►" : " "} ${tab.id} — ${tab.title}`,
        getTabMetadata(tab),
      );
    }
    console.groupEnd();
  }, [docTabs, activeDocTabId]);

  const onSelectChatTabRef = useRef(onSelectChatTab);
  onSelectChatTabRef.current = onSelectChatTab;

  // Sync tab bar + active key to sessionStorage (single write path).
  useEffect(() => {
    if (!persistReady) return;

    const entries: string[] = [];
    for (const tab of docTabs) {
      const entry = toPersistedTabEntry(tab);
      if (entry) entries.push(entry);
    }
    if (entries.length === 0) {
      if (pendingChatBindingTabRef.current) return;
      if (docTabs.length > 0) return;
      clearCanvasTabPersistence();
      return;
    }
    sessionStorage.removeItem(CANVAS_EMPTY_DRAFT_RELOAD_REDIRECT_KEY);
    useCanvasSessionStore.getState().setPersistedTabs(entries);

    const activeTab = docTabs.find((t) => t.id === activeDocTabId);
    if (!activeTab) {
      sessionStorage.removeItem(CANVAS_ACTIVE_CHAT_TAB_KEY);
      return;
    }
    const activeKey = toPersistedActiveTabKey(activeTab);
    if (activeKey) {
      sessionStorage.setItem(CANVAS_ACTIVE_CHAT_TAB_KEY, activeKey);
    }
  }, [docTabs, activeDocTabId, persistReady]);

  // Enable persistence after mount; restore project-config panel when tab snapshot applies.
  useEffect(() => {
    setPersistReady(true);
    const restored = readPersistedProjectConfig();
    if (!restored) return;
    setProjectConfigMode(
      restored.chatId,
      (restored.mode as ProjectConfigPanelMode) ?? "save",
    );
    setProjectConfigOpen(restored.chatId, true);
  }, [setProjectConfigMode, setProjectConfigOpen]);

  // Fire the deferred AMS intent-consume navigate AFTER docTabs commits.
  // See pendingAmsConsumeNavigateRef for the full explanation.
  useEffect(() => {
    if (!pendingDashboardConsumeNavigateRef.current) return;
    const fn = pendingDashboardConsumeNavigateRef.current;
    pendingDashboardConsumeNavigateRef.current = null;
    fn();
  }, [docTabs]);

  useEffect(() => {
    if (!pendingAmsConsumeNavigateRef.current) return;
    const fn = pendingAmsConsumeNavigateRef.current;
    pendingAmsConsumeNavigateRef.current = null;
    fn();
  }, [docTabs]);

  const openAmsDashboardTab = useCallback(
    (detail: {
      tabId: string;
      chatSessionId?: string;
      chatTitle?: string;
      forceNew?: boolean;
      forceAskAi?: boolean;
      disableDashboardTab?: boolean;
      replaceDefaultIfOnlyTab?: boolean;
    }) => {
      const tabId = detail.tabId;
      const chatSessionId = detail.chatSessionId;
      const normalizedChatTitle = detail.chatTitle?.trim();
      const forceNew = detail.forceNew === true;
      const forceAskAi = detail.forceAskAi === true;
      const replaceDefaultIfOnlyTab = detail.replaceDefaultIfOnlyTab === true;
      const tabTitle = normalizedChatTitle
        ? `AMS - ${normalizedChatTitle}`
        : "AMS Dashboard";
      const activateAmsTab = (tabIdToActivate: string, sessionId?: string) => {
        setActiveDocTabId(tabIdToActivate);
        if (sessionId) {
          onSelectChatTab?.(sessionId);
        }
      };

      const existingAmsTabForChat =
        chatSessionId != null
          ? docTabsRef.current.find(
              (tab) =>
                tab.isAmsDashboard && tab.chatSessionId === chatSessionId,
            )
          : undefined;
      if (existingAmsTabForChat) {
        activateAmsTab(existingAmsTabForChat.id, chatSessionId);
        return;
      }

      const defaultTabCandidate = docTabsRef.current.find(
        (tab) => tab.id === "default",
      );
      const canReplaceDefaultTab =
        replaceDefaultIfOnlyTab &&
        forceNew &&
        docTabsRef.current.length === 1 &&
        defaultTabCandidate != null &&
        defaultTabCandidate.chatSessionId == null &&
        defaultTabCandidate.isAmsDashboard !== true &&
        defaultTabCandidate.isDashboard !== true &&
        defaultTabCandidate.isMarketplace !== true &&
        defaultTabCandidate.isProjects !== true &&
        defaultTabCandidate.isWorklist !== true &&
        defaultTabCandidate.isFavorites !== true &&
        defaultTabCandidate.isAgentCreation !== true &&
        defaultTabCandidate.isAgents !== true;

      if (canReplaceDefaultTab) {
        const shouldDisableDashboardTab = detail.disableDashboardTab ?? false;
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.id === "default"
              ? {
                  ...tab,
                  title: tabTitle,
                  isAmsDashboard: true,
                  chatSessionId,
                  amsInitialChatSessionId: chatSessionId,
                  amsForceAskAi: forceAskAi,
                  amsDisableDashboardTab: shouldDisableDashboardTab,
                }
              : tab,
          ),
        );
        activateAmsTab("default", chatSessionId);
        return;
      }

      const existingGenericAmsDashboardTab =
        chatSessionId == null && !forceNew
          ? findGenericAmsDashboardTab(docTabsRef.current)
          : undefined;
      if (existingGenericAmsDashboardTab) {
        activateAmsTab(existingGenericAmsDashboardTab.id);
        return;
      }

      const hasExistingAmsDashboardTab = docTabsRef.current.some(
        (tab) => tab.isAmsDashboard,
      );
      const shouldDisableDashboardTab =
        detail.disableDashboardTab ?? (forceNew && hasExistingAmsDashboardTab);

      setDocTabs((prev) => {
        if (prev.some((tab) => tab.id === tabId)) {
          return prev;
        }
        return [
          ...prev,
          {
            id: tabId,
            title: tabTitle,
            isAmsDashboard: true,
            chatSessionId,
            amsInitialChatSessionId: chatSessionId,
            amsForceAskAi: forceAskAi,
            amsDisableDashboardTab: shouldDisableDashboardTab,
          },
        ];
      });
      activateAmsTab(tabId, chatSessionId);
    },
    [onSelectChatTab],
  );

  const handleAmsIncidentChatSessionChange = useCallback(
    (chatSessionId: string) => {
      const normalizedChatSessionId = chatSessionId.trim();
      if (!normalizedChatSessionId) return;

      const activeTab = docTabsRef.current.find(
        (tab) => tab.id === activeDocTabId,
      );
      if (!activeTab?.isAmsDashboard) return;

      const resolvedChatTitle = getConversationTitle(
        normalizedChatSessionId,
      )?.trim();
      const nextTitle = resolvedChatTitle
        ? `AMS - ${resolvedChatTitle}`
        : activeTab.title?.startsWith("AMS -")
          ? activeTab.title
          : "AMS Dashboard";

      setDocTabs((prev) =>
        prev.map((tab) =>
          tab.id === activeDocTabId
            ? {
                ...tab,
                title: nextTitle,
                chatSessionId: normalizedChatSessionId,
                amsInitialChatSessionId: normalizedChatSessionId,
              }
            : tab,
        ),
      );

      onSelectChatTab?.(normalizedChatSessionId);
    },
    [activeDocTabId, onSelectChatTab],
  );

  // Open agent creation tab if openAgentCreation flag is set in location state
  useEffect(() => {
    const openAgentCreation = locationState?.openAgentCreation === true;
    if (!openAgentCreation) return;
    if (handledAgentCreationLocationKeyRef.current === location.key) {
      return;
    }
    handledAgentCreationLocationKeyRef.current = location.key;

    const editAgentId =
      typeof locationState?.editAgentId === "string" &&
      locationState.editAgentId.trim().length > 0
        ? locationState.editAgentId.trim()
        : undefined;

    // Mark the default tab as agent-creation (or activate existing agent-creation tab).
    const existingAgentCreationTab = docTabs.find((tab) => tab.isAgentCreation);
    if (existingAgentCreationTab) {
      setActiveDocTabId(existingAgentCreationTab.id);
    } else {
      // Fallback: mark the default tab in-place so no second tab is created.
      setDocTabs((prev) =>
        prev.map((tab) =>
          tab.id === "default"
            ? { ...tab, title: "Agent creation", isAgentCreation: true }
            : tab,
        ),
      );
      setActiveDocTabId("default");
    }

    // Hydrate edit flow from /agents/:id; clear for create-new.
    if (editAgentId) {
      setAgentCreationKey(editAgentId);
      setAgentCreationLoading(true);
      setAgentCreationError(null);
      setAgentCreationInitial(undefined);
      void getAgentStatus(editAgentId)
        .then((agent) => {
          setAgentCreationInitial(agent);
          setAgentCreationError(null);
        })
        .catch((err) => {
          setAgentCreationInitial(undefined);
          setAgentCreationError(
            err instanceof Error ? err.message : "Failed to load agent",
          );
        })
        .finally(() => {
          setAgentCreationLoading(false);
        });
    } else {
      setAgentCreationKey("new");
      setAgentCreationInitial(undefined);
      setAgentCreationLoading(false);
      setAgentCreationError(null);
    }

    // Consume one-time navigation intent to prevent reopening on re-renders.
    const nextState = { ...(location.state as Record<string, unknown> | null) };
    if (nextState) {
      delete nextState.openAgentCreation;
      delete nextState.editAgentId;
      navigate(`${location.pathname}${location.search}`, {
        replace: true,
        state: nextState,
      });
    }
  }, [docTabs, location, locationState?.openAgentCreation, locationState?.editAgentId, navigate]);

  useEffect(() => {
    const shouldOpenDashboard =
      locationState?.openDashboard === true ||
      (
        window as Window & {
          __openDashboardIntent?: boolean;
        }
      ).__openDashboardIntent === true;

    if (!shouldOpenDashboard) {
      return;
    }

    const handledKey = `${location.key}:openDashboard`;
    if (handledDashboardLocationKeyRef.current === handledKey) {
      return;
    }
    handledDashboardLocationKeyRef.current = handledKey;

    const existingDashboardTab = docTabsRef.current.find(
      (tab) => tab.isDashboard,
    );
    if (existingDashboardTab) {
      setActiveDocTabId(existingDashboardTab.id);
    } else {
      const shouldReplaceDefaultTab =
        !sharedTemplatePreview &&
        docTabsRef.current.length === 1 &&
        docTabsRef.current[0].id === "default" &&
        !docTabsRef.current[0].chatSessionId &&
        !docTabsRef.current[0].isMarketplace &&
        !docTabsRef.current[0].isWorklist &&
        !docTabsRef.current[0].isCollections &&
        !docTabsRef.current[0].isProjects &&
        !docTabsRef.current[0].isFavorites &&
        !docTabsRef.current[0].isAmsDashboard &&
        !docTabsRef.current[0].isAgentCreation &&
        !docTabsRef.current[0].isAgents;

      if (shouldReplaceDefaultTab) {
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.id === "default"
              ? {
                  ...tab,
                  title: "Dashboard",
                  isDashboard: true,
                }
              : tab,
          ),
        );
        setActiveDocTabId("default");
      } else {
        const tabId = `dashboard-${Date.now()}`;
        setDocTabs((prev) => [
          ...prev,
          { id: tabId, title: "Dashboard", isDashboard: true },
        ]);
        setActiveDocTabId(tabId);
      }
    }

    const nextState = { ...(location.state as Record<string, unknown> | null) };
    if (nextState) {
      delete nextState.openDashboard;
    }
    (
      window as Window & {
        __openDashboardIntent?: boolean;
      }
    ).__openDashboardIntent = false;
    const capturedPathname = location.pathname;
    const capturedSearch = location.search;
    pendingDashboardConsumeNavigateRef.current = () => {
      navigate(`${capturedPathname}${capturedSearch}`, {
        replace: true,
        state: nextState,
      });
    };
  }, [location, locationState?.openDashboard, navigate, sharedTemplatePreview]);

  useEffect(() => {
    const shouldOpenAmsDashboard =
      locationState?.openAmsDashboard === true ||
      searchParams.get("openAmsDashboard") === "1";

    if (!shouldOpenAmsDashboard) {
      return;
    }

    const handledKey = `${location.key}:openAmsDashboard`;
    if (handledAmsDashboardLocationKeyRef.current === handledKey) {
      return;
    }
    handledAmsDashboardLocationKeyRef.current = handledKey;

    openAmsDashboardTab({
      tabId: `ams-dashboard-${Date.now()}`,
    });

    const nextState = { ...(location.state as Record<string, unknown> | null) };
    if (nextState) {
      delete nextState.openAmsDashboard;
    }

    const nextSearchParams = new URLSearchParams(searchParams);
    nextSearchParams.delete("openAmsDashboard");
    const nextSearch = nextSearchParams.toString();

    navigate(
      `${location.pathname}${nextSearch.length > 0 ? `?${nextSearch}` : ""}`,
      {
        replace: true,
        state: nextState,
      },
    );
  }, [
    location,
    locationState?.openAmsDashboard,
    navigate,
    openAmsDashboardTab,
    searchParams,
  ]);

  useEffect(() => {
    const isQueryAmsRemediateIntent =
      searchParams.get("openAmsRemediateChat") === "1";
    const queryAmsChatSessionId =
      searchParams.get("amsChatSessionId")?.trim() ?? "";
    const routeConversationTitle =
      typeof locationState?.conversationTitle === "string"
        ? locationState.conversationTitle.trim()
        : "";
    const resolvedAmsChatSessionId =
      typeof locationState?.amsChatSessionId === "string"
        ? locationState.amsChatSessionId.trim()
        : queryAmsChatSessionId;

    const shouldOpenAmsRemediate =
      (locationState?.openAmsRemediateChat === true ||
        isQueryAmsRemediateIntent) &&
      resolvedAmsChatSessionId.length > 0;
    if (!shouldOpenAmsRemediate) return;
    const handledKey = location.key;
    if (handledAmsRemediateLocationKeyRef.current === handledKey) {
      return;
    }
    handledAmsRemediateLocationKeyRef.current = handledKey;

    if (routeConversationTitle.length > 0) {
      setConversationTitle(routeConversationTitle, resolvedAmsChatSessionId);
    }

    openAmsDashboardTab({
      tabId: `ams-dashboard-${resolvedAmsChatSessionId}`,
      chatSessionId: resolvedAmsChatSessionId,
      chatTitle: getConversationTitle(resolvedAmsChatSessionId)?.trim(),
      forceNew: true,
      forceAskAi: true,
      replaceDefaultIfOnlyTab: true,
    });

    // Defer the intent-consuming navigate until AFTER the setDocTabs update from
    // openAmsDashboardTab commits (handled in a separate docTabs useEffect below).
    // If we call navigate() here in the same tick, React Router re-renders with
    // the cleared location before docTabs reflects the AMS tab, causing the
    // activeChatSessionId sync effect to see stale tabs and create a spurious
    // normal journey tab for the same session id.
    const capturedPathname = location.pathname;
    const capturedNextState = {
      ...(location.state as Record<string, unknown> | null),
    };
    delete capturedNextState.openAmsRemediateChat;
    delete capturedNextState.amsChatSessionId;
    const capturedNextSearchParams = new URLSearchParams(searchParams);
    capturedNextSearchParams.delete("openAmsRemediateChat");
    capturedNextSearchParams.delete("amsChatSessionId");
    const capturedNextSearch = capturedNextSearchParams.toString();
    pendingAmsConsumeNavigateRef.current = () => {
      navigate(
        `${capturedPathname}${capturedNextSearch ? `?${capturedNextSearch}` : ""}`,
        { replace: true, state: capturedNextState },
      );
    };
  }, [
    location,
    locationState?.amsChatSessionId,
    locationState?.conversationTitle,
    locationState?.openAmsRemediateChat,
    navigate,
    openAmsDashboardTab,
    searchParams,
    setConversationTitle,
  ]);

  useEffect(() => {
    if (!activeChatSessionId) {
      lastActiveChatSessionIdRef.current = undefined;
      pendingShellFollowChatIdRef.current = null;
      return;
    }

    if (isAmsRemediateIntent) {
      return;
    }

    const didActiveChatChange =
      lastActiveChatSessionIdRef.current !== activeChatSessionId;
    lastActiveChatSessionIdRef.current = activeChatSessionId;
    if (didActiveChatChange) {
      pendingShellFollowChatIdRef.current = activeChatSessionId;
    }
    const currentActiveTab = docTabs.find((tab) => tab.id === activeDocTabId);

    // Canvas doc-tab owns the session only when the user clicked a doc tab
    // (parent has not changed yet). When the shell/sidebar changes the active
    // chat, follow that chat instead of pushing the old doc tab back — otherwise
    // Greeting's chat panel updates while the canvas keeps Angular's journey.
    const tabLeadChatId = currentActiveTab?.chatSessionId;
    if (
      shouldPushDocTabChatToSession({
        tabLeadChatId,
        activeChatSessionId,
        didActiveChatChange,
        pendingShellFollowChatId: pendingShellFollowChatIdRef.current,
      })
    ) {
      if (tabBarLeadPushRef.current !== tabLeadChatId) {
        tabBarLeadPushRef.current = tabLeadChatId;
        onSelectChatTab?.(tabLeadChatId);
      }
      return;
    }
    if (tabLeadChatId === activeChatSessionId) {
      tabBarLeadPushRef.current = null;
      pendingShellFollowChatIdRef.current = null;
    }

    // A draft tab may still exist in the bar while the user views a bound chat tab.
    // Never suppress journey rendering for the active tab in that case.
    if (
      pendingChatBindingTabRef.current &&
      currentActiveTab?.id !== pendingChatBindingTabRef.current &&
      currentActiveTab?.chatSessionId
    ) {
      pendingChatBindingTabRef.current = null;
    }

    const isSpecialTabActive =
      currentActiveTab !== undefined &&
      currentActiveTab.chatSessionId === undefined;

    if (currentActiveTab?.isAmsDashboard) {
      return;
    }

    // UI shell tab owns focus — never pull selection to a chat session in the background.
    if (isUiShellDocTab(currentActiveTab)) {
      return;
    }

    // Never auto-switch away from agent creation opened via navigation state.
    if (isSpecialTabActive && currentActiveTab?.isAgentCreation) {
      // Still bind the new chatSessionId to the default/background tab so the
      // session isn't lost, but keep the agent-creation tab active.
      if (activeChatSessionId) {
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.id === "default" && tab.chatSessionId !== activeChatSessionId
              ? { ...tab, chatSessionId: activeChatSessionId }
              : tab,
          ),
        );
      }
      return;
    }

    // While a new tab is pending, keep it selected and do not bind it to the
    // currently active chat if that chat is still owned by another tab.
    const pendingTabId = pendingChatBindingTabRef.current;
    if (pendingTabId) {
      if (!docTabs.some((tab) => tab.id === pendingTabId)) {
        pendingChatBindingTabRef.current = null;
      } else {
        const ownerOfActiveChat = docTabs.find(
          (tab) => tab.chatSessionId === activeChatSessionId,
        );

        // Old tab chat is still active: keep pending tab selected with local title.
        if (ownerOfActiveChat && ownerOfActiveChat.id !== pendingTabId) {
          if (activeDocTabId !== pendingTabId) {
            setActiveDocTabId(pendingTabId);
          }
          return;
        }

        // New chat id is ready: bind it to pending tab exactly once.
        setDocTabs((prev) => {
          let changed = false;
          const next = prev.map((tab) => {
            if (
              tab.id === pendingTabId &&
              tab.chatSessionId !== activeChatSessionId
            ) {
              changed = true;
              return { ...tab, chatSessionId: activeChatSessionId };
            }
            return tab;
          });
          return changed ? next : prev;
        });
        if (activeDocTabId !== pendingTabId) {
          setActiveDocTabId(pendingTabId);
        }
        pendingChatBindingTabRef.current = null;
      }
      return;
    }

    // Sidebar-driven switch can set the target tab before activeChatSessionId updates.
    // Avoid forcing selection back to the previous active chat in that brief transition.
    if (
      requestedSidebarChatId &&
      requestedSidebarChatId !== activeChatSessionId
    ) {
      return;
    }

    // A draft chat tab (created from project "Create New Chat", sidebar, or +)
    // should be converted in place once the first message creates the real
    // chat session. If we miss this, the fallback below appends a duplicate tab.
    if (isDraftDocTab(currentActiveTab)) {
      setDocTabs((prev) =>
        prev.map((tab) =>
          tab.id === currentActiveTab.id
            ? { ...tab, chatSessionId: activeChatSessionId }
            : tab,
        ),
      );
      pendingChatBindingTabRef.current = null;
      return;
    }

    // Clear close-transition guard once parent active chat has switched away.
    if (
      closingActiveChatSessionIdRef.current != null &&
      closingActiveChatSessionIdRef.current !== activeChatSessionId
    ) {
      closingActiveChatSessionIdRef.current = null;
    }

    const existingTab =
      docTabs.find(
        (tab) =>
          tab.id === activeDocTabId &&
          tab.chatSessionId === activeChatSessionId,
      ) ?? docTabs.find((tab) => tab.chatSessionId === activeChatSessionId);
    if (existingTab) {
      // Preserve explicit tab selection when multiple tabs belong to the same chat session
      // (for example, a journey tab and one or more MCP canvas tabs).
      if (!didActiveChatChange && existingTab.id === activeDocTabId) {
        return;
      }
      if (!didActiveChatChange && isSpecialTabActive) {
        return;
      }
      if (activeDocTabId !== existingTab.id) {
        setActiveDocTabId(existingTab.id);
      }
      return;
    }

    // During active-tab close, parent active chat updates one tick later.
    // Skip auto-recreate for the just-closed chat in that transition window.
    if (closingActiveChatSessionIdRef.current === activeChatSessionId) {
      return;
    }

    // Sidebar/recent-session navigation changed the active chat to one that is not yet
    // represented in canvas tabs. Create a new tab so each session remains isolated.
    const newTabId = `chat-${activeChatSessionId}`;
    const titleFromStore = getConversationTitle(activeChatSessionId)?.trim();
    const titleFromRouteState =
      locationState?.sessionId === activeChatSessionId
        ? locationState?.conversationTitle?.trim()
        : undefined;
    const newTabTitle =
      titleFromStore && titleFromStore.length > 0
        ? titleFromStore
        : titleFromRouteState && titleFromRouteState.length > 0
          ? titleFromRouteState
          : "New tab";

    setDocTabs((prev) => {
      if (prev.some((tab) => tab.chatSessionId === activeChatSessionId)) {
        return prev;
      }
      return [
        ...prev,
        {
          id: newTabId,
          title: newTabTitle,
          chatSessionId: activeChatSessionId,
        },
      ];
    });

    if (activeDocTabId !== newTabId) {
      setActiveDocTabId(newTabId);
    }
  }, [
    activeChatSessionId,
    activeDocTabId,
    docTabs,
    getConversationTitle,
    isAmsRemediateIntent,
    locationState,
    requestedSidebarChatId,
  ]);

  // Sidebar recent-session clicks should resolve to a tab action exactly once per navigation.
  // This prevents close-tab flicker caused by repeatedly replaying the same location.state intent.
  useEffect(() => {
    if (isAmsRemediateIntent) {
      return;
    }

    if (handledSidebarIntentLocationKeyRef.current === location.key) {
      return;
    }

    const requestedChatId = locationState?.sessionId;
    if (!requestedChatId) return;

    // When opening agent creation, don't auto-switch to the chat tab.
    if (locationState?.openAgentCreation) return;

    handledSidebarIntentLocationKeyRef.current = location.key;

    const existingTab = docTabs.find(
      (tab) => tab.chatSessionId === requestedChatId,
    );
    if (existingTab) {
      if (activeDocTabId !== existingTab.id) {
        onSelectChatTab?.(requestedChatId);
        setActiveDocTabId(existingTab.id);
      }
      return;
    }

    const titleFromStore = getConversationTitle(requestedChatId)?.trim();
    const titleFromRouteState = locationState?.conversationTitle?.trim();
    const newTabTitle =
      titleFromStore && titleFromStore.length > 0
        ? titleFromStore
        : titleFromRouteState && titleFromRouteState.length > 0
          ? titleFromRouteState
          : "New tab";
    const newTabId = `chat-${requestedChatId}`;

    setDocTabs((prev) => {
      if (prev.some((tab) => tab.chatSessionId === requestedChatId)) {
        return prev;
      }
      return [
        ...prev,
        {
          id: newTabId,
          title: newTabTitle,
          chatSessionId: requestedChatId,
        },
      ];
    });

    if (activeDocTabId !== newTabId) {
      onSelectChatTab?.(requestedChatId);
      setActiveDocTabId(newTabId);
    }
  }, [
    location.key,
    isAmsRemediateIntent,
    locationState?.sessionId,
    locationState?.conversationTitle,
    docTabs,
    activeDocTabId,
    getConversationTitle,
    onSelectChatTab,
  ]);

  // Keep store + tab title in sync whenever conversation title is detected from stream/events.
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (
        event as CustomEvent<{ title?: string; chatSessionId?: string }>
      ).detail;
      const detectedTitle = detail?.title?.trim();
      if (!detectedTitle) return;

      const targetChatSessionId = detail?.chatSessionId ?? activeChatSessionId;
      setConversationTitle(detectedTitle, targetChatSessionId);

      if (!targetChatSessionId) return;
      setDocTabs((prev) =>
        prev.map((tab) =>
          tab.chatSessionId === targetChatSessionId
            ? { ...tab, title: detectedTitle }
            : tab,
        ),
      );
      useEntitySyncStore.getState().markChatUpdated({
        chatId: targetChatSessionId,
        title: detectedTitle,
        kind: "renamed",
      });
    };

    window.addEventListener("conversation-title-detected", handler);
    return () =>
      window.removeEventListener("conversation-title-detected", handler);
  }, [activeChatSessionId, setConversationTitle]);

  const { projectId } = useParams<{ projectId?: string }>();
  const {
    openStepConfig,
    serializePanelState,
    contentProps,
    setContentProps,
    setContentType: _setContentType,
  } = useRightPanel();
  const showProjectConfiguration =
    activeTabMetadata?.ui.isProjectConfigOpen ?? false;

  // Persist open project-config panel so refresh can reopen it on the same chat.
  useEffect(() => {
    if (!persistReady) return;
    if (showProjectConfiguration && activeChatSessionId) {
      const mode = activeTabMetadata?.ui.projectConfigMode ?? "save";
      sessionStorage.setItem(
        CANVAS_PROJECT_CONFIG_KEY,
        JSON.stringify({ chatId: activeChatSessionId, mode }),
      );
    } else if (!showProjectConfiguration) {
      sessionStorage.removeItem(CANVAS_PROJECT_CONFIG_KEY);
    }
  }, [
    showProjectConfiguration,
    activeChatSessionId,
    activeTabMetadata?.ui.projectConfigMode,
  ]);

  useEffect(() => {
    if (!showProjectConfiguration || !activeChatSessionId) {
      return;
    }

    setMountedProjectConfigByChatId((prev) =>
      prev[activeChatSessionId]
        ? prev
        : { ...prev, [activeChatSessionId]: true },
    );
  }, [activeChatSessionId, showProjectConfiguration]);

  useEffect(() => {
    setMountedProjectConfigByChatId((prev) => {
      const validChatIds = new Set(Object.keys(tabMetadataByChatId));
      let changed = false;
      const next: Record<string, boolean> = {};

      Object.entries(prev).forEach(([chatId, mounted]) => {
        if (mounted && validChatIds.has(chatId)) {
          next[chatId] = true;
        } else {
          changed = true;
        }
      });

      return changed ? next : prev;
    });
  }, [tabMetadataByChatId]);

  useEffect(() => {
    const activeStepId = activeTabMetadata?.ui.stepConfig?.stepId;
    if (!activeChatSessionId || !activeStepId || contentPanelOnly) {
      return;
    }

    setMountedStepConfigByChatId((prev) =>
      prev[activeChatSessionId]
        ? prev
        : { ...prev, [activeChatSessionId]: true },
    );
  }, [activeChatSessionId, activeTabMetadata, contentPanelOnly]);

  useEffect(() => {
    setMountedStepConfigByChatId((prev) => {
      const validChatIds = new Set(Object.keys(tabMetadataByChatId));
      let changed = false;
      const next: Record<string, boolean> = {};

      Object.entries(prev).forEach(([chatId, mounted]) => {
        if (mounted && validChatIds.has(chatId)) {
          next[chatId] = true;
        } else {
          changed = true;
        }
      });

      return changed ? next : prev;
    });
  }, [tabMetadataByChatId]);
  const isPreviewPanelOpenForCurrentChat =
    activeTabMetadata?.ui.isPreviewPanelOpen ?? false;
  const activeStepConfigForCurrentChat = activeTabMetadata?.ui.stepConfig;
  const activeStepIdForCurrentChat =
    activeStepConfigForCurrentChat?.stepId ?? undefined;
  const [projectConfigInitialTab, setProjectConfigInitialTab] = useState<
    "general" | "context" | "team-members" | "properties" | "activity-log"
  >("general");
  const [projectConfigInitialTabVersion, setProjectConfigInitialTabVersion] =
    useState(0);

  useEffect(() => {
    if (!activeChatSessionId) return;
    ensureTabMetadata(activeChatSessionId);
  }, [activeChatSessionId, ensureTabMetadata]);

  const setShowProjectConfigurationForActiveChat = useCallback(
    (isOpen: boolean, mode?: ProjectConfigPanelMode) => {
      if (!activeChatSessionId) return;
      if (mode) {
        setProjectConfigMode(activeChatSessionId, mode);
      }
      setProjectConfigOpen(activeChatSessionId, isOpen);
    },
    [activeChatSessionId, setProjectConfigMode, setProjectConfigOpen],
  );

  const openProjectConfigurationForActiveChat = useCallback(
    (
      mode: ProjectConfigPanelMode,
      initialTab?:
        | "general"
        | "context"
        | "team-members"
        | "properties"
        | "activity-log",
    ) => {
      const activeTabProjectId = activeTabSessionSnapshot?.projectId ?? null;
      const normalizedMode =
        mode === "view" && !activeTabProjectId ? "save" : mode;
      if (initialTab) {
        setProjectConfigInitialTab(initialTab);
        setProjectConfigInitialTabVersion((version) => version + 1);
      }
      setShowProjectConfigurationForActiveChat(true, normalizedMode);
      resetActivityLogState();
    },
    [
      activeTabSessionSnapshot?.projectId,
      setShowProjectConfigurationForActiveChat,
    ],
  );

  useEffect(() => {
    if (!locationState?.openProjectConfiguration) {
      return;
    }

    if (!activeChatSessionId) {
      return;
    }

    if (
      locationState.sessionId &&
      locationState.sessionId !== activeChatSessionId
    ) {
      return;
    }

    const requestedMode = locationState.projectConfigMode ?? "save";
    const requestedProjectId =
      locationState.projectId ?? locationState.project_id;

    // Explicit create intent should not reuse any previously selected project.
    if (requestedMode === "save" && !requestedProjectId) {
      setEffectiveProjectId(null);
    }
    if (requestedProjectId) {
      setEffectiveProjectId(requestedProjectId);
    }

    openProjectConfigurationForActiveChat(requestedMode);

    // Capture the trigger source before clearing it from state.
    if (locationState.projectCreationTriggeredBy) {
      projectCreationTriggeredByRef.current =
        locationState.projectCreationTriggeredBy;
    }

    const nextState = { ...(locationState ?? {}) };
    delete nextState.openProjectConfiguration;
    delete nextState.projectConfigMode;
    delete nextState.projectId;
    delete nextState.project_id;
    delete nextState.projectCreationTriggeredBy;

    navigate(location.pathname + location.search, {
      replace: true,
      state: nextState,
    });
  }, [
    locationState,
    activeChatSessionId,
    openProjectConfigurationForActiveChat,
    setEffectiveProjectId,
    navigate,
    location.pathname,
    location.search,
  ]);

  const setPreviewPanelForActiveChat = useCallback(
    (isOpen: boolean) => {
      if (!activeChatSessionId) {
        setContentPanelOnly(isOpen);
        return;
      }
      if (!isOpen) {
        setPreviewPublishedCodeSourceByChatSessionId((prev) => ({
          ...prev,
          [activeChatSessionId]: null,
        }));
        setPreviewPublishedCodeLabelByChatSessionId((prev) => ({
          ...prev,
          [activeChatSessionId]: null,
        }));
        setPreviewPublishedCodeRequestByChatSessionId((prev) => ({
          ...prev,
          [activeChatSessionId]: null,
        }));
      }
      setPreviewPanelOpen(activeChatSessionId, isOpen);
      setContentPanelOnly(isOpen);
    },
    [
      activeChatSessionId,
      setPreviewPanelOpen,
      setPreviewPublishedCodeSourceByChatSessionId,
      setPreviewPublishedCodeLabelByChatSessionId,
      setPreviewPublishedCodeRequestByChatSessionId,
    ],
  );

  const openPublishedCodeInPreviewPanel = useCallback(
    (request: PublishedCodeLaunchRequest) => {
      if (!activeChatSessionId) return;
      if (
        request.source === "minio" &&
        !request.folderPath &&
        !publishedFolderPath
      )
        return;
      if (
        request.source === "github" &&
        (!request.repoId || !request.ref || !request.stepId)
      )
        return;

      setPreviewPublishedCodeSourceByChatSessionId((prev) => ({
        ...prev,
        [activeChatSessionId]: request.source,
      }));
      setPreviewPublishedCodeLabelByChatSessionId((prev) => ({
        ...prev,
        [activeChatSessionId]: {
          phaseTitle: request.phaseTitle,
          stepTitle: request.stepTitle,
        },
      }));
      setPreviewPublishedCodeRequestByChatSessionId((prev) => ({
        ...prev,
        [activeChatSessionId]: request,
      }));
      setIsMonacoExplorerOpenByChatSessionId((prev) => ({
        ...prev,
        [activeChatSessionId]: false,
      }));
      setPreviewPanelForActiveChat(true);
    },
    [activeChatSessionId, publishedFolderPath, setPreviewPanelForActiveChat],
  );

  useEffect(() => {
    if (!activeChatSessionId) {
      setContentPanelOnly(false);
      return;
    }

    if (isPreviewPanelOpenForCurrentChat) {
      setContentPanelOnly(true);
      // Per requirement: restore panel open state only, not prior in-panel interactions.
      setContentPanelHeightVh(CONTENT_PANEL_HEIGHT_MIN_VH);
      return;
    }

    setContentPanelOnly(false);
  }, [activeChatSessionId, isPreviewPanelOpenForCurrentChat]);

  // Cache the active step configuration per chat id so it disappears on tab switch
  // and reappears when switching back to that tab.
  useEffect(() => {
    if (!activeChatSessionId) {
      return;
    }
    if (isRestoringStepPanelRef.current) {
      isRestoringStepPanelRef.current = false;
      return;
    }
    if (arePanelPropsEquivalent(activeStepConfigForCurrentChat, contentProps)) {
      return;
    }
    setStepConfig(activeChatSessionId, contentProps);
  }, [
    activeChatSessionId,
    activeStepConfigForCurrentChat,
    contentProps,
    setStepConfig,
  ]);

  useEffect(() => {
    // Restore from metadata only when the active chat changes.
    // Continuous store->panel syncing causes a feedback loop while the user is editing/choosing steps.
    if (lastRestoredStepPanelChatRef.current === activeChatSessionId) {
      return;
    }
    lastRestoredStepPanelChatRef.current = activeChatSessionId;

    if (!activeChatSessionId) {
      if (contentProps !== undefined) {
        isRestoringStepPanelRef.current = true;
        setContentProps(undefined);
      }
      return;
    }
    const nextForChat = activeStepConfigForCurrentChat;
    if (arePanelPropsEquivalent(nextForChat, contentProps)) {
      return;
    }
    isRestoringStepPanelRef.current = true;
    setContentProps(nextForChat);
  }, [
    activeChatSessionId,
    activeStepConfigForCurrentChat,
    contentProps,
    setContentProps,
  ]);

  const previousContentPropsRef = useRef<RightPanelContentProps | undefined>(
    undefined,
  );

  useEffect(() => {
    const previousContentProps = previousContentPropsRef.current;
    previousContentPropsRef.current = contentProps;

    if (!showProjectConfiguration || !contentProps) {
      return;
    }

    if (previousContentProps === contentProps) {
      return;
    }

    setShowProjectConfigurationForActiveChat(false);
  }, [
    contentProps,
    setShowProjectConfigurationForActiveChat,
    showProjectConfiguration,
  ]);

  // If the stored step does not exist in the current journey, close the step panel for this chat.
  // This avoids rendering a blank form when a different journey loads in the tab.
  useEffect(() => {
    if (!activeChatSessionId || !activeStepIdForCurrentChat) {
      return;
    }

    const hasStepInClassicJourney =
      journeyDocument?.steps?.some(
        (step) => step.id === activeStepIdForCurrentChat,
      ) ?? false;

    const hasStepInHierarchicalJourney =
      hierarchicalDocument?.phases?.some((phase) =>
        phase.subPhases?.some((subPhase) =>
          subPhase.steps?.some(
            (step) =>
              step.id === activeStepIdForCurrentChat ||
              step.subSteps?.some(
                (subStep) => subStep.id === activeStepIdForCurrentChat,
              ),
          ),
        ),
      ) ?? false;

    if (hasStepInClassicJourney || hasStepInHierarchicalJourney) {
      return;
    }

    setStepConfig(activeChatSessionId, undefined);

    if (contentProps?.stepId === activeStepIdForCurrentChat) {
      isRestoringStepPanelRef.current = true;
      setContentProps(undefined);
    }
  }, [
    activeChatSessionId,
    activeStepIdForCurrentChat,
    journeyDocument,
    hierarchicalDocument,
    contentProps,
    setContentProps,
    setStepConfig,
  ]);

  const _handleAddStep = useCallback(() => {
    openStepConfig({
      phaseId: projectId || undefined,
      journeyId: sessionJourneyId ?? undefined,
    });
  }, [projectId, sessionJourneyId, openStepConfig]);
  void _handleAddStep;

  const handleHierarchicalStepClick = useCallback(
    (
      step: StrategyFlowStepV3,
      _subPhase: unknown,
      phase: StrategyFlowPhase,
    ) => {
      const panelStep = createPanelStepFromHierarchicalStep(
        step,
        phase.id ?? step.phaseId ?? null,
      );
      // Preserve the existing selectionToken when re-clicking the same step that is already
      // open. Generating a new token changes the <StepsList> key, which causes a full remount
      // and silently discards any unsaved form edits the user has made.
      const existingConfig = contentProps ?? activeTabMetadata?.ui.stepConfig;
      const isSameStep = existingConfig?.stepId === panelStep.id;
      if (!isSameStep) {
        stepSelectionCounterRef.current += 1;
      }
      const nextStepConfig: RightPanelContentProps = {
        stepId: panelStep.id,
        phaseId: panelStep.phaseId || phase.id,
        selectionToken:
          isSameStep && existingConfig?.selectionToken
            ? existingConfig.selectionToken
            : `${activeChatSessionId ?? "no-chat"}:${stepSelectionCounterRef.current}`,
        journeyId: resolvedJourneyId,
        step: panelStep,
      };
      openStepConfig(nextStepConfig);
      if (isSharedTemplatePreviewTab) {
        setSharedTemplateStepConfig(nextStepConfig);
        return;
      }
      if (activeChatSessionId) {
        setStepConfig(activeChatSessionId, nextStepConfig);
      }
    },
    [
      activeChatSessionId,
      activeTabMetadata,
      contentProps,
      openStepConfig,
      resolvedJourneyId,
      setStepConfig,
      isSharedTemplatePreviewTab,
    ],
  );

  const handleHierarchicalSubStepClick = useCallback(
    (subStep: StrategyFlowSubStepV3, step: StrategyFlowStepV3) => {
      const panelStep = createPanelStepFromHierarchicalSubStep(subStep, step);
      // Same token-preservation logic as handleHierarchicalStepClick: avoid remounting
      // the <StepsList> component when the user re-selects the same sub-step.
      const existingConfig = contentProps ?? activeTabMetadata?.ui.stepConfig;
      const isSameStep = existingConfig?.stepId === panelStep.id;
      if (!isSameStep) {
        stepSelectionCounterRef.current += 1;
      }
      const nextStepConfig: RightPanelContentProps = {
        stepId: panelStep.id,
        phaseId: panelStep.phaseId || step.phaseId || undefined,
        selectionToken:
          isSameStep && existingConfig?.selectionToken
            ? existingConfig.selectionToken
            : `${activeChatSessionId ?? "no-chat"}:${stepSelectionCounterRef.current}`,
        journeyId: resolvedJourneyId,
        step: panelStep,
      };
      openStepConfig(nextStepConfig);
      if (isSharedTemplatePreviewTab) {
        setSharedTemplateStepConfig(nextStepConfig);
        return;
      }
      if (activeChatSessionId) {
        setStepConfig(activeChatSessionId, nextStepConfig);
      }
    },
    [
      activeChatSessionId,
      activeTabMetadata,
      contentProps,
      openStepConfig,
      resolvedJourneyId,
      setStepConfig,
      isSharedTemplatePreviewTab,
    ],
  );

  const getJourneyDetails = useGetJourneyDetails();
  const getJourneyExecutionTiming = useGetJourneyExecutionTiming();
  const { loadStrategyFlowFromChat, setDocumentFreeze } =
    useStrategyFlowChannel();

  const activeJourneyTiming = useMemo(() => {
    if (!resolvedJourneyId) {
      return null;
    }
    return journeyTimingById[resolvedJourneyId] ?? null;
  }, [journeyTimingById, resolvedJourneyId]);

  // Fetch journey timing once and reconnect to any in-flight IH stream.
  // Skip when a version is (or will be) active — avoids the refresh race where
  // hierarchicalDocument loads before ChatPanel seeds activeVersionId, which
  // incorrectly opened /stream/reconnect.
  const activeVersionIdForTimingGuard = useTabMetadataStore(
    (s) => activeChatSessionId ? (s.tabs[activeChatSessionId]?.activeVersionId ?? null) : null,
  );
  const hasActiveVersionContext =
    activeVersionIdForTimingGuard !== null ||
    sessionJourneyActiveVersionId != null;
  useJourneyExecutionReconnect({
    journeyId: resolvedJourneyId,
    activeChatSessionId,
    ready: !!hierarchicalDocument && !hasActiveVersionContext,
    onTimingFetched: (id, timing) => {
      setJourneyTimingById((prev) => ({ ...prev, [id]: timing }));
    },
  });

  // Re-fetch journey timing when execution completes so the timer shows final elapsed time.
  useEffect(() => {
    if (
      !resolvedJourneyId ||
      !resolvedJourneyStatusForActiveTab ||
      (resolvedJourneyStatusForActiveTab !== "execution_completed" &&
        resolvedJourneyStatusForActiveTab !== "partially_executed" &&
        resolvedJourneyStatusForActiveTab !== "execution_failed")
    ) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const timing = await getJourneyExecutionTiming(resolvedJourneyId);
        if (cancelled) return;
        setJourneyTimingById((prev) => ({
          ...prev,
          [resolvedJourneyId]: timing,
        }));
      } catch {
        // Keep existing timing data on failure
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    getJourneyExecutionTiming,
    resolvedJourneyId,
    resolvedJourneyStatusForActiveTab,
  ]);

  // Recovery path: if a journey id is resolved but the hierarchical document is still
  // null after loading, trigger a one-time reload (plus one delayed retry).
  // This closes the race window where journey_created arrives before tab snapshot
  // and hook state fully align, leaving the canvas blank until a manual toggle.
  useEffect(() => {
    if (!activeChatSessionId || !resolvedJourneyId) {
      autoReloadedJourneyKeyRef.current = null;
      return;
    }

    if (hierarchicalDocument) {
      autoReloadedJourneyKeyRef.current = null;
      return;
    }

    if (isHierarchicalLoading) {
      return;
    }

    const reloadKey = `${activeChatSessionId}:${resolvedJourneyId}`;
    if (autoReloadedJourneyKeyRef.current === reloadKey) {
      return;
    }

    autoReloadedJourneyKeyRef.current = reloadKey;
    reloadHierarchicalJourney();
    const retryTimer = window.setTimeout(() => {
      reloadHierarchicalJourney();
    }, 600);

    return () => {
      window.clearTimeout(retryTimer);
    };
  }, [
    activeChatSessionId,
    hierarchicalDocument,
    isHierarchicalLoading,
    reloadHierarchicalJourney,
    resolvedJourneyId,
  ]);

  // Keep a ref to the latest handler logic so the event listener never needs to be
  // re-registered when dependencies (e.g. activeChatSessionId) change.
  // Re-registering the listener caused a brief gap where events fired between the
  // removeEventListener / addEventListener calls were silently dropped — this was
  // the root cause of the one-prompt lag on the canvas.
  const llmSystemEventHandlerRef = useRef<(e: Event) => void>(() => {});

  // Assign on every render so the ref always closes over the latest values.
  llmSystemEventHandlerRef.current = (e: Event) => {
    const meta = (
      e as CustomEvent<{
        event?: string;
        chatSessionId?: string;
        chat_id?: string;
        title?: string;
        journey_id?: string;
        journeyId?: string;
        step_uuid?: string;
        stepUuid?: string;
        project_id?: string;
        projectId?: string;
        message?: string;
        markdown?: string;
        video_url?: string;
        videoUrl?: string;
        url?: string;
        replayedFromHistory?: boolean;
      }>
    ).detail;

    if (!meta?.event) {
      return;
    }

    // Handle ask_mode_context: render entity markdown in the left canvas panel
    if (meta.event === "ask_mode_context" && meta.markdown) {
      const targetSessionId = meta.chatSessionId ?? activeChatSessionId;
      if (targetSessionId) {
        const markdown = meta.markdown as string;
        setAskModeItemsByChatSession((prev) => {
          const existingItems = prev[targetSessionId] ?? [];
          const firstItem = existingItems[0];

          if (
            existingItems.length === 1 &&
            firstItem?.kind === "markdown" &&
            firstItem.content === markdown
          ) {
            return prev;
          }

          return {
            ...prev,
            [targetSessionId]: [{ kind: "markdown", content: markdown }],
          };
        });
        // Persist to store so markdown survives Canvas unmount/remount (e.g. navigating
        // away and back without closing the tab — store outlives React component lifecycle).
        useTabContentStore.getState().setAskModeMarkdown(targetSessionId, {
          markdown,
          title: typeof meta.title === "string" ? meta.title : "Details",
        });
      }
      // Update the active tab title dynamically from the first entity name
      if (meta.title) {
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.chatSessionId === targetSessionId
              ? { ...tab, title: meta.title! }
              : tab,
          ),
        );
      }
      return;
    }

    // Handle ask_mode_videos: append videos in arrival order on the canvas panel
    if (meta.event === "ask_mode_videos") {
      const targetSessionId = meta.chatSessionId ?? activeChatSessionId;
      const videos = (meta as unknown as { videos?: VideoItem[] }).videos ?? [];
      if (targetSessionId) {
        setAskModeItemsByChatSession((prev) => ({
          ...prev,
          [targetSessionId]: [
            ...(prev[targetSessionId] ?? []),
            { kind: "videos", items: videos },
          ],
        }));
      }
      return;
    }

    // Handle ask_mode_images: append images in arrival order on the canvas panel
    if (meta.event === "ask_mode_images") {
      const targetSessionId = meta.chatSessionId ?? activeChatSessionId;
      const images = (meta as unknown as { images?: ImageItem[] }).images ?? [];
      if (targetSessionId) {
        setAskModeItemsByChatSession((prev) => ({
          ...prev,
          [targetSessionId]: [
            ...(prev[targetSessionId] ?? []),
            { kind: "images", items: images },
          ],
        }));
      }
      return;
    }

    // Handle conversation_title from system_generated (backend extracts from stream)
    if (meta.event === "conversation_title" && meta.title) {
      const targetChatSessionId =
        meta.chatSessionId ?? meta.chat_id ?? activeChatSessionId;
      const titleStr = meta.title.trim();
      setConversationTitle(titleStr, targetChatSessionId ?? undefined);
      if (targetChatSessionId) {
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.chatSessionId === targetChatSessionId
              ? { ...tab, title: titleStr }
              : tab,
          ),
        );
        // Notify the sidebar so its recent-chats list reflects the new title immediately.
        useEntitySyncStore.getState().markChatUpdated({
          chatId: targetChatSessionId,
          title: titleStr,
          kind: "renamed",
        });
      }
      return;
    }

    // Handle system-generated video events from stream metadata.
    if (
      meta.event === "system_generated_video" ||
      meta.event === "show_system_generated_video" ||
      meta.event === "video_generated"
    ) {
      const targetChatSessionId = meta.chatSessionId ?? meta.chat_id;
      if (
        targetChatSessionId != null &&
        activeChatSessionId != null &&
        targetChatSessionId !== activeChatSessionId
      ) {
        return;
      }

      const eventVideoUrl =
        meta.video_url ?? meta.videoUrl ?? meta.url ?? meta.message;
      if (eventVideoUrl && eventVideoUrl.trim().length > 0) {
        openVideoInNewTab(eventVideoUrl);
      }
      return;
    }

    const isJourneyEvent =
      meta.event === "journey_created" || meta.event === "journey_updated";
    const isChatMismatch =
      meta.chatSessionId != null &&
      activeChatSessionId != null &&
      meta.chatSessionId !== activeChatSessionId;

    if (isChatMismatch && !isJourneyEvent) {
      return;
    }

    // Handle journey events
    if (meta.event === "journey_run_started") {
      setJourneyRunStarted(true);
      // Freeze document so a subsequent load (e.g. from message effect) does not overwrite canvas with empty/minimal doc
      setDocumentFreeze(true);
    }

    if (meta.event === "journey_run_completed") {
      setJourneyRunStarted(true);
    }

    // Load journey document when journey_created or journey_updated
    if (meta.event === "journey_created" || meta.event === "journey_updated") {
      const isReplayedHistoryEvent = meta.replayedFromHistory === true;
      const journeyId = meta.journey_id ?? meta.journeyId;
      const effectiveProjectId =
        meta.project_id ?? meta.projectId ?? sessionProjectId;
      const targetChatSessionId = meta.chatSessionId ?? activeChatSessionId;
      const shouldRenderInActiveCanvas =
        targetChatSessionId == null ||
        targetChatSessionId === activeChatSessionId;

      if (shouldRenderInActiveCanvas) {
        setDocumentFreeze(false);
      }

      if (meta.event === "journey_created" && shouldRenderInActiveCanvas) {
        // Always reset journeyRunStarted for a newly created journey.
        // The journey_run_started event (which follows later) will set it back to true.
        // Keeping it true here caused cross-tab state collision: tab 1's completed
        // execution would keep journeyRunStarted=true when tab 2 created a fresh journey.
        setJourneyRunStarted(false);
        // Reset progress only for real-time creates. Skip replayed history events during hydration,
        // otherwise journey_step_statuses seeded from session API are wiped for resumed sessions.
        if (!isReplayedHistoryEvent) {
          resetProgress();
        }
        // Clear ask-mode markdown so the journey flow is visible (user may have switched
        // from ask mode to agent mode within the same chat session). Only clear the
        // target session's bucket so other tabs' ask-mode content is preserved.
        if (targetChatSessionId) {
          setAskModeItemsByChatSession((prev) => {
            if (!(targetChatSessionId in prev)) return prev;
            const next = { ...prev };
            delete next[targetChatSessionId];
            return next;
          });
        }
      }

      if (journeyId && typeof journeyId === "string" && journeyId.length > 0) {
        if (targetChatSessionId) {
          setTabSessionSnapshot(targetChatSessionId, {
            journeyId,
          });
        }
        // Sync journeyId to canvas session store so StepsList Save can call PUT /v1/journeys/{journey_id}/draft
        useCanvasSessionStore.getState().setJourneyId(journeyId);
        if (
          shouldRenderInActiveCanvas &&
          !isReplayedHistoryEvent &&
          journeyId === resolvedJourneyId
        ) {
          reloadHierarchicalJourney();
        }
        getJourneyDetails(journeyId, effectiveProjectId)
          .then((doc) => {
            const parsed = parseAndValidateStrategyFlow(doc);
            if (
              parsed &&
              ((parsed.phases?.length ?? 0) > 0 ||
                (parsed.steps?.length ?? 0) > 0)
            ) {
              if (targetChatSessionId) {
                setCanvasDocument(targetChatSessionId, parsed);
              }
              if (shouldRenderInActiveCanvas) {
                loadStrategyFlowFromChat(parsed);
              }
            }
          })
          .catch((err) => {
            console.warn(
              "[Canvas] llm-system-event: failed to fetch journey:",
              err,
            );
          });
      }
    }

    // Handle project-related events
    if (meta.event === "project_init_response") {
      // Always open the editable settings form — whether saving a new project
      // or editing an existing one (project already exists).
      setShowProjectConfigurationForActiveChat(true, "save");
    } else if (
      meta.event === "project_created" ||
      meta.event === "project_updated" ||
      meta.event === "project_configuration_requested" ||
      meta.event === "show_project_configuration"
    ) {
      const eventProjectId = meta.project_id ?? meta.projectId;
      setShowProjectConfigurationForActiveChat(
        true,
        eventProjectId ? "view" : "save",
      );
    }

    // Handle project save/close events
    if (
      meta.event === "project_saved" ||
      meta.event === "project_configuration_closed"
    ) {
      setShowProjectConfigurationForActiveChat(false);
    }
  };

  // When the active chat changes, restore ask-mode markdown from the persisted store.
  // This handles the case where Canvas remounts (navigating away and back) but the
  // session is already cached — sessionInitResume won't re-run, so the llm-system-event
  // for ask_mode_context is never dispatched again. Reading from useTabContentStore
  // ensures the markdown is always restored from the durable per-session state.
  useEffect(() => {
    if (!activeChatSessionId) return;
    const stored =
      useTabContentStore.getState().contentByChatId[activeChatSessionId]
        ?.askModeMarkdown;
    if (!stored?.markdown) return;
    setAskModeItemsByChatSession((prev) => {
      // Don't overwrite if already populated (live session still has fresh data)
      if (prev[activeChatSessionId]?.length) return prev;
      return {
        ...prev,
        [activeChatSessionId]: [{ kind: "markdown", content: stored.markdown }],
      };
    });
  }, [activeChatSessionId]);

  // Observer: handle llm-system-event (emitted by chat/useSSE when stream sends system_generated)
  // Registered once on mount and never torn down — the ref above always holds the latest logic.
  useEffect(() => {
    const stableHandler = (e: Event) => llmSystemEventHandlerRef.current(e);
    window.addEventListener("llm-system-event", stableHandler);
    return () => window.removeEventListener("llm-system-event", stableHandler);
  }, []); // empty — listener is stable; latest handler logic lives in the ref above

  // Listen for save-as-project requests dispatched by the chat panel reaction bar.
  useEffect(() => {
    const handleSaveAsProject = () => {
      openProjectConfigurationForActiveChat("save");
    };
    window.addEventListener(
      "canvas-save-as-project-requested",
      handleSaveAsProject,
    );
    return () =>
      window.removeEventListener(
        "canvas-save-as-project-requested",
        handleSaveAsProject,
      );
  }, [openProjectConfigurationForActiveChat]);

  // Listen for chat deletion events dispatched by the Sidebar.
  // This faithfully mirrors handleCloseDocTab (the X-button close path that already
  // works for every tab position). Two important details:
  //   1. We call onCloseChatTab so AppShell removes the chat from knownChatIds and
  //      tears down its session worker — otherwise the deleted (now 404) session keeps
  //      refetching and triggers a render loop.
  //   2. We defer the work to a microtask. The Sidebar fires this via a synchronous
  //      window.dispatchEvent from an async callback, which re-enters React's update
  //      cycle mid-flight across components and trips "maximum update depth exceeded".
  //      Deferring lets the Sidebar's own updates commit first, so our state changes run
  //      as a single clean batched cycle just like the X-button click does.
  useEffect(() => {
    const processingDeletionRef = { current: false };

    const handleChatSessionDeleted = (e: Event) => {
      const { chatSessionId } = (e as CustomEvent<{ chatSessionId: string }>)
        .detail;
      if (!chatSessionId || processingDeletionRef.current) return;
      processingDeletionRef.current = true;

      queueMicrotask(() => {
        try {
          const tabs = docTabsRef.current;
          const removeIndex = tabs.findIndex(
            (tab) => tab.chatSessionId === chatSessionId && !tab.isAmsDashboard,
          );
          if (removeIndex === -1) return; // chat isn't open in any tab — nothing to do

          const closingTab = tabs[removeIndex];
          const isActiveTab = activeDocTabIdRef.current === closingTab.id;

          const hasSiblingTabForChat = tabs.some(
            (tab, i) =>
              i !== removeIndex && tab.chatSessionId === chatSessionId,
          );

          // Close any MCP canvas sub-tab bound to this chat.
          const mcpTabId =
            closingTab.isMcpCanvas === true &&
            closingTab.id.startsWith("mcp-doc-")
              ? closingTab.id.replace(/^mcp-doc-/, "")
              : null;
          if (closingTab.chatSessionId && mcpTabId) {
            closeCanvasMcpTab(closingTab.chatSessionId, mcpTabId);
          }

          // Guard so the activeChatSessionId sync effect doesn't recreate the
          // just-removed tab during the brief prop-update transition window.
          if (isActiveTab && closingTab.chatSessionId) {
            closingActiveChatSessionIdRef.current = closingTab.chatSessionId;
          }

          const filtered = tabs.filter((_, i) => i !== removeIndex);
          const willCloseLastTab = filtered.length === 0;
          const leavesOnlyDraftTabs =
            closingTab.chatSessionId != null &&
            filtered.length > 0 &&
            filtered.every(isDraftDocTab);
          const nextTab =
            isActiveTab && !willCloseLastTab ? filtered[0] : undefined;

          if (nextTab) {
            setActiveDocTabId(nextTab.id);
            if (nextTab.chatSessionId) {
              onSelectChatTabRef.current?.(nextTab.chatSessionId);
            }
          }

          if (willCloseLastTab) {
            clearCanvasTabPersistence();
            clearPlaygroundShellIntentGlobals();
          } else if (leavesOnlyDraftTabs) {
            sessionStorage.setItem(CANVAS_EMPTY_DRAFT_RELOAD_REDIRECT_KEY, "1");
            clearCanvasTabPersistence();
          }

          setDocTabs(filtered);

          if (closingTab.chatSessionId && !hasSiblingTabForChat) {
            removeTabMetadata(closingTab.chatSessionId);
            onCloseChatTab?.(closingTab.chatSessionId);
            const closedChatSessionId = closingTab.chatSessionId;
            setAskModeItemsByChatSession((prev) => {
              if (!(closedChatSessionId in prev)) return prev;
              const next = { ...prev };
              delete next[closedChatSessionId];
              return next;
            });
          }

          if (willCloseLastTab) {
            navigate(ROUTE_PATHS.HOME);
          }
        } finally {
          processingDeletionRef.current = false;
        }
      });
    };

    window.addEventListener(
      "canvas-chat-session-deleted",
      handleChatSessionDeleted,
    );
    return () =>
      window.removeEventListener(
        "canvas-chat-session-deleted",
        handleChatSessionDeleted,
      );
  }, [
    navigate,
    onCloseChatTab,
    closeCanvasMcpTab,
    removeTabMetadata,
    onRequestNewChatTabStart,
  ]);

  // When opening a session that has a journey (e.g. from Recent Sessions with journey_ids),
  // restore from zustand cache first and only fetch draft if cache is missing.
  const draftLoadedForChatKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeChatSessionId) {
      draftLoadedForChatKeyRef.current = null;
      return;
    }

    // Snapshot journeyId: null means "no journey". Do not fall through with
    // `null ?? sessionJourneyId` — that fires the previous chat's /draft.
    const snapshotJourneyId = hasActiveDocTabSessionSnapshot
      ? activeDocTabSessionSnapshot?.journeyId
      : undefined;
    let journeyIdForActiveTab: string | null = null;
    if (typeof snapshotJourneyId === "string" && snapshotJourneyId.trim()) {
      journeyIdForActiveTab = snapshotJourneyId;
    } else if (snapshotJourneyId === null && hasActiveDocTabSessionSnapshot) {
      journeyIdForActiveTab =
        canUseSessionFallback && sessionJourneyId ? sessionJourneyId : null;
    } else if (canUseSessionFallback && sessionJourneyId) {
      journeyIdForActiveTab = sessionJourneyId;
    } else if (navigationJourneyId) {
      journeyIdForActiveTab = navigationJourneyId;
    }

    const draftLoadKey = `${activeChatSessionId}:${journeyIdForActiveTab ?? "no-journey"}`;
    if (draftLoadedForChatKeyRef.current === draftLoadKey) {
      return;
    }

    const cachedDocument = getCachedCanvasDocument(activeChatSessionId);
    const _cachedSessionSnapshot =
      getCachedSessionSnapshot(activeChatSessionId);

    if (cachedDocument) {
      draftLoadedForChatKeyRef.current = draftLoadKey;
      // Use cached canvas document to avoid overwriting user edits with stale draft fetches.
      loadStrategyFlowFromChat(cachedDocument);
      return;
    }

    if (!journeyIdForActiveTab) {
      draftLoadedForChatKeyRef.current = null;
      return;
    }

    draftLoadedForChatKeyRef.current = draftLoadKey;

    // If the tab was hydrated before but no cached document is available now,
    // refetch the draft so switching away and back can restore the journey.
    // This keeps the fast path when cache exists, but avoids a blank canvas when
    // the shared journey document was reset during a tab switch.

    if (activeChatSessionId) {
      setTabSessionSnapshot(activeChatSessionId, { draftHydrated: true });
    }

    getJourneyDetails(
      journeyIdForActiveTab,
      activeDocTabSessionSnapshot?.projectId ?? sessionProjectId,
    )
      .then((doc) => {
        const parsed = parseAndValidateStrategyFlow(doc);
        if (parsed) {
          loadStrategyFlowFromChat(parsed);
          if (activeChatSessionId) {
            setCanvasDocument(activeChatSessionId, parsed);
          }
          // Tab title and journey header are intentionally not updated from workflow.title;
          // they are driven by the chat session title set via the AI stream / session API.
        }
      })
      .catch((err) => {
        console.warn("[Canvas] Failed to load journey draft for session:", err);
        draftLoadedForChatKeyRef.current = null;
      });
  }, [
    activeChatSessionId,
    sessionJourneyId,
    navigationJourneyId,
    activeDocTabSessionSnapshot,
    hasActiveDocTabSessionSnapshot,
    canUseSessionFallback,
    sessionProjectId,
    getCachedCanvasDocument,
    getCachedSessionSnapshot,
    setTabSessionSnapshot,
    getJourneyDetails,
    loadStrategyFlowFromChat,
    setCanvasDocument,
  ]);

  // Handle project-configuration event (for programmatic control)
  useEffect(() => {
    // Listen for custom 'project-configuration' event
    const handleProjectConfigurationEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{
        action?: "show" | "toggle" | "hide" | "close";
        mode?: ProjectConfigPanelMode;
      }>;
      const action = customEvent.detail?.action;
      const mode = customEvent.detail?.mode;

      if (action === "toggle") {
        if (showProjectConfiguration) {
          setShowProjectConfigurationForActiveChat(false);
        } else {
          setShowProjectConfigurationForActiveChat(true, mode ?? "save");
        }
      } else if (action === "hide" || action === "close") {
        setShowProjectConfigurationForActiveChat(false);
      } else {
        // Default to 'show'
        setShowProjectConfigurationForActiveChat(true, mode ?? "save");
      }
    };

    window.addEventListener(
      "project-configuration",
      handleProjectConfigurationEvent,
    );

    // Expose function to window for console access
    const triggerProjectConfiguration = (
      action: "show" | "toggle" | "hide" = "show",
      mode?: ProjectConfigPanelMode,
    ) => {
      window.dispatchEvent(
        new CustomEvent("project-configuration", {
          detail: { action, mode },
        }),
      );
    };

    const windowWithTrigger = window as Window & {
      triggerProjectConfiguration?: typeof triggerProjectConfiguration;
    };

    windowWithTrigger.triggerProjectConfiguration = triggerProjectConfiguration;

    return () => {
      window.removeEventListener(
        "project-configuration",
        handleProjectConfigurationEvent,
      );
      delete windowWithTrigger.triggerProjectConfiguration;
    };
  }, [showProjectConfiguration, setShowProjectConfigurationForActiveChat]);

  // Handle system-generated-video event (for programmatic control)
  useEffect(() => {
    const handleSystemGeneratedVideoEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{
        action?: "show" | "hide" | "close";
        videoUrl?: string;
      }>;
      const action = customEvent.detail?.action;
      const videoUrl = customEvent.detail?.videoUrl;

      if (
        action !== "hide" &&
        action !== "close" &&
        typeof videoUrl === "string" &&
        videoUrl.trim().length > 0
      ) {
        openVideoInNewTab(videoUrl);
      }
    };

    window.addEventListener(
      "system-generated-video",
      handleSystemGeneratedVideoEvent,
    );

    const triggerSystemGeneratedVideo = (
      action: "show" | "hide" | "close" = "show",
      videoUrl?: string,
    ) => {
      window.dispatchEvent(
        new CustomEvent("system-generated-video", {
          detail: { action, videoUrl },
        }),
      );
    };

    const windowWithTrigger = window as Window & {
      triggerSystemGeneratedVideo?: typeof triggerSystemGeneratedVideo;
    };

    windowWithTrigger.triggerSystemGeneratedVideo = triggerSystemGeneratedVideo;

    return () => {
      window.removeEventListener(
        "system-generated-video",
        handleSystemGeneratedVideoEvent,
      );
      delete windowWithTrigger.triggerSystemGeneratedVideo;
    };
  }, []);

  // Handle YouTube-video event (for programmatic control)
  useEffect(() => {
    const handleYouTubeVideoEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{
        action?: "show" | "hide" | "close";
        videoUrl?: string;
      }>;
      const action = customEvent.detail?.action;
      const videoUrl = customEvent.detail?.videoUrl;

      if (
        action !== "hide" &&
        action !== "close" &&
        typeof videoUrl === "string" &&
        videoUrl.trim().length > 0
      ) {
        openVideoInNewTab(videoUrl);
      }
    };

    window.addEventListener("youtube-video", handleYouTubeVideoEvent);

    const triggerYouTubeVideo = (
      action: "show" | "hide" | "close" = "show",
      videoUrl?: string,
    ) => {
      window.dispatchEvent(
        new CustomEvent("youtube-video", {
          detail: { action, videoUrl },
        }),
      );
    };

    const windowWithTrigger = window as Window & {
      triggerYouTubeVideo?: typeof triggerYouTubeVideo;
    };

    windowWithTrigger.triggerYouTubeVideo = triggerYouTubeVideo;

    return () => {
      window.removeEventListener("youtube-video", handleYouTubeVideoEvent);
      delete windowWithTrigger.triggerYouTubeVideo;
    };
  }, []);

  // Keep project selection isolated per chat tab.
  // Prefer the active tab snapshot and only use route state as a transient override.
  useEffect(() => {
    const locationProjectId = locationStateTargetsActiveChat
      ? (locationState?.projectId ?? locationState?.project_id)
      : undefined;
    let nextProjectId: string | null = null;

    if (activeChatSessionId) {
      if (activeTabSessionSnapshot !== undefined) {
        nextProjectId = activeTabSessionSnapshot.projectId ?? null;
      } else if (locationProjectId) {
        nextProjectId = locationProjectId;
      }
    } else {
      nextProjectId = sessionProjectId ?? locationProjectId ?? null;
    }

    setEffectiveProjectId(nextProjectId);
  }, [
    activeChatSessionId,
    activeTabSessionSnapshot,
    sessionProjectId,
    locationStateTargetsActiveChat,
    locationState?.projectId,
    locationState?.project_id,
  ]);

  // Handle project configuration save
  const handleProjectSave = useCallback(
    (projectId?: string) => {
      const resolvedId = projectId ?? effectiveProjectId ?? sessionProjectId;
      if (projectId) {
        setEffectiveProjectId(projectId);
      }
      // Clear the creation-trigger ref so a late close does not mistakenly delete the session.
      projectCreationTriggeredByRef.current = null;
      if (activeChatSessionId) {
        setTabSessionSnapshot(activeChatSessionId, {
          projectId: resolvedId ?? null,
        });
      }
      // Dispatch event to notify other components
      window.dispatchEvent(
        new CustomEvent("project-saved", {
          detail: { projectId: resolvedId },
        }),
      );
      // Show success toast
      setShowProjectSavedToast(true);
      // Switch to details view when we have a project ID, otherwise close
      if (resolvedId) {
        setShowProjectConfigurationForActiveChat(true, "view");
      } else {
        setShowProjectConfigurationForActiveChat(false);
      }
      resetActivityLogState();
    },
    [
      activeChatSessionId,
      effectiveProjectId,
      sessionProjectId,
      setShowProjectConfigurationForActiveChat,
      setTabSessionSnapshot,
    ],
  );

  // Handle project configuration close (called after a successful save).
  const handleProjectClose = useCallback(() => {
    setShowProjectConfigurationForActiveChat(false);
    resetActivityLogState();
    // Dispatch event to notify other components
    window.dispatchEvent(
      new CustomEvent("project-configuration-closed", {
        detail: { projectId: sessionProjectId },
      }),
    );
  }, [sessionProjectId, setShowProjectConfigurationForActiveChat]);

  // Handle project configuration cancel — user clicked the X without saving.
  // If the panel was opened from a dedicated-session creation flow (sidebar or
  // ProjectsPage), delete the orphaned chat session and close the tab.
  const handleProjectCancel = useCallback(() => {
    setShowProjectConfigurationForActiveChat(false);
    resetActivityLogState();

    const trigger = projectCreationTriggeredByRef.current;
    projectCreationTriggeredByRef.current = null;

    const shouldDeleteSession =
      (trigger === "sidebar_create_project" ||
        trigger === "projects_page_create_project" ||
        trigger === "home_create_project") &&
      !effectiveProjectId;

    if (shouldDeleteSession && activeChatSessionId) {
      void deleteChatSession(activeChatSessionId).catch((err: unknown) => {
        console.error(
          "[Canvas] Failed to delete chat session on project creation cancel:",
          err,
        );
      });
      // Close the tab as if the user dismissed the chat session — this
      // dispatches the same "canvas-chat-session-deleted" event that the
      // Sidebar deletion path uses, so AppShell, tabs and navigation are
      // all updated consistently.
      window.dispatchEvent(
        new CustomEvent("canvas-chat-session-deleted", {
          detail: { chatSessionId: activeChatSessionId },
        }),
      );
    }

    window.dispatchEvent(
      new CustomEvent("project-configuration-closed", {
        detail: { projectId: sessionProjectId },
      }),
    );
  }, [
    activeChatSessionId,
    deleteChatSession,
    effectiveProjectId,
    sessionProjectId,
    setShowProjectConfigurationForActiveChat,
  ]);

  const handleJourneySave = useCallback(async () => {
    if (!resolvedJourneyId) {
      setJourneySaveToast({
        title: "Save failed",
        message: "Journey is not available yet. Please try again.",
        variant: "error",
      });
      return;
    }
    if (activeStreams > 0) {
      setJourneySaveToast({
        title: "Please wait",
        message: "A response is still being generated. Save once it completes.",
        variant: "info",
      });
      return;
    }
    setShowVersionLabelPrompt(true);
  }, [activeStreams, resolvedJourneyId]);

  const handleConfirmVersionSave = useCallback(
    async (label: string | null) => {
      setShowVersionLabelPrompt(false);
      if (!resolvedJourneyId) return;
      try {
        const created = await createJourneyVersion(resolvedJourneyId, {
          ...(draftId ? { draft_id: draftId } : {}),
          label,
        });
        setJourneySaveToast({
          title: "Journey saved",
          message: "A new version of this journey has been saved.",
          variant: "success",
        });
        window.dispatchEvent(
          new CustomEvent("journey-version-saved", {
            detail: {
              versionId: created.journey_version_id,
              label: created.label ?? label,
            },
          }),
        );
      } catch (error) {
        console.warn("[Canvas] Failed to create journey version:", error);
        setJourneySaveToast({
          title: "Save failed",
          message: "Could not save the journey. Please try again.",
          variant: "error",
        });
      }
    },
    [createJourneyVersion, draftId, resolvedJourneyId],
  );

  const handleCloseMarketplaceTab = useCallback(() => {
    const marketplaceTab = docTabs.find((tab) => tab.isMarketplace);
    if (marketplaceTab) {
      const filtered = docTabs.filter((tab) => tab.id !== marketplaceTab.id);
      setDocTabs(
        filtered.length === 0
          ? [{ id: "default", title: defaultTitle }]
          : filtered,
      );
      setActiveDocTabId(filtered.length > 0 ? filtered[0].id : "default");
    }
  }, [docTabs, defaultTitle]);

  const _handleFullscreenToggle = () => {
    const newFullscreenState = !isFullscreen;
    setIsFullscreen(newFullscreenState);
    onFullscreenToggle?.(newFullscreenState);
  };
  void _handleFullscreenToggle;

  const handleNewDocTab = (projectId?: string) => {
    const normalizedProjectId =
      typeof projectId === "string" && projectId.trim().length > 0
        ? projectId
        : undefined;
    const id = `tab-${Date.now()}`;
    pendingChatBindingTabRef.current = id;
    const draftMetadata = buildDraftTabMetadata(normalizedProjectId);
    setDocTabs((prev) => [
      ...prev,
      docTabWithMetadata(
        { id, title: "New tab", projectId: normalizedProjectId },
        draftMetadata,
      ),
    ]);
    setActiveDocTabId(id);
    onRequestNewChatTab?.(normalizedProjectId);
  };

  // Sidebar "Start new chat" while on playground — behaves identically to the + button.
  // A ref keeps the listener stable so it isn't re-registered on every render while
  // still always calling the latest handleNewDocTab (which closes over onRequestNewChatTab).
  const handleNewDocTabRef = useRef(handleNewDocTab);
  handleNewDocTabRef.current = handleNewDocTab;
  useEffect(() => {
    const handler = (event: Event) => {
      const projectId = (
        event as CustomEvent<{ projectId?: string; project_id?: string }>
      ).detail?.projectId ?? (
        event as CustomEvent<{ projectId?: string; project_id?: string }>
      ).detail?.project_id;
      handleNewDocTabRef.current(projectId);
    };
    window.addEventListener("new-draft-chat-tab", handler);
    return () => window.removeEventListener("new-draft-chat-tab", handler);
  }, []); // empty — stable listener; latest logic is always in the ref

  const handleCloseDocTab = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation();
    const tabs = docTabsRef.current;
    const activeId = activeDocTabIdRef.current;
    const closingTab = tabs.find((tab) => tab.id === tabId);
    if (!closingTab) return;

    const filtered = tabs.filter((tab) => tab.id !== tabId);
    const isClosingActiveTab = activeId === tabId;
    const willCloseLastTab = filtered.length === 0;
    const leavesOnlyDraftTabs =
      closingTab.chatSessionId != null &&
      filtered.length > 0 &&
      filtered.every(isDraftDocTab);
    const nextTab =
      isClosingActiveTab && !willCloseLastTab ? filtered[0] : undefined;

    // Clear agent creation session flag when its tab is closed
    if (closingTab.isAgentCreation) {
      sessionStorage.removeItem("agentCreationActive");
    }

    const hasSiblingTabForChat =
      closingTab.chatSessionId != null
        ? tabs.some(
            (tab) =>
              tab.id !== tabId &&
              tab.chatSessionId === closingTab.chatSessionId,
          )
        : false;
    const mcpTabId =
      closingTab.isMcpCanvas === true && closingTab.id.startsWith("mcp-doc-")
        ? closingTab.id.replace(/^mcp-doc-/, "")
        : null;

    if (closingTab.chatSessionId && mcpTabId) {
      closeCanvasMcpTab(closingTab.chatSessionId, mcpTabId);
    }

    if (isClosingActiveTab && closingTab.chatSessionId) {
      closingActiveChatSessionIdRef.current = closingTab.chatSessionId;
    }

    // Select the next tab before tearing down the closed chat worker so
    // JourneyPage never sees sessionId undefined on /playground.
    if (nextTab) {
      setActiveDocTabId(nextTab.id);
      if (nextTab.chatSessionId) {
        onSelectChatTabRef.current?.(nextTab.chatSessionId);
      }
    }

    if (willCloseLastTab) {
      clearCanvasTabPersistence();
      clearPlaygroundShellIntentGlobals();
    } else if (leavesOnlyDraftTabs) {
      sessionStorage.setItem(CANVAS_EMPTY_DRAFT_RELOAD_REDIRECT_KEY, "1");
      clearCanvasTabPersistence();
    }

    if (closingTab.chatSessionId && !hasSiblingTabForChat) {
      const persistedActiveKey = toPersistedActiveTabKey(closingTab);
      if (persistedActiveKey) {
        try {
          if (
            sessionStorage.getItem(CANVAS_ACTIVE_CHAT_TAB_KEY) ===
            persistedActiveKey
          ) {
            sessionStorage.removeItem(CANVAS_ACTIVE_CHAT_TAB_KEY);
          }
        } catch {
          // ignore quota / private-mode errors
        }
      }
      removeTabMetadata(closingTab.chatSessionId);
      onCloseChatTab?.(closingTab.chatSessionId);
      const closedChatSessionId = closingTab.chatSessionId;
      setAskModeItemsByChatSession((prev) => {
        if (!(closedChatSessionId in prev)) return prev;
        const next = { ...prev };
        delete next[closedChatSessionId];
        return next;
      });
    }

    setDocTabs(filtered);

    if (willCloseLastTab) {
      // Closing the last tab: clear all persistence and navigate home.
      // clearCanvasTabPersistence prevents the old tab from being restored
      // when Canvas remounts. state:{} prevents old projectId from leaking
      // into a new session via locationState.
      onRequestNewChatTabStart?.(); // calls clearCanvasSession() → projectId → null
      navigate(ROUTE_PATHS.HOME, { replace: true, state: {} });
    }
  };

  const handleSelectDocTab = (tabId: string) => {
    setActiveDocTabId(tabId);
    const selectedTab = docTabs.find((tab) => tab.id === tabId);

    if (selectedTab && !selectedTab.isDashboard) {
      clearPlaygroundShellIntentGlobals();
    }

    const mcpTabId =
      selectedTab?.isMcpCanvas === true && selectedTab.id.startsWith("mcp-doc-")
        ? selectedTab.id.replace(/^mcp-doc-/, "")
        : null;

    if (selectedTab?.chatSessionId && mcpTabId) {
      activateCanvasMcpTab(selectedTab.chatSessionId, mcpTabId);
    } else if (selectedTab?.chatSessionId && !mcpTabId) {
      deactivateAllCanvasMcpTabs(selectedTab.chatSessionId);
    }

    if (selectedTab?.chatSessionId) {
      // User explicitly selected a real session tab — abandon any pending "+" binding
      // so the pending-tab effect doesn't fight this deliberate selection.
      pendingChatBindingTabRef.current = null;
      onSelectChatTab?.(selectedTab.chatSessionId);
    } else if (selectedTab && isJourneyOnlyDocTab(selectedTab)) {
      const journeyId =
        selectedTab.journeyId ?? getTabMetadata(selectedTab)?.journeyId;
      if (journeyId) {
        useCanvasSessionStore.getState().setJourneyId(journeyId);
      }
    } else if (
      selectedTab &&
      !selectedTab.isAmsDashboard &&
      !selectedTab.isAgentCreation &&
      !selectedTab.isMarketplace &&
      !selectedTab.isMcpCanvas &&
      !selectedTab.isDashboard &&
      !selectedTab.isUserDashboard &&
      !selectedTab.microFrontendId &&
      !selectedTab.isAgents &&
      !selectedTab.isWorklist &&
      !selectedTab.isCollections &&
      !selectedTab.isProjects &&
      !selectedTab.isFavorites
    ) {
      // Pending/draft chat tab (no session yet) — re-register binding and reset
      // AppShell to draft mode so the chat panel shows a blank composer.
      pendingChatBindingTabRef.current = selectedTab.id;
      onRequestNewChatTab?.(selectedTab.projectId);
    }
  };

  const _handleShare = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    const panelQuery = serializePanelState();
    if (panelQuery) {
      new URLSearchParams(panelQuery).forEach((value, key) => {
        next.set(key, value);
      });
    } else {
      // Remove panel-related params when panel is hidden or showing chat
      // to ensure share URL is canonical for current panel state
      next.delete("panel");
      next.delete("stepId");
      next.delete("phaseId");
    }
    const url = `${window.location.origin}${location.pathname}${next.toString() ? `?${next.toString()}` : ""}`;
    void navigator.clipboard?.writeText(url);
  }, [searchParams, location.pathname, serializePanelState]);

  const _handleTogglePreview = useCallback(
    (toPreview: boolean) => {
      if (toPreview) {
        setViewTab("journey-canvas");
        setPreviewPanelForActiveChat(true);
        setContentPanelHeightVh(CONTENT_PANEL_HEIGHT_MIN_VH);
      } else {
        setPreviewPanelForActiveChat(false);
        setViewTab("journey-canvas");
      }
    },
    [setPreviewPanelForActiveChat],
  );

  useEffect(() => {
    const handleOpenMarketplace = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      // Check if marketplace tab already exists
      const existingMarketplaceTab = docTabsRef.current.find(
        (tab) => tab.isMarketplace,
      );
      if (existingMarketplaceTab) {
        setActiveDocTabId(existingMarketplaceTab.id);
        return;
      }
      // Create new marketplace tab (legacy F5 restore path only)
      setDocTabs((prev) => [
        ...prev,
        createShellDocTab(tabId, "marketplace"),
      ]);
      setActiveDocTabId(tabId);
    };
    const handleOpenCollections = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      const existingCollectionsTab = docTabsRef.current.find(
        (tab) => tab.isCollections,
      );
      if (existingCollectionsTab) {
        setActiveDocTabId(existingCollectionsTab.id);
        return;
      }
      setDocTabs((prev) => [
        ...prev,
        createShellDocTab(tabId, "collections"),
      ]);
      setActiveDocTabId(tabId);
    };
    const handleOpenProjects = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      const existingProjectsTab = docTabsRef.current.find(
        (tab) => tab.isProjects,
      );
      if (existingProjectsTab) {
        setActiveDocTabId(existingProjectsTab.id);
        return;
      }
      setDocTabs((prev) => [
        ...prev,
        createShellDocTab(tabId, "projects"),
      ]);
      setActiveDocTabId(tabId);
    };
    const handleWorklist = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      const existingWorklistTab = docTabsRef.current.find(
        (tab) => tab.isWorklist,
      );
      if (existingWorklistTab) {
        setActiveDocTabId(existingWorklistTab.id);
        return;
      }
      setDocTabs((prev) => [
        ...prev,
        createShellDocTab(tabId, "worklist"),
      ]);
      setActiveDocTabId(tabId);
    };

    const handleOpenFavorites = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      const existingFavoritesTab = docTabsRef.current.find(
        (tab) => tab.isFavorites,
      );
      if (existingFavoritesTab) {
        setActiveDocTabId(existingFavoritesTab.id);
        return;
      }
      setDocTabs((prev) => [
        ...prev,
        createShellDocTab(tabId, "favorites"),
      ]);
      setActiveDocTabId(tabId);
    };

    const handleOpenDashboard = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      // Check if dashboard tab already exists
      const existingDashboardTab = docTabsRef.current.find(
        (tab) => tab.isDashboard,
      );
      if (existingDashboardTab) {
        setActiveDocTabId(existingDashboardTab.id);
        return;
      }

      const shouldReplaceDefaultTab =
        !sharedTemplatePreview &&
        docTabsRef.current.length === 1 &&
        docTabsRef.current[0].id === "default" &&
        !docTabsRef.current[0].chatSessionId &&
        !docTabsRef.current[0].isMarketplace &&
        !docTabsRef.current[0].isWorklist &&
        !docTabsRef.current[0].isCollections &&
        !docTabsRef.current[0].isProjects &&
        !docTabsRef.current[0].isFavorites &&
        !docTabsRef.current[0].isAmsDashboard &&
        !docTabsRef.current[0].isAgentCreation &&
        !docTabsRef.current[0].isAgents;

      if (shouldReplaceDefaultTab) {
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.id === "default"
              ? docTabWithMetadata(
                  { ...tab, title: "Dashboard" },
                  buildShellTabMetadata("overview-dashboard"),
                )
              : tab,
          ),
        );
        setActiveDocTabId("default");
        return;
      }

      // Create new dashboard tab
      setDocTabs((prev) => [
        ...prev,
        createShellDocTab(tabId, "overview-dashboard"),
      ]);
      setActiveDocTabId(tabId);
    };

    const handleOpenLegacyDashboard = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;

      const existingUserDashboardTab = docTabsRef.current.find(
        (tab) => tab.isUserDashboard,
      );
      if (existingUserDashboardTab) {
        setActiveDocTabId(existingUserDashboardTab.id);
        return;
      }

      const shouldReplaceDefaultTab =
        !sharedTemplatePreview &&
        docTabsRef.current.length === 1 &&
        docTabsRef.current[0].id === "default" &&
        !docTabsRef.current[0].chatSessionId &&
        !docTabsRef.current[0].isMarketplace &&
        !docTabsRef.current[0].isWorklist &&
        !docTabsRef.current[0].isCollections &&
        !docTabsRef.current[0].isProjects &&
        !docTabsRef.current[0].isFavorites &&
        !docTabsRef.current[0].isDashboard &&
        !docTabsRef.current[0].isAmsDashboard &&
        !docTabsRef.current[0].isAgentCreation &&
        !docTabsRef.current[0].isAgents;

      if (shouldReplaceDefaultTab) {
        setDocTabs((prev) =>
          prev.map((tab) =>
            tab.id === "default"
              ? {
                  ...tab,
                  title: "User Dashboard",
                  isUserDashboard: true,
                }
              : tab,
          ),
        );
        setActiveDocTabId("default");
        return;
      }

      setDocTabs((prev) => [
        ...prev,
        { id: tabId, title: "User Dashboard", isUserDashboard: true },
      ]);
      setActiveDocTabId(tabId);
    };

    const handleOpenAmsDashboard = (e: Event) => {
      const customEvent = e as CustomEvent<{
        tabId: string;
        chatSessionId?: string;
        forceNew?: boolean;
        forceAskAi?: boolean;
        disableDashboardTab?: boolean;
      }>;
      openAmsDashboardTab(customEvent.detail);
    };

    const handleOpenChatTab = (e: Event) => {
      const customEvent = e as CustomEvent<{
        tabId?: string;
        chatSessionId?: string;
        chatTitle?: string;
        metadata?: PlaygroundTabMetadata;
      }>;

      const chatSessionId = customEvent.detail?.chatSessionId?.trim();
      if (!chatSessionId) return;

      const existingTab = docTabsRef.current.find(
        (tab) => tab.chatSessionId === chatSessionId,
      );
      if (existingTab) {
        onSelectChatTab?.(chatSessionId);
        setActiveDocTabId(existingTab.id);
        return;
      }

      const titleFromStore = getConversationTitle(chatSessionId)?.trim();
      const titleFromEvent = customEvent.detail?.chatTitle?.trim();
      const nextTitle =
        titleFromStore && titleFromStore.length > 0
          ? titleFromStore
          : titleFromEvent && titleFromEvent.length > 0
            ? titleFromEvent
            : "New tab";
      const tabId = customEvent.detail?.tabId ?? `chat-${chatSessionId}`;
      const tabMetadata =
        customEvent.detail?.metadata ??
        buildChatTabMetadata({
          chatId: chatSessionId,
          entryScenario: "recent-chat",
        });

      if (nextTitle && nextTitle !== "New tab") {
        useConversationTitleByChatStore
          .getState()
          .setTitleForChat(chatSessionId, nextTitle);
      }

      onSelectChatTab?.(chatSessionId);

      setDocTabs((prev) => {
        if (prev.some((tab) => tab.chatSessionId === chatSessionId)) {
          return prev;
        }
        return [
          ...prev,
          docTabWithMetadata(
            {
              id: tabId,
              title: nextTitle,
              chatSessionId,
            },
            tabMetadata,
          ),
        ];
      });
      setActiveDocTabId(tabId);
    };

    const handleOpenCanvasMcpTab = (e: Event) => {
      const customEvent = e as CustomEvent<{
        tabId?: string;
        title?: string;
        chatSessionId?: string;
      }>;

      const mcpTabId = customEvent.detail?.tabId;
      if (!mcpTabId) return;

      const canvasDocTabId = `mcp-doc-${mcpTabId}`;
      const nextTitle = customEvent.detail?.title?.trim() || "MCP Canvas";

      const existing = docTabsRef.current.find(
        (tab) => tab.id === canvasDocTabId,
      );
      if (existing) {
        if (existing.title !== nextTitle) {
          setDocTabs((prev) =>
            prev.map((tab) =>
              tab.id === canvasDocTabId ? { ...tab, title: nextTitle } : tab,
            ),
          );
        }
        setActiveDocTabId(canvasDocTabId);
        return;
      }

      setDocTabs((prev) => [
        ...prev,
        {
          id: canvasDocTabId,
          title: nextTitle,
          chatSessionId: customEvent.detail?.chatSessionId,
          isMcpCanvas: true,
        },
      ]);
      setActiveDocTabId(canvasDocTabId);
    };

    const handleOpenPlaygroundShellTab = (e: Event) => {
      const customEvent = e as CustomEvent<{
        tabId?: string;
        metadata?: PlaygroundTabMetadata;
      }>;
      const metadata = customEvent.detail?.metadata;
      const routerName = metadata?.routerName;
      if (!metadata || !routerName) return;

      const tabId = customEvent.detail?.tabId ?? `${routerName}-${Date.now()}`;
      const existingTab = docTabsRef.current.find((tab) => {
        const tabMeta = getTabMetadata(tab);
        return tabMeta?.routerName === routerName;
      });
      if (existingTab) {
        setActiveDocTabId(existingTab.id);
        return;
      }

      setDocTabs((prev) => [
        ...prev,
        docTabWithMetadata(
          { id: tabId, title: shellTabTitle(routerName) },
          metadata,
        ),
      ]);
      setActiveDocTabId(tabId);
    };

    const handleOpenAgents = (e: Event) => {
      const customEvent = e as CustomEvent<{ tabId: string }>;
      const tabId = customEvent.detail.tabId;
      const existingTab = docTabsRef.current.find((tab) => tab.isAgents);
      if (existingTab) {
        setActiveDocTabId(existingTab.id);
        return;
      }
      setDocTabs((prev) => [
        ...prev,
        createShellDocTab(tabId, "agents"),
      ]);
      setActiveDocTabId(tabId);
    };

    window.addEventListener("open-marketplace", handleOpenMarketplace);
    window.addEventListener("open-collections", handleOpenCollections);
    window.addEventListener("open-projects", handleOpenProjects);
    window.addEventListener("open-worklist", handleWorklist);
    window.addEventListener("open-favorites", handleOpenFavorites);
    window.addEventListener("open-dashboard", handleOpenDashboard);
    window.addEventListener("open-legacy-dashboard", handleOpenLegacyDashboard);
    const unregisterMicroFrontendTabs = registerMicroFrontendTabListeners({
      docTabsRef,
      setDocTabs,
      setActiveDocTabId,
    });

    window.addEventListener("open-ams-dashboard", handleOpenAmsDashboard);
    window.addEventListener("open-chat-tab", handleOpenChatTab);
    window.addEventListener("open-playground-shell-tab", handleOpenPlaygroundShellTab);
    window.addEventListener("open-canvas-mcp-tab", handleOpenCanvasMcpTab);
    window.addEventListener("open-agents", handleOpenAgents);
    return () => {
      window.removeEventListener("open-marketplace", handleOpenMarketplace);
      window.removeEventListener("open-collections", handleOpenCollections);
      window.removeEventListener("open-projects", handleOpenProjects);
      window.removeEventListener("open-worklist", handleWorklist);
      window.removeEventListener("open-favorites", handleOpenFavorites);
      window.removeEventListener("open-dashboard", handleOpenDashboard);
      window.removeEventListener(
        "open-legacy-dashboard",
        handleOpenLegacyDashboard,
      );
      unregisterMicroFrontendTabs();
      window.removeEventListener("open-ams-dashboard", handleOpenAmsDashboard);
      window.removeEventListener("open-chat-tab", handleOpenChatTab);
      window.removeEventListener(
        "open-playground-shell-tab",
        handleOpenPlaygroundShellTab,
      );
      window.removeEventListener("open-canvas-mcp-tab", handleOpenCanvasMcpTab);
      window.removeEventListener("open-agents", handleOpenAgents);
    };
  }, [
    getConversationTitle,
    onSelectChatTab,
    openAmsDashboardTab,
    sharedTemplatePreview,
  ]);

  const activeTab = docTabs.find((tab) => tab.id === activeDocTabId);
  const activeJourneyHeaderTitle = (() => {
    if (isSharedTemplatePreviewTab && sharedTemplatePreview?.templateName) {
      return sharedTemplatePreview.templateName;
    }
    if (isTemplatePreview && templateName) return templateName;
    const draftJourneyTitle = journeyDocument?.journey_title?.trim();
    if (draftJourneyTitle) return draftJourneyTitle;

    const currentTitle = activeTab?.title?.trim();
    if (!currentTitle) return "Your Journey Plan";
    if (currentTitle.toLowerCase() === "new tab") return "Your Journey Plan";
    return currentTitle;
  })();
  useEffect(() => {
    const isAmsAskAiContext =
      activeTab?.isAmsDashboard === true && isAmsAskAiTabActive;
    // A tab is a journey tab (shows the chat right-panel) if:
    //   a) it has a real chatSessionId and is not a special UI tab, OR
    //   b) it is a pending/draft chat tab (no chatSessionId yet) from the
    //      canvas + button, sidebar, or route bootstrap.
    const isPendingDraftTab = isDraftDocTab(activeTab);
    const isJourneyTab =
      (!!activeTab?.chatSessionId &&
        activeTab?.isAmsDashboard !== true &&
        activeTab?.isAgentCreation !== true) ||
      isPendingDraftTab ||
      isAmsAskAiContext;
    const isAgentCreation = activeTab?.isAgentCreation === true;
    onActiveTabChange?.(isJourneyTab, isAgentCreation);
  }, [activeDocTabId, docTabs, isAmsAskAiTabActive, onActiveTabChange]);

  useEffect(() => {
    if (activeTab?.isAmsDashboard !== true) {
      setIsAmsAskAiTabActive(false);
    }
  }, [activeTab?.id, activeTab?.isAmsDashboard]);

  const isMarketplaceActive = activeTab?.isMarketplace === true;
  const isCollectionsActive = activeTab?.isCollections === true;
  const isProjectsActive = activeTab?.isProjects === true;
  const isWorklistActive = activeTab?.isWorklist === true;
  const isFavoritesActive = activeTab?.isFavorites === true;
  const isDashboardActive = activeTab?.isDashboard === true;
  const isUserDashboardActive = activeTab?.isUserDashboard === true;
  const activeMicroFrontendId = activeTab?.microFrontendId;
  const isAmsDashboardActive = activeTab?.isAmsDashboard === true;
  const isAgentCreationActive = activeTab?.isAgentCreation === true;
  const isAgentsActive = activeTab?.isAgents === true;

  return (
    <>
      <main
        className={`app-canvas ${isFullscreen ? "app-canvas--fullscreen" : ""}`}
      >
        {/* Top bar: Chrome-style doc tabs + new tab, then actions */}
        <div className="app-canvas__topbar">
          <div className="app-canvas__topbar-left">
            <div className="app-canvas__tab-bar">
              <div
                className="app-canvas__doc-tabs"
                role="tablist"
                aria-label="Document tabs"
              >
                {docTabs.map((tab) => {
                  const tabConversationTitle = tab.chatSessionId
                    ? getConversationTitle(tab.chatSessionId)
                    : null;
                  const conversationTitle =
                    tabConversationTitle != null && tabConversationTitle !== ""
                      ? tabConversationTitle
                      : null;
                  const tabDisplayTitle =
                    tab.isAmsDashboard === true ||
                    tab.isDashboard === true ||
                    tab.isUserDashboard === true ||
                    tab.microFrontendId != null
                      ? tab.title
                      : (conversationTitle ?? tab.title);
                  return (
                    <div
                      key={tab.id}
                      role="tab"
                      aria-selected={activeDocTabId === tab.id}
                      aria-label={`Document: ${tabDisplayTitle}`}
                      tabIndex={0}
                      className={`app-canvas__doc-tab app-canvas__doc-tab--selectable ${activeDocTabId === tab.id ? "app-canvas__doc-tab--active" : ""}`}
                      onClick={() => handleSelectDocTab(tab.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelectDocTab(tab.id);
                        }
                      }}
                    >
                      <span className="app-canvas__doc-tab-title">
                        {tabDisplayTitle}
                      </span>
                      <span
                        className="app-canvas__doc-tab-hover-tooltip app-uniform-tooltip app-uniform-tooltip--nowrap"
                        aria-hidden
                      >
                        {tabDisplayTitle}
                      </span>
                      {/* {docTabs.length > 1 && tab.id !== 'default' && ( */}
                      <button
                        type="button"
                        className="app-canvas__doc-tab-close"
                        aria-label={`Close ${tabDisplayTitle}`}
                        onClick={(e) => handleCloseDocTab(e, tab.id)}
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        <MdClose aria-hidden />
                      </button>
                      {/* )} */}
                    </div>
                  );
                })}
              </div>
              <AppTooltip content="New tab">
                <button
                  type="button"
                  className="app-canvas__doc-tab-new"
                  aria-label="New tab"
                  onPointerDown={() => onRequestNewChatTabStart?.()}
                  onClick={() => handleNewDocTab()}
                >
                  <MdAdd aria-hidden />
                </button>
              </AppTooltip>
            </div>
          </div>
          {/* Local folder explorer button — commented out intentionally
          <div className="app-canvas__topbar-right flex items-center gap-spacing-8 pr-spacing-16">
            <button
              type="button"
              className="app-canvas__doc-tab-new"
              aria-label="Open local Monaco explorer"
              title="Open local folder explorer"
              onClick={openLocalMonacoExplorer}
            >
              <MdFolderOpen aria-hidden />
            </button>
          </div>
          */}
        </div>

        {/* Main content area */}
        <div className="app-canvas__content">
          {isMarketplaceActive ? (
            <div
              className="w-full overflow-hidden"
              style={{
                height:
                  "calc(var(--viewport-height, 100vh) - var(--size-header-height))",
              }}
            >
              <AgentMarketplacePanel
                onBack={handleCloseMarketplaceTab}
                embedded={true}
                showHeader={false}
                headerVariant="compact"
              />
            </div>
          ) : isCollectionsActive ? (
            <div
              className="w-full overflow-hidden"
              style={{
                height:
                  "calc(var(--viewport-height, 100vh) - var(--size-header-height))",
              }}
            >
              <Collections />
            </div>
          ) : isProjectsActive ? (
            <div
              className="w-full overflow-hidden"
              style={{
                height:
                  "calc(var(--viewport-height, 100vh) - var(--size-header-height))",
              }}
            >
              <ProjectsPage />
            </div>
          ) : isWorklistActive ? (
            <div
              className="w-full overflow-hidden"
              style={{
                height:
                  "calc(var(--viewport-height, 100vh) - var(--size-header-height))",
              }}
            >
              <Worklist />
            </div>
          ) : isFavoritesActive ? (
            <div
              className="w-full overflow-hidden"
              style={{
                height:
                  "calc(var(--viewport-height, 100vh) - var(--size-header-height))",
              }}
            >
              <FavoritesPage />
            </div>
          ) : isDashboardActive ? (
            <div
              className="w-full overflow-hidden bg-bg-default"
              style={{
                height:
                  "calc(var(--viewport-height, 100vh) - var(--size-header-height))",
              }}
            >
              <DashboardGallery isCanvasEmbedded />
            </div>
          ) : isUserDashboardActive ? (
            <div
              className="w-full overflow-hidden bg-bg-default px-[var(--spacing-xl)]"
              style={{
                height:
                  "calc(var(--viewport-height, 100vh) - var(--size-header-height))",
              }}
            >
              <MarketplaceDashboard />
            </div>
          ) : activeMicroFrontendId ? (
            <div
              className="w-full overflow-hidden bg-bg-default"
              style={{
                height:
                  "calc(var(--viewport-height, 100vh) - var(--size-header-height))",
              }}
            >
              <MicroFrontendHost appId={activeMicroFrontendId} />
            </div>
          ) : isAmsDashboardActive ? (
            <div
              className="w-full overflow-hidden bg-bg-default px-[var(--spacing-xl)]"
              style={{
                height:
                  "calc(var(--viewport-height, 100vh) - var(--size-header-height))",
              }}
            >
              <AmsIncidentDashboard
                key={activeTab?.id}
                initialChatSessionId={activeTab?.amsInitialChatSessionId}
                forceAskAiTab={activeTab?.amsForceAskAi}
                disableDashboardTab={activeTab?.amsDisableDashboardTab}
                onActiveTabChange={handleAmsDashboardActiveTabChange}
                onSelectChatSession={handleAmsIncidentChatSessionChange}
              />
            </div>
          ) : isAgentsActive ? (
            <div
              className="w-full overflow-hidden"
              style={{
                height:
                  "calc(var(--viewport-height, 100vh) - var(--size-header-height))",
              }}
            >
              <AgentsPage />
            </div>
          ) : isAgentCreationActive ? (
            <div
              className="w-full overflow-hidden"
              style={{
                height:
                  "calc(var(--viewport-height, 100vh) - var(--size-header-height))",
              }}
            >
              {agentCreationLoading ? (
                <div className="flex items-center justify-center h-full py-24 text-text-secondary text-sm">
                  Loading agent…
                </div>
              ) : agentCreationError ? (
                <div className="flex flex-col items-center justify-center h-full py-24 gap-3">
                  <p className="text-red-500 text-sm">{agentCreationError}</p>
                </div>
              ) : (
                <CreateAgentPage
                  key={agentCreationKey}
                  initialAgent={agentCreationInitial}
                  onClose={() => {
                    const tabId = activeTab?.id;
                    if (tabId) {
                      handleCloseDocTab(
                        { stopPropagation: () => {} } as React.MouseEvent,
                        tabId,
                      );
                    }
                  }}
                  onPublish={() => {}}
                />
              )}
            </div>
          ) : (
            <>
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
                        {(askModeItems.length > 0 ||
                          activeSelectedAgent === "Ask") && (
                          <div
                            className={
                              askModeItems.length > 0
                                ? "app-canvas__ask-mode-panel"
                                : undefined
                            }
                          >
                            <AskModeToolbar
                              isCopied={askModeCopied}
                              isProjectLinked={Boolean(
                                effectiveProjectId ?? sessionProjectId,
                              )}
                              isAskMode={
                                isAskModeSession ||
                                activeSelectedAgent === "Ask"
                              }
                              onShare={
                                templateId
                                  ? undefined
                                  : () => setIsShareSessionDialogOpen(true)
                              }
                              isShareDisabled={activeStreams > 0}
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
                            {askModeItems.length > 0 && (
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
                            )}
                          </div>
                        )}
                        {isPendingBindingActiveTab ? (
                          <div className="flex min-h-0 flex-1">
                            <JourneyFlowEmptyState />
                          </div>
                        ) : isSharedTemplatePreviewTab &&
                          sharedTemplatePreview?.document ? (
                          <HierarchicalJourneyFlowView
                            key={activeDocTabId}
                            document={sharedTemplatePreview.document}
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
                            isReadOnly={effectiveIsReadOnly}
                            isCollabChat={isCollabChat}
                            journeyRunStarted={journeyRunStarted}
                            deliverablesHost={deliverablesHost}
                            chatSessionId={activeChatSessionId}
                            projectId={sessionProjectId}
                            onShowNotificationToast={setJourneySaveToast}
                            isTemplatePreview={
                              Boolean(sharedTemplatePreview) ||
                              isTemplatePreview
                            }
                            templateStatus={
                              sharedTemplatePreview ? "Published" : templateStatus
                            }
                            currTemplateId={
                              sharedTemplatePreview?.templateId ?? templateId
                            }
                            isTemplateOpened={
                              sharedTemplatePreview
                                ? "template-noedit"
                                : isTemplateOpened
                            }
                            onViewComments={onViewComments}
                          />
                        ) : isCanvasWorkspace ? (
                          <CanvasWorkspaceView />
                        ) : worklistTemplateDocument && (!isVersionViewModeForHierarchicalLoad || activeVersionIdForHierarchicalLoad === sessionJourneyActiveVersionId) ? (
                          <HierarchicalJourneyFlowView
                            key={`${activeDocTabId}:worklist-review`}
                            document={worklistTemplateDocument}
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
                            isReadOnly
                            isCollabChat={isCollabChat}
                            journeyRunStarted={journeyRunStarted}
                            deliverablesHost={deliverablesHost}
                            chatSessionId={activeChatSessionId}
                            projectId={sessionProjectId}
                            onShowNotificationToast={setJourneySaveToast}
                            isTemplatePreview={isTemplatePreview}
                            templateStatus={templateStatus}
                            currTemplateId={templateId}
                            isTemplateOpened={isTemplateOpened}
                            onViewComments={onViewComments}
                          />
                        ) : hierarchicalDocument ? (
                          <HierarchicalJourneyFlowView
                            key={`${activeDocTabId}:${isVersionViewModeForHierarchicalLoad ? (activeVersionIdForHierarchicalLoad ?? "none") : liveDraftEpoch}`}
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
                            isReadOnly={effectiveIsReadOnly || isVersionViewModeForHierarchicalLoad}
                            isCollabChat={isCollabChat}
                            journeyRunStarted={journeyRunStarted}
                            deliverablesHost={deliverablesHost}
                            chatSessionId={activeChatSessionId}
                            projectId={sessionProjectId}
                            onShowNotificationToast={setJourneySaveToast}
                            isTemplatePreview={isTemplatePreview}
                            templateStatus={templateStatus}
                            currTemplateId={templateId}
                            isTemplateOpened={isTemplateOpened}
                            onViewComments={onViewComments}
                            onShareSession={
                              templateId
                                ? undefined
                                : () => setIsShareSessionDialogOpen(true)
                            }
                            isShareDisabled={activeStreams > 0}
                          />
                        ) : isHierarchicalLoading ? (
                          <div className="flex min-h-0 flex-1">
                            <JourneyFlowEmptyState />
                          </div>
                        ) : isAskModeSession ? (
                          <div className="flex min-h-0 flex-1">
                            <JourneyFlowEmptyState />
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
                                    onCancel={handleProjectCancel}
                                    existingProjectId={resolvedProjectId}
                                    initialTab={projectConfigInitialTab}
                                    initialTabVersion={
                                      projectConfigInitialTabVersion
                                    }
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
                                    isReadOnly={effectiveIsReadOnly || isVersionViewModeForHierarchicalLoad}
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
                        {/* Shared-template previews intentionally have no chat-backed
                            journeyDocument, but may still open read-only step details. */}
                        {(journeyDocument !== null || isSharedTemplatePreviewTab) && (
                          <>
                            {/* Preview mode: only content panel (no step configuration) */}
                            {contentPanelOnly && !journeyRunStarted && (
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
                            {!isSharedTemplatePreviewTab && Object.keys(mountedStepConfigByChatId).map(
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
                                        isTemplateReadOnly={
                                          effectiveIsReadOnly ||
                                          isVersionViewModeForHierarchicalLoad ||
                                          (isTemplateOpened === "template-noedit" &&
                                            templateStatus !== "Published")
                                        }
                                        isTemplateProjectRestricted={
                                          Boolean(templateId) ||
                                          Boolean(sharedTemplatePreview)
                                        }
                                      />
                                    </div>
                                  </div>
                                );
                              },
                            )}
                            {isSharedTemplatePreviewTab &&
                              !contentPanelOnly &&
                              !showProjectConfiguration &&
                              sharedTemplateStepConfig?.stepId && (
                                <div
                                  className="relative w-full shrink-0 z-10 bg-[var(--color-bg-default)] border-t border-[var(--color-border-default)] flex flex-col"
                                  style={{
                                    height: `calc(var(--os-vh, 1vh) * ${bottomPanelHeightVh})`,
                                    minHeight: `calc(var(--os-vh, 1vh) * ${BOTTOM_PANEL_HEIGHT_MIN_VH})`,
                                    maxHeight: `calc(var(--os-vh, 1vh) * ${BOTTOM_PANEL_HEIGHT_MAX_VH})`,
                                  }}
                                >
                                  <div
                                    role="separator"
                                    aria-label="Resize step details panel"
                                    tabIndex={0}
                                    onPointerDown={handleBottomPanelDrag}
                                    className="absolute left-0 right-0 top-0 h-3 cursor-ns-resize flex items-center justify-center z-20 touch-none before:content-[''] before:absolute before:left-1/2 before:top-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:w-12 before:h-1 before:rounded-full before:bg-[var(--color-border-default)]"
                                  />
                                  <div className="flex flex-col flex-1 min-h-0 pt-3">
                                    <StepsList
                                      key={`shared-template:${sharedTemplateStepConfig.stepId}:${sharedTemplateStepConfig.selectionToken ?? "no-token"}`}
                                      collapsed={false}
                                      selectedStepId={sharedTemplateStepConfig.stepId}
                                      selectionToken={
                                        sharedTemplateStepConfig.selectionToken ?? null
                                      }
                                      stepFallback={
                                        (sharedTemplateStepConfig.step as StrategyFlowPanelStep) ??
                                        null
                                      }
                                      isTemplateReadOnly
                                      isTemplateProjectRestricted
                                      onClose={() => {
                                        setSharedTemplateStepConfig(null);
                                        setContentProps(undefined);
                                      }}
                                    />
                                  </div>
                                </div>
                              )}
                          </>
                        )}
                      </div>
                      {activeTab?.isMcpCanvas === true && (
                        <CanvasMcpPanel chatSessionId={activeChatSessionId} />
                      )}
                    </div>
                  )}
                  {!journeyRunStarted && viewTab === "preview" && (
                    <div
                      className="app-canvas__preview"
                      style={{ display: "flex" }}
                    >
                      <Preview
                        document={journeyDocument}
                        journeyId={publishedJourneyId}
                      />
                    </div>
                  )}
                  {/* Full-screen markdown preview — single owner when canvas overlay mode */}
                  {deliverablesHost === "canvas-overlay" && (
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
                        contentTitle={
                          activeTab?.title?.trim() &&
                          activeTab.title.toLowerCase() !== "new tab"
                            ? activeTab.title
                            : sessionTitle?.trim() || "Construct"
                        }
                        onShareLink={() => {
                          _handleShare();
                          setAskModeCopyToast({
                            title: "Link copied",
                            message:
                              "A shareable link was copied to your clipboard.",
                            variant: "success",
                          });
                        }}
                        onOpenPublishedCode={openPublishedCodeInPreviewPanel}
                        onClose={() => setPreviewPanelForActiveChat(false)}
                      />
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </main>
      <ShareSessionDialog
        chatId={activeChatSessionId}
        isOpen={isShareSessionDialogOpen}
        loadRecipients={loadShareRecipients}
        ownerName={currentUser?.name}
        ownerEmail={currentUser?.email}
        projectName={
          shareProjectContext &&
          shareProjectContext.projectId === effectiveProjectId
            ? shareProjectContext.projectName
            : null
        }
        onClose={() => setIsShareSessionDialogOpen(false)}
        onComplete={(recipientCount) => {
          window.dispatchEvent(new Event("canvas-shared-session-created"));
          setJourneySaveToast({
            title: "Session shared",
            message: `Shared successfully with ${recipientCount} recipient${recipientCount === 1 ? "" : "s"}.`,
            variant: "success",
          });
        }}
      />
      {showProjectSavedToast && (
        <Toast
          title="Project saved successfully!"
          variant="success"
          projectName={sessionTitle}
          onClose={() => setShowProjectSavedToast(false)}
        />
      )}
      {askModeCopyToast && (
        <Toast
          title={askModeCopyToast.title}
          message={askModeCopyToast.message}
          variant={askModeCopyToast.variant}
          onClose={() => setAskModeCopyToast(null)}
        />
      )}
      {showVersionLabelPrompt && (
        <VersionLabelDialog
          onConfirm={handleConfirmVersionSave}
          onCancel={() => setShowVersionLabelPrompt(false)}
        />
      )}
      {journeySaveToast && (
        <Toast
          title={journeySaveToast.title}
          message={journeySaveToast.message}
          variant={journeySaveToast.variant}
          onClose={() => setJourneySaveToast(null)}
        />
      )}
    </>
  );
};

export default Canvas;