"""Journey endpoints."""
import asyncio
import functools
import logging
import json
import time
import difflib
import httpx
from collections.abc import AsyncGenerator
from typing import AsyncIterator
from uuid import UUID
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import StreamingResponse, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.models.journey import (
    JourneyCreateRequest,
    TemplateType,
    JourneyTemplateRequest,
    # PromptTemplateSeedResponse,
    SUPPORTED_PROMPT_LANGUAGES,
    StaticPromptSeedResponse,
    JourneyUpdateDraftRequest,
    JourneyUpdateDraftRequiredRequest,
    JourneyTemplateDraftRequest,
    JourneyStepExecutionRequest,
    JourneyReconnectStreamRequest,
    IHJourneyStatusResponse,
    BackfillCompletedStepsResponse,
    TemplateDenyRequest,
    TemplateApproveRequest,
    TemplatePublishForReviewRequest,
    TemplateAdminActionResponse,
    TemplateRequestRemovalRequest,
    TemplateDuplicateCheckRequest,
    TemplateBusinessContextTagResponse,
)
from app.core.config import settings

from app.api.exceptions import ForbiddenError, NotFoundError, DatabaseError, ValidationError
from app.core.security import (
    extract_tenant_and_user,
    extract_tenant_and_user_from_cookie_or_bearer,
    extract_tenant_user_and_info,
    require_any_role,
)
from app.services.project_authorization_service import (
    ProjectAuthorizationService,
    ProjectPermission,
)
from app.services.audit_service import emit_audit_event
from app.services.chat_service import get_chat_session_by_id
from app.services.journey_service import (
    get_workflowid_for_journey,
    create_journey,
    create_journey_template_for_user,
    create_prompt_template_for_user,
    delete_template,
    get_journey_for_user,
    get_active_version_draft_for_user,
    get_journey_draft_for_user,
    get_journey_template_for_user,
    get_journey_template_details,
    # seed_prompt_templates_from_json_content,
    seed_static_prompts,
    get_static_prompts,
    get_journey_draft_context_for_user,
    backfill_pending_step_outputs_for_draft_response,
    create_template_journey_from_ih,
    publish_template_for_review,
    cancel_template_review,
    discard_template,
    approve_template,
    deny_template,
    request_removal,
    get_chat_session_type_for_journey,
    has_unsubmitted_template_journey_changes,
)
from app.services.worklist_service import soft_delete_worklist_tasks_by_step_ids, create_template_approval_worklist_task
from app.services.chat_service import (
    get_version_draft_context,
    stream_and_log_chat_completion,
    update_journey_execution_status,
    update_journey_step_status,
)
from app.services.artifact_service import ArtifactService
from app.helpers.conversation_helpers import get_latest_summary_message
from app.helpers.journey_helpers import format_flow_changes_plain_english
from app.helpers.streaming_event_handlers import process_ih_sse_lines
from app.helpers import event_helper
from app.helpers import canvas_otel
from app.utils.keycloak import exchange_token_for_access
from app.services.ih_service import (
    create_ih_journey,
    get_ih_journey_status,
    get_ih_step_output,
)
from app.services.visualization_service import VisualizationService
from app.helpers.visualization_helpers import (
    resolve_reconnect_step_uuid,
    reconnect_log_if_missing,
    reconnect_save_viz_if_missing,
)
from app.db.engine import engine
from sqlalchemy import desc
from sqlmodel import Session, select
from app.db.models import (
    Journey,
    JourneyChatSession,
    JourneyDraft,
    JourneyTemplateMetadata,
    JourneyVersion,
)

logger = logging.getLogger(__name__)
security = HTTPBearer()


def _notify_template_submission_failure(
    *,
    request: JourneyTemplateRequest,
    tenant_id: str | None,
    user_id: str | None,
    access_token: str | None,
) -> None:
    """Best-effort creator notification for any failed journey-template phase."""
    if (
        request.template_type != TemplateType.JOURNEY
        or not tenant_id
        or not user_id
    ):
        return
    try:
        from app.helpers.notification_helper import fire_template_submission_failed

        fire_template_submission_failed(
            tenant_id=tenant_id,
            template_name=request.template_name,
            creator_id=user_id,
            source_draft_id=str(request.draft_id),
            access_token=access_token,
        )
    except Exception:
        logger.exception("Failed to send template submission failure notification")
security_optional = HTTPBearer(auto_error=False)
router = APIRouter()
template_router = APIRouter()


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

_AGENT_RELATED_FIELDS = {
    "agent",
    "agentId",
    "agent_id",
    "agentMatches",
    "agent_matches",
    "agentName",
    "agent_name",
    "agentModel",
    "agent_model",
}

_TEAM_MEMBER_RELATED_FIELDS = {
    "users",
    "teamMembers",
    "team_members",
    "assignees",
    "assignee",
    "members",
}

_SECTION_EMIT_ORDER = ("overview", "team_member", "agent", "execution")


def _normalize_change_field(field_name: str) -> str:
    return str(field_name or "").strip().replace("_", "").lower()


_AGENT_RELATED_FIELDS_NORMALIZED = {_normalize_change_field(field) for field in _AGENT_RELATED_FIELDS}
_TEAM_MEMBER_RELATED_FIELDS_NORMALIZED = {_normalize_change_field(field) for field in _TEAM_MEMBER_RELATED_FIELDS}


def _partition_changes_by_section(changed_fields: dict[str, dict]) -> dict[str, dict[str, dict]]:
    grouped: dict[str, dict[str, dict]] = {}
    for field_name, delta in changed_fields.items():
        normalized = _normalize_change_field(field_name)
        if normalized in _AGENT_RELATED_FIELDS_NORMALIZED:
            section = "agent"
        elif normalized in _TEAM_MEMBER_RELATED_FIELDS_NORMALIZED:
            section = "team_member"
        else:
            section = "overview"
        grouped.setdefault(section, {})[field_name] = delta
    return grouped


def _build_section_update_summary(
    section: str,
    section_changes: dict[str, dict],
    *,
    item_type: str,
) -> str:
    if len(section_changes) == 1:
        field_name = next(iter(section_changes.keys()))
        delta = section_changes[field_name] if isinstance(section_changes.get(field_name), dict) else {}
        field_normalized = _normalize_change_field(field_name)

        if field_normalized == "title":
            new_title = str(delta.get("new") or "").strip()
            if new_title:
                return f"Updated {item_type} name to \"{new_title}\""
            return f"Updated {item_type} name"

        if field_normalized == "description":
            return f"Updated {item_type} description"

        if field_normalized in _AGENT_RELATED_FIELDS_NORMALIZED:
            return f"Updated {item_type} agent"

        if field_normalized in _TEAM_MEMBER_RELATED_FIELDS_NORMALIZED:
            return f"Updated {item_type} team members"

        pretty_field = str(field_name).replace("_", " ").strip().lower()
        return f"Updated {item_type} {pretty_field}"

    if section == "team_member":
        return "Team members have been updated"
    if section == "agent":
        return "Agent has been updated"
    if section == "execution":
        return "Execution has been updated"
    return "Overview has been updated"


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


