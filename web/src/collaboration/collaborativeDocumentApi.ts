/**
 * REST helpers for the collaborative editing via visualization endpoints.
 *
 * Backend routes:
 *   GET  /v1/visualization/{step_id}   — load initial markdown state
 *   PUT  /v1/visualization/{step_id}   — persist edited markdown (manual save)
 */

import { getConfig } from '../config/runtime';
import type { VisualizationApiResponse } from '../api/session-api';

const API_BASE_URL = () => getConfig('VITE_API_BASE_URL');

function authHeaders(token: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function parseError(response: Response): Promise<string> {
  try {
    const body = await response.json() as { detail?: string; message?: string };
    return body.detail ?? body.message ?? `HTTP ${response.status}`;
  } catch {
    return response.statusText || `HTTP ${response.status}`;
  }
}

export interface VisualizationSaveResponse {
  visualization_id: string;
  step_id: string;
  version: number;
  updated_at: string;
}

/**
 * Load the current visualization (markdown) for a given step_uuid.
 * Returns null if no visualization exists yet for the step.
 */
export async function loadDocument(
  stepId: string,
  token: string
): Promise<{ content: string; version: number } | null> {
  const response = await fetch(
    `${API_BASE_URL()}/v1/visualization/${encodeURIComponent(stepId)}`,
    {
      method: 'GET',
      headers: authHeaders(token),
    }
  );

  if (response.status === 404) return null;

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  const data = await response.json() as { visualizations?: VisualizationApiResponse[] };
  
  // Extract the markdown visualization from the list (prefer the latest one)
  const visualizations = Array.isArray(data.visualizations) ? data.visualizations : [];
  const markdownVis = visualizations.find((v) => v.visualization_type === 'markdown');
  
  if (!markdownVis) return null;

  // Extract content from the visualization data.
  // Backend stores edited markdown under data.visualization_output (see save_edited_visualization).
  // Fall back to other common field names for backward compat.
  const d = markdownVis.data as Record<string, unknown>;
  const markdownContent =
    (d?.visualization_output as string) ||
    (d?.content as string) ||
    (d?.markdown as string) ||
    '';

  return {
    content: typeof markdownContent === 'string' ? markdownContent : '',
    version: typeof markdownVis.version === 'number' ? markdownVis.version : 0,
  };
}

export interface SaveDocumentPayload {
  content: string;
  version: number;
  journeyId?: string;
  messageId?: string;
  docState?: string;
}

/**
 * Save (PUT) the edited markdown content for a given step_uuid.
 * Called on manual save (Save button click).
 */
export async function saveDocument(
  stepId: string,
  content: string,
  token: string,
  payload?: SaveDocumentPayload
): Promise<VisualizationSaveResponse> {
  const body = {
    content,
    version: payload?.version ?? 0,
    journey_id: payload?.journeyId ?? null,
    message_id: payload?.messageId ?? null,
    doc_state: payload?.docState ?? null,
  };

  const response = await fetch(
    `${API_BASE_URL()}/v1/visualization/${encodeURIComponent(stepId)}`,
    {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }
  );

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  const result = await response.json() as {
    visualization_id?: string;
    step_id?: string;
    version?: number;
    created_at?: string;
  };

  return {
    visualization_id: result.visualization_id || '',
    step_id: result.step_id || stepId,
    version: result.version ?? 1,
    // Backend returns created_at (append-only rows); fall back to now.
    updated_at: result.created_at || new Date().toISOString(),
  };
}
