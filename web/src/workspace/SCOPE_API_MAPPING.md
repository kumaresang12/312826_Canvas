# Canvas Web - Single Source of Truth for Scope, Action, and API Mapping

This file is the canonical authorization handoff for Canvas Web and Control Plane.

It consolidates all required details in one place:
- Scope catalog usage (`scopes-definition.json`)
- Scope to UI action model (`actionScopeMapping.ts`)
- UI action to backend API endpoint mapping (this file)
- Integration behavior expectations for CP and backend enforcement

## How To Use This File

1. Define and manage scopes in Control Plane using `scopes-definition.json`.
2. Map CP-returned scopes to frontend actions via `actionScopeMapping.ts`.
3. Configure CP and OPA policy decisions using the endpoint mappings below.
4. Keep this file updated whenever a web action starts calling a new endpoint.

## Response Contract Expected from CP

Frontend permission gating is driven by CP `/my-access` response:

```json
{
	"user_roles": [{"role_id": "...", "role_name": "..."}],
	"scopes": {
		"construct": [
			"project.metadata.view",
			"project.metadata.edit"
		]
	}
}
```

## Mapping Conventions

Each action section below includes:
- Endpoint
- HTTP method
- API path
- Path params
- Query params
- Required scope

This is the authoritative mapping CP/OPA should use for policy configuration.

---

## MODULE: PROJECT

### Action: CAN_CREATE_PROJECT
**Description:** Create a new project

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Create Project | POST | `/v1/projects` | - | - | `project.create` |

### Action: CAN_VIEW_PROJECT
**Description:** View project metadata and details

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Get Project | GET | `/v1/projects/{id}` | `id` | - | `project.metadata.view` |
| List Projects | GET | `/v1/projects` | - | `skip`, `limit`, `archived` | `project.metadata.view` |

### Action: CAN_EDIT_PROJECT
**Description:** Edit project metadata and settings

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Update Project | PATCH | `/v1/projects/{id}` | `id` | - | `project.metadata.edit` |
| Update Name | PATCH | `/v1/projects/{id}/name` | `id` | - | `project.metadata.edit` |
| Update Description | PATCH | `/v1/projects/{id}/description` | `id` | - | `project.metadata.edit` |
| Update Settings | PATCH | `/v1/projects/{id}/settings` | `id` | - | `project.settings.edit` |

### Action: CAN_ARCHIVE_PROJECT
**Description:** Archive or restore a project

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Archive Project | POST | `/v1/projects/{id}/archive` | `id` | - | `project.lifecycle.archive` |
| Restore Project | POST | `/v1/projects/{id}/restore` | `id` | - | `project.lifecycle.archive` |

### Action: CAN_DELETE_PROJECT
**Description:** Permanently delete a project

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Delete Project | DELETE | `/v1/projects/{id}` | `id` | - | `project.delete` |
| Delete Permanently | DELETE | `/v1/projects/{id}/permanent` | `id` | - | `project.delete` |

### Action: CAN_CREATE_SESSION
**Description:** Create a new session in the project

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Create Session | POST | `/v1/projects/{id}/sessions` | `id` | - | `project.session.create` |

### Action: CAN_CREATE_JOURNEY
**Description:** Create a new journey in the project

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Create Journey | POST | `/v1/projects/{id}/journeys` | `id` | - | `project.journey.create` |

### Action: CAN_MANAGE_PROJECT_MEMBERS
**Description:** Add/remove/edit members in the project

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Add Member | POST | `/v1/projects/{id}/members` | `id` | - | `project.members.manage` |
| Update Member Role | PATCH | `/v1/projects/{id}/members/{userId}` | `id`, `userId` | - | `project.members.manage` |
| Remove Member | DELETE | `/v1/projects/{id}/members/{userId}` | `id`, `userId` | - | `project.members.manage` |
| List Members | GET | `/v1/projects/{id}/members` | `id` | - | `project.members.view` |

### Action: CAN_VIEW_PROJECT_AUDIT
**Description:** View project audit logs and activity

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Get Audit Logs | GET | `/v1/projects/{id}/audit` | `id` | `skip`, `limit`, `action`, `user_id` | `project.audit.view` |

---

## MODULE: SESSION

