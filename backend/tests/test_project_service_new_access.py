import unittest
from types import SimpleNamespace
from uuid import uuid4

from app.services import project_service_new


class _Result:
    def __init__(self, row):
        self._row = row

    def first(self):
        return self._row


class _FakeSession:
    def __init__(self, row):
        self._row = row
        self.exec_calls = 0

    def exec(self, _statement):
        self.exec_calls += 1
        return _Result(self._row)


class ProjectHasAccessTests(unittest.TestCase):
    def test_denies_user_removed_from_team_members_even_if_legacy_record_exists(self):
        project = SimpleNamespace(
            project_id=uuid4(),
            user_id="owner-1",
            created_by="owner-1",
            team_members=[{"user_id": "active-member"}],
        )
        session = _FakeSession(row=object())

        has_access = project_service_new._project_has_access(
            session=session,
            project=project,
            tenant_id="tenant-1",
            user_id="removed-member",
        )

        self.assertFalse(has_access)
        self.assertEqual(session.exec_calls, 0)

    def test_allows_user_from_legacy_membership_when_team_members_not_present(self):
        project = SimpleNamespace(
            project_id=uuid4(),
            user_id="owner-1",
            created_by="owner-1",
            team_members=None,
        )
        session = _FakeSession(row=object())

        has_access = project_service_new._project_has_access(
            session=session,
            project=project,
            tenant_id="tenant-1",
            user_id="legacy-member",
        )

        self.assertTrue(has_access)
        self.assertEqual(session.exec_calls, 1)

    def test_allows_current_team_member_from_team_members_json(self):
        project = SimpleNamespace(
            project_id=uuid4(),
            user_id="owner-1",
            created_by="owner-1",
            team_members=[{"id": "current-member"}],
        )
        session = _FakeSession(row=None)

        has_access = project_service_new._project_has_access(
            session=session,
            project=project,
            tenant_id="tenant-1",
            user_id="current-member",
        )

        self.assertTrue(has_access)
        self.assertEqual(session.exec_calls, 0)


if __name__ == "__main__":
    unittest.main()
