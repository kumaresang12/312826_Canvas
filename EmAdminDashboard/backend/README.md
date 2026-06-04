# Enterprise Memory Backend (`canvas-em-backend`)

FastAPI backend with Postgres, Poetry, and Alembic migrations.

**Paths:** Target repo `riai/canvas-em-backend/` · Monorepo `EmAdminDashboard/backend/` (see [`../REPO_LAYOUT.md`](../REPO_LAYOUT.md)).

## Prerequisites

- Python 3.11+
- [Poetry](https://python-poetry.org/)
- Docker Desktop (for Compose)

## Local setup (Docker Compose)

### 1. Install dependencies

```bash
poetry config virtualenvs.in-project true   # one-time
poetry install
```

**Windows:** `.\.venv\Scripts\Activate.ps1` · **macOS/Linux:** `source .venv/bin/activate`

### 2. Environment

```bash
cp .env.example .env
```

Keep `POSTGRES_*` and `DB_*` aligned (defaults: `em_admin` / `admin` / `admin`, `DB_HOST=localhost`, `DB_PORT=5432`).

### 3. Start Postgres

```bash
docker compose up -d
docker compose ps
```

If port `5432` is taken (e.g. Canvas Postgres), set `DB_PORT=5433` in `.env` and map `"5433:5432"` in `docker-compose.yml`.

### 4. Apply migrations

```bash
poetry run alembic upgrade head
```

### 5. Run the API on the host

```bash
poetry run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Verify:

```bash
curl http://localhost:8000/v1/health/
curl http://localhost:8000/v1/health/db
```

### Optional: API + Postgres in Docker

Migrations run automatically via `entrypoint.sh` before uvicorn:

```bash
docker compose --profile app up -d --build
```

Postgres-only Compose (API on host) remains the default: `docker compose up -d`.

### Stop services

```bash
docker compose down
# docker compose down -v   # drop data volume
```

---

## Database migrations (Alembic)

Schema is managed **only** through Alembic (not `create_all`). After you change `src/app/db/models.py`:

### 1. Ensure Postgres is up

```bash
docker compose up -d
```

### 2. Generate a revision

```bash
poetry run alembic revision --autogenerate -m "describe your change"
```

Review the new file under `migrations/versions/` before committing. Use normal `op.create_table` / `op.add_column` operations (no manual `IF NOT EXISTS` unless ops requires it).

### 3. Apply and verify

```bash
poetry run alembic upgrade head
poetry run alembic check
poetry run alembic current
```

### Common commands

| Command | Purpose |
|---------|---------|
| `alembic revision --autogenerate -m "..."` | New migration from model diff |
| `alembic upgrade head` | Apply all pending migrations |
| `alembic downgrade -1` | Roll back one revision |
| `alembic history --verbose` | Migration history |
| `alembic heads` | Must show a single head before merge |
| `alembic check` | Models match DB (run before PR) |

If autogenerate says the DB is behind: run `alembic upgrade head` first, then generate again.

More detail: [`migrations/README`](migrations/README) · [`../alembic.md`](../alembic.md).

---

## Health endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /v1/health/` | Liveness |
| `GET /v1/health/db` | Postgres connectivity |
| `GET /v1/health/ready` | Readiness (DB required) |

## Configuration

Settings load from `.env` via `app/core/config.py`. See `.env.example` for variables.

Optional `DB_URL` override for Alembic (use `postgresql+psycopg://...`).

## CI

On push/PR to `riai/canvas-em-backend/**` in repo `canvas-enterprise-memory`, GitHub Actions runs `alembic upgrade head` and `alembic check` against Postgres 15.
