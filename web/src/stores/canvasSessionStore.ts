import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { UserItem, WorklistAssigneeItem } from "../api/session-api";

/**
 * Persisted canvas session identifiers (project, chat session, journey).
 * Synced from useSession when session is set so the app can read current
 * projectId, chatSessionId, journeyId from Zustand and they survive refresh.
 */
export interface CanvasSessionStore {
  projectId: string | null;
  projectName: string | null;
  chatId: string | null;
  journeyId: string | null;
  /** The draft_id of the currently loaded journey draft. */
  draftId: string | null;
  /** Journey IDs linked to the current chat (e.g. from GET chat-session), ordered by recency */
  journeyIds: string[];
  /** Cached /v1/users response — loaded once per session */
  cachedUsers: UserItem[];
  /** Cached /v1/worklist/assignee responses keyed by step_id */
  cachedAssignees: Record<string, WorklistAssigneeItem[]>;
  selfUserId: string | null;
  /** Per-project team members keyed by project_id */
  projectTeamMembers: Record<
    string,
    { user_id: string; name?: string; email?: string }[]
  >;
  setJourneyId: (id: string | null) => void;
  setDraftId: (id: string | null) => void;
  setChatId: (id: string | null) => void;
  setProjectId: (id: string | null) => void;
  setProjectName: (name: string | null) => void;
  setJourneyIds: (ids: string[]) => void;
  setCachedUsers: (users: UserItem[]) => void;
  setSelfUserId: (id: string | null) => void;
  setCachedAssignees: (
    stepId: string,
    assignees: WorklistAssigneeItem[],
  ) => void;
  setProjectTeamMembers: (
    projectId: string,
    members: {
      user_id: string;
      role?: string;
      name?: string;
      email?: string;
    }[],
  ) => void;
  /** Set all session identifiers at once (e.g. after resume/init from useSession) */
  setSessionIds: (opts: {
    projectId?: string | null;
    projectName?: string | null;
    chatId?: string | null;
    journeyId?: string | null;
    journeyIds?: string[];
  }) => void;
  /**
   * Ordered list of all open tabs — preserves tab order across refresh.
   * Each entry is either "chat:{sessionId}" or "ui:{kind}" (e.g. "ui:marketplace").
   */
  persistedTabs: string[];
  addPersistedTab: (entry: string) => void;
  removePersistedTab: (entry: string) => void;
  setPersistedTabs: (entries: string[]) => void;
  clearPersistedTabs: () => void;
  /** Clear all session identifiers (e.g. when starting new chat or navigating away) */
  clearSession: () => void;
  /** Persisted UI state for the Activity Log (per-session) */
  activityLogState: {
    searchQuery: string;
    selectedFilters: string[];
    selectedUsers: string[];
    dateRange: { startDate: string | null; endDate: string | null };
    sortDirection: 'asc' | 'desc';
    expandedCategories: string[];
  };
  setActivityLogState: (state: Partial<{
    searchQuery: string;
    selectedFilters: string[];
    selectedUsers: string[];
    dateRange: { startDate: string | null; endDate: string | null };
    sortDirection: 'asc' | 'desc';
    expandedCategories: string[];
  }>) => void;
  /** Reset activity log UI state to defaults */
  resetActivityLogState: () => void;
  /** One-shot flag: open Deliverables tab when this chatId becomes active (set by notification CTA). */
  pendingDeliverablesChatId: string | null;
  setPendingDeliverablesChatId: (id: string | null) => void;
  /** Step to pre-select in Deliverables when the pending flag fires. */
  pendingDeliverablesStepId: string | null;
  setPendingDeliverablesStepId: (id: string | null) => void;
}

