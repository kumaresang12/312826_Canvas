# METADATA
# title: Model Access Policy
# description: |
#   Tenant-level LLM model access control with region constraints,
#   data classification checks, usage type validation, and active waiver
#   override support.
#
#   Evaluation model — two phases:
#
#     GATE checks (hard exits, evaluated sequentially):
#       1. Model existence — model_id must exist in tenant's model_rules
#       2. Model enabled   — model must not be disabled
#
#     POLICY checks (evaluated independently, all failures reported together):
#       3. Region constraint      — model's allowed_regions vs input.region
#       4. Data classification    — model's allowed_classifications vs input.classification_context.data_class
#       5. Role validation        — user's roles vs model's allowed_roles
#       6. Usage type validation  — requested usage_type vs model's allowed_usage_types
#
#     WAIVER OVERRIDE:
#       If any policy check fails, check for an active waiver that covers the
#       model + usage_type + classification combination.  If a valid, non-expired
#       waiver exists, the policy allows with waiver metadata attached.
#
#   Input schema:
#     input.tenant_id                             — Tenant identifier
#     input.region                                — Current deployment region
#     input.classification_context.data_class     — Data classification (public, internal, confidential, restricted)
#     input.identity.roles                        — User's roles
#     input.model.model_id                        — The LLM model being accessed
#     input.model.usage_type                      — Requested usage type (chat, summarization, embeddings, image_generation)
#
#   Data path (tenant level):
#     data.data.v1.tenants[tenant_id].model_rules[model_id]:
#       enabled:                    bool
#       description:                string
#       allowed_regions:            []string  — supports "*" wildcard
#       allowed_classifications:    []string  — supports "*" wildcard
#       allowed_roles:              []string
#       allowed_usage_types:        []string  — supports "*" wildcard
#
#   Waiver data path:
#     data.data.v1.tenants[tenant_id].waiver.model_waiver[model_id]:
#       waiver_id:      string
#       usage_type:     string
#       classification: string
#       expires_at:     string (RFC3339)
#       approved_by:    string

package authz.v1.access.model

import rego.v1

default result := {
	"allow": false,
	"reasons": [],
}

# ─── Pass-through: no model context in the request ─────────────────────────
result := {
	"allow": true,
	"reasons": [],
} if {
	not input.model
}

# ─── Deny: model_id is required ───────────────────────────────────────────
result := {
	"allow": false,
	"reasons": [reason],
} if {
	input.model
	not input.model.model_id
	reason := {
		"code": "MODEL_ID_REQUIRED",
		"message": "Model ID is required when model context is provided",
		"source": "model_access",
	}
}

# ─── Deny: model not found in tenant's model_rules ────────────────────────
result := {
	"allow": false,
	"reasons": [reason],
} if {
	input.model.model_id
	input.tenant_id
	not model_exists
	reason := {
		"code": "MODEL_NOT_FOUND",
		"message": sprintf(
			"Model '%s' is not registered for tenant '%s'",
			[input.model.model_id, input.tenant_id],
		),
		"source": "model_access",
	}
}

# ─── Deny: model is disabled ──────────────────────────────────────────────
result := {
	"allow": false,
	"reasons": [reason],
} if {
	input.model.model_id
	input.tenant_id
	model_exists
	not model_enabled
	reason := {
		"code": "MODEL_DISABLED",
		"message": sprintf(
			"Model '%s' is disabled for tenant '%s'",
			[input.model.model_id, input.tenant_id],
		),
		"source": "model_access",
	}
}

# ─── Policy checks: each returns [] (pass) or [reason] (fail) ─────────────

default region_deny := []

region_deny := [reason] if {
	model_gates_pass
	input.region
	not region_allowed
	reason := {
		"code": "MODEL_REGION_DENIED",
		"message": sprintf(
			"Model '%s' is not allowed in region '%s'",
			[input.model.model_id, input.region],
		),
		"source": "model_access",
		"model_id": input.model.model_id,
		"region": input.region,
	}
}

default classification_deny := []

classification_deny := [reason] if {
	model_gates_pass
	input.classification_context
	input.classification_context.data_class
	not classification_allowed
	reason := {
		"code": "MODEL_CLASSIFICATION_DENIED",
		"message": sprintf(
			"Model '%s' is not allowed for data classification '%s'",
			[input.model.model_id, input.classification_context.data_class],
		),
		"source": "model_access",
		"model_id": input.model.model_id,
		"classification": input.classification_context.data_class,
	}
}

default role_deny := []

role_deny := [reason] if {
	model_gates_pass
	not role_allowed
	reason := {
		"code": "MODEL_ROLE_DENIED",
		"message": sprintf(
			"None of the user's roles grant access to model '%s'",
			[input.model.model_id],
		),
		"source": "model_access",
		"model_id": input.model.model_id,
	}
}

