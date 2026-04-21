# Notification Sample Payloads (Backend -> UI)

This document provides sample payloads for all requested Canvas notification events.

It is aligned to:
- Backend publish model from notification library (`Notification` model)
- Current frontend notification shape used by Notification Center

## Event List Covered

1. `project_details_updated`
2. `project_member_added`
3. `project_member_removed`
4. `project_archived`
5. `project_shared`
6. `journey_blocked`
7. `journey_completed`
8. `journey_member_added`
9. `journey_member_removed`
10. `step_execution_started`
11. `step_execution_failed`
12. `step_execution_completed`
13. `step_requires_input`
14. `task_assigned`

## Shared Context Used in Samples

```json
{
  "org_id": "org-001",
  "org_name": "Acme Org",
  "recipient_user_id": "user-042",
  "actor_name": "Sarah Chen",
  "actor_id": "user-017",
  "project_chat_id": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
  "project_name": "Q1 GTM Strategy",
  "journey_id": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
  "journey_name": "Q1 GTM Strategy",
  "step_id": "a40b8647-f108-43ac-ae3c-66040fa71251",
  "step_name": "GTM Playbook & Launch Plan",
  "task_id": "task-1234"
}
```

## Priority Mapping

- Backend: `high | medium | low`
- UI: `High | Medium | Low`

## Payload Samples

### 1) project_details_updated

```json
{
  "event": "project_details_updated",
  "backend_publish_payload": {
    "title": "Project details updated",
    "description": "Project metadata was updated for Q1 GTM Strategy.",
    "priority": "medium",
    "type": "project_details_updated",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "action_label": "Open project",
    "detail_body": "Project description, timeline, or ownership details were changed.",
    "key_details": [
      { "label": "Project", "value": "Q1 GTM Strategy" },
      { "label": "Updated by", "value": "Sarah Chen" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "entity_type": "project",
    "tags": ["project", "update"]
  },
  "ui_notification_payload": {
    "id": "evt-project_details_updated-001",
    "type": "project_details_updated",
    "title": "Project details updated",
    "description": "Project metadata was updated for Q1 GTM Strategy.",
    "createdAt": "2026-04-16T10:00:00Z",
    "priority": "Medium",
    "status": "unread",
    "relatedObject": {
      "kind": "project",
      "id": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "name": "Q1 GTM Strategy",
      "projectName": "Q1 GTM Strategy"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "people"
  }
}
```

### 2) project_member_added

```json
{
  "event": "project_member_added",
  "backend_publish_payload": {
    "title": "Project member added",
    "description": "A new member was added to Q1 GTM Strategy.",
    "priority": "medium",
    "type": "project_member_added",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "action_label": "View members",
    "detail_body": "Team membership was updated for this project.",
    "key_details": [
      { "label": "Project", "value": "Q1 GTM Strategy" },
      { "label": "Added member", "value": "Alex Morgan" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "entity_type": "project",
    "tags": ["project", "member", "added"]
  },
  "ui_notification_payload": {
    "id": "evt-project_member_added-001",
    "type": "project_member_added",
    "title": "Project member added",
    "description": "A new member was added to Q1 GTM Strategy.",
    "createdAt": "2026-04-16T10:01:00Z",
    "priority": "Medium",
    "status": "unread",
    "relatedObject": {
      "kind": "project",
      "id": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "name": "Q1 GTM Strategy",
      "projectName": "Q1 GTM Strategy"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "people"
  }
}
```

### 3) project_member_removed

```json
{
  "event": "project_member_removed",
  "backend_publish_payload": {
    "title": "Project member removed",
    "description": "A member was removed from Q1 GTM Strategy.",
    "priority": "medium",
    "type": "project_member_removed",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "action_label": "View members",
    "detail_body": "Team membership was updated for this project.",
    "key_details": [
      { "label": "Project", "value": "Q1 GTM Strategy" },
      { "label": "Removed member", "value": "David Lee" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "entity_type": "project",
    "tags": ["project", "member", "removed"]
  },
  "ui_notification_payload": {
    "id": "evt-project_member_removed-001",
    "type": "project_member_removed",
    "title": "Project member removed",
    "description": "A member was removed from Q1 GTM Strategy.",
    "createdAt": "2026-04-16T10:02:00Z",
    "priority": "Medium",
    "status": "unread",
    "relatedObject": {
      "kind": "project",
      "id": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "name": "Q1 GTM Strategy",
      "projectName": "Q1 GTM Strategy"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "people"
  }
}
```

