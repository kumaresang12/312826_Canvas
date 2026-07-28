import React, { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from '@riai/canvas-ui';
import {
  SidebarNavItem,
  RecentChatsSection,
  ProjectsSection,
  ArchivedSection,
  FederatedRemoteNavItems,
  useSidebarData,
  useSubSidebar,
  useAuth,
} from '@riai/canvas-shell';
import { ServiceNowChatsSection } from '../sidebar/ServiceNowChatsSection';
import { CollabChatsSection } from '../sidebar/CollabChatsSection';
import { selectRiaiRecentChats } from '../sidebar/selectors';
import {
  DRAFT_CHAT_NAV_STATE,
  openDraftChat,
  openRegularChat,
  prepareDraftChatNav,
} from '../sidebar/openChatNavigation';
import { getRoleByEmail } from '@/utils/userRoles';

/**
 * construct-ui's sidebar — nav items match the legacy web/ sidebar one-for-one,
 * and the data sections (Projects, Chats, Archive) replace the old Sidebar.tsx logic.
 *
 * Uses ProjectsSection.onChatClick and RecentChatsSection.onStartNewChat
 * (requires @riai/canvas-shell >= 0.3.0).
 */
export const AppSidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { allChats } = useSidebarData();
  // Collapse the main rail to its icon rail while a route's sub-sidebar is active
  // (e.g. UMP's UmpSubSidebar) — matches the shell's default Sidebar behavior.
  const forceCollapsed = !!useSubSidebar();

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
              state={DRAFT_CHAT_NAV_STATE}
            />
          </span>
          <SidebarNavItem to="/home/dashboard" label="Dashboards" icon="dashboard" />
          <SidebarNavItem to="/home/marketplace" label="Marketplace" icon="marketplace" />
          {/* Projects comes from the Framework @riai/canvas-projects plugin, mounted at
              /home/projects (createProjectsPlugin basePath), consumed from @riai/canvas-shell. */}
          <SidebarNavItem to="/home/projects" label="Projects" icon="projects" />
          <SidebarNavItem to="/home/agents" label="Agents" icon="agents" />
          <SidebarNavItem to="/home/favorites" label="Favorites" icon="favorites" />
          {/* Connected apps (federated remotes, e.g. UMP) declared in
              VITE_CANVAS_PLUGINS. In the nav rail so they persist as icons when
              collapsed and highlight across their routes. The shell handles the
              lazy load-then-navigate (renders from config, no eager load, no
              pre-open bleed, no catch-all/404 flash). */}
          <FederatedRemoteNavItems />
        </>
      }
      user={{ name: user?.name, email: user?.email, subtitle: getRoleByEmail(user?.email) }}
      onSignOut={() => void logout()}
      onAccountMenuClick={() => navigate('/profile')}
      storageKey="riai-sidebar-collapsed"
      forceCollapsed={forceCollapsed}
    >
      <ProjectsSection onChatClick={handleChatClick} />
      <RecentChatsSection
        filter={selectRiaiRecentChats}
        onChatClick={handleChatClick}
        onStartNewChat={handleStartNewChat}
      />
      <ServiceNowChatsSection />
      <CollabChatsSection />
      <ArchivedSection />
    </Sidebar>
  );
};
