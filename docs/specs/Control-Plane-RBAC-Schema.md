# Control Plane RBAC — Database Schema

> **Status:** Draft  
> **Relates to:** Admin module inside AI Operations Control Plane  
> **Last updated:** July 2026

---

## 1. Overview

The Control Plane RBAC model controls **who can do what inside each platform Tower** (EM, Canvas, Construct, IH). It is separate from the Canvas project/journey RBAC (EPIC-006).

```
Tower (AD group = membership gate)
  └── Module → Feature → Action   (what can be done)
Role
  └── RolePermissions             (role → allowed/denied actions)
AccessGroup
  └── group_roles (join table)    (group carries multiple roles — same tower)
User
  └── user_group_assignments      (user belongs to groups)
Effective Permission = union of all "allow" actions across all roles
                       from all groups the user is in,
                       gated by AD group membership in that tower
```

**Key change from v1:** `access_groups` previously had a single `role_id` column. This has been replaced by a `group_roles` join table to support **multiple roles per group** with union semantics.

---

## 2. Full Schema (PostgreSQL)

### 2.1 Towers

```sql
CREATE TABLE cp_towers (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(20)  NOT NULL UNIQUE,   -- 'EM', 'Canvas', 'Construct', 'IH'
    name        VARCHAR(100) NOT NULL,
    description TEXT,
    ad_group    VARCHAR(200) NOT NULL UNIQUE,   -- Keycloak/AD group name (membership gate)
    status      VARCHAR(20)  NOT NULL DEFAULT 'active',  -- 'active' | 'inactive'
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT cp_towers_status CHECK (status IN ('active', 'inactive'))
);

-- Seed
INSERT INTO cp_towers (code, name, ad_group) VALUES
  ('EM',        'Enterprise Model',  'RAI-EM-Users'),
  ('Canvas',    'Canvas',            'RAI-Canvas-Users'),
  ('Construct', 'Construct',         'RAI-Construct-Users'),
  ('IH',        'Intelligent Hub',   'RAI-IH-Users');
```

### 2.2 Tower Modules

```sql
CREATE TABLE cp_tower_modules (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tower_id    UUID         NOT NULL REFERENCES cp_towers(id),
    code        VARCHAR(50)  NOT NULL,
    name        VARCHAR(100) NOT NULL,
    description TEXT,

    CONSTRAINT cp_tower_modules_unique UNIQUE (tower_id, code)
);
```

### 2.3 Module Features

```sql
CREATE TABLE cp_module_features (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module_id   UUID         NOT NULL REFERENCES cp_tower_modules(id),
    code        VARCHAR(50)  NOT NULL,
    name        VARCHAR(100) NOT NULL,

    CONSTRAINT cp_module_features_unique UNIQUE (module_id, code)
);
```

### 2.4 Feature Actions

```sql
CREATE TABLE cp_feature_actions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    feature_id  UUID         NOT NULL REFERENCES cp_module_features(id),
    code        VARCHAR(100) NOT NULL,   -- e.g. 'view_document', 'upload_document'
    name        VARCHAR(200) NOT NULL,

    CONSTRAINT cp_feature_actions_unique UNIQUE (feature_id, code)
);
```

### 2.5 Roles

```sql
CREATE TABLE cp_roles (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    tower_id    UUID         NOT NULL REFERENCES cp_towers(id),
    name        VARCHAR(100) NOT NULL,
    description TEXT,
    status      VARCHAR(20)  NOT NULL DEFAULT 'draft',
    version     INTEGER      NOT NULL DEFAULT 1,
    created_by  VARCHAR(200),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT cp_roles_status CHECK (status IN ('draft', 'review', 'approved', 'published'))
);

CREATE INDEX idx_cp_roles_tower ON cp_roles(tower_id);
```

### 2.6 Role Permissions

