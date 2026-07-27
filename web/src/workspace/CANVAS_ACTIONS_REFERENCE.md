# Canvas Web - Comprehensive Actions & Scopes Reference

**Single Source of Truth for all Canvas web backend operations and their corresponding permissions.**

---

## Overview

This reference document maps every backend operation in Canvas web to:
- **Scope** (from Control Plane) — what permission is needed
- **Action** (UI action constant) — how to check in components  
- **Backend Endpoint** — which API call this enables
- **Capability** (project-level) — any project capability check required

The centralized mapping in `actionScopeMapping.ts` enables dynamic feature gating based on Control Plane permissions.

---

## PROJECT Module - Project Management

| Operation | Scope | Action Constant | Backend Endpoint | Project Capability | Component Check |
|-----------|-------|-----------------|------------------|-------------------|-----------------|
| Create project | `project.create` | `CAN_CREATE_PROJECT` | `POST /v1/projects` | - | `allowedActions.has(ACTION_NAMES.CAN_CREATE_PROJECT)` |
| View project details | `project.metadata.view` | `CAN_VIEW_PROJECT` | `GET /v1/projects/{id}` | `can_view` | `allowedActions.has(ACTION_NAMES.CAN_VIEW_PROJECT)` |
| Edit project metadata | `project.metadata.edit` | `CAN_EDIT_PROJECT` | `PATCH /v1/projects/{id}` | `can_edit` | `allowedActions.has(ACTION_NAMES.CAN_EDIT_PROJECT)` |
| Archive project | `project.archive` | `CAN_ARCHIVE_PROJECT` | `POST /v1/projects/{id}/archive` | `can_archive` | `allowedActions.has(ACTION_NAMES.CAN_ARCHIVE_PROJECT)` |
| Delete project | `project.delete` | `CAN_DELETE_PROJECT` | `DELETE /v1/projects/{id}` | `can_delete` | `allowedActions.has(ACTION_NAMES.CAN_DELETE_PROJECT)` |
| Restore archived project | `project.metadata.edit` | `CAN_RESTORE_PROJECT` | `POST /v1/projects/{id}/restore` | `can_restore` | `allowedActions.has(ACTION_NAMES.CAN_RESTORE_PROJECT)` |
| Create session | `project.session.create` | `CAN_CREATE_SESSION` | `POST /v1/sessions` | `can_create_session` | `allowedActions.has(ACTION_NAMES.CAN_CREATE_SESSION)` |
| View all sessions | `project.session.view_all` | `CAN_VIEW_ALL_SESSIONS` | `GET /v1/sessions?project_id=...` | `can_view_all_sessions` | `allowedActions.has(ACTION_NAMES.CAN_VIEW_ALL_SESSIONS)` |
| Create journey | `project.journey.create` | `CAN_CREATE_JOURNEY` | `POST /v1/journeys` | `can_create_journey` | `allowedActions.has(ACTION_NAMES.CAN_CREATE_JOURNEY)` |
| View all journeys | `project.journey.view_all` | `CAN_VIEW_ALL_JOURNEYS` | `GET /v1/journeys?project_id=...` | `can_view_all_journeys` | `allowedActions.has(ACTION_NAMES.CAN_VIEW_ALL_JOURNEYS)` |
| Manage team members | `project.member.manage` | `CAN_MANAGE_MEMBERS` | `POST /v1/projects/{id}/members` | `can_manage_members` | `allowedActions.has(ACTION_NAMES.CAN_MANAGE_MEMBERS)` |

---

## SESSION Module - Canvas Steps & Session Content

| Operation | Scope | Action Constant | Backend Endpoint | Notes |
|-----------|-------|-----------------|------------------|-------|
| View session canvas | `session.canvas.view` | `CAN_VIEW_SESSION_CANVAS` | `GET /v1/sessions/{id}/canvas` | Read canvas structure and steps |
| Edit session canvas | `session.canvas.edit` | `CAN_EDIT_SESSION_CANVAS` | `PATCH /v1/sessions/{id}/canvas` | Modify canvas layout, step positions |
| Create session | `session.canvas.create` | `CAN_CREATE_SESSION_CANVAS` | `POST /v1/sessions` | Create new session |
| Delete session | `session.canvas.delete` | `CAN_DELETE_SESSION_CANVAS` | `DELETE /v1/sessions/{id}` | Permanently delete session |
| Create step | `session.step.create` | `CAN_CREATE_SESSION_STEP` | `POST /v1/sessions/{id}/steps` | Add new step to session |
| Edit step | `session.step.edit` | `CAN_EDIT_SESSION_STEP` | `PATCH /v1/sessions/{id}/steps/{stepId}` | Modify step configuration |
| Delete step | `session.step.delete` | `CAN_DELETE_SESSION_STEP` | `DELETE /v1/sessions/{id}/steps/{stepId}` | Remove step from session |
| Manage session steps | `session.step.manage` | `CAN_MANAGE_SESSION_STEPS` | `POST /v1/sessions/{id}/steps/reorder` | Reorder, batch operations |
| Use session templates | `session.template.use` | `CAN_USE_SESSION_TEMPLATES` | `POST /v1/sessions/from-template` | Create session from template |
| Create session template | `session.template.create` | `CAN_CREATE_SESSION_TEMPLATE` | `POST /v1/session-templates` | Save session as template |

