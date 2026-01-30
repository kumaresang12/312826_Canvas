"""Keycloak configuration for authentication and token validation."""

import os

from dotenv import load_dotenv

load_dotenv()

KEYCLOAK_URL = os.getenv("KEYCLOAK_URL", "http://localhost:8080")
REALM = os.getenv("KEYCLOAK_REALM", "skyhigh-demo-auth")

CLIENT_ID = os.getenv("KEYCLOAK_CLIENT_ID", "skyhigh-auth")
CLIENT_SECRET = os.getenv("KEYCLOAK_CLIENT_SECRET", "")

ADMIN_CLIENT_ID = os.getenv("KEYCLOAK_ADMIN_CLIENT_ID", "admin-cli")
ADMIN_USERNAME = os.getenv("KEYCLOAK_ADMIN_USERNAME", "")
ADMIN_PASSWORD = os.getenv("KEYCLOAK_ADMIN_PASSWORD", "")

ISSUER = f"{KEYCLOAK_URL}/realms/{REALM}"
JWKS_URL = f"{ISSUER}/protocol/openid-connect/certs"
ALGORITHMS = ["RS256"]
