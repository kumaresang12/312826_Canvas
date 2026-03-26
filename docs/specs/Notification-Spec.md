<!--
Copyright © 2025 Accenture. All rights reserved.
Author: chitresh.goyal
Description: Canvas in-app notifications — inbox, delivery, taxonomy, relationship to audit and worklist.
-->

# Canvas In-App Notifications — Specification

This document defines **product-facing notifications** in Canvas: persisted or
ephemeral alerts for the signed-in user (header bell / notification center,
badges, optional toasts). Coverage includes **projects**, **journeys** (draft,
**steps**, **phases**), **task assignment** and worklist-related events, **chat
sessions**, **execution**, sharing, exports, and **system** messages—see §5. It
complements the immutable
[Canvas audit log](./Project-Sessions-Audit-Log-Spec.md) and task surfaces such
as the [Worklist](./Worklist-Spec.md).

**JIRA:** TBD (link when epic/story is filed).

---

## 1. Relationship to other platform concepts

|                    | **Notifications (this spec)**        | **Audit log** ([Project-Sessions-Audit-Log-Spec](./Project-Sessions-Audit-Log-Spec.md)) |
| ------------------ | -------------------------------------- | ------------------------------------------------------------------------------------- |
| **Goal**           | Inform the user; drive next action     | Compliance: who / what / when                                                         |
| **Payload**        | **Rich** (titles, copy, deep links)    | **Metadata only** (ids, types, optional field names)                                  |
| **Mutability**     | Read/unread state; may be deleted TTL  | Append-only                                                                           |
| **Primary UX**     | Bell, inbox, badge, optional toast     | Admin / export / investigations                                                       |

**Worklist:** Assignments and “tasks requiring action” remain the **Worklist**
API and UI. Notifications may **point to** a task or step (deep link) but do
not replace the Worklist as the canonical list of assigned work.

---

## 2. Goals and non-goals

### 2.1 Goals

- Show **timely, relevant** events to `user_id` within `tenant_id`, across
  **Canvas domains**: projects, journeys (including **steps** and **phases**),
  **task assignment** and worklist-related events, **chat sessions**, execution,
  sharing, exports, and system messages—as product rules define.
- Support an **in-app inbox** (list + unread count) and **mark as read**.
- Carry enough **context** for one-click navigation (e.g. project, journey,
  step, chat session) without exposing sensitive content against policy.

### 2.2 Non-goals

- Replacing **audit** storage or queries.
- **Email / SMS / push** to mobile OS (optional; see §7).
- **Guaranteed delivery** at-least-once to offline clients (product may use
  polling + persistence instead).

---

## 3. Endpoints (Canvas BFF / backend)

All endpoints require `Authorization: Bearer <token>`; `tenant_id` and
`user_id` are derived from the token. Notifications are **scoped to the current
user**; cross-user access is forbidden.

| Method   | Path                            | Description |
| -------- | ------------------------------- | ----------- |
| **GET**  | `/v1/notifications`             | List notifications for the current user (see §4). |
| **GET**  | `/v1/notifications/unread-count`| Return `{ "count": <number> }` for header badge. |
| **PATCH**| `/v1/notifications/{id}`        | Update notification (e.g. mark read). |
| **POST** | `/v1/notifications:mark-all-read` | Mark all as read for the current user (optional). |

**TBD:** Exact base path if a shared platform notification service fronts
Canvas (proxy vs native routes).

---

## 4. Request / response shapes

### 4.1 GET `/v1/notifications`

**Query parameters (illustrative)**

| Parameter      | Type   | Required | Description |
| -------------- | ------ | -------- | ----------- |
| `unread_only`  | bool   | No       | If `true`, only unread. |
| `cursor`       | string | No       | Opaque pagination cursor. |
| `limit`        | int    | No       | Page size (cap enforced server-side). |

**200 OK** body:

```json
{
  "notifications": [
    {
      "notification_id": "550e8400-e29b-41d4-a716-446655440000",
      "type": "task.assigned",
      "severity": "info",
      "title": "New task assigned",
      "body": "You were assigned “Review draft” in Technology Reinvention.",
      "created_at": "2025-03-22T14:00:00Z",
      "read_at": null,
      "action": {
        "kind": "navigate",
        "label": "Open task",
        "target": {
          "project_id": "770e8400-e29b-41d4-a716-446655440002",
          "journey_id": "880e8400-e29b-41d4-a716-446655440003",
          "step_id": "660e8400-e29b-41d4-a716-446655440001",
          "task_id": "550e8400-e29b-41d4-a716-446655440099"
        }
      },
      "metadata": {}
    }
  ],
  "next_cursor": null
}
```

