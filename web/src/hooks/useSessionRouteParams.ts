import { useLocation, useParams, useSearchParams } from 'react-router-dom';

import { ROUTE_PATHS } from '../router/paths';
import { journeyIdFromLocationState } from './sessionRouteParams';

export interface SessionRouteParamsState {
  sessionId?: string;
  initialMessage?: string;
  initialFiles?: File[];
  combinedUserMessage?: boolean;
  projectId?: string;
  project_id?: string | null;
  journey_ids?: string[] | string;
}

/**
 * Derives sessionId, journeyId, projectId, initialMessage, and initialFiles from route params,
 * search params, and location state. Use in useSession to avoid inlining param logic.
 */
export function useSessionRouteParams(): {
  sessionId: string | undefined;
  journeyId: string | undefined;
  projectId: string | undefined;
  initialMessage: string | undefined;
  initialFiles: File[] | undefined;
  locationState: SessionRouteParamsState | null;
} {
  const params = useParams<{
    sessionId?: string;
    journeyId?: string;
    projectId?: string;
    chatSessionId?: string;
  }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();

  const locationState = location.state as SessionRouteParamsState | null;
  const journeyId =
    params.journeyId ||
    searchParams.get('journeyId') ||
    journeyIdFromLocationState(locationState) ||
    undefined;
  const projectId =
    params.projectId ||
    locationState?.projectId ||
    locationState?.project_id ||
    searchParams.get('projectId') ||
    undefined;
  const playgroundPrefix = `${ROUTE_PATHS.PLAYGROUND}/`;
  const pathnameSessionId = location.pathname.startsWith(playgroundPrefix)
    ? location.pathname.slice(playgroundPrefix.length).split('/')[0] || undefined
    : undefined;
  const sessionId =
    params.chatSessionId ||
    locationState?.sessionId ||
    params.sessionId ||
    pathnameSessionId ||
    searchParams.get('sessionId') ||
    undefined;
  const initialMessage =
    locationState?.initialMessage || searchParams.get('initialMessage') || undefined;
  const initialFiles = locationState?.initialFiles;

  return {
    sessionId,
    journeyId,
    projectId,
    initialMessage,
    initialFiles,
    locationState,
  };
}
