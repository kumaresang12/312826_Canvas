"""Keycloak utilities for token validation."""

import logging
from functools import lru_cache

import requests
import httpx
from jose import JWTError, jwt
from jose.exceptions import ExpiredSignatureError

from app.core.config import settings
from app.core.keycloak_config import (
    ALGORITHMS,
    CLIENT_ID,
    CLIENT_AUDIENCE,
    ISSUER,
    JWKS_URL,
)

logger = logging.getLogger(__name__)

# Issuer with/without trailing slash for flexible validation
_ISSUERS = (ISSUER.rstrip("/"), ISSUER.rstrip("/") + "/")


@lru_cache(maxsize=1)
def get_jwks():
    """Fetch JWKS from Keycloak with error handling."""
    try:
        verify_ssl = getattr(settings, "keycloak_verify_ssl", True)
        response = requests.get(JWKS_URL, timeout=10, verify=verify_ssl)
        response.raise_for_status()

        jwks_data = response.json()

        # Basic validation
        if not jwks_data.get("keys"):
            logger.error("Invalid JWKS response: missing keys")
            raise requests.RequestException("Invalid JWKS response")

        logger.info(f"Successfully fetched JWKS with {len(jwks_data['keys'])} keys")
        return jwks_data

    except requests.exceptions.Timeout:
        logger.error(f"Timeout while fetching JWKS from {JWKS_URL}")
        raise requests.RequestException("JWKS fetch timeout") from None

    except requests.exceptions.ConnectionError:
        logger.error(f"Connection error while fetching JWKS from {JWKS_URL}")
        raise requests.RequestException("Cannot connect to Keycloak") from None

    except requests.exceptions.HTTPError as e:
        logger.error(f"HTTP error while fetching JWKS: {e.response.status_code}")
        raise requests.RequestException("Keycloak service unavailable") from e

    except Exception as e:
        logger.error(f"Unexpected error fetching JWKS: {e!s}")
        raise requests.RequestException("JWKS fetch failed") from e


def get_signing_key(token: str) -> dict:
    try:
        headers = jwt.get_unverified_header(token)
        kid = headers.get("kid")
        if not kid:
            raise ValueError("Token header missing 'kid'")

        jwks = get_jwks()
        for key in jwks.get("keys", []):
            if key.get("kid") == kid:
                return key

        raise ValueError("Matching JWKS key not found")

    except JWTError as e:
        raise ValueError(f"Invalid token header: {e!s}") from e


def validate_access_token(access_token: str) -> dict:
    """Validate a Keycloak access token.

    Verifies:
    - RS256 signature using JWKS
    - Issuer (iss)
    - Audience (aud)
    - Expiry (exp)

    Args:
        access_token: The JWT token string to validate

    Returns:
        Decoded JWT payload if valid

    Raises:
        ValueError: If token is invalid or expired
    """
    try:
        # Input validation
        if not access_token or not access_token.strip():
            raise ValueError("Access token is required")

        # Validate token format
        token_parts = access_token.strip().split(".")
        if len(token_parts) != 3:
            raise ValueError("Invalid token format")

        # First decode without audience validation to check the actual audience
        try:
            unverified_payload = jwt.get_unverified_claims(access_token)
        except JWTError as e:
            logger.error(f"Failed to decode token claims: {e!s}")
            raise ValueError("Malformed token") from e

        # Keycloak tokens often have "account" or client_id; aud can be string or list
        valid_audiences = [CLIENT_AUDIENCE]
        raw_aud = unverified_payload.get("aud")
        if raw_aud is None:
            raise ValueError("Token missing audience claim")
        aud_list = [raw_aud] if isinstance(raw_aud, str) else list(raw_aud)
        token_audience = next(
            (a for a in aud_list if a in valid_audiences), None
        )
        if not token_audience:
            logger.warning(f"Invalid audience in token: {raw_aud}")
            raise ValueError(f"Invalid audience: {raw_aud}")

        # Get JWKS with error handling
        try:
            # Resolve correct public key
            signing_key = get_signing_key(access_token)
        except requests.RequestException as e:
            logger.error(f"JWKS fetch error: {e!s}")
            raise ValueError("Authentication service unavailable") from e

        # Validate JWT (issuer checked manually to allow with/without trailing slash)
        payload = jwt.decode(
            access_token,
            signing_key,
            algorithms=ALGORITHMS,
            audience=token_audience,
            options={"leeway": 600, "verify_iss": False},  # 10 min clock skew
        )
        token_iss = (payload.get("iss") or "").rstrip("/")
        if token_iss not in _ISSUERS:
            raise ValueError(f"Issuer not allowed: {payload.get('iss')}")

        logger.info(f"Token validated successfully for user: {payload.get('sub')}")
        return payload

    except ExpiredSignatureError:
        logger.warning("Token has expired")
        raise ValueError("Access token has expired") from None

    except JWTError as e:
        logger.error(f"JWT validation error: {e!s}")
        raise ValueError(f"Invalid access token: {e!s}") from e

    except ValueError:
        # Re-raise ValueError as-is (our custom validation errors)
        raise

    except Exception as e:
        logger.error(f"Unexpected error during token validation: {e!s}")
        raise ValueError("Token validation failed") from e

async def exchange_token_for_access(access_token: str, audience: str) -> str | None:
    """
    Exchange a Canvas Backend access token for an Integration Hub access token using Keycloak token exchange.
    Returns the new access token string, or None on failure.
    """
    token_url = f"{settings.keycloak_url}/realms/{settings.keycloak_realm}/protocol/openid-connect/token"
    client_id = settings.keycloak_client_id
    client_secret = settings.keycloak_client_secret
    audience = audience
    data = {
        "client_id": client_id,
        "client_secret": client_secret,
        "subject_token": access_token,
        "subject_token_type": "urn:ietf:params:oauth:token-type:access_token",
        "scope": "openid roles",
        "audience": audience,
        "grant_type": "urn:ietf:params:oauth:grant-type:token-exchange",
    }
    
    headers = {"content-type": "application/x-www-form-urlencoded"}
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(token_url, data=data, headers=headers)
            resp.raise_for_status()
            resp_json = resp.json()
            return resp_json.get("access_token")
    except Exception as e:
        logger.error(f"Token exchange failed: {e}")
        return None