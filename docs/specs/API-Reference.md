# Canvas Backend API Reference

This document describes the currently implemented backend API surface in
`backend/src/app`. It is based on the registered FastAPI routes and the current
request/response models, with emphasis on filters, pagination, request bodies,
and sample responses.

## 1. Base URL and auth

- Internal app routes are registered under `/v1`.
- In deployed environments, the app default `root_path` is
  `/riai/canvas-backend`, so the effective public prefix is typically
  `/riai/canvas-backend/v1`.
- Most `/v1` endpoints require `Authorization: Bearer <access-token>`.
- Selected admin endpoints require elevated roles:
  - Audit: `admin`, `manager`, or `riai-sec`
  - Keycloak users: `admin` or `manager`
- Public endpoints:
  - `/`
- Internal-only health endpoints:
  - `/health`
  - `/v1/health/*`
- Internal-only early-access endpoints:
  - `/v1/early-access/request`
  - `/v1/early-access/requests`

Example authenticated header:

```http
Authorization: Bearer eyJhbGciOi...
```

## 2. Pagination and filter conventions

Only two endpoint families implement pagination today:

| Endpoint | Pagination parameters | Defaults |
| --- | --- | --- |
| `GET /v1/worklist/tasks` | `limit`, `offset` | `limit=20`, `offset=0` |
| `GET /v1/audit/events` | `limit`, `offset` | `limit=50`, `offset=0` |

Implemented filter patterns:

| Endpoint | Implemented filters |
| --- | --- |
| `GET /v1/worklist/tasks` | `q`, `project_titles`, `clients`, `task_types`, `status`, `sort_by`, `sort_order` |
| `GET /v1/audit/events` | `event_type`, `resource_type`, `resource_id`, `user_id`, `project_id`, `journey_id`, `step_id`, `start_date`, `end_date` |
| `GET /v1/projects` | `project_type` |
| `GET /v1/projects/favorites` | `entity_type` |
| `GET /v1/chat-sessions/{chat_session_id}/summary` | `offset` |
| `GET /v1/chat-sessions/{chat_id}/conversation` | `offset` |

Multi-value filtering:

- `project_titles`, `clients`, and `task_types` on worklist accept repeated
  query params and comma-separated values.
- Example: `/v1/worklist/tasks?clients=Client+A&clients=Client+B`
- Example: `/v1/worklist/tasks?task_types=Review,Approve`

## 3. Endpoint inventory

### 3.1 Platform and health

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| `GET` | `/` | No | Root status endpoint |
| `GET` | `/health` | No | Basic liveness check; internal-only |
| `GET` | `/v1/health/` | No | Typed health response; internal-only |
| `GET` | `/v1/health/db` | No | Database connectivity; internal-only |
| `GET` | `/v1/health/ready` | No | Readiness probe; internal-only |

Sample response:

```json
{
  "status": "ok",
  "checked_at": "2026-04-06T09:30:00Z"
}
```

### 3.2 Users

| Method | Path | Filters | Body | Response |
| --- | --- | --- | --- | --- |
| `POST` | `/v1/users` | None | No JSON body. User is created or updated from JWT claims. | `UserResponse` |
| `GET` | `/v1/users` | None | None | `list[UserResponse]` |

Sample response:

```json
{
  "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
  "tenant_id": "riai-sec",
  "name": "Ajith Rajendran",
  "email": "ajith.b.rajendran@accenture.com",
  "preferred_username": "ajith.b.rajendran@accenture.com",
  "given_name": "Ajith",
  "family_name": "Rajendran",
  "roles": ["manager"],
  "email_verified": true,
  "region": "us-east-1",
  "created_at": "2026-04-06T09:30:00Z",
  "updated_at": "2026-04-06T09:30:00Z"
}
```

### 3.3 Chat sessions

| Method | Path | Filters / params | Body | Response |
| --- | --- | --- | --- | --- |
| `POST` | `/v1/chat-sessions` | None | `ChatSessionRequest` | `ChatSessionResponse` |
| `GET` | `/v1/chat-sessions` | None | None | `list[ChatSessionResponse]` |
| `GET` | `/v1/chat-sessions/archived` | None | None | `list[ChatSessionResponse]` |
| `GET` | `/v1/chat-sessions/archived/{chat_id}` | `chat_id` path param | None | `ChatSessionResponse` |
| `GET` | `/v1/chat-sessions/archived/{chat_id}/history` | `chat_id` path param | None | `ConversationHistoryResponse` |
| `GET` | `/v1/chat-sessions/{chat_id}` | `chat_id` path param | None | `ChatSessionResponse` |
| `PUT` | `/v1/chat-sessions/{chat_id}` | `chat_id` path param | `ChatSessionUpdateRequest` | `ChatSessionResponse` |
| `DELETE` | `/v1/chat-sessions/{chat_id}` | `chat_id` path param | None | `204 No Content` |
| `PUT` | `/v1/chat-sessions/rename/{chat_id}` | `chat_id` path param | `ChatSessionTitleUpdateRequest` | `ChatSessionResponse` |
| `GET` | `/v1/chat-sessions/{chat_id}/history` | `chat_id` path param | None | `ConversationHistoryResponse` |
| `GET` | `/v1/chat-sessions/{chat_id}/conversation` | `chat_id`, optional `offset` | None | `dict[str, Any]` |
| `GET` | `/v1/chat-sessions/{chat_session_id}/summary` | `chat_session_id`, optional `offset` | None | `dict[str, Any]` |
| `POST` | `/v1/chat-sessions/{chat_id}/stream` | `chat_id` path param | `ChatStreamRequest` | `text/event-stream` |
| `POST` | `/v1/chat-sessions/{chat_id}/custom` | `chat_id` path param | `ChatStreamRequest` | `{ "status": true, "detail": "..." }` |