---

## JOURNEY Module - Journey Workflows

| Operation | Scope | Action Constant | Backend Endpoint | Notes |
|-----------|-------|-----------------|------------------|-------|
| View journey canvas | `journey.canvas.view` | `CAN_VIEW_JOURNEY_CANVAS` | `GET /v1/journeys/{id}/canvas` | Read journey structure |
| Edit journey canvas | `journey.canvas.edit` | `CAN_EDIT_JOURNEY_CANVAS` | `PATCH /v1/journeys/{id}/canvas` | Modify journey layout |
| Create journey | `journey.canvas.create` | `CAN_CREATE_JOURNEY_CANVAS` | `POST /v1/journeys` | Create new journey |
| Delete journey | `journey.canvas.delete` | `CAN_DELETE_JOURNEY_CANVAS` | `DELETE /v1/journeys/{id}` | Remove journey |
| Create journey step | `journey.step.create` | `CAN_CREATE_JOURNEY_STEP` | `POST /v1/journeys/{id}/steps` | Add step to journey |
| Edit journey step | `journey.step.edit` | `CAN_EDIT_JOURNEY_STEP` | `PATCH /v1/journeys/{id}/steps/{stepId}` | Modify journey step |
| Delete journey step | `journey.step.delete` | `CAN_DELETE_JOURNEY_STEP` | `DELETE /v1/journeys/{id}/steps/{stepId}` | Remove journey step |
| Manage journey steps | `journey.step.manage` | `CAN_MANAGE_JOURNEY_STEPS` | `POST /v1/journeys/{id}/steps/reorder` | Reorder, batch operations |
| Publish journey | `journey.publish` | `CAN_PUBLISH_JOURNEY` | `POST /v1/journeys/{id}/publish` | Make journey live |
| Manage versions | `journey.version.manage` | `CAN_MANAGE_JOURNEY_VERSIONS` | `GET /v1/journeys/{id}/versions` | View/restore versions |

---

## WORKLIST Module - Task Management

| Operation | Scope | Action Constant | Backend Endpoint | Notes |
|-----------|-------|-----------------|------------------|-------|
| View tasks | `worklist.task.view` | `CAN_VIEW_WORKLIST_TASKS` | `GET /v1/worklist/tasks` | List and filter tasks |
| Create task | `worklist.task.create` | `CAN_CREATE_WORKLIST_TASK` | `POST /v1/worklist/tasks` | Create new task |
| Edit task | `worklist.task.edit` | `CAN_EDIT_WORKLIST_TASK` | `PATCH /v1/worklist/tasks/{id}` | Modify task details |
| Delete task | `worklist.task.delete` | `CAN_DELETE_WORKLIST_TASK` | `DELETE /v1/worklist/tasks/{id}` | Remove task |
| Update task status | `worklist.task.update_status` | `CAN_UPDATE_TASK_STATUS` | `PATCH /v1/worklist/tasks/{id}/status` | Change task status |
| Reassign task | `worklist.task.reassign` | `CAN_REASSIGN_TASK` | `PATCH /v1/worklist/tasks/{id}/assignee` | Assign to different user |
| Create filter | `worklist.filter.create` | `CAN_CREATE_TASK_FILTER` | `POST /v1/worklist/filters` | Save custom task filter |
| Manage filters | `worklist.filter.manage` | `CAN_MANAGE_TASK_FILTERS` | `DELETE /v1/worklist/filters/{id}` | Edit/delete filters |
| View templates | `worklist.template.view` | `CAN_VIEW_TASK_TEMPLATES` | `GET /v1/worklist/templates` | List task templates |
| Use templates | `worklist.template.use` | `CAN_USE_TASK_TEMPLATES` | `POST /v1/worklist/tasks/from-template` | Create task from template |

---

## CHAT Module - Messaging & Discussions

