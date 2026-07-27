# Dynamic Scope-to-Action System - Implementation Guide

## Overview

This document describes the **centralized, module-based scope-to-action mapping system** that enables web UI to dynamically gate features based on Control Plane (CP) permission scopes, without requiring code changes when CP permissions evolve.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│ Control Plane /my-access API                                    │
│ Returns: {                                                      │
│   workspaceId: "abc123",                                        │
│   scopes: {                                                     │
│     construct: [                                                │
│       "project.metadata.view",       ← Scope from CP            │
│       "project.session.create",                                 │
│       "project.member.manage"                                   │
│     ]                                                           │
│   }                                                             │
│ }                                                               │
└──────────────────────┬──────────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────────┐
│ mapScopesToActions(scopes)                                      │
│ (in actionScopeMapping.ts)                                      │
│                                                                 │
│ 1. Normalize legacy aliases (e.g., 'project.v' → 'project.metadata.view')
│ 2. Look up in SCOPE_TO_UI_ACTIONS mapping                       │
│ 3. Collect all enabled action names                            │
└──────────────────────┬──────────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────────┐
│ workspaceAccess.ts                                              │
│ Stores: allowedActions = Set<string> of enabled actions         │
│                                                                 │
│ Actions: {'can_view_project', 'can_create_session',            │
│           'can_manage_members'}                                 │
└──────────────────────┬──────────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────────┐
│ Component via useWorkspaceAllowedActions()                      │
│                                                                 │
│ const actions = useWorkspaceAllowedActions()                    │
│ if (actions.has(ACTION_NAMES.CAN_CREATE_SESSION)) {             │
│   // Render button                                              │
│ }                                                               │
└─────────────────────────────────────────────────────────────────┘
```

## File: `web/src/workspace/actionScopeMapping.ts`

### Purpose
**Single source of truth** for mapping Control Plane scope keys → UI action names.

### Current Content

#### PROJECT Module Scopes
```typescript
PROJECT_SCOPE_TO_UI_ACTIONS = {
  'project.metadata.view':   ['can_view_project'],
  'project.metadata.edit':   ['can_edit_project'],
  'project.archive':         ['can_archive_project'],
  'project.delete':          ['can_delete_project'],
  'project.session.create':  ['can_create_session'],
  'project.session.view_all':['can_view_all_sessions'],
  'project.journey.create':  ['can_create_journey'],
  'project.journey.view_all':['can_view_all_journeys'],
  'project.member.manage':   ['can_manage_members'],
}
```

#### Legacy Aliases (Backward Compatibility)
```typescript
LEGACY_SCOPE_ALIASES = {
  'project.v':         → 'project.metadata.view',
  'project.e':         → 'project.metadata.edit',
  'project.c':         → ['project.session.create', 'project.journey.create'],
  'project.d':         → 'project.delete',
  'project.manage':    → 'project.member.manage',
  'project.archived':  → 'project.archive',
  'project.view_all':  → ['project.journey.view_all', 'project.session.view_all'],
}
```

#### ACTION_NAMES Constants
```typescript
export const ACTION_NAMES = {
  // PROJECT module
  CAN_VIEW_PROJECT:        'can_view_project',
  CAN_EDIT_PROJECT:        'can_edit_project',
  CAN_ARCHIVE_PROJECT:     'can_archive_project',
  CAN_DELETE_PROJECT:      'can_delete_project',
  CAN_RESTORE_PROJECT:     'can_restore_project',
  CAN_CREATE_SESSION:      'can_create_session',
  CAN_CREATE_JOURNEY:      'can_create_journey',
  CAN_MANAGE_MEMBERS:      'can_manage_members',
  CAN_VIEW_ALL_SESSIONS:   'can_view_all_sessions',
  CAN_VIEW_ALL_JOURNEYS:   'can_view_all_journeys',
}
```

### Core Functions

#### `mapScopesToActions(scopes: string[]): Set<string>`
Converts CP scope array → Set of enabled UI actions
- Handles legacy aliases automatically
- Returns empty Set if no valid scopes
- Gracefully ignores unknown scopes

#### `isActionEnabled(action: string, allowedActions: Set<string>): boolean`
Helper to check if an action is enabled

## Implementation in Components

### Using in Components

```typescript
import { useWorkspaceAllowedActions } from '../hooks/useWorkspaceAllowedActions';
import { ACTION_NAMES } from '../workspace/actionScopeMapping';

function MyComponent() {
  const allowedActions = useWorkspaceAllowedActions();
  
  // Check single action
  if (allowedActions.has(ACTION_NAMES.CAN_EDIT_PROJECT)) {
    return <EditButton />;
  }
  
  // Check multiple actions
  const canModifyProject = 
    allowedActions.has(ACTION_NAMES.CAN_EDIT_PROJECT) ||
    allowedActions.has(ACTION_NAMES.CAN_DELETE_PROJECT);
  
  return canModifyProject ? <ModifyPanel /> : null;
}
```

### Current Component Updates

| Component | Change |
|-----------|--------|
| **Sidebar.tsx** | Context menu items gate on workspace actions + project capabilities |
| **ProjectDetailPage.tsx** | Edit/Archive menu buttons check both permission levels |
| **ProjectsPage.tsx** | Project cards' canEdit/canArchive flags check workspace actions |

### Permission Gating Logic

All components use **two-level permission checks**:
1. **Workspace-level** (from CP scope): Can the user do this at workspace level?
2. **Project-level** (from project permissions): Can the user do this for this specific project?

**BOTH must be true** for an action to be enabled:
```typescript
const canEditProject = 
  workspaceAllowedActions.has(ACTION_NAMES.CAN_EDIT_PROJECT) &&  // Workspace level
  projectCapabilities.can_edit === true;                          // Project level