def _changed_fields(old_obj: dict, new_obj: dict, ignored: set[str]) -> dict[str, dict]:
    # Only compare fields present in BOTH objects — new-only fields (added by the
    # frontend schema evolution) would always show as "changed" (None → value) even
    # when the user didn't touch them, so we exclude them here.
    keys = set(old_obj.keys()) & set(new_obj.keys())
    changed: dict[str, dict] = {}
    for key in sorted(keys):
        if key in ignored:
            continue
        old_val = old_obj.get(key)
        new_val = new_obj.get(key)
        if old_val != new_val:
            changed[key] = {"old": old_val, "new": new_val}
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
    access_token: str | None = None,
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
            event_helper.fire_journey_step_added(
                tenant_id=tenant_id,
                project_id=str(project_id or ""),
                project_name=str(project_id or ""),
                journey_id=str(journey_id),
                phase_id=str(step.get("phaseId") or ""),
                phase_name=str(step.get("phaseTitle") or ""),
                step_id=str(step.get("id") or ""),
                step_name=str(step_name),
                step_index=step.get("stepIndex", step.get("order")),
                actor_id=str(user_id),
                actor_name=actor_name,
                access_token=access_token,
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
            event_helper.fire_journey_step_removed(
                tenant_id=tenant_id,
                project_id=str(project_id or ""),
                project_name=str(project_id or ""),
                journey_id=str(journey_id),
                phase_id=str(step.get("phaseId") or ""),
                phase_name=str(step.get("phaseTitle") or ""),
                step_id=str(step.get("id") or ""),
                step_name=str(step_name),
                actor_id=str(user_id),
                actor_name=actor_name,
                access_token=access_token,
            )

        for step_id, old_step in current_steps_by_id.items():
            new_step = incoming_steps_by_id.get(step_id)
            if new_step is None or old_step == new_step:
                continue
            changed = _changed_fields(old_step, new_step, _IGNORED_STEP_UPDATE_FIELDS)
            if not changed:
                continue
            step_name = new_step.get("title") or new_step.get("stepName") or old_step.get("title") or "Untitled Step"
            grouped_changes = _partition_changes_by_section(changed)
            for section in _SECTION_EMIT_ORDER:
                section_changes = grouped_changes.get(section)
                if not section_changes:
                    continue
                summary = _build_section_update_summary(
                    section,
                    section_changes,
                    item_type="step",
                )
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
                            "changed_fields": list(section_changes.keys()),
                            "changes": section_changes,
                        },
                        "section": section,
                        "summary": summary,
                        "message": summary,
                    },
                )
                event_helper.fire_journey_step_updated(
                    tenant_id=tenant_id,
                    project_id=str(project_id or ""),
                    project_name=str(project_id or ""),
                    journey_id=str(journey_id),
                    phase_id=str(new_step.get("phaseId") or old_step.get("phaseId") or ""),
                    phase_name=str(new_step.get("phaseTitle") or old_step.get("phaseTitle") or ""),
                    step_id=str(step_id),
                    step_name=str(step_name),
                    changed_fields=list(section_changes.keys()),
                    changes=section_changes,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    access_token=access_token,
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
            event_helper.fire_journey_phase_added(
                tenant_id=tenant_id,
                project_id=str(project_id or ""),
                project_name=str(project_id or ""),
                journey_id=str(journey_id),
                phase_id=str(phase.get("id") or ""),
                phase_name=str(phase_name),
                phase_order=phase.get("phaseIndex", phase.get("order")),
                actor_id=str(user_id),
                actor_name=actor_name,
                access_token=access_token,
            )

        for phase_id, old_phase in current_phases_by_id.items():
            new_phase = incoming_phases_by_id.get(phase_id)
            if new_phase is None or old_phase == new_phase:
                continue
            changed = _changed_fields(old_phase, new_phase, _IGNORED_PHASE_UPDATE_FIELDS)
            if not changed:
                continue
            phase_name = new_phase.get("title") or old_phase.get("title") or "Untitled Phase"
            grouped_changes = _partition_changes_by_section(changed)
            for section in _SECTION_EMIT_ORDER:
                section_changes = grouped_changes.get(section)
                if not section_changes:
                    continue
                summary = _build_section_update_summary(
                    section,
                    section_changes,
                    item_type="phase",
                )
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
                            "changed_fields": list(section_changes.keys()),
                            "changes": section_changes,
                        },
                        "section": section,
                        "summary": summary,
                        "message": summary,
                    },
                )
                event_helper.fire_journey_phase_updated(
                    tenant_id=tenant_id,
                    project_id=str(project_id or ""),
                    project_name=str(project_id or ""),
                    journey_id=str(journey_id),
                    phase_id=str(phase_id),
                    phase_name=str(phase_name),
                    changed_fields=list(section_changes.keys()),
                    changes=section_changes,
                    actor_id=str(user_id),
                    actor_name=actor_name,
                    access_token=access_token,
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

        # AC4: when the chat session is project-linked, the user must hold a
        # project role that grants journey creation. Non-members get 404 (AC8).
        chat_project_id = chat_session.get("project_id") if isinstance(chat_session, dict) else None
        if chat_project_id:
            try:
                chat_project_uuid = (
                    chat_project_id if isinstance(chat_project_id, UUID) else UUID(str(chat_project_id))
                )
                ProjectAuthorizationService.require_permission(
                    tenant_id=tenant_id,
                    project_id=chat_project_uuid,
                    user_id=str(user_id),
                    permission=ProjectPermission.JOURNEY_CREATE,
                )
            except NotFoundError as exc:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Project not found",
                ) from exc
            except ForbiddenError as exc:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=exc.message,
                ) from exc
        # Create journey with the provided chat_id and flow_json
        journey = create_journey(
            chat_id=request.chat_id,
            flow_json=request.flow_json,
            tenant_id=tenant_id,
            source_type="User-created",
            repo_config=None
        )

        journey_id = journey.get("journey_id") if isinstance(journey, dict) else None
        if journey_id is not None:
            step_count = len(request.flow_json.get("steps", [])) if isinstance(request.flow_json, dict) else 0
            phase_count = len(request.flow_json.get("phases", [])) if isinstance(request.flow_json, dict) else 0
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
                        "step_count": step_count,
                        "phase_count": phase_count,
                    },
                    "message": f"The journey has been successfully created",
                },
            )
            # event_helper.fire_journey_created(  # Kafka event removed — replaced with OTel span
            #     tenant_id=tenant_id,
            #     project_id=str(journey.get("project_id") or ""),
            #     project_name=str(journey.get("project_id") or ""),
            #     journey_id=str(journey_id),
            #     chat_id=str(request.chat_id),
            #     phase_count=phase_count,
            #     step_count=step_count,
            #     actor_id=str(user_id),
            #     actor_name=actor_name,
            #     access_token=credentials.credentials if credentials else None,
            # )
            canvas_otel.record_journey_created(
                journey_id=str(journey_id),
                chat_id=str(request.chat_id),
                project_id=str(journey.get("project_id") or ""),
                project_name=str(journey.get("project_id") or ""),
                phase_count=phase_count,
                step_count=step_count,
                actor_id=str(user_id),
                actor_name=actor_name,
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

@template_router.get("", response_model=dict)
async def api_get_journey_template(
    page: int = Query(default=1, ge=1, description="1-based page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Number of templates per page"),
    template_type: TemplateType | None = Query(default=None, description="Optional template type filter"),
    role: list[str] | None = Query(default=None, description="Filter templates containing all provided roles"),
    industry: list[str] | None = Query(default=None, description="Filter templates containing all provided industries"),
    buyer_persona_group: list[str] | None = Query(
        default=None,
        description=(
            "Buyer persona group filter. Provide repeated params for OR semantics "
            "(example: ?buyer_persona_group=Song&buyer_persona_group=Talent)."
        ),
    ),
    cxo_level: list[str] | None = Query(
        default=None,
        description=(
            "Buyer persona CxO level filter. Provide repeated params for OR semantics."
        ),
    ),
    vp_level: list[str] | None = Query(
        default=None,
        description=(
            "Buyer persona VP level filter. Provide repeated params for OR semantics."
        ),
    ),
    description: str | None = Query(
        default=None,
        max_length=500,
        description=(
            "Case-insensitive substring search on template_prompt. "
            "Example: ?description=prog matches programme"
        ),
    ),
    my_templates: bool = Query(
        default=False,
        description=(
            "When true, return only non-archived templates created by the authenticated user."
        ),
    ),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Get paginated journey templates."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

        templates = get_journey_template_for_user(
            page=page,
            page_size=page_size,
            template_type=template_type.value if template_type is not None else None,
            role=role,
            industry=industry,
            buyer_persona_group=buyer_persona_group,
            cxo_level=cxo_level,
            vp_level=vp_level,
            description=description,
            creator_id=user_id if my_templates else None,
            requester_user_id=user_id,
            tenant_id=tenant_id,
        )

        return templates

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
        logger.error("Database error fetching journey template: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e

    except Exception as e:
        logger.error("Unexpected error fetching journey template: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to get journey template",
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
    version_id: UUID | None = Query(default=None),
    view: bool = Query(default=False),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Get the active draft for a journey.
    
    Searches the requested version, or the active version when omitted, and
    walks its parents when necessary. ``view=true`` excludes draft rows;
    otherwise both draft and committed rows are eligible.
    """
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

        draft = get_active_version_draft_for_user(
            journey_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
            version_id=str(version_id) if version_id is not None else None,
            is_draft=False if view else None,
        )
        if draft is None:
            if version_id is not None or view:
                version_description = (
                    str(version_id) if version_id is not None else "active version"
                )
                raise NotFoundError(
                    message=f"Draft for {version_description} not found",
                    resource="journey_draft",
                )
            draft = get_journey_draft_for_user(
                journey_id=str(journey_id),
                tenant_id=tenant_id,
                user_id=user_id,
            )

        if not view:
            draft = await backfill_pending_step_outputs_for_draft_response(
                journey_id=str(journey_id),
                tenant_id=tenant_id,
                user_id=user_id,
                access_token=credentials.credentials,
                draft=draft,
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
        (
            chat_id,
            project_id,
            current_flow,
            active_version_id,
        ) = get_journey_draft_context_for_user(
            journey_id=str(journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
        )

        # PUT /draft follows the journey's server-side active version, matching
        # the bare GET /draft and GET /history behavior. When no version is
        # active, all version fields remain null/false as in the existing OC flow.
        version_seq, _ = get_version_draft_context(active_version_id)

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
                access_token=credentials.credentials if credentials else None,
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

        draft_update_context = {
            "requested_flow": request.flow_json,
            "journey_id": str(journey_id),
        }
        if active_version_id is not None:
            # This is server-resolved state, not client input. It ensures PUT
            # reconciliation uses the same version baseline shown on the canvas.
            draft_update_context["base_flow"] = current_flow

        stream = stream_and_log_chat_completion(
            message=message,
            access_token=credentials.credentials,
            chat_id=chat_id,
            project_id=project_id,
            tenant_id=tenant_id,
            user_id=user_id,
            draft_update_context=draft_update_context,
            model=request.model if request.model is not None else None,
            version_id=active_version_id,
            version_seq=version_seq,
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


@template_router.post("/duplicate-check", response_model=dict)
async def api_template_duplicate_check(
    request: TemplateDuplicateCheckRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Check whether a similar template already exists in Enterprise Memory.

    Returns the EM duplicate-check response including a similarity score.
    Score >= 0.90 means a near-identical template exists (FE should disable publish).
    Score < 0.90 means a similar template exists (FE should warn but allow publish).
    EM must be available to complete this check. Configuration or upstream EM
    failures are surfaced as BFF errors, including the available upstream
    reason, rather than being represented as a successful ``available: false``
    response.
    """
    if not settings.em_api_cognee_url:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Enterprise Memory duplicate check is not configured",
        )

    access_token = credentials.credentials

    # OBO token exchange for EM audience
    em_token: str | None = None
    if access_token and settings.keycloak_client_secret:
        try:
            em_token = await exchange_token_for_access(
                access_token=access_token,
                audience=settings.em_audience or "enterprise-memory-backend-core",
            )
        except Exception:
            logger.warning("OBO token exchange failed for duplicate-check; proceeding without auth")

    payload = {
        "template": {
            "template_name": request.template.template_name,
            "template_description": request.template.template_description,
            "tags": request.template.tags.model_dump(),
        }
    }

    headers = {"Content-Type": "application/json"}
    if em_token:
        headers["Authorization"] = f"Bearer {em_token}"

    try:
        import requests as req_lib
        logger.info("EM duplicate-check URL: %s", settings.em_api_cognee_url)
        response = req_lib.post(
            f"{settings.em_api_cognee_url}/v1/templates/duplicate-check",
            json=payload,
            headers=headers,
            timeout=15,
        )
        if not response.ok:
            logger.warning(
                "EM duplicate-check failed: status=%s body=%s",
                response.status_code,
                response.text,
            )
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=(
                    "Enterprise Memory duplicate check failed "
                    f"(HTTP {response.status_code}): {response.text[:1000]}"
                ),
            )
        return response.json()
    except Exception as e:
        if isinstance(e, HTTPException):
            raise
        logger.warning("EM duplicate-check unavailable: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=(
                "Enterprise Memory duplicate check is unavailable: "
                f"{str(e)}"
            ),
        ) from e


@template_router.post("/save")
async def api_save_promptlibrary_template(
    request: JourneyTemplateRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Save a journey or prompt as a template for reuse."""
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)

        # IH is the creation gate for journey templates. Resolve and validate
        # the source draft first, then obtain the copied workflow id before
        # creating any template/local/worklist/notification rows.
        ih_workflow_id: str | None = None
        selected_source_version_id: UUID | None = None
        selected_source_flow_json: dict | None = None
        selected_source_execution_payload: dict | None = None
        if request.template_type == TemplateType.JOURNEY:
            with Session(engine) as db_session:
                source_draft = db_session.get(JourneyDraft, request.draft_id)
            if source_draft is None:
                raise NotFoundError(
                    message=f"Draft {request.draft_id} not found",
                    resource="journey_draft",
                )

            # Retain the existing ownership check.  Its returned latest draft
            # is intentionally not used as the template source below.
            get_journey_draft_for_user(
                journey_id=str(source_draft.journey_id),
                tenant_id=tenant_id,
                user_id=str(user_id),
            )

            # Prefer the explicit version selected in the source journey's
            # version UI.  Existing callers which only send draft_id naturally
            # use the draft's version or the source journey's active version.
            with Session(engine) as db_session:
                source_journey = db_session.get(Journey, source_draft.journey_id)
                selected_source_version_id = (
                    request.source_journey_version_id
                    or source_draft.version_id
                    or (source_journey.active_version_id if source_journey else None)
                )
                selected_version = None
                if selected_source_version_id is not None:
                    selected_version = db_session.exec(
                        select(JourneyVersion)
                        .where(
                            JourneyVersion.journey_version_id
                            == selected_source_version_id
                        )
                        .where(
                            JourneyVersion.journey_id == source_draft.journey_id
                        )
                    ).first()
                    if selected_version is None:
                        raise HTTPException(
                            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                            detail=(
                                "Selected journey version does not belong to "
                                "the source journey"
                            ),
                        )

                if selected_version is not None:
                    # A creator can publish a template from an active version's
                    # in-progress edits without committing a new JourneyVersion.
                    # Resolve only the editable draft attached to the selected
                    # version (for example V2-draft), never the journey's
                    # globally latest draft, which may belong to V3 or another
                    # branch.
                    selected_version_draft = db_session.exec(
                        select(JourneyDraft)
                        .where(
                            JourneyDraft.journey_id == source_draft.journey_id
                        )
                        .where(
                            JourneyDraft.version_id
                            == selected_version.journey_version_id
                        )
                        .where(JourneyDraft.is_draft == True)  # noqa: E712
                        .order_by(
                            desc(JourneyDraft.updated_at),
                            desc(JourneyDraft.draft_id),
                        )
                    ).first()

                    if selected_version_draft is not None:
                        selected_source_flow_json = (
                            selected_version_draft.flow_json or {}
                        )
                        selected_source_execution_payload = (
                            selected_version_draft.execution_payload or {}
                        )
                        selected_draft_id = str(selected_version_draft.draft_id)
                    else:
                        # No edits are pending for this version, so use its
                        # immutable snapshot and committed draft as before.
                        selected_source_flow_json = selected_version.snapshot_json or {}
                        selected_source_execution_payload = (
                            selected_version.execution_payload or {}
                        )
                        selected_draft_id = str(
                            selected_version.draft_id or source_draft.draft_id
                        )
                else:
                    # Legacy journeys without a version retain the old draft
                    # behavior. Versioned journeys never use this fallback.
                    selected_source_flow_json = source_draft.flow_json or {}
                    selected_source_execution_payload = (
                        source_draft.execution_payload or {}
                    )
                    selected_draft_id = str(source_draft.draft_id)

            if not selected_draft_id:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Selected journey version has no draft id",
                )
            latest_execution_payload = selected_source_execution_payload or {}
            ih_phases = (
                latest_execution_payload.get("matches")
                if isinstance(latest_execution_payload, dict)
                else None
            )
            if not isinstance(ih_phases, list) or not ih_phases:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Latest journey draft has no execution payload matches",
                )
            ih_workflow_id = await create_ih_journey(
                phases=ih_phases,
                access_token=credentials.credentials,
            )

        if request.template_type == TemplateType.JOURNEY:
            # TODO: re-enable before merging — bypassed for local dev (single user env)
            # if request.approver_id and str(request.approver_id) == str(user_id):
            #     raise HTTPException(
            #         status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            #         detail="Approver cannot be the same as creator",
            #     )

            template = create_journey_template_for_user(
                # The selected version snapshot is authoritative. ``draft_id``
                # only identifies the source journey for validation/provenance.
                draft_id=selected_draft_id,
                template_name=request.template_name,
                template_description=request.template_description,
                mode=request.mode.value,
                role=[],
                buyer_persona=[],
                industry=[],
                tags=request.tags,
                ticket_type=request.ticket_type,
                tower=request.tower,
                sub_type=request.sub_type,
                tech_cluster=request.tech_cluster,
                compliance=request.compliance,
                environment=request.environment,
                support_tier=request.support_tier,
                criticality=request.criticality,
                geography=request.geography,
                autonomy_gate=request.autonomy_gate,
                template_type=request.template_type.value,
                visibility=request.visibility.value,
                status=request.status.value,
                creator_id=str(user_id),
                creator_name=actor_name,
                approver_id=request.approver_id,
                approver_name=request.approver_name,
                source_journey_version_id=selected_source_version_id,
                source_flow_json=selected_source_flow_json,
                source_execution_payload=selected_source_execution_payload,
            )
        elif request.template_type == TemplateType.PROMPT:
            template = create_prompt_template_for_user(
                template_name=request.template_name,
                template_description=request.template_description,
                mode=request.mode.value,
                role=[],
                buyer_persona=[],
                industry=[],
                template_type=request.template_type.value,
                creator_id=str(user_id),
                creator_name=actor_name,
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Unsupported template_type",
            )

        template_id = template.get("template_id") if isinstance(template, dict) else None
        if template_id is not None:
            emit_audit_event(
                event_type="journey_template.created",
                resource_type="journey_template",
                resource_id=str(template_id),
                tenant_id=tenant_id,
                user_id=str(user_id),
                event_data={
                    "fields_audited": {
                        "template_name": request.template_name,
                        "template_type": request.template_type.value,
                    },
                    "message": f"{actor_name} created a template",
                },
            )

        # For public journey templates with an approver: create a worklist task
        # for the approver and send them a notification.
        worklist_task_id: str | None = None
        if (
            template_id is not None
            and request.template_type == TemplateType.JOURNEY
            and request.visibility.value == "public"
            and request.approver_id
        ):
            _journey_id_for_task = str(template.get("journey_id") or "") if isinstance(template, dict) else ""
            # Template approval is not project work.  Keep the task independent
            # from the source journey's project just like the template copy.
            _project_id_for_task = ""
            _project_name_for_task = request.template_name

            if _journey_id_for_task:
                try:
                    worklist_task = create_template_approval_worklist_task(
                        tenant_id=tenant_id,
                        template_id=str(template_id),
                        template_name=request.template_name,
                        approver_id=str(request.approver_id),
                        journey_id=_journey_id_for_task,
                        project_id=_project_id_for_task,
                        project_name=_project_name_for_task,
                        message=(
                            f"{actor_name} submitted this template for public visibility approval."
                        ),
                    )
                    worklist_task_id = str(worklist_task.task_id)
                except NotFoundError:
                    logger.warning(
                        "Approver user %s not found; skipping worklist task for template %s",
                        request.approver_id,
                        template_id,
                    )
                except Exception:
                    logger.exception(
                        "Failed to create template approval worklist task for template %s",
                        template_id,
                    )

        template_dict = template if isinstance(template, dict) else {}

        # For journey templates: create the journey instance via IH's
        # POST /v1/journeys endpoint (a faithful copy of the authored flow_json),
        # then persist the local rows. Unlike the chat-completion stream, this
        # preserves manually-added sub-activities that have no agent match.
        template_chat_id: str | None = None
        if template_id is not None and request.template_type == TemplateType.JOURNEY:
            if not ih_workflow_id:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="IH did not return a workflow id for the template copy",
                )

            finalized = create_template_journey_from_ih(
                template_id=str(template_id),
                template_name=request.template_name,
                # A template is a reusable, standalone definition.  Do not
                # inherit the source journey's project into its copy or the
                # template chat sessions; otherwise source-project members
                # become available for assignment in the template.
                project_id=None,
                flow_json=template_dict.get("flow_json") or {},
                execution_payload=template_dict.get("execution_payload") or {},
                ih_workflow_id=ih_workflow_id,
                tenant_id=tenant_id,
                user_id=str(user_id),
                access_token=credentials.credentials,
                approver_id=str(request.approver_id) if request.approver_id else None,
                creator_id=str(user_id),
                creator_name=actor_name,
                project_name=_project_name_for_task if worklist_task_id else "",
                worklist_task_id=worklist_task_id,
                source_type=str(template_dict.get("source_type") or "User-created"),
            )
            template_chat_id = str(finalized["chat_id"])

        return {
            "template_id": template_dict.get("template_id"),
            "visibility": request.visibility.value,
            "status": request.status.value,
            **({"worklist_task_id": worklist_task_id} if worklist_task_id else {}),
            **({"chat_id": template_chat_id} if template_chat_id else {}),
        }

    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
        ) from e

    except ValidationError as e:
        _notify_template_submission_failure(
            request=request,
            tenant_id=locals().get("tenant_id"),
            user_id=str(locals().get("user_id") or "") or None,
            access_token=credentials.credentials,
        )
        detail: dict = {"message": e.message}
        if isinstance(e.details, list):
            detail["invalid_activities"] = e.details
        elif isinstance(e.details, dict):
            detail.update(e.details)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=detail,
        ) from e

    except NotFoundError as e:
        _notify_template_submission_failure(
            request=request,
            tenant_id=locals().get("tenant_id"),
            user_id=str(locals().get("user_id") or "") or None,
            access_token=credentials.credentials,
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e.message),
        ) from e

    except DatabaseError as e:
        _notify_template_submission_failure(
            request=request,
            tenant_id=locals().get("tenant_id"),
            user_id=str(locals().get("user_id") or "") or None,
            access_token=credentials.credentials,
        )
        logger.error("Database error saving journey template: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e

    except HTTPException:
        _notify_template_submission_failure(
            request=request,
            tenant_id=locals().get("tenant_id"),
            user_id=str(locals().get("user_id") or "") or None,
            access_token=credentials.credentials,
        )
        raise

    except Exception as e:
        _notify_template_submission_failure(
            request=request,
            tenant_id=locals().get("tenant_id"),
            user_id=str(locals().get("user_id") or "") or None,
            access_token=credentials.credentials,
        )
        logger.error("Unexpected error saving journey template: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save journey template",
        ) from e

# @router.post("/template/seed/prompts", response_model=PromptTemplateSeedResponse)
# async def api_seed_prompt_templates(
#     file: UploadFile = File(...),
#     dry_run: bool | None = Form(default=True),
#     credentials: HTTPAuthorizationCredentials = Depends(security),
# ):
#     """Seed prompt templates from an uploaded JSON file into journey_template."""
#     try:
#         tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
#         resolved_dry_run = bool(dry_run) if dry_run is not None else True

#         filename = (file.filename or "").strip()
#         if not filename.lower().endswith(".json"):
#             raise HTTPException(
#                 status_code=status.HTTP_400_BAD_REQUEST,
#                 detail="Uploaded file must be a .json file",
#             )

#         raw_content = await file.read()
#         if not raw_content:
#             raise HTTPException(
#                 status_code=status.HTTP_400_BAD_REQUEST,
#                 detail="Uploaded file is empty",
#             )

#         try:
#             json_content = raw_content.decode("utf-8")
#         except UnicodeDecodeError as e:
#             raise HTTPException(
#                 status_code=status.HTTP_400_BAD_REQUEST,
#                 detail="Uploaded JSON file must be UTF-8 encoded",
#             ) from e

#         result = seed_prompt_templates_from_json_content(
#             json_content=json_content,
#             source_name=filename or "uploaded_prompt_templates.json",
#             dry_run=resolved_dry_run,
#         )

#         emit_audit_event(
#             event_type="journey_template.seeded",
#             resource_type="journey_template",
#             resource_id="prompt-template-seed",
#             tenant_id=tenant_id,
#             user_id=str(user_id),
#             event_data={
#                 "fields_audited": {
#                     "source_path": result.get("source_path"),
#                     "total": result.get("total"),
#                     "inserted": result.get("inserted"),
#                     "skipped": result.get("skipped"),
#                     "skipped_objects": result.get("skipped_objects"),
#                     "dry_run": result.get("dry_run"),
#                 },
#                 "message": f"{actor_name} seeded prompt templates",
#             },
#         )

#         return PromptTemplateSeedResponse.model_validate(result)

#     except HTTPException:
#         raise

#     except ValueError as e:
#         logger.warning("Token validation failed: %s", e)
#         raise HTTPException(
#             status_code=status.HTTP_401_UNAUTHORIZED,
#             detail=str(e),
#         ) from e

#     except NotFoundError as e:
#         raise HTTPException(
#             status_code=status.HTTP_404_NOT_FOUND,
#             detail=str(e.message),
#         ) from e

#     except DatabaseError as e:
#         logger.error("Database error seeding prompt templates: %s", e.details, exc_info=True)
#         raise HTTPException(
#             status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
#             detail=str(e.message),
#         ) from e

#     except Exception as e:
#         logger.error("Unexpected error seeding prompt templates: %s", e, exc_info=True)
#         raise HTTPException(
#             status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
#             detail="Failed to seed prompt templates",
#         ) from e


@router.post("/template/static-prompts/seed", response_model=StaticPromptSeedResponse)
async def api_seed_static_prompts(
    file: UploadFile = File(...),
    dry_run: bool | None = Form(default=True),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Bulk seed static multilingual prompt library records from an uploaded JSON file (insert-only, skips existing prompt_key+language)."""
    try:
        # tenant_id, user_id = require_any_role(credentials, {"admin"})
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)

        resolved_dry_run = bool(dry_run) if dry_run is not None else True

        filename = (file.filename or "").strip()
        if not filename.lower().endswith(".json"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file must be a .json file",
            )

        raw_content = await file.read()
        if not raw_content:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty",
            )

        try:
            json_content = raw_content.decode("utf-8")
        except UnicodeDecodeError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded JSON file must be UTF-8 encoded",
            ) from e

        try:
            records = json.loads(json_content)
        except json.JSONDecodeError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid JSON: {e}",
            ) from e

        if not isinstance(records, list):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="JSON file must contain a top-level array of prompt records",
            )

        result = seed_static_prompts(records=records, dry_run=resolved_dry_run)

        emit_audit_event(
            event_type="static_prompt_template.seeded",
            resource_type="static_prompt_template",
            resource_id="static-prompt-seed",
            tenant_id=tenant_id,
            user_id=str(user_id),
            event_data={
                "fields_audited": {
                    "source_file": filename,
                    "total": result.get("total"),
                    "inserted": result.get("inserted"),
                    "skipped": result.get("skipped"),
                    "dry_run": result.get("dry_run"),
                },
                "message": f"{actor_name} seeded prompt templates",
            },
        )

        return StaticPromptSeedResponse.model_validate(result)

    except HTTPException:
        raise
    except DatabaseError as e:
        logger.error("Database error seeding static prompt templates: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e
    except Exception as e:
        logger.error("Unexpected error seeding static prompt templates: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to seed static prompt templates",
        ) from e


@router.get("/template/static-prompts")
async def api_get_static_prompts(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    mode: str | None = Query(default=None),
    role: list[str] | None = Query(default=None),
    industry: list[str] | None = Query(default=None),
    buyer_persona_group: list[str] | None = Query(default=None),
    cxo_level: list[str] | None = Query(default=None),
    vp_level: list[str] | None = Query(default=None),
    search: str | None = Query(default=None, max_length=500),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Retrieve paginated, filtered static multilingual prompt library records."""
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)

        resolved_language: str = "en"
        if accept_language:
            candidate = accept_language.split(",")[0].strip().split("-")[0].lower()
            if candidate in SUPPORTED_PROMPT_LANGUAGES:
                resolved_language = candidate

        result = get_static_prompts(
            page=page,
            page_size=page_size,
            language=resolved_language,
            mode=mode,
            role=role,
            industry=industry,
            buyer_persona_group=buyer_persona_group,
            cxo_level=cxo_level,
            vp_level=vp_level,
            search=search,
        )
        return result

    except HTTPException:
        raise
    except ValueError as e:
        logger.warning("Token validation failed: %s", e)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except DatabaseError as e:
        logger.error("Database error retrieving static prompt templates: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e
    except Exception as e:
        logger.error("Unexpected error retrieving static prompt templates: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve static prompt templates",
        ) from e

@template_router.post("/draft")
async def api_draft_for_journey_template(
    request: JourneyTemplateDraftRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> StreamingResponse:
    """Create a new journey draft from existing template."""
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)

        template = get_journey_template_details(template_id=str(request.template_id))
        if not template:
            raise NotFoundError(
                message=f"Journey template {request.template_id} not found",
                resource="journey_template",
            )

        # Validate if chat session exists and belongs to the user before proceeding with journey creation
        chat_session = get_chat_session_by_id(str(request.chat_id), tenant_id, user_id)
        if not chat_session:
            raise NotFoundError(
                message=f"Chat session {request.chat_id} not found",
                resource="chat_session",
            )

        # TODO: Call POST /v1/journeys API and create local journey draft.
        # journey_id_from_ih = await call_create_journey_api_with_template(
        #     template=template,
        #     access_token=credentials.credentials,
        # )   
        # journey_id_from_ih = "j-c266ade2bec6" 
        # logger.info("api_draft_for_journey_template: journey_id_from_ih=%s", journey_id_from_ih)

        # if not journey_id_from_ih:
        #     raise HTTPException(
        #         status_code=status.HTTP_502_BAD_GATEWAY,
        #         detail="Failed to create journey from IH",
        #     )
        
        # If Journey creation in IH is successful, we have to create a payload as message and send it to stream_log_chat_completion
        # message = f"<!-- workflow_id: `{journey_id_from_ih}` -->\n {template.get('execution_payload', {})}"
        message = f"{template.get('execution_payload', {})}"
        logger.info("Streaming journey template execution with message: %s", message)
        
        stream = stream_and_log_chat_completion(
            message=message,
            access_token=credentials.credentials,
            chat_id=request.chat_id,
            project_id=None,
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
    except Exception as e:
        logger.error("Unexpected error creating draft from template: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create journey draft from template",
        ) from e


@template_router.post("/{template_id}/publish-for-review", response_model=dict)
async def api_publish_template_for_review(
    template_id: UUID,
    request: TemplatePublishForReviewRequest | None = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Re-publish a template for admin review after a previous approval or rejection (PV-04/PV-05).

    Allowed when: visibility=public, status is 'published' or 'rejected',
    no review already in flight (pending_journey_version_id is null).
    """
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        result = publish_template_for_review(
            template_id=str(template_id),
            caller_id=str(user_id),
            tenant_id=tenant_id,
            approver_id=request.approver_id if request else None,
            approver_name=request.approver_name if request else None,
            access_token=credentials.credentials if credentials else None,
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except ValidationError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=e.message) from e
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=e.message) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=e.message) from e


