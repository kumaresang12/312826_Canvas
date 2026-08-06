"""Transactional recipient-copy pipeline for shared chat sessions and journeys.

IH owns workflow cloning.  Canvas creates an isolated, editable copy for each
recipient and commits that recipient's database records as one transaction.
"""

from __future__ import annotations

import copy
import json
import logging
import uuid
from collections.abc import AsyncGenerator
from datetime import datetime, timezone
from typing import Any

from sqlmodel import Session, select

from app.db.engine import engine
from app.db.models import (
    ChatIngestion,
    ChatSession,
    ConversationHistory,
    Journey,
    JourneyChatSession,
    JourneyDraft,
    JourneyStepExecution,
    JourneyVersion,
    Project,
    ProjectTeamMember,
    User,
    Visualization,
)
from app.helpers.notification_helper import fire_session_shared
from app.services.ih_service import clone_ih_journey

logger = logging.getLogger(__name__)

_EXCLUDED_FLOW_KEYS = {
    "assignee",
    "assignees",
    "collaborator",
    "collaborators",
    "review_comments",
    "role",
    "roles",
}


def _event(event: str, **data: object) -> str:
    return f"data: {json.dumps({'type': event, 'metadata': data}, default=str)}\n\n"


def _is_excluded_flow_key(key: str) -> bool:
    normalized = key.lower()
    return (
        normalized in _EXCLUDED_FLOW_KEYS
        or "assign" in normalized
        or "collaborator" in normalized
        or "review_comment" in normalized
        or normalized in {"assigned_to", "assigned_user", "assigned_user_id"}
    )


def _rewrite_values(value: Any, replacements: dict[str, str]) -> Any:
    """Deep-copy JSON-compatible data and replace exact identifier values."""
    if isinstance(value, str):
        return replacements.get(value, value)
    if isinstance(value, list):
        return [_rewrite_values(item, replacements) for item in value]
    if isinstance(value, dict):
        return {key: _rewrite_values(item, replacements) for key, item in value.items()}
    return copy.deepcopy(value)


def _replace_workflow_id(value: Any, source_workflow_id: str, cloned_workflow_id: str) -> Any:
    """Replace a workflow ID in structured values and embedded raw-content text."""
    if isinstance(value, str):
        return value.replace(source_workflow_id, cloned_workflow_id)
    if isinstance(value, list):
        return [
            _replace_workflow_id(item, source_workflow_id, cloned_workflow_id)
            for item in value
        ]
    if isinstance(value, dict):
        return {
            key: _replace_workflow_id(item, source_workflow_id, cloned_workflow_id)
            for key, item in value.items()
        }
    return copy.deepcopy(value)


def _resolve_source_workflow_id(
    draft: JourneyDraft | None,
    messages: list[ConversationHistory],
) -> tuple[str | None, str | None]:
    """Find the workflow that represents the source session snapshot.

    Older journeys can have their workflow ID only in conversation history,
    even though ``journey_draft.ih_workflow_id`` is empty.  Sharing one of
    those sessions must still clone the IH workflow; otherwise the copied
    execution payload can continue to reference the source workflow.
    """
    draft_workflow_id = str(draft.ih_workflow_id or "").strip() if draft else ""
    if draft_workflow_id:
        return draft_workflow_id, "journey_draft"

    for message in reversed(messages):
        if message.type != "workflow_id":
            continue
        workflow_id = str(message.content or "").strip()
        if workflow_id:
            return workflow_id, "conversation_history"
    return None, None


