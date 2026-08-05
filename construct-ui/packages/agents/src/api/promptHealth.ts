/**
 * Prompt health API — mirrors web Simple builder
 * (`POST ${API_BASE_URL}/v1/agents/prompt-health` via authFetch).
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

export type PromptHealthApiFlags = {
  clarity: boolean;
  boundaries: boolean;
  escalation: boolean;
  tone: boolean;
  audience: boolean;
};

/** Response shape from POST /v1/agents/prompt-health (backend PromptHealthResponse). */
export type PromptHealthApiResponse = {
  score: number;
  score_label: string;
  rating: string;
  flags: PromptHealthApiFlags;
  effective_instructions: string;
};

export type FetchPromptHealthParams = {
  instructions: string;
  tone?: string;
  style?: string;
};

/**
 * Assess prompt health via backend LLM endpoint.
 * Same contract as web `Instructions.tsx` authFetch call.
 */
export async function fetchPromptHealth(
  params: FetchPromptHealthParams,
): Promise<PromptHealthApiResponse> {
  const response = await fetch(`${getApiBaseUrl()}/v1/agents/prompt-health`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': 'en',
    },
    body: JSON.stringify({
      instructions: params.instructions,
      ...(params.tone ? { tone: params.tone } : {}),
      ...(params.style ? { style: params.style } : {}),
    }),
  });

  if (!response.ok) {
    throw new Error(`POST /v1/agents/prompt-health failed: ${response.status}`);
  }

  return (await response.json()) as PromptHealthApiResponse;
}
