import asyncio
from event_library import send_event, EventContext


async def main():
    base_context = {
        "tenant_id": "acme-corp",
        "user_id": "user-actor-1",
        "region": "us-east-1",
        "actor_type": "user",
        "status": "success",
        "source": "manual.test",
    }

    events = [
        {
            "event_type": "canvas.project.details_updated",
            "payload": {
                "recipient_user_id": "user-target-1",
                "project_id": "project-123",
                "project_name": "Bluewave",
                "actor_name": "Anita",
            },
        },
        {
            "event_type": "canvas.project.team_member_added",
            "payload": {
                "recipient_user_id": "user-new-member",
                "project_id": "project-123",
                "project_name": "Bluewave",
                "actor_name": "Anita",
                "added_user_id": "user-new-member",
                "added_user_name": "Carlos",
                "owner_user_id": "user-owner-1",
            },
        },
        {
            "event_type": "canvas.project.team_member_removed",
            "payload": {
                "recipient_user_id": "user-removed-member",
                "project_id": "project-123",
                "project_name": "Bluewave",
                "actor_name": "Anita",
                "removed_user_id": "user-removed-member",
                "removed_user_name": "Carlos",
                "owner_user_id": "user-owner-1",
            },
        },
        {
            "event_type": "canvas.project.archived",
            "payload": {
                "recipient_user_id": "user-target-1",
                "project_id": "project-123",
                "project_name": "Bluewave",
                "actor_name": "Anita",
                "owner_user_id": "user-owner-1",
                "member_user_ids": ["user-target-1", "user-new-member"],
            },
        },
        {
            "event_type": "canvas.project.restored",
            "payload": {
                "recipient_user_id": "user-target-1",
                "project_id": "project-123",
                "project_name": "Bluewave",
                "actor_name": "Anita",
                "owner_user_id": "user-owner-1",
                "member_user_ids": ["user-target-1", "user-new-member"],
            },
        },
        {
            "event_type": "canvas.task.assigned",
            "context": {
                "workflow_id": "journey-123",
                "step_id": "step-123",
            },
            "payload": {
                "recipient_user_id": "user-target-1",
                "project_id": "project-123",
                "project_name": "Bluewave",
                "journey_id": "journey-123",
                "phase_id": "phase-1",
                "phase_name": "Discovery",
                "step_id": "step-123",
                "step_name": "Assessment",
                "task_id": "task-123",
                "task_status": "pending",
                "task_type": "Review",
                "chat_id": "chat-123",
                "assigned_user_id": "user-target-1",
                "actor_name": "Anita",
            },
        },
        {
            "event_type": "canvas.task.unassigned",
            "context": {
                "workflow_id": "journey-123",
                "step_id": "step-123",
            },
            "payload": {
                "recipient_user_id": "user-target-1",
                "project_id": "project-123",
                "project_name": "Bluewave",
                "journey_id": "journey-123",
                "phase_id": "phase-1",
                "phase_name": "Discovery",
                "step_id": "step-123",
                "step_name": "Assessment",
                "task_id": "task-123",
                "task_status": "pending",
                "task_type": "Review",
                "chat_id": "chat-123",
                "unassigned_user_id": "user-target-1",
                "actor_name": "Anita",
            },
        },
    ]

    for event in events:
        context_data = {**base_context, **event.get("context", {})}
        await send_event(
            event_type=event["event_type"],
            context=EventContext(**context_data),
            payload=event["payload"],
        )
        print(f"Published: {event['event_type']}")


asyncio.run(main())
print("All events published")
