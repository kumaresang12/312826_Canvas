"""Keycloak configuration for authentication and token validation.

Must match backend .env and frontend VITE_KEYCLOAK_* / VITE_REDIRECT_URI.
Canonical values: KEYCLOAK_URL, KEYCLOAK_REALM=eng-sandbox1, KEYCLOAK_CLIENT_ID=canvas-web-core.
"""

import os

from dotenv import load_dotenv

load_dotenv()

# Defaults aligned with backend .env (Keycloak block)
KEYCLOAK_URL = os.getenv(
    "KEYCLOAK_URL", "https://reinventionai-sandbox.accenture.com/keycloak"
)
REALM = os.getenv("KEYCLOAK_REALM", "eng-sandbox1")
CLIENT_ID = os.getenv("KEYCLOAK_CLIENT_ID", "canvas-backend-core")
CLIENT_SECRET = os.getenv("KEYCLOAK_CLIENT_SECRET", "")
CLIENT_AUDIENCE = os.getenv("KEYCLOAK_CLIENT_AUDIENCE", "")
ADMIN_CLIENT_ID = os.getenv("KEYCLOAK_ADMIN_CLIENT_ID", "admin-cli")
ADMIN_CLIENT_SECRET = os.getenv("KEYCLOAK_ADMIN_CLIENT_SECRET", "")
ADMIN_USERNAME = os.getenv("KEYCLOAK_ADMIN_USERNAME", "")
ADMIN_PASSWORD = os.getenv("KEYCLOAK_ADMIN_PASSWORD", "")

ISSUER = f"{KEYCLOAK_URL}/realms/{REALM}"
JWKS_URL = f"{ISSUER}/protocol/openid-connect/certs"
ALGORITHMS = ["RS256"]
