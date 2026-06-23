"""Project authorization helpers for project-scoped actions.

Flow
====

The Canvas BFF owns the *role* of a user on a project (stored in Postgres on
``Project.team_members`` JSONB and the ``project_team_member`` table).  All
*policy* decisions — which role can perform which action — live in OPA in the
centralized ``312826_OPA`` repo (``opa/policies/authz/v1/access/canvas_project.rego``).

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
from typing import Any, Iterable
from uuid import UUID

from sqlmodel import Session, select

from app.api.exceptions import ForbiddenError, NotFoundError, ValidationError
from app.db.engine import engine
from app.db.models import Project, ProjectTeamMember
from app.services.opa_policy_engine import (
    OpaDecision,
    evaluate_project_permission,
    fallback_permissions_for_role,
    normalize_role,
)


_OWNER_ROLE = "owner"
_EDITOR_ROLE = "editor"


def _coerce_member_user_id(member: Any) -> str | None:
    """Best-effort extraction of a member's user id from heterogeneous shapes."""
    if member is None:
        return None
    if isinstance(member, dict):
        raw = member.get("user_id") or member.get("id")
    else:
        raw = getattr(member, "user_id", None) or getattr(member, "id", None)
    if raw is None:
        return None
    text = str(raw).strip()
    return text or None


def _coerce_member_role(member: Any) -> str | None:
    """Return the *normalized* role for a payload row (or None when absent)."""
    if member is None:
        return None
    if isinstance(member, dict):
        raw = member.get("role")
    else:
        raw = getattr(member, "role", None)
    return normalize_role(raw)