### 4) project_archived

```json
{
  "event": "project_archived",
  "backend_publish_payload": {
    "title": "Project archived",
    "description": "Q1 GTM Strategy has been archived.",
    "priority": "high",
    "type": "project_archived",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/projects",
    "action_label": "View projects",
    "detail_body": "The project is no longer active and has moved to archive.",
    "key_details": [
      { "label": "Project", "value": "Q1 GTM Strategy" },
      { "label": "Archived by", "value": "Sarah Chen" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "entity_type": "project",
    "tags": ["project", "archived"]
  },
  "ui_notification_payload": {
    "id": "evt-project_archived-001",
    "type": "project_archived",
    "title": "Project archived",
    "description": "Q1 GTM Strategy has been archived.",
    "createdAt": "2026-04-16T10:03:00Z",
    "priority": "High",
    "status": "unread",
    "relatedObject": {
      "kind": "project",
      "id": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "name": "Q1 GTM Strategy",
      "projectName": "Q1 GTM Strategy"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "alert"
  }
}
```

### 5) project_shared

```json
{
  "event": "project_shared",
  "backend_publish_payload": {
    "title": "Project shared with you",
    "description": "You were granted access to Q1 GTM Strategy.",
    "priority": "high",
    "type": "project_shared",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "action_label": "Open project",
    "detail_body": "You can now collaborate on this project.",
    "key_details": [
      { "label": "Project", "value": "Q1 GTM Strategy" },
      { "label": "Access", "value": "Editor" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "entity_type": "project",
    "tags": ["project", "shared", "access"]
  },
  "ui_notification_payload": {
    "id": "evt-project_shared-001",
    "type": "project_shared",
    "title": "Project shared with you",
    "description": "You were granted access to Q1 GTM Strategy.",
    "createdAt": "2026-04-16T10:04:00Z",
    "priority": "High",
    "status": "unread",
    "relatedObject": {
      "kind": "project",
      "id": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "name": "Q1 GTM Strategy",
      "projectName": "Q1 GTM Strategy"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "people"
  }
}
```

### 6) journey_blocked

```json
{
  "event": "journey_blocked",
  "backend_publish_payload": {
    "title": "Journey blocked",
    "description": "Q1 GTM Strategy is blocked by a failed dependency.",
    "priority": "high",
    "type": "journey_blocked",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    "action_label": "Open journey",
    "detail_body": "Execution cannot continue until blocker is resolved.",
    "key_details": [
      { "label": "Journey", "value": "Q1 GTM Strategy" },
      { "label": "Blocked step", "value": "GTM Playbook & Launch Plan" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    "entity_type": "journey",
    "tags": ["journey", "blocked"]
  },
  "ui_notification_payload": {
    "id": "evt-journey_blocked-001",
    "type": "journey_blocked",
    "title": "Journey blocked",
    "description": "Q1 GTM Strategy is blocked by a failed dependency.",
    "createdAt": "2026-04-16T10:05:00Z",
    "priority": "High",
    "status": "unread",
    "relatedObject": {
      "kind": "journey",
      "id": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "name": "Q1 GTM Strategy",
      "projectName": "Q1 GTM Strategy"
    },
    "taskContext": {
      "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "projectName": "Q1 GTM Strategy",
      "journeyId": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "journeyName": "Q1 GTM Strategy"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "alert"
  }
}
```

### 7) journey_completed

