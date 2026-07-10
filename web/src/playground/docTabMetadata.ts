import type {
  DocTabLike,
  PlaygroundRouterName,
  PlaygroundTabMetadata,
} from './playgroundTabTypes';

const ROUTER_SHELL_FLAGS: Record<
  PlaygroundRouterName,
  Partial<DocTabLike>
> = {
  'overview-dashboard': { isDashboard: true },
  worklist: { isWorklist: true },
  em: { microFrontendId: 'enterprise-memory-admin' as DocTabLike['microFrontendId'] },
  ams: { isAmsDashboard: true },
  marketplace: { isMarketplace: true },
  projects: { isProjects: true },
  collections: { isCollections: true },
  favorites: { isFavorites: true },
  agents: { isAgents: true },
};

function routerNameFromLegacyTab(tab: DocTabLike): PlaygroundRouterName | undefined {
  if (tab.isDashboard) return 'overview-dashboard';
  if (tab.isWorklist) return 'worklist';
  if (tab.isAmsDashboard) return 'ams';
  if (tab.isMarketplace) return 'marketplace';
  if (tab.isProjects) return 'projects';
  if (tab.isCollections) return 'collections';
  if (tab.isFavorites) return 'favorites';
  if (tab.isAgents) return 'agents';
  if (tab.microFrontendId === 'enterprise-memory-admin') return 'em';
  return undefined;
}

function isLegacyUiShellTab(tab: DocTabLike): boolean {
  return routerNameFromLegacyTab(tab) != null;
}

/** Derive metadata from explicit field or legacy DocTab flags. */
export function getTabMetadata(tab: DocTabLike | undefined): PlaygroundTabMetadata | null {
  if (!tab) return null;
  if (tab.metadata) return tab.metadata;

  const routerName = routerNameFromLegacyTab(tab);
  if (routerName) {
    return {
      routerRendering: true,
      routerName,
      chatPanel: true,
      chatId: tab.chatSessionId,
      journeyId: tab.journeyId,
    };
  }

  if (tab.chatSessionId || tab.journeyId) {
    const journeyOnly =
      Boolean(tab.journeyId) &&
      !tab.chatSessionId &&
      !tab.isAgentCreation &&
      !tab.isMcpCanvas;
    return {
      routerRendering: false,
      chatId: tab.chatSessionId,
      journeyId: tab.journeyId,
      chatPanel: !journeyOnly,
    };
  }

  return null;
}

export function isRouterRenderingTab(tab: DocTabLike | undefined): boolean {
  const meta = getTabMetadata(tab);
  return meta?.routerRendering === true;
}

export function isJourneyChatTab(tab: DocTabLike | undefined): boolean {
  const meta = getTabMetadata(tab);
  return meta != null && !meta.routerRendering;
}

function applyRouterFlags(
  tab: DocTabLike,
  routerName: PlaygroundRouterName,
): DocTabLike {
  const flags = ROUTER_SHELL_FLAGS[routerName] ?? {};
  return {
    ...tab,
    isDashboard: false,
    isWorklist: false,
    isCollections: false,
    isProjects: false,
    isFavorites: false,
    isMarketplace: false,
    isAgents: false,
    isAmsDashboard: false,
    isUserDashboard: false,
    microFrontendId: undefined,
    ...flags,
  };
}

/** Attach metadata and sync legacy DocTab fields for backward compatibility. */
export function docTabWithMetadata<T extends DocTabLike>(
  base: T,
  metadata: PlaygroundTabMetadata,
): T {
  let tab = { ...base, metadata: { ...metadata } } as T;

  if (metadata.chatId) {
    (tab as DocTabLike).chatSessionId = metadata.chatId;
  }
  if (metadata.journeyId) {
    (tab as DocTabLike).journeyId = metadata.journeyId;
  }

  if (metadata.routerRendering && metadata.routerName) {
    tab = applyRouterFlags(tab as DocTabLike, metadata.routerName) as T;
    if (metadata.routerName === 'ams' && metadata.chatId) {
      (tab as DocTabLike).chatSessionId = metadata.chatId;
      (tab as DocTabLike).isAmsDashboard = true;
    }
  }

  return tab;
}

export function buildChatTabMetadata(
  input: {
    chatId?: string;
    journeyId?: string;
    chatPanel?: boolean;
    chatMode?: PlaygroundTabMetadata['chatMode'];
    entryScenario?: PlaygroundTabMetadata['entryScenario'];
  },
): PlaygroundTabMetadata {
  return {
    routerRendering: false,
    chatId: input.chatId,
    journeyId: input.journeyId,
    chatPanel: input.chatPanel !== false,
    chatMode: input.chatMode,
    entryScenario: input.entryScenario,
  };
}

export function buildJourneyOnlyTabMetadata(
  journeyId: string,
  entryScenario: PlaygroundTabMetadata['entryScenario'] = 'journey-only',
): PlaygroundTabMetadata {
  return {
    routerRendering: false,
    journeyId,
    chatPanel: false,
    entryScenario,
  };
}

export function buildShellTabMetadata(
  routerName: PlaygroundRouterName,
  input?: {
    chatPanel?: boolean;
    chatId?: string;
    entryScenario?: PlaygroundTabMetadata['entryScenario'];
  },
): PlaygroundTabMetadata {
  return {
    routerRendering: true,
    routerName,
    chatPanel: input?.chatPanel !== false,
    chatId: input?.chatId,
    entryScenario: input?.entryScenario ?? 'sidebar-shell',
  };
}

export { isLegacyUiShellTab, routerNameFromLegacyTab };
