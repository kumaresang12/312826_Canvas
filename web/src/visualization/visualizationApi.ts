import type { VisualizationListApiResponse } from "../api/session-api";
import type { VisualizationApiResponse } from "../api/session-api";
import { API_BASE_URL, authFetch } from "../api/auth-fetch";

/**
 * Single HTTP entry point for GET /v1/journeys/{journey_id}/visualization/{step_id}.
 * UI and hooks must use visualizationCache — not this function directly.
 */
export async function fetchStepVisualizations(
  stepId: string,
  journeyId: string,
  signal?: AbortSignal,
): Promise<VisualizationListApiResponse> {
  const response = await authFetch(
    `${API_BASE_URL}/v1/journeys/${encodeURIComponent(journeyId)}/visualization/${encodeURIComponent(stepId)}`,
    {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
    },
  );

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data = (await response.json()) as
    | VisualizationApiResponse
    | VisualizationListApiResponse;

  if ("visualizations" in data && Array.isArray(data.visualizations)) {
    return data as VisualizationListApiResponse;
  }

  return { visualizations: [data as VisualizationApiResponse] };
}
