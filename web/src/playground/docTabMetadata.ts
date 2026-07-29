import type {
  DocTabLike,
  PlaygroundRouterName,
  PlaygroundTabMetadata,
  PlaygroundTabMetadataKey,
} from './playgroundTabTypes';

const ROUTER_SHELL_FLAGS: Record<
  PlaygroundRouterName,
  Partial<DocTabLike>
> = {
  'overview-dashboard': { isDashboard: true },
  worklist: { isWorklist: true },
  em: { microFrontendId: 'enterprise-memory-admin' as DocTabLike['microFrontendId'] },
  ams: { isAmsDashboard: true },
  marketplace: { microFrontendId: 'marketplace-ui' as DocTabLike['microFrontendId'] },
  projects: { isProjects: true },
  collections: { isCollections: true },
  favorites: { isFavorites: true },
  agents: { isAgents: true },
};

/**
 * Build a sparse metadata object — only defined values are kept.
 * `undefined` keys are omitted; extra dynamic keys are preserved.
 */
export function normalizeTabMetadata(
  input?: Partial<PlaygroundTabMetadata> | null,
): PlaygroundTabMetadata {
  if (!input) return {};

  const result: PlaygroundTabMetadata = {};
  for (const key of Object.keys(input)) {
    const value = input[key];
    if (value !== undefined) {
      result[key] = value;
    }
  }

  return result;
}

function routerNameFromLegacyTab(tab: DocTabLike): PlaygroundRouterName | undefined {
  if (tab.isDashboard) return 'overview-dashboard';
  if (tab.isWorklist) return 'worklist';
  if (tab.isAmsDashboard) return 'ams';
  if (tab.isMarketplace || tab.microFrontendId === 'marketplace-ui') return 'marketplace';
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
  if (tab.metadata) return normalizeTabMetadata(tab.metadata);

  const routerName = routerNameFromLegacyTab(tab);
  if (routerName) {
    return normalizeTabMetadata({
      routerRendering: true,
      routerName,
      chatPanel: true,
      chatId: tab.chatSessionId,
      journeyId: tab.journeyId,
      projectId: tab.projectId,
    });
  }

  if (tab.chatSessionId || tab.journeyId || tab.projectId) {
    const journeyOnly =
      Boolean(tab.journeyId) &&
      !tab.chatSessionId &&
      !tab.isAgentCreation &&
      !tab.isMcpCanvas;
    return normalizeTabMetadata({
      routerRendering: false,
      chatId: tab.chatSessionId,
      journeyId: tab.journeyId,
      projectId: tab.projectId,
      chatPanel: journeyOnly ? false : true,
      entryScenario: journeyOnly ? 'journey-only' : undefined,
    });
  }

  if (isDraftLikeTab(tab)) {
    return normalizeTabMetadata({
      routerRendering: false,
      chatPanel: true,
      projectId: tab.projectId,
      entryScenario: 'draft-tab',
    });
  }

  return null;
}

function isDraftLikeTab(tab: DocTabLike): boolean {
  return (
    !tab.chatSessionId &&
    !tab.journeyId &&
    !tab.isMcpCanvas &&
    !tab.isAgentCreation &&
    !isLegacyUiShellTab(tab) &&
    tab.microFrontendId == null
  );
}

export function isRouterRenderingTab(tab: DocTabLike | undefined): boolean {
  const meta = getTabMetadata(tab);
  return meta?.routerRendering === true;
}

export function isJourneyChatTab(tab: DocTabLike | undefined): boolean {
  const meta = getTabMetadata(tab);
  return (
    meta != null &&
    meta.routerRendering !== true &&
    meta.chatPanel !== false
  );
}

export function isJourneyOnlyDocTab(tab: DocTabLike | undefined): boolean {
  const meta = getTabMetadata(tab);
  return (
    meta != null &&
    meta.routerRendering !== true &&
    meta.chatPanel === false &&
    Boolean(meta.journeyId)
  );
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
  metadata: Partial<PlaygroundTabMetadata>,
): T {
  const normalized = normalizeTabMetadata(metadata);
  let tab = { ...base, metadata: normalized } as T;

  if (normalized.chatId) {
    (tab as DocTabLike).chatSessionId = normalized.chatId;
  }
  if (normalized.journeyId) {
    (tab as DocTabLike).journeyId = normalized.journeyId;
  }
  if (normalized.projectId) {
    (tab as DocTabLike).projectId = normalized.projectId;
  }

  if (normalized.routerRendering === true && normalized.routerName) {
    tab = applyRouterFlags(tab as DocTabLike, normalized.routerName) as T;
    if (normalized.routerName === 'ams' && normalized.chatId) {
      (tab as DocTabLike).chatSessionId = normalized.chatId;
      (tab as DocTabLike).isAmsDashboard = true;
    }
  }

  return tab;
}

/** Ensure restored or legacy tabs carry canonical metadata. */
export function enrichDocTabWithMetadata<T extends DocTabLike>(tab: T): T {
  const metadata = getTabMetadata(tab);
  if (!metadata) return tab;
  if (tab.metadata) return { ...tab, metadata: normalizeTabMetadata(tab.metadata) };
  return docTabWithMetadata(tab, metadata);
}

export function buildChatTabMetadata(
  input: Partial<PlaygroundTabMetadata> = {},
): PlaygroundTabMetadata {
  return normalizeTabMetadata({
    routerRendering: false,
    ...input,
    chatPanel: input.chatPanel ?? true,
  });
}

export function buildDraftTabMetadata(
  projectId?: string,
): PlaygroundTabMetadata {
  return normalizeTabMetadata({
    routerRendering: false,
    chatPanel: true,
    projectId,
    entryScenario: 'draft-tab',
  });
}

export function buildJourneyOnlyTabMetadata(
  journeyId: string,
  entryScenario: PlaygroundTabMetadata['entryScenario'] = 'journey-only',
): PlaygroundTabMetadata {
  return normalizeTabMetadata({
    routerRendering: false,
    journeyId,
    chatPanel: false,
    entryScenario,
  });
}

export function buildShellTabMetadata(
  routerName: PlaygroundRouterName,
  input: Partial<PlaygroundTabMetadata> = {},
): PlaygroundTabMetadata {
  return normalizeTabMetadata({
    routerRendering: true,
    routerName,
    ...input,
    chatPanel: input.chatPanel ?? true,
    entryScenario: input.entryScenario ?? 'sidebar-shell',
  });
}

export { isLegacyUiShellTab, routerNameFromLegacyTab };
export type { PlaygroundTabMetadataKey };
