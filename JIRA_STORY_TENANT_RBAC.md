# JIRA Story: Tenant-Level RBAC Implementation for Canvas

## Story Title
**Implement Tenant-Level RBAC with Dynamic Scope-Based Access Control**

---

## Story Type
**Epic / Feature**

---

## Story Description

Implement a tenant-level role-based access control (RBAC) system for Canvas Web and Backend, integrated with Control Plane (CP) for dynamic scope management and OPA for authorization enforcement. The system should support dynamic permission updates without code changes when scopes are modified in Control Plane.

---

## Business Context

Canvas requires a robust, tenant-aware authorization system where:
- Users belong to tenants and workspaces
- Permissions are defined as scopes (e.g., `project.metadata.view`, `project.delete`)
- Scopes are assigned to roles in Control Plane
- Users inherit scopes based on their role assignments
- Canvas UI and backend must enforce these scopes dynamically
- Permission changes in CP automatically apply to Canvas without redeployment

---

## User Stories

### Story 1: Frontend - Dynamic Scope-Based Permission Gating

**As a** Canvas user  
**I want** to see UI elements (buttons, menus) based on my assigned scopes from Control Plane  
**So that** I can only interact with features I have permission to access

#### Acceptance Criteria
- [x] Frontend fetches scopes from CP `/my-access` API (via backend BFF wrapper)
- [x] Scopes are mapped to UI actions dynamically (no hardcoded role mappings)
- [x] Story 1 target surfaces check `allowedActions` Set before rendering interactive elements (broader web sweep tracked in Story 6)
- [x] When CP changes scopes, UI mapping layer can reflect changes without code deployment
- [x] Workspace context is maintained across sessions (workspace_id stored in state)
- [x] Role information is available for team member selection dropdowns
- [x] Project creation is gated by workspace scope `project.create` via `ACTION_NAMES.CAN_CREATE_PROJECT`

#### Technical Details
```
Flow:
1. User logs in → GET /auth/me → extract email & tenant
2. User selects workspace → Call /workspaces/my → select workspace_id
3. Frontend fetches → GET /workspaces/{id}/my-access/{email}
   Response: { user_roles: [{role_id, role_name}], scopes: {construct: []} }
4. Map scopes → UI actions using centralized actionScopeMapping
5. Store in Zustand: { workspace_id, role_id, scopes, email }
6. Components use: if (allowedActions.has(ACTION_NAMES.CAN_EDIT_PROJECT))
```

**Definition of Done:**
- [x] `useWorkspaceAllowedActions` hook integrated with workspace access state
- [x] Scopes stored in workspace access state and exposed as `allowedActions`
- [x] Example gating implemented: Projects and Sidebar create/edit/archive flows use `allowedActions`
- [x] `CAN_CREATE_PROJECT` introduced and enforced for project creation entry points
- [x] Validation completed in local and test environment for scope mapping + gated entry points
- [x] Remaining all-surface gating explicitly deferred to Story 6 by design

**Story 1 Update (Current Status):**
- Completed in this story:
   - Added `project.create` → `can_create_project` mapping in `actionScopeMapping.ts`
   - Added `ACTION_NAMES.CAN_CREATE_PROJECT`
   - Gated "Create Project" in Projects page, Sidebar, and Home quick action path
   - Added unit test coverage for `project.create` mapping
- Remaining scope moved to Story 6:
   - Close all remaining ungated mutating action surfaces in web components/pages

---

### Story 2: Backend - Middleware-Based OPA Authorization Enforcement

**As a** Backend service  
**I want** to call external OPA service to authorize each API request  
**So that** unauthorized operations are denied at the API level

#### Acceptance Criteria
- [x] Backend middleware intercepts Canvas API requests, excluding explicitly allowed public/auth/health paths
- [x] For each request, middleware extracts user context (email, workspace_id, role_id, scopes)
- [x] Middleware calls OPA decide API with request details
- [x] OPA returns allow/deny decision
- [x] If denied, endpoint returns 403 Forbidden with reason
- [x] If allowed, request proceeds normally
- [x] Authorization call includes trace_id for audit trail
- [x] OPA service unavailability is handled gracefully (fail closed)

#### Technical Details
```
OPA Decision Request:
POST /v1/policies/decide
{
  "data": {
    "jwt": {
      "azp": "canvas-web-core",
      "aud": ["canvas-backend-core"],
      "sub": "user-id",
      "email": "user@example.com"
    },
    "api": {
      "uri": "/v1/projects/123",
      "verb": "PATCH"
    },
    "access_context": {
      "category": "workspaces",
      "id": "workspace-id",
      "action": "project.metadata.edit",
      "role": "role-id"
    }
  }
}

Response:
{
  "result": {
    "decision": "allow|deny",
    "reasons": [],
    "tenant_id": "tenant-id",
    "policy_version": "v1.0.0",
    "timestamp": 1784871071517951767
  }
}
```

