/**
 * Canonical playground tab metadata model.
 * @see docs/tab-architecture.md
 */

/** Embedded product pages that open inside the playground tab bar. */
export type PlaygroundShellRouterName =
  | 'overview-dashboard'
  | 'ams'
  | 'favorites'
  | 'agents'
  | 'em';

/** Standalone pages that navigate to /home/* — not tab-bar embeds. */
export type PlaygroundStandaloneRouterName =
  | 'marketplace'
  | 'collections'
  | 'projects'
  | 'worklist';

export type PlaygroundRouterName =
  | PlaygroundShellRouterName
  | PlaygroundStandaloneRouterName;

export type PlaygroundChatMode = 'ask' | 'agent';

export type PlaygroundEntryScenario =
  | 'draft-tab'
  | 'first-visit-auto-chat'
  | 'recent-chat'
  | 'project-nested-chat'
  | 'collab-chat'
  | 'home-submit'
  | 'project-creation'
  | 'notification-deeplink'
  | 'ams-chat'
  | 'ams-remediate'
  | 'prompt-library'
  | 'journey-only'
  | 'sidebar-shell'
  | 'agent-creation'
  | 'mcp-canvas'
  | 'legacy-dashboard';

/** Known canonical metadata keys (optional on each tab — only set when they have a value). */
export const PLAYGROUND_TAB_METADATA_KEYS = [
  'routerRendering',
  'chatId',
  'journeyId',
  'projectId',
  'chatPanel',
  'routerName',
  'chatMode',
  'entryScenario',
] as const;

export type PlaygroundTabMetadataKey =
  (typeof PLAYGROUND_TAB_METADATA_KEYS)[number];

/**
 * Per-tab metadata — fully dynamic sparse object.
 * Only keys with defined values are present; `undefined` attributes are omitted.
 */
export interface PlaygroundTabMetadata {
  routerRendering?: boolean;
  chatId?: string;
  journeyId?: string;
  projectId?: string;
  chatPanel?: boolean;
  routerName?: PlaygroundRouterName;
  chatMode?: PlaygroundChatMode;
  entryScenario?: PlaygroundEntryScenario;
  [key: string]: boolean | string | undefined;
}

export type PlaygroundChatEntry = {
  kind: 'chat';
  chatId?: string;
  journeyId?: string;
  journeyIds?: string[];
  chatPanel?: boolean;
  chatMode?: PlaygroundChatMode;
  entryScenario?: PlaygroundEntryScenario;
  conversationTitle?: string;
  projectId?: string;
  chatType?: string;
  initialMessage?: string;
  initialFiles?: File[];
  combinedUserMessage?: boolean;
  chatInitiator?: 'home' | 'new-tab' | 'journey-page';
  model?: string;
  askMode?: boolean;
  projectName?: string;
};

export type PlaygroundJourneyOnlyEntry = {
  kind: 'journey-only';
  journeyId: string;
  chatPanel?: false;
  entryScenario?: PlaygroundEntryScenario;
  chatInitiator?: 'journey-page';
};

export type PlaygroundShellEntry = {
  kind: 'shell';
  routerName: PlaygroundShellRouterName;
  chatPanel?: boolean;
  chatId?: string;
  entryScenario?: PlaygroundEntryScenario;
  openAmsRemediateChat?: boolean;
  amsChatSessionId?: string;
  conversationTitle?: string;
};

export type PlaygroundEntry =
  | PlaygroundChatEntry
  | PlaygroundJourneyOnlyEntry
  | PlaygroundShellEntry;

/** Minimal DocTab shape for metadata helpers (avoids Canvas import cycle). */
export interface DocTabLike {
  id: string;
  title: string;
  chatSessionId?: string;
  journeyId?: string;
  projectId?: string;
  metadata?: PlaygroundTabMetadata;
  isMcpCanvas?: boolean;
  isMarketplace?: boolean;
  isWorklist?: boolean;
  isCollections?: boolean;
  isProjects?: boolean;
  isFavorites?: boolean;
  isDashboard?: boolean;
  isAmsDashboard?: boolean;
  isUserDashboard?: boolean;
  isAgentCreation?: boolean;
  isAgents?: boolean;
  microFrontendId?: string;
}

export const PLAYGROUND_SHELL_ROUTER_NAMES: PlaygroundShellRouterName[] = [
  'overview-dashboard',
  'ams',
  'favorites',
  'agents',
  'em',
];

export const PLAYGROUND_STANDALONE_ROUTER_NAMES: PlaygroundStandaloneRouterName[] =
  ['marketplace', 'collections', 'projects', 'worklist'];

export function isPlaygroundShellRouterName(
  routerName: PlaygroundRouterName,
): routerName is PlaygroundShellRouterName {
  return (PLAYGROUND_SHELL_ROUTER_NAMES as string[]).includes(routerName);
}
