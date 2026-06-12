"""Agent permission taxonomy & per-type policy (RIAI-6196, Phase 3).

See ``docs/agent-identity/permission-taxonomy.md`` for the canonical reference.
Permissions use a ``resource:action`` convention; wildcards are rejected.
"""

from app.api.exceptions import AppException

INVOKE_PERMISSION = "agent:invoke"

# Full catalogue of recognized permissions.
KNOWN_PERMISSIONS: frozenset[str] = frozenset(
    {
        "agent:invoke",
        "kb:read",
        "memory:read",
        "memory:write",
        "tools:web_search",
        "tools:mcp",
        "connectors:read",
        "connectors:write",
    }
)

DEFAULT_AGENT_TYPE = "assistant"

# Default permission policy per agent_type. A requested permission set must be a
# subset of the entry for its agent_type.
PERMISSION_POLICY: dict[str, set[str]] = {
    "assistant": {"agent:invoke", "kb:read", "memory:read", "tools:web_search"},
    "classifier": {"agent:invoke", "kb:read", "tools:web_search"},
    "retriever": {"agent:invoke", "kb:read", "memory:read", "tools:web_search"},
    "executor": {
        "agent:invoke",
        "kb:read",
        "memory:read",
        "memory:write",
        "tools:web_search",
        "tools:mcp",
    },
}


class PermissionScopeError(AppException):
    """Raised (422) when requested permissions are out of scope or use wildcards."""

    def __init__(self, message: str, details=None):
        super().__init__(
            code="PERMISSION_SCOPE_ERROR",
            message=message,
            status_code=422,
            details=details,
        )


def allowed_permissions_for(agent_type: str | None) -> set[str]:
    """Return the allowed permission set for an agent_type (falls back to default)."""
    return set(PERMISSION_POLICY.get(agent_type or DEFAULT_AGENT_TYPE, PERMISSION_POLICY[DEFAULT_AGENT_TYPE]))


def validate_permissions(agent_type: str | None, requested: list[str] | None) -> list[str]:
    """Validate requested permissions against the agent_type policy.

    Raises ``PermissionScopeError`` (422) on wildcards or out-of-scope grants.
    Returns the (unchanged) requested list on success.
    """
    requested = requested or []

    wildcards = sorted({p for p in requested if "*" in p})
    if wildcards:
        raise PermissionScopeError(
            f"Wildcard permissions are not allowed: {wildcards}",
            details={"wildcards": wildcards},
        )

    allowed = allowed_permissions_for(agent_type)
    unauthorized = sorted(set(requested) - allowed)
    if unauthorized:
        raise PermissionScopeError(
            f"Permissions not allowed for agent_type '{agent_type or DEFAULT_AGENT_TYPE}': {unauthorized}",
            details={"unauthorized": unauthorized, "allowed": sorted(allowed)},
        )
    return requested