#### Create chat session

Request body:

```json
{
  "project_id": "770e8400-e29b-41d4-a716-446655440002"
}
```

Sample response:

```json
{
  "chat_id": "550e8400-e29b-41d4-a716-446655440000",
  "project_id": "770e8400-e29b-41d4-a716-446655440002",
  "tenant_id": "riai-sec",
  "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
  "title": "Strategy planning",
  "status": "Active",
  "memory_id": null,
  "journey_ids": ["880e8400-e29b-41d4-a716-446655440003"],
  "journey_status": "DRAFT",
  "journey_step_statuses": [],
  "created_at": "2026-04-06T09:30:00Z",
  "last_activity_at": "2026-04-06T09:30:00Z"
}
```

#### Update chat session

Request body:

```json
{
  "project_id": "770e8400-e29b-41d4-a716-446655440002",
  "memory_id": "990e8400-e29b-41d4-a716-446655440009",
  "status": "Active"
}
```

#### Stream chat response

Request body:

```json
{
  "message": "Summarize the latest project context and next actions.",
  "share_project_context": true,
  "model": "gpt-4.1"
}
```

Sample SSE events:

```text
data: {"type":"chatMessage","content":"Here is the summary..."}

data: {"type":"workflowJson","content":"{\"steps\":[...] }"}
```

#### Conversation history sample response

```json
{
  "messages": [
    {
      "message_id": "11111111-1111-1111-1111-111111111111",
      "chat_id": "550e8400-e29b-41d4-a716-446655440000",
      "project_id": "770e8400-e29b-41d4-a716-446655440002",
      "tenant_id": "riai-sec",
      "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
      "role": "User",
      "content": "Create a journey draft for this project.",
      "type": "chat_message",
      "source": "canvas",
      "system_event": null,
      "model_used": null,
      "token_count": null,
      "minio_bucket_name": null,
      "document_path": null,
      "mcp-ui": null,
      "time_taken_ms": null,
      "created_at": "2026-04-06T09:31:00Z",
      "chain_of_thought": []
    }
  ]
}
```

#### List archived chat sessions

Request body: None

Sample response:

```json
[
  {
    "chat_id": "550e8400-e29b-41d4-a716-446655440000",
    "project_id": "770e8400-e29b-41d4-a716-446655440002",
    "tenant_id": "riai-sec",
    "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
    "title": "Strategy planning",
    "status": "Active",
    "memory_id": null,
    "journey_ids": ["880e8400-e29b-41d4-a716-446655440003"],
    "journey_status": "DRAFT",
    "journey_step_statuses": [],
    "created_at": "2026-04-06T09:30:00Z",
    "last_activity_at": "2026-04-06T09:30:00Z"
  }
]
```

#### Get archived chat session by ID

Request body: None

Sample response:

```json
{
  "chat_id": "550e8400-e29b-41d4-a716-446655440000",
  "project_id": "770e8400-e29b-41d4-a716-446655440002",
  "tenant_id": "riai-sec",
  "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
  "title": "Strategy planning",
  "status": "Active",
  "memory_id": null,
  "journey_ids": ["880e8400-e29b-41d4-a716-446655440003"],
  "journey_status": "DRAFT",
  "journey_step_statuses": [],
  "created_at": "2026-04-06T09:30:00Z",
  "last_activity_at": "2026-04-06T09:30:00Z"
}
```

#### Archived chat history sample response

Request body: None

```json
{
  "messages": [
    {
      "message_id": "11111111-1111-1111-1111-111111111111",
      "chat_id": "550e8400-e29b-41d4-a716-446655440000",
      "project_id": "770e8400-e29b-41d4-a716-446655440002",
      "tenant_id": "riai-sec",
      "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
      "role": "User",
      "content": "Create a journey draft for this project.",
      "type": "chat_message",
      "source": "canvas",
      "system_event": null,
      "model_used": null,
      "token_count": null,
      "minio_bucket_name": null,
      "document_path": null,
      "mcp-ui": null,
      "time_taken_ms": null,
      "created_at": "2026-04-06T09:31:00Z",
      "chain_of_thought": []
    }
  ]
}
```

