import type { PublishedCodeSource } from '../../api/session-api';
import type { MicroFrontendId } from '../../micro-frontends/registry';
import type { ImageItem } from '../../mcp/components/McpImageRenderer';
import type { VideoItem } from '../../mcp/components/McpVideoRenderer';

export interface PublishedCodeLaunchRequest {
  source: PublishedCodeSource;
  folderPath?: string;
  repoId?: string;
  ref?: string;
  /** step_id for backend PAT resolution (GitHub reverse-engineering repos) */
  stepId?: string;
  phaseTitle: string;
  stepTitle: string;
}

export interface CanvasProps {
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
  onRequestNewChatTab?: () => void;
  onSelectChatTab?: (chatSessionId: string) => void;
  onCloseChatTab?: (chatSessionId: string) => void;
  /** Journey status from session API (journey_started, journey_completed, etc.) */
  journeyStatus?: string;
  /** Called whenever the active canvas tab changes — true when it is a journey tab, false for marketplace/projects/etc. */
  onActiveTabChange?: (isJourneyTab: boolean, isAgentCreation: boolean) => void;
}

export type DocTab = {
  id: string;
  title: string;
  chatSessionId?: string;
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
};

export type ViewTab = 'journey-canvas' | 'preview';

export type AskModeItem =
  | { kind: 'markdown'; content: string }
  | { kind: 'videos'; items: VideoItem[] }
  | { kind: 'images'; items: ImageItem[] };

export type CanvasToastState = {
  title: string;
  message?: string;
  variant: 'success' | 'error' | 'info' | 'warning';
};
