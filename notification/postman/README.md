# Notification Service API - Postman Collection

This folder contains a Postman collection for testing the unified notification service REST APIs.

## Files

- **Notification-Service-API.postman_collection.json** - Complete Postman collection with all endpoints

## Quick Start

### 1. Import the Collection

**Option A: Via Postman UI**
1. Open Postman
2. Click **Import** (top-left)
3. Select **File** tab
4. Browse to `Notification-Service-API.postman_collection.json`
5. Click **Import**

**Option B: Via Command Line**
```bash
# Using Postman CLI (postman command must be available)
postman collection import ./Notification-Service-API.postman_collection.json
```

### 2. Configure Environment

The collection uses variables that you can customize:

- **base_url** (default: `http://localhost:8001`) - Service endpoint
- **user_id** (default: `user-042`) - Demo user for testing
- **notification_id** - Sample ID from spec (update after fetching real notifications)

**To set variables in Postman:**
1. Click **Environment** (top-right)
2. Click **Edit** next to the current environment
3. Update values for `base_url`, `user_id`, etc.
4. Save

### 3. Start the Service

```bash
# From notification/service directory
export NOTIF_PORT="8001"
export NOTIF_DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5433/notifications"
export NOTIF_REDIS_URL="redis://localhost:6379/0"
export NOTIF_KAFKA_BROKERS='["localhost:29092"]'

uvicorn app.main:app --reload --host 0.0.0.0 --port 8001
```

Or use Docker Compose (see [../DEMO_NOTIFICATION_SERVICE.md](../DEMO_NOTIFICATION_SERVICE.md)).

## Endpoints Included

### Health & Status
- `GET /health` - Service health check
- `GET /` - Service info and version

### Notification List & Filtering
- `GET /api/v1/notifications` - List all notifications with pagination
- `GET /api/v1/notifications?status=unread` - Filter by status
- `GET /api/v1/notifications?type=task.assigned` - Filter by event type
- `GET /api/v1/notifications?priority=high` - Filter by priority
- `GET /api/v1/notifications?search=review` - Full-text search
- `GET /api/v1/notifications?org_id=org-001` - Filter by organization

### Notification Detail
- `GET /api/v1/notifications/{id}` - Get full notification details

### Read/Unread State
- `PATCH /api/v1/notifications/{id}/read` - Mark single as read
- `PATCH /api/v1/notifications/{id}/unread` - Mark single as unread
- `POST /api/v1/notifications/mark-all-read` - Bulk mark all as read

### Unread Count (Bell Badge)
- `GET /api/v1/notifications/unread-count` - Get unread count for badge

### Delete/Archive
- `DELETE /api/v1/notifications/{id}` - Soft-delete (archive) notification

## Query Parameters

### List Notifications

| Parameter | Type | Example | Description |
|-----------|------|---------|-------------|
| `page` | int | `1` | Page number (1-indexed) |
| `page_size` | int | `20` | Items per page (1-100) |
| `sort` | string | `newest` | Sort by newest or oldest |
| `status` | string | `unread` | Filter: unread, read |
| `type` | string | `task.assigned` | Filter by event type |
| `priority` | string | `high` | Filter: high, medium, low |
| `org_id` | string | `org-001` | Filter by organization/tenant |
| `search` | string | `review` | Full-text search term |
| `X-User-ID` | header | `user-042` | User identifier (required) |

## Example Workflows

### 1. Get Unread Count for Bell Badge
```
GET /api/v1/notifications/unread-count
Header: X-User-ID: user-042
```
Response: `{"count": 3}`

### 2. List Unread Notifications
```
GET /api/v1/notifications?status=unread&sort=newest&page_size=20
Header: X-User-ID: user-042
```

### 3. View Notification Detail
```
GET /api/v1/notifications/b2d8c9f4-6fe3-44f6-8fd0-518f6f99244e
```
Includes: title, description, action_url, key_details, attachments, read state

### 4. Mark as Read
```
PATCH /api/v1/notifications/b2d8c9f4-6fe3-44f6-8fd0-518f6f99244e/read
```

### 5. Bulk Mark All as Read
```
POST /api/v1/notifications/mark-all-read
Header: X-User-ID: user-042
```

