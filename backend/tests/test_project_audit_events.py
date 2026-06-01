import asyncio
import unittest
from uuid import uuid4
from unittest.mock import patch
from fastapi import HTTPException

from app.api.v1 import project as project_api


class _FakeCursor:
    def __init__(
        self,
        *,
        audit_rows,
        user_rows_by_id,
        team_members,
        project_row,
        project_team_member_exists,
    ):
        self._audit_rows = audit_rows
        self._user_rows_by_id = user_rows_by_id
        self._team_members = team_members
        self._project_row = project_row
        self._project_team_member_exists = project_team_member_exists
        self._last_sql = ""
        self._last_params = ()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False

    def execute(self, sql, params):
        self._last_sql = sql
        self._last_params = params

    def fetchall(self):
        if "FROM audit_events" in self._last_sql:
            return self._audit_rows

        if 'FROM "user" u' in self._last_sql:
            requested_ids = set(self._last_params[1] or [])
            return [
                self._user_rows_by_id[user_id]
                for user_id in requested_ids
                if user_id in self._user_rows_by_id
            ]

        return []

    def fetchone(self):
        # Project details query used for membership check and active members
        if "owner_id" in self._last_sql:
            return self._project_row
        if "FROM project_team_member" in self._last_sql:
            return {"exists": 1} if self._project_team_member_exists else None
        return None


class _FakeConnection:
    def __init__(
        self,
        *,
        audit_rows,
        user_rows_by_id,
        team_members,
        project_row=None,
        project_team_member_exists=False,
    ):
        self._audit_rows = audit_rows
        self._user_rows_by_id = user_rows_by_id
        self._team_members = team_members
        self._project_row = project_row
        self._project_team_member_exists = project_team_member_exists

    def cursor(self, row_factory=None):
        return _FakeCursor(
            audit_rows=self._audit_rows,
            user_rows_by_id=self._user_rows_by_id,
            team_members=self._team_members,
            project_row=self._project_row
            if self._project_row is not None
            else {"owner_id": None, "created_by": None, "team_members": self._team_members},
            project_team_member_exists=self._project_team_member_exists,
        )

    def close(self):
        return None


