# METADATA
# title: Agent Access Policy
# description: |
#   Tenant-level agent access control with optional agent-level model restrictions.
#
#   Phase 1 — Agent access checks:
#
#     GATE checks (hard exits, evaluated sequentially):
#       1. Agent existence   — agent_id must exist in tenant's agent_rules
#       2. Agent enabled     — agent must not be disabled
#       3. Client validation — azp + aud must match the agent's associated_clients
#
#     POLICY checks (evaluated independently, all failures reported together):
#       4. Region validation — input.region vs agent's allowed_regions
#       5. Calling agent     — (optional) source_agent_id must be in allowed_calling_agents
#       6. Role validation   — at least one of the user's roles must be in allowed_roles
#       7. Tool access       — (optional) every requested tool must be in allowed_tools
#       8. Connector access  — (optional) every requested connector must be in allowed_connectors
#
#   Phase 2 — Agent-level model restrictions (only when input.model is present):
#     Agent-level model restrictions can only NARROW the tenant-approved model set.
#     They can never broaden it. If no allowed_models key exists for an agent,
#     all tenant-approved models are available (backward compatible).
#
#     GATE check:
#       9. Model listed      — model_id must be in agent's allowed_models (if allowed_models exists)
#      10. Model allowed     — allowed_models[model_id].allowed must not be false
#
#     POLICY checks (evaluated independently, all failures reported together):
#      11. Region constraint      — agent model override allowed_regions vs input.region
#      12. Data classification    — agent model override allowed_classifications vs input.classification_context.data_class
#      13. Usage type validation  — requested usage_type vs agent model override allowed_usage_types
#
#   WAIVER OVERRIDE:
#     If any policy check fails, check for an active waiver that covers the
#     agent + region combination.  If a valid, non-expired waiver exists, the
#     policy allows with waiver metadata attached.
#     For agent model denials, agent_waiver entries with scope_resource_type="agent_model" are checked.
#
#   Evaluation order enforced by decision.rego:
#     tenant-level model policy (model.rego) → product-level (product.rego) → agent-level (this file)
#     Agent can never allow a model the tenant or product denies.
#
#   Input schema:
#   input.tenant_id                             — Tenant identifier
#   input.region                                — Current deployment region
#   input.jwt.azp                               — Authorized party (client ID)
#   input.jwt.aud                               — (Optional) Audience
#   input.identity.roles                        — User's roles
#   input.agent.agent_id                        — The agent being accessed
#   input.agent.source_agent_id                 — (Optional) The calling agent
#   input.agent.tools                           — (Optional) List of tool IDs the agent needs
#   input.agent.connectors                      — (Optional) List of connector IDs the agent needs
#   input.model.model_id                        — (Optional) The LLM model being accessed
#   input.model.usage_type                      — (Optional) Requested usage type
#   input.classification_context.data_class     — (Optional) Data classification
#
#   Data path (tenant level):
#   data.data.v1.tenants[tenant_id].agent_rules[agent_id]:
#     enabled:                  bool
#     associated_clients:       [{name, allowed_audience}]
#     allowed_regions:          []string  — supports "*" wildcard
#     allowed_roles:            []string
#     allowed_calling_agents:   []string  — supports "*" wildcard
#     allowed_tools:            []string  — supports "*" wildcard
#     allowed_connectors:       []string  — supports "*" wildcard
#     allowed_models:           map[model_id] — (optional) agent-level model restrictions
#       allowed:                  bool       — false = hard deny
#       allowed_usage_types:      []string   — narrows tenant usage types (optional, supports "*")
#       allowed_regions:          []string   — narrows tenant regions (optional, supports "*")
#       allowed_classifications:  []string   — narrows tenant classifications (optional, supports "*")
#
#   Waiver data path:
#     data.data.v1.tenants[tenant_id].waiver.agent_waiver[agent_id]:
#       waiver_id:      string
#       region:         string
#       expires_at:     string (RFC3339)
#       approved_by:    string
#
#   Agent model waiver data path (colocated in agent_waiver with scope_resource_type="agent_model"):
#     data.data.v1.tenants[tenant_id].waiver.agent_waiver[agent_id]:
#       waiver_id:      string
#       model_id:       string       — the model this waiver applies to
#       usage_type:     string
#       classification: string
#       region:         string
#       expires_at:     string (RFC3339)
#       approved_by:    string

