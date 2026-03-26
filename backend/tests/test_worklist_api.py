import unittest
from datetime import datetime, timezone
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.exceptions import NotFoundError
from app.api.v1 import worklist as worklist_api


class WorklistApiTest(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(worklist_api.router, prefix="/v1/worklist")
        self.client = TestClient(app)
        self.headers = {"Authorization": "Bearer test-token"}

    def test_create_worklist_task_success(self):
        task_id = uuid4()
        project_id = uuid4()
        journey_id = uuid4()

        payload = {
            "assignee_user_id": "user-123",
            "project_id": str(project_id),
            "journey_id": str(journey_id),
            "step_id": "step-1",
            "step_name": "Review brief",
            "task_type": "Review",
        }

        created_task = {
            "task_id": str(task_id),
            "project_id": str(project_id),
            "journey_id": str(journey_id),
            "step_id": "step-1",
            "project_name": "Project Atlas",
            "client_name": "Acme",
            "step_name": "Review brief",
            "task_type": "Review",
            "status": "pending",
            "assigned_at": datetime(
                2026, 3, 24, 10, 0, tzinfo=timezone.utc
            ).isoformat(),
            "completed_at": None,
        }

        with patch.object(
            worklist_api,
            "extract_tenant_and_user",
            return_value=("tenant-1", "creator"),
        ):
            with patch.object(
                worklist_api, "create_worklist_task", return_value=created_task
            ) as create_task:
                response = self.client.post(
                    "/v1/worklist/tasks", json=payload, headers=self.headers
                )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["task_id"], str(task_id))
        self.assertEqual(response.json()["status"], "pending")
        create_task.assert_called_once()

    def test_create_worklist_task_returns_404_for_missing_project(self):
        payload = {
            "assignee_user_id": "user-123",
            "project_id": str(uuid4()),
            "journey_id": str(uuid4()),
            "step_id": "step-1",
            "step_name": "Review brief",
            "task_type": "Review",
        }

        with patch.object(
            worklist_api,
            "extract_tenant_and_user",
            return_value=("tenant-1", "creator"),
        ):
            with patch.object(
                worklist_api,
                "create_worklist_task",
                side_effect=NotFoundError(
                    message="Project not found", resource="project"
                ),
            ):
                response = self.client.post(
                    "/v1/worklist/tasks", json=payload, headers=self.headers
                )

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["detail"], "Project not found")

    def test_complete_worklist_task_success(self):
        task_id = str(uuid4())
        payload = {
            "task_id": task_id,
            "status": "completed",
            "completed_at": datetime(
                2026, 3, 24, 10, 0, tzinfo=timezone.utc
            ).isoformat(),
        }

        with patch.object(
            worklist_api, "extract_tenant_and_user", return_value=("tenant-1", "user-1")
        ):
            with patch.object(
                worklist_api, "complete_worklist_task", return_value=payload
            ) as complete_task:
                response = self.client.patch(
                    f"/v1/worklist/tasks/{task_id}/complete", headers=self.headers
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "completed")
        complete_task.assert_called_once()

    def test_complete_worklist_task_returns_404_for_missing_or_unauthorized_task(self):
        task_id = str(uuid4())

        with patch.object(
            worklist_api, "extract_tenant_and_user", return_value=("tenant-1", "user-1")
        ):
            with patch.object(
                worklist_api,
                "complete_worklist_task",
                side_effect=NotFoundError(
                    message="Worklist task not found", resource="worklist_task"
                ),
            ):
                response = self.client.patch(
                    f"/v1/worklist/tasks/{task_id}/complete", headers=self.headers
                )

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["detail"], "Worklist task not found")

    def test_reopen_worklist_task_success(self):
        task_id = str(uuid4())
        payload = {
            "task_id": task_id,
            "status": "pending",
            "completed_at": None,
        }

        with patch.object(
            worklist_api, "extract_tenant_and_user", return_value=("tenant-1", "user-1")
        ):
            with patch.object(
                worklist_api, "reopen_worklist_task", return_value=payload
            ) as reopen_task:
                response = self.client.patch(
                    f"/v1/worklist/tasks/{task_id}/reopen", headers=self.headers
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "pending")
        reopen_task.assert_called_once()

    def test_reopen_worklist_task_returns_404_for_missing_or_unauthorized_task(self):
        task_id = str(uuid4())

        with patch.object(
            worklist_api, "extract_tenant_and_user", return_value=("tenant-1", "user-1")
        ):
            with patch.object(
                worklist_api,
                "reopen_worklist_task",
                side_effect=NotFoundError(
                    message="Worklist task not found", resource="worklist_task"
                ),
            ):
                response = self.client.patch(
                    f"/v1/worklist/tasks/{task_id}/reopen", headers=self.headers
                )

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["detail"], "Worklist task not found")


if __name__ == "__main__":
    unittest.main()
