import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Persisted canvas session identifiers so they survive refresh.
 * Sync journeyId/chatId here when the session is known (e.g. from useSession)
 * so after reload they can be read and used to restore or deep-link.
 */
export interface CanvasSessionStore {
  journeyId: string | null;
  chatId: string | null;
  setJourneyId: (id: string | null) => void;
  setChatId: (id: string | null) => void;
  setSessionIds: (opts: { journeyId?: string | null; chatId?: string | null }) => void;
}

export const useCanvasSessionStore = create<CanvasSessionStore>()(
  persist(
    (set) => ({
      journeyId: null,
      chatId: null,
      setJourneyId: (id) => set({ journeyId: id }),
      setChatId: (id) => set({ chatId: id }),
      setSessionIds: (opts) =>
        set((s) => ({
          journeyId: opts.journeyId !== undefined ? opts.journeyId : s.journeyId,
          chatId: opts.chatId !== undefined ? opts.chatId : s.chatId,
        })),
    }),
    { name: 'canvas-session', storage: createJSONStorage(() => sessionStorage) }
  )
);
