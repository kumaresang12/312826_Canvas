# METADATA
# title: Connector Access Policy
# description: |
#   Tenant-level connector access control with region constraints,
#   data classification checks, and active waiver override support.
#
#   Evaluation model — two phases:
#
#     GATE checks (hard exits, evaluated sequentially):
#       1. Connector existence — connector_id must exist in tenant's connector_rules
#       2. Connector enabled  — connector must not be disabled
#
#     POLICY checks (evaluated independently, all failures reported together):
#       3. Region constraint      — connector's allowed_regions vs input.region
#       4. Data classification    — connector's allowed_classifications vs input.classification_context.data_class
#       5. Role validation        — user's roles vs connector's allowed_roles
#       6. Action validation      — requested action vs connector's allowed_actions
#
#     WAIVER OVERRIDE:
#       If any policy check fails, check for an active waiver that covers the
#       connector + action + classification combination.  If a valid, non-expired
#       waiver exists, the policy allows with waiver metadata attached.
#
#   Input schema:
#     input.tenant_id                             — Tenant identifier
#     input.region                                — Current deployment region
#     input.classification_context.data_class     — Data classification (public, internal, confidential, restricted)
#     input.identity.roles                        — User's roles
#     input.connector.connector_id                — The connector being accessed
#     input.connector.action                      — Requested action (read, write, execute)
#
#   Data path (tenant level):
#     data.data.v1.tenants[tenant_id].connector_rules[connector_id]:
#       enabled:                    bool
#       description:                string
#       allowed_regions:            []string  — supports "*" wildcard
#       allowed_classifications:    []string  — supports "*" wildcard
#       allowed_roles:              []string
#       allowed_actions:            []string
#
#   Waiver data path:
#     data.data.v1.tenants[tenant_id].waiver.connector_waiver[connector_id]:
#       waiver_id:      string
#       action:         string
#       classification: string
#       expires_at:     string (RFC3339)
#       approved_by:    string

package authz.v1.access.connector

import rego.v1

default result := {
	"allow": false,
	"reasons": [],
}

# ─── Pass-through: no connector context in the request ───────────────────────
result := {
	"allow": true,
	"reasons": [],
} if {
	not input.connector
}

# ─── Deny: connector_id is required ─────────────────────────────────────────
result := {
	"allow": false,
	"reasons": [reason],
} if {
	input.connector
	not input.connector.connector_id
	reason := {
		"code": "CONNECTOR_ID_REQUIRED",
		"message": "Connector ID is required when connector context is provided",
		"source": "connector_access",
	}
}

# ─── Deny: connector not found in tenant's connector_rules ──────────────────
result := {
	"allow": false,
	"reasons": [reason],
} if {
	input.connector.connector_id
	input.tenant_id
	not connector_exists
	reason := {
		"code": "CONNECTOR_NOT_FOUND",
		"message": sprintf(
			"Connector '%s' is not registered for tenant '%s'",
			[input.connector.connector_id, input.tenant_id],
		),
		"source": "connector_access",
	}
}

# ─── Deny: connector is disabled ────────────────────────────────────────────
result := {
	"allow": false,
	"reasons": [reason],
} if {
	input.connector.connector_id
	input.tenant_id
	connector_exists
	not connector_enabled
	reason := {
		"code": "CONNECTOR_DISABLED",
		"message": sprintf(
			"Connector '%s' is disabled for tenant '%s'",
			[input.connector.connector_id, input.tenant_id],
		),
		"source": "connector_access",
	}
}

# ─── Policy checks: each returns [] (pass) or [reason] (fail) ───────────────

default region_deny := []

region_deny := [reason] if {
	connector_gates_pass
	input.region
	not region_allowed
	reason := {
		"code": "CONNECTOR_REGION_DENIED",
		"message": sprintf(
			"Connector '%s' is not allowed in region '%s'",
			[input.connector.connector_id, input.region],
		),
		"source": "connector_access",
		"connector_id": input.connector.connector_id,
		"region": input.region,
	}
}

default classification_deny := []

classification_deny := [reason] if {
	connector_gates_pass
	input.classification_context
	input.classification_context.data_class
	not classification_allowed
	reason := {
		"code": "CONNECTOR_CLASSIFICATION_DENIED",
		"message": sprintf(
			"Connector '%s' is not allowed for data classification '%s'",
			[input.connector.connector_id, input.classification_context.data_class],
		),
		"source": "connector_access",
		"connector_id": input.connector.connector_id,
		"classification": input.classification_context.data_class,
	}
}

default role_deny := []

role_deny := [reason] if {
	connector_gates_pass
	not role_allowed
	reason := {
		"code": "CONNECTOR_ROLE_DENIED",
		"message": sprintf(
			"None of the user's roles grant access to connector '%s'",
			[input.connector.connector_id],
		),
		"source": "connector_access",
		"connector_id": input.connector.connector_id,
	}
}