**Definition of Done:**
- [x] Backend middleware implemented (FastAPI)
- [x] OPA integration module with timeout/fail-closed behavior
- [x] Test coverage verifies deny behavior when access is not allowed
- [x] Test coverage verifies allow behavior when access is allowed
- [x] Decision context includes trace metadata for downstream auditability

**Story 2 Update (Current Status):**
- Added centralized OPA authorization middleware in backend request flow
- Added middleware skip handling for public/auth endpoints and all health subpaths
- Added focused middleware tests for allow, deny, fail-closed, and health bypass behavior

---

### Story 3: Centralized Scope-Action Mapping for Web

**As a** Frontend developer  
**I want** a single, centralized mapping of scopes to UI actions  
**So that** UI components can dynamically enable/disable based on Control Plane scopes

#### Acceptance Criteria
- [x] Centralized scope-to-action mapping exists in web/src/workspace/
- [x] Mapping is scope-driven (not role-driven)
- [x] Maps scope keys (e.g., `project.metadata.view`) to UI action names (e.g., `can_view_project`)
- [x] Supports dynamic updates when CP changes scopes
- [x] Maintains backward compatibility with legacy scope aliases
- [x] Easily extensible for new modules (SESSION, JOURNEY, WORKLIST, etc.)
- [x] Components import ACTION_NAMES constants and use allowedActions Set

#### Example
```typescript
// scope from CP
const scope = 'project.metadata.view'

// maps to UI action
const action = ACTION_NAMES.CAN_VIEW_PROJECT

// component checks
if (allowedActions.has(action)) {
  return <EditButton />
}
```

**Definition of Done:**
- [x] Verified: `actionScopeMapping.ts` has PROJECT module complete
- [x] Test: mapScopesToActions(['project.metadata.view']) returns Set with correct actions
- [x] Documentation: How to add new modules to the mapping

**Story 3 Update (Current Status):**
- Centralized scope-to-action mapping is active in `web/src/workspace/actionScopeMapping.ts`
- Legacy alias handling remains supported for backward compatibility
- Unit coverage verifies canonical project scopes, aliases, and unknown-scope safety

---

### Story 4: Scope-API Mapping Documentation for Control Plane Team

**As a** Control Plane team  
**I want** a comprehensive document mapping Canvas web actions to backend API endpoints  
**So that** I can configure OPA policies and scopes correctly

#### Acceptance Criteria
- [x] Document exists: `web/src/workspace/SCOPE_API_MAPPING.md`
- [x] For each web action, document lists all API endpoints it calls
- [x] Each endpoint shows: Method, Path, Path Parameters, Query Parameters
- [x] Document includes required scope for each endpoint
- [x] Document is organized by module (PROJECT, SESSION, JOURNEY, etc.)
- [x] Document includes request/response format examples
- [x] CP team can use this to configure OPA policies without additional questions

#### Document Structure
```
Module: PROJECT
Action: CAN_EDIT_PROJECT
  └─ API Endpoints:
     ├─ PATCH /v1/projects/{id}
     ├─ PATCH /v1/projects/{id}/name
     └─ PATCH /v1/projects/{id}/description
  └─ Required Scopes: project.metadata.edit
  └─ Path Params: id
  └─ Query Params: (none)
```

**Definition of Done:**
- [x] Complete for PROJECT module
- [x] Consolidated into a single canonical file to avoid duplicate maintenance
- [x] Shared in a format suitable for CP and OPA policy configuration
- [x] Used as the canonical scope-to-endpoint reference

**Story 4 Update (Current Status):**
- Consolidated workspace authorization documentation into `web/src/workspace/SCOPE_API_MAPPING.md`
- Removed duplicate overlapping workspace docs so the CP handoff stays in one file
- Included response contract, scope/action context, and endpoint mapping tables

---

### Story 5: Team Member Selection with Dynamic Role Filtering

**As a** Project owner  
**I want** the team member selection dropdown to show only roles/permissions that the current user can assign  
**So that** I can only add team members with roles I have authority over

#### Acceptance Criteria
- [x] When adding team members to a project, show user selection
- [x] Fetch available project roles and role descriptions for the dropdown
- [x] Filter roles: only show roles the current user can assign
- [x] Project creation still results in a single owner for the project
- [x] For Project Owner role → show only Member and Editor roles in the assignable dropdown
- [x] For Project Editor role → show only Member and Editor roles
- [x] For Project Member role → show only Member role
- [x] Display role capabilities in dropdown (e.g., "Editor - Can edit project metadata")

