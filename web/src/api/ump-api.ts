/**
 * UMP API client for Canvas web.
 *
 * Reads UMP_API_URL from runtime config (VITE_UMP_API_URL).
 * Falls back to http://localhost:8002 for local dev.
 * Auth is deferred to 0.2 — these calls include the Keycloak token via the
 * Authorization header when present, but the UMP API doesn't validate it yet.
 */

import { getAccessToken } from '../auth/authUtils';
import { getConfig } from '../config/runtime';
import type { Brief } from '../types/brief';

function umpBase(): string {
  try {
    return getConfig('VITE_UMP_API_URL') || 'http://localhost:8002';
  } catch {
    return import.meta.env.VITE_UMP_API_URL || 'http://localhost:8002';
  }
}

/** Exported for pages that need to build absolute UMP API URLs (e.g. AG-UI stream). */
export function getUmpBaseUrl(): string {
  return umpBase();
}

// Dev-only stub Bearer — UMP API's auth gate still requires an
// Authorization header even when UMP_AUTH_STUB=1 is set on the backend.
// The signature isn't verified in stub mode but the JWT shape + claims
// must be present (groups for require_marketeer_group).
//
// The entire helper is wrapped in `if (import.meta.env.DEV)` so it is
// syntactically excluded from production bundles, rather than relying on
// Vite tree-shaking. Anyone reading the prod bundle source will not see
// the hardcoded `sub: amara@being.com` claim or the `groups` literal.
// (Sergio review on PR #486.)
function authHeaders(): Record<string, string> {
  let token: string | null = null;
  try {
    token = getAccessToken();
  } catch {
    // getAccessToken may throw if no Keycloak instance is wired up; fall through.
  }
  if (import.meta.env.DEV) {
    if (!token && import.meta.env.VITE_AUTH_BYPASS === 'true') {
      const enc = (s: string) =>
        btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const header = enc('{"alg":"none","typ":"JWT"}');
      const payload = enc(
        JSON.stringify({
          sub: 'amara@being.com',
          realm_access: { roles: ['planner'] },
          groups: ['312826-RIAI-ump-N-marketeer'],
        }),
      );
      token = `${header}.${payload}.sig`;
    }
  }
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Exported for the AG-UI stream hook so it can attach the same Bearer.
export function umpAuthHeaders(): Record<string, string> {
  return authHeaders();
}

// Tenant header — UMP API REST routes 404 silently when this is missing
// because `_resolve_tenant` falls back to "demo" and the brief is owned
// by a different tenant.
//
// Single source of truth: this module owns the active tenant slug. Both
// the REST helpers (umpFetch) and the AG-UI stream hook
// (useBriefStream → umpStreamHeaders) read from here so REST + stream
// paths can never disagree. Multi-tenant callers (UmpBriefEditPage and
// any future selector) call `setUmpTenantId(slug)` to switch context.
//
// Default is 'being-global' to match the seeded demo data; production
// callers MUST set this explicitly once tenant selection is real
// (TODO(RIAI-3656)).
const DEFAULT_TENANT = 'being-global';
let activeTenantId: string = DEFAULT_TENANT;

/** Update the tenant slug used by every REST helper + the AG-UI stream. */
export function setUmpTenantId(tenantId: string): void {
  if (!tenantId) return;
  activeTenantId = tenantId;
}

/** Read the currently active tenant slug. Useful for diagnostics + the
 *  AG-UI stream hook which needs to send the same `X-Tenant-ID`. */
export function getUmpTenantId(): string {
  return activeTenantId;
}

/** Tenant + auth headers, used by the AG-UI stream subscriber so it
 *  shares exactly the same headers REST does. */
export function umpStreamHeaders(): Record<string, string> {
  return { 'X-Tenant-ID': activeTenantId, ...authHeaders() };
}

// AG-UI stream emits brief ids as `brief-<32hex no dashes>` (see
// agui_routes.py snapshot serialization), but REST endpoints lookup by
// `brief-<uuid with dashes>`. Reformat at the API-client seam so callers
// don't have to think about it.
function normaliseBriefId(id: string): string {
  const m = id.match(/^brief-([0-9a-f]{32})$/i);
  if (!m) return id;
  const h = m[1];
  return `brief-${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

async function umpFetch(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`${umpBase()}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Tenant-ID': activeTenantId,
      ...authHeaders(),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`UMP ${init?.method ?? 'GET'} ${path} failed ${res.status}: ${text}`);
  }
  return res;
}

export async function createBrief(prompt: string, projectId: string): Promise<Brief> {
  const res = await umpFetch('/v1/briefs', {
    method: 'POST',
    body: JSON.stringify({ prompt, projectId }),
  });
  return res.json() as Promise<Brief>;
}