package authz.v1.access.agent

import rego.v1

default result := {
  "allow": false,
  "reasons": []
}

# ─── Pass-through: no agent context in the request ───────────────────────────
result := {
  "allow": true,
  "reasons": []
} if {
  not input.agent
}

# ─── Deny: agent_id is required ─────────────────────────────────────────────
result := {
  "allow": false,
  "reasons": [reason]
} if {
  input.agent
  not input.agent.agent_id
  reason := {
    "code": "AGENT_ID_REQUIRED",
    "message": "Agent ID is required when agent context is provided",
    "source": "agent_access"
  }
}

# ─── Deny: agent not found in tenant's agent_rules ──────────────────────────
result := {
  "allow": false,
  "reasons": [reason]
} if {
  input.agent.agent_id
  input.tenant_id
  not agent_exists
  reason := {
    "code": "AGENT_NOT_FOUND",
    "message": sprintf(
      "Agent '%s' is not registered for tenant '%s'",
      [input.agent.agent_id, input.tenant_id]
    ),
    "source": "agent_access"
  }
}

# ─── Deny: agent is disabled ────────────────────────────────────────────────
result := {
  "allow": false,
  "reasons": [reason]
} if {
  input.agent.agent_id
  input.tenant_id
  agent_exists
  not agent_enabled
  reason := {
    "code": "AGENT_DISABLED",
    "message": sprintf(
      "Agent '%s' is disabled for tenant '%s'",
      [input.agent.agent_id, input.tenant_id]
    ),
    "source": "agent_access"
  }
}

# ─── Deny: JWT is required for agent access ─────────────────────────────────
result := {
  "allow": false,
  "reasons": [reason]
} if {
  input.agent.agent_id
  input.tenant_id
  agent_exists
  agent_enabled
  not input.jwt
  reason := {
    "code": "JWT_REQUIRED_FOR_AGENT",
    "message": "JWT claims are required for agent access",
    "source": "agent_access"
  }
}

# ─── Deny: azp claim is required ────────────────────────────────────────────
result := {
  "allow": false,
  "reasons": [reason]
} if {
  input.agent.agent_id
  input.tenant_id
  agent_exists
  agent_enabled
  input.jwt
  not input.jwt.azp
  reason := {
    "code": "AZP_REQUIRED_FOR_AGENT",
    "message": "JWT must contain 'azp' claim for agent access",
    "source": "agent_access"
  }
}

# ─── Deny: invalid azp + aud combination for agent ──────────────────────────
result := {
  "allow": false,
  "reasons": [reason]
} if {
  input.agent.agent_id
  input.tenant_id
  agent_exists
  agent_enabled
  input.jwt.azp
  not agent_azp_aud_valid
  reason := {
    "code": "AGENT_INVALID_CLIENT",
    "message": sprintf(
      "Client '%s' is not authorized to access agent '%s' in tenant '%s'",
      [input.jwt.azp, input.agent.agent_id, input.tenant_id]
    ),
    "source": "agent_access",
    "jwt_claim": "azp+aud"
  }
}

# ═══════════════════════════════════════════════════════════════════════════════
# Phase 2 — Agent-level model restriction gate checks
# ═══════════════════════════════════════════════════════════════════════════════

# ─── Deny: agent has allowed_models but this model is not listed ─────────────
result := {
  "allow": false,
  "reasons": [reason]
} if {
  agent_gates_pass
  input.model
  input.model.model_id
  agent_has_allowed_models
  not agent_model_listed
  reason := {
    "code": "AGENT_MODEL_NOT_ALLOWED",
    "message": sprintf(
      "Model '%s' is not in the allowed models for agent '%s'",
      [input.model.model_id, input.agent.agent_id]
    ),
    "source": "agent_access",
    "agent_id": input.agent.agent_id,
    "model_id": input.model.model_id,
  }
}

