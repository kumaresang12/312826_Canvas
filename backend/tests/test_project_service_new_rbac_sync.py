import unittest
from datetime import datetime, timezone
from uuid import uuid4

from app.db.models import RbacRoleAssignment
from app.services.project_service_new import _sync_rbac_assignments


class _FakeResult:
    def __init__(self, all_value=None):
        self._all_value = all_value

    def all(self):
        return self._all_value


class _FakeSession:
    def __init__(self, exec_results):
        self._exec_results = list(exec_results)
        self.added = []

    def exec(self, _statement):
        if not self._exec_results:
            raise AssertionError("No fake result configured for exec() call")
        return self._exec_results.pop(0)

    def add(self, obj):
        self.added.append(obj)


class ProjectServiceNewRbacSyncTest(unittest.TestCase):
    def test_deactivates_assignment_for_removed_user(self):
        tenant_id = "tenant-1"
        project_id = uuid4()
        removed_user_id = "user-removed"

        assignment = RbacRoleAssignment(
            assignment_id=uuid4(),
            tenant_id=tenant_id,
            user_id=removed_user_id,
            role_id=uuid4(),
            scope_type="project",
            scope_id=str(project_id),
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        session = _FakeSession([_FakeResult(all_value=[assignment])])

        _sync_rbac_assignments(
            session,
            tenant_id=tenant_id,
            project_id=project_id,
            incoming_team_members=[
                {"user_id": "user-keep", "role_id": str(uuid4())},
            ],
        )

        self.assertFalse(assignment.is_active)
        self.assertIn(assignment, session.added)

    def test_deactivates_stale_assignment_when_role_changes(self):
        tenant_id = "tenant-1"
        project_id = uuid4()
        user_id = "user-1"
        old_role_id = uuid4()
        new_role_id = uuid4()

        assignment = RbacRoleAssignment(
            assignment_id=uuid4(),
            tenant_id=tenant_id,
            user_id=user_id,
            role_id=old_role_id,
            scope_type="project",
            scope_id=str(project_id),
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        session = _FakeSession([_FakeResult(all_value=[assignment])])

        _sync_rbac_assignments(
            session,
            tenant_id=tenant_id,
            project_id=project_id,
            incoming_team_members=[
                {"user_id": user_id, "role_id": str(new_role_id)},
            ],
        )

        self.assertFalse(assignment.is_active)
        self.assertIn(assignment, session.added)

    def test_keeps_assignment_active_when_user_and_role_match(self):
        tenant_id = "tenant-1"
        project_id = uuid4()
        user_id = "user-1"
        role_id = uuid4()

        assignment = RbacRoleAssignment(
            assignment_id=uuid4(),
            tenant_id=tenant_id,
            user_id=user_id,
            role_id=role_id,
            scope_type="project",
            scope_id=str(project_id),
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        session = _FakeSession([_FakeResult(all_value=[assignment])])

        _sync_rbac_assignments(
            session,
            tenant_id=tenant_id,
            project_id=project_id,
            incoming_team_members=[
                {"user_id": user_id, "role_id": str(role_id)},
            ],
        )

        self.assertTrue(assignment.is_active)
        self.assertEqual(session.added, [])


if __name__ == "__main__":
    unittest.main()
