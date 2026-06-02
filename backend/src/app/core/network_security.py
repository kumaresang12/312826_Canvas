"""Helpers for internal network checks and request IP extraction."""

from __future__ import annotations

import ipaddress
import logging

from fastapi import HTTPException, Request, status

logger = logging.getLogger(__name__)


def extract_client_ip(request: Request) -> str | None:
    """Extract client IP, preferring proxy headers when present."""
    forwarded_for = request.headers.get("x-forwarded-for", "")
    if forwarded_for:
        first_hop = forwarded_for.split(",", 1)[0].strip()
        if first_hop:
            return first_hop

    real_ip = request.headers.get("x-real-ip", "").strip()
    if real_ip:
        return real_ip

    if request.client and request.client.host:
        return request.client.host

    return None


def is_internal_ip(ip_value: str | None) -> bool:
    """Return True when an IP belongs to an internal/private range."""
    if not ip_value:
        return False

    try:
        ip_obj = ipaddress.ip_address(ip_value)
    except ValueError:
        return False

    return (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_reserved
    )


def enforce_internal_request(request: Request, endpoint_name: str) -> None:
    """Allow access only from internal/private network clients."""
    client_ip = extract_client_ip(request)
    if is_internal_ip(client_ip):
        return

    logger.warning(
        "Blocked external access to %s from client_ip=%s path=%s",
        endpoint_name,
        client_ip,
        request.url.path,
    )
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="This endpoint is restricted to internal network access.",
    )