def _remap_flow_json(flow_json: dict[str, Any] | None) -> tuple[dict[str, Any], dict[str, str]]:
    """Clone a flow with fresh node IDs and without people/review assignments.

    This deliberately follows the normal template-clone ID contract while
    retaining the shared journey's status and execution snapshot unchanged:
    phases/sub-phases use the normal deterministic IDs and every step gets a
    new UUID.  References, dependencies, and edges are updated to point to the
    cloned nodes, preventing source worklist data from matching shared steps.
    """
    flow = copy.deepcopy(flow_json or {})
    id_map: dict[str, str] = {}

    def remapped_step_id(value: Any) -> str:
        return id_map.setdefault(str(value), str(uuid.uuid4()))

    def register_step(step: dict[str, Any]) -> None:
        if step.get("id") is not None:
            remapped_step_id(step["id"])
        for child in step.get("subSteps", []):
            if isinstance(child, dict):
                register_step(child)

    # Match normal journey/template flow generation.  Flat and nested step
    # representations share the same map so their identities remain aligned.
    for phase_index, phase in enumerate(flow.get("phases", []), start=1):
        if not isinstance(phase, dict):
            continue
        if phase.get("id") is not None:
            id_map[str(phase["id"])] = f"phase-{phase_index}"
        for sub_phase_index, sub_phase in enumerate(
            phase.get("subPhases", []), start=1
        ):
            if not isinstance(sub_phase, dict):
                continue
            if sub_phase.get("id") is not None:
                id_map[str(sub_phase["id"])] = (
                    f"subphase-{phase_index}-{sub_phase_index}"
                )
            for step in sub_phase.get("steps", []):
                if isinstance(step, dict):
                    register_step(step)
    for step in flow.get("steps", []):
        if isinstance(step, dict):
            register_step(step)

    def sanitize(value: Any) -> Any:
        if isinstance(value, list):
            return [sanitize(item) for item in value]
        if isinstance(value, dict):
            return {
                key: sanitize(item)
                for key, item in value.items()
                if not _is_excluded_flow_key(key)
            }
        return value

    cloned_flow = sanitize(flow)

    reference_keys = {
        "phaseId", "subPhaseId", "parentPhaseId", "parentStepId", "mapStepId",
    }

    def replace_references(value: Any) -> None:
        if isinstance(value, list):
            for item in value:
                replace_references(item)
            return
        if not isinstance(value, dict):
            return

        if value.get("id") is not None and str(value["id"]) in id_map:
            value["id"] = id_map[str(value["id"])]
        for key in reference_keys:
            if value.get(key) is not None and str(value[key]) in id_map:
                value[key] = id_map[str(value[key])]
        if isinstance(value.get("dependsOn"), list):
            value["dependsOn"] = [
                id_map.get(str(dependency), dependency)
                for dependency in value["dependsOn"]
            ]
        for nested in value.values():
            replace_references(nested)

    replace_references(cloned_flow)

    if isinstance(cloned_flow.get("edges"), list):
        for edge in cloned_flow["edges"]:
            if not isinstance(edge, dict):
                continue
            if edge.get("source") is not None:
                edge["source"] = id_map.get(str(edge["source"]), edge["source"])
            if edge.get("target") is not None:
                edge["target"] = id_map.get(str(edge["target"]), edge["target"])
            edge["id"] = f"e-{uuid.uuid4()}"

    return cloned_flow, id_map


def _resolve_source(
    session: Session,
    *,
    chat_id: str,
    tenant_id: str,
    sender_user_id: str,
) -> tuple[ChatSession, Journey | None, JourneyVersion | None, JourneyDraft | None]:
    try:
        chat_uuid = uuid.UUID(chat_id)
    except ValueError as exc:
        raise ValueError("chat_id must be a valid UUID") from exc

    chat = session.get(ChatSession, chat_uuid)
    if chat is None or chat.tenant_id != tenant_id or chat.user_id != sender_user_id:
        raise ValueError("Chat session not found")

    link = session.exec(
        select(JourneyChatSession)
        .where(
            JourneyChatSession.chat_id == chat.chat_id,
            JourneyChatSession.user_id == sender_user_id,
        )
        .order_by(JourneyChatSession.created_at.desc())
    ).first()
    journey = session.get(Journey, link.journey_id) if link is not None else None
    active_version = (
        session.get(JourneyVersion, journey.active_version_id)
        if journey is not None and journey.active_version_id is not None
        else None
    )

    draft: JourneyDraft | None = None
    if journey is not None and journey.active_version_id is not None:
        # Prefer the latest editable draft on the active version. This includes
        # uncommitted changes made on top of a version.
        draft = session.exec(
            select(JourneyDraft)
            .where(
                JourneyDraft.journey_id == journey.journey_id,
                JourneyDraft.version_id == journey.active_version_id,
            )
            .order_by(JourneyDraft.is_draft.desc(), JourneyDraft.updated_at.desc())
        ).first()
    if draft is None and active_version is not None and active_version.draft_id is not None:
        draft = session.get(JourneyDraft, active_version.draft_id)
    if draft is None and journey is not None:
        draft = session.exec(
            select(JourneyDraft)
            .where(JourneyDraft.journey_id == journey.journey_id)
            .order_by(JourneyDraft.is_latest.desc(), JourneyDraft.updated_at.desc())
        ).first()
    return chat, journey, active_version, draft


