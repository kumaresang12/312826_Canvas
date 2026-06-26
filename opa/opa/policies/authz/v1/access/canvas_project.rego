# METADATA
# title: Project Access Policy
# description: |
#   Project-scope RBAC policy used by Canvas (and any other product that
#   models project-level role membership).  Encodes AC1–AC10 of the project
#   RBAC story by validating the caller's role(s) on a specific project
#   against a canonical role → permission matrix.
#
#   The matrix is GLOBAL (not tenant-customizable).  Projects, members, and
#   role assignments live in the calling service's database.  The calling
#   BFF is expected to:
#
#     1. Resolve the caller's role(s) on the target project
#        (owner / editor / member) from its own data store.
#     2. Forward those role(s) along with the requested permission key
#        in `input.project.user_roles` and `input.project.permission`.
#     3. Treat any deny decision as access denied — including the
#        "no role on project" case (AC8), which deliberately uses the
#        same `PROJECT_ACCESS_DENIED` reason as a non-member so that the
#        existence of the project is not leaked through OPA reasons.
#
#   Evaluation model — single phase:
#
#     GATE checks (hard exits, evaluated sequentially):
#       1. permission        — input.project.permission must be present
#       2. user_roles        — input.project.user_roles must be a non-empty
#                              list (a user with no project role is denied
#                              with PROJECT_ACCESS_DENIED — same code as a
#                              non-member to satisfy AC8)
#
#     POLICY check:
#       3. permission match  — at least one role in user_roles must grant
#                              the requested permission per role_permissions
#
#   Pass-through:
#     If `input.project` is absent the module returns `allow: true` so it
#     composes cleanly with decision.rego (only active when caller opts in
#     by including a `project` block).
#
#   Input schema:
#     input.project.project_id   — Optional. Echoed back in reasons for
#                                   tracing; not used in the policy decision.
#     input.project.permission   — Required.  The permission key being
#                                   checked, e.g. "project.metadata.edit".
#     input.project.user_roles   — Required.  Caller's role(s) on the
#                                   target project (owner/editor/member).
#                                   Caller is expected to normalize aliases
#                                   before sending (e.g. "Project Owner" →
#                                   "owner") to keep the matrix concise.
#
#   Output:
#     result.allow           bool   — true if any role grants permission
#     result.reasons         array  — denial reasons (empty when allowed)
#     result.matched_roles   array  — caller's roles that grant the
#                                      permission (sorted for stability).
#                                      Useful for downstream audit /
#                                      "effective role" resolution.
#
#   Role → permission matrix (mirrors AC1–AC10):
#     owner   : metadata.view, metadata.edit, member.manage,
#               archive, delete, session.create, journey.create,
#               journey.view_all, session.view_all
#     editor  : metadata.view, metadata.edit, member.manage,
#               session.create, journey.create
#     member  : metadata.view, session.create, journey.create
#
#   Note on `session.view_all`:
#     Mirrors `journey.view_all`. Owner-only, granted for governance
#     visibility into every chat session on the project. Editors and
#     members rely on the absence of this permission to be filtered to
#     their own sessions only — see AC7. The BFF derives the
#     `filter_sessions_to_user_id` flag for `GET /v1/projects/{id}` from
#     this permission so policy stays the single source of truth.

package authz.v1.access.project

import rego.v1

# ─── Canonical role → permission matrix ──────────────────────────────────────
# Keep this in lockstep with the documented Project RBAC acceptance criteria.
# Any change here must be reviewed alongside AC1–AC10.
role_permissions := {
	"owner": {
		"project.metadata.view",
		"project.metadata.edit",
		"project.member.manage",
		"project.archive",
		"project.delete",
		"project.session.create",
		"project.journey.create",
		"project.journey.view_all",
		"project.session.view_all",
	},
	"editor": {
		"project.metadata.view",
		"project.metadata.edit",
		"project.member.manage",
		"project.session.create",
		"project.journey.create",
	},
	"member": {
		"project.metadata.view",
		"project.session.create",
		"project.journey.create",
	},
}

default result := {
	"allow": false,
	"reasons": [],
}

# ─── Pass-through: no project context in the request ─────────────────────────
result := {
	"allow": true,
	"reasons": [],
} if {
	not input.project
}

# ─── Deny: permission key is required ───────────────────────────────────────
result := {
	"allow": false,
	"reasons": [reason],
} if {
	input.project
	not input.project.permission
	reason := {
		"code": "PROJECT_PERMISSION_REQUIRED",
		"message": "Project permission key is required when project context is provided",
		"source": "project_access",
	}
}

# ─── Deny: user has no role on the project (AC8) ────────────────────────────
# Same denial code regardless of whether the user is genuinely a non-member
# or the caller forgot to populate user_roles, so that OPA reasons never
# leak the existence of the project to a non-member.
result := {
	"allow": false,
	"reasons": [reason],
} if {
	input.project
	input.project.permission
	not has_any_role
	reason := project_access_denied_reason
}

# ─── Deny: none of the user's roles grant the permission ────────────────────
result := {
	"allow": false,
	"reasons": [reason],
} if {
	input.project
	input.project.permission
	has_any_role
	count(matched_roles) == 0
	reason := {
		"code": "PROJECT_PERMISSION_DENIED",
		"message": sprintf(
			"None of the user's project roles grant '%s'",
			[input.project.permission],
		),
		"source": "project_access",
		"permission": input.project.permission,
		"project_id": project_id_for_reason,
		"user_roles": input.project.user_roles,
	}
}

# ─── Allow: at least one role grants the permission ─────────────────────────
result := {
	"allow": true,
	"reasons": [],
	"matched_roles": matched_roles,
} if {
	input.project
	input.project.permission
	has_any_role
	count(matched_roles) > 0
}

# ═════════════════════════════════════════════════════════════════════════════
# Helpers
# ═════════════════════════════════════════════════════════════════════════════

# True when input.project.user_roles is a non-empty array
has_any_role if {
	count(input.project.user_roles) > 0
}

# Roles in the caller's set that actually grant the requested permission,
# sorted for deterministic output.
matched_roles := sort([role |
	some role in input.project.user_roles
	role_grants(role, input.project.permission)
])

# A role grants the permission if it is listed in role_permissions[role].
role_grants(role, permission) if {
	perms := role_permissions[role]
	permission in perms
}

# Denial reason for "no role on project".  Project ID is echoed for tracing
# but the message is intentionally generic so callers cannot use OPA reasons
# to distinguish "project does not exist" from "you have no role on it".
project_access_denied_reason := {
	"code": "PROJECT_ACCESS_DENIED",
	"message": "Access to project denied",
	"source": "project_access",
	"project_id": project_id_for_reason,
}

# Optional project_id used in reasons.  Defaults to empty string when the
# caller did not supply one (e.g. tenant-wide permission probes).
project_id_for_reason := input.project.project_id

project_id_for_reason := "" if {
	not input.project.project_id
}
