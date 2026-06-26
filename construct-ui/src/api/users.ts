function resolveApiBaseUrl(): string {
  const runtimeConfig =
    typeof window !== 'undefined'
      ? ((window as Window & { __RIAI_CONFIG__?: Record<string, string | undefined> })
          .__RIAI_CONFIG__ ?? {})
      : {};

  return (runtimeConfig.VITE_API_BASE_URL ?? import.meta.env.VITE_API_BASE_URL ?? '').replace(
    /\/$/, ''
  );
}

export async function createOrUpdateCurrentUser(): Promise<void> {
  const apiBaseUrl = resolveApiBaseUrl();
  if (!apiBaseUrl) {
    throw new Error('VITE_API_BASE_URL is not configured');
  }

  const response = await fetch(`${apiBaseUrl}/v1/users`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-Skip-Sso-Redirect': '1' },
  });
  if (!response.ok) {
    throw new Error(`POST /v1/users failed: ${response.status}`);
  }
}
