# Unified Notification Service Architecture

## 1. Purpose

This document defines a production-ready backend architecture for a unified notification system that supports Canvas and other platform products (Integration Hub, Enterprise Memory, Tools, Connectors). It consolidates requirements from product stories and technical inputs into one implementation direction.

## 2. Executive Summary

The recommended approach is an event-driven architecture using Kafka as the transport backbone, a shared Notification Service for persistence and APIs, and WebSocket fanout for near real-time user updates.

This solution is designed to:

1. Meet immediate Canvas needs: bell badge, feed, read/unread, filtering, sorting, deep linking.
2. Support multi-product onboarding without each team building custom notification pipelines.
3. Provide reliable delivery with idempotent processing and replay capability.
4. Scale to high throughput while maintaining tenant isolation and security.

## 3. Scope

1. In-app notifications for authenticated users.
2. Notification generation from multiple producer services.
3. Read and unread lifecycle management.
4. Real-time update delivery to UI.
5. Search, filter, sort, and pagination APIs.
6. Deep-link context payload for task and workflow navigation.


## 4. High-Level Architecture Diagram

### 4.1 Simple end-to-end flow

1. Business systems create important events.
2. A shared notification library formats the event in a standard structure.
3. Kafka receives the event and safely queues it.
4. The Notification Service reads the event, removes duplicates, and applies rules.
5. The service saves notifications in the database.
6. The service updates unread counts in cache for fast bell updates.
7. The Canvas UI receives updates through API calls and real-time push.
8. Users see the bell badge, notification list, and detailed notification view.

### 4.2 Visual architecture map (plain text)

Producer products (Canvas, Integration Hub, Enterprise Memory, Tools, Connectors)
-> Shared Notification Library
-> Kafka (event queue)
-> Notification Service (process, dedupe, route)
-> PostgreSQL (notification records and read state)
-> Redis (unread count cache and real-time fanout)
-> Canvas Web UI (bell, panel, detail view)

### 4.3 What each block does

| Block | Purpose in simple words |
|---|---|
| Producer products | Send business events that may become notifications |
| Shared notification library | Makes sure every event follows the same format |
| Kafka | Acts like a reliable event pipeline so no updates are lost during spikes |
| Notification Service | Decides who should receive the notification and stores it |
| PostgreSQL | Keeps the notification history and read or unread state |
| Redis | Speeds up unread badge counts and real-time delivery |
| Canvas UI | Shows notification bell, feed, filters, and detail view to users |


## 5. Component Responsibilities

### 5.1 Producer SDK

1. Validates payloads against schema before publishing.
2. Adds mandatory headers: tenant_id, source_product, schema_version, idempotency_key, trace_id.
3. Retries transient publish failures with exponential backoff.

### 5.2 Kafka

1. Decouples producers from consumers.
2. Provides durable buffering and replay.
3. Enables multiple consumers (notification service, analytics, digests) without producer changes.

### 5.3 Notification Service

1. Consumes Kafka events and applies business rules.
2. Performs idempotent upsert to prevent duplicates.
3. Persists notifications and read state.
4. Exposes read/write APIs for feed and interaction.
5. Pushes real-time updates over WebSocket.

### 5.4 PostgreSQL

1. Source of truth for notification records.
2. Stores read/unread state and audit-friendly timestamps.
3. Supports indexed search and filtering.

### 5.5 Redis

1. Caches unread counts for low-latency bell updates.
2. Enables pub/sub fanout across multiple WebSocket instances.

## 6. Canonical Data Model

### 6.1 Core fields

| Field | Type | Required | Notes |
|---|---|---|---|
| notification_id | UUID | Yes | Primary identifier for updates |
| tenant_id | string | Yes | Isolation boundary |
| recipient_user_id | string | Yes | Target user |
| source_product | enum | Yes | canvas, integration_hub, enterprise_memory, tools, connectors |
| type | string | Yes | Dot notation recommended, e.g. task.assigned |
| priority | enum | Yes | high, medium, low |
| severity | enum | No | info, warning, critical |
| title | string | Yes | Feed title |
| description | string | Yes | Feed summary |
| created_at | timestamptz | Yes | Notification creation time |
| read | boolean | Yes | Default false |
| read_at | timestamptz | No | Null if unread |
| idempotency_key | string | Yes | Deduplication guarantee |
| schema_version | string | Yes | Backward compatibility control |