# ─── Deny: model explicitly denied for this agent ───────────────────────────
result := {
  "allow": false,
  "reasons": [reason]
} if {
  agent_gates_pass
  input.model
  input.model.model_id
  agent_has_allowed_models
  agent_model_listed
  not agent_model_allowed
  reason := {
    "code": "AGENT_MODEL_DENIED",
    "message": sprintf(
      "Model '%s' is denied for agent '%s' in tenant '%s'",
      [input.model.model_id, input.agent.agent_id, input.tenant_id]
    ),
    "source": "agent_access",
    "agent_id": input.agent.agent_id,
    "model_id": input.model.model_id,
  }
}

# ─── Policy checks: each returns [] (pass) or [reason] (fail) ───────────────

default region_deny := []

region_deny := [reason] if {
  agent_gates_pass
  input.region
  not region_allowed
  reason := {
    "code": "AGENT_REGION_DENIED",
    "message": sprintf(
      "Agent '%s' is not allowed in region '%s'",
      [input.agent.agent_id, input.region]
    ),
    "source": "agent_access",
    "agent_id": input.agent.agent_id,
    "region": input.region
  }
}

default calling_agent_deny := []

calling_agent_deny := [reason] if {
  agent_gates_pass
  input.agent.source_agent_id
  not calling_agent_allowed
  reason := {
    "code": "CALLING_AGENT_NOT_ALLOWED",
    "message": sprintf(
      "Agent '%s' is not authorized to call agent '%s'",
      [input.agent.source_agent_id, input.agent.agent_id]
    ),
    "source": "agent_access",
    "source_agent_id": input.agent.source_agent_id,
    "target_agent_id": input.agent.agent_id
  }
}

default role_deny := []

role_deny := [reason] if {
  agent_gates_pass
  not role_allowed
  reason := {
    "code": "AGENT_ROLE_ACCESS_DENIED",
    "message": sprintf(
      "None of the user's roles grant access to agent '%s'",
      [input.agent.agent_id]
    ),
    "source": "agent_access",
    "agent_id": input.agent.agent_id
  }
}

default tools_deny := []

tools_deny := [reason] if {
  agent_gates_pass
  input.agent.tools
  not all_tools_allowed
  reason := {
    "code": "AGENT_TOOL_ACCESS_DENIED",
    "message": sprintf(
      "Agent '%s' does not have access to one or more requested tools",
      [input.agent.agent_id]
    ),
    "source": "agent_access",
    "agent_id": input.agent.agent_id,
    "denied_tools": denied_tools
  }
}

default connectors_deny := []

connectors_deny := [reason] if {
  agent_gates_pass
  input.agent.connectors
  not all_connectors_allowed
  reason := {
    "code": "AGENT_CONNECTOR_ACCESS_DENIED",
    "message": sprintf(
      "Agent '%s' does not have access to one or more requested connectors",
      [input.agent.agent_id]
    ),
    "source": "agent_access",
    "agent_id": input.agent.agent_id,
    "denied_connectors": denied_connectors
  }
}

# ─── Agent model policy checks (narrowing) ──────────────────────────────────

default agent_model_usage_type_deny := []

agent_model_usage_type_deny := [reason] if {
  agent_model_gates_pass
  agent_model_config.allowed_usage_types
  input.model.usage_type
  not agent_model_usage_type_allowed
  reason := {
    "code": "AGENT_MODEL_USAGE_TYPE_DENIED",
    "message": sprintf(
      "Usage type '%s' is not allowed on model '%s' for agent '%s'",
      [input.model.usage_type, input.model.model_id, input.agent.agent_id]
    ),
    "source": "agent_access",
    "agent_id": input.agent.agent_id,
    "model_id": input.model.model_id,
    "usage_type": input.model.usage_type,
  }
}

default agent_model_region_deny := []

agent_model_region_deny := [reason] if {
  agent_model_gates_pass
  agent_model_config.allowed_regions
  input.region
  not agent_model_region_allowed
  reason := {
    "code": "AGENT_MODEL_REGION_DENIED",
    "message": sprintf(
      "Model '%s' is not allowed in region '%s' for agent '%s'",
      [input.model.model_id, input.region, input.agent.agent_id]
    ),
    "source": "agent_access",
    "agent_id": input.agent.agent_id,
    "model_id": input.model.model_id,
    "region": input.region,
  }
}

