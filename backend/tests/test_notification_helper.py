from dataclasses import dataclass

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
