import type { Location, Params } from 'react-router-dom';

import { ROUTE_PATHS } from '../router/paths';

export interface SessionLocationState {
  sessionId?: string;
  initialMessage?: string;
  initialFiles?: File[];
  combinedUserMessage?: boolean;
  chatInitiator?: 'home' | 'new-tab' | 'journey-page' | 'context-switch-new-chat' | 'project-detail' | 'favorites-project';
  projectId?: string;
  project_id?: string | null;
  journey_ids?: string[] | string;
  isViewTask?: boolean;
  model?: string;
  askMode?: boolean | null;
  isReadOnly?: boolean;
  templateId?: string;
}

/** First journey id from router location state (worklist, notifications, etc.). */
export function journeyIdFromLocationState(
  locationState: SessionLocationState | null | undefined,
): string | undefined {
  const ids = locationState?.journey_ids;
  if (Array.isArray(ids)) {
    const first = ids.find(
      (id) => typeof id === 'string' && id.trim().length > 0,
    );
    return first?.trim();
  }
  if (typeof ids === 'string' && ids.trim().length > 0) {
    return ids.trim();
  }
  return undefined;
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
  params: Params<'sessionId' | 'journeyId' | 'projectId' | 'chatSessionId'>,
  searchParams: URLSearchParams
): SessionRouteParams {
  const locationState = location.state as SessionLocationState | null;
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
