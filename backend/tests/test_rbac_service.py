import unittest
from datetime import datetime, timezone
from uuid import uuid4

from app.db.models import RbacPermission, RbacRole, RbacRoleAssignment
from app.services.rbac_service import RbacService


class _FakeResult:
    def __init__(self, first_value=None, all_value=None):
        self._first_value = first_value
        self._all_value = all_value

    def first(self):
        return self._first_value

    def all(self):
        return self._all_value


class _FakeSession:
    def __init__(self, results):
        self._results = list(results)

    def exec(self, _statement):
        if not self._results:
            raise AssertionError("No fake result configured for exec() call")
        return self._results.pop(0)


class RbacServiceEvaluatePermissionTest(unittest.TestCase):
    """Project role decisions go through OPA / the in-process Rego fallback.

    Tests rely on the in-process fallback (OPA_URL is unset in test envs) so
    the decision is deterministic given role keys that normalize to
    owner / editor / member.
    """

    def test_evaluate_permission_allows_project_editor_via_opa(self):
        tenant_id = "tenant-1"
        user_id = "user-1"
        permission_key = "project.metadata.edit"

        role = RbacRole(
            role_id=uuid4(),
            tenant_id=tenant_id,
            role_key="project-editor",
            display_name="Project Editor",
            description=None,
            assignment_scopes=["tenant", "project"],
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        assignment = RbacRoleAssignment(
            assignment_id=uuid4(),
            tenant_id=tenant_id,
            user_id=user_id,
            role_id=role.role_id,
            scope_type="tenant",
            scope_id=None,
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        # Only the assignments query is consumed; OPA fallback grants the
        # decision based on the normalized "editor" role.
        fake_session = _FakeSession([_FakeResult(all_value=[(assignment, role)])])

        allowed, matched_roles, reason = RbacService.evaluate_permission(
            fake_session,
            tenant_id=tenant_id,
            user_id=user_id,
            permission_key=permission_key,
            scope_type="project",
            scope_id=str(uuid4()),
        )

        self.assertTrue(allowed)
        self.assertEqual(matched_roles, ["project-editor"])
        self.assertEqual(reason, "allowed")

    def test_evaluate_permission_denies_when_scope_assignment_does_not_match(self):
        tenant_id = "tenant-1"
        user_id = "user-1"
        permission_key = "journey.structure.edit"
        requested_scope_id = str(uuid4())
        different_scope_id = str(uuid4())

        role = RbacRole(
            role_id=uuid4(),
            tenant_id=tenant_id,
            role_key="journey-owner",
            display_name="Journey Owner",
            description=None,
            assignment_scopes=["journey"],
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        assignment = RbacRoleAssignment(
            assignment_id=uuid4(),
            tenant_id=tenant_id,
            user_id=user_id,
            role_id=role.role_id,
            scope_type="journey",
            scope_id=different_scope_id,
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        fake_session = _FakeSession([_FakeResult(all_value=[(assignment, role)])])

        allowed, matched_roles, reason = RbacService.evaluate_permission(
            fake_session,
            tenant_id=tenant_id,
            user_id=user_id,
            permission_key=permission_key,
            scope_type="journey",
            scope_id=requested_scope_id,
        )

        self.assertFalse(allowed)
        self.assertEqual(matched_roles, [])
        self.assertEqual(reason, "no_role_assignment_for_scope")

    def test_evaluate_permission_falls_back_to_db_for_non_project_role(self):
        """Roles that don't normalize to owner/editor/member fall back to the
        DB role -> permission table so tenant_admin and custom roles keep
        working under the OPA-first architecture."""
        tenant_id = "tenant-1"
        user_id = "user-1"
        permission_key = "journey.structure.edit"
        scope_id = str(uuid4())

        permission = RbacPermission(
            permission_id=uuid4(),
            tenant_id=tenant_id,
            permission_key=permission_key,
            display_name="Edit Journey",
            description=None,
            scope="journey",
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        role = RbacRole(
            role_id=uuid4(),
            tenant_id=tenant_id,
            role_key="tenant-admin",
            display_name="Tenant Admin",
            description=None,
            assignment_scopes=["tenant"],
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        assignment = RbacRoleAssignment(
            assignment_id=uuid4(),
            tenant_id=tenant_id,
            user_id=user_id,
            role_id=role.role_id,
            scope_type="tenant",
            scope_id=None,
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        fake_session = _FakeSession(
            [
                _FakeResult(all_value=[(assignment, role)]),  # assignments
                _FakeResult(first_value=permission),  # DB fallback: RbacPermission lookup
                _FakeResult(first_value=object()),  # DB fallback: RbacRolePermission row
            ]
        )

        allowed, matched_roles, reason = RbacService.evaluate_permission(
            fake_session,
            tenant_id=tenant_id,
            user_id=user_id,
            permission_key=permission_key,
            scope_type="tenant",
            scope_id=scope_id,
        )

        self.assertTrue(allowed)
        self.assertEqual(matched_roles, ["tenant-admin"])
        self.assertEqual(reason, "allowed")


if __name__ == "__main__":
    unittest.main()