export async function getBrief(id: string): Promise<Brief> {
  const res = await umpFetch(`/v1/briefs/${normaliseBriefId(id)}`);
  return res.json() as Promise<Brief>;
}

export async function patchBrief(id: string, updates: Partial<Brief>): Promise<Brief> {
  const res = await umpFetch(`/v1/briefs/${normaliseBriefId(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return res.json() as Promise<Brief>;
}

export async function submitBrief(id: string): Promise<{ id: string; state: 'InReview' }> {
  // AIP-136 colon-verb action endpoint.
  const res = await umpFetch(`/v1/briefs/${normaliseBriefId(id)}:submit`, { method: 'POST' });
  return res.json() as Promise<{ id: string; state: 'InReview' }>;
}

export async function listProjectBriefs(projectId: string): Promise<Brief[]> {
  const res = await umpFetch(`/v1/projects/${projectId}/briefs`);
  return res.json() as Promise<Brief[]>;
}

/**
 * SC-2: Submit clarifying answer when NLP confidence < 0.70.
 * Updates brief.type to the confirmed type and raises typeConfidence to 0.95.
 *
 * Backend: POST /v1/briefs/{id}:clarify (AIP-136 colon-verb, paired with
 * `/v1/briefs/{id}:submit`). Provided by UMP PR #12 (RIAI-4147 backend).
 *
 * The call site (UmpBriefNewPage.handleProceed) wraps this in try/catch and
 * continues on failure, so a 404 against an older UMP build is non-fatal:
 * the brief proceeds with the NLP-classified type.
 */
export async function clarifyBrief(
  id: string,
  answer: string,
  selectedType: Brief['type'],
): Promise<Brief> {
  const res = await umpFetch(`/v1/briefs/${normaliseBriefId(id)}:clarify`, {
    method: 'POST',
    body: JSON.stringify({ answer, selectedType }),
  });
  return res.json() as Promise<Brief>;
}

// ─── WRT-3 Work Orchestration Chatbot — RIAI-4684 / RIAI-4686 ────────────────

/**
 * Active section context sent on every chat request.
 *
 * sectionId must be one of Raziya's supported values (RIAI-4686 models.py):
 *   audience-strategy | kpi-review | channel-mix | budget-planning | workflow-overview
 */
export interface WrtSectionContext {
  sectionId:
    | 'audience-strategy'
    | 'kpi-review'
    | 'channel-mix'
    | 'budget-planning'
    | 'workflow-overview';
  sectionName: string;
  campaignName: string;
  data: Record<string, unknown>;
}

export interface WrtChatRequest {
  message: string;
  sectionContext: WrtSectionContext;
  maxTokens?: number;
  /** Logging-only — single-turn endpoint, no server-side history (RIAI-3702) */
  conversationId: string | null;
  /**
   * True when the active sectionId changed since the last message (RIAI-4685).
   * Lets Raziya's agent reset its context window instead of carrying forward
   * stale section data from the previous section.
   */
  scopeChanged?: boolean;
}

/** Callbacks for the SSE stream from POST /v1/section-chat/chat */
export interface SectionChatCallbacks {
  /** Called for each TEXT_MESSAGE_CHUNK token */
  onToken: (token: string) => void;
  /** Called once on RUN_FINISHED — normal completion */
  onDone: (finishReason: 'stop' | 'length') => void;
  /** Called on RUN_ERROR — stream ends after this */
  onError: (code: string, message: string) => void;
}

/**
 * POST /v1/section-chat/chat — RIAI-4686 (Raziya).
 *
 * Streams AG-UI SSE events:
 *   RUN_STARTED → TEXT_MESSAGE_CHUNK* → RUN_FINISHED | RUN_ERROR → [DONE]
 *
 * Token text arrives in `event.content` (not `event.token`).
 * Single-turn only — no server-side conversation history.
 */
export async function sectionChat(
  payload: WrtChatRequest,
  callbacks: SectionChatCallbacks,
): Promise<void> {
  const res = await fetch(`${umpBase()}/v1/section-chat/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      'X-Tenant-ID': activeTenantId,
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`Section chat ${res.status}: ${text}`);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('No response body from section-chat');

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6).trim();
      if (data === '[DONE]') return;

      try {
        const event = JSON.parse(data) as {
          type: string;
          content?: string;
          finishReason?: string;
          code?: string;
          message?: string;
        };
        if (event.type === 'TEXT_MESSAGE_CHUNK' && event.content) {
          callbacks.onToken(event.content);
        } else if (event.type === 'RUN_FINISHED') {
          callbacks.onDone(
            event.finishReason === 'length' ? 'length' : 'stop',
          );
        } else if (event.type === 'RUN_ERROR') {
          callbacks.onError(
            event.code ?? 'INTERNAL_ERROR',
            event.message ?? 'Unknown error',
          );
        }
      } catch {
        // skip malformed SSE line
      }
    }
  }
}