const DEFAULT_ACTIVITY_LOG_STATE: CanvasSessionStore['activityLogState'] = {
  searchQuery: '',
  selectedFilters: ['General', 'Context', 'Team Members', 'Chat Sessions', 'Policies'],
  selectedUsers: [],
  dateRange: { startDate: null, endDate: null },
  sortDirection: 'desc',
  expandedCategories: ['General', 'Context', 'Team Members', 'Chat Sessions', 'Policies'],
};
export const useCanvasSessionStore = create<CanvasSessionStore>()(
  persist(
    (set) => ({
      projectId: null,
      projectName: null,
      projectTeamMembers: {},
      chatId: null,
      journeyId: null,
      draftId: null,
      journeyIds: [],
      cachedUsers: [],
      cachedAssignees: {},
      selfUserId: null,
      persistedTabs: [],
      addPersistedTab: (entry: string) =>
        set((s) => ({
          persistedTabs: s.persistedTabs.includes(entry)
            ? s.persistedTabs
            : [...s.persistedTabs, entry],
        })),
      removePersistedTab: (entry: string) =>
        set((s) => ({
          persistedTabs: s.persistedTabs.filter((x) => x !== entry),
        })),
      setPersistedTabs: (entries: string[]) => set({ persistedTabs: entries }),
      clearPersistedTabs: () => set({ persistedTabs: [] }),
      setJourneyId: (id) => set({ journeyId: id }),
      setDraftId: (id) => set({ draftId: id }),
      setChatId: (id) => set({ chatId: id }),
      setProjectId: (id) => set({ projectId: id }),
      setProjectName: (name) => set({ projectName: name }),
      setJourneyIds: (ids) => set({ journeyIds: ids ?? [] }),
      setCachedUsers: (users) => set({ cachedUsers: users }),
      setSelfUserId: (id) => set({ selfUserId: id }),
      setCachedAssignees: (stepId, assignees) =>
        set((s) => ({
          cachedAssignees: { ...s.cachedAssignees, [stepId]: assignees },
        })),
      setProjectTeamMembers: (projectId, members) =>
        // ignore null/undefined projectId; avoid writing identical value
        set((s) => {
          if (projectId === null || projectId === undefined)
            return { projectTeamMembers: s.projectTeamMembers };
          const existing = s.projectTeamMembers?.[projectId];
          try {
            if (
              existing &&
              JSON.stringify(existing) === JSON.stringify(members)
            ) {
              return { projectTeamMembers: s.projectTeamMembers };
            }
          } catch (_err) {
            // fallback to unconditional write
          }
          return {
            projectTeamMembers: {
              ...s.projectTeamMembers,
              [projectId]: members,
            },
          };
        }),
      setSessionIds: (opts) =>
        set((s) => ({
          projectId:
            opts.projectId !== undefined ? opts.projectId : s.projectId,
          projectName:
            opts.projectName !== undefined ? opts.projectName : s.projectName,
          chatId: opts.chatId !== undefined ? opts.chatId : s.chatId,
          journeyId:
            opts.journeyId !== undefined ? opts.journeyId : s.journeyId,
          journeyIds:
            opts.journeyIds !== undefined ? opts.journeyIds : s.journeyIds,
        })),
      clearSession: () =>
        set({
          projectId: null,
          projectName: null,
          chatId: null,
          journeyId: null,
          draftId: null,
          journeyIds: [],
          cachedUsers: [],
          cachedAssignees: {},
          selfUserId: null,
        }),
        activityLogState: DEFAULT_ACTIVITY_LOG_STATE,
        setActivityLogState: (partial) =>
          set((s) => ({
            activityLogState: {
              ...s.activityLogState,
              ...(partial as Partial<CanvasSessionStore['activityLogState']>),
            },
          })),
        resetActivityLogState: () => set({ activityLogState: DEFAULT_ACTIVITY_LOG_STATE }),
        pendingDeliverablesChatId: null,
        setPendingDeliverablesChatId: (id) => set({ pendingDeliverablesChatId: id }),
        pendingDeliverablesStepId: null,
        setPendingDeliverablesStepId: (id) => set({ pendingDeliverablesStepId: id }),
    }),
    {
      name: "canvas-session",
      storage: createJSONStorage(() => sessionStorage),
    },
  ),
);

