import React, { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from '@riai/canvas-ui';
import {
  SidebarNavItem,
  RecentChatsSection,
  ProjectsSection,
  ArchivedSection,
  useSidebarData,
} from '@riai/canvas-shell';
import { useAuth } from '@riai/canvas-contracts';
import { ServiceNowChatsSection } from '../sidebar/ServiceNowChatsSection';
import { CollabChatsSection } from '../sidebar/CollabChatsSection';
import { selectRiaiRecentChats } from '../sidebar/selectors';
import { openNewChat, openRegularChat } from '../sidebar/openChatNavigation';
import { getRoleByEmail } from '@/utils/userRoles';
import { LanguageSwitcher } from './LanguageSwitcher';

/**
 * construct-ui's sidebar — nav items match the legacy web/ sidebar one-for-one,
 * and the data sections (Projects, Chats, Archive) replace the old Sidebar.tsx logic.
 *
 * Nav items intentionally avoid plugin-registry discovery: these are RIAI product
 * links, not framework plugin routes. Add items here as pages are extracted from web/.
 */
export const AppSidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { allChats } = useSidebarData();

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
          <LanguageSwitcher />
        </>
      }
      user={{ name: user?.name, email: user?.email, subtitle: getRoleByEmail(user?.email) }}
      onSignOut={() => void logout()}
      onProfileClick={() => navigate('/profile')}
      storageKey="riai-sidebar-collapsed"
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