```sql
CREATE TABLE cp_role_permissions (
    role_id     UUID        NOT NULL REFERENCES cp_roles(id) ON DELETE CASCADE,
    action_id   UUID        NOT NULL REFERENCES cp_feature_actions(id),
    effect      VARCHAR(10) NOT NULL DEFAULT 'allow',  -- 'allow' | 'deny'

    PRIMARY KEY (role_id, action_id),
    CONSTRAINT cp_role_permissions_effect CHECK (effect IN ('allow', 'deny'))
);

CREATE INDEX idx_cp_role_permissions_role ON cp_role_permissions(role_id);
```

### 2.7 Access Groups

```sql
CREATE TABLE cp_access_groups (
    id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    tower_id     UUID         NOT NULL REFERENCES cp_towers(id),
    name         VARCHAR(100) NOT NULL,
    description  TEXT,
    member_count INTEGER      NOT NULL DEFAULT 0,
    status       VARCHAR(20)  NOT NULL DEFAULT 'draft',
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT cp_access_groups_status CHECK (status IN ('draft', 'review', 'approved', 'published'))
);

CREATE INDEX idx_cp_access_groups_tower ON cp_access_groups(tower_id);
```

> ⚠️ **If upgrading from v1:** The old `role_id UUID REFERENCES cp_roles(id)` column on this table must be dropped. See [Section 4 — Migration](#4-migration-from-v1-single-role).

### 2.8 Group Roles (Join Table — replaces single role_id)

This is the key change from v1. One group now carries **multiple roles**, all scoped to the same tower.

```sql
CREATE TABLE cp_group_roles (
    group_id    UUID NOT NULL REFERENCES cp_access_groups(id) ON DELETE CASCADE,
    role_id     UUID NOT NULL REFERENCES cp_roles(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    assigned_by VARCHAR(200),

    PRIMARY KEY (group_id, role_id)
);

CREATE INDEX idx_cp_group_roles_group  ON cp_group_roles(group_id);
CREATE INDEX idx_cp_group_roles_role   ON cp_group_roles(role_id);

-- Tower-scoping enforcement: group and role must belong to the same tower
CREATE OR REPLACE FUNCTION cp_check_group_role_tower()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF (SELECT tower_id FROM cp_access_groups WHERE id = NEW.group_id)
    != (SELECT tower_id FROM cp_roles WHERE id = NEW.role_id) THEN
        RAISE EXCEPTION 'group_id and role_id must belong to the same tower';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_cp_group_role_tower
    BEFORE INSERT OR UPDATE ON cp_group_roles
    FOR EACH ROW EXECUTE FUNCTION cp_check_group_role_tower();
```

### 2.9 User Group Assignments

```sql
CREATE TABLE cp_user_group_assignments (
    user_id     VARCHAR(200) NOT NULL,   -- Keycloak subject / user identifier
    group_id    UUID         NOT NULL REFERENCES cp_access_groups(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    assigned_by VARCHAR(200),

    PRIMARY KEY (user_id, group_id)
);

CREATE INDEX idx_cp_user_group_assignments_user  ON cp_user_group_assignments(user_id);
CREATE INDEX idx_cp_user_group_assignments_group ON cp_user_group_assignments(group_id);
```

### 2.10 Approval Workflow

```sql
CREATE TABLE cp_workflow_items (
    id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type     VARCHAR(50)  NOT NULL,   -- 'role' | 'group' | 'user_assignment'
    entity_id       UUID         NOT NULL,
    entity_name     VARCHAR(200) NOT NULL,
    status          VARCHAR(20)  NOT NULL DEFAULT 'draft',
    submitted_by    VARCHAR(200) NOT NULL,
    submitted_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    reviewed_by     VARCHAR(200),
    reviewed_at     TIMESTAMPTZ,
    approved_by     VARCHAR(200),
    approved_at     TIMESTAMPTZ,
    published_at    TIMESTAMPTZ,
    changes_summary TEXT,

    CONSTRAINT cp_workflow_status CHECK (status IN ('draft', 'review', 'approved', 'published'))
);

CREATE INDEX idx_cp_workflow_entity ON cp_workflow_items(entity_type, entity_id);
CREATE INDEX idx_cp_workflow_status ON cp_workflow_items(status);
```

---

## 3. Permission Resolution Query

Compute effective permissions for a user in a given tower (SQL equivalent of the UI's `resolveUserPermissions`):

```sql
-- Effective allowed actions for user X in tower Y
-- Requires: user has AD group membership verified externally (Keycloak)

SELECT DISTINCT fa.id, fa.code, fa.name
FROM cp_user_group_assignments uga
JOIN cp_access_groups ag         ON ag.id = uga.group_id
JOIN cp_group_roles gr           ON gr.group_id = ag.id
JOIN cp_role_permissions rp      ON rp.role_id = gr.role_id
JOIN cp_feature_actions fa       ON fa.id = rp.action_id
JOIN cp_module_features mf       ON mf.id = fa.feature_id
JOIN cp_tower_modules tm         ON tm.id = mf.module_id
WHERE uga.user_id    = :user_id
  AND ag.tower_id    = :tower_id
  AND rp.effect      = 'allow'
  AND ag.status      = 'published'
  AND gr.role_id NOT IN (
      -- Exclude actions that have an explicit deny from any role in scope
      -- (deny from one role does NOT override allow from another — union semantics)
      -- Only deny within the same role_id is applied
      SELECT rp2.role_id
      FROM cp_role_permissions rp2
      WHERE rp2.action_id = rp.action_id
        AND rp2.effect = 'deny'
        AND rp2.role_id = rp.role_id
  )
ORDER BY fa.name;
```

**Semantics (union model):**
- If any role the user holds (via any group) **allows** an action → user has it
- A **deny** in one role does NOT override an **allow** from a different role
- Only an explicit **deny** within the **same role** suppresses the allow from that role

---

## 4. Migration from v1 (Single Role)

If the database was previously created with a single `role_id` column on `cp_access_groups`:

```sql
-- Step 1: Backfill the join table from existing single role_id
INSERT INTO cp_group_roles (group_id, role_id, assigned_at)
SELECT id, role_id, NOW()
FROM cp_access_groups
WHERE role_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- Step 2: Drop the old column
ALTER TABLE cp_access_groups DROP COLUMN IF EXISTS role_id;
ALTER TABLE cp_access_groups DROP COLUMN IF EXISTS role_name;
```

---

## 5. Indexes Summary

| Table | Index | Purpose |
|---|---|---|
| `cp_roles` | `tower_id` | Filter roles by tower |
| `cp_role_permissions` | `role_id` | Permission lookup per role |
| `cp_access_groups` | `tower_id` | Filter groups by tower |
| `cp_group_roles` | `group_id`, `role_id` | Join traversal |
| `cp_user_group_assignments` | `user_id`, `group_id` | User permission resolution |
| `cp_workflow_items` | `entity_type/id`, `status` | Approval queue |

---

## 6. What Changed vs v1 — Summary

| Item | v1 | v2 (current) |
|---|---|---|
| Roles per group | 1 (single `role_id` FK) | Many (`cp_group_roles` join table) |
| Tower-scoping enforcement | Application-only | DB trigger `trg_cp_group_role_tower` |
| Effective permissions | From single role | Union across all roles from all groups |
| `GroupRoleAssignment` type | Not present | New join entity in types + DB |

---

## 7. Related Files

| File | Purpose |
|---|---|
| `src/types/rbac.ts` | TypeScript types mirroring this schema |
| `src/mocks/controlPlane/mockRbac.ts` | Mock data for UI development |
| `src/components/control-plane/admin/GroupManagement.tsx` | UI for managing groups + roles |
| `src/components/control-plane/admin/UserAssignment.tsx` | UI showing effective permissions per user |