### 6.2 Action target (deep link context)

Populate only fields relevant to the notification type. All IDs are scoped by tenant and validated by access control during resolution.

| Field | Type | Required | Purpose |
|---|---|---|---|
| action_label | string | No | CTA text |
| action_url | string | No | Route URL |
| project_id | string | No | Project context |
| journey_id | string | No | Journey context |
| step_id | string | No | Step context |
| phase_id | string | No | Phase context |
| task_id | string | No | Task context |
| chat_session_id | string | No | Chat context |
| execution_id | string | No | Execution context |
| export_id | string | No | Export context |

### 6.3 Detail view fields

| Field | Type | Required | Purpose |
|---|---|---|---|
| detail_body | markdown string | No | Expanded content |
| key_details | array[label, value] | No | Structured details |
| notes | string | No | Additional context |
| attachments | array | No | Download metadata |

### 6.4 Supported event types

| Event | Canonical type | Level | Trigger |
|---|---|---|---|
| Task Assigned | task.assigned | Step | Task is created and assigned to a user |
| Step Requires Input (HITL) | step.input_required | Step | Step enters waiting-for-input state (Human-In-The-Loop) |
| Step Failure | step.failed | Step | Step execution fails |
| Step Moved to Hold | step.hold | Step | Step is paused manually |
| Step Resumed from Hold | step.resumed | Step | Step resumes execution from hold |
| Journey Blocked | journey.blocked | Journey | Workflow cannot proceed because of dependency or failure |
| Journey Completed | journey.completed | Journey | All steps in the workflow are completed |

Notes:

1. These are the minimum supported event types for the first implementation phase.
2. Recipient mapping and dedupe rules are applied in Notification Service business rules.
3. Additional product-level events can be added later without breaking this baseline set.

### 6.5 Taxonomy by domain (future use cases)

Version this list as product adds or consolidates events. Not every row is required to ship on day one.

#### Project

| Example type | When (illustrative) |
|---|---|
| project.created | User is notified as collaborator or owner when a project they care about is created (TBD). |
| project.updated | Material project change (TBD: which fields trigger). |
| project.deleted | Project removed or archived and relevant users are informed. |
| project.shared | User gains access via share or invite. |
| project.share_revoked | User loses access. |
| project.permission_changed | User role or permissions on the project changed. |

#### Journey, draft, step, phase

| Example type | When (illustrative) |
|---|---|
| journey.created / journey.updated | Journey lifecycle changes when others' updates matter to the recipient. |
| journey_draft.saved | Draft saved; optional collaborator notifications on meaningful saves (TBD). |
| journey_step.added / journey_step.updated / journey_step.removed | Step structure changes affecting reviewers or assignees. |
| journey_phase.added / journey_phase.updated | Phase structure changes. |
| journey.version.published | Published journey version notifies stakeholders. |

#### Task and worklist

| Example type | When (illustrative) |
|---|---|
| task.assigned | User is assignee (primary worklist driver). |
| task.unassigned | Assignment removed. |
| task.status_changed | Status change relevant to the user (for example blocked or completed). |
| task.due_soon / task.overdue | Reminder notifications when enabled by product policy. |

#### Chat session

| Example type | When (illustrative) |
|---|---|
| session.created | User is participant or owner and session is created in followed context. |
| session.updated | Title, linked project or journey, or other attributes changed. |
| session.message | Optional mention or high-priority message alerts (TBD by product). |

#### Execution

| Example type | When (illustrative) |
|---|---|
| execution.started / execution.completed / execution.failed / execution.cancelled | User started or is watching the run; failure or cancel may use higher severity. |

#### Export and system

| Example type | When (illustrative) |
|---|---|
| export.ready | Artifact is ready and can include a deep link to download flow. |
| system.maintenance | Scheduled downtime or broadcast operational notice. |

## 7. API Contract

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/v1/notifications | List with filters, sort, pagination |
| GET | /api/v1/notifications/{id} | Full detail payload |
| PATCH | /api/v1/notifications/{id}/read | Mark as read |
| PATCH | /api/v1/notifications/{id}/unread | Mark as unread |
| POST | /api/v1/notifications/mark-all-read | Bulk read update |
| GET | /api/v1/notifications/unread-count | Bell badge count |
| DELETE | /api/v1/notifications/{id} | Soft delete/archive |
| WS | /ws/v1/notifications | Real-time delivery channel |