```json
{
  "event": "journey_completed",
  "backend_publish_payload": {
    "title": "Journey completed",
    "description": "Q1 GTM Strategy journey completed successfully.",
    "priority": "medium",
    "type": "journey_completed",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    "action_label": "View summary",
    "detail_body": "All required steps were completed.",
    "key_details": [
      { "label": "Journey", "value": "Q1 GTM Strategy" },
      { "label": "Status", "value": "Completed" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    "entity_type": "journey",
    "tags": ["journey", "completed"]
  },
  "ui_notification_payload": {
    "id": "evt-journey_completed-001",
    "type": "journey_completed",
    "title": "Journey completed",
    "description": "Q1 GTM Strategy journey completed successfully.",
    "createdAt": "2026-04-16T10:06:00Z",
    "priority": "Medium",
    "status": "unread",
    "relatedObject": {
      "kind": "journey",
      "id": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "name": "Q1 GTM Strategy",
      "projectName": "Q1 GTM Strategy"
    },
    "taskContext": {
      "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "projectName": "Q1 GTM Strategy",
      "journeyId": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "journeyName": "Q1 GTM Strategy"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "clock"
  }
}
```

### 8) journey_member_added

```json
{
  "event": "journey_member_added",
  "backend_publish_payload": {
    "title": "Journey member added",
    "description": "A collaborator was added to Q1 GTM Strategy journey.",
    "priority": "medium",
    "type": "journey_member_added",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    "action_label": "View journey members",
    "detail_body": "Journey-level collaboration membership changed.",
    "key_details": [
      { "label": "Journey", "value": "Q1 GTM Strategy" },
      { "label": "Added member", "value": "Alex Morgan" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    "entity_type": "journey",
    "tags": ["journey", "member", "added"]
  },
  "ui_notification_payload": {
    "id": "evt-journey_member_added-001",
    "type": "journey_member_added",
    "title": "Journey member added",
    "description": "A collaborator was added to Q1 GTM Strategy journey.",
    "createdAt": "2026-04-16T10:07:00Z",
    "priority": "Medium",
    "status": "unread",
    "relatedObject": {
      "kind": "journey",
      "id": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "name": "Q1 GTM Strategy",
      "projectName": "Q1 GTM Strategy"
    },
    "taskContext": {
      "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "projectName": "Q1 GTM Strategy",
      "journeyId": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "journeyName": "Q1 GTM Strategy"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "people"
  }
}
```

### 9) journey_member_removed

```json
{
  "event": "journey_member_removed",
  "backend_publish_payload": {
    "title": "Journey member removed",
    "description": "A collaborator was removed from Q1 GTM Strategy journey.",
    "priority": "medium",
    "type": "journey_member_removed",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    "action_label": "View journey members",
    "detail_body": "Journey-level collaboration membership changed.",
    "key_details": [
      { "label": "Journey", "value": "Q1 GTM Strategy" },
      { "label": "Removed member", "value": "David Lee" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    "entity_type": "journey",
    "tags": ["journey", "member", "removed"]
  },
  "ui_notification_payload": {
    "id": "evt-journey_member_removed-001",
    "type": "journey_member_removed",
    "title": "Journey member removed",
    "description": "A collaborator was removed from Q1 GTM Strategy journey.",
    "createdAt": "2026-04-16T10:08:00Z",
    "priority": "Medium",
    "status": "unread",
    "relatedObject": {
      "kind": "journey",
      "id": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "name": "Q1 GTM Strategy",
      "projectName": "Q1 GTM Strategy"
    },
    "taskContext": {
      "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "projectName": "Q1 GTM Strategy",
      "journeyId": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "journeyName": "Q1 GTM Strategy"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "people"
  }
}
```

### 10) step_execution_started

```json
{
  "event": "step_execution_started",
  "backend_publish_payload": {
    "title": "Step execution started",
    "description": "Execution started for GTM Playbook & Launch Plan.",
    "priority": "low",
    "type": "step_execution_started",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c&step_id=a40b8647-f108-43ac-ae3c-66040fa71251",
    "action_label": "View step",
    "detail_body": "Step entered running state.",
    "key_details": [
      { "label": "Step", "value": "GTM Playbook & Launch Plan" },
      { "label": "Status", "value": "Running" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "a40b8647-f108-43ac-ae3c-66040fa71251",
    "entity_type": "step",
    "tags": ["step", "execution", "started"]
  },
  "ui_notification_payload": {
    "id": "evt-step_execution_started-001",
    "type": "step_execution_started",
    "title": "Step execution started",
    "description": "Execution started for GTM Playbook & Launch Plan.",
    "createdAt": "2026-04-16T10:09:00Z",
    "priority": "Low",
    "status": "unread",
    "relatedObject": {
      "kind": "step",
      "id": "a40b8647-f108-43ac-ae3c-66040fa71251",
      "name": "GTM Playbook & Launch Plan",
      "projectName": "Q1 GTM Strategy"
    },
    "taskContext": {
      "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "projectName": "Q1 GTM Strategy",
      "journeyId": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "journeyName": "Q1 GTM Strategy",
      "stepId": "a40b8647-f108-43ac-ae3c-66040fa71251",
      "stepName": "GTM Playbook & Launch Plan",
      "taskStatus": "in_progress"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "clock"
  }
}
```