### 3.4 Projects

| Method | Path | Filters / params | Body format | Response |
| --- | --- | --- | --- | --- |
| `POST` | `/v1/projects/create` | None | `multipart/form-data` | `ProjectCreateResponseLegacy` |
| `POST` | `/v1/projects` | None | `multipart/form-data` | `CreateProjectResponse` |
| `GET` | `/v1/projects` | `project_type` | None | `ProjectListByUserResponse` |
| `GET` | `/v1/projects/all` | None | None | `list[ProjectResponse]` |
| `GET` | `/v1/projects/{project_id}` | `project_id` path param | None | `ProjectEntityResponse` |
| `GET` | `/v1/projects/{project_id}/audit-events` | `project_id` path param | None | `ProjectAuditLogResponse` |
| `PUT` | `/v1/projects/{project_id}` | `project_id` path param | JSON | `ProjectResponse` |
| `DELETE` | `/v1/projects/{project_id}` | `project_id` path param | None | `204 No Content` |
| `GET` | `/v1/projects/clients` | None | None | `list[ProjectClientDropdownResponse]` |
| `GET` | `/v1/projects/industries` | None | None | `list[ProjectIndustryDropdownResponse]` |
| `GET` | `/v1/projects/type` | None | None | `list[str]` |
| `GET` | `/v1/projects/team-members` | None | None | `list[ProjectTeamMemberDropdownResponse]` |
| `GET` | `/v1/projects/models` | None | None | `list[ProjectModelDropdownResponse]` |
| `GET` | `/v1/projects/agent_selection_policies` | None | None | `list[ProjectAgentSelectionPolicyDropdownResponse]` |
| `GET` | `/v1/projects/roles` | None | None | `list[ProjectRoleDropdownResponse]` |
| `GET` | `/v1/projects/keycloak_users` | None | None | `list[ProjectUserDropdownResponse]` |

#### Create project

Content type: `multipart/form-data`

Form fields for `POST /v1/projects`:

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `project_name` | string | Yes | Project display name |
| `project_type` | string | Yes | Project type |
| `project_description` | string | No | Free-text description |
| `client` | string | No | Client name |
| `industry` | string | No | Comma-separated values or JSON array string |
| `project_start_date` | datetime | No | ISO datetime |
| `project_end_date` | datetime | No | ISO datetime |
| `team_members` | string | No | JSON array string |
| `models` | string | No | Comma-separated values or JSON array string |
| `agent_selection_policy` | string | No | Agent policy |
| `chat_session_id` | string | No | UUID |

Sample form value for `team_members`:

```json
[
  {
    "id": "current-user",
    "firstName": "Ajith",
    "lastName": "Rajendran",
    "role": "Manager"
  }
]
```

Sample response:

```json
{
  "project_id": "770e8400-e29b-41d4-a716-446655440002",
  "em_project_id": "em-74290",
  "chat_sessions": [
    {
      "chat_id": "550e8400-e29b-41d4-a716-446655440000",
      "title": "Project kickoff",
      "last_accessed": "2026-04-06T09:40:00Z"
    }
  ]
}
```

#### List projects for current user

Query parameters:

| Parameter | Type | Required | Notes |
| --- | --- | --- | --- |
| `project_type` | string | No | Filters project lists by type |

Sample response:

```json
{
  "created_by_me": [
    {
      "project_id": "770e8400-e29b-41d4-a716-446655440002",
      "tenant_id": "riai-sec",
      "chat_sessions": [],
      "journey_id": "880e8400-e29b-41d4-a716-446655440003",
      "project_name": "Technology Reinvention",
      "client": "Contoso",
      "industry": ["Technology"],
      "team_members": [
        {
          "id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
          "first_name": "Ajith",
          "last_name": "Rajendran",
          "role": "Manager"
        }
      ],
      "models": ["gpt-4.1"],
      "agent_selection_policy": "manual",
      "description": "Strategy workshop",
      "attachments": [],
      "classification": "internal",
      "context": null,
      "project_start_date": "2026-04-01T00:00:00Z",
      "project_end_date": "2026-05-01T00:00:00Z",
      "status": "active",
      "project_type": "delivery",
      "current_version": 1,
      "created_at": "2026-04-06T09:40:00Z",
      "updated_at": "2026-04-06T09:40:00Z",
      "deleted_at": null
    }
  ],
  "assigned_to_me": []
}
```

#### Get project by ID

Sample response:

```json
{
  "project_id": "770e8400-e29b-41d4-a716-446655440002",
  "tenant_id": "riai-sec",
  "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
  "created_by": "ajith.b.rajendran@accenture.com",
  "chat_session_id": null,
  "project_name": "Technology Reinvention",
  "status": "active",
  "project_type": "delivery",
  "client": "Contoso",
  "industry": ["Technology"],
  "team_members": [
    {
      "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
      "first_name": "Ajith",
      "last_name": "Rajendran",
      "role": "Manager"
    }
  ],
  "context": [],
  "chat_sessions": [],
  "models": ["gpt-4.1"],
  "agent_selection_policy": "manual",
  "attachments": [],
  "description": "Strategy workshop",
  "project_start_date": "2026-04-01T00:00:00Z",
  "project_end_date": "2026-05-01T00:00:00Z",
  "em_project_id": "em-74290",
  "ingestion_id": [],
  "classification": "internal",
  "current_version": 1,
  "created_at": "2026-04-06T09:40:00Z",
  "updated_at": "2026-04-06T09:40:00Z",
  "deleted_at": null
}
```

#### Get project activity log

Returns a grouped, read-only activity feed for one project.

Sample request:

```bash
curl --location --request GET 'https://<BASE_URL>/v1/projects/770e8400-e29b-41d4-a716-446655440002/audit-events' \
  --header 'Authorization: Bearer <access-token>' \
  --header 'Accept: application/json'
```

Sample response:

```json
{
  "project_id": "770e8400-e29b-41d4-a716-446655440002",
  "audit_events": {
    "general": [
      {
        "message": "Project created.",
        "timestamp": "2026-04-06T09:40:00Z",
        "username": "Ajith Rajendran"
      }
    ],
    "context": [
      {
        "message": "Context name set to Market scan.",
        "timestamp": "2026-04-06T10:10:00Z",
        "username": "Ajith Rajendran"
      }
    ],
    "policies": [
      {
        "message": "Agent selection policy updated to manual.",
        "timestamp": "2026-04-06T10:20:00Z",
        "username": "Ajith Rajendran"
      }
    ],
    "team-members": [
      {
        "message": "Diana Jackob added to the project.",
        "timestamp": "2026-04-06T10:25:00Z",
        "username": "Ajith Rajendran"
      }
    ]
  }
}
```

Response notes:

- Categories are fixed: `general`, `context`, `policies`, `team-members`.
- Each entry contains `message`, `timestamp`, and `username`.
- Entries are ordered most-recent first within each category.
- System-generated events may return empty `username`.

#### Update project

Request body:

```json
{
  "project_name": "Technology Reinvention - Phase 2",
  "client": "Contoso",
  "industry": ["Technology", "AI"],
  "team_members": [
    {
      "id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
      "first_name": "Ajith",
      "last_name": "Rajendran",
      "role": "Manager"
    }
  ],
  "models": ["gpt-4.1"],
  "agent_selection_policy": "manual",
  "description": "Updated scope",
  "attachments": [],
  "classification": "internal",
  "project_start_date": "2026-04-01T00:00:00Z",
  "project_end_date": "2026-06-01T00:00:00Z",
  "status": "active"
}
```

### 3.5 Project context

| Method | Path | Filters / params | Body format | Response |
| --- | --- | --- | --- | --- |
| `POST` | `/v1/projects/context` | None | `multipart/form-data` | `BatchContextCreateResponse` |
| `GET` | `/v1/projects/context/all` | None | None | `list[ProjectContextResponse]` |
| `GET` | `/v1/projects/{project_id}/context` | `project_id` path param | None | `list[ProjectContextResponse]` |
| `GET` | `/v1/projects/{project_id}/context/{context_id}` | `project_id`, `context_id` | None | `ProjectContextResponse` |
| `PUT` | `/v1/projects/context/edit/{context_id}` | `context_id` path param | `multipart/form-data` | `ProjectContextUpdateResponse` |

#### Create project contexts

Content type: `multipart/form-data`

Form fields:

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `project_id` | UUID string | Yes | Target project |
| `contexts` | JSON string | Yes | Array of context descriptors |
| `files` | file[] | No | Uploaded files referenced by zero-based index |

Sample `contexts` payload:

```json
[
  {
    "name": "Market scan",
    "desc": "Quarterly benchmark pack",
    "files": "0,1"
  },
  {
    "name": "Operating model",
    "desc": "Target state notes",
    "files": "2"
  }
]
```

Sample response:

```json
{
  "project_id": "770e8400-e29b-41d4-a716-446655440002",
  "ingestion_id": "ing-123456",
  "message": "Successfully created 2 contexts and uploaded 3 files"
}
```

#### Update project context

Content type: `multipart/form-data`

Form fields:

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `project_id` | UUID string | Yes | Parent project |
| `context_title` | string | No | Must not be blank when provided |
| `context_description` | string | No | Must not be blank when provided |
| `document_list` | JSON string | Yes | Existing and replacement document metadata |
| `files` | file[] | No | New or replacement uploads |

Sample response:

```json
{
  "message": "Project context updated successfully",
  "ingestion_id": "ing-654321",
  "document_ids": ["doc-1", "doc-2"]
}
```