### 7.1 Sample request: list notifications

```http
GET /api/v1/notifications?cursor=eyJjcmVhdGVkX2F0IjoiMjAyNi0wNC0xMFQwODowMDowMFoiLCJpZCI6IjQyIn0&page_size=20&sort=newest&status=unread&type=task.assigned&org_id=org-001&search=review HTTP/1.1
Authorization: Bearer <token>
```

### 7.2 Sample response: list notifications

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
			"severity": "info",
			"title": "Task assigned: Review API Integration",
			"description": "You have been assigned a review task in Bluewave rollout.",
			"org_id": "org-001",
			"org_name": "Acme Org",
			"created_at": "2026-04-10T08:02:11Z",
			"read": false,
			"read_at": null,
			"action": {
				"action_label": "Open task",
				"action_url": "/canvas/playground?project_id=proj-1001&journey_id=jour-88&step_id=step-11&task_id=task-1234",
				"project_id": "proj-1001",
				"journey_id": "jour-88",
				"step_id": "step-11",
				"task_id": "task-1234"
			},
			"tags": ["task", "review", "canvas"]
		}
	],
	"page": {
		"next_cursor": "eyJjcmVhdGVkX2F0IjoiMjAyNi0wNC0xMFQwNzowMDo1MVoiLCJpZCI6IjQxIn0",
		"page_size": 20,
		"has_more": true
	},
	"meta": {
		"sort": "newest",
		"filters": {
			"status": "unread",
			"type": "task.assigned",
			"org_id": "org-001",
			"search": "review"
		}
	}
}
```

### 7.3 Sample request and response: get notification detail

```http
GET /api/v1/notifications/b2d8c9f4-6fe3-44f6-8fd0-518f6f99244e HTTP/1.1
Authorization: Bearer <token>
```

```json
{
	"notification_id": "b2d8c9f4-6fe3-44f6-8fd0-518f6f99244e",
	"tenant_id": "tenant-001",
	"recipient_user_id": "user-042",
	"source_product": "canvas",
	"type": "task.assigned",
	"priority": "high",
	"severity": "info",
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
		"action_url": "/canvas/playground?project_id=proj-1001&journey_id=jour-88&step_id=step-11&task_id=task-1234",
		"project_id": "proj-1001",
		"journey_id": "jour-88",
		"step_id": "step-11",
		"task_id": "task-1234"
	},
	"org_id": "org-001",
	"org_name": "Acme Org",
	"created_at": "2026-04-10T08:02:11Z",
	"read": false,
	"read_at": null
}
```

### 7.4 Sample request and response: mark as read

```http
PATCH /api/v1/notifications/b2d8c9f4-6fe3-44f6-8fd0-518f6f99244e/read HTTP/1.1
Authorization: Bearer <token>
Content-Type: application/json