### 11) step_execution_failed

```json
{
  "event": "step_execution_failed",
  "backend_publish_payload": {
    "title": "Step execution failed",
    "description": "Execution failed for GTM Playbook & Launch Plan.",
    "priority": "high",
    "type": "step_execution_failed",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c&step_id=a40b8647-f108-43ac-ae3c-66040fa71251",
    "action_label": "Investigate failure",
    "detail_body": "Step failed due to execution error and requires attention.",
    "key_details": [
      { "label": "Step", "value": "GTM Playbook & Launch Plan" },
      { "label": "Error code", "value": "STEP_RUNTIME_ERROR" }
    ],
    "notes": "Check logs and rerun after correcting inputs.",
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "a40b8647-f108-43ac-ae3c-66040fa71251",
    "entity_type": "step",
    "tags": ["step", "execution", "failed"]
  },
  "ui_notification_payload": {
    "id": "evt-step_execution_failed-001",
    "type": "step_execution_failed",
    "title": "Step execution failed",
    "description": "Execution failed for GTM Playbook & Launch Plan.",
    "createdAt": "2026-04-16T10:10:00Z",
    "priority": "High",
    "status": "unread",
    "relatedObject": {
      "kind": "step",
      "id": "a40b8647-f108-43ac-ae3c-66040fa71251",
      "name": "GTM Playbook & Launch Plan",
      "projectName": "Q1 GTM Strategy"
    },
    "taskContext": {
      "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "projectName": "Q1 GTM Strategy",
      "journeyId": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "journeyName": "Q1 GTM Strategy",
      "stepId": "a40b8647-f108-43ac-ae3c-66040fa71251",
      "stepName": "GTM Playbook & Launch Plan"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "alert"
  }
}
```

### 12) step_execution_completed

```json
{
  "event": "step_execution_completed",
  "backend_publish_payload": {
    "title": "Step execution completed",
    "description": "Execution completed for GTM Playbook & Launch Plan.",
    "priority": "medium",
    "type": "step_execution_completed",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c&step_id=a40b8647-f108-43ac-ae3c-66040fa71251",
    "action_label": "Review output",
    "detail_body": "Step output is ready for review.",
    "key_details": [
      { "label": "Step", "value": "GTM Playbook & Launch Plan" },
      { "label": "Status", "value": "Completed" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "a40b8647-f108-43ac-ae3c-66040fa71251",
    "entity_type": "step",
    "tags": ["step", "execution", "completed"]
  },
  "ui_notification_payload": {
    "id": "evt-step_execution_completed-001",
    "type": "step_execution_completed",
    "title": "Step execution completed",
    "description": "Execution completed for GTM Playbook & Launch Plan.",
    "createdAt": "2026-04-16T10:11:00Z",
    "priority": "Medium",
    "status": "unread",
    "relatedObject": {
      "kind": "step",
      "id": "a40b8647-f108-43ac-ae3c-66040fa71251",
      "name": "GTM Playbook & Launch Plan",
      "projectName": "Q1 GTM Strategy"
    },
    "taskContext": {
      "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "projectName": "Q1 GTM Strategy",
      "journeyId": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "journeyName": "Q1 GTM Strategy",
      "stepId": "a40b8647-f108-43ac-ae3c-66040fa71251",
      "stepName": "GTM Playbook & Launch Plan",
      "taskStatus": "completed"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "task"
  }
}
```

### 13) step_requires_input

