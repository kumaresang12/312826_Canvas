"""Tests for Worklist Filters API endpoint."""

import json
import unittest
from unittest.mock import MagicMock, patch
from uuid import uuid4

from app.models.worklist import (
    WorklistFiltersResponse,
    WorklistTaskType,
)
from app.services.worklist_service import get_worklist_filters


class TestGetWorklistFilters(unittest.TestCase):
    """Unit tests for get_worklist_filters service function."""

    def setUp(self):
        """Set up test fixtures."""
        self.tenant_id = str(uuid4())
        self.user_id = str(uuid4())

    @patch("app.services.worklist_service.get_connection")
    def test_get_filters_returns_valid_response(self, mock_get_conn):
        """Test that get_worklist_filters returns a valid WorklistFiltersResponse."""
        # Setup mock connection and cursor
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_get_conn.return_value = mock_conn
        mock_conn.cursor.return_value.__enter__.return_value = mock_cursor

        # Mock four sequential execute/fetchall calls for projects, clients, task_types, and total
        mock_cursor.fetchall.side_effect = [
            [{"project_name": "Project A"}, {"project_name": "Project B"}],
            [{"client_name": "Client X"}, {"client_name": "Client Y"}],
            [{"task_type": "Review"}, {"task_type": "Approve"}],
        ]
        mock_cursor.fetchone.return_value = {"total": 10}

        # Call service
        result = get_worklist_filters(self.tenant_id, self.user_id)

        # Assertions
        self.assertIsInstance(result, WorklistFiltersResponse)
        self.assertEqual(result.project_names, ["Project A", "Project B"])
        self.assertEqual(result.client_names, ["Client X", "Client Y"])
        self.assertEqual(
            result.task_types, [WorklistTaskType.REVIEW, WorklistTaskType.APPROVE]
        )
        self.assertEqual(result.total, 10)

    @patch("app.services.worklist_service.get_connection")
    def test_get_filters_empty_results(self, mock_get_conn):
        """Test that get_worklist_filters handles empty results gracefully."""
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_get_conn.return_value = mock_conn
        mock_conn.cursor.return_value.__enter__.return_value = mock_cursor

        # Return empty lists and zero total
        mock_cursor.fetchall.side_effect = [[], [], []]
        mock_cursor.fetchone.return_value = {"total": 0}

        result = get_worklist_filters(self.tenant_id, self.user_id)

        self.assertEqual(result.project_names, [])
        self.assertEqual(result.client_names, [])
        self.assertEqual(result.task_types, [])
        self.assertEqual(result.total, 0)

    @patch("app.services.worklist_service.get_connection")
    def test_get_filters_all_task_types(self, mock_get_conn):
        """Test that all three task types can be returned."""
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_get_conn.return_value = mock_conn
        mock_conn.cursor.return_value.__enter__.return_value = mock_cursor

        mock_cursor.fetchall.side_effect = [
            [{"project_name": "Test Project"}],
            [{"client_name": "Test Client"}],
            [
                {"task_type": "Review"},
                {"task_type": "Approve"},
                {"task_type": "Provide Input"},
            ],
        ]
        mock_cursor.fetchone.return_value = {"total": 15}

        result = get_worklist_filters(self.tenant_id, self.user_id)

        self.assertEqual(len(result.task_types), 3)
        self.assertIn(WorklistTaskType.REVIEW, result.task_types)
        self.assertIn(WorklistTaskType.APPROVE, result.task_types)
        self.assertIn(WorklistTaskType.PROVIDE_INPUT, result.task_types)

    @patch("app.services.worklist_service.get_connection")
    def test_get_filters_filters_empty_strings(self, mock_get_conn):
        """Test that empty string project/client names are excluded."""
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_get_conn.return_value = mock_conn
        mock_conn.cursor.return_value.__enter__.return_value = mock_cursor

        # Simulate filtered results (SQL WHERE clause removes empty strings)
        mock_cursor.fetchall.side_effect = [
            [{"project_name": "Project A"}],
            [{"client_name": "Client X"}],
            [{"task_type": "Review"}],
        ]
        mock_cursor.fetchone.return_value = {"total": 5}

        result = get_worklist_filters(self.tenant_id, self.user_id)

        # Verify no empty strings are present
        self.assertTrue(all(name for name in result.project_names))
        self.assertTrue(all(name for name in result.client_names))

    @patch("app.services.worklist_service.get_connection")
    def test_get_filters_handles_database_error(self, mock_get_conn):
        """Test that database errors are caught and wrapped properly."""
        mock_conn = MagicMock()
        mock_get_conn.return_value = mock_conn
        mock_conn.cursor.return_value.__enter__.side_effect = Exception(
            "Database connection failed"
        )

        from app.api.exceptions import DatabaseError

        with self.assertRaises(DatabaseError) as context:
            get_worklist_filters(self.tenant_id, self.user_id)

        self.assertIn("Failed to fetch worklist filters", context.exception.message)

    @patch("app.services.worklist_service.get_connection")
    def test_get_filters_handles_connection_cleanup(self, mock_get_conn):
        """Test that database connection is properly closed on error."""
        mock_conn = MagicMock()
        mock_get_conn.return_value = mock_conn
        mock_conn.cursor.return_value.__enter__.side_effect = Exception("DB Error")

        from app.api.exceptions import DatabaseError

        try:
            get_worklist_filters(self.tenant_id, self.user_id)
        except DatabaseError:
            pass

        # Verify connection.close() was called
        mock_conn.close.assert_called()

    @patch("app.services.worklist_service.get_connection")
    def test_get_filters_uses_correct_where_clauses(self, mock_get_conn):
        """Test that the correct WHERE clauses are used for tenant, user, and status."""
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_get_conn.return_value = mock_conn
        mock_conn.cursor.return_value.__enter__.return_value = mock_cursor

        mock_cursor.fetchall.side_effect = [[], [], []]
        mock_cursor.fetchone.return_value = {"total": 0}

        get_worklist_filters(self.tenant_id, self.user_id)

        # Get the calls made to execute
        execute_calls = mock_cursor.execute.call_args_list

        # Verify at least the count query was made with correct params
        # Should be 4 execute calls: projects, clients, task_types, total
        self.assertGreaterEqual(len(execute_calls), 4)

        # Check that tenant_id and user_id were passed as params to at least one query
        all_execute_calls = [str(call) for call in execute_calls]
        all_params = [call[0][1] if len(call[0]) > 1 else [] for call in execute_calls]

        # Verify tenant_id and user_id appear in the parameters
        params_flat = [item for sublist in all_params for item in sublist]
        self.assertIn(self.tenant_id, params_flat)
        self.assertIn(self.user_id, params_flat)

    @patch("app.services.worklist_service.get_connection")
    def test_get_filters_uses_project_title_and_client_fallback_sql(self, mock_get_conn):
        """Project filters should come from project title and client should use blank-safe fallback."""
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_get_conn.return_value = mock_conn
        mock_conn.cursor.return_value.__enter__.return_value = mock_cursor

        mock_cursor.fetchall.side_effect = [[], [], []]
        mock_cursor.fetchone.return_value = {"total": 0}

        get_worklist_filters(self.tenant_id, self.user_id)

        execute_calls = mock_cursor.execute.call_args_list
        project_sql = execute_calls[0][0][0]
        client_sql = execute_calls[1][0][0]

        self.assertIn("BTRIM(p.title)", project_sql)
        self.assertNotIn("wt.project_name", project_sql)
        self.assertIn("NULLIF(BTRIM(wt.client_name), '')", client_sql)
        self.assertIn("NULLIF(BTRIM(p.client), '')", client_sql)

    @patch("app.services.worklist_service.get_connection")
    def test_get_filters_uses_distinct_task_type_subquery(self, mock_get_conn):
        """Task type filter SQL should use a DISTINCT subquery so PostgreSQL accepts the ORDER BY."""
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_get_conn.return_value = mock_conn
        mock_conn.cursor.return_value.__enter__.return_value = mock_cursor

        mock_cursor.fetchall.side_effect = [[], [], []]
        mock_cursor.fetchone.return_value = {"total": 0}

        get_worklist_filters(self.tenant_id, self.user_id)

        execute_calls = mock_cursor.execute.call_args_list
        task_type_sql = execute_calls[2][0][0]

        self.assertIn("FROM (", task_type_sql)
        self.assertIn("SELECT DISTINCT wt.task_type AS task_type", task_type_sql)
        self.assertIn("ORDER BY CASE distinct_task_types.task_type", task_type_sql)

    @patch("app.services.worklist_service.get_connection")
    def test_get_filters_response_serializable(self, mock_get_conn):
        """Test that the response can be serialized to JSON."""
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_get_conn.return_value = mock_conn
        mock_conn.cursor.return_value.__enter__.return_value = mock_cursor

        mock_cursor.fetchall.side_effect = [
            [{"project_name": "Project A"}],
            [{"client_name": "Client X"}],
            [{"task_type": "Review"}],
        ]
        mock_cursor.fetchone.return_value = {"total": 5}

        result = get_worklist_filters(self.tenant_id, self.user_id)

        # Serialize to JSON and back
        json_str = result.model_dump_json()
        parsed = json.loads(json_str)

        self.assertIn("project_names", parsed)
        self.assertIn("client_names", parsed)
        self.assertIn("task_types", parsed)
        self.assertIn("total", parsed)
        self.assertEqual(parsed["total"], 5)


