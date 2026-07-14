"""Journey versioning endpoints.

All version-related routes live here:
  /journeys/{journey_id}/versions            — CRUD on versions
  /chat-sessions/{chat_id}/versions/...      — Version history reconstruction
"""
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import DatabaseError, ForbiddenError, NotFoundError
from app.core.security import extract_tenant_and_user, extract_tenant_user_and_info
from app.models.journey import (
    JourneyVersionCreateRequest,
    JourneyVersionResponse,
)
from app.services.audit_service import emit_audit_event
from app.services.journey_service import (
    create_journey_version_for_user,
    get_journey_version_for_user,
    list_journey_versions_for_user,
)

logger = logging.getLogger(__name__)
security = HTTPBearer()

# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------

# Routes under /journeys prefix
router = APIRouter()

# Routes under /chat-sessions prefix (version history uses chat_id as the key)
chat_router = APIRouter()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _require_tenant_and_user(
    credentials: HTTPAuthorizationCredentials,
) -> tuple[str, str]:
    """Extract tenant/user and ensure both are present."""
    tenant_id, user_id = extract_tenant_and_user(credentials)
    if tenant_id is None or user_id is None:
        raise ValueError("Token is missing required tenant_id or user_id")
    return tenant_id, user_id


# ---------------------------------------------------------------------------
# E1 — POST /journeys/{journey_id}/versions  (Create Version)
# ---------------------------------------------------------------------------

@router.post("/{journey_id}/versions", response_model=JourneyVersionResponse, tags=["Journey Versions"])
async def api_create_journey_version(
    journey_id: UUID,
    request: JourneyVersionCreateRequest | None = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create a JourneyVersion snapshot from the current draft state.

    Pass ``source_version_id`` in the body when branching from an existing
    version.  Omit it (or pass ``null``) when branching from OC.
    """
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        draft_id = request.draft_id if request else None
        label = request.label if request else None

        version = create_journey_version_for_user(
            journey_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
            draft_id=str(draft_id) if draft_id else None,
            label=label,
        )

        version_id = version.get("version_id") if isinstance(version, dict) else None
        if version_id is not None:
            emit_audit_event(
                event_type="journey.version.published",
                resource_type="journey",
                resource_id=str(journey_id),
                tenant_id=tenant_id,
                user_id=str(user_id),
                journey_id=journey_id,
                event_data={
                    "fields_audited": {
                        "version_id": str(version_id),
                        "draft_id": str(draft_id) if draft_id else None,
                    },
                    "message": f"{actor_name} published journey version",
                },
            )

        return version

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e

    except DatabaseError as e:
        logger.error("Database error creating journey version: %s", e.details, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e.message)) from e

    except Exception as e:
        logger.error("Unexpected error creating journey version: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create journey version",
        ) from e


# ---------------------------------------------------------------------------
# E2 — GET /journeys/{journey_id}/versions  (List Versions)
# ---------------------------------------------------------------------------

@router.get("/{journey_id}/versions", response_model=list[JourneyVersionResponse], tags=["Journey Versions"])
async def api_list_journey_versions(
    journey_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """List all JourneyVersions for a journey, ordered by version_seq."""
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
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e

    except DatabaseError as e:
        logger.error("Database error listing journey versions: %s", e.details, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e.message)) from e

    except Exception as e:
        logger.error("Unexpected error listing journey versions: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list journey versions",
        ) from e


# ---------------------------------------------------------------------------
# E7 — GET /journeys/{journey_id}/versions/{version_id}  (Get Single Version)
# ---------------------------------------------------------------------------

@router.get("/{journey_id}/versions/{version_id}", response_model=JourneyVersionResponse, tags=["Journey Versions"])
async def api_get_journey_version(
    journey_id: UUID,
    version_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return metadata for a single JourneyVersion."""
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
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e

    except DatabaseError as e:
        logger.error("Database error fetching journey version: %s", e.details, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e.message)) from e

    except Exception as e:
        logger.error("Unexpected error fetching journey version: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get journey version",
        ) from e


# ---------------------------------------------------------------------------
# E4 — GET /journeys/{journey_id}/versions/{version_id}/draft  (Get Version Draft)
# Phase 3 — stub
# ---------------------------------------------------------------------------

@router.get("/{journey_id}/versions/{version_id}/draft", response_model=dict, tags=["Journey Versions"])
async def api_get_version_draft(
    journey_id: UUID,
    version_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return the draft snapshot pinned to a version.

    Reads ``journey_version.draft_id`` and returns the ``journey_draft`` row
    in the same shape as ``GET /journeys/{id}/draft``.
    Implemented in Phase 3.
    """
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Implemented in Phase 3")


# ---------------------------------------------------------------------------
# E5 — POST /journeys/{journey_id}/versions/{version_id}/commit  (Commit Draft)
# Phase 3 — stub
# ---------------------------------------------------------------------------

@router.post("/{journey_id}/versions/{version_id}/commit", response_model=JourneyVersionResponse, tags=["Journey Versions"])
async def api_commit_version_draft(
    journey_id: UUID,
    version_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Promote all draft messages under a version into a new committed version.

    Triggered when the user chooses to save draft progress before switching
    contexts.  Implemented in Phase 3.
    """
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Implemented in Phase 3")


# ---------------------------------------------------------------------------
# E6 — DELETE /journeys/{journey_id}/versions/{version_id}/draft  (Discard Draft)
# Phase 3 — stub
# ---------------------------------------------------------------------------

@router.delete("/{journey_id}/versions/{version_id}/draft", status_code=status.HTTP_204_NO_CONTENT, tags=["Journey Versions"])
async def api_discard_version_draft(
    journey_id: UUID,
    version_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Delete all uncommitted draft messages and associated draft rows for a version.

    Triggered when the user chooses not to save draft progress.
    Implemented in Phase 3.
    """
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Implemented in Phase 3")


# ---------------------------------------------------------------------------
# E3 — GET /chat-sessions/{chat_id}/versions/{version_id}/history  (Version History)
# Phase 3 — stub
# ---------------------------------------------------------------------------

@chat_router.get("/{chat_id}/versions/{version_id}/history", response_model=dict, tags=["Journey Versions"])
async def api_get_version_history(
    chat_id: UUID,
    version_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Reconstruct the full visible message history for a version.

    Uses lineage traversal (via ``journey_version_branch``) to build the
    ancestor chain, then issues a single query with one OR segment per hop to
    retrieve all relevant messages ordered by ``msg_seq``.
    Implemented in Phase 3.
    """
    raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED, detail="Implemented in Phase 3")
