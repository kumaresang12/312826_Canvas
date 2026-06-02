"""Helpers for internal network checks and request IP extraction."""

from __future__ import annotations

import ipaddress
import logging

from fastapi import HTTPException, Request, status

logger = logging.getLogger(__name__)


def _safe_ip_address(ip_value: str | None):
    if not ip_value:
        return None
    try:
        return ipaddress.ip_address(ip_value)
    except ValueError:
        return None


def _is_trusted_proxy_peer(peer_ip: str | None) -> bool:
    """Treat private/link-local/loopback peers as trusted proxy hops."""
    ip_obj = _safe_ip_address(peer_ip)
    if ip_obj is None:
        return False
    return ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local


def extract_client_ip(request: Request) -> str | None:
    """Extract client IP, honoring proxy headers only for trusted proxy peers."""
    peer_host = request.client.host if request.client and request.client.host else None

    # Prevent header spoofing: trust forwarded headers only from internal proxy peers.
    if _is_trusted_proxy_peer(peer_host):
        forwarded_for = request.headers.get("x-forwarded-for", "")
        if forwarded_for:
            first_hop = forwarded_for.split(",", 1)[0].strip()
            if first_hop:
                return first_hop

        real_ip = request.headers.get("x-real-ip", "").strip()
        if real_ip:
            return real_ip

    if peer_host:
        return peer_host

    return None


def is_internal_ip(ip_value: str | None) -> bool:
    """Return True when an IP belongs to an internal/private range."""
    ip_obj = _safe_ip_address(ip_value)
    if ip_obj is None:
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