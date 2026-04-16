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
from app.core.security import extract_tenant_and_user, extract_tenant_user_and_info
from app.services.audit_service import emit_audit_event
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
from app.services.worklist_service import soft_delete_worklist_tasks_by_step_ids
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


_IGNORED_STEP_UPDATE_FIELDS = {
    "order",
    "status",
    "layout",
    "stepIndex",
    "step_index",
    "updated_at",
    "created_at",
}

_IGNORED_PHASE_UPDATE_FIELDS = {
    "order",
    "phaseIndex",
    "phase_index",
    "layout",
    "updated_at",
    "created_at",
}


def _as_uuid_text(value: object) -> str | None:
    if value is None:
        return None
    try:
        return str(UUID(str(value)))
    except (TypeError, ValueError):
        return None


def _build_identity_key(item: dict, kind: str) -> str:
    item_id = item.get("id")
    if item_id:
        return f"id:{item_id}"
    title = str(item.get("title") or item.get("stepName") or "").strip().lower()
    phase_id = str(item.get("phaseId") or "")
    parent_id = str(item.get("parentStepId") or "")
    return f"tmp:{kind}:{title}:{phase_id}:{parent_id}"


def _changed_fields(old_obj: dict, new_obj: dict, ignored: set[str]) -> list[str]:
    keys = set(old_obj.keys()) | set(new_obj.keys())
    changed: list[str] = []
    for key in sorted(keys):
        if key in ignored:
            continue
        if old_obj.get(key) != new_obj.get(key):
            changed.append(key)
    return changed


def _extract_removed_step_ids(current_flow: dict, incoming_flow: dict) -> list[str]:
    current_steps = [step for step in current_flow.get("steps", []) if isinstance(step, dict)]
    incoming_step_ids = {
        str(step.get("id")).strip()
        for step in incoming_flow.get("steps", [])
        if isinstance(step, dict) and step.get("id") is not None and str(step.get("id")).strip()
    }

    removed_step_ids: set[str] = set()
    for step in current_steps:
        step_id = str(step.get("id") or "").strip()
        if step_id and step_id not in incoming_step_ids:
            removed_step_ids.add(step_id)
    return sorted(removed_step_ids)


