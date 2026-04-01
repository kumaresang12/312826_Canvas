import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { UserItem, WorklistAssigneeItem } from '../api/session-api';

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
  /** Journey IDs linked to the current chat (e.g. from GET chat-session), ordered by recency */
  journeyIds: string[];
  /** Cached /v1/users response — loaded once per session */
  cachedUsers: UserItem[];
  /** Cached /v1/worklist/assignee responses keyed by step_id */
  cachedAssignees: Record<string, WorklistAssigneeItem[]>;
  /** Backend user_id of the currently logged-in user (from /project/ API team_members) */
  selfUserId: string | null;
  setJourneyId: (id: string | null) => void;
  setChatId: (id: string | null) => void;
  setProjectId: (id: string | null) => void;
  setProjectName: (name: string | null) => void;
  setJourneyIds: (ids: string[]) => void;
  setCachedUsers: (users: UserItem[]) => void;
  setCachedAssignees: (stepId: string, assignees: WorklistAssigneeItem[]) => void;
  setSelfUserId: (id: string | null) => void;
  /** Set all session identifiers at once (e.g. after resume/init from useSession) */
  setSessionIds: (opts: {
    projectId?: string | null;
    projectName?: string | null;
    chatId?: string | null;
    journeyId?: string | null;
    journeyIds?: string[];
  }) => void;
  /** Clear all session identifiers (e.g. when starting new chat or navigating away) */
  clearSession: () => void;
}

export const useCanvasSessionStore = create<CanvasSessionStore>()(
  persist(
    (set) => ({
      projectId: null,
      projectName: null,
      chatId: null,
      journeyId: null,
      journeyIds: [],
      cachedUsers: [],
      cachedAssignees: {},
      selfUserId: null,
      setJourneyId: (id) => set({ journeyId: id }),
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
      setSessionIds: (opts) =>
        set((s) => ({
          projectId: opts.projectId !== undefined ? opts.projectId : s.projectId,
          projectName: opts.projectName !== undefined ? opts.projectName : s.projectName,
          chatId: opts.chatId !== undefined ? opts.chatId : s.chatId,
          journeyId: opts.journeyId !== undefined ? opts.journeyId : s.journeyId,
          journeyIds: opts.journeyIds !== undefined ? opts.journeyIds : s.journeyIds,
        })),
      clearSession: () =>
        set({ projectId: null, projectName: null, chatId: null, journeyId: null, journeyIds: [], cachedUsers: [], cachedAssignees: {}, selfUserId: null }),
    }),
    { name: 'canvas-session', storage: createJSONStorage(() => sessionStorage) }
  )
);
