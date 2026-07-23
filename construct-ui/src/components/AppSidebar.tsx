import React, { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from '@riai/canvas-ui';
import {
  SidebarNavItem,
  RecentChatsSection,
  ProjectsSection,
  ArchivedSection,
  useSidebarData,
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
import {
  ensureDefaultSidebarCollapsed,
  RIAI_SIDEBAR_COLLAPSED_KEY,
} from '../sidebar/ensureDefaultSidebarCollapsed';
import { getRoleByEmail } from '@/utils/userRoles';

/**
 * construct-ui's sidebar — nav items match the legacy web/ sidebar one-for-one,
 * and the data sections (Projects, Chats, Archive) replace the old Sidebar.tsx logic.
 *
 * Uses ProjectsSection.onChatClick and RecentChatsSection.onStartNewChat
 * (requires @riai/canvas-shell >= 0.3.0).
 */
export const AppSidebar: React.FC = () => {
  // Seed before <Sidebar> mounts so its useState reads collapsed by default.
  ensureDefaultSidebarCollapsed(RIAI_SIDEBAR_COLLAPSED_KEY);

  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { allChats } = useSidebarData();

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
          <SidebarNavItem to="/home/projects" label="Projects" icon="projects" />
          <SidebarNavItem to="/home/agents" label="Agents" icon="agents" />
          <SidebarNavItem to="/home/favorites" label="Favorites" icon="favorites" />
        </>
      }
      user={{ name: user?.name, email: user?.email, subtitle: getRoleByEmail(user?.email) }}
      onSignOut={() => void logout()}
      onProfileClick={() => navigate('/profile')}
      storageKey={RIAI_SIDEBAR_COLLAPSED_KEY}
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
