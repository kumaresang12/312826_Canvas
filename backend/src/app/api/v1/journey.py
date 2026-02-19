"""Journey endpoints."""
import logging
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.models.journey import JourneyCreateRequest

from app.api.exceptions import NotFoundError, DatabaseError
from app.core.security import extract_tenant_and_user
from app.services.chat_service import get_chat_session_by_id
from app.services.journey_service import (
    create_journey,
    get_journey_for_user,
    get_journey_draft_for_user,
)

logger = logging.getLogger(__name__)
security = HTTPBearer()
router = APIRouter()


def _require_tenant_and_user(
    credentials: HTTPAuthorizationCredentials,
) -> tuple[str, str]:
    """Extract tenant/user and ensure both are present."""
    tenant_id, user_id = extract_tenant_and_user(credentials)
    if tenant_id is None or user_id is None:
        raise ValueError("Token is missing required tenant_id or user_id")
    return tenant_id, user_id



@router.post("/", response_model=dict, tags=["Journey"])
async def api_create_journey(
    request: JourneyCreateRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create a new Journey linked to a ChatSession.
    
    Requires both chat_id (UUID) and flow_json in the request body.
    Returns the created Journey entity.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

        # Verify the chat session belongs to the authenticated tenant/user
        chat_session = get_chat_session_by_id(str(request.chat_id), tenant_id, user_id)
        if not chat_session:
            logger.warning(
                "Unauthorized journey creation attempt or chat not found: chat_id=%s, user=%s, tenant=%s",
                request.chat_id,
                user_id,
                tenant_id,
            )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found",
            )
        
        # Create journey with the provided chat_id and flow_json
        journey = create_journey(
            chat_id=request.chat_id,
            flow_json=request.flow_json,
        )
        
        logger.info(
            "Created journey: journey_id=%s, chat_id=%s, user=%s, tenant=%s",
            journey.get("journey_id"),
            request.chat_id,
            user_id,
            tenant_id,
        )
        
        return journey

    except HTTPException:
        raise

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except DatabaseError as e:
        logger.error("Database error creating journey: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e

    except Exception as e:
        logger.error("Unexpected error creating journey: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create journey",
        ) from e


@router.get("/{journey_id}", response_model=dict)
async def api_get_journey(
    journey_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Get Journey metadata by ID.
    
    Returns the Journey entity.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
        
        journey = get_journey_for_user(
            journey_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
        )
        
        logger.info(
            "Retrieved journey: journey_id=%s, user=%s, tenant=%s",
            journey_id,
            user_id,
            tenant_id,
        )
        
        return journey

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e.message),
        ) from e

    except DatabaseError as e:
        logger.error("Database error retrieving journey: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e

    except Exception as e:
        logger.error("Unexpected error retrieving journey: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get journey",
        ) from e


@router.get("/{journey_id}/draft", response_model=dict)
async def api_get_journey_draft(
    journey_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Get the active draft for a journey.
    
    Returns the JourneyDraft entity.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
        
        draft = get_journey_draft_for_user(
            journey_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
        )
        
        logger.info(
            "Retrieved journey draft: journey_id=%s, user=%s, tenant=%s",
            journey_id,
            user_id,
            tenant_id,
        )
        
        return draft

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e.message),
        ) from e

    except DatabaseError as e:
        logger.error("Database error retrieving journey draft: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e

    except Exception as e:
        logger.error("Unexpected error retrieving journey draft: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get journey draft",
        ) from e

# @router.put("/journeys/{journey_id}/draft", response_model=JourneyDraftResponse, tags=["Journey"])
# async def api_update_journey_draft(
#     journey_id: UUID,
#     request: JourneyUpdateDraftRequest,
#     credentials: HTTPAuthorizationCredentials = Depends(security),
# ):
#     """Update (Autosave) journey draft."""
#     try:
#         tenant_id, user_id = extract_tenant_and_user(credentials)
#         journey = get_journey(str(journey_id))
#         project = get_project(journey.canvas_id, str(user_id))
#         if project.tenant_id != tenant_id:
#              raise HTTPException(
#                 status_code=status.HTTP_403_FORBIDDEN, detail="Access to journey denied"
#             )
#         return update_journey_draft(
#             str(journey_id),
#             request.flow_json,
#             request.flow_metadata,
#             str(user_id)
#         )
#     except NotFoundError as e:
#         raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e
#     except HTTPException:
#         raise
#     except Exception as e:
#         logger.error("Unexpected error in update journey draft: %s", e, exc_info=True)
#         raise HTTPException(
#             status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to update journey draft"
#         ) from e

# @router.post("/journeys/{journey_id}/versions", response_model=JourneyVersionResponse, tags=["Journey"])
# async def api_create_journey_version(
#     journey_id: UUID,
#     credentials: HTTPAuthorizationCredentials = Depends(security),
# ):
#     """Publish current draft as a new version."""
#     try:
#         tenant_id, user_id = extract_tenant_and_user(credentials)
#         journey = get_journey(str(journey_id))
#         project = get_project(journey.canvas_id, str(user_id))
#         if project.tenant_id != tenant_id:
#              raise HTTPException(
#                 status_code=status.HTTP_403_FORBIDDEN, detail="Access to journey denied"
#             )
#         return create_journey_version(str(journey_id), str(user_id))
#     except NotFoundError as e:
#         raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e
#     except HTTPException:
#         raise
#     except Exception as e:
#         logger.error("Unexpected error in publish journey version: %s", e, exc_info=True)
#         raise HTTPException(
#             status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to publish version"
#         ) from e

# @router.post("/journeys/{journey_id}/versions/{version_number}/restore", response_model=JourneyDraftResponse, tags=["Journey"])
# async def api_restore_journey_version(
#     journey_id: UUID,
#     version_number: int,
#     credentials: HTTPAuthorizationCredentials = Depends(security),
# ):
#     """Restore a past version to the current draft."""
#     try:
#         tenant_id, user_id = extract_tenant_and_user(credentials)
#         journey = get_journey(str(journey_id))
#         project = get_project(journey.canvas_id, str(user_id))
#         if project.tenant_id != tenant_id:
#              raise HTTPException(
#                 status_code=status.HTTP_403_FORBIDDEN, detail="Access to journey denied"
#             )
#         return restore_journey_version(str(journey_id), version_number, str(user_id))
#     except NotFoundError as e:
#         raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e
#     except HTTPException:
#         raise
#     except Exception as e:
#         logger.error("Unexpected error in restore journey version: %s", e, exc_info=True)
#         raise HTTPException(
#             status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to restore version"
#         ) from e
