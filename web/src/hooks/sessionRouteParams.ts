import type { Location, Params } from 'react-router-dom';

import { ROUTE_PATHS } from '../router/paths';

export interface SessionLocationState {
  sessionId?: string;
  initialMessage?: string;
  initialFiles?: File[];
  combinedUserMessage?: boolean;
  chatInitiator?: 'home' | 'new-tab' | 'journey-page';
  projectId?: string;
  project_id?: string | null;
  journey_ids?: string[];
}

export interface SessionRouteParams {
  sessionId: string | undefined;
  journeyId: string | undefined;
  projectId: string | undefined;
  initialMessage: string | undefined;
  initialFiles: File[] | undefined;
  locationState: SessionLocationState | null;
}

/**
 * Derive session-related params from router location, params, and search.
 * Used by useSession to avoid repeating param logic.
 */
export function getSessionRouteParams(
  location: Location,
  params: Params<{
    sessionId?: string;
    journeyId?: string;
    projectId?: string;
    chatSessionId?: string;
  }>,
  searchParams: URLSearchParams
): SessionRouteParams {
  const locationState = location.state as SessionLocationState | null;
  const journeyId =
    params.journeyId ||
    searchParams.get('journeyId') ||
    locationState?.journey_ids?.[0] ||
    undefined;
  const projectId =
    params.projectId || locationState?.projectId || searchParams.get('projectId') || undefined;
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
