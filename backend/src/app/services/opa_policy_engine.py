"""OPA-backed policy engine for project RBAC decisions.

The role → permission matrix lives in the centralized OPA repo
(``312826_OPA``) under ``opa/policies/authz/v1/access/canvas_project.rego``.  This
module is a thin HTTP client that builds the standard decision-endpoint
input contract and ships it to OPA.

If OPA is unreachable (e.g. local dev without the sidecar / central
service) the same role-permission matrix is evaluated in-process so
callers don't fail open.  The fallback must stay in lockstep with the
Rego module.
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


# Fallback matrix — MUST stay in sync with the central canvas_project.rego in
# 312826_OPA (opa/policies/authz/v1/access/canvas_project.rego).  Kept here only
# so dev/test envs without an OPA sidecar still behave correctly.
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
            "project.session.view_all",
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


def fallback_permissions_for_role(role: str | None) -> frozenset[str]:
    """Return the full permission set granted to ``role`` by the in-process matrix.

    Used by callers (e.g. the UI capability lookup) that need to derive many
    flags for the same role without paying for N OPA round-trips.  The set
    is empty for unknown / missing roles.
    """
    normalized = normalize_role(role)
    if normalized is None:
        return frozenset()
    return _FALLBACK_ROLE_PERMISSIONS.get(normalized, frozenset())


def evaluate_project_permission(
    *,
    tenant_id: str,
    user_id: str,
    user_roles: list[str],
    permission_key: str,
    project_id: str | None = None,
    jwt_claims: dict | None = None,
    trace_context: dict | None = None,
) -> OpaDecision:
    """Ask the central OPA decision endpoint whether ``permission_key`` is
    allowed for ``user_roles`` on ``project_id`` in ``tenant_id``.

    ``user_roles`` is the caller's role(s) on the *specific project* (resolved
    by the BFF from its own data store). They are normalized to
    owner/editor/member before evaluation so any tenant-specific role aliases
    still resolve correctly.

    ``jwt_claims`` should at minimum contain ``azp`` (and ideally ``aud``)
    so the central pipeline can validate tenant + product context alongside
    the project-scope check.
    """
    normalized: list[str] = sorted(
        {normalized_role for normalized_role in (normalize_role(r) for r in user_roles) if normalized_role}
    )

    project_block: dict[str, object] = {
        "permission": permission_key,
        "user_roles": normalized,
    }
    if project_id is not None:
        project_block["project_id"] = str(project_id)

    payload: dict[str, object] = {
        "input": {
            "tenant_id": tenant_id,
            "identity": {
                "user_id": str(user_id),
                "roles": [],
            },
            "project": project_block,
        }
    }
    if jwt_claims:
        payload["input"]["jwt"] = jwt_claims
    if trace_context:
        payload["input"]["trace_context"] = trace_context

    if settings.opa_url:
        url = f"{settings.opa_url.rstrip('/')}/v1/data/{settings.opa_project_decision_path}"
        try:
            response = httpx.post(url, json=payload, timeout=settings.opa_request_timeout_seconds)
            response.raise_for_status()
            result = (response.json() or {}).get("result") or {}
            decision = str(result.get("decision") or "").lower()
            allow = decision == "allow"
            return OpaDecision(
                allow=allow,
                matched_roles=normalized if allow else [],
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
