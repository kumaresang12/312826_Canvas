import { getApiBaseUrl } from '../../../riai-framework/packages/shell/src/auth/bff';

export async function createOrUpdateCurrentUser(): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/v1/users`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-Skip-Sso-Redirect': '1' },
  });
  if (!response.ok) {
    throw new Error(`POST /v1/users failed: ${response.status}`);
  }
}