@template_router.post("/{template_id}/cancel-review", response_model=dict)
async def api_cancel_template_review(
    template_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Cancel an in-flight creator review request (PV-07).

    Supported transitions are ``pending_removal → published`` and any rejected
    template's re-submission ``pending_approval → rejected``.
    """
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        result = cancel_template_review(
            template_id=str(template_id),
            caller_id=str(user_id),
            tenant_id=tenant_id,
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except ValidationError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=e.message) from e
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=e.message) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=e.message) from e


@template_router.post("/{template_id}/discard", status_code=status.HTTP_204_NO_CONTENT)
async def api_discard_template(
    template_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Discard a pending_approval template — cancels the review and deletes the template row.

    Only the template creator can call this. Only allowed when status == 'pending_approval'.
    """
    try:
        tenant_id, user_id, _ = extract_tenant_user_and_info(credentials)
        discard_template(
            template_id=str(template_id),
            caller_id=str(user_id),
            tenant_id=tenant_id,
        )
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except ValidationError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=e.message) from e
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=e.message) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=e.message) from e


@template_router.post("/{template_id}/approve", response_model=dict)
async def api_approve_template(
    template_id: UUID,
    request: TemplateApproveRequest | None = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Approve a pending template submission (AR-08).

    Promotes pending_journey_version_id → approved_journey_version_id,
    sets status = 'published', closes the worklist task, and notifies the creator.
    Optional body: ``{ "comment": "..." }`` — stored as approver_comments.
    Only the assigned approver can call this.
    """
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        result = approve_template(
            template_id=str(template_id),
            approver_id=str(user_id),
            approver_name=actor_name,
            tenant_id=tenant_id,
            comment=request.comment if request else None,
            access_token=credentials.credentials if credentials else None,
        )
        emit_audit_event(
            event_type="journey_template.approved",
            resource_type="journey_template",
            resource_id=str(template_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            event_data={
                "message": f"{actor_name} approved template",
                "fields_audited": {
                    "action": "approve",
                    "previous_status": "pending_approval",
                    "new_status": "published",
                    "comment": request.comment if request else None,
                },
            },
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except ValidationError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=e.message) from e
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=e.message) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=e.message) from e


@template_router.post("/{template_id}/deny", response_model=dict)
async def api_deny_template(
    template_id: UUID,
    request: TemplateDenyRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Deny a pending template submission (AR-09).

    Clears pending_journey_version_id, sets status = 'rejected', stores the
    admin's comment, and notifies the creator.
    Only the assigned approver can call this.
    """
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        result = deny_template(
            template_id=str(template_id),
            approver_id=str(user_id),
            approver_name=actor_name,
            comment=request.comment,
            tenant_id=tenant_id,
            access_token=credentials.credentials if credentials else None,
        )
        emit_audit_event(
            event_type="journey_template.rejected",
            resource_type="journey_template",
            resource_id=str(template_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            event_data={
                "message": f"{actor_name} rejected template",
                "fields_audited": {"comment": request.comment},
            },
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except ValidationError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=e.message) from e
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=e.message) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=e.message) from e


