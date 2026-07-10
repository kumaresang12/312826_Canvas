/**
 * Canonical playground tab metadata model.
 * @see docs/playground-tabs-e2e-flow.txt §25
 */

export type PlaygroundRouterName =
  | 'overview-dashboard'
  | 'worklist'
  | 'em'
  | 'ams'
  | 'marketplace'
  | 'projects'
  | 'collections'
  | 'favorites'
  | 'agents';

export type PlaygroundChatMode = 'ask' | 'agent';

export type PlaygroundEntryScenario =
  | 'recent-chat'
  | 'home-submit'
  | 'new-tab'
  | 'collab-chat'
  | 'journey-only'
  | 'sidebar-shell'
  | 'ams-remediate'
  | 'notification'
  | 'prompt-library';

/** Per-tab metadata: journey/chat tabs vs embedded shell views. */
export interface PlaygroundTabMetadata {
  /** false = journey/chat canvas; true = embedded shell (dashboard, worklist, …) */
  routerRendering: boolean;
  /** Chat session id (c-id). Required for chat tabs; optional for AMS shell. */
  chatId?: string;
  /** Journey id (j-id). From session, stream, or journey-only entry. */
  journeyId?: string;
  /** Default true; false only for canvas-only entries. */
  chatPanel: boolean;
  /** Set when routerRendering === true */
  routerName?: PlaygroundRouterName;
  chatMode?: PlaygroundChatMode;
  entryScenario?: PlaygroundEntryScenario;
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
  /** Home bootstrap */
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
  routerName: PlaygroundRouterName;
  chatPanel?: boolean;
  chatId?: string;
  entryScenario?: PlaygroundEntryScenario;
  /** AMS remediate bootstrap */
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
