"""AMS (Asset Management Service) HITL service.

Thin AMS-specific layer over the shared hitl_service. AMS workflows are
prompt-driven and do not (currently) define fixed tool names, so all
HITL routing falls back to workflow_id / request_id correlation.

Extend this module with AMS-specific logic as tool names and prompt
configurations become available.
"""

import logging
from typing import Any, Dict

from app.services import hitl_service

logger = logging.getLogger(__name__)

USECASE = "ams"


def register_ams_request(request_id: str, workflow_id: str | None, event: Dict[str, Any]) -> None:
    """Register a pending AMS HITL request for later correlation."""
    meta: Dict[str, Any] = {"usecase": USECASE, "event": event}
    if workflow_id:
        meta["workflow_id"] = workflow_id
    hitl_service.register_request(request_id, meta)
    logger.info("AMS HITL request registered: request_id=%s workflow_id=%s", request_id, workflow_id)


def get_ams_pending_request(request_id: str) -> Dict[str, Any] | None:
    """Retrieve metadata for a pending AMS HITL request."""
    meta = hitl_service.get_pending_request(request_id)
    if meta and meta.get("usecase") == USECASE:
        return meta
    return meta  # return regardless of usecase tag for forward-compat


def remove_ams_pending_request(request_id: str) -> None:
    hitl_service.remove_pending_request(request_id)


async def forward_ams_response(
    workflow_id: str,
    body: Dict[str, Any],
    ih_access_token: str | None = None,
) -> Dict[str, Any]:
    """Forward an AMS HITL response to Integration Hub.

    Injects the AMS usecase tag into the body so downstream logic can
    apply AMS-specific routing rules (e.g. tool_name is not required).
    """
    enriched = dict(body)
    enriched.setdefault("usecase", USECASE)
    logger.info("AMS forward_ams_response: workflow_id=%s", workflow_id)
    return await hitl_service.forward_response_to_execution(
        workflow_id, enriched, ih_access_token=ih_access_token
    )
