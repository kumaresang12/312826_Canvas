/**
 * @riai/canvas-contracts — Project API domain
 *
 * Types and route constants for the RIAI projects API.
 */

// ── Route constants ────────────────────────────────────────────────────────────

export const PROJECT_ROUTES = {
  /** GET /v1/projects/ — list active (non-archived) projects */
  list: '/v1/projects/',
  /** GET /v1/projects/archived — list archived projects */
  archived: '/v1/projects/archived',
  /** PUT /v1/projects/edit/{projectId} */
  edit: (projectId: string) => `/v1/projects/edit/${projectId}`,
  /** DELETE /v1/projects/{projectId} — soft-delete / archive */
  archive: (projectId: string) => `/v1/projects/${projectId}`,
  /** POST /v1/projects/{projectId}/restore */
  restore: (projectId: string) => `/v1/projects/${projectId}/restore`,
  /** GET /v1/projects/{projectId} — single project detail */
  detail: (projectId: string) => `/v1/projects/${projectId}`,
} as const;

// ── Entity types ───────────────────────────────────────────────────────────────

/** Team member entry on a project (from ListProjectItem.team_members). */
export interface ProjectTeamMember {
  /** Keycloak user ID. */
  id: string;
  first_name: string;
  last_name: string;
  /**
   * Access level. Case must be normalised (toLowerCase) before comparison.
   * Known values: 'owner' | 'editor' | 'member'
   */
  role: string;
}

/** Lightweight chat reference stored on a project (for sidebar nested list). */
export interface ProjectChatRef {
  chat_id: string;
  title: string | null;
  last_accessed: string | null;
}

/** A project entry as returned by GET /v1/projects/ and GET /v1/projects/archived. */
export interface ProjectEntry {
  project_id: string;
  project_name: string;
  /** null = active project; ISO string = soft-delete / archive timestamp. */
  deleted_at: string | null;
  updated_at: string | null;
  created_at?: string;
  project_type?: string | null;
  client?: string | null;
  /** Quick reference to chats in this project (for sidebar nested list). */
  chat_sessions?: ProjectChatRef[];
  /** Team members — used for owner/editor permission checks in the sidebar. */
  team_members?: ProjectTeamMember[];
  description?: string | null;
  status?: string | null;
}

// ── Payload types ──────────────────────────────────────────────────────────────

export interface UpdateProjectPayload {
  project_name?: string;
  project_type?: string | null;
  client?: string | null;
  description?: string | null;
  status?: string | null;
}
