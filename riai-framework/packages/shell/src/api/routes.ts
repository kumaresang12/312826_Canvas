/**
 * BFF route constants for the RIAI backend API.
 *
 * These live in @riai/canvas-shell because the shell owns the BFF relationship —
 * it configures the adapter, the proxy, and the auth flow. Adapters and API
 * clients should import from here rather than hard-coding path strings.
 *
 * All consumers (RIAI, UMP, VS Code extension) call the same BFF, so a single
 * canonical location prevents drift across products.
 */

export const CHAT_ROUTES = {
  /** GET  /v1/chat-sessions        — list all user chat sessions */
  list:   '/v1/chat-sessions',
  /** POST /v1/chat-sessions        — create a new chat session */
  create: '/v1/chat-sessions',
  /** PUT  /v1/chat-sessions/rename/{chatId} */
  rename: (chatId: string) => `/v1/chat-sessions/rename/${chatId}`,
  /** DELETE /v1/chat-sessions/{chatId} — soft-delete */
  delete: (chatId: string) => `/v1/chat-sessions/${chatId}`,
} as const;

export const PROJECT_ROUTES = {
  /** GET  /v1/projects/            — list active (non-archived) projects */
  list:     '/v1/projects/',
  /** GET  /v1/projects/archived    — list archived projects */
  archived: '/v1/projects/archived',
  /** PUT  /v1/projects/edit/{projectId} */
  edit:     (projectId: string) => `/v1/projects/edit/${projectId}`,
  /** DELETE /v1/projects/{projectId} — soft-delete / archive */
  archive:  (projectId: string) => `/v1/projects/${projectId}`,
  /** POST /v1/projects/{projectId}/restore */
  restore:  (projectId: string) => `/v1/projects/${projectId}/restore`,
  /** GET  /v1/projects/{projectId} — single project detail */
  detail:   (projectId: string) => `/v1/projects/${projectId}`,
} as const;

export const FAVORITES_ROUTES = {
  /** GET  /v1/favorites — list all favorited entities for the current user */
  list:   '/v1/favorites',
  /** POST /v1/favorites — add or remove a favorite (flag=true adds, false removes) */
  toggle: '/v1/favorites',
} as const;