class TestWorklistFiltersResponse(unittest.TestCase):
    """Tests for WorklistFiltersResponse model."""

    def test_filters_response_model_validation(self):
        """Test that WorklistFiltersResponse validates input correctly."""
        response = WorklistFiltersResponse(
            project_names=["Project A", "Project B"],
            client_names=["Client X", "Client Y"],
            task_types=[WorklistTaskType.REVIEW, WorklistTaskType.APPROVE],
            total=10,
        )

        self.assertEqual(len(response.project_names), 2)
        self.assertEqual(len(response.client_names), 2)
        self.assertEqual(len(response.task_types), 2)
        self.assertEqual(response.total, 10)

    def test_filters_response_empty_lists(self):
        """Test that empty lists are accepted."""
        response = WorklistFiltersResponse(
            project_names=[],
            client_names=[],
            task_types=[],
            total=0,
        )

        self.assertEqual(response.total, 0)
        self.assertEqual(len(response.project_names), 0)

    def test_filters_response_json_schema(self):
        """Test that the response has proper JSON schema."""
        response = WorklistFiltersResponse(
            project_names=["Test"],
            client_names=["Test"],
            task_types=[WorklistTaskType.REVIEW],
            total=1,
        )

        schema = response.model_json_schema()
        self.assertIn("project_names", schema["properties"])
        self.assertIn("client_names", schema["properties"])
        self.assertIn("task_types", schema["properties"])
        self.assertIn("total", schema["properties"])


if __name__ == "__main__":
    unittest.main()
