/**
 * Journey Versioning API hooks — construct-ui
 *
 * Aligned with the Phase 3 versioning API (replaces old restore/exit/history endpoints).
 * Uses BFF cookie auth (credentials: 'include') — getToken() returning null is correct.
 *
 * Endpoints:
 *   GET    /v1/chat-sessions/{chatId}/versions/{versionId}/history
 *   GET    /v1/journeys/{journeyId}/versions/{versionId}/draft
 *   POST   /v1/journeys/{journeyId}/versions/{versionId}/commit
 *   DELETE /v1/journeys/{journeyId}/versions/{versionId}/discard
 */

import { useCallback } from 'react';

// BFF base URL. Inlined from @riai/canvas-shell's internal auth/bff (not on its public API
// in 0.0.1). TODO: replace with `import { getApiBaseUrl } from '@riai/canvas-shell'` once the
// framework exports it (>= 0.0.2 — see the framework getApiBaseUrl PR).
function getApiBaseUrl(): string {
  const cfg = (globalThis as { __CANVAS_CONFIG__?: Record<string, string> }).__CANVAS_CONFIG__ ?? {};
  const raw = cfg.VITE_CANVAS_API_URL ?? import.meta.env.VITE_CANVAS_API_URL ?? '';
  return String(raw).replace(/\/$/, '');
}

// ─── Response types ───────────────────────────────────────────────────────────

export interface JourneyVersionItem {
  journey_version_id: string;
  version_seq: number;
  label: string | null;
  anchor_msg_seq: number | null;
  created_at: string;
}

export interface VersionHistoryMessage {
  message_id: string;
  chat_id: string;
  role: string;
  content: string;
  type: string | null;
  version_id: string | null;
  is_draft: boolean;
  version_tag: string | null;
  msg_seq: number | null;
  created_at: string;
  [key: string]: unknown;
}

export interface VersionHistoryResponse {
  messages: VersionHistoryMessage[];
  mode: 'oc' | 'version';
}

export interface JourneyDraftResponse {
  draft_id: string;
  journey_id: string;
  flow_json: Record<string, unknown> | null;
  execution_payload: Record<string, unknown> | null;
  version_tag: string | null;
  created_at: string;
  updated_at: string;
}

// ─── Shared fetch helper ──────────────────────────────────────────────────────

async function apiFetch<T>(
  url: string,
  init: RequestInit,
): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    headers: { Accept: 'application/json', 'X-Skip-Sso-Redirect': '1' },
    ...init,
  });

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`;
    try {
      const errorData: unknown = await response.json();
      if (errorData && typeof errorData === 'object') {
        const d = errorData as Record<string, unknown>;
        errorMessage = String(d['detail'] ?? d['message'] ?? errorMessage);
      }
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

// ─── Hooks ───────────────────────────────────────────────────────────────────

/**
 * Fetch lineage-reconstructed message history for a version.
 * GET /v1/chat-sessions/{chatId}/versions/{versionId}/history
 */
export function useGetVersionHistory() {
  return useCallback(
    (chatId: string, versionId: string): Promise<VersionHistoryResponse> =>
      apiFetch(
        `${getApiBaseUrl()}/v1/chat-sessions/${encodeURIComponent(chatId)}/versions/${encodeURIComponent(versionId)}/history`,
        { method: 'GET' },
      ),
    [],
  );
}

/**
 * Fetch the draft snapshot (flow JSON) pinned to a version.
 * GET /v1/journeys/{journeyId}/versions/{versionId}/draft
 */
export function useGetVersionDraft() {
  return useCallback(
    (journeyId: string, versionId: string): Promise<JourneyDraftResponse> =>
      apiFetch(
        `${getApiBaseUrl()}/v1/journeys/${encodeURIComponent(journeyId)}/versions/${encodeURIComponent(versionId)}/draft`,
        { method: 'GET' },
      ),
    [],
  );
}

/**
 * Commit a version's draft messages into a new committed version.
 * POST /v1/journeys/{journeyId}/versions/{versionId}/commit
 */
export function useCommitVersionDraft() {
  return useCallback(
    (journeyId: string, versionId: string): Promise<JourneyVersionItem> =>
      apiFetch(
        `${getApiBaseUrl()}/v1/journeys/${encodeURIComponent(journeyId)}/versions/${encodeURIComponent(versionId)}/commit`,
        { method: 'POST' },
      ),
    [],
  );
}

/**
 * Discard uncommitted draft messages for a version.
 * DELETE /v1/journeys/{journeyId}/versions/{versionId}/discard
 */
export function useDiscardVersionChanges() {
  return useCallback(
    (journeyId: string, versionId: string): Promise<void> =>
      apiFetch(
        `${getApiBaseUrl()}/v1/journeys/${encodeURIComponent(journeyId)}/versions/${encodeURIComponent(versionId)}/discard`,
        { method: 'DELETE' },
      ),
    [],
  );
}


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
