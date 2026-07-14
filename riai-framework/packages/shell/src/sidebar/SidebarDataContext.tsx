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

  // Start in loading state when an adapter is present so sections show a
  // spinner instead of "No items" during the auth→fetch round-trip.
  const [loadingChats, setLoadingChats] = useState(!!adapter);
  const [loadingProjects, setLoadingProjects] = useState(!!adapter);
  const [loadingArchived, setLoadingArchived] = useState(!!adapter);
  const [loadingFavorites, setLoadingFavorites] = useState(!!adapter);

  const [errorChats, setErrorChats] = useState<string | null>(null);
  const [errorProjects, setErrorProjects] = useState<string | null>(null);
  const [errorArchived, setErrorArchived] = useState<string | null>(null);
  const [errorFavorites, setErrorFavorites] = useState<string | null>(null);

  // Each loadX accepts an optional isCancelled guard. When called from the
  // useEffect below, the guard prevents a stale in-flight fetch from calling
  // setState after the adapter or user has changed. When called from refresh
  // (user-triggered), the default () => false means setState always fires.
  const loadChats = useCallback(async (isCancelled: () => boolean = () => false) => {
    if (!adapter || !user) return;
    setLoadingChats(true);
    setErrorChats(null);
    try {
      const data = await adapter.fetchRecentChats();
      if (!isCancelled()) setAllChats(data);
    } catch (err) {
      if (!isCancelled()) setErrorChats(err instanceof Error ? err.message : 'Failed to load chats');
    } finally {
      if (!isCancelled()) setLoadingChats(false);
    }
  }, [adapter, user]);

  const loadProjects = useCallback(async (isCancelled: () => boolean = () => false) => {
    if (!adapter || !user) return;
    setLoadingProjects(true);
    setErrorProjects(null);
    try {
      const data = await adapter.fetchProjects();
      if (!isCancelled()) setProjects(data);
    } catch (err) {
      if (!isCancelled()) setErrorProjects(err instanceof Error ? err.message : 'Failed to load projects');
    } finally {
      if (!isCancelled()) setLoadingProjects(false);
    }
  }, [adapter, user]);

  const loadArchived = useCallback(async (isCancelled: () => boolean = () => false) => {
    if (!adapter || !user) return;
    setLoadingArchived(true);
    setErrorArchived(null);
    try {
      const data = await adapter.fetchArchivedProjects();
      if (!isCancelled()) setArchivedProjects(data);
    } catch (err) {
      if (!isCancelled()) setErrorArchived(err instanceof Error ? err.message : 'Failed to load archived projects');
    } finally {
      if (!isCancelled()) setLoadingArchived(false);
    }
  }, [adapter, user]);

  const loadFavorites = useCallback(async (isCancelled: () => boolean = () => false) => {
    if (!adapter || !user) return;
    setLoadingFavorites(true);
    setErrorFavorites(null);
    try {
      const data = await adapter.fetchFavorites();
      if (!isCancelled()) setFavorites(data);
    } catch (err) {
      if (!isCancelled()) setErrorFavorites(err instanceof Error ? err.message : 'Failed to load favorites');
    } finally {
      if (!isCancelled()) setLoadingFavorites(false);
    }
  }, [adapter, user]);

  // Fetch all data when user authenticates or adapter changes.
  // The cleanup sets cancelled=true so any in-flight setState calls from the
  // previous render cycle are silently dropped rather than clobbering new results.
  useEffect(() => {
    if (!adapter || !user) return;
    let cancelled = false;
    const isCancelled = () => cancelled;
    void loadChats(isCancelled);
    void loadProjects(isCancelled);
    void loadArchived(isCancelled);
    void loadFavorites(isCancelled);
    return () => { cancelled = true; };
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
