import { useCallback, useContext, useMemo } from 'react';
import { AuthContext } from '@riai/canvas-contracts';
import { useSidebarContext } from './SidebarDataContext';
import {
  isProjectEditable,
  isProjectOwner,
  selectFavoritedChatIds,
  selectFavoritedProjectIds,
} from './selectors';

/**
 * Read-only hook for sidebar data.
 *
 * Returns the raw chat list (`allChats`), project + archived lists, favorites,
 * loading/error states, refresh functions, and permission helpers for the current user.
 *
 * `allChats` is the unfiltered list — pass a product-specific selector to your
 * section component (e.g. `<RecentChatsSection filter={selectMyProductChats} />`)
 * rather than filtering here.
 *
 * Import from '@riai/canvas-shell/sidebar' for use outside the shell package.
 */
export function useSidebarData() {
  const ctx = useSidebarContext();
  const authCtx = useContext(AuthContext);
  const userId = authCtx?.user?.id ?? '';

  const favoritedProjectIds = useMemo(
    () => selectFavoritedProjectIds(ctx.favorites),
    [ctx.favorites],
  );
  const favoritedChatIds = useMemo(
    () => selectFavoritedChatIds(ctx.favorites),
    [ctx.favorites],
  );

  const canArchiveProject = useCallback(
    (projectId: string): boolean => {
      const project = ctx.projects.find((p) => p.project_id === projectId);
      return !!project && !!userId && isProjectOwner(project, userId);
    },
    [ctx.projects, userId],
  );

  const canRenameProject = useCallback(
    (projectId: string): boolean => {
      const project = ctx.projects.find((p) => p.project_id === projectId);
      return !!project && !!userId && isProjectEditable(project, userId);
    },
    [ctx.projects, userId],
  );

  const canRestoreProject = useCallback(
    (projectId: string): boolean => {
      const project = ctx.archivedProjects.find((p) => p.project_id === projectId);
      return !!project && !!userId && isProjectOwner(project, userId);
    },
    [ctx.archivedProjects, userId],
  );

  return {
    allChats: ctx.allChats,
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
