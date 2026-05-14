# RBAC Web Implementation Handoff (RIAI-4462 to RIAI-4469)

Status: Working draft for manager and UI lead handoff.

## What Was Implemented Now

### Backend

- Added RBAC role options endpoint for authenticated clients at GET /v1/rbac/roles/options.
- Updated GET /v1/projects/roles to return dynamic project roles from RBAC tables with legacy fallback.
- Updated project authorization to use RBAC permission evaluation first at project scope.
- Added fallback to legacy owner, editor, and member mapping only when project permission keys are not defined for the tenant.

### Web

- Replaced hardcoded project team role dropdown options with dynamic options from RBAC using scope_type=project.
- Removed hardcoded role whitelist filtering in project configuration.
- Updated owner detection to semantic owner matching instead of exact label matching.

## Important Constraints Still in Place

- Step-level assignment still uses worklist task types rather than RBAC role entities.
- Full RBAC-driven activity execution still needs dedicated execution-role modeling.

## Scope Coverage vs Stories

### RIAI-4462

- Dynamic role options are exposed for UI.
- Project authorization supports RBAC permission checks.
- Remaining work includes identity bootstrap, policy-group assignment, and AD-group hard-block filtering.

### RIAI-4464

- Existing behavior still enforces owner-only session access in current APIs.
- Recommended next step is central session 404 masking assertions across session endpoints.

### RIAI-4465

- Project permission checks now use RBAC first with compatibility fallback.
- Remaining work includes splitting project.member.manage into more granular permissions if needed later.

### RIAI-4466 and RIAI-4467

- Not fully implemented in this iteration.
- Needed next are journey and activity permission checks plus execution action mapping.

### RIAI-4469

- Project authorization now differentiates 404 invisibility from 403 action denial in RBAC mode.
- Remaining work is to apply the same pattern across journey and activity surfaces.

## UI Lead Action Items

- Use GET /v1/rbac/roles/options for role dropdowns.
- Avoid static role-label checks in components.
- Drive restrictions from permission checks.
- Hide unauthorized controls instead of disabling them.
- Add a capability bootstrap layer that evaluates permission keys for the current scope.

## Manager Summary

- Platform direction is moving from hardcoded role labels to tenant-configurable RBAC in API and UI.
- Project scope now has working RBAC-first enforcement.
- Journey and activity execution plus policy-group and AD hard-block behavior remain the major pending slices.

## UI Handoff: Project Access Restriction (RIAI-4465)

This section is the implementation guide for the three project roles: Project Owner, Project Editor, and Project Member.

Restriction must be permission driven, not display-name driven.

### Authentication Model for Web

- Web uses the BFF cookie-backed session flow.
- Browser requests must use credentials include.
- Browser code must not send Authorization bearer tokens.
- Existing authFetch already removes Authorization and sends cookies.

### Backend Permission Keys for Project Scope

- project.metadata.view
- project.metadata.edit
- project.member.manage
- project.archive
- project.delete

### APIs the UI Should Use

#### Get Project Details

- Method: GET
- URL: /v1/projects/{project_id}
- Browser request: credentials include
- Expected response: 200 when visible, 404 when not visible

#### Update Project Metadata

- Method: PUT
- URL: /v1/projects/{project_id}
- Browser request: credentials include
- Header: Content-Type: application/json
- Minimal body example: { "description": "Updated by UI" }
- Expected response: 200 when allowed, 403 when visible but not allowed, 400 for validation issues

#### Update Project Team Members

- Method: PUT
- URL: /v1/projects/{project_id}
- Browser request: credentials include
- Header: Content-Type: application/json
- Include team_members in body when changing members
- Expected response: 200 when allowed, 403 when not allowed

#### Archive Project Action

- Method: DELETE
- URL: /v1/projects/{project_id}
- Browser request: credentials include
- Expected response: 204 when allowed, 403 when visible but not allowed

#### Restore Archived Project

- Method: POST
- URL: /v1/projects/{project_id}/restore
- Browser request: credentials include
- Expected response: 200 when allowed, 403 when not allowed

#### Evaluate Runtime Capability

- Method: POST
- URL: /v1/rbac/evaluate
- Browser request: credentials include
- Header: Content-Type: application/json
- Payload fields: permission_key, scope_type, scope_id
- Response fields: allowed, tenant_id, user_id, permission_key, scope_type, scope_id, matched_role_keys, reason

### Suggested Role to Permission Mapping

#### Project Owner

- Allowed: project.metadata.view
- Allowed: project.metadata.edit
- Allowed: project.member.manage
- Allowed: project.archive
- Allowed: project.delete

#### Project Editor

- Allowed: project.metadata.view
- Allowed: project.metadata.edit
- Allowed: project.member.manage
- Denied: project.archive
- Denied: project.delete

#### Project Member

- Allowed: project.metadata.view
- Denied: project.metadata.edit
- Denied: project.member.manage
- Denied: project.archive
- Denied: project.delete

### UI Action Restriction Matrix

#### Open Project Page

- Required permission: project.metadata.view
- UI behavior: if GET returns 404, route to not found page

#### Edit General Details

- Required permission: project.metadata.edit
- UI behavior: hide edit and save controls when denied

#### Add or Remove Team Members

- Required permission: project.member.manage
- UI behavior: hide add member, remove member, and role change controls when denied

#### Archive Project

- Required permission: project.delete
- UI behavior: render archive action only when allowed

#### Restore Project

- Required permission: project.archive
- UI behavior: render restore action only when allowed

### Recommended Frontend Flow

- On project page load, call GET /v1/projects/{project_id} first.
- If GET returns 404, stop and route to not found.
- If GET returns 200, call POST /v1/rbac/evaluate for project.metadata.edit, project.member.manage, project.delete, and project.archive.
- Build capability flags named canEditMetadata, canManageMembers, canDeleteProject, and canRestoreProject.
- Drive UI visibility from those capability flags.
- Never rely on role display text for authorization.

### Example Evaluate Checks

#### Owner Session

- permission_key: project.delete
- scope_type: project
- scope_id: {project_id}
- Expected result: allowed true

#### Editor Session

- permission_key: project.delete
- scope_type: project
- scope_id: {project_id}
- Expected result: allowed false

#### Member Session

- permission_key: project.metadata.edit
- scope_type: project
- scope_id: {project_id}
- Expected result: allowed false

### Error Handling Contract for UI

- 404 from GET /v1/projects/{project_id} means not visible resource. Show not found state.
- 403 from action APIs means visible resource but unauthorized action. Show action-level permission message.
- 400 from update APIs means validation issue. Show backend detail in form errors.