{
	"read": true
}
```

```json
{
	"notification_id": "b2d8c9f4-6fe3-44f6-8fd0-518f6f99244e",
	"read": true,
	"read_at": "2026-04-10T08:12:04Z"
}
```

### 7.5 Sample response: mark all read

```http
POST /api/v1/notifications/mark-all-read HTTP/1.1
Authorization: Bearer <token>
```

```json
{
	"updated_count": 14,
	"read_at": "2026-04-10T08:13:25Z"
}
```

### 7.6 Sample response: unread count

```http
GET /api/v1/notifications/unread-count HTTP/1.1
Authorization: Bearer <token>
```

```json
{
	"count": 3
}
```

### 7.7 Sample WebSocket events

```json
{
	"event": "new_notification",
	"data": {
		"notification_id": "b2d8c9f4-6fe3-44f6-8fd0-518f6f99244e",
		"type": "task.assigned",
		"title": "Task assigned: Review API Integration",
		"priority": "high",
		"created_at": "2026-04-10T08:02:11Z",
		"read": false
	}
}
```

```json
{
	"event": "unread_count_changed",
	"data": {
		"count": 3,
		"updated_at": "2026-04-10T08:12:04Z"
	}
}
```

## 8. Kafka Topic and Processing Strategy

### 8.1 Topics

1. notifications (primary stream)
2. notifications-dlq (failed events)

### 8.2 Partitioning recommendation

Use a composite partition key strategy based on tenant_id plus recipient_user_id hash.

Why this is preferred:

1. Preserves ordering for a user-specific stream.
2. Reduces partition hotspots for large tenants.
3. Supports horizontal consumer scaling.

### 8.3 Delivery guarantees

1. At-least-once transport from Kafka.
2. Exactly-once effect at storage via idempotency key unique constraint.
3. Commit offsets only after successful database write.

### 8.4 Kafka event sample: notification created

```json
{
	"event_name": "notification.created",
	"schema_version": "1.0",
	"event_id": "79a8ad36-1266-4f95-bf34-c1f4ec84db6d",
	"trace_id": "2f6e5d87a2f1490e",
	"occurred_at": "2026-04-10T08:02:11Z",
	"source_product": "canvas",
	"tenant_id": "tenant-001",
	"idempotency_key": "tenant-001:user-042:task.assigned:task-1234:assigned:20260410T0802",
	"recipient_user_id": "user-042",
	"payload": {
		"notification_id": "b2d8c9f4-6fe3-44f6-8fd0-518f6f99244e",
		"type": "task.assigned",
		"priority": "high",
		"severity": "info",
		"title": "Task assigned: Review API Integration",
		"description": "You have been assigned a review task in Bluewave rollout.",
		"org_id": "org-001",
		"org_name": "Acme Org",
		"entity_id": "task-1234",
		"entity_type": "task",
		"action": {
			"action_label": "Open task",
			"project_id": "proj-1001",
			"journey_id": "jour-88",
			"step_id": "step-11",
			"task_id": "task-1234"
		},
		"tags": ["task", "review"]
	}
}
```

### 8.5 Kafka event sample: grouped step failure

```json
{
	"event_name": "notification.grouped",
	"schema_version": "1.0",
	"event_id": "133df73a-c6c1-4679-a886-17805c4544f0",
	"trace_id": "b91827364555",
	"occurred_at": "2026-04-10T08:07:02Z",
	"source_product": "canvas",
	"tenant_id": "tenant-001",
	"idempotency_key": "tenant-001:user-042:step.failed:step-11:5m-window",
	"recipient_user_id": "user-042",
	"payload": {
		"notification_id": "9b57a25a-e77c-4ef1-b5cc-7a90daff84ca",
		"type": "step.failed",
		"priority": "high",
		"severity": "critical",
		"title": "Step failed multiple times",
		"description": "Step 11 failed 3 times in the last 5 minutes.",
		"entity_id": "step-11",
		"entity_type": "step",
		"grouping": {
			"window_seconds": 300,
			"count": 3,
			"first_seen_at": "2026-04-10T08:03:10Z",
			"last_seen_at": "2026-04-10T08:07:02Z"
		}
	}
}
```

### 8.6 Kafka event sample: DLQ envelope

```json
{
	"failed_at": "2026-04-10T08:07:05Z",
	"topic": "notifications",
	"partition": 4,
	"offset": 782233,
	"error_code": "SCHEMA_VALIDATION_FAILED",
	"error_message": "Missing required field: recipient_user_id",
	"retry_count": 5,
	"original_event": {
		"event_name": "notification.created",
		"event_id": "79a8ad36-1266-4f95-bf34-c1f4ec84db6d",
		"schema_version": "1.0",
		"source_product": "tools",
		"tenant_id": "tenant-001",
		"payload": {
			"type": "tool.execution.failed",
			"title": "Tool execution failed"
		}
	}
}
```

## 9. Dedupe and Grouping Rules

### 9.1 Dedupe

A notification must not be inserted if an existing record has the same idempotency_key for the same recipient and tenant.

Suggested key composition:

tenant_id + recipient_user_id + type + entity_id + transition_state + window_bucket

### 9.2 Grouping

For burst events like repeated step failures:

1. Apply a short grouping window (for example 2 to 5 minutes).
2. Update existing grouped row count and latest timestamp instead of inserting a new row.

### 9.3 Suppression

Ignore non-impacting transitions in configuration stages unless execution is affected.

## 10. Database Schema Guidance

### Primary tables

1. notifications
2. notification_key_details
3. notification_attachments

### 10.1 Table schema: notifications

```sql
CREATE TABLE notifications (
	notification_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
	tenant_id             VARCHAR(100) NOT NULL,
	recipient_user_id     VARCHAR(100) NOT NULL,
	source_product        VARCHAR(100) NOT NULL,
	type                  VARCHAR(120) NOT NULL,
	priority              VARCHAR(10) NOT NULL CHECK (priority IN ('high', 'medium', 'low')),
	severity              VARCHAR(10) CHECK (severity IN ('info', 'warning', 'critical')),
	title                 VARCHAR(500) NOT NULL,
	description           TEXT NOT NULL,
	detail_body           TEXT,
	notes                 TEXT,
	org_id                VARCHAR(100),
	org_name              VARCHAR(255),
	actor_id              VARCHAR(100),
	actor_name            VARCHAR(255),
	entity_id             VARCHAR(255),
	entity_type           VARCHAR(100),
	tags                  TEXT[],
	action_label          VARCHAR(120),
	action_url            TEXT,
	project_id            VARCHAR(100),
	journey_id            VARCHAR(100),
	step_id               VARCHAR(100),
	phase_id              VARCHAR(100),
	task_id               VARCHAR(100),
	chat_session_id       VARCHAR(100),
	execution_id          VARCHAR(100),
	export_id             VARCHAR(100),
	read                  BOOLEAN NOT NULL DEFAULT FALSE,
	read_at               TIMESTAMPTZ,
	idempotency_key       VARCHAR(255) NOT NULL,
	schema_version        VARCHAR(20) NOT NULL DEFAULT '1.0',
	created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	expires_at            TIMESTAMPTZ,
	deleted_at            TIMESTAMPTZ,

	CONSTRAINT uq_notifications_idempotency
		UNIQUE (tenant_id, recipient_user_id, idempotency_key)
);
```

| Field group | Purpose |
|---|---|
| tenant_id, recipient_user_id | Access control and ownership scope |
| type, priority, severity | Routing and UI behavior |
| title, description, detail_body, notes | Display content |
| action_* and context ids | Deep-link and context restoration |
| read, read_at | Read state lifecycle |
| idempotency_key | Duplicate prevention |
| created_at, updated_at, expires_at, deleted_at | Audit and retention lifecycle |

### 10.2 Table schema: notification_key_details

```sql
CREATE TABLE notification_key_details (
	id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
	notification_id       UUID NOT NULL REFERENCES notifications(notification_id) ON DELETE CASCADE,
	label                 VARCHAR(255) NOT NULL,
	value                 TEXT NOT NULL,
	sort_order            INT NOT NULL DEFAULT 0,
	created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

| Field | Purpose |
|---|---|
| notification_id | Links detail row to a notification |
| label, value | Key-value data for detail pane |
| sort_order | Controls display order in UI |

### 10.3 Table schema: notification_attachments

```sql
CREATE TABLE notification_attachments (
	id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
	notification_id       UUID NOT NULL REFERENCES notifications(notification_id) ON DELETE CASCADE,
	filename              VARCHAR(500) NOT NULL,
	url                   TEXT NOT NULL,
	size_bytes            BIGINT NOT NULL,
	mime_type             VARCHAR(120) NOT NULL,
	created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

| Field | Purpose |
|---|---|
| filename, url | Display name and download location |
| size_bytes, mime_type | Rendering and validation metadata |
| notification_id | Links attachment to parent notification |

### 10.4 Recommended indexes

```sql
CREATE INDEX idx_notifications_recipient_created
	ON notifications (recipient_user_id, created_at DESC);

CREATE INDEX idx_notifications_tenant_recipient_created
	ON notifications (tenant_id, recipient_user_id, created_at DESC);

CREATE INDEX idx_notifications_unread
	ON notifications (recipient_user_id, read)
	WHERE read = FALSE;

CREATE INDEX idx_notifications_type_created
	ON notifications (type, created_at DESC);

CREATE INDEX idx_notifications_org_created
	ON notifications (org_id, created_at DESC);

CREATE INDEX idx_notifications_search
	ON notifications
	USING GIN (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(org_name, '') || ' ' || coalesce(actor_name, '')));