@template_router.post("/{template_id}/request-removal", response_model=dict)
async def api_request_removal(
    template_id: UUID,
    request: TemplateRequestRemovalRequest | None = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Creator requests removal of a published template (published → pending_removal).

    Only the template creator can call this.
    Optional body: ``{ "comment": "..." }`` — stored as creator_comments.
    """
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)
        logger.info(
            "request-removal: template=%s request=%s comment=%r",
            template_id,
            request,
            request.comment if request else None,
        )
        result = request_removal(
            template_id=str(template_id),
            caller_id=str(user_id),
            caller_name=actor_name,
            tenant_id=tenant_id,
            comment=request.comment if request else None,
            access_token=credentials.credentials if credentials else None,
        )
        emit_audit_event(
            event_type="journey_template.removal_requested",
            resource_type="journey_template",
            resource_id=str(template_id),
            tenant_id=tenant_id,
            user_id=str(user_id),
            event_data={"message": "Creator requested template removal"},
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except ValidationError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=e.message) from e
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=e.message) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=e.message) from e


@template_router.get("/{template_id}", response_model=dict)
async def api_get_template_details(
    template_id: UUID,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Return full template details including chat session type for the calling user (AR-12).

    Response includes all fields needed to render the template view screen:
    template metadata, status, flow_json, approver info, and chat session type.
    """
    try:
        tenant_id, user_id, _ = extract_tenant_user_and_info(credentials)

        from app.db.models import (
            Journey,
            JourneyTemplate as JourneyTemplateModel,
            JourneyVersion,
        )
        from sqlmodel import Session, select as sql_select
        from app.db.engine import engine

        with Session(engine) as _s:
            tmpl = _s.exec(
                sql_select(JourneyTemplateModel).where(
                    JourneyTemplateModel.template_id == template_id,
                    JourneyTemplateModel.is_archived == False,
                )
            ).first()

            has_unsubmitted_changes = (
                has_unsubmitted_template_journey_changes(_s, tmpl)
                if tmpl is not None
                else False
            )
            source_journey = (
                _s.get(Journey, tmpl.source_journey_id)
                if tmpl is not None and tmpl.source_journey_id is not None
                else None
            )
            approved_flow_json = None
            if tmpl is not None and tmpl.approved_journey_version_id is not None:
                approved_version = _s.get(
                    JourneyVersion, tmpl.approved_journey_version_id
                )
                if isinstance(getattr(approved_version, "snapshot_json", None), dict):
                    approved_flow_json = approved_version.snapshot_json

            # A pending review must be rendered from the immutable version that
            # was submitted for approval, not from the backing journey's latest
            # editable draft. The latter may already contain unsubmitted edits.
            pending_flow_json = None
            if tmpl is not None and tmpl.pending_journey_version_id is not None:
                pending_version = _s.get(
                    JourneyVersion, tmpl.pending_journey_version_id
                )
                if isinstance(getattr(pending_version, "snapshot_json", None), dict):
                    pending_flow_json = pending_version.snapshot_json

        if not tmpl:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Template not found",
            )

        journey_id = tmpl.new_journey_id
        # Older templates may hold business-context values inside the structured
        # ``tags`` JSON rather than in the dedicated columns.
        legacy_tags = tmpl.tags if isinstance(tmpl.tags, dict) else {}

        def _context_values(field: str) -> list:
            value = getattr(tmpl, field, None) or legacy_tags.get(field) or []
            return value if isinstance(value, list) else []

        base = {
            "template_id": str(template_id),
            "template_name": tmpl.template_name,
            "template_description": tmpl.template_description,
            "template_status": tmpl.status,
            "visibility": tmpl.visibility,
            "template_type": tmpl.template_type,
            "mode": tmpl.mode,
            "role": tmpl.role or [],
            "buyer_persona": tmpl.buyer_persona or [],
            "industry": tmpl.industry or [],
            "tags": tmpl.tags if isinstance(tmpl.tags, list) else [],
            "ticket_type": _context_values("ticket_type"),
            "tower": _context_values("tower"),
            "sub_type": _context_values("sub_type"),
            "tech_cluster": _context_values("tech_cluster"),
            "compliance": _context_values("compliance"),
            "environment": _context_values("environment"),
            "support_tier": _context_values("support_tier"),
            "criticality": _context_values("criticality"),
            "geography": _context_values("geography"),
            "autonomy_gate": _context_values("autonomy_gate"),
            "creator_id": str(tmpl.creator_id) if tmpl.creator_id else None,
            "creator_name": tmpl.creator_name,
            "approver_id": str(tmpl.approver_id) if tmpl.approver_id else None,
            "approver_name": tmpl.approver_name,
            "approver_comments": tmpl.approver_comments,
            "source_journey_id": str(tmpl.source_journey_id) if tmpl.source_journey_id else None,
            "source_type": (source_journey.source_type if source_journey else None)
            or "User-created",
            "pending_journey_version_id": str(tmpl.pending_journey_version_id) if tmpl.pending_journey_version_id else None,
            "approved_journey_version_id": str(tmpl.approved_journey_version_id) if tmpl.approved_journey_version_id else None,
            # Library viewers must render the approved snapshot, not the backing
            # journey's working draft copied into ``flow_json`` during re-publish.
            "approved_flow_json": approved_flow_json,
            # Worklist reviewers render this submitted snapshot while a review
            # is pending, preserving the exact content they are approving.
            "pending_flow_json": pending_flow_json,
            "flow_json": tmpl.flow_json or {"steps": []},
            "execution_payload": tmpl.execution_payload or {},
            "has_unsubmitted_journey_changes": has_unsubmitted_changes,
            "created_at": tmpl.created_at.isoformat() if tmpl.created_at else None,
        }

        if not journey_id:
            return {**base, "type": None, "journey_id": None, "chat_id": None}

        requester_user_id = str(user_id)
        creator_user_id = str(tmpl.creator_id) if tmpl.creator_id else None
        approver_user_id = str(tmpl.approver_id) if tmpl.approver_id else None

        if requester_user_id not in {creator_user_id, approver_user_id}:
            session_type, chat_id = None, None
        else:
            try:
                session_type, chat_id = get_chat_session_type_for_journey(
                    journey_id=str(journey_id),
                    user_id=requester_user_id,
                    tenant_id=tenant_id,
                )
            except Exception:
                session_type, chat_id = None, None

        return {**base, "type": session_type, "journey_id": str(journey_id), "chat_id": chat_id}

    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=e.message) from e
    except Exception as e:
        logger.error("Unexpected error in api_get_template_chat_session_type: %s", e, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


@template_router.delete("/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_journey_template(template_id: UUID, credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)

        delete_template(template_id=str(template_id))

        return Response(status_code=status.HTTP_204_NO_CONTENT)
    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e.message),
        ) from e
    except DatabaseError as e:
        logger.error("Database error deleting journey template: %s", e.details, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e.message),
        ) from e
    except Exception as e:
        logger.error("Unexpected error deleting journey template: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete journey template",
        ) from e