```

## Extensibility: Adding New Modules

When Control Plane adds support for new modules (Workspace, Journey, Session, etc.), follow this pattern:

### Step 1: Add Legacy Aliases (if needed)
```typescript
const LEGACY_WORKSPACE_ALIASES: Record<string, string[]> = {
  'ws.invite': ['workspace.member.invite'],
  'ws.admin': ['workspace.settings.edit'],
};
```

### Step 2: Create Module's Scope Mapping
```typescript
const WORKSPACE_SCOPE_TO_UI_ACTIONS: Record<string, string[]> = {
  'workspace.member.invite': ['can_invite_members'],
  'workspace.member.remove': ['can_remove_members'],
  'workspace.member.list': ['can_list_members'],
  'workspace.settings.view': ['can_view_workspace_settings'],
  'workspace.settings.edit': ['can_edit_workspace_settings'],
  'workspace.billing.view': ['can_view_billing'],
  'workspace.billing.manage': ['can_manage_billing'],
  'workspace.audit_log.view': ['can_view_audit_log'],
};
```

### Step 3: Merge into SCOPE_TO_UI_ACTIONS
```typescript
const SCOPE_TO_UI_ACTIONS: Record<string, string[]> = {
  ...PROJECT_SCOPE_TO_UI_ACTIONS,
  ...WORKSPACE_SCOPE_TO_UI_ACTIONS,  // Add new module
};
```

### Step 4: Add Constants to ACTION_NAMES
```typescript
export const ACTION_NAMES = {
  // PROJECT module (existing)
  CAN_VIEW_PROJECT: 'can_view_project',
  ...
  
  // WORKSPACE module (new)
  CAN_INVITE_MEMBERS: 'can_invite_members',
  CAN_REMOVE_MEMBERS: 'can_remove_members',
  CAN_LIST_MEMBERS: 'can_list_members',
  CAN_VIEW_WORKSPACE_SETTINGS: 'can_view_workspace_settings',
  CAN_EDIT_WORKSPACE_SETTINGS: 'can_edit_workspace_settings',
  CAN_VIEW_BILLING: 'can_view_billing',
  CAN_MANAGE_BILLING: 'can_manage_billing',
  CAN_VIEW_AUDIT_LOG: 'can_view_audit_log',
};
```

### Step 5: Use in Components
**No changes needed to mapScopesToActions()!** Simply use new constants:
```typescript
const actions = useWorkspaceAllowedActions();
if (actions.has(ACTION_NAMES.CAN_INVITE_MEMBERS)) {
  return <InviteMembersButton />;
}
```

## Key Design Principles

1. **Centralization**: All scope→action mappings in one file
2. **Module-based**: Each CP module has its own scope/action section
3. **Self-documenting**: Scope keys use consistent pattern (resource.entity.operation)
4. **Extensible**: New modules can be added without changing core logic
5. **Safe default**: Unknown scopes gracefully ignored
6. **Backward compatible**: Legacy aliases support CP migration period
7. **Dynamic**: UI automatically reflects CP permission changes without code modifications

## Scope Key Format

```
resource.entity.operation
├─ resource: 'project' | 'workspace' | 'journey' | 'session' | etc.
├─ entity:   'metadata' | 'member' | 'settings' | 'session' | 'journey' | 'billing' | etc.
└─ operation: 'view' | 'edit' | 'create' | 'manage' | 'delete' | etc.
```

Examples:
- `project.metadata.view` → Can view project details
- `project.session.create` → Can create sessions in project
- `workspace.settings.edit` → Can edit workspace settings
- `workspace.member.invite` → Can invite members to workspace

## Testing

All components have been verified to work with the new system:
- ✅ Header component tests: PASS
- ✅ Permission gating logic: Verified
- ✅ Workspace selection: Functional
- ✅ Action mapping: Tested with legacy aliases

## Migration Path

Current implementation supports gradual migration from abbreviated to canonical scope keys:
1. **Phase 1** (Current): Legacy aliases handle both old and new scope formats
2. **Phase 2** (Future): CP fully migrates to canonical keys
3. **Phase 3**: Legacy aliases can be removed

## Related Files

- `web/src/workspace/workspaceAccess.ts` - State management, calls CP, stores actions
- `web/src/hooks/useWorkspaceAllowedActions.ts` - Hook for component consumption
- `web/src/utils/permissionUtils.ts` - Utility functions for permission checks
- `web/src/components/Sidebar.tsx` - Example: Context menu gating
- `web/src/pages/ProjectDetailPage.tsx` - Example: Detail page buttons
- `web/src/pages/ProjectsPage.tsx` - Example: Project card actions
