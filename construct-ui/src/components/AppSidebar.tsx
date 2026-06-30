import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Sidebar } from '@riai/canvas-ui';
import {
  SidebarNavItem,
  RecentChatsSection,
  ProjectsSection,
  ArchivedSection,
} from '@riai/canvas-shell';
import { useAuth } from '@riai/canvas-contracts';
import { ServiceNowChatsSection } from '../sidebar/ServiceNowChatsSection';
import { CollabChatsSection } from '../sidebar/CollabChatsSection';
import { selectRiaiRecentChats } from '../sidebar/selectors';
import { getRoleByEmail } from '@/utils/userRoles';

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
        onChatClick={(id, title) =>
          navigate(`/playground/${id}`, { state: { tabLabel: title || 'Untitled' } })
        }
        onChatCreated={(id) =>
          navigate(`/playground/${id}`, { state: { tabLabel: 'Untitled' } })
        }
      />
      <ServiceNowChatsSection />
      <CollabChatsSection />
      <ArchivedSection />
    </Sidebar>
  );
};