CREATE INDEX idx_notifications_expires
	ON notifications (expires_at)
	WHERE expires_at IS NOT NULL;

CREATE INDEX idx_notification_key_details_parent
	ON notification_key_details (notification_id, sort_order);

CREATE INDEX idx_notification_attachments_parent
	ON notification_attachments (notification_id);
```

### Key indexes

1. recipient_user_id, created_at desc
2. recipient_user_id, read
3. tenant_id, recipient_user_id, created_at desc
4. full-text index on title, description, org_name, actor_name
5. expires_at partial index

## 11. Security and Compliance

1. Tenant isolation on every read and write path.
2. User ownership checks on notification id access.
3. JWT/OAuth2 authentication for REST and WebSocket.
4. Kafka SASL/SSL for transport security.
5. Redaction policy for sensitive content in title and description.
6. Soft delete plus retention policy for lifecycle compliance.

## 12. Non-Functional Targets

| Requirement | Target |
|---|---|
| Availability | 99.9% |
| End-to-end latency (publish to UI) | p95 < 2 seconds |
| Throughput | >= 10,000 notifications/sec aggregate |
| Feed API latency | p95 < 250 ms (page 1) |
| Unread count latency | p95 < 100 ms |
| Retention | 90 days default, configurable |

## 13. Open Queries with Trade-offs and Recommendation

### 13.1 Service ownership

Option A: Product-specific notification service

Advantages:

1. Faster local decisions.
2. Easier early execution for one team.

Disadvantages:

1. Duplicate infrastructure across products.
2. Inconsistent user experience and taxonomy.

Option B: Shared platform notification service

Advantages:

1. Reusable contracts and tooling.
2. Better governance, security, and observability.
3. Lower long-term maintenance cost.

Disadvantages:

1. Requires cross-team ownership model.
2. Higher initial coordination.

Recommendation: Shared platform service with Canvas-first rollout.

### 13.2 Pagination model

Option A: Offset pagination

Advantages:

1. Simpler implementation.

Disadvantages:

1. Performance degradation on deep pages.
2. Inconsistency under concurrent inserts.

Option B: Cursor pagination

Advantages:

1. Stable and scalable for large feeds.
2. Better UX with real-time inserts.

Disadvantages:

1. Slightly more complex API contract.

Recommendation: Cursor pagination.

### 13.3 Real-time transport

Option A: SSE

Advantages:

1. Simpler client model for one-way streams.

Disadvantages:

1. Less flexible for bi-directional patterns.

Option B: WebSocket

Advantages:

1. Bi-directional and extensible.
2. Better fit for future presence and sync use cases.

Disadvantages:

1. Requires robust connection lifecycle handling.

Recommendation: WebSocket primary, polling fallback.

### 13.4 Schema governance

Option A: JSON schema only

Advantages:

1. Fast onboarding.

Disadvantages:

1. Weaker compatibility enforcement at scale.

Option B: Avro plus Schema Registry

Advantages:

1. Strong compatibility controls and evolution safety.

Disadvantages:

1. More platform setup overhead.

Recommendation: Start with JSON schema and strict versioning, adopt Schema Registry by next hardening phase.

### 13.5 Attachment handling

Option A: Store binaries in database

Advantages:

1. Single storage system.

Disadvantages:

1. Database bloat and performance risk.

Option B: Object storage with signed URLs

Advantages:

1. Scalable and cost efficient.
2. Better CDN and download performance.

Disadvantages:

1. Additional storage lifecycle management.

Recommendation: Object storage + metadata in Postgres.

## 14. Why Kafka is the Right Choice

### Advantages

1. Decouples publishers and consumers.
2. Handles burst traffic with backpressure.
3. Supports replay and recovery.
4. Enables parallel consumers (analytics, digests) without core changes.
5. Proven model for high-scale event delivery.

### Disadvantages

1. Operational complexity compared with direct APIs.
2. Requires strict schema governance.
3. At-least-once can produce duplicates without idempotency controls.

### Mitigations

1. Managed Kafka and clear SRE ownership.
2. Idempotency keys and unique constraints from day one.
3. DLQ, replay tooling, and runbooks before production launch.
