# Canvas BFF Backend

A FastAPI Backend for Frontend (BFF) with:

- PostgreSQL database integration
- Keycloak OAuth2/OIDC authentication with server-side sessions
- Structured logging
- Health checks
- Centralized error handling

## Project Structure

```
backend/
├── src/app/
│   ├── main.py                 # FastAPI application factory and lifespan
│   ├── api/
│   │   ├── exceptions.py       # Custom exception classes
│   │   ├── router.py           # Central v1 router
│   │   └── v1/                 # API v1 endpoints
│   ├── core/                   # Configuration, logging, and security
│   ├── models/                 # Request, response, and database models
│   ├── services/               # Business logic
│   ├── repositories/           # Data access layer
│   ├── db/                     # Database connections and initialization
│   └── utils/                  # Shared utilities
├── migrations/                 # Alembic database migrations
├── .env.example                # Example environment variables
├── docker-compose.yml          # Local service definitions
├── pyproject.toml              # Python dependencies and tooling
└── README.md                   # This file
```

## Docker Deployment (Recommended)

To run the backend and its local dependencies with Docker Compose:

1. **Navigate to the backend directory:**

   ```bash
   cd backend
   ```

2. **Create the environment file and start the services:**

   ```bash
   cp .env.example .env
   docker compose up -d --build
   ```

   Set the required values in `.env` before starting. This command will:
   - Build the backend image (`reinvention-ai/canvas-backend:latest`).
   - Start PostgreSQL 15, Redis, and MinIO containers.
   - Start the backend container on port 8000.
   - Apply Alembic database migrations before the application starts.

3. **Verify the deployment:**
   - Check the logs: `docker compose logs -f`
   - Check the health endpoint: `curl http://localhost:8000/v1/health/`

## Development Setup

### Prerequisites

- Python 3.11+
- Poetry 1.8+
- PostgreSQL running locally with a database and credentials matching `.env`
- Redis and Keycloak for session-based authentication

### Postgres (Local setup)

If you do not have PostgreSQL locally, you can run it with Docker:

```bash
# Start a PostgreSQL container (username/password: admin/admin)
docker run --name canvas-pg -e POSTGRES_DB=canvas_db -e POSTGRES_USER=admin -e POSTGRES_PASSWORD=admin -p 5432:5432 -d postgres:15
```

Then set the corresponding `DB_*` values in `.env`.

### Installation

1. **Configure Poetry for a project-scoped virtual environment (one time):**

   ```bash
   poetry config virtualenvs.in-project true
   ```

2. **Install dependencies:**

   ```bash
   poetry install
   ```

3. **Activate the virtual environment:**

   **On Windows (PowerShell):**

   ```powershell
   .venv\Scripts\Activate.ps1
   ```

   **On macOS/Linux:**

   ```bash
   source .venv/bin/activate
   ```

4. **Set up the environment:**

   ```bash
   cp .env.example .env
   # Edit .env with your settings
   ```

5. **Apply database migrations:**

   ```bash
   poetry run alembic upgrade head
   ```

### Running Locally

```bash
poetry run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

OpenAPI and documentation endpoints are protected with `X-API-Key`.

```bash
curl -H "X-API-Key: <your-docs-key>" http://localhost:8000/openapi.json
```

Swagger UI is available at `http://localhost:8000/docs` and requires the same
`X-API-Key` header.

## Configuration

Copy `.env.example` to `.env` and provide values appropriate for your
environment. Common settings include:

```env
# App
ENVIRONMENT=dev
DEBUG=true
LOG_LEVEL=INFO

# Server
SERVER_HOST=0.0.0.0
SERVER_PORT=8000

# PostgreSQL
DB_HOST=localhost
DB_PORT=5432
DB_NAME=canvas_db
DB_USER=admin
DB_PASSWORD=admin
DB_SSLMODE=disable

# Redis-backed BFF sessions
REDIS_URL=redis://localhost:6379/0
AUTH_SESSION_STORE_BACKEND=redis

# Keycloak OAuth2/OIDC
KEYCLOAK_URL=http://localhost:8080
KEYCLOAK_REALM=<realm>
KEYCLOAK_BFF_CLIENT_ID=<client-id>
KEYCLOAK_BFF_CLIENT_SECRET=<client-secret>

# Docs/OpenAPI protection
VALID_API_KEYS=local-docs-key
```