### 3.6 Journeys

| Method | Path | Filters / params | Body | Response |
| --- | --- | --- | --- | --- |
| `POST` | `/v1/journeys/` | None | `JourneyCreateRequest` | `dict` |
| `GET` | `/v1/journeys/{journey_id}` | `journey_id` | None | `dict` |
| `GET` | `/v1/journeys/{journey_id}/draft` | `journey_id` | None | `dict` |
| `PUT` | `/v1/journeys/{journey_id}/draft` | `journey_id` | `JourneyUpdateDraftRequiredRequest` | `text/event-stream` |
| `POST` | `/v1/journeys/{journey_id}/versions` | `journey_id` | `JourneyVersionCreateRequest` or empty body | `JourneyVersionResponse` |
| `GET` | `/v1/journeys/{journey_id}/versions` | `journey_id` | None | `list[JourneyVersionResponse]` |
| `GET` | `/v1/journeys/{journey_id}/versions/{version_id}` | `journey_id`, `version_id` | None | `JourneyVersionResponse` |

#### Create journey

Request body:

```json
{
  "chat_id": "550e8400-e29b-41d4-a716-446655440000",
  "flow_json": {
    "workflow_title": "Operating model redesign",
    "phases": [
      {
        "phase_index": "1",
        "phase_title": "Discovery",
        "subphases": []
      }
    ]
  }
}
```

Sample response:

```json
{
  "journey_id": "880e8400-e29b-41d4-a716-446655440003",
  "project_id": "770e8400-e29b-41d4-a716-446655440002",
  "status": "DRAFT",
  "created_at": "2026-04-06T09:50:00Z",
  "updated_at": "2026-04-06T09:50:00Z"
}
```

#### Save journey draft

Request body:

```json
{
  "flow_json": {
    "workflow_title": "Operating model redesign",
    "phases": [
      {
        "phase_index": "1",
        "phase_title": "Discovery",
        "subphases": []
      }
    ]
  },
  "flow_metadata": {},
  "model": "gpt-4.1"
}
```

Response type:

```text
text/event-stream
```

#### Journey version sample response

```json
{
  "journey_version_id": "990e8400-e29b-41d4-a716-446655440009",
  "journey_id": "880e8400-e29b-41d4-a716-446655440003",
  "version_number": 2,
  "snapshot_json": {
    "workflow_title": "Operating model redesign"
  },
  "parent_version_id": null,
  "created_by": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
  "created_at": "2026-04-06T09:55:00Z"
}
```

### 3.7 Worklist