default agent_model_classification_deny := []

agent_model_classification_deny := [reason] if {
  agent_model_gates_pass
  agent_model_config.allowed_classifications
  input.classification_context
  input.classification_context.data_class
  not agent_model_classification_allowed
  reason := {
    "code": "AGENT_MODEL_CLASSIFICATION_DENIED",
    "message": sprintf(
      "Model '%s' is not allowed for data classification '%s' in agent '%s'",
      [input.model.model_id, input.classification_context.data_class, input.agent.agent_id]
    ),
    "source": "agent_access",
    "agent_id": input.agent.agent_id,
    "model_id": input.model.model_id,
    "classification": input.classification_context.data_class,
  }
}

# Agent model policy failure reasons combined
agent_model_policy_deny_reasons := array.concat(
  array.concat(agent_model_usage_type_deny, agent_model_region_deny),
  agent_model_classification_deny,
)

# Agent access policy failure reasons (without model restrictions)
agent_access_policy_deny_reasons := array.concat(
  array.concat(
    array.concat(
      array.concat(region_deny, calling_agent_deny),
      role_deny
    ),
    tools_deny
  ),
  connectors_deny
)

# All policy failure reasons combined — agent access + agent model restrictions
policy_deny_reasons := array.concat(
  agent_access_policy_deny_reasons,
  agent_model_policy_deny_reasons
)

# Agent model denials are resolved if there are none, or if waiver covers them
agent_model_denials_resolved if {
  count(agent_model_policy_deny_reasons) == 0
}

agent_model_denials_resolved if {
  count(agent_model_policy_deny_reasons) > 0
  agent_model_active_waiver_valid
}

# Agent access denials are resolved if there are none, or if waiver covers them
agent_access_denials_resolved if {
  count(agent_access_policy_deny_reasons) == 0
}

agent_access_denials_resolved if {
  count(agent_access_policy_deny_reasons) > 0
  active_waiver_valid
}

# All policy denials resolved (both agent access and agent model)
all_policy_denials_resolved if {
  agent_access_denials_resolved
  agent_model_denials_resolved
}

# Agent model gate denied — model not listed or explicitly denied
# Used to guard policy-check-based result rules from firing when a gate deny
# has already produced the result.
agent_model_gate_denied if {
  agent_gates_pass
  input.model
  input.model.model_id
  agent_has_allowed_models
  not agent_model_listed
}

agent_model_gate_denied if {
  agent_gates_pass
  input.model
  input.model.model_id
  agent_has_allowed_models
  agent_model_listed
  not agent_model_allowed
}

# ─── Allow with agent waiver (agent access denials, no agent model denials) ──
result := {
  "allow": true,
  "reasons": [],
  "waiver_applied": {
    "waiver_id": active_waiver.waiver_id,
    "expires_at": active_waiver.expires_at,
    "approved_by": active_waiver.approved_by,
    "overridden_reasons": agent_access_policy_deny_reasons
  }
} if {
  agent_gates_pass
  not agent_model_gate_denied
  count(agent_access_policy_deny_reasons) > 0
  count(agent_model_policy_deny_reasons) == 0
  active_waiver_valid
}

# ─── Allow with agent model waiver (model denials, no agent access denials) ──
result := {
  "allow": true,
  "reasons": [],
  "waiver_applied": {
    "waiver_id": agent_model_active_waiver.waiver_id,
    "expires_at": agent_model_active_waiver.expires_at,
    "approved_by": agent_model_active_waiver.approved_by,
    "overridden_reasons": agent_model_policy_deny_reasons
  }
} if {
  agent_gates_pass
  not agent_model_gate_denied
  count(agent_model_policy_deny_reasons) > 0
  count(agent_access_policy_deny_reasons) == 0
  agent_model_active_waiver_valid
}