def _eligible_recipients(
    session: Session,
    *,
    chat: ChatSession,
    tenant_id: str,
    sender_user_id: str,
    requested_ids: list[str],
) -> list[str]:
    requested = list(dict.fromkeys(requested_ids))
    allowed = _allowed_recipient_ids(
        session,
        chat=chat,
        tenant_id=tenant_id,
        sender_user_id=sender_user_id,
    )
    invalid = [recipient for recipient in requested if recipient not in allowed]
    if invalid:
        raise ValueError("One or more recipients are not eligible for this chat")
    return requested


def _allowed_recipient_ids(
    session: Session,
    *,
    chat: ChatSession,
    tenant_id: str,
    sender_user_id: str,
) -> set[str]:
    if chat.project_id is not None:
        allowed = {
            row.user_id
            for row in session.exec(
                select(ProjectTeamMember).where(ProjectTeamMember.project_id == chat.project_id)
            ).all()
        }
        # Legacy projects can store their team only in project.team_members
        # JSON. The project-details API falls back to that same source, so the
        # share validation must accept the people the UI is allowed to display.
        project = session.get(Project, chat.project_id)
        if project is not None:
            for member in project.team_members or []:
                if isinstance(member, dict):
                    member_id = str(member.get("user_id") or member.get("id") or "").strip()
                    if member_id:
                        allowed.add(member_id)
        # Permit a sender to create a copy for themself during local testing,
        # even when older projects do not have their owner persisted in the
        # project_team_member table.
        allowed.add(sender_user_id)
    else:
        allowed = {
            user_id
            for user_id in session.exec(
                select(User.user_id).where(User.tenant_id == tenant_id)
            ).all()
        }
    return allowed


