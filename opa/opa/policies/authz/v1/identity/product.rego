# METADATA
# title: Product Access Policy
# description: |
#   Product identity validation and optional product-level model policy control.
#
#   Phase 1 — Product identity checks (gate):
#     1. Product derivation — product must be derivable from JWT claims
#     2. Product existence  — product must exist for the tenant
#     3. Product enabled    — product must not be disabled
#
#   Phase 2 — Product-level model override checks (only when input.model is present):
#     Product-level model overrides can only NARROW the tenant-approved model set.
#     They can never broaden it. If no model_overrides key exists for a product,
#     all tenant-approved models are available (backward compatible).
#
#     GATE check:
#       4. Model allowed — model_overrides[model_id].allowed must not be false
#          Reason code: PRODUCT_MODEL_DENIED
#
#     POLICY checks (evaluated independently, all failures reported together):
#       5. Region constraint      — product override allowed_regions vs input.region
#       6. Data classification    — product override allowed_classifications vs input.classification_context.data_class
#       7. Role validation        — user's roles vs product override allowed_roles
#       8. Usage type validation  — requested usage_type vs product override allowed_usage_types
#
#     WAIVER OVERRIDE:
#       If any product-level policy check fails, check for an active product model
#       waiver. If a valid, non-expired waiver exists, allow with waiver metadata.
#
#   Evaluation order enforced by decision.rego:
#     tenant-level model policy (model.rego) → product-level model policy (this file)
#     Product can never allow a model the tenant denies.
#
#   Product model override data path:
#     data.data.v1.tenants[tenant_id].product_rules[product].model_overrides[model_id]:
#       allowed:                  bool       — false = hard deny at product level
#       allowed_regions:          []string   — narrows tenant regions (optional, supports "*")
#       allowed_classifications:  []string   — narrows tenant classifications (optional, supports "*")
#       allowed_roles:            []string   — narrows tenant roles (optional)
#       allowed_usage_types:      []string   — narrows tenant usage types (optional, supports "*")
#
#   Product model waiver data path:
#     data.data.v1.tenants[tenant_id].waiver.product_waiver[product]:
#       waiver_id:      string
#       model_id:       string       — the model this waiver applies to
#       usage_type:     string
#       classification: string
#       region:         string
#       expires_at:     string (RFC3339)
#       approved_by:    string

package authz.v1.identity.product

import rego.v1
import data.authz.v1.identity.jwt

default result := {
  "allow": false,
  "reasons": []
}

# ═══════════════════════════════════════════════════════════════════════════════
# Phase 1 — Product identity gate checks
# ═══════════════════════════════════════════════════════════════════════════════

# Deny if product cannot be derived from JWT
result := {
  "allow": false,
  "reasons": [reason]
} if {
  not jwt.derived_product
  reason := {
    "code": "PRODUCT_DERIVATION_FAILED",
    "message": "Could not derive product from JWT claims (azp/aud not found in product mapping)",
    "source": "product_access"
  }
}

# Deny if product does not exist for tenant
result := {
  "allow": false,
  "reasons": [reason]
} if {
  jwt.derived_product
  not product_exists
  reason := {
    "code": "PRODUCT_NOT_FOUND",
    "message": sprintf("Product '%s' does not exist for tenant '%s'", [jwt.derived_product, input.tenant_id]),
    "source": "product_access"
  }
}

# Deny if product is disabled for tenant
result := {
  "allow": false,
  "reasons": [reason]
} if {
  jwt.derived_product
  product_exists
  not product_enabled
  reason := {
    "code": "PRODUCT_DISABLED",
    "message": sprintf("Product '%s' is not enabled for tenant '%s'", [jwt.derived_product, input.tenant_id]),
    "source": "product_access"
  }
}

# ═══════════════════════════════════════════════════════════════════════════════
# Phase 2 — Product-level model override checks
# ═══════════════════════════════════════════════════════════════════════════════

# ─── Deny: model explicitly denied at product level ────────────────────────
result := {
  "allow": false,
  "reasons": [reason]
} if {
  product_gates_pass
  input.model
  input.model.model_id
  product_model_override_exists
  not product_model_allowed
  reason := {
    "code": "PRODUCT_MODEL_DENIED",
    "message": sprintf(
      "Model '%s' is denied for product '%s' in tenant '%s'",
      [input.model.model_id, jwt.derived_product, input.tenant_id]
    ),
    "source": "product_access"
  }
}

