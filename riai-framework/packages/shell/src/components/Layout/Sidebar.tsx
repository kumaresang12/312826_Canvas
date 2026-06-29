import React from 'react';
import { Sidebar as UiSidebar } from '@riai/canvas-ui';
import type { SidebarUser } from '@riai/canvas-ui';
import { useAuth } from '../../hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { ROUTE_PATHS } from '../../router/paths';
import { useSidebarContext } from '../../sidebar/SidebarDataContext';
import { NavSection } from './sidebar/NavSection';
import { RecentChatsSection } from './sidebar/RecentChatsSection';
import { ServiceNowChatsSection } from './sidebar/ServiceNowChatsSection';
import { CollabChatsSection } from './sidebar/CollabChatsSection';
import { FavoritesSection } from './sidebar/FavoritesSection';
import { ProjectsSection } from './sidebar/ProjectsSection';
import { ArchivedSection } from './sidebar/ArchivedSection';
import { FederatedRemotesSection } from './sidebar/FederatedRemotesSection';

/**
 * Shell sidebar — composes the @riai/canvas-ui Sidebar primitive with all
 * data-connected section components. Section visibility is controlled by
 * SidebarConfig.sections (passed via CanvasProvider sidebar prop).
 *
 * Default section visibility when not configured:
 *   nav, recentChats, projects, favorites, archived, federatedRemotes = true
 *   serviceNowChats, collabChats = auto-hidden when empty
 */
export const Sidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { config } = useSidebarContext();

  const sections = config?.sections ?? {};
  const show = (key: string, defaultVisible = true) =>
    sections[key as keyof typeof sections] ?? defaultVisible;

  const sidebarUser: SidebarUser = {
    name: user?.name,
    email: user?.email,
  };

  return (
    <UiSidebar
      nav={show('nav') ? <NavSection /> : undefined}
      user={sidebarUser}
      onSignOut={() => void logout()}
      onProfileClick={() => navigate(ROUTE_PATHS.PROFILE)}
      storageKey="canvas-sidebar-collapsed"
    >
      {show('recentChats') && <RecentChatsSection />}
      {show('serviceNowChats') && <ServiceNowChatsSection />}
      {show('collabChats') && <CollabChatsSection />}
      {show('favorites') && <FavoritesSection />}
      {show('projects') && <ProjectsSection />}
      {show('archived') && <ArchivedSection />}
      {show('federatedRemotes') && <FederatedRemotesSection />}
    </UiSidebar>
  );
};
