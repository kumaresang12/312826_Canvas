# RBAC & Governance — Canvas Implementation (Final)

> **Status:** Canvas-level implementation plan. Interim solutions marked (◆). Full Tenant Admin UI deferred but data model supports future integration.

---

## 1. The 2 Governance Layers (build all 2, independently)

| Layer | What It Controls | Example | Who Configures |
|---|---|---|---|
| **1. RBAC** | Who can do what within each scope | Alice is Journey Owner for Journey #7 | Owners at each scope |
| **2. Session Model** | The user's private workspace — never shared | Alice's session history never visible to Bob | Self-created, never assigned |

---

## 2. Permission Resolution Hierarchy

Permissions are evaluated in **3 levels** from broadest to most restrictive. Lower levels can only **restrict** — they cannot grant capabilities not available at a higher level.

```
LEVEL 1: PROJECT SCOPE (ScopedRoleAssignment at project)
├─ Owner / Editor / Member
└─ No role grants access to another user's session

LEVEL 2: JOURNEY SCOPE (ScopedRoleAssignment at journey)
├─ Journey Owner / Phase Owner / Activity Owner / Executor / Reviewer
├─ Scoped to this journey only — user is Reviewer here, Owner elsewhere
└─ No role grants access to another user's session

LEVEL 3: ACTIVITY SCOPE (ScopedRoleAssignment at activity)
├─ Executor / Reviewer for a specific activity only
├─ Activity context injected into assigned user's own session
└─ Most restrictive level

OUTSIDE HIERARCHY: SESSION
├─ Always private to the creator
├─ Not evaluated in permission resolution
└─ No role at any level grants access to another user's session
```

**Example:** Alice is a Reviewer in Journey #7, Activity #3.
- Level 1: Alice is a member of the project with a scoped role
- Level 2: Alice can only be Reviewer in Journey #7 (cannot edit journey)
- Level 3: Alice receives Activity #3 context and can approve/reject outputs
- Session: Alice's chat history remains private; she cannot see other activity members' sessions

---

## 3. Role Hierarchy

```
PLATFORM ADMIN (Re.ai ops) ✗ Out of Scope
  └── TENANT ADMIN (client) ✗ Out of Scope
        └── PLATFORM USER (everyone else) ✓ Canvas scope
              │
              ├── Project: Owner / Editor / Member
              ├── Journey: Journey Owner / Phase Owner / Activity Owner / Executor / Reviewer
              └── Activity: Owner / Executor / Reviewer

Key: ✗ = Out of Scope (deferred to full admin UI)
     ✓ = Implement in canvas
```

---

## 4. Project-Scope Permissions

When a user is added to a project, they receive one of these roles:

| Action | Owner | Editor | Member |
|---|---|---|---|
| Edit project metadata (name, description, files) | ✓ | ✓ | ✗ |
| Add/remove team members | ✓ | ✓ (not Owner) | ✗ |
| Create journeys in project | ✓ | ✓ | ✓ |
| Delete/archive project | ✓ | ✗ | ✗ |
| See all journeys in project | ✓ | only assigned | only assigned |
| View other members' sessions | ✗ | ✗ | ✗ |

**Key Rules:**
- Project Owner is unique — cannot be removed without explicit transfer
- Editor can add other users as Editor or Member (not Owner)
- Member can create sessions and journeys but cannot manage project settings
- **No role ever grants access to another user's session** — this is absolute

---

## 5. Journey-Scope Permissions

When a user is assigned to a journey, they receive one of these roles:

| Action | Journey Owner | Phase Owner | Activity Owner | Executor | Reviewer |
|---|---|---|---|---|---|
| Edit journey structure | ✓ | ✗ | ✗ | ✗ | ✗ |
| Assign roles (all) | ✓ | phase only | own activity only | ✗ | ✗ |
| Edit activity config | ✓ | phase only | ✓ | ✗ | ✗ |
| Add activity context | ✓ | phase only | ✓ | ✗ | ✗ |
| Assign Executor/Reviewer | ✓ | phase only | ✓ | ✗ | ✗ |
| Configure agent/tool mapping | ✓ | phase only | ✓ | ✗ | ✗ |
| Trigger execution | ✓ | phase only | ✓ | ✓ | ✗ |
| Approve/reject output | ✓ | ✓ | ✓ | ✓ | ✓ |
| View activity history | ✓ | phase only | ✓ | ✓ | ✓ |
| Delete activity | ✓ | phase only | ✓ | ✗ | ✗ |
| See enhancement suggestions | ✓ | ✗ | ✗ | ✗ | ✗ |
| View own session | ✓ | ✓ | ✓ | ✓ | ✓ |
| View another user's session | ✗ | ✗ | ✗ | ✗ | ✗ |

**Annotations:**
- **phase only** = Permission applies only to activities within the Phase Owner's assigned phase
- **own activity only** = Activity Owner can only assign to activities they own
- **View another user's session = ✗ for ALL roles** — absolute rule with no exceptions

**Role Scope is Journey-Specific:**
Alice can be Journey Owner in Journey #7 and Reviewer in Journey #12. Her capabilities are scoped to each journey. UI must surface role context per journey.

---

## 6. Activity-Scope Permissions (Setup vs Dynamic Assignment)

Activity-level roles (Executor and Reviewer) can be assigned at two points:

| Assignment Type | When | Who Can Assign | Can Change After |
|---|---|---|---|
| **Setup** | At journey creation, before execution begins | Journey Owner, Phase Owner, Activity Owner | Yes, until activity reaches In Progress |
| **Dynamic** | During execution, before activity reaches In Progress | Journey Owner, Phase Owner, Activity Owner | Yes, until activity reaches In Progress |
| ✗ Blocked | Once activity is In Progress or Completed | No one | Cannot reassign |

**Activity Context Injection:**
When a user is assigned as Executor or Reviewer, the activity's context (inputs, instructions, documents, agent config) is injected into their journey-mapped session. The user's session history remains private — they cannot see other activity members' sessions.

---

## 7. Session Model & Lifecycle

A Session is the user's private conversational workspace. It is always private to its creator. No role at any scope grants another user access to a session or its conversational history.

### Session Types

| Type | Context Inherited | Notes |
|---|---|---|
| **Standalone** | Minimal platform defaults only | Solo use. Can create a solo journey. Cannot have collaborators unless moved to a project. |
| **Project-Scoped** | Project context (client, industry, files, project description) | Created when user starts chat in a project. Still private to creator. Other project members cannot see it. |
| **Journey-Mapped** | Journey context + project context (if applicable) + activity-level context per step | The session through which a user interacts with a specific journey. Each user assigned to a journey gets their own private journey-mapped session. |

### Session Lifecycle

| Event | What Happens |
|---|---|
| User creates a session | Session created, privately owned. Context inherited from current scope. |
| User creates a journey from session | Journey created as independent entity (journey_id). Session becomes user's journey-mapped session. History preserved in full. |
| User moves standalone journey into project | Journey gains project context. Creator's session stays intact as journey-mapped session within project. No history lost. |
| Another user added to journey | New journey-mapped session created for new user. They receive journey context. Cannot see creator's session or other members' sessions. |
| User assigned to activity | Activity context injected into user's journey-mapped session. Session history remains private. |
| Project archived or deleted | Project-scoped and journey-mapped sessions archived. History retained per retention policy. Users retain read access to their own history. |
| Journey archived (within project) | Journey-mapped sessions for all users archived. Each user retains read access to their own history only. No access to others' history. |

**Privacy Rules (Absolute):**
- Session is always private to its creator — no exceptions
- No role at any scope (tenant, project, journey, activity) grants another user access to a session
- Tenant Admins do not have visibility into individual session content — only aggregated usage data
- Being a Project Owner does not grant access to team members' sessions
- Being a Journey Owner does not grant access to journey members' sessions
- Journey collaboration happens through shared journey structure (steps, phases, outputs), never through shared sessions