class ProjectPermission(str, Enum):
    """Project-scoped permissions enforced by OPA.

    Values must stay in lockstep with the role → permission matrix in
    ``312826_OPA/opa/policies/authz/v1/access/canvas_project.rego``.
    """

    METADATA_VIEW = "project.metadata.view"
    METADATA_EDIT = "project.metadata.edit"
    MEMBER_MANAGE = "project.member.manage"
    ARCHIVE = "project.archive"
    DELETE = "project.delete"
    SESSION_CREATE = "project.session.create"
    JOURNEY_CREATE = "project.journey.create"
    JOURNEY_VIEW_ALL = "project.journey.view_all"
    # Owner-only governance permission. When granted the BFF skips the
    # per-caller chat-session filter on `GET /v1/projects/{id}` so the
    # owner sees every member's sessions. Mirrors `JOURNEY_VIEW_ALL`.
    SESSION_VIEW_ALL = "project.session.view_all"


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
    "can_view_all_sessions": ProjectPermission.SESSION_VIEW_ALL,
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
    def validate_team_member_changes(
        *,
        tenant_id: str,
        project_id: UUID,
        caller_role: str,
        caller_user_id: str | None = None,
        incoming_members: Iterable[Any] | None,
    ) -> None:
        """Enforce project-RBAC invariants on a team-members PUT payload.

        Rules enforced (mirroring the documented Project RBAC scenarios):

          1. **Owner is unique and cannot be removed without explicit transfer.**
             The incoming list must contain exactly one row with role ``owner``,
             and that row's ``user_id`` must equal the project's canonical
             owner (``Project.user_id`` / ``Project.created_by``).  Removing or
             reassigning the owner via this endpoint is rejected with a
             :class:`ValidationError` — ownership must move through the
             dedicated transfer flow.

          2. **Editor cannot assign the Owner role.**
             When ``caller_role`` resolves to ``editor`` we additionally
             refuse any non-incumbent row that carries role ``owner``.  In
             practice this means an Editor can only edit / add rows with
             role ``editor`` or ``member``.

          3. **No caller may change their own role.**
             When ``caller_user_id`` appears in ``incoming_members`` with a
             role different from ``caller_role`` we reject the payload.  This
             matches the documented matrix ("Change own role: ❌ for all
             roles") and prevents an Editor from self-demoting to Member via
             a direct API call (the UI already hides this row, but the
             backend must enforce it independently).  Owners are also
             covered transitively by rule 1, but checking explicitly here
             keeps the error message specific.

        Parameters
        ----------
        tenant_id, project_id : str / UUID
            Identify the project whose canonical owner we read for the
            uniqueness check.
        caller_role : str
            The caller's already-resolved project role (see
            :class:`ProjectAccessContext.role`).  Used to apply the
            editor-specific restriction.
        caller_user_id : str | None
            The caller's user id (typically ``access_context.user_id``).
            Optional only for backward compatibility with older call sites;
            when ``None`` the self-role-change rule is skipped, so all
            production call sites should pass it.
        incoming_members : iterable
            The team_members payload supplied by the caller.  ``None`` /
            absent means "team_members not provided" → no validation needed.

        Raises
        ------
        ValidationError
            On any invariant violation.  The error messages are stable so the
            UI can pattern-match if needed.
        NotFoundError
            When the project does not exist or has been soft-deleted.
        """
        if incoming_members is None:
            return

        members_list = list(incoming_members)

        canonical_owner_id = ProjectAuthorizationService._resolve_canonical_owner_id(
            tenant_id=tenant_id, project_id=project_id
        )

        owners_in_payload: list[str] = []
        for member in members_list:
            normalized_role = _coerce_member_role(member)
            if normalized_role != _OWNER_ROLE:
                continue
            member_user_id = _coerce_member_user_id(member)
            if member_user_id is None:
                raise ValidationError(
                    "Owner row in team_members must include a user_id"
                )
            owners_in_payload.append(member_user_id)

        if len(owners_in_payload) == 0:
            raise ValidationError(
                "Project owner cannot be removed. Ownership can only change via an "
                "explicit owner transfer."
            )

        if len(owners_in_payload) > 1:
            raise ValidationError(
                "A project can have exactly one owner. Use the owner transfer flow "
                "to reassign ownership."
            )

        if canonical_owner_id is not None and owners_in_payload[0] != canonical_owner_id:
            raise ValidationError(
                "Project owner cannot be reassigned via team_members. Use the owner "
                "transfer flow to change ownership."
            )

        normalized_caller_role = normalize_role(caller_role)
        if normalized_caller_role == _EDITOR_ROLE:
            for member in members_list:
                normalized_role = _coerce_member_role(member)
                if normalized_role != _OWNER_ROLE:
                    continue
                member_user_id = _coerce_member_user_id(member)
                # Editor may keep the incumbent owner row as-is, but may not
                # introduce any *other* row with role=owner.
                if member_user_id != canonical_owner_id:
                    raise ValidationError(
                        "Editors cannot assign the Owner role. Only Editor or Member "
                        "roles may be granted."
                    )

        # Rule 3: caller cannot change their own role or remove themselves.
        # Non-owners are not permitted to omit their own row from the payload
        # (self-removal) nor to appear with a different role (self-role-change).
        # Owners are already covered by the owner-uniqueness rule above.
        if caller_user_id is not None and normalized_caller_role is not None:
            caller_row_found = False
            for member in members_list:
                member_user_id = _coerce_member_user_id(member)
                if member_user_id != caller_user_id:
                    continue
                caller_row_found = True
                row_role = _coerce_member_role(member)
                if row_role is None or row_role == normalized_caller_role:
                    continue
                raise ValidationError(
                    "You cannot change your own role on a project. Ask another "
                    "Owner or Editor to update it for you."
                )

            # Self-removal check: non-owners cannot omit themselves from the
            # members payload (which would effectively remove them).
            if not caller_row_found and normalized_caller_role != _OWNER_ROLE:
                raise ValidationError(
                    "You cannot remove yourself from a project. Ask an Owner or "
                    "Editor to remove you."
                )

    @staticmethod
    def _resolve_canonical_owner_id(
        *,
        tenant_id: str,
        project_id: UUID,
    ) -> str | None:
        """Return the project's canonical owner user_id.

        Prefers ``Project.user_id`` and falls back to ``Project.created_by``.
        Raises :class:`NotFoundError` when the project is missing or
        soft-deleted so the caller surfaces 404 consistently with the rest of
        the project-scoped endpoints.
        """
        with Session(engine) as session:
            project = session.exec(
                select(Project).where(
                    Project.project_id == project_id,
                    Project.tenant_id == tenant_id,
                    Project.deleted_at == None,  # noqa: E711
                )
            ).first()
            if project is None:
                raise NotFoundError("Project not found", resource="project")

            raw_owner = project.user_id or project.created_by
            if raw_owner is None:
                return None
            text = str(raw_owner).strip()
            return text or None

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