# ─── Allow with both waivers (agent access + model denials, both resolved) ───
# Backward-compatibility precedence: waiver_id/expires_at/approved_by refer to the
# agent waiver. Additional waiver_ids/waivers include both [agent, agent_model].
result := {
  "allow": true,
  "reasons": [],
  "waiver_applied": {
    "waiver_id": active_waiver.waiver_id,
    "primary_waiver_scope": "agent",
    "waiver_ids": [active_waiver.waiver_id, agent_model_active_waiver.waiver_id],
    "waivers": [
      {
        "waiver_id": active_waiver.waiver_id,
        "expires_at": active_waiver.expires_at,
        "approved_by": active_waiver.approved_by,
        "scope_resource_type": "agent"
      },
      {
        "waiver_id": agent_model_active_waiver.waiver_id,
        "expires_at": agent_model_active_waiver.expires_at,
        "approved_by": agent_model_active_waiver.approved_by,
        "scope_resource_type": "agent_model"
      }
    ],
    "expires_at": active_waiver.expires_at,
    "approved_by": active_waiver.approved_by,
    "overridden_reasons": policy_deny_reasons
  }
} if {
  agent_gates_pass
  not agent_model_gate_denied
  count(agent_access_policy_deny_reasons) > 0
  count(agent_model_policy_deny_reasons) > 0
  active_waiver_valid
  agent_model_active_waiver_valid
}

# ─── Deny: policy checks failed with no waiver coverage ─────────────────────
result := {
  "allow": false,
  "reasons": policy_deny_reasons
} if {
  agent_gates_pass
  not agent_model_gate_denied
  count(policy_deny_reasons) > 0
  not all_policy_denials_resolved
}

