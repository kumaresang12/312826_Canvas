import { API_BASE_URL, authFetch } from './auth-fetch';

import { getConfig } from '../config/runtime';
import {
  getMockClientBrandingResponse,
  shouldUseMockBrandingOnly,
} from '../mocks/clientBrandingFixtures';
import type { ClientBrandingApiResponse } from '../theme/brandingApiTypes';
import { resolveClientBrandingPresetId } from '../theme/clientBrandingPresets';
import { mapApiBrandingResponse } from '../theme/mapApiBrandingResponse';
import type { ApiThemeTokens, ClientBrandingPresetId } from '../theme/types';

const BRANDING_CACHE_PREFIX = 'branding-api-cache:';

function getBrandingEndpoint(tenantId: string): string {
  const customPath = getConfig('VITE_BRANDING_API_PATH');
  const path =
    customPath && customPath.trim() !== ''
      ? customPath.trim()
      : '/v1/branding/config';

  const url = new URL(
    path.startsWith('http') ? path : `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`,
  );
  url.searchParams.set('tenant_id', tenantId);
  return url.toString();
}

function readCachedBranding(tenantId: string): ApiThemeTokens | null {
  try {
    const raw = sessionStorage.getItem(`${BRANDING_CACHE_PREFIX}${tenantId}`);
    if (!raw) return null;
    return mapApiBrandingResponse(JSON.parse(raw) as ClientBrandingApiResponse);
  } catch {
    return null;
  }
}

function writeCachedBranding(tenantId: string, response: ClientBrandingApiResponse): void {
  try {
    sessionStorage.setItem(
      `${BRANDING_CACHE_PREFIX}${tenantId}`,
      JSON.stringify(response),
    );
  } catch {
    // ignore quota errors
  }
}

function loadMockBrandingTokens(
  tenantId: string,
  presetId?: ClientBrandingPresetId | null,
): ApiThemeTokens | null {
  const resolvedPreset = presetId ?? resolveClientBrandingPresetId();
  const payload = getMockClientBrandingResponse(tenantId, resolvedPreset);
  console.info('[BrandingAPI] Using in-app mock branding fixture.', {
    tenantId,
    presetId: resolvedPreset,
  });
  return mapApiBrandingResponse(payload);
}

function resolveMockOrCachedFallback(
  tenantId: string,
  presetId?: ClientBrandingPresetId | null,
): ApiThemeTokens | null {
  if (import.meta.env.DEV || shouldUseMockBrandingOnly()) {
    return loadMockBrandingTokens(tenantId, presetId);
  }
  return readCachedBranding(tenantId);
}

/**
 * Fetch client branding from API and map to theme tokens.
 * Falls back to in-app mock fixtures in dev (or when VITE_USE_MOCK_BRANDING=true).
 */
export async function fetchClientBrandingTokens(
  tenantId: string,
  presetId?: ClientBrandingPresetId | null,
): Promise<ApiThemeTokens | null> {
  if (shouldUseMockBrandingOnly()) {
    return loadMockBrandingTokens(tenantId, presetId);
  }

  if (!API_BASE_URL) {
    return resolveMockOrCachedFallback(tenantId, presetId);
  }

  try {
    const response = await authFetch(getBrandingEndpoint(tenantId), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      console.warn('[BrandingAPI] Non-OK response, trying mock/cache fallback.', {
        status: response.status,
        tenantId,
      });
      return resolveMockOrCachedFallback(tenantId, presetId);
    }

    const payload = (await response.json()) as ClientBrandingApiResponse;
    writeCachedBranding(tenantId, payload);
    return mapApiBrandingResponse(payload);
  } catch (error) {
    console.warn('[BrandingAPI] Fetch failed, trying mock/cache fallback.', {
      tenantId,
      error,
    });
    return resolveMockOrCachedFallback(tenantId, presetId);
  }
}

/** Whether this tenant should load branding overrides from the API (or mock). */
export function shouldLoadBrandingFromApi(tenantId: string): boolean {
  if (shouldUseMockBrandingOnly()) return true;
  if (tenantId === 'client') return true;
  const flag = getConfig('VITE_BRANDING_FROM_API');
  return flag === 'true' || flag === '1';
}

export {
  getMockClientBrandingResponse,
  MOCK_CLIENT_BRANDING_PARTIAL,
  MOCK_CLIENT_BRANDING_RESPONSE,
  shouldUseMockBrandingOnly,
} from '../mocks/clientBrandingFixtures';