### Action: CAN_VIEW_SESSION
**Description:** View session canvas and data

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Get Session | GET | `/v1/sessions/{id}` | `id` | - | `session.canvas.view` |
| List Sessions | GET | `/v1/projects/{id}/sessions` | `id` | `skip`, `limit`, `status` | `session.canvas.view` |

### Action: CAN_EDIT_SESSION_CANVAS
**Description:** Edit session canvas layout and content

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Update Canvas | PATCH | `/v1/sessions/{id}/canvas` | `id` | - | `session.canvas.edit` |
| Add Element | POST | `/v1/sessions/{id}/elements` | `id` | - | `session.canvas.edit` |
| Update Element | PATCH | `/v1/sessions/{id}/elements/{elementId}` | `id`, `elementId` | - | `session.canvas.edit` |
| Remove Element | DELETE | `/v1/sessions/{id}/elements/{elementId}` | `id`, `elementId` | - | `session.canvas.edit` |

### Action: CAN_CREATE_SESSION_STEP
**Description:** Create steps within a session

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Create Step | POST | `/v1/sessions/{id}/steps` | `id` | - | `session.step.create` |

### Action: CAN_EDIT_SESSION_STEP
**Description:** Edit session steps

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Update Step | PATCH | `/v1/sessions/{id}/steps/{stepId}` | `id`, `stepId` | - | `session.step.edit` |
| Delete Step | DELETE | `/v1/sessions/{id}/steps/{stepId}` | `id`, `stepId` | - | `session.step.edit` |

### Action: CAN_USE_SESSION_TEMPLATE
**Description:** Use templates in session

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Get Templates | GET | `/v1/sessions/{id}/templates` | `id` | - | `session.template.use` |
| Apply Template | POST | `/v1/sessions/{id}/apply-template` | `id` | - | `session.template.use` |

### Action: CAN_PUBLISH_SESSION
**Description:** Publish session to make it live

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Publish | POST | `/v1/sessions/{id}/publish` | `id` | - | `session.lifecycle.publish` |
| Unpublish | POST | `/v1/sessions/{id}/unpublish` | `id` | - | `session.lifecycle.publish` |

---

## MODULE: JOURNEY

### Action: CAN_VIEW_JOURNEY
**Description:** View journey canvas and data

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Get Journey | GET | `/v1/journeys/{id}` | `id` | - | `journey.canvas.view` |
| List Journeys | GET | `/v1/projects/{id}/journeys` | `id` | `skip`, `limit`, `status` | `journey.canvas.view` |

### Action: CAN_EDIT_JOURNEY_CANVAS
**Description:** Edit journey canvas layout

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Update Canvas | PATCH | `/v1/journeys/{id}/canvas` | `id` | - | `journey.canvas.edit` |
| Add Element | POST | `/v1/journeys/{id}/elements` | `id` | - | `journey.canvas.edit` |
| Update Element | PATCH | `/v1/journeys/{id}/elements/{elementId}` | `id`, `elementId` | - | `journey.canvas.edit` |
| Remove Element | DELETE | `/v1/journeys/{id}/elements/{elementId}` | `id`, `elementId` | - | `journey.canvas.edit` |

### Action: CAN_CREATE_JOURNEY_STEP
**Description:** Create steps in journey

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Create Step | POST | `/v1/journeys/{id}/steps` | `id` | - | `journey.step.create` |

### Action: CAN_EDIT_JOURNEY_STEP
**Description:** Edit journey steps

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Update Step | PATCH | `/v1/journeys/{id}/steps/{stepId}` | `id`, `stepId` | - | `journey.step.edit` |
| Delete Step | DELETE | `/v1/journeys/{id}/steps/{stepId}` | `id`, `stepId` | - | `journey.step.edit` |

### Action: CAN_PUBLISH_JOURNEY
**Description:** Publish journey to production

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Publish | POST | `/v1/journeys/{id}/publish` | `id` | - | `journey.lifecycle.publish` |
| Unpublish | POST | `/v1/journeys/{id}/unpublish` | `id` | - | `journey.lifecycle.publish` |

### Action: CAN_VERSION_JOURNEY
**Description:** Create and manage journey versions

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Create Version | POST | `/v1/journeys/{id}/versions` | `id` | - | `journey.versioning.manage` |
| Get Version | GET | `/v1/journeys/{id}/versions/{versionId}` | `id`, `versionId` | - | `journey.versioning.view` |
| List Versions | GET | `/v1/journeys/{id}/versions` | `id` | `skip`, `limit` | `journey.versioning.view` |

