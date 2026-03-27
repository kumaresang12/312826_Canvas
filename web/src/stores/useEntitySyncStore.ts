import { create } from 'zustand';

export interface ProjectUpdatePayload {
  projectId: string;
  project_name: string;
  previous_project_name?: string;
  kind: 'renamed' | 'deleted' | 'updated';
}

interface EntitySyncStore {
  projectSyncVersion: number;
  chatSyncVersion: number;
  lastProjectUpdate: ProjectUpdatePayload | null;
  markProjectUpdated: (payload: ProjectUpdatePayload) => void;
  bumpChatSync: () => void;
}

export const useEntitySyncStore = create<EntitySyncStore>((set) => ({
  projectSyncVersion: 0,
  chatSyncVersion: 0,
  lastProjectUpdate: null,
  markProjectUpdated: (payload) =>
    set((state) => ({
      projectSyncVersion: state.projectSyncVersion + 1,
      lastProjectUpdate: payload,
    })),
  bumpChatSync: () =>
    set((state) => ({
      chatSyncVersion: state.chatSyncVersion + 1,
    })),
}));
