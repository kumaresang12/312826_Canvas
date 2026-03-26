import logging

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.api.exceptions import NotFoundError
from app.core.security import extract_tenant_and_user
from app.models.favorite import FavoriteRequest, FavoriteResponse
from app.services.favorites_service import set_favorite, list_favorites

logger = logging.getLogger(__name__)

security = HTTPBearer(auto_error=False)

router = APIRouter()


@router.post("/favorites", response_model=FavoriteResponse)
async def mark_as_favorite(
    request: FavoriteRequest,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Mark or unmark an entity (project, chat session, agent, tool) as a favourite.

    - **entity_type**: ``"project"``, ``"chat_session"``, ``"agent"``, or ``"tool"``
    - **project_id**: required when entity_type is ``"project"``
    - **chat_session_id**: required when entity_type is ``"chat_session"``
    - **agent_id**: required when entity_type is ``"agent"``
    - **tool_id**: required when entity_type is ``"tool"``
    - **flag**: ``true`` ??? add favourite, ``false`` ??? remove favourite
    """
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

        return set_favorite(
            tenant_id=tenant_id,
            user_id=str(user_id),
            entity_type=request.entity_type,
            flag=request.flag,
            project_id=request.project_id,
            chat_session_id=request.chat_session_id,
            agent_id=request.agent_id,
            tool_id=request.tool_id,
        )

    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e.message),
        ) from e
    except (ValueError, HTTPException):
        raise
    except Exception as e:
        logger.error("Unexpected error in mark favourite: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update favourite",
        ) from e


@router.get("/favorites", response_model=list[FavoriteResponse])
async def get_favorites(
    entity_type: str | None = None,
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
):
    """Return the authenticated user's favourites.

    - Omit ``entity_type`` to get **all** favourites (projects, chat sessions, agents, tools).
    - Pass ``entity_type=project``, ``entity_type=chat_session``, ``entity_type=agent``, or ``entity_type=tool`` to filter.
    """
    try:
        tenant_id, user_id = extract_tenant_and_user(credentials)

        return list_favorites(tenant_id=tenant_id, user_id=str(user_id), entity_type=entity_type)

    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in list favourites: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list favourites",
        ) from e