default usage_type_deny := []

usage_type_deny := [reason] if {
	model_gates_pass
	input.model.usage_type
	not usage_type_allowed
	reason := {
		"code": "MODEL_USAGE_TYPE_DENIED",
		"message": sprintf(
			"Usage type '%s' is not allowed on model '%s'",
			[input.model.usage_type, input.model.model_id],
		),
		"source": "model_access",
		"model_id": input.model.model_id,
		"usage_type": input.model.usage_type,
	}
}

# All policy failure reasons combined
policy_deny_reasons := array.concat(
	array.concat(
		array.concat(region_deny, classification_deny),
		role_deny,
	),
	usage_type_deny,
)

# ─── Allow with waiver: policy denied but active waiver overrides ──────────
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
	model_gates_pass
	count(policy_deny_reasons) > 0
	active_waiver_valid
}

# ─── Deny: one or more policy checks failed (no waiver override) ──────────
result := {
	"allow": false,
	"reasons": policy_deny_reasons,
} if {
	model_gates_pass
	count(policy_deny_reasons) > 0
	not active_waiver_valid
}

# ─── Allow: gates pass and every policy check passes ──────────────────────
result := {
	"allow": true,
	"reasons": [],
} if {
	model_gates_pass
	count(policy_deny_reasons) == 0
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Model existence & state
# ═══════════════════════════════════════════════════════════════════════════════

model_config := data.data.v1.tenants[input.tenant_id].model_rules[input.model.model_id]

model_exists if {
	data.data.v1.tenants[input.tenant_id].model_rules[input.model.model_id]
}

model_enabled if {
	model_config.enabled == true
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Model gates (must ALL pass before policy checks run)
# ═══════════════════════════════════════════════════════════════════════════════

model_gates_pass if {
	input.model.model_id
	input.tenant_id
	model_exists
	model_enabled
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Region validation
# ═══════════════════════════════════════════════════════════════════════════════

region_allowed if {
	input.region == model_config.allowed_regions[_]
}

region_allowed if {
	"*" == model_config.allowed_regions[_]
}

# No region in request → region check passes
region_allowed if {
	not input.region
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Data classification validation
# ═══════════════════════════════════════════════════════════════════════════════

classification_allowed if {
	input.classification_context.data_class == model_config.allowed_classifications[_]
}

classification_allowed if {
	"*" == model_config.allowed_classifications[_]
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Role validation
# ═══════════════════════════════════════════════════════════════════════════════

role_allowed if {
	some role in input.identity.roles
	role == model_config.allowed_roles[_]
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Usage type validation
# ═══════════════════════════════════════════════════════════════════════════════

usage_type_allowed if {
	input.model.usage_type == model_config.allowed_usage_types[_]
}

usage_type_allowed if {
	"*" == model_config.allowed_usage_types[_]
}

# No usage_type in request → usage_type check passes
usage_type_allowed if {
	not input.model.usage_type
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Active waiver lookup and validation
# ═══════════════════════════════════════════════════════════════════════════════

# Scan the model's waiver array and return the first entry that:
#   1. Has not expired
#   2. Covers the requested usage_type       (exact match or "*")
#   3. Covers the requested data classification (exact match or "*")
#   4. Covers the requested region (exact match or "*")
# If multiple waivers match, only one is selected (any matching entry suffices).
active_waiver := w if {
	some w in data.data.v1.tenants[input.tenant_id].waiver.model_waiver[input.model.model_id]
	time.parse_rfc3339_ns(w.expires_at) > time.now_ns()
	waiver_usage_type_matches(w)
	waiver_classification_matches(w)
	waiver_region_matches(w)
}

# Waiver is valid when a matching entry was found in the array
active_waiver_valid if { active_waiver }

# Usage type coverage: wildcard, no usage_type in request, or exact match
waiver_usage_type_matches(w) if { w.usage_type == "*" }

waiver_usage_type_matches(_) if { not input.model.usage_type }

waiver_usage_type_matches(w) if { w.usage_type == input.model.usage_type }

# Classification coverage: wildcard, no classification in request, or exact match
waiver_classification_matches(w) if { w.classification == "*" }

waiver_classification_matches(_) if { not input.classification_context.data_class }

waiver_classification_matches(w) if { w.classification == input.classification_context.data_class }

# Region coverage: wildcard, no region in waiver entry, no region in request, or exact match
waiver_region_matches(w) if { w.region == "*" }

waiver_region_matches(w) if { not w.region }

waiver_region_matches(_) if { not input.region }

waiver_region_matches(w) if { w.region == input.region }