```json
{
  "event": "step_requires_input",
  "backend_publish_payload": {
    "title": "Step requires input",
    "description": "GTM Playbook & Launch Plan is waiting for your input.",
    "priority": "high",
    "type": "step_requires_input",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c&step_id=a40b8647-f108-43ac-ae3c-66040fa71251",
    "action_label": "Provide input",
    "detail_body": "Execution paused until required input is submitted.",
    "key_details": [
      { "label": "Step", "value": "GTM Playbook & Launch Plan" },
      { "label": "Required input", "value": "Approval and final constraints" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "a40b8647-f108-43ac-ae3c-66040fa71251",
    "entity_type": "step",
    "tags": ["step", "input", "required"]
  },
  "ui_notification_payload": {
    "id": "evt-step_requires_input-001",
    "type": "step_requires_input",
    "title": "Step requires input",
    "description": "GTM Playbook & Launch Plan is waiting for your input.",
    "createdAt": "2026-04-16T10:12:00Z",
    "priority": "High",
    "status": "unread",
    "relatedObject": {
      "kind": "step",
      "id": "a40b8647-f108-43ac-ae3c-66040fa71251",
      "name": "GTM Playbook & Launch Plan",
      "projectName": "Q1 GTM Strategy"
    },
    "taskContext": {
      "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "projectName": "Q1 GTM Strategy",
      "journeyId": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "journeyName": "Q1 GTM Strategy",
      "stepId": "a40b8647-f108-43ac-ae3c-66040fa71251",
      "stepName": "GTM Playbook & Launch Plan",
      "taskStatus": "pending"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "task"
  }
}
```

### 14) task_assigned

```json
{
  "event": "task_assigned",
  "backend_publish_payload": {
    "title": "Task assigned",
    "description": "You have been assigned a task in Q1 GTM Strategy.",
    "priority": "high",
    "type": "task_assigned",
    "source_product": "canvas",
    "org_id": "org-001",
    "org_name": "Acme Org",
    "recipient_user_id": "user-042",
    "action_url": "/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c&step_id=a40b8647-f108-43ac-ae3c-66040fa71251&task_id=task-1234",
    "action_label": "Open task",
    "detail_body": "A new task is pending your review.",
    "key_details": [
      { "label": "Task", "value": "Review launch plan" },
      { "label": "Due date", "value": "2026-04-20" }
    ],
    "actor_name": "Sarah Chen",
    "actor_id": "user-017",
    "entity_id": "task-1234",
    "entity_type": "task",
    "tags": ["task", "assigned"]
  },
  "ui_notification_payload": {
    "id": "evt-task_assigned-001",
    "type": "task_assigned",
    "title": "Task assigned",
    "description": "You have been assigned a task in Q1 GTM Strategy.",
    "createdAt": "2026-04-16T10:13:00Z",
    "priority": "High",
    "status": "unread",
    "relatedObject": {
      "kind": "task",
      "id": "task-1234",
      "name": "Review launch plan",
      "projectName": "Q1 GTM Strategy"
    },
    "taskContext": {
      "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
      "projectName": "Q1 GTM Strategy",
      "journeyId": "2343db9f-6c3c-48e8-8d7c-914b64882a0c",
      "journeyName": "Q1 GTM Strategy",
      "stepId": "a40b8647-f108-43ac-ae3c-66040fa71251",
      "stepName": "GTM Playbook & Launch Plan",
      "taskId": "task-1234",
      "taskStatus": "pending"
    },
    "actor": "Sarah Chen",
    "projectId": "5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    "icon": "task"
  }
}
```

## Notes for Backend Implementation

- Keep `type` exactly as listed above so frontend filtering stays deterministic.
- Keep `projectId` in UI payload mapped to session/chat id (as your current UI sample expects).
- For task/step/journey events, include deep-link context in `action_url` and `taskContext`.
- `created_at` is generated in backend model if omitted; set explicitly if you need deterministic ordering in tests.
- WebSocket routing in notification service uses `(org_id, recipient_user_id)`, so both fields are mandatory.

---

## Backend Producer Integration — Direct Publish Payloads

Use these payloads directly with `NotificationPublisher` from `reinvention_notifications`.

```python
from reinvention_notifications import Notification, NotificationPublisher, Priority, SourceProduct, KeyDetail

async with NotificationPublisher(source_product=SourceProduct.CANVAS) as publisher:
    await publisher.send(notification)
```