/** Extract chat session IDs from persistedTabs in order (chat + AMS tabs). */
export const getChatIdsFromPersistedTabs = (tabs: string[]): string[] =>
  tabs.flatMap((e) => {
    if (e.startsWith('chat:')) return [e.slice(5)];
    if (e.startsWith('ams:')) return [e.slice(4)];
    return [];
  });

/** Remove one-shot shell navigation intents so they do not replay on tab switches. */
export function stripPlaygroundShellIntents(
  state: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const next = { ...(state ?? {}) };
  delete next.openDashboard;
  delete next.openAgentCreation;
  delete next.openAmsDashboard;
  delete next.openAmsRemediateChat;
  delete next.amsChatSessionId;
  return next;
}

export function clearPlaygroundShellIntentGlobals(): void {
  (
    window as Window & {
      __openDashboardIntent?: boolean;
    }
  ).__openDashboardIntent = false;
}

/** Extract UI tab kinds from persistedTabs in order */
export const getUiKindsFromPersistedTabs = (tabs: string[]): string[] =>
  tabs.filter((e) => e.startsWith('ui:')).map((e) => e.slice(3));

export const CANVAS_ACTIVE_CHAT_TAB_KEY = 'canvas-active-chat-tab';
export const CANVAS_PROJECT_CONFIG_KEY = 'canvas-project-config';

/** Canonical doc-tab id for a playground chat session (must match Canvas tab creation). */
export const chatTabIdForSession = (chatSessionId: string): string =>
  `chat-${chatSessionId}`;