| Operation | Scope | Action Constant | Backend Endpoint | Notes |
|-----------|-------|-----------------|------------------|-------|
| Create chat session | `chat.session.create` | `CAN_CREATE_CHAT_SESSION` | `POST /v1/chat-sessions` | Start new chat |
| View chat sessions | `chat.session.view` | `CAN_VIEW_CHAT_SESSIONS` | `GET /v1/chat-sessions` | List chats |
| Manage chat sessions | `chat.session.manage` | `CAN_MANAGE_CHAT_SESSIONS` | `PATCH /v1/chat-sessions/{id}` | Edit chat details |
| Archive chat | `chat.session.archive` | `CAN_ARCHIVE_CHAT_SESSION` | `POST /v1/chat-sessions/{id}/archive` | Archive chat |
| Delete chat | `chat.session.delete` | `CAN_DELETE_CHAT_SESSION` | `DELETE /v1/chat-sessions/{id}` | Permanently delete |
| Post message | `chat.message.post` | `CAN_POST_CHAT_MESSAGES` | `POST /v1/chat-sessions/{id}/messages` | Send message |
| Edit message | `chat.message.edit` | `CAN_EDIT_CHAT_MESSAGES` | `PATCH /v1/chat-sessions/{id}/messages/{msgId}` | Edit own messages |
| Delete message | `chat.message.delete` | `CAN_DELETE_CHAT_MESSAGES` | `DELETE /v1/chat-sessions/{id}/messages/{msgId}` | Remove message |
| Manage members | `chat.member.manage` | `CAN_MANAGE_CHAT_MEMBERS` | `POST /v1/chat-sessions/{id}/members` | Add/remove chat members |

---

## FAVORITES Module - Bookmarks

| Operation | Scope | Action Constant | Backend Endpoint | Notes |
|-----------|-------|-----------------|------------------|-------|
| Add favorite | `favorites.add` | `CAN_ADD_FAVORITES` | `POST /v1/favorites` | Star project, session, journey, etc |
| Remove favorite | `favorites.remove` | `CAN_REMOVE_FAVORITES` | `DELETE /v1/favorites/{id}` | Unstar resource |
| Manage favorites | `favorites.manage` | `CAN_MANAGE_FAVORITES` | `GET /v1/favorites` | View all favorites |

---

## AGENT Module - AI Agents & Tools

| Operation | Scope | Action Constant | Backend Endpoint | Notes |
|-----------|-------|-----------------|------------------|-------|
| View agents | `agent.view` | `CAN_VIEW_AGENTS` | `GET /v1/agents` | List available agents |
| Create agent | `agent.create` | `CAN_CREATE_AGENT` | `POST /v1/agents` | Create new agent |
| Edit agent | `agent.edit` | `CAN_EDIT_AGENT` | `PATCH /v1/agents/{id}` | Modify agent config |
| Delete agent | `agent.delete` | `CAN_DELETE_AGENT` | `DELETE /v1/agents/{id}` | Remove agent |
| Publish agent | `agent.publish` | `CAN_PUBLISH_AGENT` | `POST /v1/agents/{id}/publish` | Make agent public/available |
| Unpublish agent | `agent.unpublish` | `CAN_UNPUBLISH_AGENT` | `POST /v1/agents/{id}/unpublish` | Make agent private |
| Test agent | `agent.test` | `CAN_TEST_AGENT` | `POST /v1/agents/{id}/test` | Run test queries |
| Build agent | `agent.build` | `CAN_BUILD_AGENT` | `POST /v1/agents/{id}/build` | Build/compile agent |
| Rebuild agent | `agent.rebuild` | `CAN_REBUILD_AGENT` | `POST /v1/agents/{id}/rebuild` | Force rebuild |
| View config | `agent.config.view` | `CAN_VIEW_AGENT_CONFIG` | `GET /v1/agents/{id}/em-config` | View embedding model config |
| Edit config | `agent.config.edit` | `CAN_EDIT_AGENT_CONFIG` | `PATCH /v1/agents/{id}/em-config` | Modify embedding config |

---

## ARTIFACTS Module - File Management

| Operation | Scope | Action Constant | Backend Endpoint | Notes |
|-----------|-------|-----------------|------------------|-------|
| Upload artifact | `artifacts.upload` | `CAN_UPLOAD_ARTIFACTS` | `POST /v1/artifacts/upload` | Upload file |
| Download artifact | `artifacts.download` | `CAN_DOWNLOAD_ARTIFACTS` | `GET /v1/artifacts/{id}/download` | Download file |
| Delete artifact | `artifacts.delete` | `CAN_DELETE_ARTIFACTS` | `DELETE /v1/artifacts/{id}` | Remove file |
| Manage artifacts | `artifacts.manage` | `CAN_MANAGE_ARTIFACTS` | `GET /v1/artifacts` | List files |

---

## WORKSPACE Module - Workspace Administration

