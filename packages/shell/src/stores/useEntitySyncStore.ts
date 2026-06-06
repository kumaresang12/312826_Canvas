import { create } from 'zustand';

export interface ProjectUpdatePayload {
  projectId: string;
  project_name: string;
  previous_project_name?: string;
  kind: 'renamed' | 'archived' | 'updated' | 'deleted';
}

export interface ChatUpdatePayload {
  chatId: string;
  title: string;
  previous_title?: string;
  projectId?: string | null;
  kind: 'renamed' | 'deleted' | 'updated';
}

interface EntitySyncStore {
  projectSyncVersion: number;
  chatSyncVersion: number;
  lastProjectUpdate: ProjectUpdatePayload | null;
  lastChatUpdate: ChatUpdatePayload | null;
  markProjectUpdated: (payload: ProjectUpdatePayload) => void;
  markChatUpdated: (payload: ChatUpdatePayload) => void;
  bumpChatSync: () => void;
}

export const useEntitySyncStore = create<EntitySyncStore>((set) => ({
  projectSyncVersion: 0,
  chatSyncVersion: 0,
  lastProjectUpdate: null,
  lastChatUpdate: null,
  markProjectUpdated: (payload) =>
    set((state) => ({
      projectSyncVersion: state.projectSyncVersion + 1,
      lastProjectUpdate: payload,
    })),
  markChatUpdated: (payload) =>
    set((state) => ({
      chatSyncVersion: state.chatSyncVersion + 1,
      lastChatUpdate: payload,
    })),
  bumpChatSync: () =>
    set((state) => ({
      chatSyncVersion: state.chatSyncVersion + 1,
    })),
}));
