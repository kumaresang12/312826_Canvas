import unittest
from datetime import datetime, timezone
from uuid import uuid4

from app.db.models import RbacRoleAssignment
from app.services.project_service import _set_project_rbac_assignments_active_state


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


class ProjectServiceRbacAssignmentStateTest(unittest.TestCase):
    def test_deactivate_project_assignments(self):
        tenant_id = "tenant-1"
        project_id = uuid4()

        assignment = RbacRoleAssignment(
            assignment_id=uuid4(),
            tenant_id=tenant_id,
            user_id="user-1",
            role_id=uuid4(),
            scope_type="project",
            scope_id=str(project_id),
            is_active=True,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        session = _FakeSession([_FakeResult(all_value=[assignment])])

        _set_project_rbac_assignments_active_state(
            session,
            tenant_id=tenant_id,
            project_id=project_id,
            is_active=False,
        )

        self.assertFalse(assignment.is_active)
        self.assertIn(assignment, session.added)

    def test_reactivate_project_assignments(self):
        tenant_id = "tenant-1"
        project_id = uuid4()

        assignment = RbacRoleAssignment(
            assignment_id=uuid4(),
            tenant_id=tenant_id,
            user_id="user-2",
            role_id=uuid4(),
            scope_type="project",
            scope_id=str(project_id),
            is_active=False,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )

        session = _FakeSession([_FakeResult(all_value=[assignment])])

        _set_project_rbac_assignments_active_state(
            session,
            tenant_id=tenant_id,
            project_id=project_id,
            is_active=True,
        )

        self.assertTrue(assignment.is_active)
        self.assertIn(assignment, session.added)


if __name__ == "__main__":
    unittest.main()
