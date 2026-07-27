import type { Location, Params } from 'react-router-dom';

import type { PlaygroundTabMetadata } from '../playground/playgroundTabTypes';

export interface SessionLocationState {
  sessionId?: string;
  initialMessage?: string;
  initialFiles?: File[];
  combinedUserMessage?: boolean;
  chatInitiator?: 'home' | 'new-tab' | 'journey-page' | 'context-switch-new-chat' | 'project-detail' | 'favorites-project';
  projectId?: string;
  project_id?: string | null;
  projectName?: string;
  /** Single journey ID passed directly by callers that already know the journey at navigation time. */
  journeyId?: string;
  journey_ids?: string[] | string;
  isViewTask?: boolean;
  /** When false, playground renders canvas only — no chat-session or history APIs. */
  chatPanel?: boolean;
  askMode?: boolean | null;
  model?: string;
  conversationTitle?: string;
  chatType?: string;
  openDashboard?: boolean;
  openAmsRemediateChat?: boolean;
  amsChatSessionId?: string;
  openAgentCreation?: boolean;
  openDraftChatTab?: boolean;
  /** Canonical per-tab metadata; legacy flags remain for shell renderers. */
  playgroundTab?: PlaygroundTabMetadata;
  isReadOnly?: boolean;
  templateId?: string;
}

/** First journey id from router location state (worklist, notifications, etc.). */
export function journeyIdFromLocationState(
  locationState: SessionLocationState | null | undefined,
): string | undefined {
  if (
    typeof locationState?.journeyId === 'string' &&
    locationState.journeyId.trim().length > 0
  ) {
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

/** Playground canvas-only entry (e.g. Prompt Library temp); skips chat-session APIs. */
export function isCanvasOnlyPlayground(
  locationState: SessionLocationState | null | undefined,
): boolean {
  return locationState?.chatPanel === false;
}

export function isChatPanelEnabled(
  locationState: SessionLocationState | null | undefined,
): boolean {
  return !isCanvasOnlyPlayground(locationState);
}

/** Sidebar and other full-chat playground entries should set this explicitly. */
export function withChatPanelEnabled<T extends SessionLocationState>(
  state?: T | null,
): T & { chatPanel: true } {
  return { ...(state ?? ({} as T)), chatPanel: true };
}

/** Drop route-level journeyId so chat-tab navigation uses session journey_ids instead. */
export function withoutRouteJourneyId(
  state: SessionLocationState | Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!state || typeof state !== 'object') return {};
  const { journeyId: _journeyId, ...rest } = state as Record<string, unknown>;
  return rest;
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
  searchParams: URLSearchParams,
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
