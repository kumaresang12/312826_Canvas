# RBAC Project Access UI and QA Checklist

Status: Ready for UI developer and QA handoff.

Use this checklist for RIAI-4465 validation of project access restrictions for Project Owner, Project Editor, and Project Member.

## Preconditions

- One project exists in the same tenant as the test users.
- Backend RBAC permissions are configured for project scope.
- Project-scope role assignments are created for the target project.
- UI uses the BFF cookie-backed authentication model.
- UI hides unauthorized actions instead of disabling them.

## Required Project Permissions

- project.metadata.view
- project.metadata.edit
- project.member.manage
- project.archive
- project.delete

## Capability Matrix

| Role | View Project | Edit Metadata | Manage Members | Archive Project | Restore Project |
| --- | --- | --- | --- | --- | --- |
| Project Owner | Yes | Yes | Yes | Yes | Yes |
| Project Editor | Yes | Yes | Yes | No | No |
| Project Member | Yes | No | No | No | No |

## API Calls the UI Must Rely On

- GET /v1/projects/{project_id}
- POST /v1/rbac/evaluate
- PUT /v1/projects/{project_id}
- DELETE /v1/projects/{project_id}
- POST /v1/projects/{project_id}/restore

## Standard Browser Request Shape

- Use credentials include on browser requests.
- Do not add Authorization header from browser code.
- Use Content-Type: application/json for POST and PUT requests.

## UI Developer Checklist

- On page load, call GET /v1/projects/{project_id} before rendering protected actions.
- Use authFetch so the browser sends the HttpOnly session cookie automatically.
- If GET returns 404, route to not found page.
- After successful GET, evaluate project.metadata.edit, project.member.manage, project.delete, and project.archive using POST /v1/rbac/evaluate.
- Build capability flags named canEditMetadata, canManageMembers, canDeleteProject, and canRestoreProject.
- Show or hide action controls based on capability flags.
- Do not use role display labels for authorization decisions.
- If action API returns 403, show a permission toast and optionally refresh capabilities.
- If action API returns 400, show validation feedback inline.

## Example Evaluate Request

URL: /v1/rbac/evaluate

Method: POST

Browser request: credentials include

Body:

```json
{
  "permission_key": "project.member.manage",
  "scope_type": "project",
  "scope_id": "{project_id}"
}
```

## Example Evaluate Response

```json
{
  "allowed": true,
  "tenant_id": "tenant-1",
  "user_id": "user-123",
  "permission_key": "project.member.manage",
  "scope_type": "project",
  "scope_id": "project-uuid",
  "matched_role_keys": ["project-editor"],
  "reason": "allowed"
}
```

## Owner Checklist

- Login as Project Owner and complete normal BFF login so cookie session exists.
- Open project page. Expected result: page loads successfully.
- Verify metadata edit controls are visible.
- Verify team member add, remove, and role change controls are visible.
- Save a metadata change. Expected result: PUT /v1/projects/{project_id} returns 200.
- Add or remove a project member. Expected result: PUT /v1/projects/{project_id} with team_members returns 200.
- Archive the project. Expected result: DELETE /v1/projects/{project_id} returns 204.
- Restore the project. Expected result: POST /v1/projects/{project_id}/restore returns 200.

## Editor Checklist

- Login as Project Editor and complete normal BFF login so cookie session exists.
- Open project page. Expected result: page loads successfully.
- Verify metadata edit controls are visible.
- Verify team member management controls are visible.
- Verify archive or delete controls are not visible.
- Save a metadata change. Expected result: PUT /v1/projects/{project_id} returns 200.
- Add or remove a project member. Expected result: PUT /v1/projects/{project_id} with team_members returns 200.
- Attempt archive through direct API or forced UI action. Expected result: DELETE /v1/projects/{project_id} returns 403.
- Attempt restore through direct API or forced UI action. Expected result: POST /v1/projects/{project_id}/restore returns 403.

## Member Checklist

- Login as Project Member and complete normal BFF login so cookie session exists.
- Open project page. Expected result: page loads successfully.
- Verify metadata edit controls are not visible.
- Verify team member management controls are not visible.
- Verify archive or delete controls are not visible.
- Attempt metadata edit through direct API or forced UI action. Expected result: PUT /v1/projects/{project_id} returns 403.
- Attempt team member update through direct API or forced UI action. Expected result: PUT /v1/projects/{project_id} with team_members returns 403.
- Attempt archive through direct API or forced UI action. Expected result: DELETE /v1/projects/{project_id} returns 403.

## Outsider Visibility Check

- Login as a user without project assignment and complete normal BFF login so cookie session exists.
- Open project page URL directly. Expected result: GET /v1/projects/{project_id} behaves as 404.
- UI should route to not found page.
- UI should not show a permission denied banner for initial page load.

## Error Handling Rules

- 404 on GET project means resource is not visible.
- 403 on action API means resource is visible but action is not allowed.
- 400 means payload is invalid and should surface validation messaging.

## Signoff Criteria

- Owner can perform all project actions.
- Editor can edit metadata and manage members only.
- Member can view only.
- Outsider receives 404 on project read.
- UI hides unauthorized actions instead of disabling them.
- Direct API attempts still enforce backend permissions correctly.