| Operation | Scope | Action Constant | Backend Endpoint | Notes |
|-----------|-------|-----------------|------------------|-------|
| Invite members | `workspace.member.invite` | `CAN_INVITE_WORKSPACE_MEMBERS` | `POST /v1/workspaces/{id}/members/invite` | Invite users to workspace |
| Remove members | `workspace.member.remove` | `CAN_REMOVE_WORKSPACE_MEMBERS` | `DELETE /v1/workspaces/{id}/members/{userId}` | Remove user from workspace |
| Manage members | `workspace.member.manage` | `CAN_MANAGE_WORKSPACE_MEMBERS` | `PATCH /v1/workspaces/{id}/members/{userId}` | Update member role/permissions |
| List members | `workspace.member.list` | `CAN_LIST_WORKSPACE_MEMBERS` | `GET /v1/workspaces/{id}/members` | View workspace members |
| View settings | `workspace.settings.view` | `CAN_VIEW_WORKSPACE_SETTINGS` | `GET /v1/workspaces/{id}/settings` | View workspace config |
| Edit settings | `workspace.settings.edit` | `CAN_EDIT_WORKSPACE_SETTINGS` | `PATCH /v1/workspaces/{id}/settings` | Modify workspace config |
| View audit log | `workspace.audit_log.view` | `CAN_VIEW_AUDIT_LOG` | `GET /v1/workspaces/{id}/audit-log` | View activity log |
| View billing | `workspace.billing.view` | `CAN_VIEW_BILLING` | `GET /v1/workspaces/{id}/billing` | View billing info |
| Manage billing | `workspace.billing.manage` | `CAN_MANAGE_BILLING` | `PATCH /v1/workspaces/{id}/billing` | Update billing settings |

---

## Implementation Pattern

### 1. Import Action Constants

```typescript
import { ACTION_NAMES } from '../workspace/actionScopeMapping';
```

### 2. Get Allowed Actions

```typescript
const allowedActions = useWorkspaceAllowedActions();
```

### 3. Check Permission Before Rendering

```typescript
{allowedActions.has(ACTION_NAMES.CAN_EDIT_PROJECT) && (
  <button onClick={handleEdit}>Edit Project</button>
)}
```

### 4. Two-Level Permission Check (Project + Workspace)

```typescript
const canEditThisProject = 
  projectCapabilities?.can_edit && 
  allowedActions.has(ACTION_NAMES.CAN_EDIT_PROJECT);

if (canEditThisProject) {
  // Allow edit
}
```

---

## How Permissions Flow

```
Control Plane /my-access API
         ↓
{ user_roles, scopes: { construct: ['project.metadata.view', 'session.canvas.edit'] } }
         ↓
workspaceAccess.ts → mapScopesToActions()
         ↓
{ 'can_view_project', 'can_edit_session_canvas' }
         ↓
useWorkspaceAllowedActions() hook
         ↓
Components check: allowedActions.has(ACTION_NAMES.CAN_EDIT_SESSION_CANVAS)
         ↓
UI renders or disables accordingly
```

---

## Legacy Scope Aliases

For backward compatibility, old abbreviated scope names are automatically expanded:

| Legacy Scope | Expands To |
|--------------|-----------|
| `project.v` | `project.metadata.view` |
| `project.e` | `project.metadata.edit` |
| `project.c` | `project.session.create`, `project.journey.create` |
| `s.view` | `session.canvas.view` |
| `j.edit` | `journey.canvas.edit` |
| `wl.create` | `worklist.task.create` |
| `ws.admin` | `workspace.settings.edit`, `workspace.member.manage` |

---

## FAQs

**Q: How do I add a new action?**
A: Add it to the appropriate MODULE_SCOPE_TO_UI_ACTIONS mapping, add the constant to ACTION_NAMES, and it's automatically available in all components.

**Q: What if CP returns an unknown scope?**
A: Unknown scopes are silently ignored. The system gracefully handles new scopes from CP without breaking.

**Q: Do I need to update components when adding new scopes?**
A: No. The architecture decouples scopes from components. Just update this file and redeploy—no component changes needed.

**Q: Can a scope enable multiple actions?**
A: Yes. For example, `project.c` enables both `can_create_session` and `can_create_journey`. One scope can have multiple actions.

**Q: Can multiple scopes enable the same action?**
A: Yes. The system uses a Set to deduplicate, so overlapping scopes work correctly.

---

## Related Files

- **[actionScopeMapping.ts](./actionScopeMapping.ts)** — Core implementation
- **[workspaceAccess.ts](./workspaceAccess.ts)** — CP integration and state management
- **[useWorkspaceAllowedActions.ts](../hooks/useWorkspaceAllowedActions.ts)** — React hook for components
- **[permissionUtils.ts](../utils/permissionUtils.ts)** — Permission helper functions