#### Role Mapping Example
```
Role ID: c2000000-0000-4000-8000-000000000001 (Project Owner)
├─ Can assign in dropdown: Member, Editor roles
├─ Owner is assigned only at project creation time and remains a single locked owner per project
├─ Scopes: project.metadata.view, .edit, .delete, .member.manage, .session.create, .journey.create, .view_all

Role ID: c2000000-0000-4000-8000-000000000002 (Project Editor)
├─ Can assign: Member, Editor roles
├─ Scopes: project.metadata.view, .edit, .member.manage, .session.create, .journey.create

Role ID: c2000000-0000-4000-8000-000000000003 (Project Member)
├─ Can assign: Member role only
├─ Scopes: project.metadata.view, .session.create, .journey.create
```

**Definition of Done:**
- [x] Team member component fetches available project roles and descriptions
- [x] Roles filtered based on the current user's authoritative project role
- [x] Dropdown shows role name and description
- [x] Test: Project Member can only assign Member role
- [x] Test: Project Owner does not see Owner in the assignable dropdown and can assign Editor/Member

**Story 5 Update (Current Status):**
- `TeamMembersManager` now uses the project's authoritative `permissions.role` to filter assignable roles
- Role dropdown descriptions come from backend project role metadata
- Owner remains a dedicated locked row and is not exposed as an assignable dropdown option
- Focused helper and UI tests validate the role matrix and dropdown rendering

---

### Story 6: Web - Gate Remaining Ungated Action Surfaces

**Execution Order:** Start after Stories 1-5 are completed.

**As a** Canvas user  
**I want** all mutating UI actions in web to be consistently guarded by allowed-action checks  
**So that** unauthorized users cannot trigger restricted operations from any entry point

#### Acceptance Criteria
- [x] Audit all mutating actions (create, update, delete, archive, publish, invite, remove, manage)
- [x] Add `useWorkspaceAllowedActions` + `ACTION_NAMES` checks to every mutating action surface
- [x] Disable or hide unauthorized buttons, menu items, and context actions
- [x] Ensure no alternate navigation path bypasses gating
- [x] Align action gates with `SCOPE_API_MAPPING.md` and `actionScopeMapping.ts`
- [~] Add/extend tests for high-risk surfaces (project config, agent creation, worklist, collaboration) - existing focused suites pass; broader surface tests still to be expanded
- [x] Publish final audit report showing gated files and any deliberate exceptions

#### Candidate Surface List (initial audit)
- [x] `web/src/components/agent-creation/*`
- [x] `web/src/components/project-configuration/*`
- [x] `web/src/components/WorklistView.tsx`
- [x] `web/src/components/InviteTeamDropdown.tsx`
- [~] `web/src/components/NotificationCenter/*` (notification-state actions retained; no backend mutation endpoints currently wired)
- [~] `web/src/components/Canvas.tsx` and `web/src/components/AppShell.tsx` (chat session create path gated in shell/page bootstrap; no additional unguarded backend mutators identified in this pass)
- [x] `web/src/pages/AgentsPage.tsx`, `web/src/pages/FavoritesPage.tsx`, `web/src/pages/JourneyPage.tsx`, `web/src/pages/PromptLibrary.tsx`

**Definition of Done:**
- [x] Zero ungated mutating action surfaces remain (except documented approved exceptions)
- [x] Regression tests pass for updated web modules
- [ ] Story 1 can be marked fully complete after Story 6 sign-off

**Story 6 Update (Current Status):**
- Added action mapping `worklist.template.manage -> CAN_MANAGE_TASK_TEMPLATES` in `actionScopeMapping.ts`
- Gated mutating actions in: `AgentsPage`, `CreateAgentPage`, `ProjectConfigurationTabs`, `WorklistView`, `PromptLibrary`, `FavoritesPage`, `InviteTeamDropdown`, `AppShell`, and `JourneyPage`
- Enforced UX behavior via disabled controls and permission toasts/warnings where applicable
- Validation run:
   - `pnpm vitest run src/components/TeamMembersManager.test.ts src/components/TeamMembersManager.ui.test.tsx`
   - `pnpm vitest run src/pages/PromptLibrary.test.ts src/workspace/actionScopeMapping.test.ts`
   - all above suites passed
- Documented exceptions:
   - `NotificationCenter` actions currently operate on client-side notification state and invite response helpers; no additional backend mutating endpoints discovered in this pass

---

## Implementation Breakdown

### Frontend (web/construct-ui)
1. **Update useWorkspaceAllowedActions Hook**
   - Call CP `/my-access` API
   - Extract scopes from response
   - Map scopes to actions using actionScopeMapping

2. **Update Workspace Store (Zustand)**
   - Store workspace_id, role_id, user_roles, scopes
   - Persist across navigation

