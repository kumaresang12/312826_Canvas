import { getAccessToken } from "../auth/authUtils";
import { API_BASE_URL, authFetch } from "../api/auth-fetch";
import { ROUTE_PATHS } from "../router/paths";
import type {
  CanvasMcpUiItem,
  ChatSessionHistoryResponse,
  ChatSessionResponse,
  JourneyDraftApiResponse,
  JourneyExecutionTimingResponse,
  VisualizationApiResponse,
  VisualizationEditPermissionResponse,
} from "../api/session-api";

export interface CanvasStepLandingInput {
  chatId: string;
  journeyId: string;
  stepId: string;
  signal?: AbortSignal;
}

export interface CanvasStepLandingRouteState {
  sessionId: string;
  conversationTitle?: string;
  journey_ids: string[];
  project_id: string;
  projectId: string;
  step_id: string;
  isViewTask?: boolean;
  step_name?: string;
  chatType?: string;
  created_from?: string;
  /** Set for ITSM remediate sessions — opens AMS Dashboard tab with its dedicated journey/step view */
  openAmsRemediateChat?: boolean;
  amsChatSessionId?: string;
}

export interface CanvasStepLandingData {
  chatSession: ChatSessionResponse;
  chatHistory: ChatSessionHistoryResponse;
  journeyDraft: JourneyDraftApiResponse;
  journeyExecutionTiming: JourneyExecutionTimingResponse;
  canvasMcpUiItems: CanvasMcpUiItem[];
  stepVisualization: VisualizationApiResponse;
  stepEditPermission: VisualizationEditPermissionResponse | null;
}

export interface CanvasStepLandingPlan {
  routePath: string;
  routeState: CanvasStepLandingRouteState;
  resolvedIds: {
    chatId: string;
    journeyId: string;
    stepId: string;
  };
  flags: {
    isArchivedChat: boolean;
    isCollabChat: boolean;
    isItsmRemediate: boolean;
  };
  data: CanvasStepLandingData;
}

interface JsonFetchOptions {
  signal?: AbortSignal;
}

function normalized(value: string): string {
  return value.trim();
}

function buildAuthHeaders(): Record<string, string> {
  const token = getAccessToken();
  if (!token) {
    return { Accept: "application/json" };
  }

  return {
    Accept: "application/json",
    Authorization: `Bearer ${token}`,
  };
}

async function fetchJson<T>(
  url: string,
  options: JsonFetchOptions = {},
): Promise<T> {
  const response = await authFetch(url, {
    method: "GET",
    headers: buildAuthHeaders(),
    signal: options.signal,
  });

  if (!response.ok) {
    let detail = response.statusText || `HTTP ${response.status}`;
    try {
      const errorData = (await response.json()) as {
        detail?: string;
        message?: string;
      };
      detail = errorData.detail || errorData.message || detail;
    } catch {
      // Keep fallback detail.
    }

    throw new Error(`GET ${url} failed: ${detail}`);
  }

  return (await response.json()) as T;
}

async function fetchChatSessionWithArchiveFallback(
  chatId: string,
  signal?: AbortSignal,
): Promise<{ chatSession: ChatSessionResponse; isArchivedChat: boolean }> {
  const liveUrl = `${API_BASE_URL}/v1/chat-sessions/${encodeURIComponent(chatId)}`;
  try {
    const liveSession = await fetchJson<ChatSessionResponse>(liveUrl, { signal });
    return { chatSession: liveSession, isArchivedChat: false };
  } catch (liveError) {
    const archivedUrl = `${API_BASE_URL}/v1/chat-sessions/archived/${encodeURIComponent(chatId)}`;
    try {
      const archivedSession = await fetchJson<ChatSessionResponse>(archivedUrl, {
        signal,
      });
      return { chatSession: archivedSession, isArchivedChat: true };
    } catch {
      throw liveError;
    }
  }
}

async function fetchChatHistoryByScope(
  chatId: string,
  isArchivedChat: boolean,
  signal?: AbortSignal,
): Promise<ChatSessionHistoryResponse> {
  const scopedPath = isArchivedChat
    ? `/v1/chat-sessions/archived/${encodeURIComponent(chatId)}/history`
    : `/v1/chat-sessions/${encodeURIComponent(chatId)}/history`;

  return fetchJson<ChatSessionHistoryResponse>(`${API_BASE_URL}${scopedPath}`, {
    signal,
  });
}

