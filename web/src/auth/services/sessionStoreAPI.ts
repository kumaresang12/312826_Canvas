import { getConfig } from '../../config/runtime';

import type { TokenData } from '../types';

interface SessionTokenResponse {
  access_token: string;
  refresh_token: string;
  id_token: string;
  expires_in: number;
  expires_at: number;
}

const API_BASE_URL = getConfig('VITE_API_BASE_URL');

function toTokenData(payload: SessionTokenResponse): TokenData {
  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    idToken: payload.id_token,
    expiresIn: payload.expires_in,
  };
}

export async function persistSessionTokens(tokens: TokenData): Promise<TokenData> {
  const response = await fetch(`${API_BASE_URL}/v1/auth/session`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      id_token: tokens.idToken,
      expires_in: tokens.expiresIn,
    }),
  });

  if (!response.ok) {
    throw new Error('Failed to persist auth session');
  }

  return toTokenData((await response.json()) as SessionTokenResponse);
}

export async function loadSessionTokens(): Promise<TokenData | null> {
  const response = await fetch(`${API_BASE_URL}/v1/auth/session`, {
    method: 'GET',
    credentials: 'include',
  });

  if (response.status === 401 || response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error('Failed to load auth session');
  }

  return toTokenData((await response.json()) as SessionTokenResponse);
}

export async function refreshSessionTokens(): Promise<TokenData> {
  const response = await fetch(`${API_BASE_URL}/v1/auth/session/refresh`, {
    method: 'POST',
    credentials: 'include',
  });

  if (!response.ok) {
    throw new Error('Failed to refresh auth session');
  }

  return toTokenData((await response.json()) as SessionTokenResponse);
}

export async function clearSessionTokens(): Promise<void> {
  await fetch(`${API_BASE_URL}/v1/auth/session`, {
    method: 'DELETE',
    credentials: 'include',
  });
}
