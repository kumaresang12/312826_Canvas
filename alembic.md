# Alembic setup — Canvas `backend` and EmAdminDashboard replication

This document captures how Alembic is configured in `backend/`, and the steps to mirror that setup under `EmAdminDashboard/backend` for a minimal schema: one table `collections` with `id` (primary key) and `status` (NOT NULL string).

---

## Part 1 — Canvas `backend` specifications

### Layout

| Path | Role |
|------|------|
| `backend/alembic.ini` | Alembic config: `script_location`, logging, post-write hooks |
| `backend/migrations/env.py` | Runtime DB URL, model metadata, autogenerate filters, online/offline runners |
| `backend/migrations/script.py.mako` | Template for new revisions (includes idempotent DDL helpers) |
| `backend/migrations/versions/` | Applied revision chain (single head in production) |
| `backend/migrations/versions_backup/` | Historical migrations (not on the active chain) |
| `backend/migrations/README` | Operator docs (commands, idempotency, troubleshooting) |
| `backend/src/app/db/models.py` | SQLModel table definitions (source of truth for autogenerate) |
| `backend/src/app/db/init_db.py` | Optional `create_all()` via `CANVAS_ALLOW_CREATE_ALL` |
| `backend/entrypoint.sh` | Container startup: `alembic upgrade head` then app process |

### Dependencies (`backend/pyproject.toml`)

- `alembic = "^1.18.4"`
- `sqlmodel = ">=0.0.32,<0.0.33"`
- `psycopg2-binary` (Alembic URL in `env.py` uses `postgresql+psycopg2://`)
- `python-dotenv` (loads `backend/.env` from `migrations/env.py`)
- Dev: `ruff` (formats new migrations via `alembic.ini` post-write hook)

### `alembic.ini` highlights

```ini
[alembic]
script_location = %(here)s/migrations
prepend_sys_path = .
path_separator = os
sqlalchemy.url = postgresql+psycopg2://   # placeholder; real URL set in env.py

[post_write_hooks]
hooks = ruff
ruff.type = exec
ruff.executable = ruff
ruff.options = format REVISION_SCRIPT_FILENAME
```

The URL is **not** stored in the ini file at runtime. `env.py` builds it from env vars and passes it directly to `context.configure()` / `create_engine()` to avoid `%`-interpolation issues in passwords.

### Database URL resolution (`migrations/env.py`)

1. Load `backend/.env` via `load_dotenv`.
2. Prefer `DB_URL` if set (full SQLAlchemy URL).
3. Else require all of: `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, `DB_NAME`.
4. Build `postgresql+psycopg2://{user}:{quote_plus(password)}@{host}:{port}/{name}`.

App runtime uses `postgresql+psycopg` in `src/app/db/engine.py`; Alembic uses `psycopg2` — both talk to the same Postgres instance.

### Metadata and autogenerate

- `sys.path` adds `backend/src` so `from app.db import models` loads `src/app/db/models.py`.
- `target_metadata = SQLModel.metadata`.
- **`include_object` filter**: autogenerate only touches tables present in `SQLModel.metadata`. Prevents dropping tables owned by other services on a shared database.
- **Custom renderer**: `AutoString` → `sa.String` in generated migrations.
- **SAWarning filter**: ignores circular-FK sort warnings (harmless for migrations).

### Dual schema management model

Documented in `migrations/README`; current production path:

1. **`init_db()`** — `SQLModel.metadata.create_all(engine)` when `CANVAS_ALLOW_CREATE_ALL=true` (default). Can be disabled so only Alembic applies schema.
2. **Alembic** — incremental, versioned changes; revisions stored in `alembic_version`.

**Current startup** (`entrypoint.sh`): only `alembic upgrade head` (no `init_db` in entrypoint). `main.py` lifespan also has `init_db()` commented out. Schema is driven by migrations in deploy.

Migrations are expected to be **idempotent** when `create_all` may have run first. `script.py.mako` injects helpers into every new file:

- `_add_column_if_not_exists(table, column, definition)`
- `_drop_column_if_exists(table, column)`

README also recommends `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, etc., instead of bare `op.add_column()` / `op.create_table()` where re-runs matter.

### Revision chain

- Baseline: `0440942b922c_baseline_schema.py` (`down_revision = None`) — full schema snapshot.
- Subsequent revisions form a linear (or occasionally merged) chain under `migrations/versions/`.
- `versions_backup/` is archival; not part of the active chain.

### Common commands (run from `backend/`)

```bash
alembic revision --autogenerate -m "description"
alembic upgrade head
alembic check
alembic current
alembic history --verbose
alembic heads          # must be exactly one before merge
alembic downgrade -1
```

### Docker integration

`backend/Dockerfile` copies `alembic.ini`, `migrations/`, sets `PYTHONPATH=/app/src`, and uses `ENTRYPOINT ["/entrypoint.sh"]` which runs `alembic upgrade head` before `uvicorn`.

### Environment variables (Alembic)

From `backend/.env.example` (database section):

- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSLMODE` (app settings)
- Optional `DB_URL` (Alembic override)
- `CANVAS_ALLOW_CREATE_ALL` (init_db only)

