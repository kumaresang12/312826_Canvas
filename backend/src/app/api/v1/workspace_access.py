from __future__ import annotations

from urllib.parse import quote

import httpx
from fastapi import APIRouter, HTTPException, Request, status
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.services.bff_auth import load_session
from app.utils.keycloak import exchange_token_for_access

router = APIRouter()


def _control_plane_base_url() -> str:
    base_url = settings.control_plane_api_url.strip().rstrip("/")
    if not base_url:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="CONTROL_PLANE_API_URL is not configured",
        )
    return base_url


async def _get_authenticated_access_token(request: Request) -> str:
    session = getattr(request.state, "auth_session", None)
    if not session:
        session = await load_session(request)

    if not session or not session.is_authenticated() or not session.access_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )

    return str(session.access_token).strip()


async def _get_control_plane_access_token(request: Request) -> str:
    canvas_access_token = await _get_authenticated_access_token(request)
    audience = settings.control_plane_audience.strip()
    if not audience:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="CONTROL_PLANE_AUDIENCE is not configured",
        )

    exchanged_token = await exchange_token_for_access(canvas_access_token, audience=audience)
    if not exchanged_token:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Token exchange for {audience} failed",
        )

    return exchanged_token


async def _proxy_control_plane_get(request: Request, url: str) -> JSONResponse:
    access_token = await _get_control_plane_access_token(request)
    headers = {
        "Accept": "application/json",
        "Authorization": f"Bearer {access_token}",
    }

    trace_id = request.headers.get("X-Trace-Id", "").strip()
    if trace_id:
        headers["X-Trace-Id"] = trace_id

    try:
        async with httpx.AsyncClient(timeout=settings.control_plane_request_timeout_seconds) as client:
            response = await client.get(url, headers=headers)
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Control Plane request failed",
        ) from exc

    if response.is_error:
        detail: object
        try:
            detail = response.json()
        except ValueError:
            detail = response.text or "Control Plane request failed"
        raise HTTPException(status_code=response.status_code, detail=detail)

    return JSONResponse(status_code=response.status_code, content=response.json())


@router.get("/workspaces/my")
async def get_my_workspaces(request: Request) -> JSONResponse:
    return await _proxy_control_plane_get(
        request,
        f"{_control_plane_base_url()}/v1/workspaces/my",
    )


@router.get("/workspaces/{workspace_id}/my-access/{user_email:path}")
async def get_my_workspace_access(
    workspace_id: str,
    user_email: str,
    request: Request,
) -> JSONResponse:
    workspace_id_text = workspace_id.strip()
    user_email_text = user_email.strip().lower()
    if not workspace_id_text or not user_email_text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="workspace_id and user_email are required",
        )

    return await _proxy_control_plane_get(
        request,
        (
            f"{_control_plane_base_url()}/v1/workspaces/"
            f"{quote(workspace_id_text, safe='')}/my-access/{quote(user_email_text, safe='@')}"
        ),
    )