## Event Types Supported

Phase-1 supported event types (from architecture spec):

| Canonical Type | Trigger |
|---|---|
| `task.assigned` | Task is created and assigned to a user |
| `step.input_required` | Step enters waiting-for-input (HITL) state |
| `step.failed` | Step execution fails |
| `step.hold` | Step is manually paused |
| `step.resumed` | Step resumes from hold |
| `journey.blocked` | Journey cannot proceed due to dependency or failure |
| `journey.completed` | All steps in workflow are completed |

## Demo Scenario

1. **Publish a notification** using [../library/](../library/) or backend script:
   ```bash
   python backend/scripts/trigger_notification.py
   ```

2. **Verify it was consumed:**
   ```
   GET /api/v1/notifications/unread-count
   ```

3. **View the notification:**
   - First, list to get ID: `GET /api/v1/notifications?status=unread`
   - Then view details: `GET /api/v1/notifications/{id}`

4. **Mark as read:**
   ```
   PATCH /api/v1/notifications/{id}/read
   ```

5. **Verify count decreased:**
   ```
   GET /api/v1/notifications/unread-count
   ```

## Response Examples

### List Notifications
```json
{
  "items": [
    {
      "notification_id": "b2d8c9f4-6fe3-44f6-8fd0-518f6f99244e",
      "tenant_id": "tenant-001",
      "recipient_user_id": "user-042",
      "source_product": "canvas",
      "type": "task.assigned",
      "priority": "high",
      "title": "Task assigned: Review API Integration",
      "description": "You have been assigned a review task in Bluewave rollout.",
      "org_id": "org-001",
      "org_name": "Acme Org",
      "created_at": "2026-04-10T08:02:11Z",
      "read": false,
      "read_at": null,
      "action": {
        "action_label": "Open task",
        "action_url": "/canvas/playground?project_id=proj-1001&journey_id=jour-88&step_id=step-11&task_id=task-1234"
      },
      "tags": ["task", "review", "canvas"]
    }
  ],
  "total": 14,
  "page": 1,
  "page_size": 20,
  "has_more": false
}
```

### Get Unread Count
```json
{
  "count": 3
}
```

### Notification Detail
```json
{
  "notification_id": "b2d8c9f4-6fe3-44f6-8fd0-518f6f99244e",
  "title": "Task assigned: Review API Integration",
  "description": "You have been assigned a review task in Bluewave rollout.",
  "detail_body": "Please review the latest API Integration output and approve or request changes.",
  "key_details": [
    {"label": "Task Owner", "value": "Sarah Chen"},
    {"label": "Due Date", "value": "2026-04-12"},
    {"label": "Impact", "value": "Blocks release gating"}
  ],
  "notes": "This task is part of the Q2 release cutover.",
  "attachments": [
    {
      "filename": "api-integration-summary.pdf",
      "url": "https://storage.example.com/obj/123",
      "size_bytes": 5557248,
      "mime_type": "application/pdf"
    }
  ],
  "action": {
    "action_label": "Open task",
    "action_url": "/canvas/playground?project_id=proj-1001&journey_id=jour-88&step_id=step-11&task_id=task-1234"
  },
  "org_id": "org-001",
  "org_name": "Acme Org",
  "read": false,
  "read_at": null,
  "created_at": "2026-04-10T08:02:11Z"
}
```

## Troubleshooting

### Connection Refused
- Ensure notification service is running on configured `base_url` (default: `http://localhost:8001`)
- Check service logs: `docker compose logs notification-service`

### 404 Notifications Not Found
- Ensure Kafka is running and notifications have been published
- Check that Kafka topic is correct: `notifications` (default)
- Verify notification consumer worker started (check logs)

### 401 Unauthorized
- Ensure `X-User-ID` header is included (required for list and mark-all-read endpoints)
- Update `user_id` variable in Postman environment

## References

- [Notification Service Architecture](../docs/specs/Unified-Notification-Service-Architecture.md)
- [Demo Runbook](../DEMO_NOTIFICATION_SERVICE.md)
- [Notification Library](../library/)
- [Backend Demo Script](../backend/scripts/trigger_notification.py)

## License

Copyright © Accenture