All fields below map 1:1 to the `Notification` model constructor.

---

### project_details_updated

```python
Notification(
    title="Project details updated",
    description="Project metadata was updated for Q1 GTM Strategy.",
    priority=Priority.MEDIUM,
    type="project_details_updated",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    action_label="Open project",
    detail_body="Project description, timeline, or ownership details were changed.",
    key_details=[
        KeyDetail(label="Project", value="Q1 GTM Strategy"),
        KeyDetail(label="Updated by", value="Sarah Chen"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    entity_type="project",
    tags=["project", "update"],
)
```

---

### project_member_added

```python
Notification(
    title="Project member added",
    description="A new member was added to Q1 GTM Strategy.",
    priority=Priority.MEDIUM,
    type="project_member_added",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    action_label="View members",
    detail_body="Team membership was updated for this project.",
    key_details=[
        KeyDetail(label="Project", value="Q1 GTM Strategy"),
        KeyDetail(label="Added member", value="Alex Morgan"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    entity_type="project",
    tags=["project", "member", "added"],
)
```

---

### project_member_removed

```python
Notification(
    title="Project member removed",
    description="A member was removed from Q1 GTM Strategy.",
    priority=Priority.MEDIUM,
    type="project_member_removed",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    action_label="View members",
    detail_body="Team membership was updated for this project.",
    key_details=[
        KeyDetail(label="Project", value="Q1 GTM Strategy"),
        KeyDetail(label="Removed member", value="David Lee"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    entity_type="project",
    tags=["project", "member", "removed"],
)
```

---

### project_archived

```python
Notification(
    title="Project archived",
    description="Q1 GTM Strategy has been archived.",
    priority=Priority.HIGH,
    type="project_archived",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/projects",
    action_label="View projects",
    detail_body="The project is no longer active and has moved to archive.",
    key_details=[
        KeyDetail(label="Project", value="Q1 GTM Strategy"),
        KeyDetail(label="Archived by", value="Sarah Chen"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    entity_type="project",
    tags=["project", "archived"],
)
```

---

### project_shared

```python
Notification(
    title="Project shared with you",
    description="You were granted access to Q1 GTM Strategy.",
    priority=Priority.HIGH,
    type="project_shared",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    action_label="Open project",
    detail_body="You can now collaborate on this project.",
    key_details=[
        KeyDetail(label="Project", value="Q1 GTM Strategy"),
        KeyDetail(label="Access", value="Editor"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033",
    entity_type="project",
    tags=["project", "shared", "access"],
)
```

---

### journey_blocked

```python
Notification(
    title="Journey blocked",
    description="Q1 GTM Strategy is blocked by a failed dependency.",
    priority=Priority.HIGH,
    type="journey_blocked",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    action_label="Open journey",
    detail_body="Execution cannot continue until blocker is resolved.",
    key_details=[
        KeyDetail(label="Journey", value="Q1 GTM Strategy"),
        KeyDetail(label="Blocked step", value="GTM Playbook & Launch Plan"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    entity_type="journey",
    tags=["journey", "blocked"],
)
```

---

### journey_completed

```python
Notification(
    title="Journey completed",
    description="Q1 GTM Strategy journey completed successfully.",
    priority=Priority.MEDIUM,
    type="journey_completed",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    action_label="View summary",
    detail_body="All required steps were completed.",
    key_details=[
        KeyDetail(label="Journey", value="Q1 GTM Strategy"),
        KeyDetail(label="Status", value="Completed"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    entity_type="journey",
    tags=["journey", "completed"],
)
```

---

### journey_member_added

```python
Notification(
    title="Journey member added",
    description="A collaborator was added to Q1 GTM Strategy journey.",
    priority=Priority.MEDIUM,
    type="journey_member_added",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    action_label="View journey members",
    detail_body="Journey-level collaboration membership changed.",
    key_details=[
        KeyDetail(label="Journey", value="Q1 GTM Strategy"),
        KeyDetail(label="Added member", value="Alex Morgan"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    entity_type="journey",
    tags=["journey", "member", "added"],
)
```

---

### journey_member_removed