/** True only for a real browser reload (F5), not SPA navigations. */
export function isBrowserPageReload(): boolean {
  if (typeof performance === 'undefined') return false;
  const nav = performance.getEntriesByType('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined;
  if (nav?.type === 'reload') return true;
  const legacy = (performance as Performance & { navigation?: { type?: number } })
    .navigation;
  return legacy?.type === 1;
}

/**
 * Keep tab persistence on entry when F5 is detected OR when sessionStorage still
 * holds a valid tab snapshot (covers dev/construct-ui reload edge cases).
 */
export function shouldRestoreTabPersistence(): boolean {
  if (isBrowserPageReload()) return true;
  const stored = readPersistedTabsFromStorage();
  if (stored.length === 0) return false;
  const activeKey = readPersistedActiveTabKey();
  if (!activeKey) return false;
  if (activeKey.startsWith('ui:')) {
    return stored.some((e) => e === activeKey);
  }
  if (activeKey.startsWith('ams:')) {
    return stored.some((e) => e === activeKey);
  }
  return getChatIdsFromPersistedTabs(stored).includes(activeKey);
}

/** Clear tab-bar persistence so SPA navigation does not resurrect stale tabs. */
export function clearCanvasTabPersistence(): void {
  useCanvasSessionStore.getState().clearPersistedTabs();
  try {
    sessionStorage.removeItem(CANVAS_ACTIVE_CHAT_TAB_KEY);
    sessionStorage.removeItem(CANVAS_PROJECT_CONFIG_KEY);
  } catch {
    // ignore quota / private-mode errors
  }
}

/** Read persistedTabs directly from sessionStorage (Zustand rehydration may lag). */
export function readPersistedTabsFromStorage(): string[] {
  try {
    const raw = sessionStorage.getItem('canvas-session');
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { state?: { persistedTabs?: string[] } };
    return parsed?.state?.persistedTabs ?? [];
  } catch {
    return [];
  }
}

export function readPersistedActiveTabKey(): string | null {
  try {
    return sessionStorage.getItem(CANVAS_ACTIVE_CHAT_TAB_KEY);
  } catch {
    return null;
  }
}

/**
 * Read saved project-config panel state when tab persistence should apply (F5 or
 * valid sessionStorage snapshot). Uses sessionStorage directly so Zustand rehydration
 * lag cannot skip restore or allow stale SPA resurrection.
 */
export function readPersistedProjectConfig(): {
  chatId: string;
  mode: string;
} | null {
  if (!shouldRestoreTabPersistence()) return null;
  try {
    const raw = sessionStorage.getItem(CANVAS_PROJECT_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { chatId?: string; mode?: string };
    const chatId = parsed?.chatId?.trim();
    if (!chatId) return null;
    const stored = readPersistedTabsFromStorage();
    if (!getChatIdsFromPersistedTabs(stored).includes(chatId)) return null;
    return { chatId, mode: parsed.mode ?? 'save' };
  } catch {
    return null;
  }
}

export function readConversationTitlesFromStorage(): Record<string, string> {
  try {
    const raw = sessionStorage.getItem('canvas-conversation-titles');
    if (!raw) return {};
    const parsed = JSON.parse(raw) as {
      state?: { titleByChatId?: Record<string, string> };
    };
    return parsed?.state?.titleByChatId ?? {};
  } catch {
    return {};
  }
}

/** Chat id to bootstrap JourneyPage / Canvas on F5 — before any async create. */
export function getBootstrapChatIdFromPersistence(): string | null {
  if (!shouldRestoreTabPersistence()) return null;
  const activeKey = readPersistedActiveTabKey();
  if (activeKey?.startsWith('ams:')) return activeKey.slice(4);
  if (activeKey && !activeKey.startsWith('ui:')) return activeKey;
  const ids = getChatIdsFromPersistedTabs(readPersistedTabsFromStorage());
  return ids[0] ?? null;
}

export function isDashboardOnlyReload(): boolean {
  if (!shouldRestoreTabPersistence()) return false;
  const activeKey = readPersistedActiveTabKey();
  return (
    activeKey === 'ui:dashboard' &&
    readPersistedTabsFromStorage().some((e) => e === 'ui:dashboard')
  );
}

/** Restored doc-tab shape (Canvas maps to its full DocTab type). */
export type RestoredPlaygroundTab = {
  id: string;
  title: string;
  chatSessionId?: string;
  journeyId?: string;
  projectId?: string;
  isMarketplace?: boolean;
  isCollections?: boolean;
  isProjects?: boolean;
  isWorklist?: boolean;
  isFavorites?: boolean;
  isAgents?: boolean;
  isDashboard?: boolean;
  isAmsDashboard?: boolean;
  amsInitialChatSessionId?: string;
  amsForceAskAi?: boolean;
};

const UI_TAB_SPECS: Record<string, Omit<RestoredPlaygroundTab, 'id'>> = {
  marketplace: { title: 'Marketplace', isMarketplace: true },
  collections: { title: 'Collections', isCollections: true },
  projects: { title: 'Projects', isProjects: true },
  worklist: { title: 'Worklist', isWorklist: true },
  favorites: { title: 'Favorites', isFavorites: true },
  agents: { title: 'Agents', isAgents: true },
  dashboard: { title: 'Dashboard', isDashboard: true },
};

export function journeyTabIdForJourney(journeyId: string): string {
  return `journey-${journeyId}`;
}

function isJourneyOnlyPersistedTab(tab: {
  journeyId?: string;
  chatSessionId?: string;
  isMarketplace?: boolean;
  isCollections?: boolean;
  isProjects?: boolean;
  isWorklist?: boolean;
  isFavorites?: boolean;
  isAgents?: boolean;
  isDashboard?: boolean;
  isUserDashboard?: boolean;
  isAmsDashboard?: boolean;
  isAgentCreation?: boolean;
  isMcpCanvas?: boolean;
  microFrontendId?: string;
}): boolean {
  return Boolean(
    tab.journeyId &&
      !tab.chatSessionId &&
      !tab.isMarketplace &&
      !tab.isCollections &&
      !tab.isProjects &&
      !tab.isWorklist &&
      !tab.isFavorites &&
      !tab.isAgents &&
      !tab.isDashboard &&
      !tab.isUserDashboard &&
      !tab.isAmsDashboard &&
      !tab.isAgentCreation &&
      !tab.isMcpCanvas &&
      !tab.microFrontendId,
  );
}

function buildTabsFromEntries(
  stored: string[],
  options: {
    activeChatSessionId?: string;
    defaultTitle?: string;
    titleByChatId?: Record<string, string>;
  },
): RestoredPlaygroundTab[] {
  const {
    activeChatSessionId,
    defaultTitle = 'New tab',
    titleByChatId = {},
  } = options;
  const tabs: RestoredPlaygroundTab[] = [];
  const seenChatIds = new Set<string>();
  const seenKinds = new Set<string>();

  for (const entry of stored) {
    if (entry.startsWith('chat:')) {
      const id = entry.slice(5);
      if (!id || seenChatIds.has(id)) continue;
      seenChatIds.add(id);
      const title = titleByChatId[id]?.trim();
      tabs.push({
        id: chatTabIdForSession(id),
        title: title || defaultTitle,
        chatSessionId: id,
      });
    } else if (entry.startsWith('ams:')) {
      const id = entry.slice(4);
      if (!id || seenChatIds.has(id)) continue;
      seenChatIds.add(id);
      const title = titleByChatId[id]?.trim();
      tabs.push({
        id: `ams-dashboard-${id}`,
        title: title ? `AMS - ${title}` : 'AMS Dashboard',
        isAmsDashboard: true,
        chatSessionId: id,
        amsInitialChatSessionId: id,
        amsForceAskAi: true,
      });
    } else if (entry.startsWith('journey:')) {
      const journeyId = entry.slice(8).trim();
      if (!journeyId) continue;
      tabs.push({
        id: journeyTabIdForJourney(journeyId),
        title: 'Journey',
        journeyId,
      });
    } else if (entry.startsWith('ui:')) {
      const kind = entry.slice(3);
      const spec = UI_TAB_SPECS[kind];
      if (!kind || seenKinds.has(kind) || !spec) continue;
      seenKinds.add(kind);
      tabs.push({ id: `restored-${kind}`, ...spec });
    }
  }

  if (
    activeChatSessionId &&
    !seenChatIds.has(activeChatSessionId) &&
    tabs.length > 0
  ) {
    const title = titleByChatId[activeChatSessionId]?.trim();
    tabs.unshift({
      id: chatTabIdForSession(activeChatSessionId),
      title: title || defaultTitle,
      chatSessionId: activeChatSessionId,
    });
  }

  return tabs;
}

function resolveActiveTabId(
  savedActive: string | null,
  tabs: RestoredPlaygroundTab[],
): string {
  if (!savedActive) return tabs[0]?.id ?? 'default';
  if (savedActive.startsWith('ui:')) {
    const restoredId = `restored-${savedActive.slice(3)}`;
    if (tabs.some((t) => t.id === restoredId)) return restoredId;
    return tabs[0]?.id ?? 'default';
  }
  if (savedActive.startsWith('ams:')) {
    const amsTabId = `ams-dashboard-${savedActive.slice(4)}`;
    if (tabs.some((t) => t.id === amsTabId)) return amsTabId;
    return tabs[0]?.id ?? 'default';
  }
  if (savedActive.startsWith('journey:')) {
    const journeyId = savedActive.slice(8).trim();
    const journeyTabId = journeyTabIdForJourney(journeyId);
    if (tabs.some((t) => t.id === journeyTabId)) return journeyTabId;
    return tabs[0]?.id ?? 'default';
  }
  const chatTabId = chatTabIdForSession(savedActive);
  if (tabs.some((t) => t.id === chatTabId)) return chatTabId;
  return tabs[0]?.id ?? 'default';
}

/**
 * Synchronous F5 tab snapshot — call once in Canvas useState initializer.
 * Returns null when persistence should not be applied (SPA entry, empty snapshot).
 */
export function restorePlaygroundTabsFromStorage(options: {
  activeChatSessionId?: string;
  defaultTitle?: string;
} = {}): { tabs: RestoredPlaygroundTab[]; activeTabId: string } | null {
  if (!shouldRestoreTabPersistence()) return null;

  const stored = readPersistedTabsFromStorage();
  if (stored.length === 0) return null;

  const savedActive = readPersistedActiveTabKey();
  const dashboardOnly =
    savedActive === 'ui:dashboard' &&
    stored.some((e) => e === 'ui:dashboard');
  const chatId =
    options.activeChatSessionId ?? getBootstrapChatIdFromPersistence() ?? undefined;
  const hasJourneyTabs = stored.some((entry) => entry.startsWith('journey:'));

  if (!chatId && !dashboardOnly && !hasJourneyTabs) return null;

  const tabs = buildTabsFromEntries(stored, {
    activeChatSessionId: chatId,
    defaultTitle: options.defaultTitle,
    titleByChatId: readConversationTitlesFromStorage(),
  });
  if (tabs.length === 0) return null;

  return {
    tabs,
    activeTabId: resolveActiveTabId(savedActive, tabs),
  };
}

/** Map a live doc tab to a persistedTabs entry (null = transient / not stored). */
export function toPersistedTabEntry(tab: {
  chatSessionId?: string;
  journeyId?: string;
  isMcpCanvas?: boolean;
  isAgentCreation?: boolean;
  isAmsDashboard?: boolean;
  isDashboard?: boolean;
  isUserDashboard?: boolean;
  microFrontendId?: string;
  isMarketplace?: boolean;
  isCollections?: boolean;
  isProjects?: boolean;
  isWorklist?: boolean;
  isFavorites?: boolean;
  isAgents?: boolean;
}): string | null {
  if (tab.isAmsDashboard && tab.chatSessionId) {
    return `ams:${tab.chatSessionId}`;
  }
  if (isJourneyOnlyPersistedTab(tab)) {
    return `journey:${tab.journeyId}`;
  }
  if (
    tab.chatSessionId &&
    !tab.isMcpCanvas &&
    !tab.isAgentCreation &&
    !tab.isAmsDashboard &&
    !tab.isDashboard &&
    !tab.isUserDashboard &&
    !tab.microFrontendId
  ) {
    return `chat:${tab.chatSessionId}`;
  }
  if (tab.isMarketplace) return 'ui:marketplace';
  if (tab.isCollections) return 'ui:collections';
  if (tab.isProjects) return 'ui:projects';
  if (tab.isWorklist) return 'ui:worklist';
  if (tab.isFavorites) return 'ui:favorites';
  if (tab.isAgents) return 'ui:agents';
  if (tab.isDashboard) return 'ui:dashboard';
  return null;
}

/** Active-tab key for sessionStorage (chat id or ui:kind). Null = transient tab. */
export function toPersistedActiveTabKey(tab: {
  chatSessionId?: string;
  journeyId?: string;
  isMcpCanvas?: boolean;
  isAgentCreation?: boolean;
  isAmsDashboard?: boolean;
  isDashboard?: boolean;
  isUserDashboard?: boolean;
  microFrontendId?: string;
  isMarketplace?: boolean;
  isCollections?: boolean;
  isProjects?: boolean;
  isWorklist?: boolean;
  isFavorites?: boolean;
  isAgents?: boolean;
}): string | null {
  if (tab.isAmsDashboard && tab.chatSessionId) {
    return `ams:${tab.chatSessionId}`;
  }
  if (isJourneyOnlyPersistedTab(tab)) {
    return `journey:${tab.journeyId}`;
  }
  if (
    tab.chatSessionId &&
    !tab.isMcpCanvas &&
    !tab.isAgentCreation &&
    !tab.isAmsDashboard &&
    !tab.isDashboard &&
    !tab.isUserDashboard &&
    !tab.microFrontendId
  ) {
    return tab.chatSessionId;
  }
  if (tab.isMarketplace) return 'ui:marketplace';
  if (tab.isCollections) return 'ui:collections';
  if (tab.isProjects) return 'ui:projects';
  if (tab.isWorklist) return 'ui:worklist';
  if (tab.isFavorites) return 'ui:favorites';
  if (tab.isAgents) return 'ui:agents';
  if (tab.isDashboard) return 'ui:dashboard';
  return null;
}