class ProjectAuditEventsUsersTest(unittest.TestCase):
    def test_users_include_active_team_and_inactive_audit_only(self):
        project_id = uuid4()

        audit_rows = [
            {
                "event_type": "project.updated",
                "user_id": "user-active",
                "event_data": {"message": "Active user change"},
                "occurred_at": "2026-04-13T06:05:22.903693Z",
            },
            {
                "event_type": "project.updated",
                "user_id": "user-removed",
                "event_data": {"message": "Removed user change"},
                "occurred_at": "2026-04-13T06:05:22.922125Z",
            },
            {
                "event_type": "project.updated",
                "user_id": None,
                "event_data": {
                    "actor_name": "Historical Actor",
                    "message": "Legacy action",
                },
                "occurred_at": "2026-04-13T06:05:22.922125Z",
            },
        ]

        user_rows_by_id = {
            "user-active": {"user_id": "user-active", "username": "Ajith Rajendran"},
            "user-removed": {"user_id": "user-removed", "username": "Removed User"},
        }

        # Mirrors current create/edit flow where team members are stored on Project.team_members JSON.
        team_members = [
            {
                "user_id": "user-active",
                "first_name": "Ajith",
                "last_name": "Rajendran",
                "role": "Owner",
            },
            {
                "id": "user-team-only",
                "first_name": "Team",
                "last_name": "Only",
                "role": "Member",
            },
        ]

        fake_connection = _FakeConnection(
            audit_rows=audit_rows,
            user_rows_by_id=user_rows_by_id,
            team_members=team_members,
        )

        with patch.object(
            project_api,
            "extract_tenant_and_user_from_cookie_or_bearer",
            return_value=("tenant-1", "user-active"),
        ), patch.object(project_api, "get_connection", return_value=fake_connection):
            response = asyncio.run(
                project_api.get_project_audit_events(
                    project_id,
                    request=object(),
                    credentials=None,
                )
            )

        users_map = {user.username: user.active for user in response.users}

        self.assertTrue(users_map.get("Ajith Rajendran"))
        self.assertTrue(users_map.get("Team Only"))
        self.assertFalse(users_map.get("Removed User"))
        self.assertFalse(users_map.get("Historical Actor"))

    def test_duplicate_username_prefers_active_team_member(self):
        project_id = uuid4()

        audit_rows = [
            {
                "event_type": "project.updated",
                "user_id": "user-removed",
                "event_data": {"message": "Historical activity"},
                "occurred_at": "2026-04-13T07:05:22.922125Z",
            }
        ]

        user_rows_by_id = {
            # Same display name as active team member but this id is no longer on team.
            "user-removed": {"user_id": "user-removed", "username": "Ajith Rajendran"},
            "user-active": {"user_id": "user-active", "username": "Ajith Rajendran"},
        }

        team_members = [
            {
                "user_id": "user-active",
                "first_name": "Ajith",
                "last_name": "Rajendran",
                "role": "Owner",
            }
        ]

        fake_connection = _FakeConnection(
            audit_rows=audit_rows,
            user_rows_by_id=user_rows_by_id,
            team_members=team_members,
        )

        with patch.object(
            project_api,
            "extract_tenant_and_user_from_cookie_or_bearer",
            return_value=("tenant-1", "user-active"),
        ), patch.object(project_api, "get_connection", return_value=fake_connection):
            response = asyncio.run(
                project_api.get_project_audit_events(
                    project_id,
                    request=object(),
                    credentials=None,
                )
            )

        users_map = {user.username: user.active for user in response.users}

        self.assertIn("Ajith Rajendran", users_map)
        self.assertTrue(users_map["Ajith Rajendran"])

    def test_excludes_case_specific_general_messages(self):
        project_id = uuid4()

        audit_rows = [
            {
                "event_type": "journey.created",
                "user_id": "user-active",
                "event_data": {"message": "The journey has been successfully saved"},
                "occurred_at": "2026-04-13T06:05:22.953693Z",
            },
            {
                "event_type": "journey_step.updated",
                "user_id": "user-active",
                "event_data": {"message": "The step has been successfully updated"},
                "occurred_at": "2026-04-13T06:05:23.903693Z",
            },
            {
                "event_type": "project.updated",
                "user_id": "user-active",
                "event_data": {"message": "Project description updated"},
                "occurred_at": "2026-04-13T06:05:24.903693Z",
            },
        ]

        user_rows_by_id = {
            "user-active": {"user_id": "user-active", "username": "Ajith Rajendran"},
        }

        team_members = [
            {
                "user_id": "user-active",
                "first_name": "Ajith",
                "last_name": "Rajendran",
                "role": "Owner",
            }
        ]

        fake_connection = _FakeConnection(
            audit_rows=audit_rows,
            user_rows_by_id=user_rows_by_id,
            team_members=team_members,
        )

        with patch.object(
            project_api,
            "extract_tenant_and_user_from_cookie_or_bearer",
            return_value=("tenant-1", "user-active"),
        ), patch.object(project_api, "get_connection", return_value=fake_connection):
            response = asyncio.run(
                project_api.get_project_audit_events(
                    project_id,
                    request=object(),
                    credentials=None,
                )
            )

        general_messages = [entry.message for entry in response.audit_events.general]

        self.assertNotIn("The journey has been successfully saved", general_messages)
        self.assertNotIn("The step has been successfully updated", general_messages)
        self.assertIn("Project description updated", general_messages)

    def test_non_member_user_gets_403(self):
        project_id = uuid4()

        fake_connection = _FakeConnection(
            audit_rows=[],
            user_rows_by_id={},
            team_members=[],
            project_row={
                "owner_id": "owner-1",
                "created_by": "creator-1",
                "team_members": [{"user_id": "member-1"}],
            },
            project_team_member_exists=False,
        )

        with patch.object(
            project_api,
            "extract_tenant_and_user_from_cookie_or_bearer",
            return_value=("tenant-1", "outsider-1"),
        ), patch.object(project_api, "get_connection", return_value=fake_connection):
            with self.assertRaises(HTTPException) as raised:
                asyncio.run(
                    project_api.get_project_audit_events(
                        project_id,
                        request=object(),
                        credentials=None,
                    )
                )

        self.assertEqual(raised.exception.status_code, 403)

    def test_unknown_project_gets_404(self):
        project_id = uuid4()

        fake_connection = _FakeConnection(
            audit_rows=[],
            user_rows_by_id={},
            team_members=[],
            project_row=None,
            project_team_member_exists=False,
        )

        with patch.object(
            project_api,
            "extract_tenant_and_user_from_cookie_or_bearer",
            return_value=("tenant-1", "user-1"),
        ), patch.object(project_api, "get_connection", return_value=fake_connection):
            with self.assertRaises(HTTPException) as raised:
                asyncio.run(
                    project_api.get_project_audit_events(
                        project_id,
                        request=object(),
                        credentials=None,
                    )
                )

        self.assertEqual(raised.exception.status_code, 404)


if __name__ == "__main__":
    unittest.main()
