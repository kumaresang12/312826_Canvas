import {
  buildClientBrandingApiResponse,
  DEFAULT_CLIENT_BRANDING_PRESET_ID,
  resolveClientBrandingPresetId,
} from '../theme/clientBrandingPresets';
import type { ClientBrandingApiResponse } from '../theme/brandingApiTypes';
import type { ClientBrandingPresetId } from '../theme/types';

/**
 * In-app mock branding API payloads for local / QA testing.
 *
 * Enable mock-only mode (skip real API):
 *   VITE_USE_MOCK_BRANDING=true
 *
 * Select client palette preset:
 *   VITE_CLIENT_BRANDING_PRESET=earth-tones
 *   localStorage app-client-branding-preset
 *
 * Presets live in theme/clientBrandingPresets.ts.
 */

export const MOCK_CLIENT_BRANDING_RESPONSE: ClientBrandingApiResponse =
  buildClientBrandingApiResponse(DEFAULT_CLIENT_BRANDING_PRESET_ID);

/** Partial payload — only primary brand color (merge / override testing). */
export const MOCK_CLIENT_BRANDING_PARTIAL: ClientBrandingApiResponse = {
  branding_style: 'flat',
  brand: {
    teal: '#9AB17A',
  },
  colors: {
    primary: '#9AB17A',
    border_focus: '#9AB17A',
  },
};

const MOCK_BY_TENANT: Record<string, ClientBrandingApiResponse> = {
  client: MOCK_CLIENT_BRANDING_RESPONSE,
  'client-partial': MOCK_CLIENT_BRANDING_PARTIAL,
};

/** Use mock fixtures instead of calling the real branding API. */
export function shouldUseMockBrandingOnly(): boolean {
  const flag = import.meta.env.VITE_USE_MOCK_BRANDING;
  return flag === 'true' || flag === '1';
}

/** Resolve mock API response for a tenant and optional client preset. */
export function getMockClientBrandingResponse(
  tenantId: string,
  presetId?: ClientBrandingPresetId | null,
): ClientBrandingApiResponse {
  if (tenantId === 'client' || tenantId.startsWith('client')) {
    const resolvedPreset = presetId ?? resolveClientBrandingPresetId();
    return buildClientBrandingApiResponse(resolvedPreset);
  }
  return MOCK_BY_TENANT[tenantId] ?? MOCK_CLIENT_BRANDING_RESPONSE;
}
