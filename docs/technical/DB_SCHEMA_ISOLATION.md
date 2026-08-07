# DB Schema Isolation

## Overview

All canvas tables are isolated in the `canvas_backend` schema on a shared PostgreSQL database.
This prevents migrations from accidentally touching other services' tables.

---

## Changes Made

### Migration Files (23 files fixed + 2 new)

**Root cause fix** — `information_schema` queries without a `table_schema` filter would match
columns across all schemas in the shared DB, causing `ADD COLUMN` to be skipped silently then
failing on `CREATE INDEX`.

- Added `table_schema = current_schema()` to every `information_schema.columns` /
  `information_schema.tables` WHERE clause across 23 migration files
- Removed `ALTER TABLE public.{table}` → unqualified `ALTER TABLE {table}` everywhere
- Removed `schema="public"` from `op.create_table()` / `op.drop_table()` in `4b8d1c6f9e2a`
- Fixed 2 new files pulled from dev (`52ff7bc8ab67`, `53b3860f54c4`) with the same issues

**Baseline migration** (`0440942b922c`) — added `CREATE SCHEMA IF NOT EXISTS canvas_backend` +
`SET search_path TO canvas_backend` at the top; `downgrade()` drops and recreates the schema.

**New file** `migrations/helpers.py` — canonical `current_schema()`-aware helpers for future
migrations.

---

### Alembic (`migrations/env.py`)

- `run_migrations_online()`: creates schema and sets `search_path` before running migrations
- `_db_schema` reads from `DB_SCHEMA` env var (fallback: `canvas_backend`)

> **Note:** The `env.py` change ensures `alembic_version` itself lands in `canvas_backend`.
> The baseline migration only controls where the application tables go — it cannot control where
> alembic puts its own tracking table.

> **Note:** `current_schema()` is a built-in PostgreSQL function. It returns the first schema in
> the session's current `search_path` that actually exists.

---

### App Runtime

| File | Change |
|---|---|
| `config.py` | Added `db_schema` field (reads `DB_SCHEMA` env var) |
| `engine.py` | `connect_args={"options": "-c search_path={db_schema}"}` |
| `postgres.py` | `options="-c search_path={db_schema}"` on bare psycopg connection |
| `init_db.py` | `schema=settings.db_schema` on all inspector calls |

---

### K8s Config (`k8s/base/configmap.yaml`)

- `DB_SCHEMA`: new env var added as `canvas_backend`

---

## Best Practices

- **Use unqualified table names in all SQL** — no `public.` or `canvas_backend.` prefixes.
  Let `search_path` resolve the schema automatically.

- **Always add `table_schema = current_schema()`** when querying `information_schema.columns`
  or `information_schema.tables` — prevents cross-schema false matches on a shared database.

- **Use `migrations/helpers.py` for new migrations** — import `add_column_if_not_exists`,
  `drop_column_if_exists`, `add_column_if_table_and_column_not_exists`,
  `drop_column_if_table_and_column_exists` instead of copy-pasting inline `DO $$ BEGIN` blocks.
  These helpers are already schema-agnostic and tested.

- **Never hardcode `schema="public"` in alembic op calls** — `op.create_table()`,
  `op.add_column()`, etc. should always be schema-agnostic (no `schema=` argument).

- **Use `ADD COLUMN IF NOT EXISTS` / `DROP COLUMN IF EXISTS`** (native PostgreSQL syntax) where
  possible — simpler and schema-agnostic without needing `information_schema` queries at all.

- **When pulling new migration files from another branch, always check for `'public'`** — grep
  for `table_schema = 'public'` and `ALTER TABLE public.` before running `alembic upgrade head`.

- **`DB_NAME` and `DB_SCHEMA` are the single source of truth via `configmap.yaml`** — never
  hardcode database or schema names in application code; if SSM overrides them via the K8s
  Secret, that SSM value must also be kept in sync.