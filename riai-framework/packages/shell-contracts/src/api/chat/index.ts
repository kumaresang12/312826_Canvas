/**
 * @riai/canvas-contracts — Chat API domain
 *
 * Types and route constants for the RIAI chat-sessions API.
 * Import these in adapters and API clients rather than hard-coding strings.
 */

// ── Route constants ────────────────────────────────────────────────────────────

export const CHAT_ROUTES = {
  /** GET /v1/chat-sessions — list all user chat sessions */
  list: '/v1/chat-sessions',
  /** POST /v1/chat-sessions — create a new chat session */
  create: '/v1/chat-sessions',
  /** PUT /v1/chat-sessions/rename/{chatId} */
  rename: (chatId: string) => `/v1/chat-sessions/rename/${chatId}`,
  /** DELETE /v1/chat-sessions/{chatId} — soft-delete */
  delete: (chatId: string) => `/v1/chat-sessions/${chatId}`,
} as const;

// ── Entity types ───────────────────────────────────────────────────────────────

/**
 * A single chat session, as returned by GET /v1/chat-sessions.
 *
 * The `created_from` and `type` fields determine which sidebar section a chat
 * appears in:
 *   - created_from=null, type=null             → "Recent Chats"
 *   - created_from='servicenow_remediate'       → "ServiceNow Chats"
 *   - type='collab-chat'                        → "Collab Chats"
 *   - created_from='worklist'                   → hidden from all sidebar sections
 */
export interface ChatEntry {
  chat_id: string;
  project_id: string | null;
  title: string | null;
  /**
   * Provenance tag.
   * - null                    → regular chat
   * - 'servicenow_remediate'  → AMS remediate
   * - 'worklist'              → hidden from sidebar
   */
  created_from: string | null;
  /**
   * Chat variant.
   * - null          → regular or AMS chat
   * - 'collab-chat' → collaborative
   */
  type: string | null;
  journey_ids: string[];
  /** Opaque — passed through to navigation state for Canvas to consume. */
  journey_step_statuses?: unknown[];
  /** Opaque — per-step access metadata for collab chats. */
  collaboration?: unknown[];
  created_at: string;
  last_activity_at: string;
  status?: string;
}

// ── Payload types ──────────────────────────────────────────────────────────────

export interface CreateChatPayload {
  project_id?: string;
  journey_ids?: string[];
  created_from?: string;
}

export interface CreateChatResponse {
  chatId: string;
  projectId?: string | null;
}

export interface RenameChatPayload {
  title: string;
}
