import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ConcentricRingsIcon, Sidebar, type AccountMenuItem } from '@riai/canvas-ui';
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
import { LogOut04, Settings01 } from '@untitledui/icons';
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
import { isNewChatSidebarActive } from '../sidebar/isNewChatSidebarActive';
import { getRoleByEmail } from '@/utils/userRoles';
import { clearCachedWorkspaces } from '../api/workspacesService';
import { getMicrositeUrl } from '../api/getMicrositeUrl';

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

  /** Legacy UserMenu parity: About Reinvention → Settings → Logout. */
  const handleAboutReinvention = useCallback(() => {
    const micrositeUrl = getMicrositeUrl();
    if (!micrositeUrl) {
      console.warn('Missing VITE_MICROSITE_URL configuration for About Reinvention');
      return;
    }
    window.open(micrositeUrl, '_blank', 'noopener,noreferrer');
  }, []);

  const accountMenuItems = useMemo<AccountMenuItem[]>(
    () => [
      {
        icon: ({ className }) => <ConcentricRingsIcon size={16} className={className} />,
        label: 'About Reinvention',
        onClick: handleAboutReinvention,
      },
      {
        icon: Settings01,
        label: 'Settings',
        onClick: () => navigate('/profile'),
      },
      {
        icon: LogOut04,
        label: 'Logout',
        onClick: handleSignOut,
      },
    ],
    [handleAboutReinvention, handleSignOut, navigate],
  );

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

  const newChatActive = isNewChatSidebarActive(pathname);

  return (
    <Sidebar
      nav={
        <>
          <span onClickCapture={prepareDraftChatNav}>
            <SidebarNavItem
              to="/playground"
              label="New chat"
              icon="sparkles"
              action
              // `active` is supported once shell includes SidebarNavItem override API;
              // cast keeps construct-ui building on 0.8.0 until that lands.
              {...({ active: newChatActive } as { active?: boolean })}
              state={DRAFT_CHAT_NAV_STATE}
            />
          </span>
          <SidebarNavItem to="/home/dashboard" label="Dashboards" icon="dashboard" />
          {/* Marketplace MFE: keep this rail slot (between Dashboards and Projects) for
              product order. Plugin is in VITE_CANVAS_PLUGINS with appearInSidebar:false
              so FederatedRemoteNavItems does not also render it. Shell RemoteRouteLoader
              loads the remote when navigating to basePath /marketplace. */}
          <SidebarNavItem to="/marketplace" label="Marketplace" icon="marketplace" />
          <SidebarNavItem to="/home/projects" label="Projects" icon="projects" />
          <SidebarNavItem to="/home/agents" label="Agents" icon="agents" />
          <SidebarNavItem to="/home/favorites" label="Favorites" icon="favorites" />
          {/* Connected apps (federated remotes, e.g. UMP / Control Plane) declared in
              VITE_CANVAS_PLUGINS. In the nav rail so they persist as icons when
              collapsed and highlight across their routes. The shell handles the
              lazy load-then-navigate (renders from config, no eager load, no
              pre-open bleed, no catch-all/404 flash). */}
          <FederatedRemoteNavItems />
        </>
      }
      user={{ name: user?.name, email: user?.email, subtitle: getRoleByEmail(user?.email) }}
      menuItems={accountMenuItems}
      storageKey={RIAI_SIDEBAR_COLLAPSED_KEY}
      forceCollapsed={forceCollapsed}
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
