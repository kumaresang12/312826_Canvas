/**
 * @riai/canvas-contracts — Favorites API domain types.
 *
 * Route constants live in @riai/canvas-shell (BFF routing is a shell concern).
 */

// ── Entity types ───────────────────────────────────────────────────────────────

/** A favorited entity as returned by GET /v1/favorites. */
export interface FavoriteEntry {
  entity_type: 'project' | 'chat_session' | 'agent' | 'tool' | 'marketplace';
  project_id: string | null;
  chat_session_id: string | null;
  is_favorite: boolean;
  /** Enrichment — populated when entity_type is 'project'. */
  project_name?: string;
  /** Enrichment — populated for most entity types. */
  title?: string;
  description?: string;
  client_name?: string;
}

// ── Payload types ──────────────────────────────────────────────────────────────

export interface ToggleFavoritePayload {
  entity_type: 'project' | 'chat_session';
  project_id?: string;
  chat_session_id?: string;
  /** true = add to favorites, false = remove */
  flag: boolean;
}
