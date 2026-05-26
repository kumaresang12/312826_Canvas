"""Tests for archived-project visibility and API wiring."""

import asyncio
import unittest
from unittest.mock import MagicMock, patch
from uuid import uuid4

from app.api.v1.project import get_archived_project_by_id, get_archived_projects
from app.services.project_service import list_archived_projects_for_tenant


def _make_conn_cur():
    """Return a (mock_conn, mock_cur) pair wired for context-manager usage."""
    mock_cur = MagicMock()
    mock_conn = MagicMock()
    mock_conn.cursor.return_value.__enter__ = MagicMock(return_value=mock_cur)
    mock_conn.cursor.return_value.__exit__ = MagicMock(return_value=False)
    return mock_conn, mock_cur


class TestArchivedProjectsServiceQuery(unittest.TestCase):
    """Verify archived-project listing is scoped to creator/assignee."""

    @patch("app.services.project_service.get_connection")
    def test_archived_query_scopes_to_creator_or_assignee(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchall.return_value = []

        list_archived_projects_for_tenant(tenant_id="tenant-1", user_id="user-1")

        sql = mock_cur.execute.call_args[0][0]
        self.assertIn("p.user_id = %s", sql)
        self.assertIn("FROM project_team_member ptm", sql)
        self.assertIn("ptm.user_id = %s", sql)
        self.assertIn("jsonb_array_elements", sql)
        self.assertIn("COALESCE(tm->>'id', tm->>'user_id') = %s", sql)

    @patch("app.services.project_service.get_connection")
    def test_archived_query_binds_user_for_creator_and_assignee_paths(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchall.return_value = []

        list_archived_projects_for_tenant(tenant_id="tenant-1", user_id="user-1")

        params = mock_cur.execute.call_args[0][1]
        self.assertEqual(
            params,
            ("tenant-1", "tenant-1", "user-1", "user-1", "user-1"),
        )

    @patch("app.services.project_service.get_connection")
    def test_archived_query_applies_project_id_filter(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchall.return_value = []
        project_id = uuid4()

        list_archived_projects_for_tenant(
            tenant_id="tenant-1",
            user_id="user-1",
            project_id=project_id,
        )

        sql = mock_cur.execute.call_args[0][0]
        params = mock_cur.execute.call_args[0][1]
        self.assertIn("AND p.project_id::text = %s", sql)
        self.assertEqual(params[-1], str(project_id))


class TestArchivedProjectsApiWiring(unittest.TestCase):
    """Verify API endpoints pass authenticated user scope to service layer."""

    @patch("app.api.v1.project.list_archived_projects_for_tenant")
    @patch("app.api.v1.project.extract_tenant_and_user")
    def test_get_archived_projects_passes_user_scope(
        self,
        mock_extract_tenant_and_user,
        mock_list_archived_projects,
    ):
        mock_extract_tenant_and_user.return_value = ("tenant-1", "user-1")
        mock_list_archived_projects.return_value = []

        result = asyncio.run(get_archived_projects(project_id=None, credentials=None))

        self.assertEqual(result, [])
        mock_list_archived_projects.assert_called_once_with(
            tenant_id="tenant-1",
            user_id="user-1",
            project_id=None,
        )

    @patch("app.api.v1.project.list_archived_projects_for_tenant")
    @patch("app.api.v1.project.extract_tenant_and_user")
    def test_get_archived_project_by_id_passes_user_scope(
        self,
        mock_extract_tenant_and_user,
        mock_list_archived_projects,
    ):
        mock_extract_tenant_and_user.return_value = ("tenant-1", "user-1")
        project_id = uuid4()
        mock_list_archived_projects.return_value = [
            {
                "project_id": str(project_id),
                "tenant_id": "tenant-1",
            }
        ]

        _ = asyncio.run(get_archived_project_by_id(project_id=project_id, credentials=None))

        mock_list_archived_projects.assert_called_once_with(
            tenant_id="tenant-1",
            user_id="user-1",
            project_id=project_id,
        )


if __name__ == "__main__":
    unittest.main()
