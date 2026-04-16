# Notification Service Demo Runbook

This guide helps you demo the end-to-end notification flow:
- publish a notification to Kafka
- consume it in the notification service
- view it through REST APIs (and optional WebSocket)

## Handoff Quick Start (recommended)

Use this flow when sharing the repo so a new developer can run everything with Docker and then publish from backend.

### 1. Start Notification Stack

```bash
cd /mnt/c/Users/ajith.b.rajendran/project/312826_Canvas/notification
docker compose up -d --build
```

### 2. Verify Service Health

```bash
curl -s http://localhost:8001/health
```

Expected response:

```json
{"status":"healthy"}
```

### 3. Publish from Backend

```bash
cd /mnt/c/Users/ajith.b.rajendran/project/312826_Canvas/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e ../notification/library
python3 scripts/trigger_notification.py
```

### 4. Verify Notification Persisted

```bash
curl -s "http://localhost:8001/api/v1/notifications/unread-count?X-User-ID=user-042"
curl -s "http://localhost:8001/api/v1/notifications?X-User-ID=user-042"
```

If unread count is above 0, end-to-end flow is working.

## Quick Start (WSL, by terminal)

Use these four terminals in parallel during your demo.

### Terminal 1: Infrastructure

```bash
cd /mnt/c/Users/ajith.b.rajendran/project/312826_Canvas/notification
docker compose up -d kafka postgres redis
```

### Terminal 2: Notification Service

```bash
cd /mnt/c/Users/ajith.b.rajendran/project/312826_Canvas/notification/service
python -m venv .venv
source .venv/bin/activate
pip install -e .[dev]
pip install -e ../library

export NOTIF_PORT="8001"
export NOTIF_DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5433/notifications"
export NOTIF_REDIS_URL="redis://localhost:6379/0"
export NOTIF_KAFKA_BROKERS='["localhost:29092"]'

python - <<'PY'
import asyncio
from app.db.session import engine
from app.models.notification import Base


async def main() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await engine.dispose()


asyncio.run(main())
PY
uvicorn app.main:app --reload --host 0.0.0.0 --port 8001
```

### Terminal 3: Publisher (Library)

```bash
cd /mnt/c/Users/ajith.b.rajendran/project/312826_Canvas/notification/library
python -m venv .venv
source .venv/bin/activate
pip install -e .
export REINVENTION_NOTIF_KAFKA_BROKERS='["localhost:29092"]'
python example_publisher.py
```

### Terminal 4: Verify via API

```bash
curl -s "http://localhost:8001/api/v1/notifications?X-User-ID=user-042" | jq
curl -s "http://localhost:8001/api/v1/notifications/unread-count?X-User-ID=user-042" | jq

NOTIF_ID=$(curl -s "http://localhost:8001/api/v1/notifications?X-User-ID=user-042" | python -c "import sys, json; d=json.load(sys.stdin); print(d['items'][0]['id'] if d.get('items') else '')")
curl -s -X PATCH "http://localhost:8001/api/v1/notifications/${NOTIF_ID}/read" | jq
```

If `jq` is not installed, remove `| jq`.

## 1. Demo flow you will show

1. Start local infra (Kafka, Postgres, Redis).
2. Start the notification service.
3. Publish a sample notification using the notification library.
4. Verify notification is consumed and stored.
5. Show it from API (`/api/v1/notifications`).

## 2. Prerequisites

- Docker Desktop running
- Docker Desktop WSL integration enabled for your distro
- Python 3.11+
- WSL terminal (Ubuntu/bash)
- `curl` installed (usually available by default)

Optional but useful:
- `jq` for pretty JSON output

## 3. Open WSL in repo directory

If you are not already in the repo, run:

```bash
cd /mnt/c/Users/ajith.b.rajendran/project/312826_Canvas
```

Then continue with the steps below.

## 4. Start infra (without service container)

From the repository root:

```bash
cd notification
docker compose up -d kafka postgres redis
```

