/**
 * Shared types for the CRDT-based real-time document collaboration layer.
 *
 * Architecture overview:
 *  - Each step has a step_id = step_uuid.
 *  - useVisualizationCollaboration connects to WebSocket room: visualization:{step_id}
 *      • y-websocket provider handles CRDT sync (Y.Doc <→ server)
 *      • Binary Yjs state/update frames + JSON awareness (presence/cursors)
 *      • IndexedDB persists Y.Doc state locally
 *  - Monaco editor is bound to Y.Text via y-monaco MonacoBinding.
 *  - Content is persisted via PUT /v1/visualization/{step_id} (manual save).
 */

// ─── Connection ───────────────────────────────────────────────────────────────

export type CollabConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

// ─── Presence ─────────────────────────────────────────────────────────────────

export interface CollabParticipant {
  /** Backend user ID */
  userId: string;
  /** Display name */
  userName: string;
  /** CSS colour for cursor / avatar */
  color: string;
  /** Optional avatar URL for presence UI */
  avatarUrl?: string;
  /** Current caret location in the shared document (1-based) */
  cursorLine?: number;
  cursorColumn?: number;
  /** True when user currently has a non-collapsed selection */
  hasSelection?: boolean;
}

// ─── Save ─────────────────────────────────────────────────────────────────────

export type CollabSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface CollabSaveResult {
  success: boolean;
  savedAt?: string;
  error?: string;
}

// ─── Document state returned to consumers ────────────────────────────────────

export interface CollaborativeDocumentState {
  /** Current CRDT text content (derived from Y.Text) */
  content: string;
  /** Active collaborators including the local user */
  participants: CollabParticipant[];
  connectionStatus: CollabConnectionStatus;
  saveStatus: CollabSaveStatus;
  /** Persist the current content to the backend */
  save: (contentOverride?: string, docStateOverride?: string) => Promise<boolean>;
  /** Disconnect and clean up */
  disconnect: () => void;
}

// ─── WebSocket message shapes (JSON frames) ──────────────────────────────────

export interface CollabPresenceMessage {
  type: 'presence';
  users: CollabParticipant[];
}

export interface CollabSystemMessage {
  type: 'system';
  event: 'doc_loaded' | 'save_ack' | string;
  payload?: Record<string, unknown>;
}

export type CollabJsonMessage = CollabPresenceMessage | CollabSystemMessage;

// ─── REST response shapes ─────────────────────────────────────────────────────

export interface DocumentLoadResponse {
  doc_id: string;
  content: string;
  version: number;
  updated_at: string;
}

export interface DocumentSaveResponse {
  doc_id: string;
  saved_at: string;
  version: number;
}