3. **Update Components**
   - Project header: Show edit/delete/archive buttons based on scopes
   - Team member dialog: Filter roles based on current user's permissions
   - Session/Journey pages: Show actions based on scopes

4. **API Integration**
   ```typescript
   // In API service or hook
   const scopes = await getMyAccess(workspaceId, userEmail)
   const allowedActions = mapScopesToActions(scopes.construct)
   return allowedActions
   ```

### Backend (canvas-backend)
1. **Create OPA Integration Module**
   - `backend/app/middleware/opa_decision.py`
   - Function: `check_opa_decision(request_context)`
   - Calls: `POST /v1/policies/decide`
   - Returns: allow/deny decision

2. **Create Authorization Middleware**
   - `backend/app/middleware/authorize.py`
   - Intercepts all Canvas API requests
   - Extracts user context from JWT and headers
   - Calls OPA decision
   - Enforces result (403 if denied)

3. **Update Environment Configuration**
   - Add: `OPA_SERVICE_URL`
   - Add: `OPA_TIMEOUT`
   - Add: `OPA_TRACE_ENABLED`

4. **Add Audit Logging**
   - Log all authorization decisions
   - Include audit_id from OPA response
   - Track: user, action, resource, decision, timestamp

### Documentation
1. **Finalize SCOPE_API_MAPPING.md**
   - Complete mapping of all web actions to API endpoints
   - Provide to CP and OPA teams

2. **Update OPA_INTEGRATION.md**
   - Add implementation examples for specific endpoints
   - Add error handling patterns

3. **Create IMPLEMENTATION_GUIDE.md**
   - Step-by-step guide for onboarding new modules
   - Examples: Adding JOURNEY module, SESSION module, etc.

---

## Acceptance Criteria (Overall)

- [ ] Frontend fetches and stores scopes from CP on user login
- [ ] UI actions are determined dynamically from CP scopes
- [ ] Backend middleware intercepts all requests and calls OPA
- [ ] OPA decides allow/deny based on user scopes and action
- [ ] Unauthorized requests return 403 with reason
- [ ] No hardcoded role-to-action mappings (dynamic via CP)
- [ ] Permission changes in CP apply immediately to Canvas
- [ ] Team member selection respects user's assignable roles
- [ ] Audit trail captures all authorization decisions
- [ ] Tests cover happy path and denial scenarios
- [ ] Documentation complete for CP and OPA teams

---

## Dependencies

- Control Plane service running with `/my-access` endpoint
- External OPA service running with `/v1/policies/decide` endpoint
- Bearer token authentication working end-to-end

---

## Non-Functional Requirements

- **Performance:** OPA decision should complete in <100ms (P95)
- **Availability:** If OPA unavailable, fail closed (deny all)
- **Auditability:** All authorization decisions logged with trace_id
- **Extensibility:** Easy to add new modules and scopes
- **Backward Compatibility:** Legacy scope aliases supported during transition

---

## Estimations

| Component | Story Points | Timeline |
|-----------|--------------|----------|
| Frontend - Scope fetching & mapping | 8 | 1 week |
| Frontend - Component updates | 5 | 3 days |
| Frontend - Team member filtering | 5 | 3 days |
| Backend - OPA middleware | 8 | 1 week |
| Backend - Audit logging | 3 | 2 days |
| Testing & QA | 8 | 1 week |
| Documentation & handoff | 3 | 2 days |
| **Total** | **40** | **4 weeks** |

---

## Success Metrics

- [ ] All Canvas operations respect CP scopes
- [ ] UI reflects permission changes within 1 minute of CP update
- [ ] No unauthorized API calls succeed
- [ ] 95%+ authorization decisions complete in <100ms
- [ ] 100% of audit trails captured
- [ ] CP and OPA teams can configure new scopes without Canvas code changes

---

## Related Documents

- [OPA_INTEGRATION.md](backend/OPA_INTEGRATION.md) - Backend OPA integration guide
- [CP_API_MAPPING.md](web/src/workspace/CP_API_MAPPING.md) - Web action to API mapping
- [actionScopeMapping.ts](web/src/workspace/actionScopeMapping.ts) - Scope to UI action mapping
- [CP_INTEGRATION_GUIDE.md](web/src/workspace/CP_INTEGRATION_GUIDE.md) - CP integration overview

---

## Notes for Story Refinement

1. **Role Assignment Logic:** Clarify if role hierarchy is determined by CP or Canvas
2. **Scope Caching:** Define cache invalidation strategy (TTL vs event-based)
3. **OPA Retry Strategy:** Define retry logic if OPA is temporarily unavailable
4. **Audit Storage:** Clarify where audit logs are stored (database, external service)
5. **Testing Environment:** Ensure test/staging OPA instances available for development

