"""Help & Support asset endpoints."""

from __future__ import annotations

import logging
import re
from typing import Iterator, Optional

from botocore.exceptions import ClientError
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import extract_tenant_and_user
from app.models.help_support import (
    HelpAssetMetadataResponse,
    HelpAssetsResponse,
    HelpPreviewUrlResponse,
    HelpThumbnailResponse,
)
from app.services.help_support_service import HelpSupportS3Service

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()
security_optional = HTTPBearer(auto_error=False)

_RANGE_PATTERN = re.compile(r"^bytes=(\d*)-(\d*)$")


def _resolve_credentials(
    token: Optional[str],
    credentials: Optional[HTTPAuthorizationCredentials],
) -> HTTPAuthorizationCredentials:
    """Accept auth from Bearer header (normal API calls) OR ?token= query param
    (used by <video> elements that cannot send Authorization headers)."""
    if credentials and credentials.credentials:
        return credentials
    if token:
        return HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authorization required (Bearer header or ?token= query param)",
    )


def _map_s3_error(exc: ClientError) -> HTTPException:
    """Map common S3 client errors to HTTP errors."""
    code = str(exc.response.get("Error", {}).get("Code", ""))
    message = str(exc.response.get("Error", {}).get("Message", "S3 operation failed"))
    if code in {"404", "NoSuchKey", "NotFound"}:
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=message)
    if code in {"NoSuchBucket"}:
        return HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=message)
    if code in {"AccessDenied", "403"}:
        return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=message)
    return HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=message)


def _parse_range_header(range_header: str | None) -> str | None:
    """Validate and normalize HTTP Range header for S3 get_object."""
    if not range_header:
        return None
    value = range_header.strip()
    if not value:
        return None
    if not _RANGE_PATTERN.match(value):
        raise ValueError("Invalid Range header format. Expected: bytes=<start>-<end>")
    return value


def _stream_chunks(streaming_body: object, chunk_size: int = 1024 * 1024) -> Iterator[bytes]:
    """Yield storage stream body in chunks and always close body."""
    body = streaming_body
    try:
        iterator = getattr(body, "iter_chunks", None)
        if callable(iterator):
            yield from iterator(chunk_size=chunk_size)
            return

        read_method = getattr(body, "read", None)
        if callable(read_method):
            while True:
                chunk = read_method(chunk_size)
                if not chunk:
                    break
                yield chunk
    finally:
        close_method = getattr(body, "close", None)
        if callable(close_method):
            close_method()


@router.get(
    "/assets",
    status_code=status.HTTP_200_OK,
    response_model=HelpAssetsResponse,
    summary="List Help & Support assets",
)
async def list_help_assets(
    folder: str | None = Query(None, description="Optional folder prefix filter"),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """List help assets from S3/MinIO grouped by top-level folder."""
    try:
        extract_tenant_and_user(credentials)
        service = HelpSupportS3Service()
        assets = service.list_help_assets(folder=folder)
        normalized_folder = folder.strip().strip("/") if folder else None
        return HelpAssetsResponse(folder=normalized_folder, assets=assets)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ClientError as exc:
        raise _map_s3_error(exc) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to list help assets: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list help assets",
        ) from exc


@router.get(
    "/assets/preview-url",
    status_code=status.HTTP_200_OK,
    response_model=HelpPreviewUrlResponse,
    summary="Generate presigned preview URL",
)
async def get_help_preview_url(
    object_key: str = Query(..., description="Object key in help bucket"),
    expiration_hours: int | None = Query(
        None,
        description="Requested URL validity in hours (1 to configured max)",
    ),
    inline: bool = Query(True, description="Serve as inline preview when true"),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Generate a long-lived presigned URL for preview/download."""
    try:
        extract_tenant_and_user(credentials)
        service = HelpSupportS3Service()
        result = service.get_presigned_url(
            object_key=object_key,
            expiration_hours=expiration_hours,
            inline=inline,
        )
        return HelpPreviewUrlResponse(url=result["url"], expires_in_hours=result["expires_in_hours"])
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ClientError as exc:
        raise _map_s3_error(exc) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to generate preview URL for '%s': %s", object_key, exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate preview URL",
        ) from exc


@router.get(
    "/assets/metadata",
    status_code=status.HTTP_200_OK,
    response_model=HelpAssetMetadataResponse,
    summary="Get Help & Support asset metadata",
)
async def get_help_asset_metadata(
    object_key: str = Query(..., description="Object key in help bucket"),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Fetch metadata for one help asset."""
    try:
        extract_tenant_and_user(credentials)
        service = HelpSupportS3Service()
        metadata = service.get_object_metadata(object_key=object_key)
        return HelpAssetMetadataResponse(**metadata)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ClientError as exc:
        raise _map_s3_error(exc) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to fetch metadata for '%s': %s", object_key, exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch asset metadata",
        ) from exc


@router.get(
    "/assets/thumbnail",
    status_code=status.HTTP_200_OK,
    response_model=HelpThumbnailResponse,
    summary="Get asset thumbnail URL",
)
async def get_help_asset_thumbnail(
    object_key: str = Query(..., description="Asset object key in help bucket"),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return thumbnail URL for an asset key when available."""
    try:
        extract_tenant_and_user(credentials)
        resolved_key = object_key.strip()
        if not resolved_key:
            raise ValueError("object_key is required")
        service = HelpSupportS3Service()
        thumbnail_url = service.get_asset_thumbnail_url(object_key=resolved_key)
        return HelpThumbnailResponse(thumbnail_url=thumbnail_url)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ClientError as exc:
        raise _map_s3_error(exc) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to fetch thumbnail for '%s': %s", object_key, exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch thumbnail",
        ) from exc


@router.get(
    "/assets/stream",
    summary="Stream Help & Support asset",
)
async def stream_help_asset(
    request: Request,
    object_key: str = Query(..., description="Object key in help bucket"),
    token: Optional[str] = Query(None, description="Bearer token (for <video> elements that cannot send headers)"),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_optional),
):
    """Stream asset content from S3/MinIO with optional range request support.

    Auth can be supplied as a standard Authorization: Bearer header **or** as
    the ``?token=`` query parameter.  The query-param form exists specifically
    so HTML ``<video>`` elements (which cannot send custom headers) can load
    video through the same-origin backend, avoiding cross-origin CSP issues
    with direct MinIO presigned URLs.
    """
    try:
        resolved = _resolve_credentials(token, credentials)
        extract_tenant_and_user(resolved)
        range_header = _parse_range_header(request.headers.get("range"))
        service = HelpSupportS3Service()
        stream_result = service.stream_object(object_key=object_key, byte_range=range_header)
        headers = stream_result["headers"]

        return StreamingResponse(
            _stream_chunks(stream_result["body"]),
            media_type=headers.get("Content-Type", "application/octet-stream"),
            status_code=stream_result["status_code"],
            headers=headers,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ClientError as exc:
        raise _map_s3_error(exc) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to stream asset '%s': %s", object_key, exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to stream asset",
        ) from exc
