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
    def test_evaluate_permission_allows_with_tenant_scope_assignment(self):
        tenant_id = "tenant-1"
        user_id = "user-1"
        permission_key = "project.metadata.edit"

        permission = RbacPermission(
            permission_id=uuid4(),
            tenant_id=tenant_id,
            permission_key=permission_key,
            display_name="Edit Project",
            description=None,
            scope="project",
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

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

        fake_session = _FakeSession(
            [
                _FakeResult(first_value=permission),
                _FakeResult(all_value=[(assignment, role)]),
                _FakeResult(first_value=object()),
            ]
        )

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

        fake_session = _FakeSession(
            [
                _FakeResult(first_value=permission),
                _FakeResult(all_value=[(assignment, role)]),
            ]
        )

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

    def test_evaluate_permission_allows_with_matching_scoped_assignment(self):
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
            role_key="journey-editor",
            display_name="Journey Editor",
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
            scope_id=scope_id,
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        fake_session = _FakeSession(
            [
                _FakeResult(first_value=permission),
                _FakeResult(all_value=[(assignment, role)]),
                _FakeResult(first_value=object()),
            ]
        )

        allowed, matched_roles, reason = RbacService.evaluate_permission(
            fake_session,
            tenant_id=tenant_id,
            user_id=user_id,
            permission_key=permission_key,
            scope_type="journey",
            scope_id=scope_id,
        )

        self.assertTrue(allowed)
        self.assertEqual(matched_roles, ["journey-editor"])
        self.assertEqual(reason, "allowed")


if __name__ == "__main__":
    unittest.main()
