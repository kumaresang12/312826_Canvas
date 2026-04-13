# Notification Service

FastAPI service for managing notifications. Consumes notifications from Kafka, persists to PostgreSQL, and provides REST/WebSocket APIs.

## Features

- **REST API** for CRUD operations on notifications
- **WebSocket** for real-time push notifications to frontend clients
- **Kafka integration** for consuming published notifications
- **Read/Unread state** management
- **Advanced filtering** by priority, organization, status
- **Full-text search** across notification titles and descriptions
- **Soft-delete** with retention policies

## Quick Start

### Prerequisites

- Python 3.11+
- Docker & Docker Compose (for local dev services)
- PostgreSQL 14+
- Kafka (via docker-compose)
- Redis (via docker-compose)

### Port Configuration

| Environment | Port | Notes |
|-------------|------|-------|
| **Production** | 8000 | Service runs in separate container with its own port 8000 |
| **Local Dev** | 8001 | Uses port 8001 to avoid conflict with backend service on 8000 |

### Local Infrastructure Ports

| Service | Local Host Port | Container Port | Why |
|---------|-----------------|----------------|-----|
| Notification API | 8001 | 8001 | Avoid conflict with backend API on 8000 |
| Notification Postgres | 5433 | 5432 | Avoid conflict with backend Postgres on 5432 |


## Kafka Usage & Configuration

Kafka is used for event streaming. By default, the service expects Kafka at `kafka:9092` (the service name in Docker Compose). If running outside Docker, use `localhost:9092`.

Override the broker address in your `.env` or environment variables:

```
NOTIF_KAFKA_BROKERS=["kafka:9092"]
```

This matches the platform's KRaft/PLAINTEXT Kafka setup. See your team's Compose file for details.

---

### 1. Start Services

```bash
docker-compose up -d
```

This starts:
- Kafka + Zookeeper
- PostgreSQL (host port 5433)
- Redis
- Notification Service (on port 8001 for local dev)

### 2. Install Dependencies

```bash
pip install -e ".[dev]"
```

### 3. Run Database Migrations

```bash
alembic upgrade head
```

### 4. Start the Service

**Local Development (with port override to avoid conflict with backend on 8000):**
```bash
NOTIF_PORT=8001 uvicorn app.main:app --reload
```

**Production (uses default port 8000):**
```bash
uvicorn app.main:app --reload
```

The service will be available at the configured port (default: `http://localhost:8000` for production, `http://localhost:8001` for local dev).

**Note:** In local development, the notification service uses port **8001** to avoid conflicts with the backend service on port **8000**. In production, each service runs in separate containers and can both use port **8000** on their respective hosts.

## API Documentation

Interactive API documentation available at:
- **Local Dev:** `http://localhost:8001/docs` and `http://localhost:8001/redoc`
- **Production:** `http://localhost:8000/docs` and `http://localhost:8000/redoc` (or your prod domain)

## Key Endpoints

### REST API

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/v1/notifications` | List notifications with filtering/pagination |
| `GET` | `/api/v1/notifications/{id}` | Get notification details |
| `PATCH` | `/api/v1/notifications/{id}/read` | Mark as read |
| `PATCH` | `/api/v1/notifications/{id}/unread` | Mark as unread |
| `POST` | `/api/v1/notifications/mark-all-read` | Mark all as read |
| `GET` | `/api/v1/notifications/unread-count` | Get unread count |
| `DELETE` | `/api/v1/notifications/{id}` | Soft-delete notification |

### WebSocket

| Endpoint | Description |
|----------|-------------|
| `ws://localhost:8001/ws/v1/notifications` (local dev) | Real-time notification stream |
| `ws://localhost:8000/ws/v1/notifications` (production) | Real-time notification stream |

## Environment Variables

Use `.env.example` for local development (port 8001) or `.env.production` for production deployment (port 8000).

### Local Development Setup

```bash
# Copy example (uses port 8001 to avoid conflict with backend)
cp .env.example .env
```

### Production Setup

```bash
# Copy production config (uses port 8000)
cp .env.production .env
# Update with your production values
export $(cat .env | xargs)
```

Key environment variables:

- `NOTIF_PORT` - Service port (8001=local, 8000=production)
- `NOTIF_DATABASE_URL` - PostgreSQL connection string
- `NOTIF_REDIS_URL` - Redis connection string
- `NOTIF_KAFKA_BROKERS` - Kafka broker addresses
- `NOTIF_CORS_ORIGINS` - Allowed frontend origins

## Architecture

The service follows a layered architecture:

```
FastAPI App
    ↓
REST Endpoints / WebSocket
    ↓
Service Layer (Business Logic)
    ↓
Kafka Consumer Worker (Background)
    ↓
SQLAlchemy ORM Models
    ↓
PostgreSQL Database
```

## Testing

```bash
pytest tests/
```

## Deployment

See [k8s/](../k8s/) for Kubernetes manifests.

## License

Copyright © Accenture