async def call_create_journey_api_with_template(
    template: dict,
    access_token: str,
) -> str:
    """Helper to call the create journey API with template data.
    
    Args:
        template: Template dict containing execution_payload
        access_token: Access token for authentication
        
    Returns:
        journey_id from the Journey Handler API
        
    Raises:
        HTTPException: If API call fails or no journey_id returned
    """
    try:
        # --- TOKEN EXCHANGE FOR IH ---
        ih_access_token = None
        
        if access_token:
            ih_access_token = await exchange_token_for_access(access_token,audience=settings.ih_audience)
        if not ih_access_token:
            logger.warning("Could not obtain IH access token via token exchange; proceeding without Authorization header.")

        headers = {
            "accept": "application/json",
            "tenant-id": settings.ih_tenant_id,
            "Content-Type": "application/json",
        }
        if ih_access_token:
            headers["Authorization"] = f"Bearer {ih_access_token}"

        # Build Payload
        payload = {
            **template.get("execution_payload", {}),
        }

        base_url = settings.ih_url.rstrip("/")
        url = f"{base_url}/v1/journeys"

        journey_id_from_ih = None
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                logger.debug("Calling create journey API at %s", url)
                response = await client.post(
                    url,
                    json=payload,
                    headers=headers,
                )
                response.raise_for_status()
                
                response_data = response.json() if response.content else {}
                logger.info("Received response from Journey Handler API: %s", response_data)
                journey_id_from_ih = response_data.get("journey_id") if isinstance(response_data, dict) else None
                
                if not journey_id_from_ih:
                    logger.error("Journey Handler API response missing journey_id: %s", response_data)
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail="Journey Handler API did not return journey_id",
                    )
        except httpx.TimeoutException as e:
            logger.error("Timeout calling Journey Handler API: %s", e, exc_info=True)
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail="Journey Handler API request timeout",
            ) from e
        except httpx.HTTPError as e:
            logger.error("HTTP error calling Journey Handler API: %s", e, exc_info=True)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to communicate with Journey Handler API",
            ) from e
        return str(journey_id_from_ih)

    except Exception as e:
        logger.error("Error calling create journey API with template: %s", e, exc_info=True)
        raise

