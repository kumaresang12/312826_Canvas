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
from app.models.chat import (
    ConversationHistoryResponse,
    ConversationMessage,
)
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
from app.services.journey_version_service import (
    commit_version_draft,
    discard_version_changes,
    get_version_draft_for_user,
    get_version_history_for_chat,
    restore_active_version,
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
# POST /journeys/{journey_id}/versions  (Create Version)
# ---------------------------------------------------------------------------

@router.post("/{journey_id}/versions", response_model=JourneyVersionResponse, tags=["Journey Versions"])
async def api_create_journey_version(
    journey_id: UUID,
    request: JourneyVersionCreateRequest | None = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Create a JourneyVersion snapshot from the current draft state.

    Pass ``source_version_id`` to branch from a specific version. When omitted,
    the journey's active version is used; if none exists, the version branches
    from OC.
    """
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        draft_id = request.draft_id if request else None
        label = request.label if request else None
        source_version_id = request.source_version_id if request else None

        version = create_journey_version_for_user(
            journey_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
            draft_id=str(draft_id) if draft_id else None,
            label=label,
            source_version_id=str(source_version_id) if source_version_id else None,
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
# GET /journeys/{journey_id}/versions  (List Versions)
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
# GET /journeys/{journey_id}/versions/{version_id}  (Get Single Version)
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
# GET /journeys/{journey_id}/versions/{version_id}/draft  (Get Version Draft)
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
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
        draft = get_version_draft_for_user(
            journey_id=str(journey_id),
            version_id=str(version_id),
            tenant_id=tenant_id,
            user_id=user_id,
        )
        return draft

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e

    except DatabaseError as e:
        logger.error("Database error fetching version draft: %s", e.details, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e.message)) from e

    except Exception as e:
        logger.error("Unexpected error fetching version draft: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get version draft",
        ) from e


# ---------------------------------------------------------------------------
# POST /journeys/{journey_id}/versions/{version_id}/commit  (Commit Draft)
# ---------------------------------------------------------------------------

@router.post("/{journey_id}/versions/{version_id}/commit", response_model=JourneyVersionResponse, tags=["Journey Versions"])
async def api_commit_version_draft(
    journey_id: UUID,
    version_id: UUID,
    body: JourneyVersionCreateRequest | None = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Promote all draft messages under a version into a new committed version.

    Triggered when the user chooses to save draft progress before switching
    contexts.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
        new_version = commit_version_draft(
            journey_id=str(journey_id),
            version_id=str(version_id),
            tenant_id=tenant_id,
            user_id=user_id,
            label=body.label if body else None,
        )
        return new_version

    except ValueError as e:
        # Raised when there are no draft messages to commit
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)) from e

    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e

    except DatabaseError as e:
        logger.error("Database error committing version draft: %s", e.details, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e.message)) from e

    except Exception as e:
        logger.error("Unexpected error committing version draft: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to commit version draft",
        ) from e


# ---------------------------------------------------------------------------
# DELETE /journeys/{journey_id}/versions/{version_id}/draft  (Discard Draft)
# ---------------------------------------------------------------------------

@router.delete("/{journey_id}/versions/{version_id}/discard", status_code=status.HTTP_204_NO_CONTENT, tags=["Journey Versions"])
async def api_discard_version_changes(
    journey_id: UUID,
    version_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Soft-delete all uncommitted draft messages and clear draft version_tag for a version.

    Triggered when the user chooses not to save draft progress. Removes both
    the conversation history rows (is_draft=true) and clears the version_tag
    on associated journey_draft rows.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
        discard_version_changes(
            journey_id=str(journey_id),
            version_id=str(version_id),
            tenant_id=tenant_id,
            user_id=user_id,
        )

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e

    except DatabaseError as e:
        logger.error("Database error discarding version draft: %s", e.details, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e.message)) from e

    except Exception as e:
        logger.error("Unexpected error discarding version draft: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to discard version draft",
        ) from e


# ---------------------------------------------------------------------------
# Restore — POST /journeys/{journey_id}/versions/{version_id}/restore
#            DELETE /journeys/{journey_id}/versions/active  (clear)
# ---------------------------------------------------------------------------

@router.post("/{journey_id}/versions/{version_id}/restore", response_model=dict, tags=["Journey Versions"])
async def api_restore_active_version(
    journey_id: UUID,
    version_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Set ``journey.active_version_id`` to the given version.

    Only the journey owner (the user whose ``JourneyChatSession`` links them to
    this journey) may restore a version.  Returns 404 for non-owners.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
        result = restore_active_version(
            journey_id=str(journey_id),
            version_id=str(version_id),
            tenant_id=tenant_id,
            user_id=user_id,
        )
        return result

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e

    except DatabaseError as e:
        logger.error("Database error restoring active version: %s", e.details, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e.message)) from e

    except Exception as e:
        logger.error("Unexpected error restoring active version: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to restore active version",
        ) from e


@router.delete("/{journey_id}/versions/active", status_code=status.HTTP_204_NO_CONTENT, tags=["Journey Versions"])
async def api_clear_active_version(
    journey_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Clear ``journey.active_version_id`` (revert to OC view).

    Only the journey owner may clear the active version.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
        restore_active_version(
            journey_id=str(journey_id),
            version_id=None,
            tenant_id=tenant_id,
            user_id=user_id,
        )

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e

    except DatabaseError as e:
        logger.error("Database error clearing active version: %s", e.details, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e.message)) from e

    except Exception as e:
        logger.error("Unexpected error clearing active version: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to clear active version",
        ) from e


# ---------------------------------------------------------------------------
# GET /chat-sessions/{chat_id}/versions/{version_id}/history  (Version History)
# ---------------------------------------------------------------------------

@chat_router.get(
    "/{chat_id}/versions/{version_id}/history",
    response_model=ConversationHistoryResponse,
    response_model_by_alias=True,
    tags=["Journey Versions"],
)
async def api_get_version_history(
    chat_id: UUID,
    version_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Reconstruct the full visible message history for a version.

    Uses lineage traversal (via ``journey_version_branch``) to build the
    ancestor chain, then issues a single query with one OR segment per hop to
    retrieve all relevant messages ordered by ``msg_seq``.
    Returns the same ``ConversationHistoryResponse`` shape as the OC history
    endpoint so callers can use the same mapper pipeline.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
        result = get_version_history_for_chat(
            chat_id=str(chat_id),
            version_id=str(version_id),
            tenant_id=tenant_id,
        )
        messages = [
            ConversationMessage(
                message_id=msg["message_id"],
                chat_id=msg["chat_id"],
                project_id=msg["project_id"],
                tenant_id=msg["tenant_id"],
                user_id=msg["user_id"],
                role=msg["role"],
                content=msg["content"],
                type=msg["type"],
                source=msg["source"],
                system_event=msg["system_event"],
                model_used=msg["model_used"],
                token_count=msg["token_count"],
                minio_bucket_name=msg["minio_bucket_name"],
                document_path=msg["document_path"],
                mcp_ui=msg.get("mcp_ui"),
                time_taken_ms=msg.get("time_taken_ms"),
                created_at=msg["created_at"],
                chain_of_thought=msg.get("chain_of_thought", []),
                ask_mode=msg.get("mode") == "ask",
                msg_seq=msg.get("msg_seq"),
                version_id=msg.get("version_id"),
                is_draft=msg.get("is_draft", False),
                version_tag=msg.get("version_tag"),
            )
            for msg in result["messages"]
        ]
        return ConversationHistoryResponse(messages=messages)

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e

    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e

    except DatabaseError as e:
        logger.error("Database error fetching version history: %s", e.details, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e.message)) from e

    except Exception as e:
        logger.error("Unexpected error fetching version history: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch version history",
        ) from e
