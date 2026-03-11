import { useLocation, useParams, useSearchParams } from 'react-router-dom';

export interface SessionRouteParamsState {
  sessionId?: string;
  initialMessage?: string;
  initialFiles?: File[];
  combinedUserMessage?: boolean;
  projectId?: string;
  project_id?: string | null;
  journey_ids?: string[];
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
    locationState?.journey_ids?.[0] ||
    undefined;
  const projectId =
    params.projectId || locationState?.projectId || searchParams.get('projectId') || undefined;
  const pathnameSessionId = location.pathname.startsWith('/playground/')
    ? location.pathname.replace(/^\/playground\/?/, '').split('/')[0] || undefined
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
