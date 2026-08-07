import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from '@riai/canvas-ui';
import type { CommandBarSection } from '@riai/canvas-ui';
import {
  SidebarNavItem,
  SidebarDropdownNavItem,
  RecentChatsSection,
  ProjectsSection,
  FederatedRemoteNavItems,
  useSidebarData,
  useSidebarActions,
  useSubSidebar,
  useAuth,
} from '@riai/canvas-shell';
import { selectRiaiRecentChats } from '../sidebar/selectors';
import {
  DRAFT_CHAT_NAV_STATE,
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
import { clearCachedWorkspaces } from '../api/workspacesService';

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
  const { pathname } = useLocation();
  const { allChats, projects, refresh } = useSidebarData();
  const { createChat } = useSidebarActions();

  const [searchQuery, setSearchQuery] = useState('');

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
      const onPlayground = pathname === '/playground' || pathname.startsWith('/playground/');
      openDraftChat(navigate, { projectId, isOnPlayground: onPlayground });
    },
    [navigate, pathname],
  );

  // Build CommandBar sections from live sidebar data.
  // Empty query = show everything (jump-to on open); non-empty = filter by title/name.
  const searchSections = useMemo<CommandBarSection[]>(() => {
    const q = searchQuery.trim().toLowerCase();

    const matchedChats = selectRiaiRecentChats(allChats)
      .filter((c) => !q || (c.title ?? '').toLowerCase().includes(q))
      .slice(0, 8)
      .map((c) => ({ id: `chat:${c.chat_id}`, label: c.title?.trim() || 'Untitled' }));

    const matchedProjects = projects
      .filter((p) => !q || p.project_name.toLowerCase().includes(q))
      .slice(0, 5)
      .map((p) => ({ id: `project:${p.project_id}`, label: p.project_name }));

    const sections: CommandBarSection[] = [];
    if (matchedChats.length) sections.push({ id: 'chats', heading: 'Recent chats', items: matchedChats });
    if (matchedProjects.length) sections.push({ id: 'projects', heading: 'Projects', items: matchedProjects });
    return sections;
  }, [allChats, projects, searchQuery]);

  const handleSearchSelect = useCallback(
    (itemId: string) => {
      if (itemId.startsWith('chat:')) {
        const chatId = itemId.slice(5);
        handleChatClick(chatId, null);
      } else if (itemId.startsWith('project:')) {
        const projectId = itemId.slice(8);
        navigate(`/home/projects/${projectId}`);
      }
    },
    [handleChatClick, navigate],
  );

  return (
    <Sidebar
      nav={
        <>
          {/* onClickCapture seeds draft-chat state before the NavLink fires */}
          <span onClickCapture={prepareDraftChatNav}>
            <SidebarDropdownNavItem
              to="/playground"
              label="New chat"
              icon="sparkles"
              state={DRAFT_CHAT_NAV_STATE}
            >
              <RecentChatsSection
                bare
                filter={selectRiaiRecentChats}
                onChatClick={handleChatClick}
                onStartNewChat={handleStartNewChat}
              />
            </SidebarDropdownNavItem>
          </span>
          <SidebarDropdownNavItem to="/home/projects" label="Projects" icon="projects">
            <ProjectsSection
              bare
              onChatClick={handleChatClick}
              onCreateProject={handleCreateProject}
              onCreateProjectChat={handleCreateProjectChat}
            />
          </SidebarDropdownNavItem>
          <SidebarNavItem to="/home/dashboard" label="Dashboards" icon="dashboard" />
          {/* Marketplace MFE: plugin is in VITE_CANVAS_PLUGINS with appearInSidebar:false
              so FederatedRemoteNavItems does not also render it. */}
          <SidebarNavItem to="/marketplace" label="Marketplace" icon="marketplace" />
          {/* <SidebarNavItem to="/home/agents" label="Agents" icon="agents" />
          <SidebarNavItem to="/home/favorites" label="Favorites" icon="favorites" /> */}
          {/* Federated remotes separated visually. Each remote controls its own entry
              via its plugin config's appearInSidebar flag. */}
          <div className="mx-3 my-2 border-t border-(--color-border-secondary)" />
          <FederatedRemoteNavItems />
        </>
      }
      user={{ name: user?.name, email: user?.email, subtitle: getRoleByEmail(user?.email) }}
      onSignOut={handleSignOut}
      onAccountMenuClick={() => navigate('/profile')}
      storageKey={RIAI_SIDEBAR_COLLAPSED_KEY}
      forceCollapsed={forceCollapsed}
      searchSections={searchSections}
      onSearchQueryChange={setSearchQuery}
      onSearchSelect={handleSearchSelect}
    />
  );
};
