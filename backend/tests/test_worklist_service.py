"""Service-level tests for worklist_service persistence logic."""

import unittest
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch
from uuid import UUID, uuid4

from app.api.exceptions import NotFoundError
from app.models.worklist import (
    WorklistTaskCreateRequest,
    WorklistTaskListQuery,
    WorklistTaskType,
)
from app.services.worklist_service import (
    complete_worklist_task,
    create_worklist_task,
    list_worklist_tasks,
    reopen_worklist_task,
)


def _make_conn_cur():
    """Return a (mock_conn, mock_cur) pair wired for context-manager usage."""
    mock_cur = MagicMock()
    mock_conn = MagicMock()
    mock_conn.cursor.return_value.__enter__ = MagicMock(return_value=mock_cur)
    mock_conn.cursor.return_value.__exit__ = MagicMock(return_value=False)
    return mock_conn, mock_cur


class TestCreateWorklistTaskPersistence(unittest.TestCase):
    """Verify that task_id is generated and included in the INSERT statement."""

    @patch("app.services.worklist_service.get_connection")
    def test_task_id_generated_and_inserted(self, mock_get_conn):
        project_id = uuid4()
        journey_id = uuid4()
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn

        now = datetime(2026, 3, 25, tzinfo=timezone.utc)
        inserted_row = {
            "task_id": str(uuid4()),
            "project_id": str(project_id),
            "journey_id": str(journey_id),
            "step_id": "step-1",
            "project_name": "Proj",
            "client_name": "Client",
            "step_name": "Analysis",
            "task_type": "Review",
            "status": "pending",
            "assigned_at": now,
            "completed_at": None,
        }
        # fetchone returns: project row, journey row, user row, INSERT RETURNING row
        mock_cur.fetchone.side_effect = [
            {
                "project_id": str(project_id),
                "project_name": "Proj",
                "client_name": "Client",
            },
            {"journey_id": str(journey_id)},
            {"user_id": "user-1"},
            inserted_row,
        ]

        request = WorklistTaskCreateRequest(
            assignee_user_id="user-1",
            project_id=project_id,
            journey_id=journey_id,
            step_id="step-1",
            step_name="Analysis",
            task_type=WorklistTaskType.REVIEW,
        )

        result = create_worklist_task(tenant_id="tenant-1", request=request)

        # INSERT is the 4th execute call (index 3)
        insert_call = mock_cur.execute.call_args_list[3]
        insert_sql = insert_call[0][0]
        insert_values = insert_call[0][1]

        self.assertIn("task_id", insert_sql)
        # First value must be a valid UUID (the generated task_id)
        self.assertIsNotNone(UUID(insert_values[0]))
        self.assertEqual(result.status.value, "pending")
        mock_conn.commit.assert_called_once()

    @patch("app.services.worklist_service.get_connection")
    def test_raises_404_when_project_not_found(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = None  # project SELECT returns nothing

        request = WorklistTaskCreateRequest(
            assignee_user_id="user-1",
            project_id=uuid4(),
            journey_id=uuid4(),
            step_id="step-1",
            step_name="Analysis",
            task_type=WorklistTaskType.REVIEW,
        )

        with self.assertRaises(NotFoundError) as ctx:
            create_worklist_task(tenant_id="tenant-1", request=request)

        self.assertEqual(ctx.exception.resource, "project")

    @patch("app.services.worklist_service.get_connection")
    def test_raises_404_when_assignee_not_found(self, mock_get_conn):
        project_id = uuid4()
        journey_id = uuid4()
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.side_effect = [
            {
                "project_id": str(project_id),
                "project_name": "Proj",
                "client_name": "Client",
            },
            {"journey_id": str(journey_id)},
            None,  # user SELECT returns nothing
        ]

        request = WorklistTaskCreateRequest(
            assignee_user_id="ghost-user",
            project_id=project_id,
            journey_id=journey_id,
            step_id="step-1",
            step_name="Analysis",
            task_type=WorklistTaskType.REVIEW,
        )

        with self.assertRaises(NotFoundError) as ctx:
            create_worklist_task(tenant_id="tenant-1", request=request)

        self.assertEqual(ctx.exception.resource, "user")


class TestListWorklistTasksStatusFilter(unittest.TestCase):
    """Verify that status filtering uses lowercase values consistently."""

    @patch("app.services.worklist_service.get_connection")
    def test_default_filter_uses_lowercase_pending_in_progress(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = {"total": 0}
        mock_cur.fetchall.return_value = []

        query = WorklistTaskListQuery()  # status=None ??? default filter
        list_worklist_tasks(tenant_id="t1", user_id="u1", query=query)

        count_sql = mock_cur.execute.call_args_list[0][0][0]
        self.assertIn("'pending'", count_sql)
        self.assertIn("'in_progress'", count_sql)
        self.assertNotIn("'PENDING'", count_sql)
        self.assertNotIn("LOWER(wt.status)", count_sql)

    @patch("app.services.worklist_service.get_connection")
    def test_explicit_status_filter_uses_enum_value(self, mock_get_conn):
        from app.models.worklist import WorklistTaskStatus

        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = {"total": 0}
        mock_cur.fetchall.return_value = []

        query = WorklistTaskListQuery(status=WorklistTaskStatus.COMPLETED)
        list_worklist_tasks(tenant_id="t1", user_id="u1", query=query)

        count_params = mock_cur.execute.call_args_list[0][0][1]
        # status value should be "completed" (lowercase enum value), not "COMPLETED"
        self.assertIn("completed", count_params)

    @patch("app.services.worklist_service.get_connection")
    def test_returns_correct_pagination_metadata(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = {"total": 25}
        assigned_at = datetime(2026, 3, 25, tzinfo=timezone.utc)
        mock_cur.fetchall.return_value = [
            {
                "task_id": str(uuid4()),
                "project_id": str(uuid4()),
                "journey_id": str(uuid4()),
                "step_id": f"step-{idx}",
                "project_name": "Proj",
                "client_name": "Client",
                "step_name": f"Step {idx}",
                "task_type": "Review",
                "status": "pending",
                "assigned_at": assigned_at,
                "completed_at": None,
            }
            for idx in range(5)
        ]

        query = WorklistTaskListQuery(limit=10, offset=20)
        result = list_worklist_tasks(tenant_id="t1", user_id="u1", query=query)

        self.assertEqual(result.total, 25)
        self.assertEqual(result.limit, 10)
        self.assertEqual(result.offset, 20)
        self.assertFalse(result.has_more)


class TestCompleteWorklistTask(unittest.TestCase):
    """Verify complete/reopen idempotency and DB update behavior."""

    @patch("app.services.worklist_service.get_connection")
    def test_complete_sets_completed_at_and_status(self, mock_get_conn):
        task_id = str(uuid4())
        now = datetime(2026, 3, 25, 10, 0, tzinfo=timezone.utc)
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = {
            "task_id": task_id,
            "status": "completed",
            "completed_at": now,
        }

        result = complete_worklist_task(tenant_id="t1", user_id="u1", task_id=task_id)

        update_sql = mock_cur.execute.call_args_list[0][0][0]
        self.assertIn("UPDATE worklist_task", update_sql)
        self.assertIn("COALESCE", update_sql)
        self.assertIn("wt.status != %s", update_sql)
        self.assertEqual(result.status.value, "completed")
        self.assertEqual(result.completed_at, now)
        mock_conn.commit.assert_called_once()

    @patch("app.services.worklist_service.get_connection")
    def test_complete_idempotent_when_already_completed(self, mock_get_conn):
        """Calling complete on an already-completed task returns 200, not 404."""
        task_id = str(uuid4())
        now = datetime(2026, 3, 25, 10, 0, tzinfo=timezone.utc)
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        # UPDATE returns nothing (already completed), SELECT returns existing row
        mock_cur.fetchone.side_effect = [
            None,
            {"task_id": task_id, "status": "completed", "completed_at": now},
        ]

        result = complete_worklist_task(tenant_id="t1", user_id="u1", task_id=task_id)

        self.assertEqual(result.status.value, "completed")
        self.assertEqual(result.completed_at, now)

    @patch("app.services.worklist_service.get_connection")
    def test_complete_raises_404_when_task_not_found(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        # Both UPDATE and fallback SELECT return nothing
        mock_cur.fetchone.side_effect = [None, None]

        with self.assertRaises(NotFoundError):
            complete_worklist_task(tenant_id="t1", user_id="u1", task_id=str(uuid4()))

    @patch("app.services.worklist_service.get_connection")
    def test_reopen_clears_completed_at(self, mock_get_conn):
        task_id = str(uuid4())
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = {
            "task_id": task_id,
            "status": "pending",
            "completed_at": None,
        }

        result = reopen_worklist_task(tenant_id="t1", user_id="u1", task_id=task_id)

        update_params = mock_cur.execute.call_args_list[0][0][1]
        # completed_at passed for the ELSE branch should be None
        self.assertIsNone(update_params[3])
        self.assertEqual(result.status.value, "pending")
        self.assertIsNone(result.completed_at)

    @patch("app.services.worklist_service.get_connection")
    def test_reopen_is_idempotent_for_already_pending_task(self, mock_get_conn):
        task_id = str(uuid4())
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        # UPDATE returns nothing (status guard prevents update), fallback SELECT returns pending row
        mock_cur.fetchone.side_effect = [
            None,
            {"task_id": task_id, "status": "pending", "completed_at": None},
        ]

        result = reopen_worklist_task(tenant_id="t1", user_id="u1", task_id=task_id)

        update_sql = mock_cur.execute.call_args_list[0][0][0]
        update_params = mock_cur.execute.call_args_list[0][0][1]
        self.assertIn("wt.status = %s", update_sql)
        self.assertEqual(update_params[8], "completed")
        self.assertEqual(update_params[9], "completed")
        self.assertEqual(result.status.value, "pending")

    @patch("app.services.worklist_service.get_connection")
    def test_reopen_rejects_non_completed_non_pending_task(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        # UPDATE returns nothing because current status is not completed,
        # fallback SELECT returns nothing because current status is not pending either.
        mock_cur.fetchone.side_effect = [None, None]

        with self.assertRaises(NotFoundError):
            reopen_worklist_task(tenant_id="t1", user_id="u1", task_id=str(uuid4()))


if __name__ == "__main__":
    unittest.main()
