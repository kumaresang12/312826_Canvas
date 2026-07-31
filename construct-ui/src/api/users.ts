// BFF base URL. Inlined from @riai/canvas-shell's internal auth/bff (not on its public API
// in 0.0.1). TODO: replace with `import { getApiBaseUrl } from '@riai/canvas-shell'` once the
// framework exports it (>= 0.0.2 — see the framework getApiBaseUrl PR).
function getApiBaseUrl(): string {
  const cfg = (globalThis as { __CANVAS_CONFIG__?: Record<string, string> }).__CANVAS_CONFIG__ ?? {};
  const raw = cfg.VITE_CANVAS_API_URL ?? import.meta.env.VITE_CANVAS_API_URL ?? '';
  return String(raw).replace(/\/$/, '');
}

export type AuthenticatedUser = {
  preferred_language: string | null;
};

type AuthMeResponse = {
  authenticated: boolean;
  user: AuthenticatedUser | null;
};

export async function createOrUpdateCurrentUser(): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/v1/users`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Accept-Language': 'en',
      'X-Skip-Sso-Redirect': '1',
    },
  });
  if (!response.ok) {
    throw new Error(`POST /v1/users failed: ${response.status}`);
  }
}

export async function getCurrentAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  const response = await fetch(`${getApiBaseUrl()}/v1/auth/me`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      'X-Skip-Sso-Redirect': '1',
    },
  });
  if (!response.ok) {
    throw new Error(`GET /v1/auth/me failed: ${response.status}`);
  }
  const payload = (await response.json()) as AuthMeResponse;
  return payload.authenticated ? payload.user : null;
}

export async function updateCurrentUserPreferredLanguage(
  preferredLanguage: string,
): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/v1/users/me`, {
    method: 'PUT',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': preferredLanguage,
      'X-Skip-Sso-Redirect': '1',
    },
    body: JSON.stringify({ preferred_language: preferredLanguage }),
  });
  if (!response.ok) {
    throw new Error(`PUT /v1/users/me failed: ${response.status}`);
  }
}
