// BFF base URL. Inlined from @riai/canvas-shell's internal auth/bff (not on its public API
// in 0.0.1). TODO: replace with `import { getApiBaseUrl } from '@riai/canvas-shell'` once the
// framework exports it (>= 0.0.2 — see the framework getApiBaseUrl PR).
function getApiBaseUrl(): string {
  const cfg = (globalThis as { __CANVAS_CONFIG__?: Record<string, string> }).__CANVAS_CONFIG__ ?? {};
  const raw = cfg.VITE_CANVAS_API_URL ?? import.meta.env.VITE_CANVAS_API_URL ?? '';
  return String(raw).replace(/\/$/, '');
}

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
