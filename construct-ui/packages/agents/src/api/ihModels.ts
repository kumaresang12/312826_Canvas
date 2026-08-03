/**
 * IH models API — mirrors web `fetchIhModels` (`GET /v1/ih-models`).
 *
 * Uses cookie credentials (BFF) like construct-ui `src/api/users.ts`.
 */

function getApiBaseUrl(): string {
  const cfg = (globalThis as { __CANVAS_CONFIG__?: Record<string, string> }).__CANVAS_CONFIG__ ?? {};
  const raw =
    cfg.VITE_CANVAS_API_URL ??
    cfg.VITE_API_BASE_URL ??
    (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_CANVAS_API_URL : undefined) ??
    (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_API_BASE_URL : undefined) ??
    '';
  return String(raw).replace(/\/$/, '');
}

/**
 * Model item as returned by GET /v1/ih-models.
 * Backend may return either strings or objects; callers should handle both.
 */
export type ModelItemFromApi =
  | string
  | { id?: string; label?: string; value?: string };

/**
 * Fetch available models from Integration Hub.
 * GET /v1/ih-models
 */
export async function fetchIhModels(): Promise<ModelItemFromApi[]> {
  const response = await fetch(`${getApiBaseUrl()}/v1/ih-models`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Accept-Language': 'en',
    },
  });

  if (!response.ok) {
    let errorMessage = `GET /v1/ih-models failed: ${response.status}`;
    try {
      const errorData = (await response.json()) as { detail?: string; message?: string };
      errorMessage = errorData.detail || errorData.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const responseData: unknown = await response.json();
  // IH API returns { object: "list", data: [...] }, or a bare array
  if (Array.isArray(responseData)) {
    return responseData as ModelItemFromApi[];
  }
  if (
    responseData &&
    typeof responseData === 'object' &&
    Array.isArray((responseData as { data?: unknown }).data)
  ) {
    return (responseData as { data: ModelItemFromApi[] }).data;
  }
  return [];
}
