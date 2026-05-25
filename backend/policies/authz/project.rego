# Project-scope RBAC policy.
#
# This file is the source of truth for the role -> permission matrix that
# powers AC1-AC10 of the project RBAC story. The DB still owns "who is
# assigned what role on which project"; this policy owns "which role can
# do what".
#
# Input shape (sent by OpaPolicyEngine):
#   {
#     "user_roles":  ["owner"|"editor"|"member", ...],  # normalized role keys
#     "permission":  "<project.* permission key>",
#     "scope_type":  "project"|"tenant",
#     "context": {
#       # Reserved for future contextual data (e.g. ownership-transfer flag).
#       # Not consumed today but documented for parity with AC2.
#     }
#   }
#
# Output:
#   data.canvas.authz.project.allow              -> bool
#   data.canvas.authz.project.matched_roles      -> [string]   (subset that grants the permission)

package canvas.authz.project

import future.keywords.if
import future.keywords.in

default allow := false

# Canonical role -> permission matrix derived directly from the AC list.
# Keep this in lockstep with ProjectPermission in
# backend/src/app/services/project_authorization_service.py.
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

# A role grants the permission if it is listed in role_permissions[role].
role_grants(role, permission) if {
	perms := role_permissions[role]
	permission in perms
}

# allow == true if ANY of the user's roles grants the permission.
allow if {
	some role in input.user_roles
	role_grants(role, input.permission)
}

# Roles in the user's set that actually grant the permission, sorted for
# stable output. Useful for downstream "effective role" resolution.
matched_roles := sort([role |
	some role in input.user_roles
	role_grants(role, input.permission)
])
