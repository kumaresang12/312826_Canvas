# RBAC UI Developer Copy-Paste Note

Use this note directly for UI developer handoff.

We now need project access restriction in UI based on backend RBAC permissions, not hardcoded role labels.

## Authentication Model

- Web is BFF cookie-based.
- Browser requests must use credentials include.
- Browser code must not send Authorization bearer tokens.
- Existing authFetch already removes Authorization and sends cookies.

## Roles in Current Backend Model

- Project Owner
- Project Editor
- Project Member

## Project Permission Model

- project.metadata.view
- project.metadata.edit
- project.member.manage
- project.archive
- project.delete

## Expected Behavior by Role

### Project Owner

- Can open project page.
- Can edit metadata.
- Can manage team members.
- Can archive project.
- Can restore archived project.

### Project Editor

- Can open project page.
- Can edit metadata.
- Can manage team members.
- Cannot archive project.
- Cannot delete project action.
- Cannot restore archived project.

### Project Member

- Can open project page.
- Cannot edit metadata.
- Cannot manage team members.
- Cannot archive project.
- Cannot restore archived project.

## APIs to Use from UI

### GET /v1/projects/{project_id}

- Purpose: load page and determine if project is visible.
- Browser request: credentials include.
- If 200: render page.
- If 404: route to not found page.

### POST /v1/rbac/evaluate

- Purpose: build capability map for project actions.
- Browser request: credentials include.
- Header: Content-Type: application/json.
- Example payload:

```json
{
  "permission_key": "project.member.manage",
  "scope_type": "project",
  "scope_id": "{project_id}"
}
```

- Evaluate these permission keys:
  - project.metadata.edit
  - project.member.manage
  - project.delete
  - project.archive

### PUT /v1/projects/{project_id}

- Purpose: edit metadata or update team members.
- Browser request: credentials include.
- Header: Content-Type: application/json.

### DELETE /v1/projects/{project_id}

- Purpose: archive project.
- Browser request: credentials include.

### POST /v1/projects/{project_id}/restore

- Purpose: restore archived project.
- Browser request: credentials include.

## Recommended Frontend Implementation

- On project page load call GET /v1/projects/{project_id}.
- If GET returns 404 show not found page.
- If GET returns 200 call POST /v1/rbac/evaluate for the four project permissions.
- Build local flags named canEditMetadata, canManageMembers, canDeleteProject, and canRestoreProject.
- Show or hide controls based on those flags.
- Do not use role display text for authorization logic.

## UI Restrictions Required

### If canEditMetadata is false

- Hide edit button.
- Hide save button.
- Keep page read-only.

### If canManageMembers is false

- Hide add member button.
- Hide remove member button.
- Hide role dropdown change action.

### If canDeleteProject is false

- Hide archive or delete action.

### If canRestoreProject is false

- Hide restore action in archived project screen.

## Error Handling Rules

- 404 from GET project means resource is not visible. Show not found page.
- 403 from action APIs means visible resource but unauthorized action. Show action-level permission toast.
- 400 from action APIs means validation issue. Show backend message in form error state.

## Important Note

- UI restriction is for usability only.
- Backend remains source of truth and already enforces permission checks.
- Even if a user forces API calls manually, backend should still return 403 or 404 correctly.