See `.env.example` for the complete list of supported settings.

## API Endpoints

### Health Checks

- `GET /v1/health/` - Basic health check
- `GET /v1/health/db` - Database connectivity check
- `GET /v1/health/ready` - Readiness probe

### Auth (Testing Only)

- `GET /login` - Start the Keycloak authorization-code flow
- `GET /auth/callback` - Handle the Keycloak callback
- `GET /logout` - End the BFF and Keycloak sessions
- `GET /v1/auth/me` - Return the authenticated user
- `GET /v1/auth/token` - Return a bearer token for local API testing only

### Chat

- `/v1/chat-sessions/*` - Chat-session and chat-summary operations

## Production Deployment

### Environment Settings

Set production-safe values, including:

```bash
ENVIRONMENT=prod
DEBUG=false
LOG_LEVEL=INFO
SERVER_HOST=0.0.0.0
SERVER_PORT=8000
AUTH_SESSION_COOKIE_SECURE=true
```

Also configure production PostgreSQL, Redis, Keycloak, API keys, allowed
origins, and external service credentials.

### Docker

From the repository root, build and run the image:

```bash
docker build -f backend/Dockerfile -t canvas-bff .
docker run -p 8000:8000 --env-file backend/.env canvas-bff
```

The container applies Alembic migrations before starting the application.

### Docker Compose

For the local multi-service setup, run this from `backend/`:

```bash
docker compose up
```

## Logging

Logging is configured in `src/app/core/logging.py`. Logs are written to stdout
for container-friendly collection.

Log levels (configurable with the `LOG_LEVEL` environment variable):

- `DEBUG` - Detailed development information
- `INFO` - General informational messages
- `WARNING` - Warning messages
- `ERROR` - Error messages
- `CRITICAL` - Critical errors

## Error Handling

The application defines custom exception classes in
`src/app/api/exceptions.py`:

- `ValidationError` (400)
- `UnauthorizedError` (401)
- `ForbiddenError` (403)
- `NotFoundError` (404)
- `DatabaseError` (503)
- `ExternalServiceError` (503)

Unhandled `ValueError` exceptions return a JSON 400 response, and other
unhandled exceptions return a JSON 500 response. Individual routes may also
return FastAPI `HTTPException` responses.

## Testing

### Run Health Checks

```bash
curl http://localhost:8000/v1/health/
curl http://localhost:8000/v1/health/db
curl http://localhost:8000/v1/health/ready
```

These endpoints may require requests from an allowed internal source,
depending on the network-security configuration.

### Test Auth Flow

1. Open `http://localhost:8000/login` in a browser to complete the Keycloak
   login flow.
2. The backend stores tokens server-side and sets an opaque session cookie.
3. With that cookie, call `GET /v1/auth/me` to inspect the authenticated user.
4. For local API testing only, call `GET /v1/auth/token` with the session cookie
   (or `X-Session-Id`) to retrieve a bearer token.

## Security Notes

- OAuth2/OIDC tokens are managed by the backend and are not exposed to the
  frontend during the normal BFF flow.
- `GET /v1/auth/token` is intended only for local API testing.
- Keep `.env`, API keys, credentials, and tokens out of version control.
- Use HTTPS and secure cookies in production.
- Restrict CORS origins and internal health endpoints in production.

## Contributing

- Follow PEP 8 and the repository's Ruff configuration.
- Add tests for every change, colocated with the source when practical.
- Use type hints and docstrings where they improve maintainability.
- Add useful logging without recording secrets or tokens.
- Update this README when behavior or setup changes.
