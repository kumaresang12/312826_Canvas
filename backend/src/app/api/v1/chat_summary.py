"""Chat summary endpoints."""

import logging
from datetime import datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import extract_tenant_and_user
from app.services.chat_service import get_chat_session_by_id
from app.services.chat_summary_service import invoke_cumulative_summary_tool

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()


def _require_tenant_and_user(
	credentials: HTTPAuthorizationCredentials,
) -> tuple[str, str]:
	"""Extract tenant/user and ensure both are present."""
	tenant_id, user_id = extract_tenant_and_user(credentials)
	if tenant_id is None or user_id is None:
		raise ValueError("Token is missing required tenant_id or user_id")
	return tenant_id, user_id


@router.get(
	"/{chat_session_id}/summary",
	response_model=dict[str, Any],
	status_code=status.HTTP_200_OK,
	summary="Generate cumulative chat summary",
)
async def get_chat_summary_handler(
	chat_session_id: UUID,
	offset: datetime | None = Query(
		default=None,
		description="If provided, only messages created after this timestamp are included in the summary.",
	),
	credentials: HTTPAuthorizationCredentials = Depends(security),
):
	"""Invoke the cumulative summary tool for the requested chat session."""
	try:
		tenant_id, user_id = _require_tenant_and_user(credentials)

		chat_session = get_chat_session_by_id(str(chat_session_id), tenant_id, user_id)
		if not chat_session:
			logger.warning(
				"Unauthorized summary access attempt or chat not found: chat_id=%s, tenant=%s, user=%s",
				chat_session_id,
				tenant_id,
				user_id,
			)
			raise HTTPException(
				status_code=status.HTTP_404_NOT_FOUND,
				detail="Chat session not found",
			)

		return await invoke_cumulative_summary_tool(
			chat_id=str(chat_session_id),
			tenant_id=tenant_id,
			user_id=user_id,
			access_token=credentials.credentials,
			since=offset,
		)

	except HTTPException:
		raise

	except ValueError as e:
		logger.warning("Token validation failed: %s", e)
		raise HTTPException(
			status_code=status.HTTP_401_UNAUTHORIZED,
			detail=str(e),
		) from e

	except Exception as exc:
		logger.error("Failed to generate chat summary: %s", exc)
		raise HTTPException(
			status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
			detail=f"Chat summary generation failed: {exc!s}",
		) from exc