| Method | Path | Filters / params | Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/v1/worklist/tasks` | `q`, `project_titles`, `clients`, `task_types`, `status`, `sort_by`, `sort_order`, `limit`, `offset` | None | `WorklistTaskListResponse` |
| `POST` | `/v1/worklist/tasks` | None | `WorklistBatchCreateRequest` | `list[WorklistTaskResponse]` |
| `GET` | `/v1/worklist/assignee` | `phase`, `step_id` | None | `list[WorklistAssigneeResponse]` |
| `GET` | `/v1/worklist/filters` | None | None | `WorklistFiltersResponse` |
| `PATCH` | `/v1/worklist/tasks/{task_id}` | `task_id` path param | `{ "task_status": "completed" \| "pending" }` or `{ "chat_id": "<uuid>" }` | `WorklistTaskStatusResponse` or `WorklistTaskChatResponse` |

#### List worklist tasks

Query parameters:

| Parameter | Type | Required | Allowed values / notes |
| --- | --- | --- | --- |
| `q` | string | No | Full-text match on task/project fields |
| `project_titles` | string[] | No | Repeated and comma-separated values supported |
| `clients` | string[] | No | Repeated and comma-separated values supported |
| `task_types` | string[] | No | `Review`, `Approve`, `Provide Input` |
| `status` | string | No | `pending`, `in_progress`, `completed` |
| `sort_by` | string | No | `assigned_at`, `project_name`, `client_name`, `step_name`, `task_type` |
| `sort_order` | string | No | `asc`, `desc` |
| `limit` | integer | No | `1..100`, default `20` |
| `offset` | integer | No | `>= 0`, default `0` |

Sample request:

```http
GET /v1/worklist/tasks?q=review&clients=Contoso&task_types=Review,Approve&status=pending&sort_by=assigned_at&sort_order=desc&limit=20&offset=0
```

Sample response:

```json
{
  "tasks": [
    {
      "task_id": "660e8400-e29b-41d4-a716-446655440001",
      "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
      "project_id": "770e8400-e29b-41d4-a716-446655440002",
      "journey_id": "880e8400-e29b-41d4-a716-446655440003",
      "step_id": "step-03",
      "chat_id": "550e8400-e29b-41d4-a716-446655440000",
      "project_name": "Technology Reinvention",
      "client_name": "Contoso",
      "phase": {
        "phase_id": "phase-1",
        "phase_name": "Discovery"
      },
      "step_name": "Finalize review",
      "task_type": "Review",
      "task_status": "pending",
      "due_date": "2026-04-08T17:00:00Z",
      "message": "Please review the latest draft.",
      "completed": false,
      "assigned_at": "2026-04-06T09:45:00Z",
      "completed_at": null
    }
  ],
  "total": 1,
  "total_tasks": 12,
  "limit": 20,
  "offset": 0,
  "has_more": false
}
```

#### Create worklist tasks

Request body:

```json
{
  "project_id": "770e8400-e29b-41d4-a716-446655440002",
  "project_name": "Technology Reinvention",
  "journey_id": "880e8400-e29b-41d4-a716-446655440003",
  "phase": {
    "phase_id": "phase-1",
    "phase_name": "Discovery"
  },
  "step_id": "step-03",
  "chat_id": "550e8400-e29b-41d4-a716-446655440000",
  "step_name": "Finalize review",
  "assignees": [
    {
      "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
      "task_type": "Review",
      "status": "active",
      "due_date": "2026-04-08T17:00:00Z",
      "message": "Please review the latest draft.",
      "completed": false
    }
  ]
}
```

#### Worklist filters response

```json
{
  "project_names": ["Technology Reinvention"],
  "client_names": ["Contoso"],
  "task_types": ["Review", "Approve"],
  "total": 2
}
```

#### Worklist status response

```json
{
  "task_id": "660e8400-e29b-41d4-a716-446655440001",
  "status": "completed",
  "completed_at": "2026-04-06T10:05:00Z"
}
```

### 3.8 Favorites

| Method | Path | Filters / params | Body | Response |
| --- | --- | --- | --- | --- |
| `POST` | `/v1/projects/favorites` | None | `FavoriteRequest` | `FavoriteResponse` |
| `GET` | `/v1/projects/favorites` | `entity_type` | None | `list[FavoriteResponse]` |

Query parameter:

| Parameter | Type | Required | Allowed values |
| --- | --- | --- | --- |
| `entity_type` | string | No | `project`, `chat_session`, `agent`, `tool` |

Toggle favorite request:

```json
{
  "entity_type": "project",
  "project_id": "770e8400-e29b-41d4-a716-446655440002",
  "flag": true
}
```

Sample response:

```json
{
  "id": "f10e8400-e29b-41d4-a716-446655440010",
  "entity_type": "project",
  "project_id": "770e8400-e29b-41d4-a716-446655440002",
  "chat_session_id": null,
  "agent_id": null,
  "tool_id": null,
  "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
  "is_favorite": true,
  "entity_created_at": "2026-04-01T08:00:00Z",
  "entity_updated_at": "2026-04-06T09:40:00Z",
  "favorite_created_at": "2026-04-06T10:10:00Z",
  "title": "Technology Reinvention",
  "description": "Strategy workshop",
  "client_name": "Contoso",
  "project_name": "Technology Reinvention",
  "agent_name": "",
  "tool_name": "",
  "rating": "",
  "price": ""
}
```

### 3.9 Audit log

| Method | Path | Filters / params | Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/v1/audit/events` | Full filter set plus pagination | None | `AuditEventListResponse` |
| `GET` | `/v1/audit/events/{project_id}` | Backward-compatible project path plus same filters | None | `AuditEventListResponse` |
| `GET` | `/v1/projects/{project_id}/audit-events` | Project-scoped grouped activity feed | None | `ProjectAuditLogResponse` |

Query parameters:

| Parameter | Type | Required | Notes |
| --- | --- | --- | --- |
| `event_type` | string | No | Exact event type |
| `resource_type` | string | No | Exact resource type |
| `resource_id` | string | No | Resource primary key |
| `user_id` | string | No | Actor user id |
| `project_id` | UUID | No | Project filter |
| `journey_id` | UUID | No | Journey filter |
| `step_id` | UUID | No | Step filter |
| `start_date` | datetime | No | `occurred_at >= start_date` |
| `end_date` | datetime | No | `occurred_at <= end_date` |
| `limit` | integer | No | `1..500`, default `50` |
| `offset` | integer | No | `>= 0`, default `0` |

Sample request:

```http
GET /v1/audit/events?resource_type=project&project_id=770e8400-e29b-41d4-a716-446655440002&limit=50&offset=0
```

Sample response:

```json
{
  "total": 1,
  "limit": 50,
  "offset": 0,
  "events": [
    {
      "id": "a10e8400-e29b-41d4-a716-446655440010",
      "event_type": "project.updated",
      "event_version": "1.0",
      "tenant_id": "riai-sec",
      "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
      "username": "Ajith Rajendran",
      "resource_type": "project",
      "resource_id": "770e8400-e29b-41d4-a716-446655440002",
      "project_id": "770e8400-e29b-41d4-a716-446655440002",
      "journey_id": null,
      "step_id": null,
      "event_data": {
        "message": "The project has been successfully updated"
      },
      "occurred_at": "2026-04-06T10:15:00Z",
      "recorded_at": "2026-04-06T10:15:00Z",
      "classification": "internal",
      "trace_id": null,
      "request_id": null
    }
  ]
}
```

