# Enterprise Memory Backend (`canvas-em-backend`)

FastAPI backend with Postgres, Poetry-managed in-project virtualenv, and health checks.

## Repository paths

| Context | Path |
|---------|------|
| **Target repo** `canvas-enterprise-memory` | `riai/canvas-em-backend/` |
| **Monorepo (current)** | `EmAdminDashboard/backend/` |

Run all commands below from this directory. CI uses `riai/canvas-em-backend/**` after the split repo is published (see `../REPO_LAYOUT.md`).

## Project Structure

```
backend/
├── alembic.ini
├── docker-compose.yml      # Local Postgres (dev)
├── entrypoint.sh
├── migrations/
│   ├── env.py
│   ├── script.py.mako
│   ├── README
│   └── versions/
├── pyproject.toml
├── poetry.lock
├── .env.example
├── src/app/
│   ├── main.py
│   ├── api/
│   │   ├── router.py
│   │   └── v1/health.py
│   ├── core/config.py
│   ├── db/
│   │   ├── engine.py
│   │   └── models.py
│   └── models/health.py
└── README.md
```

## Prerequisites (Step 0)

- Python 3.11+
- [Poetry](https://python-poetry.org/)
- Docker (for containerized Postgres)
- All commands run from this folder (`riai/canvas-em-backend/` in the target repo)

## Steps 0–4 completion checklist

| Step | What | Status |
|------|------|--------|
| 0 | Prerequisites above | Ready |
| 1 | Poetry project, `src/app`, `alembic.ini`, `docker-compose.yml`, health API | Done |
| 2 | `migrations/env.py`, default `script.py.mako`, `migrations/README`, psycopg v3 only | Done |
| 3 | `Collection` model (`collections` table) | Done |
| 4 | Alembic-only schema (no `init_db` / `create_all`) | Done |

Verify setup (no Postgres required for import check):

```powershell
poetry install
poetry run python -c "from app.db.models import Collection; print(Collection.__tablename__)"
$env:DB_HOST='localhost'; $env:DB_PORT='5432'; $env:DB_NAME='em_admin'
$env:DB_USER='admin'; $env:DB_PASSWORD='admin'
poetry run alembic heads
```

## CI

On push/PR that touch `riai/canvas-em-backend/**` in repo `canvas-enterprise-memory`, GitHub Actions (`backend.yml` at repo root) runs:

- `alembic upgrade head` against Postgres 15
- `alembic check`

See repo root `alembic.md` for the full migration plan.

## Development Setup

### 1. Poetry — project-scoped virtualenv (one-time)

```bash
poetry config virtualenvs.in-project true
```

This creates `.venv` in this directory (same pattern as Canvas `backend/README.md`).

### 2. Install dependencies

```bash
poetry lock    # if poetry.lock is missing or dependencies changed
poetry install
```

### 3. Activate the virtual environment

**Windows (PowerShell):**

```powershell
.\.venv\Scripts\Activate.ps1
```

**macOS / Linux:**

```bash
source .venv/bin/activate
```

### 4. Environment file

```bash
cp .env.example .env
# Edit .env if needed (defaults match docker-compose Postgres)
```

## Local Postgres (Docker Compose)

Aligned with Canvas `backend/docker-compose.yml` — Postgres 15, healthcheck, data volume.

From this directory:

```bash
docker compose up -d
```

Verify Postgres:

```bash
docker compose ps
docker compose logs -f postgres
```

Defaults in `.env.example`:

| Variable | Value |
|----------|--------|
| `POSTGRES_DB` / `DB_NAME` | `em_admin` |
| `POSTGRES_USER` / `DB_USER` | `admin` |
| `POSTGRES_PASSWORD` / `DB_PASSWORD` | `admin` |
| `DB_HOST` | `localhost` |
| `DB_PORT` | `5432` |

**Port conflict:** If Canvas Postgres is already bound to `5432`, either stop it or set `DB_PORT=5433` in `.env` and change `docker-compose.yml` ports to `"5433:5432"`.

### Using Canvas Postgres instead

If you already run `backend/docker-compose.yml` from the main Canvas project:

1. Create the database:  
   `docker exec -it canvas-postgres psql -U admin -c "CREATE DATABASE em_admin;"`
2. Point `.env` at the same host/port/user/password as Canvas, with `DB_NAME=em_admin`.

## Running the API locally

With venv activated (or via `poetry run`):

```bash
poetry run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Or after `Activate.ps1`:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

## Health endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /v1/health/` | Basic health |
| `GET /v1/health/db` | Postgres connectivity |
| `GET /v1/health/ready` | Readiness (DB required) |

```bash
curl http://localhost:8000/v1/health/
curl http://localhost:8000/v1/health/db
curl http://localhost:8000/v1/health/ready
```

`/v1/health/db` and `/ready` return **503** until Postgres is up and credentials in `.env` are correct.

## Configuration

Settings load from `.env` via `pydantic-settings` (`app/core/config.py`).

See `.env.example` for all variables. Keep `POSTGRES_*` and `DB_*` in sync when using `docker compose`.

## Database schema (Alembic only)

Schema is applied with migrations, not `create_all`. From this directory:

```bash
docker compose up -d
copy .env.example .env   # if needed
poetry run alembic upgrade head
poetry run alembic check
```

See `migrations/README` and repo root `alembic.md` for the full workflow.

## Stop local Postgres

```bash
docker compose down
# docker compose down -v   # also remove volume
```