default action_deny := []

action_deny := [reason] if {
	connector_gates_pass
	input.connector.action
	not action_allowed
	reason := {
		"code": "CONNECTOR_ACTION_DENIED",
		"message": sprintf(
			"Action '%s' is not allowed on connector '%s'",
			[input.connector.action, input.connector.connector_id],
		),
		"source": "connector_access",
		"connector_id": input.connector.connector_id,
		"action": input.connector.action,
	}
}

# All policy failure reasons combined
policy_deny_reasons := array.concat(
	array.concat(
		array.concat(region_deny, classification_deny),
		role_deny,
	),
	action_deny,
)

# ─── Allow with waiver: policy denied but active waiver overrides ────────────
result := {
	"allow": true,
	"reasons": [],
	"waiver_applied": {
		"waiver_id": active_waiver.waiver_id,
		"expires_at": active_waiver.expires_at,
		"approved_by": active_waiver.approved_by,
		"overridden_reasons": policy_deny_reasons,
	},
} if {
	connector_gates_pass
	count(policy_deny_reasons) > 0
	active_waiver_valid
}

# ─── Deny: one or more policy checks failed (no waiver override) ────────────
result := {
	"allow": false,
	"reasons": policy_deny_reasons,
} if {
	connector_gates_pass
	count(policy_deny_reasons) > 0
	not active_waiver_valid
}

# ─── Allow: gates pass and every policy check passes ─────────────────────────
result := {
	"allow": true,
	"reasons": [],
} if {
	connector_gates_pass
	count(policy_deny_reasons) == 0
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Connector existence & state
# ═══════════════════════════════════════════════════════════════════════════════

connector_config := data.data.v1.tenants[input.tenant_id].connector_rules[input.connector.connector_id]

connector_exists if {
	data.data.v1.tenants[input.tenant_id].connector_rules[input.connector.connector_id]
}

connector_enabled if {
	connector_config.enabled == true
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Connector gates (must ALL pass before policy checks run)
# ═══════════════════════════════════════════════════════════════════════════════

connector_gates_pass if {
	input.connector.connector_id
	input.tenant_id
	connector_exists
	connector_enabled
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Region validation
# ═══════════════════════════════════════════════════════════════════════════════

region_allowed if {
	input.region == connector_config.allowed_regions[_]
}

region_allowed if {
	"*" == connector_config.allowed_regions[_]
}

# No region in request → region check passes
region_allowed if {
	not input.region
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Data classification validation
# ═══════════════════════════════════════════════════════════════════════════════

classification_allowed if {
	input.classification_context.data_class == connector_config.allowed_classifications[_]
}

classification_allowed if {
	"*" == connector_config.allowed_classifications[_]
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Role validation
# ═══════════════════════════════════════════════════════════════════════════════

role_allowed if {
	some role in input.identity.roles
	role == connector_config.allowed_roles[_]
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Action validation
# ═══════════════════════════════════════════════════════════════════════════════

action_allowed if {
	input.connector.action == connector_config.allowed_actions[_]
}

action_allowed if {
	"*" == connector_config.allowed_actions[_]
}

# No action in request → action check passes
action_allowed if {
	not input.connector.action
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Active waiver lookup and validation
# ═══════════════════════════════════════════════════════════════════════════════

# Scan the connector's waiver array and return the first entry that:
#   1. Has not expired
#   2. Covers the requested action  (exact match or "*")
#   3. Covers the requested data classification (exact match or "*")
#   4. Covers the requested region (exact match or "*")
# If multiple waivers match, only one is selected (any matching entry suffices).
active_waiver := w if {
	some w in data.data.v1.tenants[input.tenant_id].waiver.connector_waiver[input.connector.connector_id]
	time.parse_rfc3339_ns(w.expires_at) > time.now_ns()
	waiver_action_matches(w)
	waiver_classification_matches(w)
	waiver_region_matches(w)
}

# Waiver is valid when a matching entry was found in the array
active_waiver_valid if { active_waiver }

# Action coverage: wildcard, no action in request, or exact match
waiver_action_matches(w) if { w.action == "*" }

waiver_action_matches(_) if { not input.connector.action }

waiver_action_matches(w) if { w.action == input.connector.action }

# Classification coverage: wildcard, no classification in request, or exact match
waiver_classification_matches(w) if { w.classification == "*" }

waiver_classification_matches(_) if { not input.classification_context.data_class }

waiver_classification_matches(w) if { w.classification == input.classification_context.data_class }

# Region coverage: wildcard, no region in waiver entry, no region in request, or exact match
waiver_region_matches(w) if { w.region == "*" }

waiver_region_matches(w) if { not w.region }

waiver_region_matches(_) if { not input.region }

waiver_region_matches(w) if { w.region == input.region }
