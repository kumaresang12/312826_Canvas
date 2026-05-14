# UMP: Canvas frontend

## How to run the project in your local system

### First time setup

1. Install (from repo root):

  ```bash
  # you can install pnpm using `npm install -g pnpm`
  pnpm install
  ```

1. Create web/.env.local with auth bypass (no VPN/Keycloak needed):

    ```INI
    VITE_AUTH_BYPASS=true
    VITE_UMP_API_URL=http://localhost:8002
    VITE_API_BASE_URL=
    VITE_KEYCLOAK_URL=https://reinventionai-sandbox.accenture.com/keycloak
    VITE_KEYCLOAK_REALM=eng-sandbox1
    VITE_KEYCLOAK_CLIENT_ID=ump-web-core
    VITE_REDIRECT_URI=http://localhost:3000/auth/callback
    VITE_POST_LOGOUT_REDIRECT_URI=http://localhost:3000/auth/logout
    VITE_USE_PKCE=false # Claude was suggesting using true
    ```

1. In 312826_ump (separate repo), make sure configuration is updated:

    ```bash
    cp .env.example .env   # add LITELLM_API_KEY
    ```

### Subsequent runs

If you have already gone through the one-time setup, you just need to:


1. Start the web app:

    ```bash
    cd web && pnpm dev
    # starts the frontend server in http://localhost:3000
    ```

    The UMP flow can be accessed directly from http://localhost:3000/home/briefs


1. UMP API (312826_ump) for the real LLM "Draft Brief" call:

    ```bash
    uv run uvicorn ump_api.app:app --host 0.0.0.0 --port 8002 --reload
    ```