| Field                         | Description |
| ----------------------------- | ----------- |
| `notification_id`             | Stable id for PATCH and deduplication. |
| `type`                        | Machine-readable category (see §5). |
| `severity`                    | e.g. `info`, `warning`, `critical` — UI styling. |
| `title` / `body`              | User-visible strings (localization TBD). |
| `read_at`                     | `null` if unread. |
| `action`                      | Optional; drives primary CTA (navigate to project, journey, step, task, chat session—see §5.4). |
| `metadata`                    | Opaque extension point (ids, correlation); avoid PII unless allowed. |

### 4.2 GET `/v1/notifications/unread-count`

```json
{ "count": 3 }
```

### 4.3 PATCH `/v1/notifications/{id}`

**Body**

```json
{
  "read": true
}
```

**200 OK** — Returns updated notification or empty body; **404** if not found
or not owned by user.

### 4.4 POST `/v1/notifications:mark-all-read`

**200 OK** — All notifications for the user marked read (or idempotent no-op).

### 4.5 Errors

- **401** — Missing or invalid token.
- **403** — Wrong tenant or not allowed.
- **404** — Unknown `notification_id`.
- **500** — Server error.

---

## 5. Notification types (taxonomy)

### 5.1 Scope — all Canvas notification domains

Notifications are **not** limited to tasks or the worklist. This spec covers
**every** category of user-facing alert the product may emit, including:

| Domain | Examples of what may generate a notification |
| ------ | -------------------------------------------- |
| **Project** | Created, updated, renamed, archived; metadata or membership changes relevant to collaborators. |
| **Journey & draft** | Draft saved; journey created/updated; version published. |
| **Step & phase** | Step added, updated, or removed; phase added or changed—when other users or assignees should be informed. |
| **Task & assignment** | Task assigned or unassigned; status changed; due soon / overdue; complements [Worklist](./Worklist-Spec.md). |
| **Chat session** | Session created or updated; linked to a project/journey; session renamed; product-defined alerts about session activity. |
| **Execution** | Run started, completed, failed, or cancelled when Canvas surfaces it to the user. |
| **Sharing & access** | Project shared, invite accepted, access revoked, permission or role changed. |
| **Export** | Export completed and ready to download. |
| **System** | Maintenance windows, mandatory policy, or platform messages. |

**Recipients** (assignee only, all project members, session participants, etc.)
are **product decisions** per `type`. The same backend event may produce **no**
notification, one notification, or multiple (different users).

### 5.2 Naming convention

