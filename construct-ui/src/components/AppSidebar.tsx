import React, { useCallback, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from '@riai/canvas-ui';
import {
  SidebarNavItem,
  RecentChatsSection,
  ProjectsSection,
  ArchivedSection,
  useSidebarData,
  useSubSidebar,
  parseConfiguredRemotes,
  pluginRegistry,
} from '@riai/canvas-shell';
import { useAuth } from '@riai/canvas-contracts';
import { ServiceNowChatsSection } from '../sidebar/ServiceNowChatsSection';
import { CollabChatsSection } from '../sidebar/CollabChatsSection';
import { selectRiaiRecentChats } from '../sidebar/selectors';
import { openNewChat, openRegularChat } from '../sidebar/openChatNavigation';
import { getRoleByEmail } from '@/utils/userRoles';

/**
 * construct-ui's sidebar — nav items match the legacy web/ sidebar one-for-one,
 * and the data sections (Projects, Chats, Archive) replace the old Sidebar.tsx logic.
 *
 * Nav items intentionally avoid plugin-registry discovery: these are RIAI product
 * links, not framework plugin routes. Add items here as pages are extracted from web/.
 */
// External federated apps (UMP, …) declared in VITE_CANVAS_PLUGINS. Parsed from
// config (NOT from loaded plugins) so the nav icon shows without eagerly loading
// the remote — the remote's JS + CSS load lazily on first click (see onClick below),
// then AppRoutes (reactive) renders it. Avoids the remote bleeding into the host
// before the user ever opens it.
const EXTERNAL_APPS = parseConfiguredRemotes().filter((a) => a.appearInSidebar && a.entryPoint);

export const AppSidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { allChats } = useSidebarData();
  // Which external app is currently loading (lazy federation load-on-click).
  const [loadingAppId, setLoadingAppId] = useState<string | null>(null);
  // Collapse the main rail to its icon rail while a route's sub-sidebar is active
  // (e.g. UMP's UmpSubSidebar) — matches the shell's default Sidebar behavior.
  const forceCollapsed = !!useSubSidebar();

  const handleRecentChatClick = useCallback(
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

  const handleChatCreated = useCallback(
    (id: string) => {
      openNewChat(navigate, id, 'Untitled', pathname);
    },
    [navigate, pathname],
  );

  return (
    <Sidebar
      nav={
        <>
          <SidebarNavItem
            to="/playground"
            label="New chat"
            icon="sparkles"
            action
            state={{ tabLabel: 'New chat' }}
          />
          <SidebarNavItem to="/home/dashboard" label="Dashboards" icon="dashboard" />
          <SidebarNavItem to="/home/marketplace" label="Marketplace" icon="marketplace" />
          <SidebarNavItem to="/home/projects" label="Projects" icon="projects" />
          <SidebarNavItem to="/home/agents" label="Agents" icon="agents" />
          <SidebarNavItem to="/home/favorites" label="Favorites" icon="favorites" />
          {/* Connected apps (federated remotes, e.g. UMP) — in the nav rail so they
              persist as icons when collapsed and highlight while on their routes.
              Rendered from config; the remote loads lazily on FIRST click. We
              load-then-navigate (preventDefault the immediate NavLink navigation,
              register the remote, then navigate once ready) so the user never lands
              on /ump before its route exists — which would flash the catch-all/404.
              Once loaded, clicks navigate normally. */}
          {EXTERNAL_APPS.map((app) => {
            const isLoading = loadingAppId === app.id;
            const label = app.sidebarLabel ?? app.name;
            return (
              <span
                key={app.id}
                onClickCapture={(e) => {
                  if (pluginRegistry.getPlugin(app.id)?.isLoaded) return; // loaded → normal nav
                  e.preventDefault(); // stop NavLink navigating to /ump before it exists
                  if (loadingAppId) return; // a load is already in flight
                  setLoadingAppId(app.id);
                  void pluginRegistry.registerRemote(app).finally(() => {
                    setLoadingAppId(null);
                    navigate(app.sidebarHref ?? '/');
                  });
                }}
              >
                <SidebarNavItem
                  to={app.sidebarHref ?? '/'}
                  label={isLoading ? `${label}…` : label}
                  icon={app.sidebarIcon}
                />
              </span>
            );
          })}
        </>
      }
      user={{ name: user?.name, email: user?.email, subtitle: getRoleByEmail(user?.email) }}
      onSignOut={() => void logout()}
      onProfileClick={() => navigate('/profile')}
      storageKey="riai-sidebar-collapsed"
      forceCollapsed={forceCollapsed}
    >
      <ProjectsSection />
      <RecentChatsSection
        filter={selectRiaiRecentChats}
        onChatClick={handleRecentChatClick}
        onChatCreated={handleChatCreated}
      />
      <ServiceNowChatsSection />
      <CollabChatsSection />
      <ArchivedSection />
    </Sidebar>
  );
};