# ─── Allow: gates pass and every policy check passes ─────────────────────────
result := {
  "allow": true,
  "reasons": []
} if {
  agent_gates_pass
  not agent_model_gate_denied
  count(policy_deny_reasons) == 0
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Agent existence & state
# ═══════════════════════════════════════════════════════════════════════════════

agent_config := data.data.v1.tenants[input.tenant_id].agent_rules[input.agent.agent_id]

agent_exists if {
  data.data.v1.tenants[input.tenant_id].agent_rules[input.agent.agent_id]
}

agent_enabled if {
  agent_config.enabled == true
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — azp + aud validation against agent's associated_clients
# ═══════════════════════════════════════════════════════════════════════════════

agent_azp_aud_valid if {
  some client in agent_config.associated_clients
  client.name == input.jwt.azp
  "null" in client.allowed_audience
  not input.jwt.aud
}

agent_azp_aud_valid if {
  some client in agent_config.associated_clients
  client.name == input.jwt.azp
  input.jwt.aud
  input.jwt.aud == client.allowed_audience[_]
  input.jwt.aud != "null"
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Agent gates (must ALL pass before policy checks run)
# ═══════════════════════════════════════════════════════════════════════════════

agent_gates_pass if {
  input.agent.agent_id
  input.tenant_id
  agent_exists
  agent_enabled
  input.jwt.azp
  agent_azp_aud_valid
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Region validation
# ═══════════════════════════════════════════════════════════════════════════════

region_allowed if {
  input.region == agent_config.allowed_regions[_]
}

region_allowed if {
  "*" == agent_config.allowed_regions[_]
}

region_allowed if {
  not input.region
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Calling agent validation
# ═══════════════════════════════════════════════════════════════════════════════

calling_agent_allowed if {
  input.agent.source_agent_id == agent_config.allowed_calling_agents[_]
}

calling_agent_allowed if {
  "*" == agent_config.allowed_calling_agents[_]
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Role validation
# ═══════════════════════════════════════════════════════════════════════════════

role_allowed if {
  some role in input.identity.roles
  role == agent_config.allowed_roles[_]
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Tool validation
# ═══════════════════════════════════════════════════════════════════════════════

all_tools_allowed if {
  every tool in input.agent.tools {
    tool_is_allowed(tool)
  }
}

tool_is_allowed(tool) if {
  tool == agent_config.allowed_tools[_]
}

tool_is_allowed(_) if {
  "*" == agent_config.allowed_tools[_]
}

denied_tools := [t |
  some t in input.agent.tools
  not tool_is_allowed(t)
]

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Connector validation
# ═══════════════════════════════════════════════════════════════════════════════

all_connectors_allowed if {
  every conn in input.agent.connectors {
    connector_is_allowed(conn)
  }
}

connector_is_allowed(conn) if {
  conn == agent_config.allowed_connectors[_]
}

connector_is_allowed(_) if {
  "*" == agent_config.allowed_connectors[_]
}

denied_connectors := [c |
  some c in input.agent.connectors
  not connector_is_allowed(c)
]

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Active waiver lookup and validation
# ═══════════════════════════════════════════════════════════════════════════════

active_waiver := w if {
  some w in data.data.v1.tenants[input.tenant_id].waiver.agent_waiver[input.agent.agent_id]
  w.scope_resource_type == "agent"
  time.parse_rfc3339_ns(w.expires_at) > time.now_ns()
  waiver_region_matches(w)
}

active_waiver_valid if { active_waiver }

waiver_region_matches(w) if { w.region == "*" }

waiver_region_matches(w) if { not w.region }

waiver_region_matches(_) if { not input.region }

waiver_region_matches(w) if { w.region == input.region }

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Agent model restriction existence and gate
# ═══════════════════════════════════════════════════════════════════════════════

# Agent has any allowed_models defined
agent_has_allowed_models if {
  agent_config.allowed_models
}

# The specific model is listed in agent's allowed_models
agent_model_listed if {
  agent_config.allowed_models[input.model.model_id]
}

agent_model_config := agent_config.allowed_models[input.model.model_id]

# Model is allowed at agent level (not explicitly denied)
agent_model_allowed if {
  agent_model_config.allowed == true
}

# Also allow if "allowed" key is absent (only narrowing fields present)
agent_model_allowed if {
  not agent_model_config.allowed == false
  not agent_model_config.allowed == true
}

# Agent model gates pass: agent gates pass + model context present + model listed + model allowed
agent_model_gates_pass if {
  agent_gates_pass
  input.model
  input.model.model_id
  agent_has_allowed_models
  agent_model_listed
  agent_model_allowed
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Agent model usage type validation
# ═══════════════════════════════════════════════════════════════════════════════

agent_model_usage_type_allowed if {
  input.model.usage_type == agent_model_config.allowed_usage_types[_]
}

agent_model_usage_type_allowed if {
  "*" == agent_model_config.allowed_usage_types[_]
}

agent_model_usage_type_allowed if {
  not input.model.usage_type
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Agent model region validation
# ═══════════════════════════════════════════════════════════════════════════════

agent_model_region_allowed if {
  input.region == agent_model_config.allowed_regions[_]
}

agent_model_region_allowed if {
  "*" == agent_model_config.allowed_regions[_]
}

agent_model_region_allowed if {
  not input.region
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Agent model classification validation
# ═══════════════════════════════════════════════════════════════════════════════

agent_model_classification_allowed if {
  input.classification_context.data_class == agent_model_config.allowed_classifications[_]
}

agent_model_classification_allowed if {
  "*" == agent_model_config.allowed_classifications[_]
}

# ═══════════════════════════════════════════════════════════════════════════════
# Helpers — Agent model waiver lookup and validation
# ═══════════════════════════════════════════════════════════════════════════════

agent_model_active_waiver := w if {
  some w in data.data.v1.tenants[input.tenant_id].waiver.agent_waiver[input.agent.agent_id]
  w.scope_resource_type == "agent_model"
  w.model_id == input.model.model_id
  time.parse_rfc3339_ns(w.expires_at) > time.now_ns()
  agent_model_waiver_usage_type_matches(w)
  agent_model_waiver_classification_matches(w)
  agent_model_waiver_region_matches(w)
}

agent_model_active_waiver_valid if { agent_model_active_waiver }

agent_model_waiver_usage_type_matches(w) if { w.usage_type == "*" }
agent_model_waiver_usage_type_matches(_) if { not input.model.usage_type }
agent_model_waiver_usage_type_matches(w) if { w.usage_type == input.model.usage_type }

agent_model_waiver_classification_matches(w) if { w.classification == "*" }
agent_model_waiver_classification_matches(_) if { not input.classification_context.data_class }
agent_model_waiver_classification_matches(w) if { w.classification == input.classification_context.data_class }

agent_model_waiver_region_matches(w) if { w.region == "*" }
agent_model_waiver_region_matches(w) if { not w.region }
agent_model_waiver_region_matches(_) if { not input.region }
agent_model_waiver_region_matches(w) if { w.region == input.region }