# ─── Allow with waiver: product model policy denied but active waiver overrides
result := {
  "allow": true,
  "reasons": [],
  "waiver_applied": {
    "waiver_id": product_model_active_waiver.waiver_id,
    "expires_at": product_model_active_waiver.expires_at,
    "approved_by": product_model_active_waiver.approved_by,
    "overridden_reasons": product_model_policy_deny_reasons,
  },
} if {
  product_gates_pass
  input.model
  input.model.model_id
  product_model_override_exists
  product_model_allowed
  count(product_model_policy_deny_reasons) > 0
  product_model_active_waiver_valid
}

# ─── Deny: one or more product-level model policy checks failed (no waiver) ─
result := {
  "allow": false,
  "reasons": product_model_policy_deny_reasons,
} if {
  product_gates_pass
  input.model
  input.model.model_id
  product_model_override_exists
  product_model_allowed
  count(product_model_policy_deny_reasons) > 0
  not product_model_active_waiver_valid
}

# ─── Allow: product gates pass, model override exists, all policy checks pass
result := {
  "allow": true,
  "reasons": [],
} if {
  product_gates_pass
  input.model
  input.model.model_id
  product_model_override_exists
  product_model_allowed
  count(product_model_policy_deny_reasons) == 0
}

# ─── Allow: product gates pass, no model context in request ────────────────
result := {
  "allow": true,
  "reasons": []
} if {
  product_gates_pass
  not input.model
}

# ─── Allow: product gates pass, model context present but model_id missing ───
# Pass-through so model_access can emit MODEL_ID_REQUIRED as the single deny reason,
# avoiding fallback POLICY_DENIED_NO_REASON from product_access.
result := {
  "allow": true,
  "reasons": []
} if {
  product_gates_pass
  input.model
  not input.model.model_id
}

# ─── Allow: product gates pass, model context but no model_overrides for product
result := {
  "allow": true,
  "reasons": []
} if {
  product_gates_pass
  input.model
  not product_has_model_overrides
}