---

## Part 2 — EmAdminDashboard/backend (greenfield plan)

**Do not mirror Canvas migration patterns blindly.** Canvas optimizes for a shared, brownfield database. EmAdmin uses a **dedicated** `em_admin` database — follow the plan below instead of Part 2’s original “copy Canvas” steps (archived in [Part 2 appendix](#part-2-appendix--original-canvas-copy-steps-deprecated-for-emadmin)).

### What we avoid (and how)

| # | Non-standard Canvas pattern | EmAdmin approach |
|---|----------------------------|------------------|
| 1 | `create_all` + Alembic | **Alembic only** — remove `init_db` / `EM_ADMIN_ALLOW_CREATE_ALL` from the runtime path |
| 2 | Idempotent `IF NOT EXISTS` migrations | **Standard revisions** — `op.create_table` / `op.add_column`; each runs once per env |
| 3 | `psycopg2` (Alembic) vs `psycopg` (app) | **Single driver** — `postgresql+psycopg` in `env.py` and `engine.py` |
| 4 | Full SQL baseline snapshot | **Small autogenerated** first revision from models |
| 5 | Unbounded `status`, no timestamps | **`status` VARCHAR(64)**, `created_at` / `updated_at` TIMESTAMPTZ |
| 6 | No CI / migration verification | **CI**: Postgres service + `alembic upgrade head` + `alembic check` |

### Current state (done)

- Step 0–1: Poetry project, `src/app`, `Collection` model (to be updated in Step 3), `alembic.ini`, `entrypoint.sh`
- Local dev: `README.md`, `docker-compose.yml` (Postgres), `/v1/health/*`
- **Done:** `migrations/env.py`, `script.py.mako`, `README`, updated `models.py` (Step 2–3)
- **Done:** Step 4 — Alembic-only schema path (no `init_db` / `create_all`)
- **Not done:** first revision (Step 5), CI, Dockerfile

### Target schema (initial)

| Table | Column | Type | Constraints |
|-------|--------|------|-------------|
| `collections` | `id` | UUID | PRIMARY KEY, default `gen_random_uuid()` optional |
| `collections` | `status` | `VARCHAR(64)` | NOT NULL |
| `collections` | `created_at` | `TIMESTAMPTZ` | NOT NULL, server default `now()` |
| `collections` | `updated_at` | `TIMESTAMPTZ` | NOT NULL, server default `now()` |

Table name: `collections`. Class: `Collection`.

---

### Step 0 — Prerequisites ✅

- Python 3.11+, Poetry, Docker (for local Postgres)
- Commands run from `EmAdminDashboard/backend/`

---

### Step 1 — Scaffold ✅

See `EmAdminDashboard/backend/README.md` for venv and `docker compose up -d`.

---

### Step 2 — Alembic environment (standard template)

**Do not copy** Canvas `script.py.mako` (idempotent helpers) or Canvas `migrations/README` (idempotent rules).

1. **`alembic.ini`** — already present; keep ruff post-write hook.

2. **`migrations/script.py.mako`** — use Alembic’s **default** template (no `_add_column_if_not_exists`):

   ```bash
   cd EmAdminDashboard/backend
   poetry run alembic init migrations   # only if rebuilding; else add mako manually
   ```

   Or copy from a fresh `alembic init` output, not from Canvas.

3. **`migrations/env.py`** — adapt from Canvas `env.py` with these **changes**:

   | Keep | Change / omit |
   |------|----------------|
   | `_resolve_db_url()`, `load_dotenv(../.env)` | Build URL with `postgresql+psycopg://` (not `psycopg2`) |
   | `sys.path` → `src`, `from app.db import models` | Same |
   | `target_metadata = SQLModel.metadata` | Same |
   | `AutoString` renderer | Same |
   | `include_object` filter | **Omit** unless EmAdmin later shares a DB with other services |
   | — | Drop `psycopg2-binary` from `pyproject.toml` after `env.py` uses psycopg3 only |

4. **`migrations/README`** — short EmAdmin-specific doc:
   - Migrations-only; no `create_all`
   - Review autogenerate; use normal `op.*` operations
   - `alembic upgrade head` before deploy; `alembic check` before PR

---

### Step 3 — Update SQLModel (`src/app/db/models.py`)

Align model with migration (bounded `status`, timestamps):

```python
import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, String, TIMESTAMP, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlmodel import Field, SQLModel


class Collection(SQLModel, table=True):
    __tablename__ = "collections"

    id: uuid.UUID = Field(
        default_factory=uuid.uuid4,
        sa_column=Column(PG_UUID(as_uuid=True), primary_key=True),
    )
    status: str = Field(
        max_length=64,
        sa_column=Column(String(64), nullable=False),
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False),
    )
```

`env.py` must import `app.db.models` so metadata is registered.

---

### Step 4 — Remove dual schema path

1. **Delete or gut `init_db.py`** — remove `create_all` and `EM_ADMIN_ALLOW_CREATE_ALL`; optional thin module that only documents “use Alembic”.

2. **Remove from `.env.example`:** `EM_ADMIN_ALLOW_CREATE_ALL`.

3. **`entrypoint.sh`** — keep only:

   ```sh
   alembic upgrade head
   exec "$@"
   ```

4. **Never** call `create_all` in lifespan, entrypoint, or CI.

---

### Step 5 — First migration (standard, non-idempotent)

Prerequisites: Postgres up (`docker compose up -d`), `.env` copied from `.env.example`.

```bash
cd EmAdminDashboard/backend
poetry install
poetry run alembic revision --autogenerate -m "create collections table"
```

**Review** the generated file. Expect normal Alembic ops, e.g.:

```python
def upgrade() -> None:
    op.create_table(
        "collections",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=False),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("collections")
```

**Do not** replace with `CREATE TABLE IF NOT EXISTS`.

```bash
poetry run alembic upgrade head
poetry run alembic current
poetry run alembic check
```

Fresh DB only: if you experimented with `create_all`, drop DB or `docker compose down -v` before `upgrade head`.

---

### Step 6 — Verify locally

```bash
docker compose up -d
poetry run alembic upgrade head
curl http://localhost:8000/v1/health/db    # after uvicorn is running
```

```bash
docker exec -it em-admin-postgres psql -U admin -d em_admin -c '\d collections'
```

---

### Step 7 — CI migration gate

Add to `EmAdminDashboard/.github/workflows/backend.yml` (or extend when workflow exists):

```yaml
services:
  postgres:
    image: postgres:15-alpine
    env:
      POSTGRES_DB: em_admin
      POSTGRES_USER: admin
      POSTGRES_PASSWORD: admin
    ports:
      - 5432:5432
    options: >-
      --health-cmd "pg_isready -U admin -d em_admin"
      --health-interval 5s
      --health-timeout 5s
      --health-retries 5

steps:
  - run: poetry install
    working-directory: EmAdminDashboard/backend
  - run: poetry run alembic upgrade head
    working-directory: EmAdminDashboard/backend
    env:
      DB_HOST: localhost
      DB_PORT: 5432
      DB_NAME: em_admin
      DB_USER: admin
      DB_PASSWORD: admin
      DB_SSLMODE: disable
  - run: poetry run alembic check
    working-directory: EmAdminDashboard/backend
    env: { ... same ... }
```

---

### Step 8 — Dockerfile (when containerizing)

- Copy `alembic.ini`, `migrations/`, `src/`
- `PYTHONPATH=/app/src`
- `ENTRYPOINT` → `entrypoint.sh` (Alembic only, then `uvicorn`)
- Optional: run migrations in a **Kubernetes Job** instead of app entrypoint for stricter ops (industry pattern at scale)

---

### Step 9 — Ongoing workflow

1. Edit `models.py`
2. `alembic revision --autogenerate -m "describe change"`
3. Human-review migration (no idempotent rewrites)
4. `alembic upgrade head` locally
5. PR: `alembic check`, `alembic heads` (single head)

---

## Part 3 — Canvas vs EmAdminDashboard

| Aspect | Canvas `backend` | EmAdmin `backend` (greenfield) |
|--------|------------------|--------------------------------|
| Schema authority | Alembic + optional `create_all` | **Alembic only** |
| Migration style | Idempotent / shared-DB safe | **Standard linear revisions** |
| DB driver | psycopg2 (Alembic) + psycopg (app) | **psycopg v3 only** |
| Baseline | Large SQL snapshot | **Autogenerate `collections`** |
| `include_object` | Yes | **No** (dedicated DB) |
| CI migrations | Not in alembic.md | **`upgrade head` + `check`** |

---

## Part 4 — Implementation checklist (remaining)

| Task | Status |
|------|--------|
| `migrations/env.py` (psycopg3, no `include_object`) | Done |
| Default `script.py.mako` + `migrations/README` | Done |
| Update `models.py` (status length, timestamps) | Done |
| Drop `psycopg2-binary` from `pyproject.toml` | Done |
| Remove `init_db` / `EM_ADMIN_ALLOW_CREATE_ALL` | Done |
| First revision + `alembic upgrade head` | Pending |
| CI workflow for migrations | Pending |
| Dockerfile | Pending |

---

## Part 2 appendix — Original Canvas copy steps (deprecated for EmAdmin)

<details>
<summary>Legacy steps 2–8 — use only if EmAdmin must share Canvas’s database</summary>

The original plan copied Canvas idempotent migrations, `psycopg2`, `include_object`, and `CREATE TABLE IF NOT EXISTS`. **Do not use for dedicated `em_admin` DB.**

_Original Step 2–8 content preserved for reference: copy `env.py`/`script.py.mako` from Canvas, idempotent baseline, `EM_ADMIN_ALLOW_CREATE_ALL`, etc. See git history of this file if needed._

</details>

---

## Notes

- **Canvas Part 1** remains the reference for the Canvas BFF service only.
- **Table name:** SQL `collections`, model `Collection`.
- If EmAdmin ever **shares** Canvas Postgres with other apps, reintroduce `include_object` only — still avoid `create_all` + idempotent migrations unless required by ops.
