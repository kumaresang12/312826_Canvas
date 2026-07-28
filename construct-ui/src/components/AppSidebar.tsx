import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Sidebar } from '@riai/canvas-ui';
import { SidebarNavItem } from '@riai/canvas-shell';
import { useAuth } from '@riai/canvas-contracts';

/**
 * construct-ui's smart sidebar — uses the dumb @riai/canvas-ui Sidebar for the chrome
 * and wires it to real auth + router. Nav items are defined here (not driven
 * by the plugin registry, unlike the shell's default Sidebar).
 *
 * Extend this component as pages are migrated out of web:
 *   - Add nav items for each new route below
 *   - Add a <children> slot content for the projects/chats list (replacing web's Sidebar.tsx)
 */
export const AppSidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <Sidebar
      nav={
        <>
          <SidebarNavItem to="/" end label="Home" icon="home" />
          <SidebarNavItem to="/dashboard" label="Dashboard" icon="dashboard" />
          <SidebarNavItem to="/marketplace" label="Marketplace" icon="grid" />
          <SidebarNavItem to="/agents" label="Agents" icon="bot" />
          <SidebarNavItem to="/home/talent-acquisition" label="Talent Acquisition" icon="users" />
        </>
      }
      user={{ name: user?.name, email: user?.email }}
      onSignOut={() => void logout()}
      onProfileClick={() => navigate('/profile')}
      storageKey="riai-sidebar-collapsed"
    >
      {/* Projects and chats list goes here — migrated from web/src/components/Sidebar.tsx */}
    </Sidebar>
  );
};