# ─── Allow: product gates pass, model context but this model has no override
result := {
  "allow": true,
  "reasons": []
} if {
  product_gates_pass
  input.model
  input.model.model_id
  product_has_model_overrides
  not product_model_override_exists
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Product identity
# ═══════════════════════════════════════════════════════════════════════════════

# Helper: Check if product exists for tenant
product_exists if {
  data.data.v1.tenants[input.tenant_id].product_rules[jwt.derived_product]
}

# Helper: Check if product is enabled for tenant
product_enabled if {
  data.data.v1.tenants[input.tenant_id].product_rules[jwt.derived_product].enabled == true
}

# Helper: All product identity gates pass
product_gates_pass if {
  jwt.derived_product
  product_exists
  product_enabled
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Product model override existence and gate
# ═══════════════════════════════════════════════════════════════════════════════

product_data := data.data.v1.tenants[input.tenant_id].product_rules[jwt.derived_product]

# Product has any model_overrides defined
product_has_model_overrides if {
  product_data.model_overrides
}

# The specific model has an override entry
product_model_override_exists if {
  product_data.model_overrides[input.model.model_id]
}

product_model_config := product_data.model_overrides[input.model.model_id]

# Model is allowed at product level (not explicitly denied)
product_model_allowed if {
  product_model_config.allowed == true
}

# Also allow if "allowed" key is absent (only narrowing fields present)
product_model_allowed if {
  not product_model_config.allowed == false
  not product_model_config.allowed == true
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Product model policy checks (narrowing)
# ═══════════════════════════════════════════════════════════════════════════════

default product_model_region_deny := []

product_model_region_deny := [reason] if {
  product_model_config.allowed_regions
  input.region
  not product_model_region_allowed
  reason := {
    "code": "PRODUCT_MODEL_REGION_DENIED",
    "message": sprintf(
      "Model '%s' is not allowed in region '%s' for product '%s'",
      [input.model.model_id, input.region, jwt.derived_product]
    ),
    "source": "product_access",
    "model_id": input.model.model_id,
    "region": input.region,
  }
}

default product_model_classification_deny := []

product_model_classification_deny := [reason] if {
  product_model_config.allowed_classifications
  input.classification_context
  input.classification_context.data_class
  not product_model_classification_allowed
  reason := {
    "code": "PRODUCT_MODEL_CLASSIFICATION_DENIED",
    "message": sprintf(
      "Model '%s' is not allowed for data classification '%s' in product '%s'",
      [input.model.model_id, input.classification_context.data_class, jwt.derived_product]
    ),
    "source": "product_access",
    "model_id": input.model.model_id,
    "classification": input.classification_context.data_class,
  }
}

default product_model_role_deny := []

product_model_role_deny := [reason] if {
  product_model_config.allowed_roles
  not product_model_role_allowed
  reason := {
    "code": "PRODUCT_MODEL_ROLE_DENIED",
    "message": sprintf(
      "None of the user's roles grant access to model '%s' in product '%s'",
      [input.model.model_id, jwt.derived_product]
    ),
    "source": "product_access",
    "model_id": input.model.model_id,
  }
}

default product_model_usage_type_deny := []

product_model_usage_type_deny := [reason] if {
  product_model_config.allowed_usage_types
  input.model.usage_type
  not product_model_usage_type_allowed
  reason := {
    "code": "PRODUCT_MODEL_USAGE_TYPE_DENIED",
    "message": sprintf(
      "Usage type '%s' is not allowed on model '%s' in product '%s'",
      [input.model.usage_type, input.model.model_id, jwt.derived_product]
    ),
    "source": "product_access",
    "model_id": input.model.model_id,
    "usage_type": input.model.usage_type,
  }
}

# All product model policy failure reasons combined
product_model_policy_deny_reasons := array.concat(
  array.concat(
    array.concat(product_model_region_deny, product_model_classification_deny),
    product_model_role_deny,
  ),
  product_model_usage_type_deny,
)

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Product model region validation
# ═══════════════════════════════════════════════════════════════════════════════

product_model_region_allowed if {
  input.region == product_model_config.allowed_regions[_]
}

product_model_region_allowed if {
  "*" == product_model_config.allowed_regions[_]
}

product_model_region_allowed if {
  not input.region
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Product model classification validation
# ═══════════════════════════════════════════════════════════════════════════════

product_model_classification_allowed if {
  input.classification_context.data_class == product_model_config.allowed_classifications[_]
}

product_model_classification_allowed if {
  "*" == product_model_config.allowed_classifications[_]
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Product model role validation
# ═══════════════════════════════════════════════════════════════════════════════

product_model_role_allowed if {
  some role in input.identity.roles
  role == product_model_config.allowed_roles[_]
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Product model usage type validation
# ═══════════════════════════════════════════════════════════════════════════════

product_model_usage_type_allowed if {
  input.model.usage_type == product_model_config.allowed_usage_types[_]
}

product_model_usage_type_allowed if {
  "*" == product_model_config.allowed_usage_types[_]
}

product_model_usage_type_allowed if {
  not input.model.usage_type
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Product model waiver lookup and validation
# ═══════════════════════════════════════════════════════════════════════════════

product_model_active_waiver := w if {
  some w in data.data.v1.tenants[input.tenant_id].waiver.product_waiver[jwt.derived_product]
  w.scope_resource_type == "product_model"
  w.model_id == input.model.model_id
  time.parse_rfc3339_ns(w.expires_at) > time.now_ns()
  product_model_waiver_usage_type_matches(w)
  product_model_waiver_classification_matches(w)
  product_model_waiver_region_matches(w)
}

product_model_active_waiver_valid if { product_model_active_waiver }

product_model_waiver_usage_type_matches(w) if { w.usage_type == "*" }
product_model_waiver_usage_type_matches(_) if { not input.model.usage_type }
product_model_waiver_usage_type_matches(w) if { w.usage_type == input.model.usage_type }

product_model_waiver_classification_matches(w) if { w.classification == "*" }
product_model_waiver_classification_matches(_) if { not input.classification_context.data_class }
product_model_waiver_classification_matches(w) if { w.classification == input.classification_context.data_class }

product_model_waiver_region_matches(w) if { w.region == "*" }
product_model_waiver_region_matches(w) if { not w.region }
product_model_waiver_region_matches(_) if { not input.region }
product_model_waiver_region_matches(w) if { w.region == input.region }
