# Canvas BFF Backend

A production-ready FastAPI backend (Backend for Frontend) with:

- Postgres database integration
- Keycloak authentication (for testing)
- Structured logging
- Health checks
- Proper error handling

## Project Structure

```
backend/
├── app/
│   ├── main.py                 # FastAPI app factory with lifespan
│   ├── api/
│   │   ├── exceptions.py       # Custom exception classes
│   │   ├── router.py           # Central router
│   │   └── v1/                 # API v1 endpoints
│   ├── core/
│   │   ├── config.py           # Settings management
│   │   ├── keycloak_config.py  # Keycloak configuration
│   │   ├── logging.py          # Logging setup
│   │   ├── security.py         # Auth dependencies
│   │   └── lifespan.py         # Startup/shutdown
│   ├── models/                 # Pydantic request/response models
│   ├── services/               # Business logic
│   ├── repositories/           # Data access layer
│   ├── db/                     # Database initialization
│   └── utils/                  # Utilities (keycloak, ids, time)
├── .env.example                # Example environment variables
├── requirements.txt            # Python dependencies
└── README.md                   # This file
```

## Docker Deployment (Recommended)

To run the backend and the database together using Docker Compose:

1.  **Navigate to the backend directory:**

    ```bash
    cd packages/canvas/backend
    ```

2.  **Start the services:**

    ```bash
    docker compose up -d --build
    ```

    This command will:
    - Build the backend image (`reinvention-ai/canvas-backend:latest`).
    - Start a PostgreSQL 15 container.
    - Start the backend container on port 8000.
    - Automatically initialize the database tables.

3.  **Verify the deployment:**
    - Check the logs: `docker compose logs -f`
    - Check health endpoint: `curl http://localhost:8000/v1/health/`

## Development Setup

### Prerequisites

- Python 3.9+
- pip or uv
- Postgres running locally (optional, for testing). Ensure a database named
  `canvas_db` exists, or change `DB_NAME` in `.env`.
- Keycloak instance (optional, for auth testing)

### Postgres (Local setup)

If you don't have Postgres locally, you can quickly run one with Docker:

```bash
# Start a postgres container (username/password: admin/admin)
docker run --name canvas-pg -e POSTGRES_DB=canvas_db -e POSTGRES_USER=admin -e POSTGRES_PASSWORD=admin -p 5432:5432 -d postgres:15
```

Then ensure your `.env` has the Postgres credentials set as shown in the
Configuration section.

### Installation

This package is part of the repo’s UV workspace. From the **repository root**:

1. **Install workspace dependencies (includes this backend):**

   ```bash
   uv sync
   ```

2. **Activate the virtual environment** (UV creates it at the root):

   **On Windows (PowerShell):**

   ```powershell
   .venv\Scripts\Activate.ps1
   ```

   **On macOS/Linux:**

   ```bash
   source .venv/bin/activate
   ```

3. **Set up environment:**
   ```bash
   cp .env.example .env
   # Edit .env with your settings
   ```

To work only in this backend directory with a local venv, use `uv sync` in this directory (UV will create a local `.venv` and resolve from `pyproject.toml`).

### Running Locally

**With UV (from repo root after `uv sync`):**
```bash
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Run from the backend directory so the `app` package is found, or set `PYTHONPATH=packages/canvas/backend/src` when running from root.

**With pip/venv:** Use the launcher so the reload worker finds the `app` module:
```bash
cd packages/canvas/backend
.venv/bin/python run.py
```
Or with `PYTHONPATH` set (reload worker must inherit it):
```bash
cd packages/canvas/backend
PYTHONPATH=src .venv/bin/python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Visit `http://localhost:8000/docs` for interactive API documentation (Swagger
UI).

## Configuration

All settings are loaded from environment variables in `.env`:

```env
# App
ENVIRONMENT=dev
DEBUG=true
LOG_LEVEL=INFO

# Server
SERVER_HOST=0.0.0.0
SERVER_PORT=8000

# Postgres
DB_HOST=localhost
DB_PORT=5432
DB_NAME=canvas_db
DB_USER=admin
DB_PASSWORD=admin
DB_SSLMODE=disable

# (Optional) AWS settings are left for compatibility with older DynamoDB setups
AWS_ENDPOINT_URL=http://localhost:8001
AWS_DEFAULT_REGION=us-east-1

# Keycloak (must match frontend VITE_KEYCLOAK_* and redirect URIs)
KEYCLOAK_URL=https://reinventionai-sandbox.accenture.com/keycloak
KEYCLOAK_REALM=eng-sandbox1
KEYCLOAK_CLIENT_ID=canvas-web
REDIRECT_URI=http://localhost:3000/auth/callback
POST_LOGOUT_REDIRECT_URI=http://localhost:3000/auth/logout
KEYCLOAK_VERIFY_SSL=false
```

## API Endpoints

### Health Checks

- `GET /v1/health/` - Basic health check
- `GET /v1/health/db` - Database connectivity check
- `GET /v1/health/ready` - Kubernetes readiness probe

### Auth (Testing Only)

- `POST /v1/auth/login` - Login with username/password
- `POST /v1/auth/validate-token` - Validate JWT token
- `POST /v1/auth/chat` - Protected endpoint requiring Bearer token

### Chat

- `POST /v1/chat/sessions` - Create chat session

## Production Deployment

### Environment Settings

Set these variables in production:

```bash
ENVIRONMENT=prod
DEBUG=false
LOG_LEVEL=INFO
SERVER_HOST=0.0.0.0
SERVER_PORT=8000
```

### Docker

Build and run with Docker:

```bash
docker build -t canvas-bff .
docker run -p 8000:8000 --env-file .env canvas-bff
```

### Docker Compose

For local multi-service setup:

```bash
docker-compose up
```

## Logging

Structured logging is configured in `app/core/logging.py`. Logs are written to
stdout for container-friendly output.

Log levels (configurable via `LOG_LEVEL` env var):

- `DEBUG` - Detailed development information
- `INFO` - General informational messages
- `WARNING` - Warning messages
- `ERROR` - Error messages
- `CRITICAL` - Critical errors

## Error Handling

The application uses custom exception classes in `app/api/exceptions.py`:

- `ValidationError` (400)
- `UnauthorizedError` (401)
- `ForbiddenError` (403)
- `NotFoundError` (404)
- `DatabaseError` (503)
- `ExternalServiceError` (503)

All errors return standardized JSON responses with error codes for programmatic
handling.

## Testing

### Run Health Checks

```bash
curl http://localhost:8000/v1/health/
curl http://localhost:8000/v1/health/db
curl http://localhost:8000/v1/health/ready
```

### Test Auth Flow

```bash
# 1. Login
curl -X POST http://localhost:8000/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "testuser", "password": "testpass"}'

# 2. Use the access_token in Authorization header
curl -X POST http://localhost:8000/v1/auth/chat \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{"message": "Hello"}'
```

## Security Notes

- Auth endpoints are marked **"🧪 Auth Testing (Dev)"** in Swagger
- These should NOT be enabled in production
- Use proper OAuth2/OIDC setup in production
- Keep `.env` and secrets out of version control
- Enable HTTPS in production

## Contributing

- Follow PEP 8 style guide
- Add docstrings to all functions
- Use type hints
- Add logging for important operations
- Update README for new features
