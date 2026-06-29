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
    }),
    {
      name: "canvas-session",
      storage: createJSONStorage(() => sessionStorage),
    },
  ),
);

/** Extract chat session IDs from persistedTabs in order */
export const getChatIdsFromPersistedTabs = (tabs: string[]): string[] =>
  tabs.filter((e) => e.startsWith('chat:')).map((e) => e.slice(5));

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