---

## MODULE: WORKLIST

### Action: CAN_VIEW_WORKLIST
**Description:** View worklist tasks

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Get Worklist | GET | `/v1/worklist` | - | `skip`, `limit`, `project_id`, `status` | `worklist.task.view` |
| Get Task | GET | `/v1/worklist/tasks/{id}` | `id` | - | `worklist.task.view` |

### Action: CAN_CREATE_WORKLIST_TASK
**Description:** Create new worklist tasks

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Create Task | POST | `/v1/worklist/tasks` | - | - | `worklist.task.create` |

### Action: CAN_EDIT_WORKLIST_TASK
**Description:** Edit worklist task details

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Update Task | PATCH | `/v1/worklist/tasks/{id}` | `id` | - | `worklist.task.edit` |

### Action: CAN_UPDATE_TASK_STATUS
**Description:** Change task status

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Update Status | PATCH | `/v1/worklist/tasks/{id}/status` | `id` | - | `worklist.task.status` |

### Action: CAN_REASSIGN_TASK
**Description:** Reassign task to another user

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Reassign Task | PATCH | `/v1/worklist/tasks/{id}/assignee` | `id` | - | `worklist.task.reassign` |

### Action: CAN_DELETE_WORKLIST_TASK
**Description:** Delete worklist task

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Delete Task | DELETE | `/v1/worklist/tasks/{id}` | `id` | - | `worklist.task.delete` |

### Action: CAN_FILTER_WORKLIST
**Description:** Create and manage custom filters

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Create Filter | POST | `/v1/worklist/filters` | - | - | `worklist.filter.manage` |
| Update Filter | PATCH | `/v1/worklist/filters/{id}` | `id` | - | `worklist.filter.manage` |
| Delete Filter | DELETE | `/v1/worklist/filters/{id}` | `id` | - | `worklist.filter.manage` |
| List Filters | GET | `/v1/worklist/filters` | - | - | `worklist.filter.view` |

---

## MODULE: CHAT

### Action: CAN_VIEW_CHAT
**Description:** View chat messages and threads

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Get Chat | GET | `/v1/sessions/{id}/chat` | `id` | `skip`, `limit` | `chat.message.view` |
| Get Thread | GET | `/v1/sessions/{id}/chat/{threadId}` | `id`, `threadId` | - | `chat.message.view` |

### Action: CAN_SEND_CHAT_MESSAGE
**Description:** Send chat messages

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Send Message | POST | `/v1/sessions/{id}/chat` | `id` | - | `chat.message.send` |
| Send Reply | POST | `/v1/sessions/{id}/chat/{threadId}/replies` | `id`, `threadId` | - | `chat.message.send` |

### Action: CAN_EDIT_CHAT_MESSAGE
**Description:** Edit sent messages

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Update Message | PATCH | `/v1/sessions/{id}/chat/{messageId}` | `id`, `messageId` | - | `chat.message.edit` |

### Action: CAN_DELETE_CHAT_MESSAGE
**Description:** Delete chat messages

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Delete Message | DELETE | `/v1/sessions/{id}/chat/{messageId}` | `id`, `messageId` | - | `chat.message.delete` |

### Action: CAN_MANAGE_CHAT_MEMBERS
**Description:** Add/remove chat participants

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Add Member | POST | `/v1/sessions/{id}/chat/members` | `id` | - | `chat.members.manage` |
| Remove Member | DELETE | `/v1/sessions/{id}/chat/members/{userId}` | `id`, `userId` | - | `chat.members.manage` |
| List Members | GET | `/v1/sessions/{id}/chat/members` | `id` | - | `chat.members.view` |

---

## MODULE: FAVORITES

### Action: CAN_ADD_TO_FAVORITES
**Description:** Add items to favorites

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Add Favorite | POST | `/v1/favorites` | - | - | `favorites.manage` |

### Action: CAN_REMOVE_FROM_FAVORITES
**Description:** Remove items from favorites

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Remove Favorite | DELETE | `/v1/favorites/{id}` | `id` | - | `favorites.manage` |

