import { getApiBaseUrl } from './getApiBaseUrl';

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
