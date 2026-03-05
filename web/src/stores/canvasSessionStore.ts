import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Persisted canvas session identifiers (project, chat session, journey).
 * Synced from useSession when session is set so the app can read current
 * projectId, chatSessionId, journeyId from Zustand and they survive refresh.
 */
export interface CanvasSessionStore {
  projectId: string | null;
  chatId: string | null;
  journeyId: string | null;
  /** Journey IDs linked to the current chat (e.g. from GET chat-session), ordered by recency */
  journeyIds: string[];
  setJourneyId: (id: string | null) => void;
  setChatId: (id: string | null) => void;
  setProjectId: (id: string | null) => void;
  setJourneyIds: (ids: string[]) => void;
  /** Set all session identifiers at once (e.g. after resume/init from useSession) */
  setSessionIds: (opts: {
    projectId?: string | null;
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
      chatId: null,
      journeyId: null,
      journeyIds: [],
      setJourneyId: (id) => set({ journeyId: id }),
      setChatId: (id) => set({ chatId: id }),
      setProjectId: (id) => set({ projectId: id }),
      setJourneyIds: (ids) => set({ journeyIds: ids ?? [] }),
      setSessionIds: (opts) =>
        set((s) => ({
          projectId: opts.projectId !== undefined ? opts.projectId : s.projectId,
          chatId: opts.chatId !== undefined ? opts.chatId : s.chatId,
          journeyId: opts.journeyId !== undefined ? opts.journeyId : s.journeyId,
          journeyIds: opts.journeyIds !== undefined ? opts.journeyIds : s.journeyIds,
        })),
      clearSession: () =>
        set({ projectId: null, chatId: null, journeyId: null, journeyIds: [] }),
    }),
    { name: 'canvas-session', storage: createJSONStorage(() => sessionStorage) }
  )
);
