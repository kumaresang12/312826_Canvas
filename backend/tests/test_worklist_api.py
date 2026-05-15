import unittest
from datetime import datetime, timezone
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.exceptions import NotFoundError
from app.api.v1 import worklist as worklist_api
from app.models.worklist import WorklistTaskType


class WorklistApiTest(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(worklist_api.router, prefix="/v1/worklist")
        self.client = TestClient(app)
        self.headers = {"Authorization": "Bearer test-token"}

    def test_update_worklist_task_status_to_completed_success(self):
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
                    f"/v1/worklist/tasks/{task_id}",
                    headers=self.headers,
                    json={"task_status": "completed"},
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "completed")
        complete_task.assert_called_once()

    def test_update_worklist_task_status_to_completed_returns_404_for_missing_or_unauthorized_task(self):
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
                    f"/v1/worklist/tasks/{task_id}",
                    headers=self.headers,
                    json={"task_status": "completed"},
                )

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["detail"], "Worklist task not found")

    def test_update_worklist_task_status_to_pending_success(self):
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
                    f"/v1/worklist/tasks/{task_id}",
                    headers=self.headers,
                    json={"task_status": "pending"},
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "pending")
        reopen_task.assert_called_once()

    def test_update_worklist_task_status_to_pending_returns_404_for_missing_or_unauthorized_task(self):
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
                    f"/v1/worklist/tasks/{task_id}",
                    headers=self.headers,
                    json={"task_status": "pending"},
                )

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["detail"], "Worklist task not found")

    def test_update_worklist_task_chat_id_success(self):
        task_id = str(uuid4())
        chat_id = str(uuid4())
        payload = {
            "task_id": task_id,
            "chat_id": chat_id,
        }

        with patch.object(
            worklist_api, "extract_tenant_and_user", return_value=("tenant-1", "user-1")
        ):
            with patch.object(
                worklist_api, "update_worklist_task_chat_id", return_value=payload
            ) as update_chat:
                response = self.client.patch(
                    f"/v1/worklist/tasks/{task_id}",
                    headers=self.headers,
                    json={"chat_id": chat_id},
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["chat_id"], chat_id)
        update_chat.assert_called_once()

    def test_update_worklist_task_rejects_payload_without_supported_fields(self):
        task_id = str(uuid4())

        with patch.object(
            worklist_api, "extract_tenant_and_user", return_value=("tenant-1", "user-1")
        ):
            response = self.client.patch(
                f"/v1/worklist/tasks/{task_id}",
                headers=self.headers,
                json={},
            )

        self.assertEqual(response.status_code, 422)
        self.assertIn("exactly one", response.json()["detail"])

    def test_get_worklist_tasks_supports_plural_multi_value_filters(self):
        task_list_payload = {
            "tasks": [],
            "total": 0,
            "total_tasks": 0,
            "limit": 20,
            "offset": 0,
            "has_more": False,
        }

        with patch.object(
            worklist_api, "extract_tenant_and_user", return_value=("tenant-1", "user-1")
        ):
            with patch.object(
                worklist_api, "list_worklist_tasks", return_value=task_list_payload
            ) as list_tasks:
                response = self.client.get(
                    (
                        "/v1/worklist/tasks?project_ids=Reinvent AI,Project Atlas"
                        "&clients=Acme,Globex&task_types=Review,Approve"
                    ),
                    headers=self.headers,
                )

        self.assertEqual(response.status_code, 200)
        list_tasks.assert_called_once()

        query = list_tasks.call_args.kwargs["query"]
        self.assertEqual(query.project_ids, ["Reinvent AI", "Project Atlas"])
        self.assertEqual(query.clients, ["Acme", "Globex"])
        self.assertEqual(query.task_types, [WorklistTaskType.REVIEW, WorklistTaskType.APPROVE])

    def test_get_worklist_tasks_rejects_invalid_task_types_filter(self):
        with patch.object(
            worklist_api, "extract_tenant_and_user", return_value=("tenant-1", "user-1")
        ):
            response = self.client.get(
                "/v1/worklist/tasks?task_types=NotARealType",
                headers=self.headers,
            )

        self.assertEqual(response.status_code, 422)
        self.assertIn("Invalid task_types value", response.json()["detail"])

    def test_create_worklists_creates_task_per_assignee(self):
        project_id = uuid4()
        journey_id = uuid4()
        chat_id = uuid4()
        payload = {
            "project_id": str(project_id),
            "project_name": "React Codebase Refactor",
            "journey_id": str(journey_id),
            "phase": {
                "phase_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                "phase_name": "Code Review Phase",
            },
            "step_id": "step-1",
            "chat_id": str(chat_id),
            "step_name": "React Codebase Analysis",
            "assignees": [
                {
                    "user_id": "user-1",
                    "task_type": "approve",
                    "status": "active",
                    "due_date": "2026-04-15T23:59:59Z",
                    "message": "",
                    "completed": False,
                    "completed_at": None,
                },
                {
                    "user_id": "user-2",
                    "task_type": "Provide Input",
                    "status": "inactive",
                    "due_date": "2026-04-16T23:59:59Z",
                    "message": "Needs follow-up",
                    "completed": False,
                    "completed_at": None,
                },
            ],
        }
        created_tasks = [
            {
                "task_id": str(uuid4()),
                "user_id": "user-1",
                "project_id": str(project_id),
                "journey_id": str(journey_id),
                "step_id": "step-1",
                "chat_id": str(chat_id),
                "phase": {
                    "phase_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                    "phase_name": "Code Review Phase",
                },
                "project_name": "React Codebase Refactor",
                "client_name": "Acme",
                "step_name": "React Codebase Analysis",
                "task_type": "Approve",
                "task_status": "pending",
                "due_date": "2026-04-15T23:59:59Z",
                "message": None,
                "completed": False,
                "assigned_at": datetime(2026, 3, 24, 10, 0, tzinfo=timezone.utc).isoformat(),
                "completed_at": None,
            },
            {
                "task_id": str(uuid4()),
                "user_id": "user-2",
                "project_id": str(project_id),
                "journey_id": str(journey_id),
                "step_id": "step-1",
                "chat_id": str(chat_id),
                "phase": {
                    "phase_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                    "phase_name": "Code Review Phase",
                },
                "project_name": "React Codebase Refactor",
                "client_name": "Acme",
                "step_name": "React Codebase Analysis",
                "task_type": "Provide Input",
                "task_status": "pending",
                "due_date": "2026-04-16T23:59:59Z",
                "message": "Needs follow-up",
                "completed": False,
                "assigned_at": datetime(2026, 3, 24, 10, 0, tzinfo=timezone.utc).isoformat(),
                "completed_at": None,
            },
        ]

        with patch.object(
            worklist_api,
            "extract_tenant_and_user",
            return_value=("tenant-1", "creator"),
        ):
            with patch.object(
                worklist_api, "create_worklist_tasks", return_value=created_tasks
            ) as create_tasks:
                response = self.client.post(
                    "/v1/worklist/tasks", json=payload, headers=self.headers
                )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(response.json()), 2)
        self.assertEqual(response.json()[0]["phase"]["phase_name"], "Code Review Phase")
        self.assertEqual(response.json()[0]["task_type"], "Approve")
        self.assertEqual(response.json()[0]["user_id"], "user-1")
        self.assertNotIn("status", response.json()[1])
        create_tasks.assert_called_once()

    def test_create_worklists_allows_missing_chat_id(self):
        project_id = uuid4()
        journey_id = uuid4()
        payload = {
            "project_id": str(project_id),
            "project_name": "React Codebase Refactor",
            "journey_id": str(journey_id),
            "phase": {
                "phase_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                "phase_name": "Code Review Phase",
            },
            "step_id": "step-1",
            "step_name": "React Codebase Analysis",
            "assignees": [
                {
                    "user_id": "user-1",
                    "task_type": "approve",
                    "status": "active",
                    "due_date": "2026-04-15T23:59:59Z",
                    "message": "",
                    "completed": False,
                    "completed_at": None,
                }
            ],
        }
        created_tasks = [
            {
                "task_id": str(uuid4()),
                "user_id": "user-1",
                "project_id": str(project_id),
                "journey_id": str(journey_id),
                "step_id": "step-1",
                "chat_id": None,
                "phase": {
                    "phase_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                    "phase_name": "Code Review Phase",
                },
                "project_name": "React Codebase Refactor",
                "client_name": "Acme",
                "step_name": "React Codebase Analysis",
                "task_type": "Approve",
                "task_status": "pending",
                "due_date": "2026-04-15T23:59:59Z",
                "message": None,
                "completed": False,
                "assigned_at": datetime(2026, 3, 24, 10, 0, tzinfo=timezone.utc).isoformat(),
                "completed_at": None,
            }
        ]

        with patch.object(
            worklist_api,
            "extract_tenant_and_user",
            return_value=("tenant-1", "creator"),
        ):
            with patch.object(
                worklist_api, "create_worklist_tasks", return_value=created_tasks
            ) as create_tasks:
                response = self.client.post(
                    "/v1/worklist/tasks", json=payload, headers=self.headers
                )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()[0]["chat_id"], None)
        create_tasks.assert_called_once()
        request_arg = create_tasks.call_args.kwargs["request"]
        self.assertIsNone(request_arg.chat_id)

    def test_create_worklists_allows_empty_string_chat_id(self):
        project_id = uuid4()
        journey_id = uuid4()
        payload = {
            "project_id": str(project_id),
            "project_name": "React Codebase Refactor",
            "journey_id": str(journey_id),
            "phase": {
                "phase_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                "phase_name": "Code Review Phase",
            },
            "step_id": "step-1",
            "chat_id": "",
            "step_name": "React Codebase Analysis",
            "assignees": [
                {
                    "user_id": "user-1",
                    "task_type": "approve",
                    "status": "active",
                    "due_date": "2026-04-15T23:59:59Z",
                    "message": "",
                    "completed": False,
                    "completed_at": None,
                }
            ],
        }
        created_tasks = [
            {
                "task_id": str(uuid4()),
                "user_id": "user-1",
                "project_id": str(project_id),
                "journey_id": str(journey_id),
                "step_id": "step-1",
                "chat_id": None,
                "phase": {
                    "phase_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                    "phase_name": "Code Review Phase",
                },
                "project_name": "React Codebase Refactor",
                "client_name": "Acme",
                "step_name": "React Codebase Analysis",
                "task_type": "Approve",
                "task_status": "pending",
                "due_date": "2026-04-15T23:59:59Z",
                "message": None,
                "completed": False,
                "assigned_at": datetime(2026, 3, 24, 10, 0, tzinfo=timezone.utc).isoformat(),
                "completed_at": None,
            }
        ]

        with patch.object(
            worklist_api,
            "extract_tenant_and_user",
            return_value=("tenant-1", "creator"),
        ):
            with patch.object(
                worklist_api, "create_worklist_tasks", return_value=created_tasks
            ) as create_tasks:
                response = self.client.post(
                    "/v1/worklist/tasks", json=payload, headers=self.headers
                )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()[0]["chat_id"], None)
        create_tasks.assert_called_once()
        request_arg = create_tasks.call_args.kwargs["request"]
        self.assertIsNone(request_arg.chat_id)

    def test_get_worklist_assignees_requires_phase_and_step_id(self):
        with patch.object(
            worklist_api, "extract_tenant_and_user", return_value=("tenant-1", "user-1")
        ):
            response = self.client.get("/v1/worklist/assignee", headers=self.headers)

        self.assertEqual(response.status_code, 422)

    def test_get_worklist_assignees_returns_assignee_rows(self):
        assignee_rows = [
            {
                "task_id": str(uuid4()),
                "user_id": "user-1",
                "task_type": "Approve",
                "status": "active",
                "due_date": "2026-04-15T23:59:59Z",
                "message": None,
                "completed": False,
                "completed_at": None,
            },
            {
                "task_id": str(uuid4()),
                "user_id": "user-2",
                "task_type": "Provide Input",
                "status": "inactive",
                "due_date": "2026-04-16T23:59:59Z",
                "message": "Needs follow-up",
                "completed": False,
                "completed_at": None,
            },
        ]

        with patch.object(
            worklist_api, "extract_tenant_and_user", return_value=("tenant-1", "user-1")
        ):
            with patch.object(
                worklist_api, "get_worklist_assignees", return_value=assignee_rows
            ) as get_assignees:
                response = self.client.get(
                    "/v1/worklist/assignee?phase=phase-1&step_id=step-1",
                    headers=self.headers,
                )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 2)
        self.assertEqual(response.json()[0]["status"], "active")
        self.assertEqual(response.json()[1]["message"], "Needs follow-up")
        get_assignees.assert_called_once_with(
            tenant_id="tenant-1",
            phase="phase-1",
            step_id="step-1",
        )

    def test_create_worklists_supports_sync_payload_with_task_id(self):
        existing_task_id = str(uuid4())
        project_id = uuid4()
        journey_id = uuid4()
        payload = {
            "project_id": str(project_id),
            "project_name": "React Codebase Refactor",
            "journey_id": str(journey_id),
            "phase": {
                "phase_id": "phase-1",
                "phase_name": "Code Review Phase",
            },
            "step_id": "step-1",
            "chat_id": None,
            "step_name": "React Codebase Analysis",
            "assignees": [
                {
                    "task_id": existing_task_id,
                    "user_id": "user-1",
                    "task_type": "approve",
                    "status": "active",
                    "message": "updated",
                    "completed": False,
                }
            ],
        }
        service_response = [
            {
                "task_id": existing_task_id,
                "user_id": "user-1",
                "project_id": str(project_id),
                "journey_id": str(journey_id),
                "step_id": "step-1",
                "chat_id": None,
                "phase": {
                    "phase_id": "phase-1",
                    "phase_name": "Code Review Phase",
                },
                "project_name": "React Codebase Refactor",
                "client_name": "Acme",
                "step_name": "React Codebase Analysis",
                "task_type": "Approve",
                "task_status": "pending",
                "due_date": None,
                "message": "updated",
                "completed": False,
                "assigned_at": datetime(2026, 3, 24, 10, 0, tzinfo=timezone.utc).isoformat(),
                "completed_at": None,
            }
        ]

        with patch.object(
            worklist_api,
            "extract_tenant_and_user",
            return_value=("tenant-1", "creator"),
        ):
            with patch.object(
                worklist_api, "create_worklist_tasks", return_value=service_response
            ) as create_tasks:
                response = self.client.post(
                    "/v1/worklist/tasks", json=payload, headers=self.headers
                )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()[0]["task_id"], existing_task_id)
        create_tasks.assert_called_once()

    def test_create_worklists_sends_notification_when_existing_task_type_changes(self):
        existing_task_id = str(uuid4())
        project_id = uuid4()
        journey_id = uuid4()
        payload = {
            "project_id": str(project_id),
            "project_name": "React Codebase Refactor",
            "journey_id": str(journey_id),
            "phase": {
                "phase_id": "phase-1",
                "phase_name": "Code Review Phase",
            },
            "step_id": "step-1",
            "chat_id": None,
            "step_name": "React Codebase Analysis",
            "assignees": [
                {
                    "task_id": existing_task_id,
                    "user_id": "user-1",
                    "task_type": "approve",
                    "status": "active",
                    "message": "updated",
                    "completed": False,
                }
            ],
        }
        service_response = [
            {
                "task_id": existing_task_id,
                "user_id": "user-1",
                "project_id": str(project_id),
                "journey_id": str(journey_id),
                "step_id": "step-1",
                "chat_id": None,
                "phase": {
                    "phase_id": "phase-1",
                    "phase_name": "Code Review Phase",
                },
                "project_name": "React Codebase Refactor",
                "client_name": "Acme",
                "step_name": "React Codebase Analysis",
                "task_type": "Approve",
                "task_status": "pending",
                "due_date": None,
                "message": "updated",
                "completed": False,
                "assigned_at": datetime(2026, 3, 24, 10, 0, tzinfo=timezone.utc).isoformat(),
                "completed_at": None,
            }
        ]

        with patch.object(
            worklist_api,
            "extract_tenant_and_user",
            return_value=("tenant-1", "creator"),
        ):
            with patch.object(
                worklist_api,
                "get_worklist_task_notification_context",
                return_value={
                    existing_task_id: {
                        "assignee_user_id": "user-1",
                        "task_type": "Review",
                        "step_name": "React Codebase Analysis",
                        "project_id": str(project_id),
                        "project_name": "React Codebase Refactor",
                    }
                },
            ):
                with patch.object(
                    worklist_api, "create_worklist_tasks", return_value=service_response
                ):
                    with patch.object(worklist_api, "fire_task_assigned") as fire_task_assigned:
                        response = self.client.post(
                            "/v1/worklist/tasks", json=payload, headers=self.headers
                        )

        self.assertEqual(response.status_code, 201)
        fire_task_assigned.assert_called_once()
        call_kwargs = fire_task_assigned.call_args.kwargs
        self.assertEqual(call_kwargs["assigned_user_id"], "user-1")
        self.assertEqual(call_kwargs["task_type"], "Approve")
        self.assertEqual(call_kwargs["journey_id"], str(journey_id))
        self.assertEqual(call_kwargs["task_id"], existing_task_id)
        self.assertEqual(call_kwargs["task_status"], "pending")


if __name__ == "__main__":
    unittest.main()
