import unittest
from unittest.mock import MagicMock, patch
from uuid import uuid4

from app.services.project_service import get_project_notification_data


def _make_conn_cur():
    mock_cur = MagicMock()
    mock_conn = MagicMock()
    mock_conn.cursor.return_value.__enter__ = MagicMock(return_value=mock_cur)
    mock_conn.cursor.return_value.__exit__ = MagicMock(return_value=False)
    return mock_conn, mock_cur


class TestProjectNotificationData(unittest.TestCase):
    @patch("app.services.project_service.get_connection")
    def test_returns_merged_member_ids_from_query_result(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = {
            "creator_user_id": "owner-1",
            "project_name": "Project X",
            "member_user_ids": ["member-1", "member-2", "member-1"],
        }

        creator, project_name, members = get_project_notification_data(
            project_id=uuid4(),
            tenant_id="tenant-1",
        )

        self.assertEqual(creator, "owner-1")
        self.assertEqual(project_name, "Project X")
        self.assertEqual(members, ["member-1", "member-2", "member-1"])

    @patch("app.services.project_service.get_connection")
    def test_query_includes_table_and_json_member_sources(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = {
            "creator_user_id": "owner-1",
            "project_name": "Project X",
            "member_user_ids": ["member-1"],
        }

        _ = get_project_notification_data(
            project_id=uuid4(),
            tenant_id="tenant-1",
        )

        sql = mock_cur.execute.call_args[0][0]
        self.assertIn("FROM project_team_member ptm", sql)
        self.assertIn("jsonb_array_elements", sql)
        self.assertIn("COALESCE(tm->>'id', tm->>'user_id')", sql)

    @patch("app.services.project_service.get_connection")
    def test_returns_defaults_when_project_not_found(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = None

        creator, project_name, members = get_project_notification_data(
            project_id=uuid4(),
            tenant_id="tenant-1",
        )

        self.assertIsNone(creator)
        self.assertEqual(project_name, "")
        self.assertEqual(members, [])


if __name__ == "__main__":
    unittest.main()
