"""Service-level tests for worklist_service persistence logic."""

import unittest
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch
from uuid import uuid4

from app.api.exceptions import NotFoundError
from app.models.worklist import (
    WorklistAssigneeResponse,
    WorklistBatchCreateRequest,
    WorklistTaskListQuery,
    WorklistTaskType,
)
from app.services.worklist_service import (
    complete_worklist_task,
    create_worklist_tasks,
    get_worklist_assignees,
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


class TestListWorklistTasksStatusFilter(unittest.TestCase):
    """Verify that status filtering uses lowercase values consistently."""

    @patch("app.services.worklist_service.get_connection")
    def test_default_filter_uses_lowercase_pending_in_progress(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = {"total": 0}
        mock_cur.fetchall.return_value = []

        query = WorklistTaskListQuery()  # status=None → default filter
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
        self.assertEqual(result.total_tasks, 25)
        self.assertEqual(result.limit, 10)
        self.assertEqual(result.offset, 20)
        self.assertFalse(result.has_more)

    @patch("app.services.worklist_service.get_connection")
    def test_client_filter_uses_blank_safe_fallback_expression(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = {"total": 0}
        mock_cur.fetchall.return_value = []

        query = WorklistTaskListQuery(clients=["Acme"])
        list_worklist_tasks(tenant_id="t1", user_id="u1", query=query)

        count_sql = mock_cur.execute.call_args_list[0][0][0]
        count_params = mock_cur.execute.call_args_list[0][0][1]
        self.assertIn("NULLIF(BTRIM(wt.client_name), '')", count_sql)
        self.assertIn("NULLIF(BTRIM(p.client), '')", count_sql)
        self.assertIn("LOWER(COALESCE", count_sql)
        self.assertIn(["acme"], count_params)

    @patch("app.services.worklist_service.get_connection")
    def test_project_keyword_search_uses_project_title(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = {"total": 0}
        mock_cur.fetchall.return_value = []

        query = WorklistTaskListQuery(q="Project")
        list_worklist_tasks(tenant_id="t1", user_id="u1", query=query)

        count_sql = mock_cur.execute.call_args_list[0][0][0]
        self.assertIn("BTRIM(p.title)", count_sql)
        self.assertNotIn("wt.project_name", count_sql)

    @patch("app.services.worklist_service.get_connection")
    def test_plural_filters_use_any_predicates(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchone.return_value = {"total": 0}
        mock_cur.fetchall.return_value = []

        query = WorklistTaskListQuery(
            project_ids=["Reinvent AI", "Project Atlas"],
            clients=["Acme", "Globex"],
            task_types=[WorklistTaskType.REVIEW, WorklistTaskType.APPROVE],
        )
        list_worklist_tasks(tenant_id="t1", user_id="u1", query=query)

        count_sql = mock_cur.execute.call_args_list[0][0][0]
        count_params = mock_cur.execute.call_args_list[0][0][1]

        self.assertIn("LOWER(COALESCE(NULLIF(BTRIM(p.title), ''), '')) = ANY(%s)", count_sql)
        self.assertIn(
            "LOWER(COALESCE(NULLIF(BTRIM(wt.client_name), ''), NULLIF(BTRIM(p.client), ''), '')) = ANY(%s)",
            count_sql,
        )
        self.assertIn("wt.task_type = ANY(%s)", count_sql)
        self.assertIn(["reinvent ai", "project atlas"], count_params)
        self.assertIn(["acme", "globex"], count_params)
        self.assertIn(["Review", "Approve"], count_params)

    @patch("app.services.worklist_service.get_connection")
    def test_total_tasks_is_unfiltered_by_client_filters(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        # First fetchone -> filtered total, second -> unfiltered total_tasks
        mock_cur.fetchone.side_effect = [{"total": 2}, {"total": 10}]
        mock_cur.fetchall.return_value = []

        query = WorklistTaskListQuery(clients=["Acme"])
        result = list_worklist_tasks(tenant_id="t1", user_id="u1", query=query)

        self.assertEqual(result.total, 2)
        self.assertEqual(result.total_tasks, 10)


class TestCreateWorklistTasksBatchPersistence(unittest.TestCase):
    """Verify one task is created per assignee with phase/chat details preserved."""

    @patch("app.services.worklist_service.get_connection")
    def test_creates_task_for_each_assignee(self, mock_get_conn):
        project_id = uuid4()
        journey_id = uuid4()
        chat_id = uuid4()
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn

        now = datetime(2026, 3, 25, tzinfo=timezone.utc)
        inserted_rows = [
            {
                "task_id": str(uuid4()),
                "assignee_user_id": "user-1",
                "project_id": str(project_id),
                "journey_id": str(journey_id),
                "step_id": "step-1",
                "chat_id": chat_id,
                "phase_id": "phase-1",
                "phase_name": "Code Review Phase",
                "project_name": "React Codebase Refactor",
                "client_name": "Acme",
                "step_name": "React Codebase Analysis",
                "due_date": datetime(2026, 4, 15, 23, 59, 59, tzinfo=timezone.utc),
                "message": None,
                "task_type": "Approve",
                "status": "pending",
                "is_valid": True,
                "assigned_at": now,
                "completed_at": None,
            },
            {
                "task_id": str(uuid4()),
                "assignee_user_id": "user-2",
                "project_id": str(project_id),
                "journey_id": str(journey_id),
                "step_id": "step-1",
                "chat_id": chat_id,
                "phase_id": "phase-1",
                "phase_name": "Code Review Phase",
                "project_name": "React Codebase Refactor",
                "client_name": "Acme",
                "step_name": "React Codebase Analysis",
                "due_date": datetime(2026, 4, 16, 23, 59, 59, tzinfo=timezone.utc),
                "message": "Needs follow-up",
                "task_type": "Provide Input",
                "status": "pending",
                "is_valid": False,
                "assigned_at": now,
                "completed_at": None,
            },
        ]

        mock_cur.fetchone.side_effect = [
            {
                "project_id": str(project_id),
                "project_name": "React Codebase Refactor",
                "client_name": "Acme",
            },
            {"journey_id": str(journey_id)},
            {"user_id": "user-1"},
            inserted_rows[0],
            {"user_id": "user-2"},
            inserted_rows[1],
        ]
        mock_cur.fetchall.side_effect = [[], inserted_rows]

        request = WorklistBatchCreateRequest(
            project_id=project_id,
            project_name="React Codebase Refactor",
            journey_id=journey_id,
            phase={"phase_id": "phase-1", "phase_name": "Code Review Phase"},
            step_id="step-1",
            chat_id=chat_id,
            step_name="React Codebase Analysis",
            assignees=[
                {
                    "user_id": "user-1",
                    "task_type": "approve",
                    "status": "active",
                    "due_date": "2026-04-15T23:59:59Z",
                    "completed": False,
                },
                {
                    "user_id": "user-2",
                    "task_type": "Provide Input",
                    "status": "inactive",
                    "due_date": "2026-04-16T23:59:59Z",
                    "completed": False,
                },
            ],
        )

        result = create_worklist_tasks(tenant_id="tenant-1", request=request)

        insert_sql_calls = [
            call for call in mock_cur.execute.call_args_list if "INSERT INTO worklist_task" in call[0][0]
        ]
        self.assertEqual(len(result), 2)
        self.assertEqual(len(insert_sql_calls), 2)
        self.assertEqual(result[0].phase.phase_name, "Code Review Phase")
        self.assertEqual(result[0].task_type, WorklistTaskType.APPROVE)
        self.assertEqual(str(result[0].chat_id), str(chat_id))
        self.assertEqual(result[0].user_id, "user-1")
        self.assertEqual(result[0].task_status.value, "pending")
        self.assertFalse(result[0].completed)
        self.assertEqual(result[1].task_type, WorklistTaskType.PROVIDE_INPUT)
        self.assertEqual(result[1].task_status.value, "pending")
        self.assertEqual(result[1].message, "Needs follow-up")
        mock_conn.commit.assert_called_once()

    @patch("app.services.worklist_service.get_connection")
    def test_sync_updates_existing_and_deletes_removed(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn

        keep_task_id = str(uuid4())
        remove_task_id = str(uuid4())
        project_id = str(uuid4())
        journey_id = str(uuid4())

        existing_rows = [
            {
                "task_id": keep_task_id,
                "assignee_user_id": "user-1",
                "project_id": project_id,
                "journey_id": journey_id,
                "step_id": "step-1",
                "chat_id": None,
                "phase_id": "phase-1",
                "phase_name": "Code Review Phase",
                "project_name": "React Codebase Refactor",
                "client_name": "Acme",
                "step_name": "React Codebase Analysis",
                "due_date": None,
                "message": None,
                "task_type": "Review",
                "status": "pending",
                "is_valid": True,
                "assigned_at": datetime(2026, 3, 25, tzinfo=timezone.utc),
                "completed_at": None,
            },
            {
                "task_id": remove_task_id,
                "assignee_user_id": "user-2",
                "project_id": project_id,
                "journey_id": journey_id,
                "step_id": "step-1",
                "chat_id": None,
                "phase_id": "phase-1",
                "phase_name": "Code Review Phase",
                "project_name": "React Codebase Refactor",
                "client_name": "Acme",
                "step_name": "React Codebase Analysis",
                "due_date": None,
                "message": None,
                "task_type": "Approve",
                "status": "pending",
                "is_valid": True,
                "assigned_at": datetime(2026, 3, 25, tzinfo=timezone.utc),
                "completed_at": None,
            },
        ]

        final_rows = [
            {
                **existing_rows[0],
                "assignee_user_id": "user-1",
                "task_type": "Approve",
                "status": "pending",
                "is_valid": True,
                "message": "updated",
            }
        ]

        mock_cur.fetchall.side_effect = [existing_rows, final_rows]
        mock_cur.fetchone.side_effect = [
            {"user_id": "user-1"},
            {"task_id": keep_task_id},
        ]

        request = WorklistBatchCreateRequest(
            project_id=uuid4(),
            project_name="React Codebase Refactor",
            journey_id=uuid4(),
            phase={"phase_id": "phase-1", "phase_name": "Code Review Phase"},
            step_id="step-1",
            chat_id=None,
            step_name="React Codebase Analysis",
            assignees=[
                {
                    "task_id": keep_task_id,
                    "user_id": "user-1",
                    "task_type": "approve",
                    "status": "active",
                    "message": "updated",
                    "completed": False,
                }
            ],
        )

        result = create_worklist_tasks(tenant_id="tenant-1", request=request)

        self.assertEqual(len(result), 1)
        self.assertEqual(result[0].task_type, WorklistTaskType.APPROVE)
        self.assertEqual(result[0].message, "updated")

        execute_sql = [call[0][0] for call in mock_cur.execute.call_args_list]
        self.assertTrue(any("SET assignee_user_id" in sql for sql in execute_sql))
        self.assertTrue(any("SET is_deleted = TRUE" in sql for sql in execute_sql))
        mock_conn.commit.assert_called_once()


class TestGetWorklistAssignees(unittest.TestCase):
    @patch("app.services.worklist_service.get_connection")
    def test_returns_assignee_rows_for_phase_and_step(self, mock_get_conn):
        mock_conn, mock_cur = _make_conn_cur()
        mock_get_conn.return_value = mock_conn
        mock_cur.fetchall.return_value = [
            {
                "task_id": str(uuid4()),
                "user_id": "user-1",
                "task_type": "Approve",
                "task_status": "pending",
                "is_valid": True,
                "due_date": datetime(2026, 4, 15, 23, 59, 59, tzinfo=timezone.utc),
                "message": None,
                "completed_at": None,
            },
            {
                "task_id": str(uuid4()),
                "user_id": "user-2",
                "task_type": "Provide Input",
                "task_status": "completed",
                "is_valid": False,
                "due_date": datetime(2026, 4, 16, 23, 59, 59, tzinfo=timezone.utc),
                "message": "Needs follow-up",
                "completed_at": datetime(2026, 4, 16, 10, 0, tzinfo=timezone.utc),
            },
        ]

        result = get_worklist_assignees(
            tenant_id="tenant-1",
            phase="phase-1",
            step_id="step-1",
        )

        self.assertEqual(len(result), 2)
        self.assertIsInstance(result[0], WorklistAssigneeResponse)
        self.assertEqual(result[0].task_type, "Approve")
        self.assertEqual(result[0].status, "active")
        self.assertFalse(result[0].completed)
        self.assertEqual(result[1].status, "inactive")
        self.assertTrue(result[1].completed)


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