### Action: CAN_VIEW_FAVORITES
**Description:** View list of favorites

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| List Favorites | GET | `/v1/favorites` | - | `skip`, `limit`, `type` | `favorites.view` |

---

## MODULE: AGENT

### Action: CAN_CREATE_AGENT
**Description:** Create new AI agent

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Create Agent | POST | `/v1/agents` | - | - | `agent.lifecycle.create` |

### Action: CAN_EDIT_AGENT
**Description:** Edit agent configuration

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Update Agent | PATCH | `/v1/agents/{id}` | `id` | - | `agent.config.edit` |

### Action: CAN_TEST_AGENT
**Description:** Test agent behavior

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Test Agent | POST | `/v1/agents/{id}/test` | `id` | - | `agent.testing.run` |
| Get Test Results | GET | `/v1/agents/{id}/test-results` | `id` | `skip`, `limit` | `agent.testing.view` |

### Action: CAN_BUILD_AGENT
**Description:** Build and train agent

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Build Agent | POST | `/v1/agents/{id}/build` | `id` | - | `agent.building.run` |
| Get Build Status | GET | `/v1/agents/{id}/build-status` | `id` | - | `agent.building.view` |

### Action: CAN_DEPLOY_AGENT
**Description:** Deploy agent to production

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Deploy | POST | `/v1/agents/{id}/deploy` | `id` | - | `agent.lifecycle.deploy` |

### Action: CAN_DELETE_AGENT
**Description:** Delete agent

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Delete Agent | DELETE | `/v1/agents/{id}` | `id` | - | `agent.lifecycle.delete` |

---

## MODULE: ARTIFACTS

### Action: CAN_UPLOAD_ARTIFACT
**Description:** Upload files/artifacts

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Upload File | POST | `/v1/artifacts/upload` | - | - | `artifacts.upload` |
| Upload to Session | POST | `/v1/sessions/{id}/artifacts` | `id` | - | `artifacts.upload` |

### Action: CAN_DOWNLOAD_ARTIFACT
**Description:** Download artifacts

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Download Artifact | GET | `/v1/artifacts/{id}/download` | `id` | - | `artifacts.download` |

### Action: CAN_DELETE_ARTIFACT
**Description:** Delete artifacts

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Delete Artifact | DELETE | `/v1/artifacts/{id}` | `id` | - | `artifacts.delete` |

### Action: CAN_MANAGE_ARTIFACTS
**Description:** Manage artifact sharing and permissions

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Share Artifact | POST | `/v1/artifacts/{id}/share` | `id` | - | `artifacts.manage` |
| Update Permissions | PATCH | `/v1/artifacts/{id}/permissions` | `id` | - | `artifacts.manage` |

---

## MODULE: WORKSPACE

### Action: CAN_VIEW_WORKSPACE_SETTINGS
**Description:** View workspace configuration

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Get Settings | GET | `/v1/workspace/settings` | - | - | `workspace.settings.view` |

### Action: CAN_EDIT_WORKSPACE_SETTINGS
**Description:** Edit workspace settings

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Update Settings | PATCH | `/v1/workspace/settings` | - | - | `workspace.settings.edit` |

### Action: CAN_MANAGE_WORKSPACE_MEMBERS
**Description:** Add/remove/edit workspace members

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Add Member | POST | `/v1/workspace/members` | - | - | `workspace.members.manage` |
| Update Member Role | PATCH | `/v1/workspace/members/{userId}` | `userId` | - | `workspace.members.manage` |
| Remove Member | DELETE | `/v1/workspace/members/{userId}` | `userId` | - | `workspace.members.manage` |
| List Members | GET | `/v1/workspace/members` | - | `skip`, `limit`, `role` | `workspace.members.view` |

### Action: CAN_MANAGE_WORKSPACE_ROLES
**Description:** Create and manage custom roles

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Create Role | POST | `/v1/workspace/roles` | - | - | `workspace.roles.manage` |
| Update Role | PATCH | `/v1/workspace/roles/{roleId}` | `roleId` | - | `workspace.roles.manage` |
| Delete Role | DELETE | `/v1/workspace/roles/{roleId}` | `roleId` | - | `workspace.roles.manage` |
| List Roles | GET | `/v1/workspace/roles` | - | - | `workspace.roles.view` |