async function fetchJourneyDraft(
  journeyId: string,
  signal?: AbortSignal,
): Promise<JourneyDraftApiResponse> {
  return fetchJson<JourneyDraftApiResponse>(
    `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/draft`,
    { signal },
  );
}

async function fetchJourneyExecutionTiming(
  journeyId: string,
  signal?: AbortSignal,
): Promise<JourneyExecutionTimingResponse> {
  return fetchJson<JourneyExecutionTimingResponse>(
    `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}`,
    { signal },
  );
}

async function fetchCanvasMcpUiItems(
  journeyId: string,
  signal?: AbortSignal,
): Promise<CanvasMcpUiItem[]> {
  const payload = await fetchJson<{ items?: CanvasMcpUiItem[] }>(
    `${API_BASE_URL}/v1/visualization/canvas/${encodeURIComponent(journeyId)}`,
    { signal },
  );

  return Array.isArray(payload.items) ? payload.items : [];
}

function selectPreferredVisualization(
  payload: VisualizationApiResponse | { visualizations: VisualizationApiResponse[] },
): VisualizationApiResponse {
  const visualizations = (
    payload as { visualizations?: VisualizationApiResponse[] }
  ).visualizations;

  if (!Array.isArray(visualizations)) {
    return payload as VisualizationApiResponse;
  }

  const normalizedType = (value: string | undefined): string =>
    (value ?? "").trim().toLowerCase().replace(/_/g, "-");

  const preferred = visualizations.find(
    (item) => normalizedType(item.visualization_type) === "html",
  );
  if (preferred) return preferred;

  const markdown = visualizations.find(
    (item) => normalizedType(item.visualization_type) === "markdown",
  );
  if (markdown) return markdown;

  const sourceCode = visualizations.find((item) => {
    const type = normalizedType(item.visualization_type);
    return type === "source-code" || type === "app-url";
  });
  if (sourceCode) return sourceCode;

  if (visualizations.length === 0) {
    throw new Error("No visualization entries were returned for the given step.");
  }

  return visualizations[0];
}

async function fetchStepVisualization(
  stepId: string,
  signal?: AbortSignal,
): Promise<VisualizationApiResponse> {
  const payload = await fetchJson<
    VisualizationApiResponse | { visualizations: VisualizationApiResponse[] }
  >(`${API_BASE_URL}/v1/visualization/${encodeURIComponent(stepId)}`, {
    signal,
  });

  return selectPreferredVisualization(payload);
}

async function fetchStepEditPermission(
  stepId: string,
  signal?: AbortSignal,
): Promise<VisualizationEditPermissionResponse> {
  return fetchJson<VisualizationEditPermissionResponse>(
    `${API_BASE_URL}/v1/visualization/${encodeURIComponent(stepId)}/can-edit`,
    { signal },
  );
}

function assertIds(input: CanvasStepLandingInput): {
  chatId: string;
  journeyId: string;
  stepId: string;
} {
  const chatId = normalized(input.chatId);
  const journeyId = normalized(input.journeyId);
  const stepId = normalized(input.stepId);

  if (!chatId || !journeyId || !stepId) {
    throw new Error("chatId, journeyId, and stepId are all required.");
  }

  return { chatId, journeyId, stepId };
}

