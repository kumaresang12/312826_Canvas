# Notification API – Response structure for frontend

This document describes the response and request shapes the Notification Center expects so the backend can align its API.

## List notifications (paginated)

**Request (query or body):**

- `search` (optional): string – search in title/description
- `projectIds` (optional): string[] – filter by project IDs (only projects the user has access to)
- `types` (optional): NotificationType[] – filter by notification type
- `priorities` (optional): `"High"` | `"Medium"` | `"Low"`[]
- `status` (optional): `"read"` | `"unread"`
- `sortBy` (optional): e.g. `"newest_first"`, `"oldest_first"`, `"unread_first"`, `"read_first"`, `"alphabetical_az"`, `"alphabetical_za"`, `"priority_high_low"`, `"priority_low_high"`
- `pageSize` (optional): number, default 5 for “Load Older”
- `page` (optional): number, 1-based
- `cursor` (optional): string, alternative to `page` for cursor-based pagination

**Response:**

```ts
{
  "items": [
    {
      "id": "string",
      "type": "task_assigned" | "human_in_the_loop_review" | "step_failed_or_blocked" | "journey_blocked" | "project_on_hold" | "project_completed" | "project_cancelled" | "step_waiting_for_input" | "step_on_hold" | "step_resumed" | "phase_review_complete" | "resource_conflict" | "delivery_blocker" | "mention_or_collaboration",
      "title": "string",
      "description": "string",
      "createdAt": "ISO8601 or date string",
      "priority": "High" | "Medium" | "Low",
      "status": "read" | "unread",
      "relatedObject": {
        "kind": "project" | "journey" | "step" | "task",
        "id": "string",
        "name": "string",
        "projectName": "string (optional, e.g. 'Acme Org')"
      },
      "taskContext": {
        "projectId": "string",
        "projectName": "string (optional)",
        "journeyId": "string (optional)",
        "journeyName": "string (optional)",
        "stepId": "string (optional)",
        "stepName": "string (optional)",
        "taskId": "string (optional)",
        "taskStatus": "pending" | "in_progress" | "completed" | "reassigned" | "cancelled (optional)"
      } | undefined,
      "actor": "string (optional, e.g. 'Sarah Chen')",
      "projectId": "string",
      "icon": "string (optional). Icon key for UI: e.g. 'task' | 'people' | 'clock' | 'alert'. Frontend maps key to icon component."
    }
  ],
  "total": number,
  "pageSize": number,
  "nextCursor": "string | undefined",
  "nextPage": number | undefined
}
```

- Notifications must be **scoped to projects the user has access to**. If the user loses access to a project, those notifications must no longer be returned.
- `taskContext` is required for notifications that support “Go to Task”; the frontend navigates to the playground with `projectId`, `journeyId`, `stepId` and restores context there.

## Unread count

**Response:** number (total unread for the user, for the bell badge; show 99+ when > 99).

## Mark as read

- Single: `PATCH /notifications/:id` with `{ "status": "read" }` (or equivalent).
- All: e.g. `POST /notifications/mark-all-read`.

Frontend persists read state via these APIs; after logout, the backend should return the same read/unread state when the user logs back in.

## TypeScript types

Full TypeScript types are in `src/types/notifications.ts`: `Notification`, `NotificationsListResponse`, `NotificationsListParams`, etc.
