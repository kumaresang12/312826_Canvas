/**
 * Journey Versioning API hooks
 *
 * Provides hooks for version restore/exit and versioned history.
 * Uses BFF cookie auth (credentials: 'include') — getToken() returning null is correct.
 *
 * Endpoints:
 *   POST   /v1/journeys/{journeyId}/versions/{versionId}/restore
 *   DELETE /v1/journeys/{journeyId}/versions/active
 *   GET    /v1/journeys/{journeyId}/history?version_id={versionId}
 */

import { useCallback } from 'react';
import { getApiBaseUrl } from '../../../riai-framework/packages/shell/src/auth/bff';

// ─── Response types ───────────────────────────────────────────────────────────

export interface JourneyRestoreVersionResponse {
  version_id: string;
  journey_version_id: string;
  version_number: number;
  flow_json: Record<string, unknown> | null;
  execution_payload: Record<string, unknown> | null;
  anchor_sequence: number | null;
  label: string | null;
}

export interface JourneyHistoryMessage {
  message_id: string;
  chat_id: string;
  role: string;
  content: string;
  sequence_number: number | null;
  restored_from_version_id: string | null;
  timestamp: string | null;
  [key: string]: unknown;
}

export interface JourneyHistoryGap {
  anchor_sequence: number;
  hidden_count: number;
}

export interface JourneyHistoryResponse {
  messages: JourneyHistoryMessage[];
  mode: 'oc' | 'version';
  gap: JourneyHistoryGap | null;
}

// ─── Hooks ───────────────────────────────────────────────────────────────────

/**
 * Restore a journey to a specific version.
 * POST /v1/journeys/{journeyId}/versions/{versionId}/restore
 *
 * Returns the version snapshot including flow_json for canvas state restoration.
 */
export function useRestoreJourneyVersion() {
  return useCallback(
    async (
      journeyId: string,
      versionId: string,
    ): Promise<JourneyRestoreVersionResponse> => {
      const response = await fetch(
        `${getApiBaseUrl()}/v1/journeys/${encodeURIComponent(journeyId)}/versions/${encodeURIComponent(versionId)}/restore`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            Accept: 'application/json',
            'X-Skip-Sso-Redirect': '1',
          },
        },
      );

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData: unknown = await response.json();
          if (
            errorData &&
            typeof errorData === 'object' &&
            ('detail' in errorData || 'message' in errorData)
          ) {
            const d = errorData as Record<string, unknown>;
            errorMessage = String(d['detail'] ?? d['message'] ?? errorMessage);
          }
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return (await response.json()) as JourneyRestoreVersionResponse;
    },
    [],
  );
}

/**
 * Exit version restore mode for a journey (return to original conversation).
 * DELETE /v1/journeys/{journeyId}/versions/active
 *
 * Returns void (204 No Content on success).
 */
export function useExitVersionRestore() {
  return useCallback(async (journeyId: string): Promise<void> => {
    const response = await fetch(
      `${getApiBaseUrl()}/v1/journeys/${encodeURIComponent(journeyId)}/versions/active`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-Skip-Sso-Redirect': '1' },
      },
    );

    if (!response.ok && response.status !== 204) {
      let errorMessage = `HTTP error ${response.status}`;
      try {
        const errorData: unknown = await response.json();
        if (
          errorData &&
          typeof errorData === 'object' &&
          ('detail' in errorData || 'message' in errorData)
        ) {
          const d = errorData as Record<string, unknown>;
          errorMessage = String(d['detail'] ?? d['message'] ?? errorMessage);
        }
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }
  }, []);
}

/**
 * Fetch versioned journey history.
 * GET /v1/journeys/{journeyId}/history?version_id={versionId}
 *
 * When versionId is provided, returns messages scoped to that version context.
 * When omitted, returns original conversation (OC) messages.
 */
export function useGetJourneyHistory() {
  return useCallback(
    async (
      journeyId: string,
      versionId?: string,
    ): Promise<JourneyHistoryResponse> => {
      const url = new URL(
        `${getApiBaseUrl()}/v1/journeys/${encodeURIComponent(journeyId)}/history`,
      );
      if (versionId) {
        url.searchParams.set('version_id', versionId);
      }

      const response = await fetch(url.toString(), {
        method: 'GET',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'X-Skip-Sso-Redirect': '1',
        },
      });

      if (!response.ok) {
        let errorMessage = `HTTP error ${response.status}`;
        try {
          const errorData: unknown = await response.json();
          if (
            errorData &&
            typeof errorData === 'object' &&
            ('detail' in errorData || 'message' in errorData)
          ) {
            const d = errorData as Record<string, unknown>;
            errorMessage = String(d['detail'] ?? d['message'] ?? errorMessage);
          }
        } catch {
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      return (await response.json()) as JourneyHistoryResponse;
    },
    [],
  );
}