export async function buildCanvasStepLandingPlan(
  input: CanvasStepLandingInput,
): Promise<CanvasStepLandingPlan> {
  const { chatId, journeyId, stepId } = assertIds(input);

  const { chatSession, isArchivedChat } = await fetchChatSessionWithArchiveFallback(
    chatId,
    input.signal,
  );

  const isCollabChat = (chatSession.type ?? "").trim().toLowerCase() === "collab-chat";
  const isItsmRemediate =
    (chatSession.type ?? "").trim().toLowerCase() === "standard-chat" &&
    (chatSession.created_from ?? "").trim().toLowerCase() === "servicenow_remediate";

  const [
    chatHistory,
    journeyDraft,
    journeyExecutionTiming,
    canvasMcpUiItems,
    stepVisualization,
    stepEditPermission,
  ] = await Promise.all([
    fetchChatHistoryByScope(chatId, isArchivedChat, input.signal),
    fetchJourneyDraft(journeyId, input.signal),
    fetchJourneyExecutionTiming(journeyId, input.signal),
    fetchCanvasMcpUiItems(journeyId, input.signal),
    fetchStepVisualization(stepId, input.signal),
    isCollabChat ? fetchStepEditPermission(stepId, input.signal) : Promise.resolve(null),
  ]);

  const visualizationJourneyId = normalized(String(stepVisualization.journey_id ?? ""));
  if (visualizationJourneyId && visualizationJourneyId !== journeyId) {
    throw new Error(
      `stepId ${stepId} does not belong to journeyId ${journeyId}. Received journey ${visualizationJourneyId}.`,
    );
  }

  const stepName =
    typeof stepVisualization.step_name === "string"
      ? stepVisualization.step_name
      : undefined;

  const routeState: CanvasStepLandingRouteState = {
    sessionId: chatId,
    conversationTitle: chatSession.title ?? undefined,
    journey_ids: [journeyId],
    project_id: chatSession.project_id ?? "",
    projectId: chatSession.project_id ?? "",
    step_id: stepId,
    isViewTask: true,
    step_name: stepName,
    chatType: chatSession.type ?? undefined,
    created_from: chatSession.created_from ?? undefined,
    // ITSM remediate sessions use the dedicated AMS Dashboard tab which
    // renders AmsIncidentDashboard with proper journey/step view.
    ...(isItsmRemediate && {
      openAmsRemediateChat: true,
      amsChatSessionId: chatId,
    }),
  };

  return {
    // ITSM remediate: navigate to /playground (not /playground/{chatId}) so
    // the openAmsRemediateChat intent triggers the AMS Dashboard tab handler.
    routePath: isItsmRemediate
      ? ROUTE_PATHS.PLAYGROUND
      : `${ROUTE_PATHS.PLAYGROUND}/${chatId}`,
    routeState,
    resolvedIds: { chatId, journeyId, stepId },
    flags: {
      isArchivedChat,
      isCollabChat,
      isItsmRemediate,
    },
    data: {
      chatSession,
      chatHistory,
      journeyDraft,
      journeyExecutionTiming,
      canvasMcpUiItems,
      stepVisualization,
      stepEditPermission,
    },
  };
}

/**
 * Extract chat/journey/step IDs from a genwizard_step_output_received notification.
 * Prioritizes action_url query params, falls back to key_details and raw fields.
 */
export function extractGenWizardStepIds(notification: {
  action_url?: string;
  key_details?: Array<{ label: string; value: string }>;
  raw?: Record<string, unknown>;
}): { chatId: string; journeyId: string; stepId: string } | null {
  const keyDetailValue = (label: string): string => {
    return (
      notification.key_details
        ?.find((d) => d.label.toLowerCase().trim() === label.toLowerCase().trim())
        ?.value?.trim() ?? ""
    );
  };

  // Try parsing action_url first
  if (notification.action_url) {
    try {
      const url = new URL(notification.action_url, window.location.origin);
      const chatId = url.searchParams.get("chat_id")?.trim() ?? "";
      const journeyId = url.searchParams.get("journey_id")?.trim() ?? "";
      const stepId = url.searchParams.get("step_id")?.trim() ?? "";

      if (chatId && journeyId && stepId) {
        return { chatId, journeyId, stepId };
      }
    } catch {
      // Fall through to key_details / raw extraction
    }
  }

  // Fall back to key_details and raw fields
  const chatId = keyDetailValue("Chat ID") || String(notification.raw?.chat_id ?? "").trim();
  const journeyId =
    keyDetailValue("Journey ID") || String(notification.raw?.journey_id ?? "").trim();
  const stepId =
    keyDetailValue("Step ID") || String(notification.raw?.step_id ?? "").trim();

  if (chatId && journeyId && stepId) {
    return { chatId, journeyId, stepId };
  }

  return null;
}
