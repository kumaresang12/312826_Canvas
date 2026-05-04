import asyncio
from dataclasses import dataclass

import app.helpers.notification_helper as notification_helper
from app.helpers.notification_helper import _build_task_key_details


@dataclass
class FakeKeyDetail:
    label: str
    value: str


def test_build_task_key_details_contains_full_task_context() -> None:
    details = _build_task_key_details(
        key_detail_cls=FakeKeyDetail,
        project_id="30ca1439-46db-40ce-b936-adbc86dd3f0c",
        project_name="Test_notification321",
        journey_id="efbaaaa3-a32f-4b26-8a79-94c4d4d71c79",
        phase_id="phase-1",
        phase_name="Discovery & Assessment",
        step_id="e003fc32-e8c6-40ce-a8e7-3a6148f01535",
        step_name="Oracle Database Assessment",
        task_id="5f64623d-8b87-4ef0-835a-d43b0a4d800e",
        task_type="Review",
        task_status="pending",
        chat_id="",
    )

    labels = [detail.label for detail in details]

    assert labels == [
        "Project",
        "Project ID",
        "Journey ID",
        "Phase",
        "Phase ID",
        "Step",
        "Step ID",
        "Task ID",
        "Task type",
        "Task status",
        "Chat ID",
    ]


def test_build_task_key_details_keeps_chat_and_status_for_context_consumers() -> None:
    details = _build_task_key_details(
        key_detail_cls=FakeKeyDetail,
        project_id="project-1",
        project_name="Project X",
        journey_id="journey-1",
        phase_id="phase-1",
        phase_name="Discovery",
        step_id="step-1",
        step_name="Assess",
        task_id="task-1",
        task_type="Review",
        task_status="pending",
        chat_id="chat-123",
    )

    by_label = {detail.label: detail.value for detail in details}
    assert by_label["Task status"] == "pending"
    assert by_label["Chat ID"] == "chat-123"


def test_notify_project_details_updated_dispatches_canvas_event(monkeypatch) -> None:
    captured: list[dict] = []

    async def fake_dispatch_event(**kwargs):
        captured.append(kwargs)

    monkeypatch.setattr(notification_helper, "_dispatch_event", fake_dispatch_event)

    asyncio.run(
        notification_helper._notify_project_details_updated(
            tenant_id="tenant-1",
            project_id="project-1",
            project_name="Project X",
            actor_id="user-1",
            actor_name="Anita",
            owner_user_id="owner-1",
            access_token="jwt-token",
        )
    )

    assert len(captured) == 1
    event = captured[0]
    assert event["event_type"] == "canvas.project.details_updated"
    assert event["tenant_id"] == "tenant-1"
    assert event["actor_id"] == "user-1"
    assert event["recipient_user_id"] == "owner-1"
    assert event["access_token"] == "jwt-token"
    assert event["payload"]["project_id"] == "project-1"
    assert event["payload"]["project_name"] == "Project X"
    assert event["payload"]["actor_name"] == "Anita"


def test_notify_team_member_added_dispatches_to_added_user_and_owner(monkeypatch) -> None:
    captured: list[dict] = []

    async def fake_dispatch_event(**kwargs):
        captured.append(kwargs)

    monkeypatch.setattr(notification_helper, "_dispatch_event", fake_dispatch_event)

    asyncio.run(
        notification_helper._notify_team_member_added(
            tenant_id="tenant-1",
            project_id="project-1",
            project_name="Project X",
            actor_id="user-1",
            actor_name="Anita",
            added_user_id="user-2",
            added_user_name="Carlos",
            owner_user_id="owner-1",
            access_token="jwt-token",
        )
    )

    assert len(captured) == 2
    assert {item["recipient_user_id"] for item in captured} == {"user-2", "owner-1"}
    assert all(item["event_type"] == "canvas.project.team_member_added" for item in captured)
    assert all(item["payload"]["added_user_name"] == "Carlos" for item in captured)


def test_notify_task_assigned_dispatches_task_context(monkeypatch) -> None:
    captured: list[dict] = []

    async def fake_dispatch_event(**kwargs):
        captured.append(kwargs)

    monkeypatch.setattr(notification_helper, "_dispatch_event", fake_dispatch_event)

    asyncio.run(
        notification_helper._notify_task_assigned(
            tenant_id="tenant-1",
            project_id="project-1",
            project_name="Project X",
            journey_id="journey-1",
            phase_id="phase-1",
            phase_name="Discovery",
            step_id="step-1",
            step_name="Assessment",
            task_id="task-1",
            chat_id="chat-1",
            task_status="pending",
            task_type="Review",
            assigned_user_id="user-2",
            actor_id="user-1",
            actor_name="Anita",
            access_token="jwt-token",
        )
    )

    assert len(captured) == 1
    event = captured[0]
    assert event["event_type"] == "canvas.task.assigned"
    assert event["recipient_user_id"] == "user-2"
    assert event["workflow_id"] == "journey-1"
    assert event["step_id"] == "step-1"
    assert event["payload"]["task_id"] == "task-1"
    assert event["payload"]["task_type"] == "Review"
    assert event["payload"]["action_url"].startswith("/canvas/playground?")
