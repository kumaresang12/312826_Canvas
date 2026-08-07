import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Sidebar } from '@riai/canvas-ui';
import {
  SidebarNavItem,
  RecentChatsSection,
  ProjectsSection,
  ArchivedSection,
  FederatedRemoteNavItems,
  useSidebarData,
  useSidebarActions,
  useSubSidebar,
  useAuth,
} from '@riai/canvas-shell';
import { ServiceNowChatsSection } from '../sidebar/ServiceNowChatsSection';
import { CollabChatsSection } from '../sidebar/CollabChatsSection';
import { SharedChatsSection } from '../sidebar/SharedChatsSection';
import { selectRiaiRecentChats } from '../sidebar/selectors';
import {
  DRAFT_CHAT_NAV_STATE,
  afterSidebarProjectRestored,
  openArchivedProject,
  openDraftChat,
  openRegularChat,
  openSidebarCreateProject,
  prepareDraftChatNav,
} from '../sidebar/openChatNavigation';
import {
  ensureDefaultSidebarCollapsed,
  RIAI_SIDEBAR_COLLAPSED_KEY,
} from '../sidebar/ensureDefaultSidebarCollapsed';
import { useRefreshSidebarOnExpand } from '../sidebar/useRefreshSidebarOnExpand';
import legacyI18n from '@/i18n/config';
import { subscribeToLocaleChanges } from '@/i18n/localeEvents';
import { getRoleByEmail } from '@/utils/userRoles';
import { useLanguageStore } from '../shared/stores/languageStore';
import { clearCachedWorkspaces } from '../api/workspacesService';
import { installLanguageResources } from '../api/localisation';
/**
 * construct-ui's sidebar — nav items match the legacy web/ sidebar one-for-one,
 * and the data sections (Projects, Chats, Archive) replace the old Sidebar.tsx logic.
 */
