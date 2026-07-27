# Control Plane Integration - Canvas Web Authorization

**Quick summary for CP team on how to integrate Canvas authorization scopes and actions.**

---

## What You're Getting

Canvas Web provides a **complete scope and action mapping** for Control Plane integration:

### 1. **100+ Canvas Scopes** 
Complete list of all authorization scopes across 9 Canvas modules

**File:** `scopes-definition.json`

**Example:**
```json
{
  "key": "project.metadata.view",
  "name": "View Project",
  "description": "View project details and metadata",
  "risk_level": "low",
  "category": "metadata",
  "dependencies": []
}
```

### 2. **Web Actions to API Mapping**
Each Canvas web action is mapped to its API endpoints with full details

**File:** `CP_API_MAPPING.md`

**Example:**
| Endpoint | Method | Path | Path Params | Query Params | Required Scope |
|----------|--------|------|-------------|--------------|---|
| Get Project | GET | `/v1/projects/{id}` | `id` | - | `project.metadata.view` |
| Update Project | PATCH | `/v1/projects/{id}` | `id` | - | `project.metadata.edit` |
| Delete Project | DELETE | `/v1/projects/{id}` | `id` | - | `project.delete` |

### 3. **Export Tool**
Automated tool to export scopes for CP import

**File:** `config_manager.py`

```bash
python config_manager.py --export-cp   # Creates dist/cp-scopes-export.json
python config_manager.py --validate    # Validates scope definitions
python config_manager.py --report      # Generates scope report
```

---

## Quick Start for CP Team

### Step 1: Extract Scopes
```bash
cd backend
python config_manager.py --export-cp

# Output: dist/cp-scopes-export.json
# Contains all 100+ Canvas scopes ready to import
```

### Step 2: Import into CP
```bash
# Import scopes using your CP API/UI
# Scopes will be available for role assignment
```

### Step 3: Create Roles
In CP, create roles and assign scopes:

**Example: "Canvas Viewer" Role**
```
Scopes:
- project.metadata.view
- session.canvas.view
- journey.canvas.view
- chat.message.view
```

**Example: "Canvas Editor" Role**
```
Scopes:
- project.metadata.view
- project.metadata.edit
- session.canvas.view
- session.canvas.edit
- journey.canvas.view
- journey.canvas.edit
- worklist.task.view
- worklist.task.edit
- chat.message.view
- chat.message.send
```

### Step 4: Assign Users
Assign "Canvas Viewer" or "Canvas Editor" roles to Canvas users

### Step 5: Integration Works Automatically

```
User logs in with "Canvas Editor" role
↓
CP returns scopes: ['project.metadata.view', 'project.metadata.edit', ...]
↓
Canvas Frontend maps scopes to actions
↓
Canvas shows edit buttons (because CAN_EDIT_PROJECT action allowed)
↓
If user tries to delete project (no project.delete scope):
  - Frontend hides delete button (UX)
  - Backend API returns 403 Forbidden if called directly (security)
```

---

## Files Location

```
Canvas/
├── web/src/workspace/
│   ├── README.md                    ← CP integration overview
│   ├── CP_API_MAPPING.md            ← Complete API mapping (READ THIS)
│   ├── CANVAS_ACTIONS_REFERENCE.md  ← All scopes documented
│   ├── scopes-definition.json       ← Scopes to import
│   └── actionScopeMapping.ts        ← Frontend implementation (reference)
│
└── backend/
    └── config_manager.py            ← Export tool
```

---

## API Mapping Details

**Format:** `resource.entity.operation`

| Module | Count | Example Scopes |
|--------|-------|---|
| PROJECT | 9 scopes | project.metadata.view, project.delete |
| SESSION | 10 scopes | session.canvas.view, session.canvas.edit |
| JOURNEY | 10 scopes | journey.canvas.view, journey.publish |
| WORKLIST | 10 scopes | worklist.task.view, worklist.task.create |
| CHAT | 9 scopes | chat.message.view, chat.message.send |
| FAVORITES | 3 scopes | favorites.view, favorites.manage |
| AGENT | 11 scopes | agent.lifecycle.create, agent.testing.run |
| ARTIFACTS | 4 scopes | artifacts.upload, artifacts.download |
| WORKSPACE | 9 scopes | workspace.members.manage, workspace.audit.view |

---

## How Frontend Uses Scopes

**Frontend receives scopes from CP:**
```
/my-access endpoint
{ scopes: { construct: ['project.metadata.view', 'session.canvas.edit'] } }
```

**Maps to UI actions:**
```typescript
// In actionScopeMapping.ts
const scope = 'project.metadata.view';  // From CP
const action = 'can_view_project';       // Derived action

// Components use this
if (allowedActions.has(ACTION_NAMES.CAN_VIEW_PROJECT)) {
  // Show view button
}
```

**Backend enforces:**
```
If user calls: DELETE /v1/projects/123
Required scope: 'project.delete'
User's scopes from CP: ['project.metadata.view', 'session.canvas.view']
Result: ✗ DENIED (scope not found)
```

---

## Scope Risk Levels

Used for audit and monitoring purposes:

| Risk Level | Examples | Actions |
|----------|----------|---------|
| **low** | View, list operations | No data modification |
| **medium** | Edit metadata, create resources | Limited impact |
| **high** | Delete resources, publish | Significant impact |
| **critical** | Permanent delete, admin operations | Highest impact |

---

## Control Plane Responsibilities

✅ **What CP Handles:**
- Store user roles
- Assign scopes to roles
- Manage scope assignments
- Provide /my-access endpoint with user scopes
- User identity and authentication
- BFF integration to pass scopes to backend

❌ **What Canvas Handles:**
- Define scopes (provided in scopes-definition.json)
- Map scopes to UI actions (in actionScopeMapping.ts)
- Frontend permission gating (UI visibility)
- Backend API endpoint scope enforcement

---

## Example Scope Usage

### Scenario: Add Project Permission

**Current State:**
- User has role: "Canvas Viewer"
- User has scope: project.metadata.view
- Result: User sees "View" button only

**Want to enable editing:**
1. Create new scope in Canvas: "project.metadata.edit" (already exists)
2. In CP, add scope to "Canvas Editor" role
3. Reassign user to "Canvas Editor" role
4. User now has both scopes → Canvas shows "Edit" button too

**No code changes needed!** ✅

---

## Validation

**Check scope definitions:**
```bash
python config_manager.py --validate
# Output: ✅ Configuration is valid!
```

**Generate scope report:**
```bash
python config_manager.py --report
# Shows:
# - Scopes by risk level
# - Scopes by module
# - Dependencies
# - Statistics
```

---

## Questions?

| Question | Answer | Location |
|----------|--------|----------|
| **What scopes exist?** | See all 100+ | scopes-definition.json |
| **Which API endpoints use which scopes?** | Complete mapping | CP_API_MAPPING.md |
| **How do I implement this?** | Integration guide | README.md |
| **All scope details** | Detailed reference | CANVAS_ACTIONS_REFERENCE.md |

---

## Next Steps

1. ✅ Run: `python config_manager.py --export-cp`
2. ✅ Get scopes from: `dist/cp-scopes-export.json`
3. ✅ Import into CP
4. ✅ Create roles with scope assignments
5. ✅ Assign users to roles
6. ✅ Test Canvas UI permission gating

---

**Status:** ✅ Ready for Integration

All scope definitions are complete, validated, and ready to import into Control Plane.