Use **dot-separated** `type` strings, aligned where practical with audit
`event_type` values in
[Project-Sessions-Audit-Log-Spec §3](./Project-Sessions-Audit-Log-Spec.md#3-event-types-full-taxonomy)
(e.g. `project.updated`, `journey_step.added`, `task.assigned`,
`session.updated`, `execution.failed`) so implementations can correlate audit,
worklist, and notifications. New notification-only types should follow the same
pattern (`domain.action`).

### 5.3 Taxonomy by domain (reference)

Version this list as product adds or consolidates events. **Not** every row is
required to ship on day one; product chooses which `type` values are active.

**Project**

| Example `type` | When (illustrative) |
| -------------- | ------------------- |
| `project.created` | User is notified as collaborator or owner when a project they care about is created (TBD). |
| `project.updated` | Material project change (TBD: which fields trigger). |
| `project.deleted` | Project removed or archived—relevant users informed. |
| `project.shared` | User gains access via share or invite. |
| `project.share_revoked` | User loses access. |
| `project.permission_changed` | User’s role or permissions on the project changed. |

**Journey, draft, step, phase**

| Example `type` | When (illustrative) |
| -------------- | ------------------- |
| `journey.created` / `journey.updated` | Journey lifecycle—notify when others’ changes matter to the recipient. |
| `journey_draft.saved` | Draft saved (optional notify collaborators on meaningful saves—product TBD). |
| `journey_step.added` / `journey_step.updated` / `journey_step.removed` | Step structure changes affecting reviewers or assignees. |
| `journey_phase.added` / `journey_phase.updated` | Phase structure changes. |
| `journey.version.published` | Published journey version—notify stakeholders. |

**Task & worklist**

| Example `type` | When (illustrative) |
| -------------- | ------------------- |
| `task.assigned` | User is assignee (primary worklist driver). |
| `task.unassigned` | Assignment removed. |
| `task.status_changed` | Status change relevant to the user (e.g. blocked, completed). |
| `task.due_soon` / `task.overdue` | Reminders—if product enables them. |

**Chat session**

| Example `type` | When (illustrative) |
| -------------- | ------------------- |
| `session.created` | User is a participant or owner; session created in a context they follow. |
| `session.updated` | Title, linked project/journey, or other attributes changed—when product notifies. |
| `session.message` | **TBD:** only if product surfaces “mention” or high-priority message alerts as notifications (may stay in-session only). |

**Execution**

| Example `type` | When (illustrative) |
| -------------- | ------------------- |
| `execution.started` / `execution.completed` / `execution.failed` / `execution.cancelled` | User started or is watching the run; failure/cancel may use higher `severity`. |

**Export & system**

| Example `type` | When (illustrative) |
| -------------- | ------------------- |
| `export.ready` | Artifact ready; deep link to download flow. |
| `system.maintenance` | Scheduled downtime or broadcast notice. |

### 5.4 `action.target` (deep link) — optional fields

Populate **only** fields relevant to the `type`. All ids are scoped by
`tenant_id` and access control when resolving.

| Field | Use |
| ----- | --- |
| `project_id` | Project context. |
| `journey_id` | Journey / workflow context. |
| `step_id` | Step in the flow. |
| `phase_id` | Phase—if modelled separately in routes (TBD). |
| `task_id` | Worklist / assignment task. |
| `chat_session_id` | Open the right chat session. |
| `execution_id` | Execution / run detail. |
| `export_id` | Export job / download. |

### 5.5 Relationship to audit and worklist

- The same business event may emit **both** an audit record ([metadata only](./Project-Sessions-Audit-Log-Spec.md)) and a **notification** (rich copy)—or only one. Product rules decide.
- **Worklist** remains the canonical **list of assigned tasks**; `task.*`
  notifications **alert** users and deep-link; they do not replace `GET /v1/worklist/tasks`.

---

## 6. Real-time delivery

**Options (TBD):** Server-Sent Events (SSE), WebSocket, or polling-only with
short intervals.

**Minimum contract:** Client can refresh `GET /v1/notifications/unread-count`
and `GET /v1/notifications` after user action or on interval. Real-time channel
should push **lightweight events** (e.g. `{ "type": "notification.created", "notification_id": "..." }`) so the client can refetch details if needed.

---

## 7. Channels beyond in-app (later)

| Channel | Notes |
| ------- | ----- |
| In-app inbox + badge | Primary surface. |
| Email   | Optional; tenant policy; templates; unsubscribe. |
| Mobile push | Optional; not assumed for Canvas Web unless product adds it. |

---

## 8. Security and compliance

- **Tenant isolation:** Notifications are stored and queried with `tenant_id`
  enforcement.
- **No cross-user reads:** IDs in URLs must resolve only for the owner.
- **Content:** `title` / `body` must follow redaction rules consistent with
  [Canvas Backend PRD](../requirements/functional/prd.md) (no raw document
  secrets in logs; same discipline for notification text where applicable).
- **Retention:** TTL and archival **TBD** per org policy; typically shorter than
  audit retention (see audit spec).

---

## 9. Frontend alignment (Canvas Web)

- **Header:** Bell icon opens panel or navigates to full inbox; badge uses
  `unread-count` (or derived from list).
- **Toast:** Optional ephemeral toasts for high-priority `severity` (product
  decision); inbox remains source of truth.
- **Deep link — project / journey / task:** `action.target` should match
  navigation contracts used by
  [Worklist “act on task”](./Worklist-Spec.md#8-navigation-context-act-on-task--riai-2420)
  where applicable (`project_id`, `journey_id`, `step_id`, `task_id`).
- **Deep link — chat session:** When `chat_session_id` is present, open or focus
  the corresponding chat (exact route/query TBD).

---

## 10. Open questions / TBD

1. **Ownership:** Canvas-native store vs shared platform notification service.
2. **Pagination:** Cursor vs offset; default `limit`.
3. **Idempotency:** Same logical event should not spam duplicate rows (dedupe
   keys).
4. **Localization:** Who generates strings (backend vs i18n keys on client).
5. **Real-time transport:** SSE vs WebSocket vs poll-only.
6. **Relationship to LLM stream “system” events:** Keep separate from product
   notifications unless product explicitly merges them.

---

## 11. Implementation checklist

1. Persisted model: `notification_id`, `tenant_id`, `user_id`, `type`, payload
   fields, `read_at`, `created_at`.
2. Emit notifications from **all relevant domains** (project, journey/step/phase,
   task, chat session, execution, share, export, system) per product matrix
   (aligned with §5).
3. Implement GET list, unread count, PATCH read, optional mark-all-read.
4. Wire header bell + inbox UI; badge from unread count.
5. Real-time push channel + subscription auth when product requires it.
6. Document JIRA links and any platform shared contracts when chosen.