@router.post("/execute/step")
async def api_execute_journey_step(
    request: JourneyStepExecutionRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> StreamingResponse:
    """Execute a specific step within a journey."""
    try:
        tenant_id, user_id, actor_name = extract_tenant_user_and_info(credentials)

        # Normalize and validate step identifiers early to fail fast on bad input.
        normalized_steps = [
            str(step_id).strip()
            for step_id in request.steps
            if str(step_id).strip()
        ]
        
        # Preserve order while removing duplicates.
        steps_to_execute = list(dict.fromkeys(normalized_steps))

        # Validate if chat session exists and belongs to the user before proceeding with step execution
        chat_session = get_chat_session_by_id(str(request.chat_id), tenant_id, user_id)
        if not chat_session:
            raise NotFoundError(
                message=f"Chat session {request.chat_id} not found",
                resource="chat_session",
            )

        # Validate if Journey exists
        workflow_id, flow_json = get_workflowid_for_journey(
            journey_id=str(request.journey_id),
            tenant_id=tenant_id,
            user_id=user_id,
        )
        if not workflow_id or not isinstance(flow_json, dict) or not flow_json:
            raise NotFoundError(
                message=f"Journey {request.journey_id} does not have an associated workflow or flow JSON in Journey Handler",
                resource="journey_draft",
            )
            
        valid_step_ids = {
            str(s.get("step_id")) for s in flow_json.get("steps", [])
            if isinstance(s, dict) and s.get("step_id")
        }
        invalid_steps = [step for step in steps_to_execute if step not in valid_step_ids]
        if invalid_steps:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Invalid step(s) provided: {', '.join(invalid_steps)}",
            )

        steps_by_step_id: dict[str, dict] = {}
        steps_by_uuid: dict[str, dict] = {}
        for step in flow_json.get("steps", []):
            if isinstance(step, dict):
                if step.get("step_id"):
                    steps_by_step_id[str(step["step_id"])] = step
                if step.get("id"):
                    steps_by_uuid[str(step["id"])] = step

        for step_id in steps_to_execute:
            step_def = steps_by_step_id.get(step_id)
            if not step_def:
                continue
            depends_on = step_def.get("dependsOn", [])
            if not depends_on or not isinstance(depends_on, list):
                continue
            pending_deps = [
                dep_uuid
                for dep_uuid in depends_on
                if isinstance(dep_uuid, str)
                and dep_uuid in steps_by_uuid
                and steps_by_uuid[dep_uuid].get("status") == "pending"
            ]
            if pending_deps:
                dep_names = [
                    steps_by_uuid[d].get("step_id") or steps_by_uuid[d].get("title") or d
                    for d in pending_deps
                ]
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=(
                        f"Step '{step_def.get('step_id') or step_id}' depends on pending step(s): "
                        f"{', '.join(dep_names)}. Execute them first."
                    ),
                )

        logger.info(
            "Streaming journey step execution (journey=%s, workflow_id=%s, step_count=%d)",
            request.journey_id,
            workflow_id,
            len(steps_to_execute),
        )

        stream = stream_execute_steps(
            access_token=credentials.credentials,
            journey_id=workflow_id,
            steps=steps_to_execute,
            chat_id=request.chat_id,
            canvas_journey_id=request.journey_id,
            tenant_id=tenant_id,
            user_id=user_id,
            model=request.model,
        )

        return StreamingResponse(
            stream,
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
            },
        )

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
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error executing journey step: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to execute journey step",
        ) from e