export const AppSidebar: React.FC = () => {
  // Seed before <Sidebar> mounts so its useState reads collapsed by default.
  // Cannot use useEffect (too late for Sidebar's useState initializer); guard so
  // we only touch localStorage once per mount instead of every render.
  const seededCollapsedRef = useRef(false);
  if (!seededCollapsedRef.current) {
    ensureDefaultSidebarCollapsed(RIAI_SIDEBAR_COLLAPSED_KEY);
    seededCollapsedRef.current = true;
  }

  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname, state: locationState } = useLocation();
  const { allChats, refresh } = useSidebarData();
  const { createChat } = useSidebarActions();
  const { i18n } = useTranslation();
  const tSidebar = (key: string): string =>
    legacyI18n.t(key, { ns: 'sidebar' });
  const languageOptions = useLanguageStore((s) => s.options);
  const [isLanguageLoading, setIsLanguageLoading] = useState(false);
  const loadedLangsRef = useRef(new Set<string>());

  // On initial mount (after manifest loads), silently fetch the current language's API
  // translations and merge them as overrides on top of the bundled code translations.
  // This runs without a loading spinner — the user sees the bundled English immediately
  // and the overrides apply in the background.
  useEffect(() => {
    if (languageOptions.length === 0) return;
    const activeLanguage = (i18n.resolvedLanguage ?? i18n.language).toLowerCase();
    const current = languageOptions.find(
      ({ code }) =>
        activeLanguage === code.toLowerCase() ||
        activeLanguage.startsWith(`${code.toLowerCase()}-`),
    );
    const source = current?.source;
    if (!source || source.type !== 'loader') return;
    if (loadedLangsRef.current.has(current.code)) return;

    void (async () => {
      try {
        const bundles = await source.load();
        await installLanguageResources(
          [i18n, legacyI18n],
          current.code,
          bundles,
        );
        loadedLangsRef.current.add(current.code);
      } catch (err) {
        console.error(`[i18n] Failed to load initial "${current.code}" overrides:`, err);
      }
    })();
  }, [languageOptions, i18n]);

  const displayLanguages = useMemo(
    () => languageOptions.map(({ code, label, flag }) => ({ code, label, flag })),
    [languageOptions],
  );

  const handleLanguageChange = useCallback(
    async (code: string) => {
      const normalizedCode = code.trim().toLowerCase().split('-')[0];
      const option = languageOptions.find(
        (language) => language.code.toLowerCase() === normalizedCode,
      );
      if (!option) return;
      const targetCode = option.code;
      if (
        option.source?.type === 'loader' &&
        !loadedLangsRef.current.has(targetCode)
      ) {
        setIsLanguageLoading(true);
        try {
          const bundles = await option.source.load();
          await installLanguageResources(
            [i18n, legacyI18n],
            targetCode,
            bundles,
          );
          loadedLangsRef.current.add(targetCode);
        } catch (err) {
          console.error(`[i18n] Failed to load "${targetCode}" bundle:`, err);
        } finally {
          setIsLanguageLoading(false);
        }
      }
      await Promise.all([
        i18n.changeLanguage(targetCode),
        legacyI18n.changeLanguage(targetCode),
      ]);
    },
    [i18n, languageOptions],
  );

  useEffect(
    () =>
      subscribeToLocaleChanges((locale) => {
        void handleLanguageChange(locale);
      }),
    [handleLanguageChange],
  );

  // Web parity: refetch list APIs only when the rail expands (not on collapse).
  useRefreshSidebarOnExpand(refresh);

  // A completed Share Session pipeline creates a new chat for the recipient.
  // Refresh immediately so the Shared Chats section reflects it without a reload.
  useEffect(() => {
    const refreshAfterShare = () => {
      void refresh.chats();
    };
    window.addEventListener('canvas-shared-session-created', refreshAfterShare);
    return () => {
      window.removeEventListener('canvas-shared-session-created', refreshAfterShare);
    };
  }, [refresh]);

  // Collapse the main rail to its icon rail while a route's sub-sidebar is active
  // (e.g. UMP's UmpSubSidebar) — matches the shell's default Sidebar behavior.
  const forceCollapsed = !!useSubSidebar();

  const handleSignOut = useCallback(() => {
    // Match legacy web logout: drop workspace cache before ending the session.
    clearCachedWorkspaces();
    void logout();
  }, [logout]);

  const handleChatClick = useCallback(
    (id: string, title: string | null) => {
      const chat = allChats.find((c: { chat_id: string }) => c.chat_id === id);
      openRegularChat(
        navigate,
        chat ?? {
          chat_id: id,
          title,
          project_id: null,
          journey_ids: [],
          type: null,
        },
        pathname,
      );
    },
    [allChats, navigate, pathname],
  );

  const handleStartNewChat = useCallback(() => {
    openDraftChat(navigate);
  }, [navigate]);

  const handleCreateProject = useCallback(async () => {
    await openSidebarCreateProject(navigate, () => createChat());
  }, [createChat, navigate]);

  const handleCreateProjectChat = useCallback(
    (projectId: string) => {
      const onPlayground =
        pathname === '/playground' || pathname.startsWith('/playground/');
      openDraftChat(navigate, { projectId, isOnPlayground: onPlayground });
    },
    [navigate, pathname],
  );

  const handleArchivedProjectClick = useCallback(
    (projectId: string) => {
      openArchivedProject(navigate, projectId);
    },
    [navigate],
  );

  const handleProjectRestored = useCallback(
    (projectId: string, projectName: string) => {
      afterSidebarProjectRestored(
        navigate,
        pathname,
        locationState,
        projectId,
        projectName,
      );
    },
    [locationState, navigate, pathname],
  );

  return (
    <Sidebar
      nav={
        <>
          <span onClickCapture={prepareDraftChatNav}>
            <SidebarNavItem
              to="/playground"
              label={tSidebar('nav?.newChat')}
              icon="sparkles"
              action
              state={DRAFT_CHAT_NAV_STATE}
            />
          </span>
          <SidebarNavItem
            to="/home/dashboard"
            label={tSidebar('nav?.dashboard')}
            icon="dashboard"
          />
          {/* Marketplace MFE: keep this rail slot (between Dashboards and Projects) for
              product order. Plugin is in VITE_CANVAS_PLUGINS with appearInSidebar:false
              so FederatedRemoteNavItems does not also render it. Shell RemoteRouteLoader
              loads the remote when navigating to basePath /marketplace. */}
          <SidebarNavItem
            to="/marketplace"
            label={tSidebar('nav?.marketplace')}
            icon="marketplace"
          />
          <SidebarNavItem
            to="/home/projects"
            label={tSidebar('nav?.projects')}
            icon="projects"
          />
          <SidebarNavItem
            to="/home/agents"
            label={tSidebar('nav?.agents')}
            icon="agents"
          />
          <SidebarNavItem
            to="/home/favorites"
            label={tSidebar('nav?.favorites')}
            icon="favorites"
          />
          {/* Connected apps (federated remotes, e.g. UMP / Control Plane) declared in
              VITE_CANVAS_PLUGINS. In the nav rail so they persist as icons when
              collapsed and highlight across their routes. The shell handles the
              lazy load-then-navigate (renders from config, no eager load, no
              pre-open bleed, no catch-all/404 flash). */}
          <FederatedRemoteNavItems />
        </>
      }
      user={{ name: user?.name, email: user?.email, subtitle: getRoleByEmail(user?.email) }}
      onSignOut={handleSignOut}
      onAccountMenuClick={() => navigate('/profile')}
      storageKey={RIAI_SIDEBAR_COLLAPSED_KEY}
      forceCollapsed={forceCollapsed}
      languages={displayLanguages.length >= 2 ? displayLanguages : undefined}
      currentLanguage={i18n.language}
      onLanguageChange={handleLanguageChange}
      isLanguageLoading={isLanguageLoading}
    >
      <ProjectsSection
        onChatClick={handleChatClick}
        onCreateProject={handleCreateProject}
        onCreateProjectChat={handleCreateProjectChat}
      />
      <RecentChatsSection
        filter={selectRiaiRecentChats}
        onChatClick={handleChatClick}
        onStartNewChat={handleStartNewChat}
      />
      <SharedChatsSection />
      <ServiceNowChatsSection />
      <CollabChatsSection />
      <ArchivedSection
        onProjectClick={handleArchivedProjectClick}
        onProjectRestored={handleProjectRestored}
      />
    </Sidebar>
  );
};
