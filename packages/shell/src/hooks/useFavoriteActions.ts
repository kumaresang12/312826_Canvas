import { useCallback } from 'react';

import type { FavoriteResponse } from '../api/session-api';
import { useSetFavorite } from '../api/session-api';
import { useFavoritesStore } from '../stores/useFavoritesStore';

export type FavoriteToggleEntity = 'project' | 'chat_session';

export type FavoriteToastState = {
  title: string;
  variant: 'success' | 'error' | 'info';
};

type ToggleFavoriteInput = {
  entityType: FavoriteToggleEntity;
  entityId: string;
  currentIsFavorite: boolean;
  title: string;
  projectId?: string | null;
  readOnly?: boolean;
};

type ToggleFavoriteResult = {
  ok: boolean;
  toast: FavoriteToastState;
};

function getFavoriteEntityLabel(entityType: FavoriteToggleEntity): 'Project' | 'Chat Session' {
  return entityType === 'project' ? 'Project' : 'Chat Session';
}

export function useFavoriteActions() {
  const setFavorite = useSetFavorite();
  const favoritedProjectIds = useFavoritesStore((s) => s.favoritedProjectIds);
  const favoritedChatSessionIds = useFavoritesStore((s) => s.favoritedChatSessionIds);

  const hydrateFavorites = useCallback((items: FavoriteResponse[]) => {
    useFavoritesStore.getState().hydrate(items);
  }, []);

  const toggleFavorite = useCallback(
    async ({
      entityType,
      entityId,
      currentIsFavorite,
      title,
      projectId,
      readOnly,
    }: ToggleFavoriteInput): Promise<ToggleFavoriteResult> => {
      if (readOnly) {
        return {
          ok: false,
          toast: {
            title: 'Could not update favorites. Try again.',
            variant: 'error',
          },
        };
      }

      const nextIsFavorite = !currentIsFavorite;
      const entityLabel = getFavoriteEntityLabel(entityType);
      const trimmedTitle = title.trim() || entityLabel;

      useFavoritesStore.getState().toggle(entityType, entityId, nextIsFavorite);

      try {
        await setFavorite({
          entity_type: entityType,
          ...(entityType === 'project'
            ? { project_id: entityId }
            : {
                chat_session_id: entityId,
                ...(projectId ? { project_id: projectId } : {}),
              }),
          flag: nextIsFavorite,
        });

        return {
          ok: true,
          toast: {
            title: nextIsFavorite
              ? `${entityLabel}: ${trimmedTitle} added to favorites.`
              : `${entityLabel}: ${trimmedTitle} removed from favorites.`,
            variant: 'success',
          },
        };
      } catch {
        useFavoritesStore.getState().toggle(entityType, entityId, currentIsFavorite);

        return {
          ok: false,
          toast: {
            title: 'Could not update favorites. Try again.',
            variant: 'error',
          },
        };
      }
    },
    [setFavorite]
  );

  return {
    favoritedProjectIds,
    favoritedChatSessionIds,
    hydrateFavorites,
    toggleFavorite,
  };
}