async def stream_session_share(
    chat_id: str,
    tenant_id: str,
    sender_user_id: str,
    recipient_user_ids: list[str],
    access_token: str,
) -> AsyncGenerator[str, None]:
    """Clone a chat/journey snapshot independently for each recipient.

    The IH workflow clone deliberately happens before the Canvas transaction.
    If a Canvas transaction fails, its clone is harmlessly orphaned in IH as
    agreed; Canvas records for that recipient are rolled back in full.
    """
    with Session(engine) as snapshot_session:
        chat, journey, active_version, draft = _resolve_source(
            snapshot_session,
            chat_id=chat_id,
            tenant_id=tenant_id,
            sender_user_id=sender_user_id,
        )
        try:
            recipients = _eligible_recipients(
                snapshot_session,
                chat=chat,
                tenant_id=tenant_id,
                sender_user_id=sender_user_id,
                requested_ids=recipient_user_ids,
            )
        except ValueError as exc:
            # StreamingResponse has already sent HTTP 200 when iteration
            # begins. Return a terminal SSE event rather than raising and
            # leaving the browser with an empty stream.
            yield _event("share_request_failed", detail=str(exc))
            return
        messages = snapshot_session.exec(
            select(ConversationHistory)
            .where(
                ConversationHistory.chat_id == chat.chat_id,
                ConversationHistory.is_deleted.is_(False),
            )
            .order_by(ConversationHistory.msg_seq, ConversationHistory.created_at)
        ).all()

        # Active-version history plus draft-on-active-version history is the
        # user's current shareable state. Older unrelated branches are excluded.
        if active_version is not None:
            lineage: set[uuid.UUID] = set()
            version: JourneyVersion | None = active_version
            while version is not None:
                lineage.add(version.journey_version_id)
                version = (
                    snapshot_session.get(JourneyVersion, version.parent_version_id)
                    if version.parent_version_id is not None
                    else None
                )
            messages = [
                message
                for message in messages
                if message.version_id is None or message.version_id in lineage
            ]

        source_message_ids = [message.message_id for message in messages]
        visualizations = (
            snapshot_session.exec(
                select(Visualization).where(Visualization.message_id.in_(source_message_ids))
            ).all()
            if source_message_ids
            else []
        )
        step_runs = (
            snapshot_session.exec(
                select(JourneyStepExecution).where(JourneyStepExecution.journey_id == journey.journey_id)
            ).all()
            if journey is not None
            else []
        )
        ingestions = snapshot_session.exec(
            select(ChatIngestion).where(ChatIngestion.chat_id == chat.chat_id)
        ).all()

        # Only journey-backed shares own an IH workflow. A free-wheeling/Ask chat
        # may contain historical workflow markers, but must remain a Canvas-only
        # chat copy and must never trigger an IH clone.
        source_workflow_id, workflow_source = (
            _resolve_source_workflow_id(draft, messages)
            if journey is not None
            else (None, None)
        )

    yield _event(
        "share_snapshot_prepared",
        recipients=len(recipients),
        has_journey=journey is not None,
        active_version_id=str(active_version.journey_version_id) if active_version else None,
    )
    if source_workflow_id:
        yield _event(
            "source_workflow_resolved",
            workflow_id=source_workflow_id,
            source=workflow_source,
        )

    for recipient_index, recipient_user_id in enumerate(recipients, start=1):
        new_chat_id: uuid.UUID | None = None
        new_journey_id: uuid.UUID | None = None
        try:
            yield _event(
                "recipient_clone_started",
                recipient_user_id=recipient_user_id,
                recipient_index=recipient_index,
                recipient_total=len(recipients),
            )
            cloned_workflow_id = None
            if source_workflow_id:
                cloned_workflow_id = await clone_ih_journey(
                    source_workflow_id,
                    access_token,
                    tenant_id,
                )
                yield _event(
                    "workflow_clone_completed",
                    recipient_user_id=recipient_user_id,
                    workflow_id=cloned_workflow_id,
                )

            with Session(engine) as recipient_session:
                try:
                    now = datetime.now(timezone.utc)
                    new_chat = ChatSession(
                        tenant_id=tenant_id,
                        user_id=recipient_user_id,
                        title=chat.title,
                        status=chat.status,
                        type="shared",
                        created_from="shared",
                        project_id=chat.project_id,
                        created_at=now,
                        last_activity_at=now,
                    )
                    recipient_session.add(new_chat)
                    recipient_session.flush()
                    new_chat_id = new_chat.chat_id
                    yield _event(
                        "recipient_chat_session_staged",
                        recipient_user_id=recipient_user_id,
                        chat_id=str(new_chat_id),
                    )

                    id_map: dict[str, str] = {}
                    new_journey: Journey | None = None
                    if journey is not None and draft is not None:
                        flow_json, id_map = _remap_flow_json(draft.flow_json)
                        new_journey = Journey(
                            project_id=journey.project_id,
                            tenant_id=tenant_id,
                            type=journey.type,
                            no_execute=journey.no_execute,
                            source_type=journey.source_type,
                            status=journey.status,
                            summary=journey.summary,
                            summary_updated_at=journey.summary_updated_at,
                            execution_started_at=journey.execution_started_at,
                            execution_ended_at=journey.execution_ended_at,
                            execution_source=journey.execution_source,
                            repo_config=copy.deepcopy(journey.repo_config),
                            external_ref=copy.deepcopy(journey.external_ref),
                            shared_by=sender_user_id,
                            shared_at=now,
                            # Preserve the original author's creation time.
                            created_at=journey.created_at,
                            updated_at=now,
                        )
                        recipient_session.add(new_journey)
                        recipient_session.flush()
                        new_journey_id = new_journey.journey_id
                        yield _event(
                            "recipient_journey_staged",
                            recipient_user_id=recipient_user_id,
                            journey_id=str(new_journey_id),
                        )

                        recipient_session.add(
                            JourneyDraft(
                                journey_id=new_journey_id,
                                project_id=journey.project_id,
                                flow_json=flow_json,
                                flow_metadata=_rewrite_values(draft.flow_metadata, id_map),
                                execution_payload=_rewrite_values(
                                    _replace_workflow_id(
                                        draft.execution_payload,
                                        source_workflow_id,
                                        cloned_workflow_id,
                                    )
                                    if source_workflow_id and cloned_workflow_id
                                    else draft.execution_payload,
                                    id_map,
                                ),
                                ih_workflow_id=cloned_workflow_id,
                                version=draft.version,
                                status=draft.status,
                                is_auto_save=draft.is_auto_save,
                                is_latest=True,
                                created_by=recipient_user_id,
                                created_at=now,
                                updated_at=now,
                                is_draft=False,
                                version_tag=None,
                                version_id=None,
                            )
                        )
                        yield _event(
                            "journey_draft_staged",
                            recipient_user_id=recipient_user_id,
                            source_draft_id=str(draft.draft_id),
                        )
                        recipient_session.add(
                            JourneyChatSession(
                                journey_id=new_journey_id,
                                project_id=journey.project_id,
                                tenant_id=tenant_id,
                                user_id=recipient_user_id,
                                chat_id=new_chat_id,
                                status="LINKED",
                                created_at=now,
                                last_activity_at=now,
                            )
                        )
                        yield _event(
                            "journey_chat_link_staged",
                            recipient_user_id=recipient_user_id,
                            journey_id=str(new_journey_id),
                            chat_id=str(new_chat_id),
                        )
                        for step_run in step_runs:
                            mapped_step_id = id_map.get(str(step_run.step_id))
                            if mapped_step_id is None:
                                continue
                            recipient_session.add(
                                JourneyStepExecution(
                                    journey_id=new_journey_id,
                                    step_id=uuid.UUID(mapped_step_id),
                                    status=step_run.status,
                                    execution_started_at=step_run.execution_started_at,
                                    execution_ended_at=step_run.execution_ended_at,
                                    updated_at=step_run.updated_at,
                                    step_metadata=_rewrite_values(step_run.step_metadata, id_map),
                                )
                            )
                        yield _event(
                            "step_execution_records_staged",
                            recipient_user_id=recipient_user_id,
                            source_count=len(step_runs),
                        )

                    message_map: dict[uuid.UUID, uuid.UUID] = {}
                    workflow_rows = [message for message in messages if message.type == "workflow_id"]
                    for message in messages:
                        # Never copy an old workflow row. It is replaced below
                        # by one row containing the IH cloned workflow ID.
                        if message.type == "workflow_id":
                            continue
                        copied_message = ConversationHistory(
                            chat_id=new_chat_id,
                            project_id=chat.project_id,
                            tenant_id=tenant_id,
                            user_id=recipient_user_id,
                            role=message.role,
                            content=_replace_workflow_id(message.content, source_workflow_id, cloned_workflow_id)
                            if source_workflow_id and cloned_workflow_id
                            else message.content,
                            raw_content=_replace_workflow_id(message.raw_content, source_workflow_id, cloned_workflow_id)
                            if source_workflow_id and cloned_workflow_id
                            else message.raw_content,
                            type=message.type,
                            mode=message.mode,
                            source=message.source,
                            system_event=_replace_workflow_id(message.system_event, source_workflow_id, cloned_workflow_id)
                            if source_workflow_id and cloned_workflow_id
                            else copy.deepcopy(message.system_event),
                            model_used=message.model_used,
                            token_count=message.token_count,
                            minio_bucket_name=message.minio_bucket_name,
                            document_path=message.document_path,
                            mcp_ui=message.mcp_ui,
                            chain_of_thought=copy.deepcopy(message.chain_of_thought),
                            time_taken_ms=message.time_taken_ms,
                            created_at=message.created_at,
                            msg_seq=message.msg_seq,
                            version_id=None,
                            is_draft=False,
                            version_tag=None,
                        )
                        recipient_session.add(copied_message)
                        recipient_session.flush()
                        message_map[message.message_id] = copied_message.message_id

                    if cloned_workflow_id:
                        workflow_row = workflow_rows[0] if workflow_rows else None
                        recipient_session.add(
                            ConversationHistory(
                                chat_id=new_chat_id,
                                project_id=chat.project_id,
                                tenant_id=tenant_id,
                                user_id=recipient_user_id,
                                role="system",
                                content=cloned_workflow_id,
                                raw_content=f"<!-- workflow_id: `{cloned_workflow_id}` -->",
                                type="workflow_id",
                                created_at=workflow_row.created_at if workflow_row else now,
                                msg_seq=workflow_row.msg_seq if workflow_row else None,
                                version_id=None,
                                is_draft=False,
                                version_tag=None,
                            )
                        )
                        yield _event(
                            "workflow_reference_staged",
                            recipient_user_id=recipient_user_id,
                            workflow_id=cloned_workflow_id,
                        )
                    yield _event(
                        "conversation_history_staged",
                        recipient_user_id=recipient_user_id,
                        message_count=len(message_map),
                    )

                    for ingestion in ingestions:
                        # Files are shared by reference; no MinIO object is copied
                        # because recipients cannot edit or delete source uploads.
                        recipient_session.add(
                            ChatIngestion(
                                chat_id=new_chat_id,
                                tenant_id=tenant_id,
                                ingestion_id=ingestion.ingestion_id,
                                filenames=copy.deepcopy(ingestion.filenames),
                                minio_document_path=copy.deepcopy(ingestion.minio_document_path),
                                presigned_urls=[],
                                minio_bucket_name=ingestion.minio_bucket_name,
                                created_at=ingestion.created_at,
                            )
                        )
                    yield _event(
                            "document_references_staged",
                        recipient_user_id=recipient_user_id,
                        ingestion_count=len(ingestions),
                    )
                    for visualization in visualizations:
                        recipient_session.add(
                            Visualization(
                                message_id=message_map.get(visualization.message_id),
                                journey_id=new_journey_id,
                                step_id=(
                                    uuid.UUID(id_map[str(visualization.step_id)])
                                    if visualization.step_id is not None and str(visualization.step_id) in id_map
                                    else None
                                ),
                                doc_id=visualization.doc_id,
                                visualization_type=visualization.visualization_type,
                                version=visualization.version,
                                edited_by=None,
                                data=_rewrite_values(visualization.data, id_map),
                                raw_output=_rewrite_values(visualization.raw_output, id_map),
                                created_at=visualization.created_at,
                            )
                        )
                    yield _event(
                        "visualizations_staged",
                        recipient_user_id=recipient_user_id,
                        visualization_count=len(visualizations),
                    )

                    recipient_session.commit()
                except Exception:
                    recipient_session.rollback()
                    raise

            yield _event(
                "recipient_clone_committed",
                recipient_user_id=recipient_user_id,
                chat_id=str(new_chat_id),
                journey_id=str(new_journey_id) if new_journey_id else None,
            )
            fire_session_shared(
                tenant_id=tenant_id,
                recipient_user_id=recipient_user_id,
                sender_user_id=sender_user_id,
                chat_id=str(new_chat_id),
                title=chat.title or "Shared session",
                access_token=access_token,
            )
            yield _event(
                "recipient_clone_completed",
                recipient_user_id=recipient_user_id,
                chat_id=str(new_chat_id),
                journey_id=str(new_journey_id) if new_journey_id else None,
            )
        except Exception as exc:
            logger.exception("Share failed for recipient=%s", recipient_user_id)
            yield _event(
                "recipient_clone_rolled_back",
                recipient_user_id=recipient_user_id,
                detail=str(exc),
            )
            yield _event(
                "recipient_clone_failed",
                recipient_user_id=recipient_user_id,
                detail=str(exc),
            )
