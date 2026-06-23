const API_BASE = (import.meta.env.VITE_CANVAS_API_URL ?? '').replace(/\/$/, '');

export async function createOrUpdateCurrentUser(): Promise<void> {
  const response = await fetch(`${API_BASE}/v1/users`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-Skip-Sso-Redirect': '1' },
  });
  if (!response.ok) {
    throw new Error(`POST /v1/users failed: ${response.status}`);
  }
}