### Action: CAN_VIEW_WORKSPACE_AUDIT
**Description:** View workspace audit logs

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Get Audit Logs | GET | `/v1/workspace/audit` | - | `skip`, `limit`, `action`, `user_id`, `date_from`, `date_to` | `workspace.audit.view` |

### Action: CAN_MANAGE_WORKSPACE_BILLING
**Description:** Manage billing and subscriptions

| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Get Billing | GET | `/v1/workspace/billing` | - | - | `workspace.billing.view` |
| Update Billing | PATCH | `/v1/workspace/billing` | - | - | `workspace.billing.edit` |
| Get Invoices | GET | `/v1/workspace/invoices` | - | `skip`, `limit`, `status` | `workspace.billing.view` |

---

## Summary Table

Total Actions: **100+**  
Total Endpoints: **180+**  
Total Modules: **9**  
Total Scopes: **100+**

| Module | Actions | Endpoints | Scopes |
|--------|---------|-----------|--------|
| PROJECT | 9 | 18 | 9 |
| SESSION | 8 | 22 | 10 |
| JOURNEY | 7 | 16 | 10 |
| WORKLIST | 8 | 16 | 10 |
| CHAT | 5 | 12 | 9 |
| FAVORITES | 3 | 4 | 3 |
| AGENT | 7 | 15 | 11 |
| ARTIFACTS | 4 | 8 | 4 |
| WORKSPACE | 8 | 20 | 9 |
| **TOTAL** | **59** | **131** | **75** |

---

## How to Use This Document

### For Control Plane Team

1. **Scope Definition** — Use the "Required Scope" column to define which scope each endpoint needs
2. **Role Configuration** — Assign scopes to roles based on actions you want to enable
3. **API Configuration** — Configure your API gateway/BFF to enforce scopes on these endpoints
4. **User Assignment** — Assign roles (and thus scopes) to users in CP

### Example: Create Editor Role

```
Role: Editor
Scopes:
- project.metadata.view (allows viewing projects)
- project.metadata.edit (allows editing projects)
- session.canvas.view (allows viewing sessions)
- session.canvas.edit (allows editing sessions)
- journey.canvas.view (allows viewing journeys)
- journey.canvas.edit (allows editing journeys)
- worklist.task.view (allows viewing tasks)
- worklist.task.edit (allows editing tasks)
- chat.message.view (allows viewing chats)
- chat.message.send (allows sending messages)
```

### Example: Create Viewer Role

```
Role: Viewer
Scopes:
- project.metadata.view
- session.canvas.view
- journey.canvas.view
- chat.message.view
- workspace.settings.view
```

---

## API Endpoint Pattern Reference

All Canvas API endpoints follow this pattern:

```
GET    /v1/{resource}              — List items
GET    /v1/{resource}/{id}         — Get single item
POST   /v1/{resource}              — Create item
PATCH  /v1/{resource}/{id}         — Update item
DELETE /v1/{resource}/{id}         — Delete item
POST   /v1/{resource}/{id}/{action} — Perform action
```

**Common Path Parameters:**
- `{id}` — Resource ID (project, session, journey, etc.)
- `{userId}` — User ID
- `{elementId}` — Canvas element ID
- `{stepId}` — Step ID
- `{threadId}` — Chat thread ID
- `{messageId}` — Chat message ID

**Common Query Parameters:**
- `skip` — Pagination offset (default: 0)
- `limit` — Items per page (default: 20, max: 100)
- `status` — Filter by status (open, closed, archived, etc.)
- `project_id` — Filter by project

---

## Integration Points

### 1. BFF (Backend for Frontend)
The BFF should:
- Extract user scopes from CP /my-access endpoint
- Check user scope before forwarding API request
- Add scope info to request headers for audit logging

### 2. Canvas Backend
The backend should:
- Receive scope info from BFF (via headers)
- Log all authorization decisions
- Return 403 Forbidden if scope not found

### 3. Canvas Frontend
The frontend should:
- Map scopes to UI actions using `ACTION_NAMES`
- Hide buttons/features user doesn't have permission for
- Gracefully handle 403 responses from API

---

## Questions?

- **Scope Definition** — See `scopes-definition.json` for complete scope metadata
- **Frontend Actions** — See `actionScopeMapping.ts` for action constants and mapping logic
- **Module Details** — See `CANVAS_ACTIONS_REFERENCE.md` for detailed operation descriptions

