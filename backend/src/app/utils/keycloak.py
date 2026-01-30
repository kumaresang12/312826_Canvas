"""Keycloak utilities for token validation."""

import logging
from functools import lru_cache

import requests
from jose import JWTError, jwt
from jose.exceptions import ExpiredSignatureError

from app.core.keycloak_config import (
    ALGORITHMS,
    CLIENT_ID,
    ISSUER,
    JWKS_URL,
)

logger = logging.getLogger(__name__)


@lru_cache(maxsize=1)
def get_jwks():
    """Fetch JWKS from Keycloak with error handling."""
    try:
        logger.info(f"Fetching JWKS from: {JWKS_URL}")
        response = requests.get(JWKS_URL, timeout=10)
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

        # Keycloak tokens often have "account" as audience instead of client_id
        # Accept either the client_id or "account" as valid audience
        valid_audiences = [CLIENT_ID, "account"]
        token_audience = unverified_payload.get("aud")

        if not token_audience:
            raise ValueError("Token missing audience claim")

        if token_audience not in valid_audiences:
            logger.warning(f"Invalid audience in token: {token_audience}")
            raise ValueError(f"Invalid audience: {token_audience}")

        # Get JWKS with error handling
        try:
            # Resolve correct public key
            signing_key = get_signing_key(access_token)
        except requests.RequestException as e:
            logger.error(f"JWKS fetch error: {e!s}")
            raise ValueError("Authentication service unavailable") from e

        # Validate JWT
        payload = jwt.decode(
            access_token,
            signing_key,
            algorithms=ALGORITHMS,
            audience=token_audience,  # Use the actual audience from token
            issuer=ISSUER,
            options={"leeway": 600},  # 10 minutes clock skew
        )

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