Expected ports:
- Kafka: `9092`
- Notification Postgres host port: `5433`
- Redis: `6379`

## 5. Start notification service locally (WSL terminal #1)

Open a new terminal:

```bash
cd /mnt/c/Users/ajith.b.rajendran/project/312826_Canvas/notification/service
python -m venv .venv
source .venv/bin/activate
pip install -e .[dev]
pip install -e ../library
```

Set env vars for local demo:

```bash
export NOTIF_PORT="8001"
export NOTIF_DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5433/notifications"
export NOTIF_REDIS_URL="redis://localhost:6379/0"
export NOTIF_KAFKA_BROKERS='["localhost:29092"]'
```

Create DB tables (one-time for demo):

```bash
python
```

Then paste and run this in the Python prompt:

```python
import asyncio
from app.db.session import engine
from app.models.notification import Base


async def main() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await engine.dispose()


asyncio.run(main())
exit()
```

Start service:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8001
```

Quick checks:
- `http://localhost:8001/health`
- `http://localhost:8001/docs`

## 6. Publish sample notification (WSL terminal #2)

Open another terminal:

```bash
cd /mnt/c/Users/ajith.b.rajendran/project/312826_Canvas/notification/library
python -m venv .venv
source .venv/bin/activate
pip install -e .
export REINVENTION_NOTIF_KAFKA_BROKERS='["localhost:29092"]'
python example_publisher.py
```

Expected output:
- `Published notification ...`

## 7. Verify notification was consumed and visible (WSL terminal #3)

Open another terminal:

```bash
curl -s "http://localhost:8001/api/v1/notifications?X-User-ID=user-042"
```

If `jq` is installed:

```bash
curl -s "http://localhost:8001/api/v1/notifications?X-User-ID=user-042" | jq
```

You should see `items` with the newly published notification.

Get unread count:

```bash
curl -s "http://localhost:8001/api/v1/notifications/unread-count?X-User-ID=user-042"
```

## 8. Optional: show read/unread actions

First, capture one notification id:

```bash
NOTIF_ID=$(curl -s "http://localhost:8001/api/v1/notifications?X-User-ID=user-042" | python -c "import sys, json; d=json.load(sys.stdin); print(d['items'][0]['id'] if d.get('items') else '')")
echo "$NOTIF_ID"
```

Mark one as read:

```bash
curl -s -X PATCH "http://localhost:8001/api/v1/notifications/${NOTIF_ID}/read"
```

Mark all as read:

```bash
curl -s -X POST "http://localhost:8001/api/v1/notifications/mark-all-read?X-User-ID=user-042"
```

## 9. Optional: quick WebSocket demo

Use any WS client and connect to:

- `ws://localhost:8001/ws/v1/notifications`

If your client supports sending messages, send:

```json
{"type":"ping"}
```

Expected response:

```json
{"type":"pong"}
```

Then publish another notification and show the pushed event.

## 10. Common issues and fixes

1. `ModuleNotFoundError` for service imports:
- Ensure you start from `notification/service`
- Ensure `pip install -e .[dev]` completed in the active venv

2. Kafka consumer disabled warning:
- Ensure `pip install -e ../library` was run in service venv

3. Postgres connection error:
- Ensure docker postgres is running on host `5433`
- Verify `NOTIF_DATABASE_URL` points to `localhost:5433`

4. Docker command not found in WSL:
- Enable Docker Desktop WSL integration
- Restart WSL: `wsl --shutdown` (run in Windows terminal), then reopen Ubuntu

5. No notifications returned:
- Verify published `recipient_user_id` is `user-042`
- Use `X-User-ID=user-042` in API query

## 11. PM demo script (2-3 mins)

1. Show `/docs` and explain endpoints.
2. Publish one notification from library terminal.
3. Call `GET /api/v1/notifications` and show it appears.
4. Show unread count.
5. Mark as read and show unread count changes.
