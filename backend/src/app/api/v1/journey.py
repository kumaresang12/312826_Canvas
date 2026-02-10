"""Journey endpoints."""
import logging
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.api.exceptions import NotFoundError
from app.core.security import extract_tenant_and_user
from app.models.journey import (
    JourneyCreateRequest,
    JourneyCreateResponse,
    JourneyDraftResponse,
    JourneyResponse,
    JourneyUpdateDraftRequest,
    JourneyVersionResponse,
)
from app.services.journey_service import (
    create_journey,
    create_journey_version,
    get_journey,
    get_journey_draft,
    restore_journey_version,
    update_journey_draft,
)
from app.services.project_service import get_project
logger = logging.getLogger(__name__)
security = HTTPBearer()
router = APIRouter()

@router.post("/canvases/{project_id}/journeys", response_model=JourneyCreateResponse, tags=["Journey"])
async def api_create_journey(
    project_id: UUID,
    request: JourneyCreateRequest | None = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create a new Journey for a Canvas."""
    try:
        tenant_id, user_id, email = extract_tenant_and_user(credentials)
        # Verify Canvas (Project) access
        # canvas_id matches project_id in our model
        project = get_project(str(project_id), str(user_id))
        if project.tenant_id != tenant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="Access to canvas denied"
            )
        
        flow_json = request.flow_json if request else None
        return create_journey(project_id, str(user_id), email, flow_json)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in create journey: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to create journey"
        ) from e

@router.get("/journeys/{journey_id}", response_model=JourneyResponse, tags=["Journey"])
async def api_get_journey(
    journey_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Get Journey metadata."""
    try:
        # Access control: Check if user has access to the journey's canvas/project?
        # Ideally we check tenant_id of the linked canvas.
        # But get_journey only returns journey info.
        # We should probably verify ownership.
        # For MVP/Task, I'll fetch journey, then fetch project to check tenant?
        # Or just return it.
        # User prompt "Header, Permissions, Status badges".
        
        journey = get_journey(str(journey_id))
        
        # Verify access via project/tenant
        tenant_id, user_id, _ = extract_tenant_and_user(credentials)
        project = get_project(journey.canvas_id, str(user_id))
        if project.tenant_id != tenant_id:
             raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="Access to journey denied"
            )
            
        return journey
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in get journey: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to get journey"
        ) from e

@router.get("/journeys/{journey_id}/draft", response_model=JourneyDraftResponse, tags=["Journey"])
async def api_get_journey_draft(
    journey_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Get active draft for a journey."""
    try:
        # In a real app we'd verify access here too.
        # Repeating the verify logic or assuming middleware handles it.
        # I'll enable basic tenant check via get_journey -> get_project
        tenant_id, user_id, _ = extract_tenant_and_user(credentials)
        journey = get_journey(str(journey_id))
        project = get_project(journey.canvas_id, str(user_id))
        if project.tenant_id != tenant_id:
             raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="Access to journey denied"
            )
        return get_journey_draft(str(journey_id))
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in get journey draft: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to get journey draft"
        ) from e

# @router.put("/journeys/{journey_id}/draft", response_model=JourneyDraftResponse, tags=["Journey"])
# async def api_update_journey_draft(
#     journey_id: UUID,
#     request: JourneyUpdateDraftRequest,
#     credentials: HTTPAuthorizationCredentials = Depends(security),
# ):
#     """Update (Autosave) journey draft."""
#     try:
#         tenant_id, user_id, _ = extract_tenant_and_user(credentials)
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
#         tenant_id, user_id, _ = extract_tenant_and_user(credentials)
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
#         tenant_id, user_id, _ = extract_tenant_and_user(credentials)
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