async def stream_execute_steps(
    access_token: str,
    journey_id: str,
    steps: list[str],
    chat_id: UUID,
    canvas_journey_id: UUID,
    tenant_id: str,
    user_id: str,
    model: str | None = None,
) -> AsyncGenerator[str, None]:
    """Stream step execution events from IH, parse each SSE line, persist
    step/journey status, and yield SSE events to the frontend.

    Mirrors the streaming pattern used by ``stream_and_log_chat_completion``.
    """
    _stream_start_time = time.monotonic()
    _stream_state: dict = {
        "stream_started": False,
        "stream_ended": False,
        "journey_building_journey_id": str(canvas_journey_id),
    }
    _stream_context: dict = {
        "chat_id": chat_id,
        "tenant_id": tenant_id,
        "user_id": user_id,
        "update_journey_execution_status": update_journey_execution_status,
        "update_journey_step_status": update_journey_step_status,
        "execution_source": "canvas",
    }

    # --- TOKEN EXCHANGE FOR IH ---
    ih_access_token = None
    if access_token:
        ih_access_token = await exchange_token_for_access(access_token, audience=settings.ih_audience)
    if not ih_access_token:
        logger.warning("Could not obtain IH access token via token exchange; proceeding without Authorization header.")

    headers = {
        "accept": "text/event-stream",
        "tenant-id": settings.ih_tenant_id,
        "Content-Type": "application/json",
    }
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"

    # --- Fetch presigned URLs from all documents associated with this chat ---
    # Both calls use synchronous DB sessions; run them in a thread pool so the
    # event loop is not blocked while waiting on I/O.
    loop = asyncio.get_event_loop()
    presigned_urls: list[str] = []
    try:
        documents = await loop.run_in_executor(
            None, functools.partial(ArtifactService.get_documents_for_chat, chat_id)
        )
        for doc in documents:
            presigned_urls.extend(doc.get("presigned_urls") or [])
    except Exception:
        logger.debug("Failed to fetch presigned_urls for chat_id=%s", chat_id)

    try:
        project_context_urls = await loop.run_in_executor(
            None,
            functools.partial(ArtifactService.get_project_context_presigned_urls_for_chat, chat_id),
        )
        presigned_urls.extend(project_context_urls)
    except Exception:
        logger.debug("Failed to fetch project_context presigned_urls for chat_id=%s", chat_id)

    # Preserve order while removing duplicates to keep payload size bounded.
    presigned_urls = list(dict.fromkeys(presigned_urls))

    # --- Fetch latest conversation summary string ---
    conversation_summary_str = ""
    try:
        summary_row = await loop.run_in_executor(
            None,
            functools.partial(get_latest_summary_message, str(chat_id), tenant_id, user_id),
        )
        if summary_row:
            conversation_summary_str = summary_row.get("content") or ""
    except Exception:
        logger.debug("Failed to fetch conversation_summary for chat_id=%s", chat_id)

    payload: dict = {}
    if steps:
        payload["step_ids"] = steps
    if presigned_urls:
        payload["presigned_urls"] = presigned_urls
    if conversation_summary_str:
        payload["conversation_summary"] = conversation_summary_str
    if model:
        payload["model"] = model

    base_url = settings.ih_url.rstrip("/")
    url = f"{base_url}/v1/journeys/{journey_id}/execute/stream"
    timeout = httpx.Timeout(connect=10.0, read=1800.0, write=30.0, pool=30.0)

    # Emit stream_start so the frontend knows streaming began
    try:
        yield "data: " + json.dumps({"type": "stream_start"}) + "\n\n"
        _stream_state["stream_started"] = True
    except Exception:
        logger.debug("Failed to yield initial stream_start event")

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            async with client.stream(
                "POST", url, json=payload, headers=headers,
            ) as response:
                # Handle non-2xx before the stream body is consumed
                if response.status_code >= 400:
                    await response.aread()
                    error_text = (response.text or "").strip()
                    if len(error_text) > 500:
                        error_text = error_text[:500]
                    logger.error(
                        "IH execute steps API failed with status %s: %s",
                        response.status_code,
                        error_text,
                    )
                    # Extract human-readable message from IH error JSON.
                    error_message = f"IH execute steps API returned {response.status_code}"
                    try:
                        error_data = json.loads(error_text)
                        ih_msg = (
                            error_data.get("error", {}).get("message", "")
                            if isinstance(error_data, dict)
                            else ""
                        )
                        if ih_msg:
                            error_message = ih_msg
                    except Exception:
                        pass
                    yield "data: " + json.dumps({
                        "type": "error",
                        "metadata": {
                            "event": "execute_steps_error",
                            "message": error_message,
                            "status_code": response.status_code,
                        },
                    }) + "\n\n"
                    return

                # Route IH events through handle_stream_event for step/journey lifecycle persistence.
                async for ev in process_ih_sse_lines(response.aiter_lines(), _stream_state, _stream_context):
                    yield ev

    except httpx.TimeoutException as e:
        logger.error("Timeout calling IH execute steps API: %s", e, exc_info=True)
        yield "data: " + json.dumps({
            "type": "error",
            "metadata": {
                "event": "execute_steps_error",
                "message": "IH execute steps API request timed out",
                "status_code": 504,
            },
        }) + "\n\n"
    except httpx.RequestError as e:
        logger.error("HTTP error calling IH execute steps API: %s", e, exc_info=True)
        yield "data: " + json.dumps({
            "type": "error",
            "metadata": {
                "event": "execute_steps_error",
                "message": "Failed to communicate with IH execute steps API",
                "status_code": 502,
            },
        }) + "\n\n"
    except Exception as e:
        logger.error("Unexpected error in stream_execute_steps: %s", e, exc_info=True)
        yield "data: " + json.dumps({
            "type": "error",
            "metadata": {
                "event": "execute_steps_error",
                "message": "Failed to execute steps in Journey Handler",
                "status_code": 500,
            },
        }) + "\n\n"
    finally:
        # Always emit stream_end + [DONE] so the frontend terminates cleanly
        try:
            if not _stream_state.get("stream_ended"):
                _total_ms = int((time.monotonic() - _stream_start_time) * 1000)
                yield "data: " + json.dumps({"type": "stream_end", "time_taken_ms": _total_ms}) + "\n\n"
                yield "data: [DONE]\n\n"
                _stream_state["stream_ended"] = True
        except Exception:
            logger.debug("Failed to yield final stream_end/[DONE]")


@router.get("/{journey_id}/ih-status", response_model=IHJourneyStatusResponse)
async def api_get_ih_journey_status(
    journey_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> IHJourneyStatusResponse:
    """Proxy the IH journey execution status for a Canvas journey."""
    try:
        tenant_id, user_id, _actor = extract_tenant_user_and_info(credentials)

        workflow_id, _flow_json = get_workflowid_for_journey(
            journey_id=journey_id,
            tenant_id=tenant_id,
            user_id=user_id,
        )

        ih_access_token = await exchange_token_for_access(
            credentials.credentials, audience=settings.ih_audience
        )

        data = await get_ih_journey_status(
            workflow_id=workflow_id,
            ih_access_token=ih_access_token,
            tenant_id=settings.ih_tenant_id,
        )

        return IHJourneyStatusResponse(**data)

    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error fetching IH journey status: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch IH journey status",
        ) from e


async def stream_reconnect_with_lifecycle(
    workflow_id: str,
    canvas_journey_id: str,
    access_token: str | None,
    tenant_id: str,
    user_id: str,
    reconnect_mode: str,
) -> AsyncGenerator[str, None]:
    """Proxy an IH reconnect stream through the same handle_stream_event pipeline
    used by stream_execute_steps so step/journey status is persisted on reconnect.
    """
    _stream_start_time = time.monotonic()
    _stream_state: dict = {
        "stream_started": False,
        "stream_ended": False,
        "journey_building_journey_id": canvas_journey_id,
    }

    # Resolve chat_id from the JourneyChatSession link so we can build the context.
    chat_id: UUID | None = None
    try:
        journey_uuid = UUID(canvas_journey_id)
        with Session(engine) as db_session:
            link = db_session.exec(
                select(JourneyChatSession)
                .where(JourneyChatSession.journey_id == journey_uuid)
                .where(JourneyChatSession.user_id == user_id)
                .where(JourneyChatSession.tenant_id == tenant_id)
            ).first()
            if link:
                chat_id = link.chat_id
    except Exception:
        logger.warning(
            "Could not resolve chat_id for reconnect stream journey=%s; lifecycle events will be skipped",
            canvas_journey_id,
            exc_info=True,
        )

    execution_source = "chatpanel" if reconnect_mode == "chat" else "canvas"

    _stream_context: dict = {
        "chat_id": chat_id,
        "tenant_id": tenant_id,
        "user_id": user_id,
        "update_journey_execution_status": update_journey_execution_status,
        "update_journey_step_status": update_journey_step_status,
        "execution_source": execution_source,
        # Log conversation messages idempotently — returns the existing message_id
        # when the step's visualization already carries one, so no duplicate chat
        # history entries are created across reconnects.
        "log_conversation_message": functools.partial(reconnect_log_if_missing, canvas_journey_id),
        # Persist step outputs identical to the execute path, but only when no
        # visualization exists yet (prevents duplicate visualization rows).
        "save_visualization_for_step": functools.partial(reconnect_save_viz_if_missing, canvas_journey_id),
        # Deferred post-journey content (e.g. the Generate PPT button) is logged
        # via reconnect_log_if_missing (idempotent) so it is persisted even when
        # the original execute stream was interrupted before journey_run_completed.
    }

    # --- TOKEN EXCHANGE FOR IH ---
    try:
        ih_access_token = await exchange_token_for_access(access_token, audience=settings.ih_audience) if access_token else None
    except Exception as exc:
        logger.error("Token exchange failed for reconnect stream journey=%s: %s", canvas_journey_id, exc, exc_info=True)
        yield "data: " + json.dumps({"type": "error", "metadata": {"event": "journey_reconnect_error", "message": "Token exchange failed", "status_code": 401}}) + "\n\n"
        return

    endpoint_path = (
        f"/v1/chat/journeys/{workflow_id}/reconnect/stream"
        if reconnect_mode == "chat"
        else f"/v1/journeys/{workflow_id}/stream"
    )
    url = f"{settings.ih_url.rstrip('/')}{endpoint_path}"
    error_event = "chat_journey_reconnect_error" if reconnect_mode == "chat" else "journey_reconnect_error"

    headers: dict[str, str] = {
        "accept": "text/event-stream",
        "tenant-id": settings.ih_tenant_id,
        "Content-Type": "application/json",
    }
    if ih_access_token:
        headers["Authorization"] = f"Bearer {ih_access_token}"

    logger.info("Opening IH reconnect stream (with lifecycle) journey=%s mode=%s url=%s", canvas_journey_id, reconnect_mode, endpoint_path)
    _stream_context["ih_url"] = url

    try:
        yield "data: " + json.dumps({"type": "stream_start"}) + "\n\n"
        _stream_state["stream_started"] = True
    except Exception:
        logger.debug("Failed to yield stream_start for reconnect")

    # Emit a logger event so the frontend (and logs) can confirm which IH endpoint
    # path this reconnect stream was routed to. The full ih_url (host + path) is
    # intentionally omitted to avoid leaking internal infrastructure addresses to
    # the browser; endpoint_path carries sufficient routing context.
    try:
        yield "data: " + json.dumps({
            "type": "logger",
            "metadata": {
                "event": "reconnect_routed",
                "endpoint_path": endpoint_path,
                "reconnect_mode": reconnect_mode,
                "workflow_id": workflow_id,
            },
        }) + "\n\n"
    except Exception:
        logger.debug("Failed to yield reconnect_routed logger event")

    try:
        timeout = httpx.Timeout(connect=10.0, read=None, write=30.0, pool=30.0)
        async with httpx.AsyncClient(timeout=timeout) as client:
            async with client.stream("GET", url, headers=headers) as response:
                if response.status_code >= 400:
                    await response.aread()
                    error_text = (response.text or "").strip()
                    if len(error_text) > 500:
                        error_text = error_text[:500]
                    logger.error(
                        "IH reconnect stream failed journey=%s mode=%s status=%s body=%s",
                        canvas_journey_id, reconnect_mode, response.status_code, error_text,
                    )
                    # Extract human-readable message from IH error JSON (same as execute steps).
                    error_message = f"IH reconnect stream returned {response.status_code}"
                    try:
                        error_data = json.loads(error_text)
                        ih_msg = (
                            error_data.get("error", {}).get("message", "")
                            if isinstance(error_data, dict)
                            else ""
                        )
                        if ih_msg:
                            error_message = ih_msg
                    except Exception:
                        pass
                    yield "data: " + json.dumps({
                        "type": "error",
                        "metadata": {
                            "event": error_event,
                            "message": error_message,
                            "status_code": response.status_code,
                        },
                    }) + "\n\n"
                    return

                # Route IH events through handle_stream_event for step/journey lifecycle persistence.
                async for ev in process_ih_sse_lines(response.aiter_lines(), _stream_state, _stream_context):
                    yield ev

    except httpx.TimeoutException as e:
        logger.error("Timeout on IH reconnect stream journey=%s: %s", canvas_journey_id, e, exc_info=True)
        yield "data: " + json.dumps({"type": "error", "metadata": {"event": error_event, "message": "IH reconnect stream timed out", "status_code": 504}}) + "\n\n"
    except httpx.RequestError as e:
        logger.error("HTTP error on IH reconnect stream journey=%s: %s", canvas_journey_id, e, exc_info=True)
        yield "data: " + json.dumps({"type": "error", "metadata": {"event": error_event, "message": "Failed to communicate with IH reconnect stream", "status_code": 502}}) + "\n\n"
    except Exception as e:
        logger.error("Unexpected error on IH reconnect stream journey=%s: %s", canvas_journey_id, e, exc_info=True)
        yield "data: " + json.dumps({"type": "error", "metadata": {"event": error_event, "message": "Reconnect stream failed", "status_code": 500}}) + "\n\n"
    finally:
        try:
            if not _stream_state.get("stream_ended"):
                _total_ms = int((time.monotonic() - _stream_start_time) * 1000)
                yield "data: " + json.dumps({"type": "stream_end", "time_taken_ms": _total_ms}) + "\n\n"
                yield "data: [DONE]\n\n"
                _stream_state["stream_ended"] = True
        except Exception:
            logger.debug("Failed to yield stream_end/[DONE] for reconnect")


