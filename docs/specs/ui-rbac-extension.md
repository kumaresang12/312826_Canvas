# UI RBAC Extension Guide

## Purpose

This document explains how to extend the Canvas web frontend RBAC system when new scoped actions are added to the Control Plane.  The system is designed to be **fully dynamic**: no role → action mapping is maintained in the UI.  The UI reads allowed actions directly from the CP `my-access` API response.

---

## How the System Works

```
User selects workspace in header
        │
        ▼
GET /v1/workspaces/{id}/my-access   (CP API)
        │
        ▼
Response: { scopes: { construct: ["project.create", "project.metadata.view", …] } }
        │
        ▼
rbacStore.constructScopes = ["project.create", …]
        │
        ▼
useCanPerform("project.create")  → true / false
        │
        ▼
Button rendered / hidden
```

---

## Key Files

| File | Purpose |
|---|---|
| `web/src/constants/projectActions.ts` | Canonical action string constants |
| `web/src/api/rbac-api.ts` | `fetchMyAccess(workspaceId)` — calls CP my-access endpoint |
| `web/src/stores/rbacStore.ts` | Zustand store holding `constructScopes`, `userRoles`, `isLoading` |
| `web/src/hooks/useCanPerform.ts` | Permission check hook — **use this everywhere** |
| `web/src/components/Header.tsx` | Calls `fetchMyAccess` on workspace change, writes to store |

---

## Adding a New Gated Action

### Step 1 — Add the action constant

Open `web/src/constants/projectActions.ts` and add an entry:

```ts
// Example: new action for exporting a project
EXPORT: 'project.export',
```

### Step 2 — Gate the UI element

```tsx
import { useCanPerform } from '../hooks/useCanPerform';
import { PROJECT_ACTIONS } from '../constants/projectActions';

const canExport = useCanPerform(PROJECT_ACTIONS.EXPORT);

{canExport && <button onClick={handleExport}>Export</button>}
```

### Step 3 — Inform the CP / OPA team

Provide the CP team with:

| Field | Value |
|---|---|
| Action string | `project.export` |
| Roles that should have it | e.g. `Project Owner`, `Project Editor` |
| Backend endpoint + verb | `GET /v1/projects/{id}/export` |

The CP team adds the action to the role definitions in `312826_controlplane-superadmin` and the OPA team syncs it to `312826_OPA`.

---

## Multi-Action Gates

Some UI elements require multiple permissions simultaneously:

```tsx
const canEditAndManage = useCanPerform([
  PROJECT_ACTIONS.METADATA_EDIT,
  PROJECT_ACTIONS.MEMBER_MANAGE,
]);
```

---

## Fail-Closed vs Fail-Open

By default `useCanPerform` returns **`false` while scopes are loading** (fail-closed).  This means restricted buttons are hidden until the CP response arrives.

For non-sensitive affordances you can opt into fail-open:

```tsx
const canView = useCanPerform(PROJECT_ACTIONS.METADATA_VIEW, true /* defaultWhenLoading */);
```

---

## Scope → API Mapping (for CP team)

The table below maps each `scopes.construct` action to the backend endpoint(s) it gates.  Share this with the CP team when requesting Rego policy updates.

| Action | HTTP Verb | Backend Path | Frontend affordance |
|---|---|---|---|
| `project.create` | POST | `/v1/projects/` | "Create Project" button |
| `project.metadata.view` | GET | `/v1/projects/{id}` | Project detail page |
| `project.metadata.edit` | PUT / PATCH | `/v1/projects/{id}` | Edit project form |
| `project.member.manage` | POST / DELETE / PATCH | `/v1/projects/{id}/members/*` | Add/remove member UI |
| `project.archive` | DELETE | `/v1/projects/{id}` | Archive menu item |
| `project.delete` | DELETE | `/v1/projects/{id}` | Delete menu item |
| `project.session.create` | POST | `/v1/chat-sessions/` | New Chat button |
| `project.journey.create` | POST | `/v1/journeys/` | Create Journey button |
| `project.journey.view_all` | GET | `/v1/journeys/` | Journey list (all members) |
| `project.session.view_all` | GET | `/v1/chat-sessions/` | Session list (all members) |

---

## Role Dropdown — "Owner" is Never Assignable

When adding a team member, the role dropdown must **never show "Owner"**.  There is exactly one owner per project (the creator).  This is enforced in `TeamMembersManager.tsx` via the `nonOwnerRoleOptions` derived value.

Do **not** add Owner back to the dropdown.

---

## Testing Checklist

When implementing RBAC gates for a new action:

- [ ] `useCanPerform(PROJECT_ACTIONS.X)` returns `false` before workspace loads
- [ ] Returns `false` when action is not in `constructScopes`
- [ ] Returns `true` when action is in `constructScopes`
- [ ] Gated button/element is hidden, not just disabled
- [ ] No console errors on workspace switch
