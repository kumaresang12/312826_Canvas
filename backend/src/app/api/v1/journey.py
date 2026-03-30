"""Journey endpoints."""
import logging
import json
import difflib
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.models.journey import (
    JourneyCreateRequest,
    JourneyUpdateDraftRequest,
    JourneyUpdateDraftRequiredRequest,
    JourneyVersionCreateRequest,
    JourneyVersionResponse,
)

from app.api.exceptions import NotFoundError, DatabaseError
from app.core.security import extract_tenant_and_user
from app.services.chat_service import get_chat_session_by_id
from app.services.journey_service import (
    create_journey,
    get_journey_for_user,
    get_journey_draft_for_user,
    update_journey_draft_for_user,
    get_journey_draft_context_for_user,
    create_journey_version_for_user,
    list_journey_versions_for_user,
    get_journey_version_for_user,
)
from app.services.chat_service import stream_and_log_chat_completion
from app.helpers.journey_helpers import format_flow_changes_plain_english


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
            tenant_id=tenant_id,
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
        # Debug: log draft keys and step count to help frontend rendering issues
        try:
            steps = draft.get("flow_json", {}).get("steps") if isinstance(draft, dict) else None
            logger.debug("api_get_journey_draft: returning draft_id=%s steps_count=%s", draft.get("draft_id") if isinstance(draft, dict) else None, len(steps) if steps is not None else "N/A")
        except Exception:
            logger.exception("Failed to inspect draft for debug logging")
        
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


@router.put("/{journey_id}/draft")
async def api_update_journey_draft(
    journey_id: UUID,
    request: JourneyUpdateDraftRequiredRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Update the active draft for a journey using IH streaming."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
        chat_id, project_id, current_flow = get_journey_draft_context_for_user(
            journey_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
        )

        current_json = json.dumps(current_flow, indent=2, sort_keys=True)
        incoming_json = json.dumps(request.flow_json, indent=2, sort_keys=True)
        # diff_lines = difflib.unified_diff(
        #     current_json.splitlines(),
        #     incoming_json.splitlines(),
        #     fromfile="current_draft",
        #     tofile="incoming_draft",
        #     lineterm="",
        # )
        # diff_text = "\n".join(diff_lines) or "(no changes detected)"

        change_lines = format_flow_changes_plain_english(current_flow, request.flow_json)
        changes_text = "\n".join(change_lines) or "(no changes detected)"
        

        # Previous prompt construction (kept commented for reference):
        # message = (
        #     "Update the current journey draft using the incoming draft. "
        #     "You have to identify the changes in the draft and only update the changed parts.\n\n"
        #     "Do NOT execute the journey. Only check for updates and return the updated journey.\n\n"
        #     "RESPONSE_STYLE:\n"
        #     "- Only summarize what was updated.\n"
        #     "- End with: Please review the updates.\n"
        #     "- Do NOT mention execution status.\n"
        #     "CURRENT_DRAFT:\n" + current_json + "\n\n"
        #     "INCOMING_DRAFT:\n" + incoming_json + "\n\n"
        #     "CHANGES:\n" + changes_text + "\n"
        # )

        # New behavior: send only the plain-English change lines as the IH message.
        message = changes_text

        stream = stream_and_log_chat_completion(
            message=message,
            access_token=credentials.credentials,
            chat_id=chat_id,
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            model=request.model if request.model is not None else None,
        )

        return StreamingResponse(stream, media_type="text/event-stream")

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
        logger.error("Database error updating journey draft: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e

    except HTTPException:
        raise

    except Exception as e:
        logger.error("Unexpected error updating journey draft: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update journey draft",
        ) from e


@router.post("/{journey_id}/versions", response_model=JourneyVersionResponse)
async def api_create_journey_version(
    journey_id: UUID,
    request: JourneyVersionCreateRequest | None = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create a JourneyVersion from a draft snapshot."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
        draft_id = request.draft_id if request else None

        version = create_journey_version_for_user(
            journey_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
            draft_id=str(draft_id) if draft_id else None,
        )

        return version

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
        logger.error("Database error creating journey version: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e

    except Exception as e:
        logger.error("Unexpected error creating journey version: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create journey version",
        ) from e


@router.get("/{journey_id}/versions", response_model=list[JourneyVersionResponse])
async def api_list_journey_versions(
    journey_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """List JourneyVersions for a journey."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

        versions = list_journey_versions_for_user(
            journey_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
        )

        return versions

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
        logger.error("Database error listing journey versions: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e

    except Exception as e:
        logger.error("Unexpected error listing journey versions: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list journey versions",
        ) from e


@router.get("/{journey_id}/versions/{version_id}", response_model=JourneyVersionResponse)
async def api_get_journey_version(
    journey_id: UUID,
    version_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Get a JourneyVersion by ID."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

        version = get_journey_version_for_user(
            journey_id=str(journey_id),
            journey_version_id=str(version_id),
            tenant_id=tenant_id,
            user_id=user_id,
        )

        return version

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
        logger.error("Database error fetching journey version: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e

    except Exception as e:
        logger.error("Unexpected error fetching journey version: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get journey version",
        ) from e
