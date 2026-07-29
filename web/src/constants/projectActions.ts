/**
 * Canonical project-scoped action strings used for RBAC gating.
 *
 * These values come directly from the CP my-access API response
 * (`scopes.construct`).  The web layer MUST NOT maintain its own
 * role → action mapping; instead it reads the list of allowed actions
 * from the store (populated after `GET /v1/workspaces/{id}/my-access`)
 * and derives UI affordances from that list alone.
 *
 * To add a new gated action:
 *  1. Add the constant here.
 *  2. Use `useCanPerform(PROJECT_ACTIONS.YOUR_ACTION)` at the call site.
 *  3. Inform the CP/OPA team so they map the action in the relevant Rego policy.
 */
export const PROJECT_ACTIONS = {
  /** Create a new project — the creator automatically becomes the owner. */
  CREATE: 'project.create',

  /** Read project name, description, metadata fields. */
  METADATA_VIEW: 'project.metadata.view',

  /** Edit project name, description, and other metadata fields. */
  METADATA_EDIT: 'project.metadata.edit',

  /** Add or remove project team members and change their roles. */
  MEMBER_MANAGE: 'project.member.manage',

  /** Move a project to the archived state. */
  ARCHIVE: 'project.archive',

  /** Permanently delete a project. */
  DELETE: 'project.delete',

  /** Start a new chat / canvas session inside a project. */
  SESSION_CREATE: 'project.session.create',

  /** Create a new journey version inside a project. */
  JOURNEY_CREATE: 'project.journey.create',

  /** View journeys created by all team members (not just the caller's own). */
  JOURNEY_VIEW_ALL: 'project.journey.view_all',

  /** View sessions created by all team members (not just the caller's own). */
  SESSION_VIEW_ALL: 'project.session.view_all',
} as const;

export type ProjectAction = (typeof PROJECT_ACTIONS)[keyof typeof PROJECT_ACTIONS];