def _emit_step_phase_audits(
    *,
    tenant_id: str,
    user_id: str,
    actor_name: str,
    project_id: str | UUID | None,
    journey_id: UUID,
    current_flow: dict,
    incoming_flow: dict,
) -> None:
    """Emit granular step/phase audit events from a current->incoming flow diff."""
    try:
        current_steps_raw = [s for s in current_flow.get("steps", []) if isinstance(s, dict)]
        incoming_steps_raw = [s for s in incoming_flow.get("steps", []) if isinstance(s, dict)]

        current_steps = {_build_identity_key(s, "step"): s for s in current_steps_raw}
        incoming_steps = {_build_identity_key(s, "step"): s for s in incoming_steps_raw}

        current_steps_by_id = {
            str(s.get("id")): s
            for s in current_steps_raw
            if s.get("id") is not None and str(s.get("id")).strip()
        }
        incoming_steps_by_id = {
            str(s.get("id")): s
            for s in incoming_steps_raw
            if s.get("id") is not None and str(s.get("id")).strip()
        }

        for step_key, step in incoming_steps.items():
            if step_key in current_steps:
                continue
            step_name = step.get("title") or step.get("stepName") or "Untitled Step"
            step_id = _as_uuid_text(step.get("id"))
            emit_audit_event(
                event_type="journey_step.added",
                resource_type="step",
                resource_id=step_id or f"pending-step:{step_name}",
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=project_id,
                journey_id=journey_id,
                step_id=step_id,
                event_data={
                    "fields_audited": {
                        "step_name": step_name,
                        "step_index": step.get("stepIndex", step.get("order")),
                        "phase_id": step.get("phaseId"),
                    },
                    "message": f"The step has been successfully added",
                },
            )

        for step_key, step in current_steps.items():
            if step_key in incoming_steps:
                continue
            step_name = step.get("title") or step.get("stepName") or "Untitled Step"
            step_id = _as_uuid_text(step.get("id"))
            emit_audit_event(
                event_type="journey_step.removed",
                resource_type="step",
                resource_id=step_id or f"removed-step:{step_name}",
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=project_id,
                journey_id=journey_id,
                step_id=step_id,
                event_data={
                    "fields_audited": {
                        "step_name": step_name,
                    },
                    "message": f"The step has been successfully deleted",
                },
            )

        for step_id, old_step in current_steps_by_id.items():
            new_step = incoming_steps_by_id.get(step_id)
            if new_step is None or old_step == new_step:
                continue
            changed = _changed_fields(old_step, new_step, _IGNORED_STEP_UPDATE_FIELDS)
            if not changed:
                continue
            step_name = new_step.get("title") or new_step.get("stepName") or old_step.get("title") or "Untitled Step"
            emit_audit_event(
                event_type="journey_step.updated",
                resource_type="step",
                resource_id=step_id,
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=project_id,
                journey_id=journey_id,
                step_id=_as_uuid_text(step_id),
                event_data={
                    "fields_audited": {
                        "step_name": step_name,
                        "changed_fields": changed,
                    },
                    "message": f"The step has been successfully updated",
                },
            )

        current_phases_raw = [p for p in current_flow.get("phases", []) if isinstance(p, dict)]
        incoming_phases_raw = [p for p in incoming_flow.get("phases", []) if isinstance(p, dict)]

        current_phases = {_build_identity_key(p, "phase"): p for p in current_phases_raw}
        incoming_phases = {_build_identity_key(p, "phase"): p for p in incoming_phases_raw}

        current_phases_by_id = {
            str(p.get("id")): p
            for p in current_phases_raw
            if p.get("id") is not None and str(p.get("id")).strip()
        }
        incoming_phases_by_id = {
            str(p.get("id")): p
            for p in incoming_phases_raw
            if p.get("id") is not None and str(p.get("id")).strip()
        }

        for phase_key, phase in incoming_phases.items():
            if phase_key in current_phases:
                continue
            phase_name = phase.get("title") or "Untitled Phase"
            phase_id = _as_uuid_text(phase.get("id"))
            emit_audit_event(
                event_type="journey_phase.added",
                resource_type="phase",
                resource_id=phase_id or f"pending-phase:{phase_name}",
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=project_id,
                journey_id=journey_id,
                event_data={
                    "fields_audited": {
                        "phase_name": phase_name,
                        "phase_order": phase.get("phaseIndex", phase.get("order")),
                    },
                    "message": f"The phase has been successfully added",
                },
            )

        for phase_id, old_phase in current_phases_by_id.items():
            new_phase = incoming_phases_by_id.get(phase_id)
            if new_phase is None or old_phase == new_phase:
                continue
            changed = _changed_fields(old_phase, new_phase, _IGNORED_PHASE_UPDATE_FIELDS)
            if not changed:
                continue
            phase_name = new_phase.get("title") or old_phase.get("title") or "Untitled Phase"
            emit_audit_event(
                event_type="journey_phase.updated",
                resource_type="phase",
                resource_id=phase_id,
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=project_id,
                journey_id=journey_id,
                event_data={
                    "fields_audited": {
                        "phase_name": phase_name,
                        "changed_fields": changed,
                    },
                    "message": f"The phase has been successfully updated",
                },
            )
    except Exception:
        logger.exception("Failed to emit granular step/phase audit events for journey_id=%s", journey_id)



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
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)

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
            source_type="gitlab",
            repo_config={
                "repo_id": "81322095",
                "ref": "build-20260415095331-8494b7"
            },
        )

        journey_id = journey.get("journey_id") if isinstance(journey, dict) else None
        if journey_id is not None:
            emit_audit_event(
                event_type="journey.created",
                resource_type="journey",
                resource_id=str(journey_id),
                tenant_id=tenant_id,
                user_id=str(user_id),
                project_id=journey.get("project_id") if isinstance(journey, dict) else None,
                journey_id=journey_id,
                event_data={
                    "fields_audited": {
                        "chat_id": str(request.chat_id),
                        "step_count": len(request.flow_json.get("steps", [])) if isinstance(request.flow_json, dict) else 0,
                        "phase_count": len(request.flow_json.get("phases", [])) if isinstance(request.flow_json, dict) else 0,
                    },
                    "message": f"The journey has been successfully created",
                },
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
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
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

        if isinstance(request.flow_json, dict):
            _emit_step_phase_audits(
                tenant_id=tenant_id,
                user_id=str(user_id),
                actor_name=actor_name,
                project_id=project_id,
                journey_id=journey_id,
                current_flow=current_flow,
                incoming_flow=request.flow_json,
            )

            removed_step_ids = _extract_removed_step_ids(current_flow, request.flow_json)
            if removed_step_ids:
                soft_delete_worklist_tasks_by_step_ids(
                    tenant_id=tenant_id,
                    step_ids=removed_step_ids,
                )

        step_count = len(request.flow_json.get("steps", [])) if isinstance(request.flow_json, dict) else 0
        phase_count = len(request.flow_json.get("phases", [])) if isinstance(request.flow_json, dict) else 0
        emit_audit_event(
            event_type="journey_draft.saved",
            resource_type="journey_draft",
            resource_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            project_id=project_id,
            journey_id=journey_id,
            event_data={
                "fields_audited": {
                    "step_count": step_count,
                    "phase_count": phase_count,
                },
                "message": f"The journey has been successfully saved",
            },
        )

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
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        draft_id = request.draft_id if request else None

        version = create_journey_version_for_user(
            journey_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
            draft_id=str(draft_id) if draft_id else None,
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