---

## 8. Custom Role Creation (Interim Canvas Config ◆)

**Status:** Seed via canvas config file (`config/rbac_roles.json`). Full Tenant Admin UI deferred.

### What PM Expects (Future Tenant Admin UI)
- Tenant Admin can create custom roles from scratch via permission checklist
- Clone existing default roles and modify them
- Enable, disable, or rename roles
- Define at which scope a role can be assigned (project / journey / activity)

### What We Build Now (Data Model Ready)

**Roles are never hardcoded enums.** All roles stored as configurable DB records.

1. **Data Model**
   - Table: `roles(role_id, name, scope_type, is_default, tenant_id, created_at, updated_at)`
   - Table: `role_permissions(role_id, permission_key)`
   - Scope types: `project`, `journey`, `activity`
   - Permission keys: Named capabilities (e.g. `journey.structure.edit`, `project.member.add`, `activity.review`)

2. **Default Roles (Seeded)**

| Scope | Default Role | Notes |
|---|---|---|
| Project | Owner | Cannot be removed without transfer |
| Project | Editor | Can add members (except Owner) |
| Project | Member | View + create only |
| Journey | Journey Owner | Full journey control |
| Journey | Phase Owner | Phase-scoped management |
| Journey | Activity Owner | Activity-scoped management |
| Journey | Executor | Execute only |
| Journey | Reviewer | Approve/reject only |

3. **Interim Configuration Mechanism**
   - Canvas config file (`config/rbac_roles.json`) defines the default role set and custom roles per tenant
   - Adding a custom role: add entry to config + run DB migration/seed script
   - Config file is single source of truth until Tenant Admin UI replaces it
   - API layer reads from DB (not config directly) — config only drives initial seeding
   - Later replacement: When Tenant Admin UI is built, it writes to same `roles` and `role_permissions` tables. No migration needed. Canvas config becomes redundant.

4. **What is NOT Done Now (Deferred)**
   - UI to create/clone/rename roles
   - UI to edit permission checklist per role
   - UI to enable/disable roles
   - Tenant-specific role overrides (all tenants share default seed until full UI exists)

---

## 9. Implementation Scenarios (Canvas To-Do List)

### Project Flow
- [x] Add/remove team members with role = Owner / Editor / Member
- [x] Project Owner sees all journeys; Editor/Member only assigned ones
- [x] Project metadata editable by Owner + Editor only
- [ ] UI surface for assigning project members to roles

### Journey Flow
- [x] Journey-level role assignment screen (only assignable to project members)
- [x] Phase Owner / Activity Owner UI for in-phase assignment
- [ ] Journey Owner enhancement-suggestion inbox (Figma required)
- [ ] Role assignment UX per journey

### Activity Assignment
- [x] Executor & Reviewer assignment (setup OR dynamic before "In Progress")
- [ ] Block reassignment once activity reaches `In Progress`
- [ ] Activity context auto-injected into assigned user's session

### Chat Session
- [x] Each user gets their own journey-mapped session (never shared)
- [x] Original creator's chat history preserved when journey moves into project
- [x] Activity context auto-injected into Executor/Reviewer's session
- [ ] No UI surface lets a user see another user's session (audit all UX)
- [ ] Session retrieval returns 404 (never 403) for non-owner access

### Unauthorised Access UX
- [ ] 404 response for cross-user session access attempts (never 403)
- [ ] Audit log entry on every authorisation denial

### Navigation & Worklist (Known UX Gap)
- [ ] **"My Journeys" or "Assigned Work" section** — surfaces journeys user is assigned to by others
- [ ] **Worklist / Task Inbox** — aggregates HITL actions and tasks across all journey assignments
- [ ] Both surfaces must be scoped per user's role in each journey