```python
Notification(
    title="Journey member removed",
    description="A collaborator was removed from Q1 GTM Strategy journey.",
    priority=Priority.MEDIUM,
    type="journey_member_removed",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    action_label="View journey members",
    detail_body="Journey-level collaboration membership changed.",
    key_details=[
        KeyDetail(label="Journey", value="Q1 GTM Strategy"),
        KeyDetail(label="Removed member", value="David Lee"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="2343db9f-6c3c-48e8-8d7c-914b64882a0c",
    entity_type="journey",
    tags=["journey", "member", "removed"],
)
```

---

### step_execution_started

```python
Notification(
    title="Step execution started",
    description="Execution started for GTM Playbook & Launch Plan.",
    priority=Priority.LOW,
    type="step_execution_started",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c&step_id=a40b8647-f108-43ac-ae3c-66040fa71251",
    action_label="View step",
    detail_body="Step entered running state.",
    key_details=[
        KeyDetail(label="Step", value="GTM Playbook & Launch Plan"),
        KeyDetail(label="Status", value="Running"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="a40b8647-f108-43ac-ae3c-66040fa71251",
    entity_type="step",
    tags=["step", "execution", "started"],
)
```

---

### step_execution_failed

```python
Notification(
    title="Step execution failed",
    description="Execution failed for GTM Playbook & Launch Plan.",
    priority=Priority.HIGH,
    type="step_execution_failed",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c&step_id=a40b8647-f108-43ac-ae3c-66040fa71251",
    action_label="Investigate failure",
    detail_body="Step failed due to execution error and requires attention.",
    key_details=[
        KeyDetail(label="Step", value="GTM Playbook & Launch Plan"),
        KeyDetail(label="Error code", value="STEP_RUNTIME_ERROR"),
    ],
    notes="Check logs and rerun after correcting inputs.",
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="a40b8647-f108-43ac-ae3c-66040fa71251",
    entity_type="step",
    tags=["step", "execution", "failed"],
)
```

---

### step_execution_completed

```python
Notification(
    title="Step execution completed",
    description="Execution completed for GTM Playbook & Launch Plan.",
    priority=Priority.MEDIUM,
    type="step_execution_completed",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c&step_id=a40b8647-f108-43ac-ae3c-66040fa71251",
    action_label="Review output",
    detail_body="Step output is ready for review.",
    key_details=[
        KeyDetail(label="Step", value="GTM Playbook & Launch Plan"),
        KeyDetail(label="Status", value="Completed"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="a40b8647-f108-43ac-ae3c-66040fa71251",
    entity_type="step",
    tags=["step", "execution", "completed"],
)
```

---

### step_requires_input

```python
Notification(
    title="Step requires input",
    description="GTM Playbook & Launch Plan is waiting for your input.",
    priority=Priority.HIGH,
    type="step_requires_input",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c&step_id=a40b8647-f108-43ac-ae3c-66040fa71251",
    action_label="Provide input",
    detail_body="Execution paused until required input is submitted.",
    key_details=[
        KeyDetail(label="Step", value="GTM Playbook & Launch Plan"),
        KeyDetail(label="Required input", value="Approval and final constraints"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="a40b8647-f108-43ac-ae3c-66040fa71251",
    entity_type="step",
    tags=["step", "input", "required"],
)
```

---

### task_assigned

```python
Notification(
    title="Task assigned",
    description="You have been assigned a task in Q1 GTM Strategy.",
    priority=Priority.HIGH,
    type="task_assigned",
    source_product=SourceProduct.CANVAS,
    org_id="org-001",
    org_name="Acme Org",
    recipient_user_id="user-042",
    action_url="/canvas/playground?project_id=5b4e1e55-e1d3-4a6a-8680-ac5dc63dd033&journey_id=2343db9f-6c3c-48e8-8d7c-914b64882a0c&step_id=a40b8647-f108-43ac-ae3c-66040fa71251&task_id=task-1234",
    action_label="Open task",
    detail_body="A new task is pending your review.",
    key_details=[
        KeyDetail(label="Task", value="Review launch plan"),
        KeyDetail(label="Due date", value="2026-04-20"),
    ],
    actor_name="Sarah Chen",
    actor_id="user-017",
    entity_id="task-1234",
    entity_type="task",
    tags=["task", "assigned"],
)
```
