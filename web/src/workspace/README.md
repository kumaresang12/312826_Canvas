# Canvas Web - Authorization System for Control Plane

**Complete system providing Canvas web actions and API mappings for Control Plane integration.**

---

## Quick Start

Canvas web provides two key components for CP:

1. **Scope Definitions** — All 100+ Canvas scopes for CP to manage
2. **Web Action Mapping** — Maps UI actions to API endpoints with full details

```typescript
// Frontend: Components use ACTION_NAMES for permission gating
const allowedActions = useWorkspaceAllowedActions();
if (allowedActions.has(ACTION_NAMES.CAN_EDIT_PROJECT)) {
  // Show edit button
}
```

---

## What's Included

### ✅ For Control Plane Team

| File | Purpose | Status |
|------|---------|--------|
| `scopes-definition.json` | 100+ scopes for Canvas | ✅ Ready |
| `CP_API_MAPPING.md` | Complete API to action mapping | ✅ Ready |
| `config_manager.py` | Export and validate tools | ✅ Ready |

### ✅ For Canvas Frontend

| File | Purpose | Status |
|------|---------|--------|
| `actionScopeMapping.ts` | Action constants & mapping | ✅ Ready |
| `useWorkspaceAllowedActions` hook | Permission checking | ✅ Ready |
| `CANVAS_ACTIONS_REFERENCE.md` | Developer reference | ✅ Ready |

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│         CONTROL PLANE                               │
│  • Stores user roles and scope assignments          │
│  • Provides /my-access endpoint with scopes        │
└───────────────────┬─────────────────────────────────┘
                    │ /my-access
                    │ Returns: { scopes: ['project.metadata.view', ...] }
                    ▼
    ┌───────────────────────────────────┐
    │     CANVAS WEB FRONTEND            │
    │  • mapScopesToActions()            │
    │  • useWorkspaceAllowedActions()    │
    │  • Component permission gating     │
    │  • UI gates (show/hide buttons)    │
    └───────────────────────────────────┘
```

---

## Files

### Configuration Files

**scopes-definition.json**
- 100+ scopes across 9 modules
- For Control Plane to manage
- Export using: `python config_manager.py --export-cp`

**CP_API_MAPPING.md**
- Complete mapping of web actions to API endpoints
- Shows method, path, parameters for each endpoint
- For CP team to understand what each action does
- Use to configure authorization rules

### Frontend Source

**actionScopeMapping.ts**
- Maps scopes to UI actions
- 100+ ACTION_NAMES constants
- `mapScopesToActions()` function
- 40+ legacy scope aliases

**useWorkspaceAllowedActions hook**
- Gets user allowed actions from CP scopes
- Used by components for permission gating

### Tools

**config_manager.py**
```bash
python config_manager.py --validate    # Check scope definitions
python config_manager.py --report      # Generate scope report
python config_manager.py --export-cp   # Export for CP deployment
```

### Documentation

**CANVAS_ACTIONS_REFERENCE.md** - All scopes documented by module  
**This file** - Overview and quick start

---

## How CP Integration Works

### 1. CP Fetches User Scopes

```
User logs in → CP stores user roles
CP /my-access endpoint → Returns user scopes
{ scopes: { construct: ['project.metadata.view', 'session.canvas.edit', ...] } }
```

### 2. Frontend Maps to Actions

```typescript
// Get scopes from CP
const scopes = ['project.metadata.view', 'session.canvas.edit'];

// Map to actions
const actions = mapScopesToActions(scopes);
// Result: Set { 'can_view_project', 'can_edit_session_canvas' }

// Use in components
if (actions.has(ACTION_NAMES.CAN_EDIT_PROJECT)) {
  // Show edit button
}
```

### 3. Backend Enforces

```
User calls API
Backend receives scope info from CP (via BFF/headers)
Backend enforces scope on endpoint
Return 403 if scope not granted
```

---

## Example: Grant User Permissions

**In Control Plane:**

1. Create "Editor" role
2. Assign scopes to role:
   - `project.metadata.view`
   - `project.metadata.edit`
   - `session.canvas.view`
   - `session.canvas.edit`
   - `worklist.task.view`
   - `worklist.task.edit`
3. Assign user to role
4. User can now:
   - View and edit projects (buttons show)
   - View and edit sessions (buttons show)
   - View and edit worklist tasks (buttons show)

---

## Getting Started

### For Control Plane Team

1. **Read** → `CP_API_MAPPING.md` for complete endpoint list
2. **Load** → `python config_manager.py --export-cp` to get scopes
3. **Create Roles** → Assign scopes to roles in CP UI
4. **Manage Users** → Assign roles to users

### For Frontend Developer

1. **Review** → `CANVAS_ACTIONS_REFERENCE.md` for scope details
2. **Import** → `ACTION_NAMES` from `actionScopeMapping.ts`
3. **Use** → `useWorkspaceAllowedActions()` in components
4. **Gate** → Show/hide buttons based on allowed actions

### For Backend Engineer

1. **Read** → `CP_API_MAPPING.md` for endpoint details
2. **Get Scopes** → Receive from BFF/headers with user request
3. **Enforce** → Check scope before executing endpoint
4. **Return** → 403 Forbidden if scope not found

---

## Scope Format

All scopes follow: `resource.entity.operation`

**Examples:**
- `project.metadata.view` — View project metadata
- `session.canvas.edit` — Edit session canvas
- `journey.publish` — Publish journey
- `worklist.task.delete` — Delete task

---

## Modules (9 Total)

| Module | Actions | Scopes | Example Scopes |
|--------|---------|--------|---|
| PROJECT | 9 | 9 | project.metadata.view, project.delete |
| SESSION | 8 | 10 | session.canvas.view, session.canvas.edit |
| JOURNEY | 7 | 10 | journey.canvas.view, journey.publish |
| WORKLIST | 8 | 10 | worklist.task.view, worklist.task.create |
| CHAT | 5 | 9 | chat.message.view, chat.message.send |
| FAVORITES | 3 | 3 | favorites.view, favorites.manage |
| AGENT | 7 | 11 | agent.lifecycle.create, agent.testing.run |
| ARTIFACTS | 4 | 4 | artifacts.upload, artifacts.download |
| WORKSPACE | 8 | 9 | workspace.members.manage, workspace.audit.view |

---

## Status

✅ **COMPLETE** — Ready for CP integration

- [x] 100+ scopes defined
- [x] Complete API mapping documented
- [x] Frontend action mapping complete
- [x] Export tools ready
- [x] Documentation complete

---

## Next Steps

1. **Export scopes** → `python config_manager.py --export-cp`
2. **Review API mappings** → Open `CP_API_MAPPING.md`
3. **Import to CP** → CP team loads scopes and creates roles
4. **Assign users** → CP team assigns roles to users
5. **Test** → Verify UI gates and backend enforcement

---

## Files Location

```
Canvas/
├── web/src/workspace/
│   ├── README.md                           ← This file
│   ├── CP_API_MAPPING.md                   ← API to action mapping
│   ├── CANVAS_ACTIONS_REFERENCE.md         ← Scope reference
│   ├── actionScopeMapping.ts               ← Frontend source
│   └── scopes-definition.json              ← Scope inventory
│
└── backend/
    └── config_manager.py                   ← Export/validate tool
```

---

## Documentation

- **CP_API_MAPPING.md** — Complete API endpoint list with scope requirements
- **CANVAS_ACTIONS_REFERENCE.md** — All scopes documented
- **config_manager.py** — `python config_manager.py --help`

---

**System Status:** ✅ Production Ready for CP Integration
