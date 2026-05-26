"""Project authorization helpers for project-scoped actions.

Flow
====

The Canvas BFF owns the *role* of a user on a project (stored in Postgres on
``Project.team_members`` JSONB and the ``project_team_member`` table).  All
*policy* decisions — which role can perform which action — live in OPA in the
centralized ``312826_OPA`` repo (``opa/policies/authz/v1/access/project.rego``).

For every project-scoped action the BFF therefore:

1. Resolves the caller's role on the project from Postgres
   (``ProjectAuthorizationService.resolve_role``).
2. Calls OPA via :func:`app.services.opa_policy_engine.evaluate_project_permission`
   to decide whether that role is allowed.  If OPA is unreachable (e.g. local
   dev) the engine falls back to an in-process matrix that mirrors the Rego
   module, so behavior stays consistent.
3. Raises :class:`ForbiddenError` on deny, exposes a typed
   :class:`ProjectAccessContext` on allow.

The same primitives drive a UI capability lookup (``get_capabilities``) so the
web app can disable buttons the caller's role would not be permitted to use.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from uuid import UUID

from sqlmodel import Session, select

from app.api.exceptions import ForbiddenError, NotFoundError
from app.db.engine import engine
from app.db.models import Project, ProjectTeamMember
from app.services.opa_policy_engine import (
    OpaDecision,
    evaluate_project_permission,
    fallback_permissions_for_role,
    normalize_role,
)


class ProjectPermission(str, Enum):
    """Project-scoped permissions enforced by OPA.

    Values must stay in lockstep with the role → permission matrix in
    ``312826_OPA/opa/policies/authz/v1/access/project.rego``.
    """

    METADATA_VIEW = "project.metadata.view"
    METADATA_EDIT = "project.metadata.edit"
    MEMBER_MANAGE = "project.member.manage"
    ARCHIVE = "project.archive"
    DELETE = "project.delete"
    SESSION_CREATE = "project.session.create"
    JOURNEY_CREATE = "project.journey.create"
    JOURNEY_VIEW_ALL = "project.journey.view_all"


# Capability flag → underlying OPA permission key.  Used by the UI
# capability endpoint so the frontend can stay free of permission-string
# string-matching while still mapping 1:1 to OPA decisions.
_CAPABILITY_PERMISSIONS: dict[str, ProjectPermission] = {
    "can_view": ProjectPermission.METADATA_VIEW,
    "can_edit": ProjectPermission.METADATA_EDIT,
    "can_manage_members": ProjectPermission.MEMBER_MANAGE,
    "can_archive": ProjectPermission.ARCHIVE,
    "can_delete": ProjectPermission.DELETE,
    "can_restore": ProjectPermission.ARCHIVE,
    "can_create_session": ProjectPermission.SESSION_CREATE,
    "can_create_journey": ProjectPermission.JOURNEY_CREATE,
    "can_view_all_journeys": ProjectPermission.JOURNEY_VIEW_ALL,
}


@dataclass(frozen=True)
class ProjectAccessContext:
    """Resolved access data for a user on a project."""

    tenant_id: str
    project_id: UUID
    user_id: str
    role: str
    decision_source: str = "fallback"


@dataclass(frozen=True)
class ProjectCapabilities:
    """Capability flags + role for the UI."""

    role: str
    capabilities: dict[str, bool]


class ProjectAuthorizationService:
    """Utility service to validate project access and permissions."""

    @staticmethod
    def require_project_access(
        tenant_id: str,
        project_id: UUID,
        user_id: str,
    ) -> ProjectAccessContext:
        """Ensure a user can access a non-deleted project.

        Returns the resolved access context (including their project role)
        or raises :class:`NotFoundError` / :class:`ForbiddenError`.
        """
        role = ProjectAuthorizationService.resolve_role(
            tenant_id=tenant_id,
            project_id=project_id,
            user_id=user_id,
            require_active=True,
        )
        if role is None:
            # Same surface for "no role" as "no project" so we don't leak
            # project existence to non-members (AC8).
            raise ForbiddenError("Access to project denied")

        return ProjectAccessContext(
            tenant_id=tenant_id,
            project_id=project_id,
            user_id=user_id,
            role=role,
        )

    @staticmethod
    def require_permission(
        tenant_id: str,
        project_id: UUID,
        user_id: str,
        permission: ProjectPermission,
        *,
        jwt_claims: dict | None = None,
    ) -> ProjectAccessContext:
        """Ensure ``user_id`` has ``permission`` on ``project_id``.

        Delegates the actual decision to OPA (with fallback to the in-process
        matrix).  Raises :class:`ForbiddenError` on deny.
        """
        access = ProjectAuthorizationService.require_project_access(
            tenant_id=tenant_id,
            project_id=project_id,
            user_id=user_id,
        )

        decision: OpaDecision = evaluate_project_permission(
            tenant_id=tenant_id,
            user_id=user_id,
            user_roles=[access.role],
            permission_key=permission.value,
            project_id=str(project_id),
            jwt_claims=jwt_claims,
        )

        if not decision.allow:
            raise ForbiddenError("Permission denied")

        return ProjectAccessContext(
            tenant_id=access.tenant_id,
            project_id=access.project_id,
            user_id=access.user_id,
            role=access.role,
            decision_source=decision.source,
        )

    @staticmethod
    def get_capabilities(
        tenant_id: str,
        project_id: UUID,
        user_id: str,
    ) -> ProjectCapabilities | None:
        """Return the caller's role + capability flag map for the UI.

        Capabilities are derived from the in-process role→permission matrix
        (which mirrors the central Rego module) in a single pass — this
        keeps the project-detail response cheap and avoids N OPA round-trips
        per page load.  Server-side *enforcement* of write actions still
        goes through OPA via :meth:`require_permission`, so OPA remains the
        authoritative decision point.

        Returns ``None`` when the caller has no role on the project, so the
        caller can decide whether to surface that as 404/403 or just omit
        the field from a response.
        """
        role = ProjectAuthorizationService.resolve_role(
            tenant_id=tenant_id,
            project_id=project_id,
            user_id=user_id,
            require_active=False,
        )
        if role is None:
            return None

        granted = fallback_permissions_for_role(role)
        capabilities = {
            flag: permission.value in granted
            for flag, permission in _CAPABILITY_PERMISSIONS.items()
        }
        return ProjectCapabilities(role=role, capabilities=capabilities)

    @staticmethod
    def resolve_role(
        tenant_id: str,
        project_id: UUID,
        user_id: str,
        *,
        require_active: bool = True,
    ) -> str | None:
        """Resolve a caller's normalized project role from Postgres.

        Order of resolution:
          1. ``project.user_id`` / ``project.created_by`` ⇒ ``owner``
          2. Embedded ``project.team_members`` JSONB ⇒ member.role
          3. ``project_team_member`` table ⇒ row.role

        The returned role is normalized to one of ``owner``/``editor``/
        ``member`` (or ``None`` if no match) so it is directly usable by
        OPA without further translation.
        """
        with Session(engine) as session:
            query = select(Project).where(
                Project.project_id == project_id,
                Project.tenant_id == tenant_id,
            )
            if require_active:
                query = query.where(Project.deleted_at == None)  # noqa: E711
            project = session.exec(query).first()
            if not project:
                # Treat missing/archived projects as "no role" so the deny
                # path can stay generic and avoid leaking existence.
                if require_active:
                    raise NotFoundError("Project not found", resource="project")
                return None

            if project.user_id == user_id or project.created_by == user_id:
                return "owner"

            for member in project.team_members or []:
                if not isinstance(member, dict):
                    continue
                member_user_id = member.get("user_id") or member.get("id")
                if member_user_id is None or str(member_user_id) != user_id:
                    continue
                normalized = normalize_role(member.get("role"))
                return normalized or "member"

            member_record = session.exec(
                select(ProjectTeamMember).where(
                    ProjectTeamMember.project_id == project.project_id,
                    ProjectTeamMember.user_id == user_id,
                    ProjectTeamMember.tenant_id == tenant_id,
                )
            ).first()
            if member_record is None:
                return None

            normalized = normalize_role(getattr(member_record, "role", None))
            return normalized or "member"
