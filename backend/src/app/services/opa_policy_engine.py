"""OPA-backed policy engine for project RBAC decisions.

The Rego file at `backend/policies/authz/project.rego` is the source of truth
for the project role -> permission matrix. This module is a thin HTTP client
that ships user roles + a permission key to OPA and returns the decision.

If OPA is unreachable (e.g. local dev without the sidecar) the same
role-permission matrix is evaluated in-process so callers don't fail open.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


_OWNER = "owner"
_EDITOR = "editor"
_MEMBER = "member"


# Fallback matrix — MUST stay in sync with backend/policies/authz/project.rego.
# Kept here only so dev/test envs without an OPA sidecar still behave correctly.
_FALLBACK_ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    _OWNER: frozenset(
        {
            "project.metadata.view",
            "project.metadata.edit",
            "project.member.manage",
            "project.archive",
            "project.delete",
            "project.session.create",
            "project.journey.create",
            "project.journey.view_all",
        }
    ),
    _EDITOR: frozenset(
        {
            "project.metadata.view",
            "project.metadata.edit",
            "project.member.manage",
            "project.session.create",
            "project.journey.create",
        }
    ),
    _MEMBER: frozenset(
        {
            "project.metadata.view",
            "project.session.create",
            "project.journey.create",
        }
    ),
}


@dataclass(frozen=True)
class OpaDecision:
    """Result of an OPA policy evaluation."""

    allow: bool
    matched_roles: list[str]
    source: str  # "opa" | "fallback"


def normalize_role(role_value: object) -> str | None:
    """Map any role text into the owner/editor/member buckets used by Rego."""
    if role_value is None:
        return None
    text = str(role_value).strip().lower()
    if not text:
        return None
    if "owner" in text:
        return _OWNER
    if "editor" in text:
        return _EDITOR
    if "member" in text:
        return _MEMBER
    return None


def evaluate_project_permission(
    *,
    user_roles: list[str],
    permission_key: str,
    scope_type: str = "project",
    context: dict | None = None,
) -> OpaDecision:
    """Ask OPA whether `permission_key` is allowed for the given user roles.

    `user_roles` is the list of RBAC role keys the user holds on the scope.
    They are normalized to owner/editor/member before evaluation so any
    tenant-specific role aliases still resolve correctly.
    """
    normalized: list[str] = sorted(
        {normalized_role for normalized_role in (normalize_role(r) for r in user_roles) if normalized_role}
    )

    payload = {
        "input": {
            "user_roles": normalized,
            "permission": permission_key,
            "scope_type": scope_type,
            "context": context or {},
        }
    }

    if settings.opa_url:
        url = f"{settings.opa_url.rstrip('/')}/v1/data/{settings.opa_project_decision_path}"
        try:
            response = httpx.post(url, json=payload, timeout=settings.opa_request_timeout_seconds)
            response.raise_for_status()
            result = (response.json() or {}).get("result") or {}
            return OpaDecision(
                allow=bool(result.get("allow", False)),
                matched_roles=list(result.get("matched_roles") or []),
                source="opa",
            )
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning(
                "OPA evaluation failed (url=%s, permission=%s): %s. Falling back to in-process policy.",
                url,
                permission_key,
                exc,
            )

    matched = sorted(
        role for role in normalized if permission_key in _FALLBACK_ROLE_PERMISSIONS.get(role, frozenset())
    )
    return OpaDecision(allow=bool(matched), matched_roles=matched, source="fallback")