### Permission Evaluation
- [ ] Hide/disable controls based on scoped role (don't just block on submit)
- [ ] User can be Owner in Journey A and Reviewer in Journey B — UI must scope per journey
- [ ] Role context shown in all journey/activity views

### Database & API
- [ ] Roles table (not hardcoded enums)
- [ ] Role permissions table (join table)
- [ ] Canvas config seeding for default roles
- [ ] Permission resolution at API layer (evaluate all 3 levels)
- [ ] Permission cache / evaluation middleware

---

## 10. Known UX Gaps (Deferred from Product)

| Gap | Impact | Workaround for Now |
|---|---|---|
| Assigned journeys not surfaced in navigation | Users assigned to journeys by others cannot easily find their work | Document in help; surface via worklist for now |
| Journey role UI not fully designed | Cannot finalize journey role assignment UX | Figma required |
| Manager/team governance view | Senior user cannot see all team journeys without explicit assignment | Out of scope for this release |
| Session sharing (partial) | Cannot intentionally share a session with another user | Out of scope for this release |

---

## 11. Decisions Needed (Before Implementation Starts)

| Decision | Options | Owner | Impact |
|---|---|---|---|
| Canvas config format for interim roles | JSON file vs Python seed vs admin panel (read-only) | Tech Lead | Dev velocity, maintenance |
| Single vs multi-tenant in v1 | Single tenant simplifies interim approach significantly | Product + Tech | Config complexity, testing scope |
| Default policy groups | Which groups to seed? What limits per group? | Product | User experience, token budgeting |
| Navigation for assigned journeys | Where exactly surfaces? Worklist only or sidebar? | Design + Product | UX clarity, discoverability |
| ServiceAccount RBAC | Do MCP connectors need formal RBAC in v1? | Arch + Tech | Execution service design |
| Permissions naming convention | Dot notation: `journey.structure.edit` vs `JOURNEY_STRUCTURE_EDIT`? | Tech | API consistency, storage |

---

## 12. Out of Scope for Canvas (Deferred to Full Release)

These are called out in PM doc but require Tenant Admin UI or Platform Admin UI. Not blocking canvas release:

- Full Tenant Admin screens (User Management, Policy Group config, Role Configuration)
- Session sharing (limited user-initiated sharing)
- Custom journey roles (only defaults for v1)
- Manager/team governance view (view all team journeys without explicit assignment)
- Conditional role assignment (rules-based assignment)
- Real-time permission refresh (session initialisation only for v1)
- Concurrent editing support (CRDT; architecture dependency)

---

## 13. Design Principles (From PM Requirements)

1. **Configuration Over Code** — No roles, permissions, entitlements, or policies hardcoded. Everything defined in config, manageable by authorized admins without engineering.

2. **Least Privilege by Default** — Users receive minimum necessary permissions. Explicit grant always, never inherited unless defined.

3. **Single Shared RBAC Model** — One RBAC model across all platform towers. Permissions may be tower-defined but evaluated through shared model.

4. **Hierarchical Scoping — No Upward Bleed** — Permissions scoped to level granted. Restriction in a journey does not affect capabilities outside that journey.

5. **Explicit Assignment at Every Level** — Access never automatic. Users explicitly added and assigned roles at each scope. Sessions are only exception — self-created, never assigned.

6. **Sessions Are Always Private** — Session is user's private workspace regardless of type. No role, permission, admin override, or scope membership grants another user access.

7. **Sessions Carry Inherited Context** — While session content is private, sessions inherit context from parent scopes — tenant, project, journey, activity. This context enriches responses without making session visible to others.

8. **Journeys as Primary Collaborative Unit** — Sessions are private. Journeys are shareable, collaborative unit. For collaboration, project context is required.

9. **Permissions and Sessions are Distinct** — Permissions define what user can do. Sessions define private workspace. Separate constructs, separately governed.

---

## References

- **PM Requirements:** `RBAC_PM_Team_documentation.md`
- **Gap Analysis:** `RBAC_Gap_Analysis.md`
- **Architecture Alignment:** Coordinate with architecture team on authorization domain model
