"""Early Access API Router"""

import time
import logging
from collections import deque
from threading import Lock

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import ValidationError
from app.core.network_security import extract_client_ip
from app.core.security import require_any_role_from_cookie_or_bearer
from app.models.early_access import EarlyAccessResponse, EarlyPreviewAccessRequest
from app.services.earlyaccess_service import get_all_early_access_requests, process_early_access_request

logger = logging.getLogger(__name__)
router = APIRouter()
security = HTTPBearer(auto_error=False)

_RATE_LIMIT_WINDOW_SECONDS = 15 * 60
_RATE_LIMIT_MAX_REQUESTS = 20
_request_buckets: dict[str, deque[float]] = {}
_rate_limit_lock = Lock()


def _enforce_post_rate_limit(request: Request) -> None:
    client_ip = extract_client_ip(request) or "unknown"
    now = time.monotonic()

    with _rate_limit_lock:
        bucket = _request_buckets.setdefault(client_ip, deque())
        cutoff = now - _RATE_LIMIT_WINDOW_SECONDS
        while bucket and bucket[0] < cutoff:
            bucket.popleft()

        if not bucket and client_ip in _request_buckets:
            del _request_buckets[client_ip]
            bucket = _request_buckets.setdefault(client_ip, deque())

        if len(bucket) >= _RATE_LIMIT_MAX_REQUESTS:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Try again later.",
            )

        bucket.append(now)

# Security: public early-access request endpoint disabled — flagged by security team
# @router.post("/request", status_code=status.HTTP_201_CREATED)
# def request_early_preview_access(request: EarlyPreviewAccessRequest, http_request: Request):
#     '''Endpoint for users to request early access.'''
#     try:
#         _enforce_post_rate_limit(http_request)
#
#         # Before processing, add strip and lower the email to ensure consistency
#         request.email = request.email.strip().lower()
#         request.business_and_regions = request.business_and_regions.strip()
#         request.markets_and_industry_details = request.markets_and_industry_details.strip()
#         request.location = request.location.strip()
#
#         process_early_access_request(
#             email=request.email,
#             business_and_regions=request.business_and_regions,
#             markets_and_industry_details=request.markets_and_industry_details,
#             location=request.location
#         )
#
#         return {"message": "Request added successfully."}
#
#     except HTTPException:
#         raise
#     except (ValidationError, ValueError) as ve:
#         logger.warning("Validation error processing early access request: %s", ve, exc_info=True)
#         raise HTTPException(
#             status_code=status.HTTP_400_BAD_REQUEST,
#             detail=str(ve),
#         ) from ve
#     except Exception as e:
#         logger.error("Unexpected error processing early access request: %s", e, exc_info=True)
#         raise HTTPException(
#             status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
#             detail="Failed to process early access request.",
#         ) from e
    
@router.get("/requests", response_model=list[EarlyAccessResponse], status_code=status.HTTP_200_OK)
@router.get("/request", response_model=list[EarlyAccessResponse], status_code=status.HTTP_200_OK, include_in_schema=False)
async def get_early_access_requests(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    '''Endpoint to retrieve all early access requests. Restricted to privileged roles via cookie or bearer auth.'''
    try:
        await require_any_role_from_cookie_or_bearer(
            request,
            credentials,
            {"admin", "manager", "riai-sec"},
        )
        requests = get_all_early_access_requests()
        return requests
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error retrieving early access requests: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve early access requests.",
        ) from e