### 3.10 Artifacts and tools

| Method | Path | Filters / params | Body format | Response |
| --- | --- | --- | --- | --- |
| `POST` | `/v1/artifact/upload` | `chat_id`, optional `project_id`, optional `message` | `multipart/form-data` with one file | `text/event-stream` |
| `GET` | `/v1/artifact/presigned-url` | `chat_id`, optional `project_id`, `bucket_name`, `document_path` | None | service JSON |
| `POST` | `/v1/tools/generate-ppt` | `chat_id`, optional `project_id` | None | `GeneratePPTResponse` |

#### Upload artifact

Query parameters:

| Parameter | Type | Required | Notes |
| --- | --- | --- | --- |
| `chat_id` | UUID | Yes | Existing chat session |
| `project_id` | UUID | No | Optional project scope |
| `message` | string | No | Optional message sent with upload |

Form fields:

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `file` | binary | Yes | Single uploaded document |

Sample presigned URL response:

```json
{
  "presigned_url": "https://minio.example.com/canvas-artifacts/tenant/project/chat/file.pdf?..."
}
```

Sample PPT response:

```json
{
  "presigned_url": "https://minio.example.com/generated/presentation.pptx?...",
  "message": "PPT generated successfully",
  "tools_response": {
    "job_id": "ppt-123"
  }
}
```

### 3.11 Help and Support

| Method | Path | Filters / params | Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/v1/help/assets` | Optional `folder` | None | `HelpAssetsResponse` |
| `GET` | `/v1/help/assets/preview-url` | `object_key`, optional `expiration_hours`, optional `inline` | None | `HelpPreviewUrlResponse` |
| `GET` | `/v1/help/assets/metadata` | `object_key` | None | `HelpAssetMetadataResponse` |
| `GET` | `/v1/help/assets/thumbnail` | `video_key` | None | `HelpThumbnailResponse` |
| `GET` | `/v1/help/assets/stream` | `object_key` (+ optional HTTP `Range` header) | None | Binary stream (`200` or `206`) |

All Help & Support endpoints require `Authorization: Bearer <access-token>`.

#### List assets

Query parameters:

| Parameter | Type | Required | Notes |
| --- | --- | --- | --- |
| `folder` | string | No | Optional top-level folder prefix (`videos`, `docs`, `images`, etc.) |

Sample request:

```http
GET /v1/help/assets?folder=videos
```

Sample response:

```json
{
  "status": "success",
  "folder": "videos",
  "assets": {
    "videos": [
      {
        "key": "videos/tutorial.mp4",
        "name": "tutorial.mp4",
        "size": 5242880,
        "size_mb": 5.0,
        "modified": "2026-04-24T10:00:00+00:00",
        "content_type": "video/mp4"
      }
    ]
  }
}
```

#### Generate presigned preview URL

Query parameters:

| Parameter | Type | Required | Notes |
| --- | --- | --- | --- |
| `object_key` | string | Yes | Full object key in the help bucket |
| `expiration_hours` | integer | No | URL lifetime in hours. Defaults to `HELP_PRESIGNED_DEFAULT_HOURS`; max `HELP_PRESIGNED_MAX_HOURS` |
| `inline` | boolean | No | `true` for browser inline rendering, `false` for attachment/download |

Sample request:

```http
GET /v1/help/assets/preview-url?object_key=docs/user-guide.pdf&expiration_hours=24&inline=true
```

Sample response:

```json
{
  "status": "success",
  "url": "https://<storage-endpoint>/canvas-help/docs/user-guide.pdf?...",
  "expires_in_hours": 24
}
```

#### Fetch metadata

Sample request:

```http
GET /v1/help/assets/metadata?object_key=videos/tutorial.mp4
```

Sample response:

```json
{
  "key": "videos/tutorial.mp4",
  "size": 5242880,
  "size_mb": 5.0,
  "content_type": "video/mp4",
  "modified": "2026-04-24T10:00:00+00:00",
  "thumbnail_url": "https://<storage-endpoint>/canvas-help-thumbnails/videos/tutorial.mp4.jpg?..."
}
```

#### Fetch thumbnail URL

Sample request:

```http
GET /v1/help/assets/thumbnail?video_key=videos/tutorial.mp4
```

Sample response:

```json
{
  "thumbnail_url": "https://<storage-endpoint>/canvas-help-thumbnails/videos/tutorial.mp4.jpg?..."
}
```

If a thumbnail does not exist, response is:

```json
{
  "thumbnail_url": null
}
```

#### Stream asset (PDF/video/image)

Sample request (full object):

```http
GET /v1/help/assets/stream?object_key=videos/tutorial.mp4
```

Sample request (seek/range):

```http
GET /v1/help/assets/stream?object_key=videos/tutorial.mp4
Range: bytes=0-1048575
```

Behavior:

- Returns `200 OK` when no `Range` header is provided.
- Returns `206 Partial Content` when valid `Range` header is provided.
- Returns `400 Bad Request` for invalid range format.
- Includes `Accept-Ranges: bytes` and may include `Content-Range`.

#### Storage compatibility and configuration notes

- Endpoints are S3-compatible and work with either AWS S3 or MinIO.
- If `HELP_*` storage variables are unset, backend falls back to existing `MINIO_*` configuration.
- Primary help bucket resolves from `HELP_BUCKET_NAME`, then `MINIO_BUCKET_NAME`.
- Thumbnail bucket resolves from `HELP_THUMBNAILS_BUCKET_NAME`, else `<resolved-help-bucket>-thumbnails`.

### 3.12 Visualization and Integration Hub models

| Method | Path | Filters / params | Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/v1/visualization/{step_id}` | `step_id` path param | None | `VisualizationListResponse` |
| `GET` | `/v1/ih-models` | None | None | proxied Integration Hub JSON |