@router.post("/{journey_id}/stream/reconnect", status_code=status.HTTP_200_OK)
async def reconnect_journey_stream_handler(
    journey_id: str,
    payload: JourneyReconnectStreamRequest,
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(security_optional),
):
    """Reconnect to an in-flight execution stream via the correct IH endpoint."""
    try:
        tenant_id, user_id = await extract_tenant_and_user_from_cookie_or_bearer(request, credentials)
        workflow_id, _flow_json = get_workflowid_for_journey(
            journey_id=journey_id,
            tenant_id=tenant_id,
            user_id=user_id,
        )

        # Prefer Bearer token; fall back to access token stored in the BFF session
        # (set when the user authenticates via the cookie-based BFF flow).
        if credentials and isinstance(credentials.credentials, str) and credentials.credentials.strip():
            access_token: str | None = credentials.credentials.strip()
        else:
            from app.services.bff_auth import load_session  # noqa: PLC0415
            bff_session = await load_session(request)
            access_token = bff_session.access_token if bff_session else None

        reconnect_mode = "chat" if payload.source.value == "chat_panel" else "journey"

        stream = stream_reconnect_with_lifecycle(
            workflow_id=workflow_id,
            canvas_journey_id=journey_id,
            access_token=access_token,
            tenant_id=tenant_id,
            user_id=user_id,
            reconnect_mode=reconnect_mode,
        )
        return StreamingResponse(
            stream,
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
            },
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error(
            "Unexpected error reconnecting journey stream for journey=%s source=%s: %s",
            journey_id,
            payload.source.value,
            e,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to reconnect journey stream",
        ) from e


@router.post("/{journey_id}/backfill-completed-steps", response_model=BackfillCompletedStepsResponse)
async def api_backfill_completed_steps(
    journey_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> BackfillCompletedStepsResponse:
    """Fetch outputs for IH-completed steps that are missing from our visualizations table.

    For each step that IH reports as completed but has no visualization stored,
    this endpoint calls the IH step-output API and persists the result.
    Returns which steps were backfilled and which still need to be executed.
    """
    try:
        tenant_id, user_id, _actor = extract_tenant_user_and_info(credentials)

        workflow_id, flow_json = get_workflowid_for_journey(
            journey_id=journey_id,
            tenant_id=tenant_id,
            user_id=user_id,
        )

        ih_access_token = await exchange_token_for_access(
            credentials.credentials, audience=settings.ih_audience
        )

        ih_status_data = await get_ih_journey_status(
            workflow_id=workflow_id,
            ih_access_token=ih_access_token,
            tenant_id=settings.ih_tenant_id,
        )

        steps_completed_count: int = int(ih_status_data.get("steps_completed", 0))
        ih_journey_status: str = str(ih_status_data.get("status", "unknown"))

        # Build step_id → step UUID map from flow_json
        steps_in_flow: list[dict] = flow_json.get("steps", []) if isinstance(flow_json, dict) else []
        step_id_to_uuid: dict[str, str] = {}
        all_step_ids: list[str] = []
        for step in steps_in_flow:
            if not isinstance(step, dict):
                continue
            sid = str(step.get("step_id") or "").strip()
            uuid_val = str(step.get("id") or "").strip()
            if sid:
                all_step_ids.append(sid)
            if sid and uuid_val:
                step_id_to_uuid[sid] = uuid_val

        # IH step IDs are 1-indexed: step_1 … step_N
        ih_completed_step_ids = [f"step_{i}" for i in range(1, steps_completed_count + 1)]

        backfilled_steps: list[str] = []

        with Session(engine) as db_session:
            viz_service = VisualizationService(db_session)

            for step_id in ih_completed_step_ids:
                step_uuid_str = step_id_to_uuid.get(step_id)
                if not step_uuid_str:
                    logger.debug(
                        "No UUID mapping for step_id=%s in flow_json (journey=%s); skipping backfill",
                        step_id, journey_id,
                    )
                    continue

                try:
                    step_uuid = UUID(step_uuid_str)
                except ValueError:
                    logger.warning("Invalid UUID %s for step_id=%s; skipping", step_uuid_str, step_id)
                    continue

                existing = viz_service.get_latest_visualization_by_step_id(step_uuid)
                if existing:
                    logger.debug("Visualization already exists for step_id=%s; skipping backfill", step_id)
                    continue

                try:
                    step_data = await get_ih_step_output(
                        workflow_id=workflow_id,
                        step_id=step_id,
                        ih_access_token=ih_access_token,
                        tenant_id=settings.ih_tenant_id,
                    )
                except HTTPException as exc:
                    logger.warning(
                        "Could not fetch IH step output for step_id=%s (status=%s); skipping",
                        step_id, exc.status_code,
                    )
                    continue

                output_text: str | None = step_data.get("output")
                if not output_text:
                    logger.debug("IH returned no output for step_id=%s; skipping backfill", step_id)
                    continue

                raw_output = {
                    "step_id": step_id,
                    "status": step_data.get("status"),
                    "output": output_text,
                    "error": step_data.get("error"),
                    "duration_ms": step_data.get("duration_ms"),
                    "agent_used": step_data.get("agent_used"),
                    "started_at": step_data.get("started_at"),
                    "completed_at": step_data.get("completed_at"),
                }

                try:
                    journey_uuid = UUID(journey_id)
                except ValueError:
                    journey_uuid = None

                viz_service.store_visual_output(
                    step_id=step_uuid,
                    visualization_output=output_text,
                    journey_id=journey_uuid,
                    raw_output=raw_output,
                    visualization_type="markdown",
                )
                backfilled_steps.append(step_id)
                logger.info(
                    "Backfilled visualization for step_id=%s (journey=%s)",
                    step_id, journey_id,
                )

        # Remaining steps: those in flow_json that are NOT in the IH-completed set
        ih_completed_set = set(ih_completed_step_ids)
        remaining_steps = [sid for sid in all_step_ids if sid not in ih_completed_set]

        return BackfillCompletedStepsResponse(
            backfilled_steps=backfilled_steps,
            remaining_steps=remaining_steps,
            ih_status=ih_journey_status,
        )

    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e.message)) from e
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Unexpected error in backfill completed steps: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to backfill completed steps",
        ) from e      


@template_router.get("/business-context/all", response_model=list[TemplateBusinessContextTagResponse])
async def get_all_business_context(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
        with Session(engine) as session:
            rows = session.exec(select(JourneyTemplateMetadata)).all()
        return [TemplateBusinessContextTagResponse(tag=row.tag, values=row.values) for row in rows]
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except Exception as e:
        logger.error("Unexpected error in get_all_business_context: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch business context",
        ) from e


@template_router.get("/business-context/{tag_name}", response_model=TemplateBusinessContextTagResponse)
async def get_business_context_by_tag(
    tag_name: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    try:
        tenant_id, user_id = _require_tenant_and_user(credentials)
        with Session(engine) as session:
            row = session.exec(
                select(JourneyTemplateMetadata).where(JourneyTemplateMetadata.tag == tag_name)
            ).first()
        if not row:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Tag '{tag_name}' not found",
            )
        return TemplateBusinessContextTagResponse(tag=row.tag, values=row.values)
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)) from e
    except Exception as e:
        logger.error("Unexpected error in get_business_context_by_tag: %s", e, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch business context",
        ) from e
