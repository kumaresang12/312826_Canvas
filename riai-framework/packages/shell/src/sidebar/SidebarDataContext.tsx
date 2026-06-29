import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AuthContext, type ChatEntry, type FavoriteEntry, type ProjectEntry, type SidebarConfig } from '@riai/canvas-contracts';

export interface SidebarLoadingState {
  chats: boolean;
  projects: boolean;
  archived: boolean;
  favorites: boolean;
}

export interface SidebarErrorState {
  chats: string | null;
  projects: string | null;
  archived: string | null;
  favorites: string | null;
}

export interface SidebarRefreshFns {
  chats: () => Promise<void>;
  projects: () => Promise<void>;
  archived: () => Promise<void>;
  favorites: () => Promise<void>;
}

export interface SidebarDataContextValue {
  config: SidebarConfig | null;
  allChats: ChatEntry[];
  projects: ProjectEntry[];
  archivedProjects: ProjectEntry[];
  favorites: FavoriteEntry[];
  loading: SidebarLoadingState;
  errors: SidebarErrorState;
  refresh: SidebarRefreshFns;
}

const EMPTY_REFRESH: SidebarRefreshFns = {
  chats: async () => {},
  projects: async () => {},
  archived: async () => {},
  favorites: async () => {},
};

const DEFAULT_CONTEXT: SidebarDataContextValue = {
  config: null,
  allChats: [],
  projects: [],
  archivedProjects: [],
  favorites: [],
  loading: { chats: false, projects: false, archived: false, favorites: false },
  errors: { chats: null, projects: null, archived: null, favorites: null },
  refresh: EMPTY_REFRESH,
};

export const SidebarDataContext = createContext<SidebarDataContextValue>(DEFAULT_CONTEXT);

export function useSidebarContext(): SidebarDataContextValue {
  return useContext(SidebarDataContext);
}

export const SidebarDataProvider: React.FC<{
  config?: SidebarConfig;
  children: ReactNode;
}> = ({ config, children }) => {
  const authCtx = useContext(AuthContext);
  const user = authCtx?.user ?? null;
  const adapter = config?.adapter ?? null;

  const [allChats, setAllChats] = useState<ChatEntry[]>([]);
  const [projects, setProjects] = useState<ProjectEntry[]>([]);
  const [archivedProjects, setArchivedProjects] = useState<ProjectEntry[]>([]);
  const [favorites, setFavorites] = useState<FavoriteEntry[]>([]);

  const [loadingChats, setLoadingChats] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [loadingArchived, setLoadingArchived] = useState(false);
  const [loadingFavorites, setLoadingFavorites] = useState(false);

  const [errorChats, setErrorChats] = useState<string | null>(null);
  const [errorProjects, setErrorProjects] = useState<string | null>(null);
  const [errorArchived, setErrorArchived] = useState<string | null>(null);
  const [errorFavorites, setErrorFavorites] = useState<string | null>(null);

  const loadChats = useCallback(async () => {
    if (!adapter || !user) return;
    setLoadingChats(true);
    setErrorChats(null);
    try {
      setAllChats(await adapter.fetchRecentChats());
    } catch (err) {
      setErrorChats(err instanceof Error ? err.message : 'Failed to load chats');
    } finally {
      setLoadingChats(false);
    }
  }, [adapter, user]);

  const loadProjects = useCallback(async () => {
    if (!adapter || !user) return;
    setLoadingProjects(true);
    setErrorProjects(null);
    try {
      setProjects(await adapter.fetchProjects());
    } catch (err) {
      setErrorProjects(err instanceof Error ? err.message : 'Failed to load projects');
    } finally {
      setLoadingProjects(false);
    }
  }, [adapter, user]);

  const loadArchived = useCallback(async () => {
    if (!adapter || !user) return;
    setLoadingArchived(true);
    setErrorArchived(null);
    try {
      setArchivedProjects(await adapter.fetchArchivedProjects());
    } catch (err) {
      setErrorArchived(err instanceof Error ? err.message : 'Failed to load archived projects');
    } finally {
      setLoadingArchived(false);
    }
  }, [adapter, user]);

  const loadFavorites = useCallback(async () => {
    if (!adapter || !user) return;
    setLoadingFavorites(true);
    setErrorFavorites(null);
    try {
      setFavorites(await adapter.fetchFavorites());
    } catch (err) {
      setErrorFavorites(err instanceof Error ? err.message : 'Failed to load favorites');
    } finally {
      setLoadingFavorites(false);
    }
  }, [adapter, user]);

  // Fetch all data when user authenticates or adapter changes.
  // Archived projects also load on mount so the archive section works immediately.
  useEffect(() => {
    if (!adapter || !user) return;
    void loadChats();
    void loadProjects();
    void loadArchived();
    void loadFavorites();
  }, [adapter, user, loadChats, loadProjects, loadArchived, loadFavorites]);

  const value = useMemo<SidebarDataContextValue>(
    () => ({
      config: config ?? null,
      allChats,
      projects,
      archivedProjects,
      favorites,
      loading: {
        chats: loadingChats,
        projects: loadingProjects,
        archived: loadingArchived,
        favorites: loadingFavorites,
      },
      errors: {
        chats: errorChats,
        projects: errorProjects,
        archived: errorArchived,
        favorites: errorFavorites,
      },
      refresh: {
        chats: loadChats,
        projects: loadProjects,
        archived: loadArchived,
        favorites: loadFavorites,
      },
    }),
    [
      config,
      allChats,
      projects,
      archivedProjects,
      favorites,
      loadingChats,
      loadingProjects,
      loadingArchived,
      loadingFavorites,
      errorChats,
      errorProjects,
      errorArchived,
      errorFavorites,
      loadChats,
      loadProjects,
      loadArchived,
      loadFavorites,
    ],
  );

  return <SidebarDataContext.Provider value={value}>{children}</SidebarDataContext.Provider>;
};
