# UMP: Canvas frontend

## How to run the project in your local system

### First time setup

1. Install (from repo root):

  ```bash
  # you can install pnpm using `npm install -g pnpm`
  pnpm install
  ```

1. Create `web/.env.local` with auth bypass (no VPN/Keycloak needed):

    ```INI
    VITE_AUTH_BYPASS=true
    VITE_UMP_API_URL=http://localhost:8002
    VITE_API_BASE_URL=
    VITE_KEYCLOAK_URL=https://umpsbx01.riai-le.accenture.com/keycloak
    VITE_KEYCLOAK_REALM=riai-sec
    VITE_KEYCLOAK_CLIENT_ID=ump-web-core
    VITE_REDIRECT_URI=http://localhost:3000/auth/callback
    VITE_POST_LOGOUT_REDIRECT_URI=http://localhost:3000/auth/logout
    VITE_USE_PKCE=false
    ```

1. In `312826_ump` (separate repo), set up the environment:

    ```bash
    cp .env.example .env
    ```

    Then edit `.env` and fill in:
    - `LITELLM_API_KEY` — LiteLLM key for the sandbox environment
    - `DATABASE_URL` — defaults to `postgresql+psycopg://ump:ump@localhost:5432/ump_dev` (matches docker-compose)
    - `UMP_AUTH_STUB=1` — required so the API accepts Canvas bypass JWTs
    - `ENVIRONMENT=local` — required for `UMP_AUTH_STUB` to be accepted (the app refuses to start with it in non-local environments)

### Subsequent runs

If you have already gone through the one-time setup, you just need to:

1. Start the UMP Postgres database (keep it running in the background):

    ```bash
    cd 312826_ump
    docker compose up -d
    ```

1. Apply any pending database migrations (safe to run every time — no-op if already up to date):

    ```bash
    cd 312826_ump
    uv run alembic upgrade head
    ```

1. Start the UMP API (`312826_ump`) for the real LLM "Draft Brief" call:

    ```bash
    cd 312826_ump
    uv run uvicorn ump_api.app:app --host 0.0.0.0 --port 8002 --reload
    ```

1. Start the web app:

    ```bash
    cd web && pnpm dev
    # starts the frontend server at http://localhost:3000
    ```

    The UMP flow can be accessed directly from http://localhost:3000/home/briefs

> **Canvas backend not needed.** `VITE_API_BASE_URL` is left empty in `.env.local`,
> which means the Canvas BFF is not used for the UMP flow. Only the UMP API (port 8002)
> and the Canvas frontend (port 3000) are required.
