"""Security helpers for WebSocket authentication and tenant/user extraction."""

from __future__ import annotations

import asyncio
import logging
from time import monotonic

import httpx
from jose import JWTError, jwt
from jose.exceptions import ExpiredSignatureError

from .config import settings

logger = logging.getLogger(__name__)

_ALGORITHMS = ["RS256"]
_JWKS_TTL_SECONDS = 300
_jwks_cache: dict | None = None
_jwks_cache_fetched_at: float = 0.0
_jwks_lock = asyncio.Lock()


def _issuer_variants() -> tuple[str, str]:
    issuer = f"{settings.keycloak_url.rstrip('/')}/realms/{settings.keycloak_realm}"
    return issuer.rstrip("/"), issuer.rstrip("/") + "/"


def _jwks_url() -> str:
    return f"{settings.keycloak_url.rstrip('/')}/realms/{settings.keycloak_realm}/protocol/openid-connect/certs"


async def _get_jwks() -> dict:
    global _jwks_cache
    global _jwks_cache_fetched_at

    if _jwks_cache and monotonic() - _jwks_cache_fetched_at < _JWKS_TTL_SECONDS:
        return _jwks_cache

    async with _jwks_lock:
        if _jwks_cache and monotonic() - _jwks_cache_fetched_at < _JWKS_TTL_SECONDS:
            return _jwks_cache

        if not settings.keycloak_url or not settings.keycloak_realm:
            raise ValueError("Keycloak configuration is missing")

        try:
            async with httpx.AsyncClient(timeout=10.0, verify=settings.keycloak_verify_ssl) as client:
                response = await client.get(_jwks_url())
                response.raise_for_status()
                jwks = response.json()

            if not isinstance(jwks, dict) or not jwks.get("keys"):
                raise ValueError("Invalid JWKS payload")

            _jwks_cache = jwks
            _jwks_cache_fetched_at = monotonic()
            return jwks
        except Exception as exc:
            logger.error("Failed to fetch JWKS: %s", exc)
            raise ValueError("Unable to fetch token signing keys") from exc


def _select_signing_key(token: str, jwks: dict) -> dict:
    try:
        header = jwt.get_unverified_header(token)
        kid = header.get("kid")
        if not kid:
            raise ValueError("Token header missing kid")

        for key in jwks.get("keys", []):
            if key.get("kid") == kid:
                return key

        raise ValueError("No matching signing key found")
    except JWTError as exc:
        raise ValueError("Invalid token header") from exc


async def validate_access_token(access_token: str) -> dict:
    """Validate a Keycloak access token and return payload claims."""
    if not access_token or not access_token.strip():
        raise ValueError("Access token is required")

    token = access_token.strip()
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Invalid token format")

    try:
        unverified_payload = jwt.get_unverified_claims(token)
    except JWTError as exc:
        raise ValueError("Malformed token") from exc

    valid_audiences = {settings.keycloak_client_id}
    if settings.keycloak_client_audience:
        valid_audiences.add(settings.keycloak_client_audience)

    raw_aud = unverified_payload.get("aud")
    raw_azp = (unverified_payload.get("azp") or "").strip()

    aud_list: list[str] = []
    if isinstance(raw_aud, str):
        aud_list = [raw_aud]
    elif isinstance(raw_aud, list):
        aud_list = [a for a in raw_aud if isinstance(a, str)]

    if settings.keycloak_client_id:
        has_valid_aud = bool(set(aud_list).intersection(valid_audiences))
        has_valid_azp = raw_azp in valid_audiences
        if not has_valid_aud and not has_valid_azp:
            raise ValueError("Invalid audience")

    jwks = await _get_jwks()
    signing_key = _select_signing_key(token, jwks)

    try:
        payload = jwt.decode(
            token,
            signing_key,
            algorithms=_ALGORITHMS,
            options={
                "leeway": 600,
                "verify_iss": False,
                "verify_aud": False,
            },
        )
    except ExpiredSignatureError as exc:
        raise ValueError("Access token has expired") from exc
    except JWTError as exc:
        raise ValueError("Invalid access token") from exc

    token_iss = (payload.get("iss") or "").rstrip("/")
    allowed_issuers = _issuer_variants()
    if settings.keycloak_url and settings.keycloak_realm and token_iss not in allowed_issuers:
        raise ValueError("Issuer not allowed")

    return payload


def extract_tenant_and_user_from_payload(payload: dict) -> tuple[str, str]:
    """Extract tenant_id and user_id from validated JWT claims."""
    issuer = payload.get("iss", "")
    tenant_id = (
        payload.get("tenant_id")
        or payload.get("tenant")
        or payload.get("tid")
        or payload.get("realm")
        or (issuer.rstrip("/").split("/realms/")[-1] if "/realms/" in issuer else None)
    )
    user_id = payload.get("sub") or payload.get("user_id") or payload.get("uid")

    if not tenant_id or not user_id:
        raise ValueError("Could not extract tenant_id or user_id from token")

    return str(tenant_id), str(user_id)
