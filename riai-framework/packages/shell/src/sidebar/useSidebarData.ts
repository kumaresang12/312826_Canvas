import { useContext, useMemo } from 'react';
import { AuthContext } from '@riai/canvas-contracts';
import { useSidebarContext } from './SidebarDataContext';
import {
  isProjectEditable,
  isProjectOwner,
  selectCollabChats,
  selectFavoritedChatIds,
  selectFavoritedProjectIds,
  selectRecentChats,
  selectServiceNowChats,
} from './selectors';

/**
 * Read-only hook for sidebar data.
 *
 * Returns filtered chat groups, project + archived lists, favorites, loading/error
 * states, refresh functions, and permission helpers for the current user.
 *
 * Import from '@riai/canvas-shell/sidebar' for use outside the shell package.
 */
export function useSidebarData() {
  const ctx = useSidebarContext();
  const authCtx = useContext(AuthContext);
  const userId = authCtx?.user?.id ?? '';

  const recentChats = useMemo(() => selectRecentChats(ctx.allChats), [ctx.allChats]);
  const serviceNowChats = useMemo(() => selectServiceNowChats(ctx.allChats), [ctx.allChats]);
  const collabChats = useMemo(() => selectCollabChats(ctx.allChats), [ctx.allChats]);

  const favoritedProjectIds = useMemo(
    () => selectFavoritedProjectIds(ctx.favorites),
    [ctx.favorites],
  );
  const favoritedChatIds = useMemo(
    () => selectFavoritedChatIds(ctx.favorites),
    [ctx.favorites],
  );

  function canArchiveProject(projectId: string): boolean {
    const project = ctx.projects.find((p) => p.project_id === projectId);
    return !!project && !!userId && isProjectOwner(project, userId);
  }

  function canRenameProject(projectId: string): boolean {
    const project = ctx.projects.find((p) => p.project_id === projectId);
    return !!project && !!userId && isProjectEditable(project, userId);
  }

  function canRestoreProject(projectId: string): boolean {
    const project = ctx.archivedProjects.find((p) => p.project_id === projectId);
    return !!project && !!userId && isProjectOwner(project, userId);
  }

  return {
    recentChats,
    serviceNowChats,
    collabChats,
    projects: ctx.projects,
    archivedProjects: ctx.archivedProjects,
    favorites: ctx.favorites,
    favoritedProjectIds,
    favoritedChatIds,
    isLoading: ctx.loading,
    errors: ctx.errors,
    refresh: ctx.refresh,
    canArchiveProject,
    canRenameProject,
    canRestoreProject,
  };
}
