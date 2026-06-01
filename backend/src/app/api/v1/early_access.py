"""Early Access API Router"""

import logging
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import ValidationError
from app.core.config import settings
from app.core.security import require_any_role
from app.models.early_access import EarlyAccessResponse, EarlyPreviewAccessRequest
from app.services.earlyaccess_service import get_all_early_access_requests, process_early_access_request

logger = logging.getLogger(__name__)
router = APIRouter()
security = HTTPBearer(auto_error=False)

@router.post("/request", status_code=status.HTTP_201_CREATED)
def request_early_preview_access(request: EarlyPreviewAccessRequest):
    '''Endpoint for users to request early access.'''
    try:
        # Local/test-only guard so teams can validate internal-only behavior
        # before ingress rules are deployed in shared environments.
        if settings.early_access_request_internal_only:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Not Found",
            )

        # Before processing, add strip and lower the email to ensure consistency
        request.email = request.email.strip().lower()
        request.business_and_regions = request.business_and_regions.strip()
        request.markets_and_industry_details = request.markets_and_industry_details.strip()
        request.location = request.location.strip()

        process_early_access_request(
            email=request.email,
            business_and_regions=request.business_and_regions,
            markets_and_industry_details=request.markets_and_industry_details,
            location=request.location
        )
        
        return {"message": "Request added successfully."}

    except HTTPException:
        raise
    except (ValidationError, ValueError) as ve:
        logger.warning("Validation error processing early access request: %s", ve, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(ve),
        ) from ve
    except Exception as e:
        logger.error("Unexpected error processing early access request: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to process early access request.",
        ) from e
    
@router.get("/requests", response_model=list[EarlyAccessResponse], status_code=status.HTTP_200_OK)
def get_early_access_requests(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    '''Endpoint to retrieve all early access requests. Restricted to privileged roles.'''
    try:
        require_any_role(credentials, {"admin", "manager", "riai-sec"})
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
