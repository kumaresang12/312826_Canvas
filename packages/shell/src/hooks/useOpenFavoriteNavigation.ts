import { useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

import { useCreateChatSession, useGetProject } from '../api/session-api';
import { ROUTE_PATHS } from '@/router/routes';

/** Path literals match `ROUTE_PATHS` — avoid importing `routes.tsx` here (dashboard would circular-import). */
const PLAYGROUND_PATH = '/playground';
const HOME_PATH = '/home';

/** Shape shared by `FavoriteResponse` and Favorites page items. */
export type FavoriteNavigationItem = {
  entity_type: string;
  project_id?: string | null;
  chat_session_id?: string | null;
  title?: string | null;
};

/**
 * Same navigation as Favorites page cards: chat → playground session, project → new chat + project config, marketplace → marketplace.
 */
export function useOpenFavoriteNavigation() {
  const getProject = useGetProject();
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const projectOpenInFlightRef = useRef(false);

  const openFavorite = useCallback(
    async (item: FavoriteNavigationItem) => {
      const conversationTitle = (item.title?.trim() ?? '') || '';

      if (item.entity_type === 'chat_session' && item.chat_session_id) {
        navigate(`${PLAYGROUND_PATH}/${item.chat_session_id}`, {
          state: {
            sessionId: item.chat_session_id,
            conversationTitle,
            project_id: item.project_id ?? undefined,
            projectId: item.project_id ?? undefined,
          },
        });
        return;
      }

      if (item.entity_type === 'project' && item.project_id) {
        if (projectOpenInFlightRef.current) return;
        projectOpenInFlightRef.current = true;
        try {
          const project = await getProject(item.project_id);
          const mostRecentChatSession = [...(project.chat_sessions ?? [])]
            .sort((left, right) => {
              const leftTimestamp = left.last_accessed ? Date.parse(left.last_accessed) : 0;
              const rightTimestamp = right.last_accessed ? Date.parse(right.last_accessed) : 0;
              return rightTimestamp - leftTimestamp;
            })
            .find((session) => Boolean(session.chat_id));

          if (mostRecentChatSession?.chat_id) {
            navigate(`${ROUTE_PATHS.PLAYGROUND}/${mostRecentChatSession.chat_id}`, {
              state: {
                sessionId: mostRecentChatSession.chat_id,
                conversationTitle: mostRecentChatSession.title ?? item.title,
                projectId: item.project_id,
                project_id: item.project_id,
                chatInitiator: 'favorites-project',
              },
            });
            return;
          }
          const created = await createChatSession();
          const chatId = created.chat_id;
          if (!chatId) throw new Error('Chat session id missing in create response');
          navigate(PLAYGROUND_PATH, {
            replace: true,
            state: {
              sessionId: chatId,
              chatInitiator: 'favorites-project',
              openProjectConfiguration: true,
              projectConfigMode: 'view',
              projectId: item.project_id,
              project_id: item.project_id,
              conversationTitle,
            },
          });
        } catch (error) {
          console.error('[useOpenFavoriteNavigation] Failed to open project favorite:', error);
        } finally {
          projectOpenInFlightRef.current = false;
        }
        return;
      }

      if (item.entity_type === 'marketplace') {
        navigate(`${HOME_PATH}/marketplace`, { replace: true });
      }
    },
    [navigate, createChatSession],
  );

  return { openFavorite };
}