Visualization sample response:

```json
{
  "visualizations": [
    {
      "visualization_id": "b10e8400-e29b-41d4-a716-446655440010",
      "message_id": "11111111-1111-1111-1111-111111111111",
      "journey_id": "880e8400-e29b-41d4-a716-446655440003",
      "step_id": "22222222-2222-2222-2222-222222222222",
      "visualization_type": "markdown",
      "data": {
        "content": "# Output"
      },
      "raw_output": {},
      "created_at": "2026-04-06T10:20:00Z"
    }
  ]
}
```

Sample models response:

```json
[
  {
    "id": "gpt-4.1",
    "name": "GPT-4.1"
  }
]
```

### 3.13 Marketplace

| Method | Path | Filters / params | Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/v1/marketplace/get-tools-list` | None | None | proxied marketplace JSON |
| `GET` | `/v1/marketplace/get-marketplace-agents` | None | None | proxied marketplace JSON |

Sample tools-list response:

```json
[
  {
    "id": "tool-123",
    "name": "PPT Generator",
    "description": "Generates slide decks from canvas conversations"
  }
]
```

### 3.14 Early access

| Method | Path | Filters / params | Body | Response |
| --- | --- | --- | --- | --- |
| `POST` | `/v1/early-access/request` | None | `EarlyPreviewAccessRequest` | `{ "message": "Request added successfully." }` (internal-only endpoint) |
| `GET` | `/v1/early-access/requests` | None | None | `list[EarlyAccessResponse]` (internal-only endpoint; requires privileged role) |

Request body:

```json
{
  "email": "jane.doe@company.com",
  "business_and_regions": "Products, North America",
  "markets_and_industry_details": "Retail and consumer goods",
  "location": "Chicago"
}
```

Sample list response:

```json
[
  {
    "request_id": "c10e8400-e29b-41d4-a716-446655440010",
    "email": "jane.doe@company.com",
    "business_and_regions": "Products, North America",
    "markets_and_industry_details": "Retail and consumer goods",
    "location": "Chicago",
    "created_at": "2026-04-06T10:25:00Z"
  }
]
```

## 4. Common request bodies

### 4.1 `ChatSessionRequest`

```json
{
  "project_id": "770e8400-e29b-41d4-a716-446655440002"
}
```

### 4.2 `FavoriteRequest`

```json
{
  "entity_type": "chat_session",
  "chat_session_id": "550e8400-e29b-41d4-a716-446655440000",
  "flag": true
}
```

### 4.3 `JourneyVersionCreateRequest`

```json
{
  "draft_id": "d10e8400-e29b-41d4-a716-446655440010"
}
```

## 5. Common error shapes

The app uses standard FastAPI `HTTPException` responses for most endpoint-level
validation and domain failures.

Typical example:

```json
{
  "detail": "Chat session not found"
}
```

Unhandled exceptions are normalized by the global exception handler:

```json
{
  "error": "InternalServerError",
  "status_code": 500,
  "detail": "Internal server error"
}
```

Value errors are normalized as:

```json
{
  "error": "ValidationError",
  "status_code": 400,
  "detail": "Validation message"
}
```

## 6. Notes and caveats

- `GET /v1/projects/favorites` and `POST /v1/projects/favorites` are the
  schema-visible favorites endpoints. The same router is also mounted at root
  with `include_in_schema=False` for backward compatibility.
- Several endpoints proxy external systems and therefore return passthrough
  JSON rather than strongly typed internal models: `ih-models`, marketplace,
  chat summary, and conversation endpoints.
- Streaming endpoints return `text/event-stream` and should be consumed as SSE,
  not as plain JSON.
- `POST /v1/projects` and project-context endpoints use
  `multipart/form-data`, not `application/json`.
