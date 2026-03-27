import { create } from 'zustand';

type FavoritesItem = {
  entity_type: string;
  project_id?: string | null;
  chat_session_id?: string | null;
  is_favorite: boolean;
};

type FavoritesStore = {
  favoritedProjectIds: Set<string>;
  favoritedChatSessionIds: Set<string>;
  version: number;
  hydrate: (items: FavoritesItem[]) => void;
  toggle: (entityType: 'project' | 'chat_session', id: string, flag: boolean) => void;
};

export const useFavoritesStore = create<FavoritesStore>((set) => ({
  favoritedProjectIds: new Set(),
  favoritedChatSessionIds: new Set(),
  version: 0,
  hydrate: (items) => {
    const projects = new Set<string>();
    const chats = new Set<string>();
    for (const item of items) {
      if (!item.is_favorite) continue;
      if (item.entity_type === 'project' && item.project_id) projects.add(item.project_id);
      if (item.entity_type === 'chat_session' && item.chat_session_id)
        chats.add(item.chat_session_id);
    }
    set((s) => ({
      favoritedProjectIds: projects,
      favoritedChatSessionIds: chats,
      version: s.version + 1,
    }));
  },
  toggle: (entityType, id, flag) => {
    set((state) => {
      if (entityType === 'project') {
        const next = new Set(state.favoritedProjectIds);
        if (flag) next.add(id); else next.delete(id);
        return { favoritedProjectIds: next, version: state.version + 1 };
      }
      const next = new Set(state.favoritedChatSessionIds);
      if (flag) next.add(id); else next.delete(id);
      return { favoritedChatSessionIds: next, version: state.version + 1 };
    });
  },
}));
