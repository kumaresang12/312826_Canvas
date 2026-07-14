import type { FavoriteEntry, ProjectEntry } from '@riai/canvas-contracts';

/** Set of favorited project IDs for O(1) lookup. */
export function selectFavoritedProjectIds(favorites: FavoriteEntry[]): Set<string> {
  return new Set(
    favorites
      .filter((f) => f.entity_type === 'project' && f.project_id && f.is_favorite)
      .map((f) => f.project_id!),
  );
}

/** Set of favorited chat session IDs for O(1) lookup. */
export function selectFavoritedChatIds(favorites: FavoriteEntry[]): Set<string> {
  return new Set(
    favorites
      .filter((f) => f.entity_type === 'chat_session' && f.chat_session_id && f.is_favorite)
      .map((f) => f.chat_session_id!),
  );
}

/** True if userId is an owner of this project (required for archive / restore). */
export function isProjectOwner(project: ProjectEntry, userId: string): boolean {
  return (
    project.team_members?.some(
      (m) => m.id === userId && m.role.toLowerCase() === 'owner',
    ) ?? false
  );
}

/** True if userId can rename this project (owner or editor). */
export function isProjectEditable(project: ProjectEntry, userId: string): boolean {
  return (
    project.team_members?.some((m) => {
      const role = m.role.toLowerCase();
      return m.id === userId && (role === 'owner' || role === 'editor');
    }) ?? false
  );
}
