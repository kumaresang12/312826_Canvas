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
  useSidebarActions,
  useSubSidebar,
  useAuth,
} from '@riai/canvas-shell';
import { ServiceNowChatsSection } from '../sidebar/ServiceNowChatsSection';
import { CollabChatsSection } from '../sidebar/CollabChatsSection';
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
import { getRoleByEmail } from '@/utils/userRoles';

/**
 * Upcoming @riai/canvas-shell section props (projects/archive parity).
 * Cast until construct-ui bumps canvas-shell past the published version.
 */
type ProjectsSectionParityProps = React.ComponentProps<typeof ProjectsSection> & {
  onCreateProject?: () => void | Promise<void>;
  onCreateProjectChat?: (projectId: string, projectName: string) => void | Promise<void>;
};

type ArchivedSectionParityProps = React.ComponentProps<typeof ArchivedSection> & {
  onProjectClick?: (projectId: string, projectName: string) => void;
  onProjectRestored?: (projectId: string, projectName: string) => void;
};

const ProjectsSectionWithParity = ProjectsSection as React.FC<ProjectsSectionParityProps>;
const ArchivedSectionWithParity = ArchivedSection as React.FC<ArchivedSectionParityProps>;

/**
 * construct-ui's sidebar — nav items match the legacy web/ sidebar one-for-one,
 * and the data sections (Projects, Chats, Archive) replace the old Sidebar.tsx logic.
 */
export const AppSidebar: React.FC = () => {
  // Seed before <Sidebar> mounts so its useState reads collapsed by default.
  ensureDefaultSidebarCollapsed(RIAI_SIDEBAR_COLLAPSED_KEY);

  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname, state: locationState } = useLocation();
  const { allChats, refresh } = useSidebarData();
  const { createChat } = useSidebarActions();

  // Web parity: refetch list APIs only when the rail expands (not on collapse).
  useRefreshSidebarOnExpand(refresh);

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
      storageKey={RIAI_SIDEBAR_COLLAPSED_KEY}
      forceCollapsed={forceCollapsed}
    >
      <ProjectsSectionWithParity
        onChatClick={handleChatClick}
        onCreateProject={handleCreateProject}
        onCreateProjectChat={handleCreateProjectChat}
      />
      <RecentChatsSection
        filter={selectRiaiRecentChats}
        onChatClick={handleChatClick}
        onStartNewChat={handleStartNewChat}
      />
      <ServiceNowChatsSection />
      <CollabChatsSection />
      <ArchivedSectionWithParity
        onProjectClick={handleArchivedProjectClick}
        onProjectRestored={handleProjectRestored}
      />
    </Sidebar>
  );
};
