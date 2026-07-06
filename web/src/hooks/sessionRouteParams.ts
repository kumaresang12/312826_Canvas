import type { Location, Params } from 'react-router-dom';
export interface SessionLocationState {
  sessionId?: string;
  initialMessage?: string;
  initialFiles?: File[];
  combinedUserMessage?: boolean;
  chatInitiator?: 'home' | 'new-tab' | 'journey-page';
  projectId?: string;
  project_id?: string | null;
  /** Single journey ID passed directly by callers that already know the journey at navigation time. */
  journeyId?: string;
  journey_ids?: string[] | string;
  isViewTask?: boolean;
}

/** First journey id from router location state (worklist, notifications, etc.). */
export function journeyIdFromLocationState(
  locationState: SessionLocationState | null | undefined,
): string | undefined {
  // Single journeyId takes priority over the legacy journey_ids array.
  if (typeof locationState?.journeyId === 'string' && locationState.journeyId.trim().length > 0) {
    return locationState.journeyId.trim();
  }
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
  const sessionId =
    locationState?.sessionId ||
    params.sessionId ||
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
