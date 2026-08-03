"""Service functions for journey version management.

Implements the new versioning endpoints (E3–E6):
  E3 — get_version_history_for_chat   (lineage-aware history reconstruction)
  E4 — get_version_draft_for_user     (draft snapshot pinned to a version)
  E5 — commit_version_draft           (promote draft messages to new committed version)
  E6 — discard_version_draft          (soft-delete draft messages + clear draft version_tag)
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy import delete, func, or_, and_, update
from sqlmodel import Session, select

from app.api.exceptions import DatabaseError, NotFoundError
from app.db.engine import engine
from app.db.models import (
    ChatSession,
    ConversationHistory,
    Journey,
    JourneyChatSession,
    JourneyDraft,
    JourneyTemplate,
    JourneyVersion,
    JourneyVersionBranch,
)
from app.helpers.authorization_helpers import is_user_journey_owner

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _resolve_version_chain(version_id: UUID, session: Session) -> list[JourneyVersion]:
    """Walk journey_version_branch backwards from target until source is null.

    Returns the chain ordered [root_version, ..., target_version].
    Root is the version that was directly branched from OC (source_version_id IS NULL).
    """
    chain: list[JourneyVersion] = []
    current_id: UUID | None = version_id

    visited: set[UUID] = set()
    while current_id is not None:
        if current_id in visited:
            logger.warning("Cycle detected in version branch chain at %s", current_id)
            break
        visited.add(current_id)

        version = session.get(JourneyVersion, current_id)
        if version is None:
            raise NotFoundError(
                message=f"Journey version {current_id} not found",
                resource="journey_version",
            )
        chain.append(version)

        branch_row = session.exec(
            select(JourneyVersionBranch)
            .where(JourneyVersionBranch.destination_version_id == current_id)
        ).first()

        current_id = branch_row.source_version_id if branch_row else None

    chain.reverse()  # [root, ..., target]
    return chain


def _verify_chat_tenant(chat_id: UUID, tenant_id: str, session: Session) -> None:
    """Raise NotFoundError if chat does not exist or belongs to a different tenant."""
    chat = session.get(ChatSession, chat_id)
    if chat is None or chat.tenant_id != tenant_id:
        raise NotFoundError(
            message=f"Chat session {chat_id} not found",
            resource="chat_session",
        )


def _get_chat_id_for_journey(journey_id: UUID, session: Session) -> UUID:
    """Return the chat_id linked to a journey. Raises NotFoundError if not found."""
    link = session.exec(
        select(JourneyChatSession)
        .where(JourneyChatSession.journey_id == journey_id)
    ).first()
    if not link:
        raise NotFoundError(
            message=f"No chat session linked to journey {journey_id}",
            resource="journey_chat_session",
        )
    return link.chat_id


# ---------------------------------------------------------------------------
# Version History
# ---------------------------------------------------------------------------

def get_active_version_id_for_chat(
    chat_id: str,
    tenant_id: str,
) -> str | None:
    """Return the active journey version linked to a tenant-scoped chat."""
    try:
        with Session(engine) as session:
            chat_uuid = UUID(chat_id)
            _verify_chat_tenant(chat_uuid, tenant_id, session)

            journey = session.exec(
                select(Journey)
                .join(
                    JourneyChatSession,
                    JourneyChatSession.journey_id == Journey.journey_id,
                )
                .where(JourneyChatSession.chat_id == chat_uuid)
                .where(JourneyChatSession.tenant_id == tenant_id)
                .where(Journey.tenant_id == tenant_id)
                .order_by(
                    JourneyChatSession.last_activity_at.desc().nulls_last(),
                    JourneyChatSession.created_at.desc(),
                    JourneyChatSession.id.desc(),
                )
            ).first()
            if journey is None:
                return None
            if journey.active_version_id is not None:
                return str(journey.active_version_id)

            # Disabling a journey template clears Journey.active_version_id so
            # it is no longer treated as published.  Resolve its retained
            # approved snapshot only for read-only history reconstruction.
            approved_journey_version_id = session.exec(
                select(JourneyTemplate.approved_journey_version_id)
                .where(JourneyTemplate.new_journey_id == journey.journey_id)
                .where(JourneyTemplate.status == "disabled")
                .limit(1)
            ).first()
            if approved_journey_version_id is not None:
                return str(approved_journey_version_id)
            return None

    except NotFoundError:
        raise
    except Exception as e:
        logger.error(
            "Error resolving active version for chat %s: %s",
            chat_id,
            e,
            exc_info=True,
        )
        raise DatabaseError(
            message="Failed to resolve active journey version",
            details=str(e),
        ) from e


def get_version_history_for_chat(
    chat_id: str,
    version_id: str,
    tenant_id: str,
    include_drafts: bool = True,
) -> dict:
    """Reconstruct the full visible message history for a version.

    Algorithm:
    1. Walk journey_version_branch backwards from version_id → build ordered
       chain [root_version, ..., target_version].
    2. Build a single SQL query with one OR-clause per chain segment:
       - Segment 0 (baseline): committed rows tagged to the root version, plus
         legacy version_id-null rows, through root.anchor_msg_seq
       - Middle segment i:     version_id = chain[i+1].uuid AND is_draft = false
                               AND msg_seq > chain[i].anchor AND msg_seq <= chain[i+1].anchor
       - Last segment (draft, when included): version_id = target.uuid
         AND is_draft = true AND msg_seq > target.anchor_msg_seq
    3. Return ordered by msg_seq.
    """
    try:
        with Session(engine) as session:
            chat_uuid = UUID(chat_id)
            version_uuid = UUID(version_id)

            _verify_chat_tenant(chat_uuid, tenant_id, session)
            chain = _resolve_version_chain(version_uuid, session)

            clauses = []
            anchor = lambda v: v.anchor_msg_seq or 0  # noqa: E731

            if len(chain) == 1:
                v = chain[0]
                # Root baseline through the first version's anchor. Keep the
                # null-version clause for data created before baseline promotion.
                clauses.append(
                    or_(
                        and_(
                            ConversationHistory.version_id
                            == v.journey_version_id,
                            ConversationHistory.is_draft == False,  # noqa: E712
                            ConversationHistory.msg_seq <= anchor(v),
                        ),
                        and_(
                            ConversationHistory.version_id == None,  # noqa: E711
                            ConversationHistory.msg_seq <= anchor(v),
                        ),
                    )
                )
                if include_drafts:
                    # Draft messages after anchor
                    clauses.append(
                        and_(
                            ConversationHistory.version_id == v.journey_version_id,
                            ConversationHistory.is_draft == True,  # noqa: E712
                            ConversationHistory.msg_seq > anchor(v),
                        )
                    )
            else:
                root = chain[0]
                # Segment 0: promoted root baseline plus legacy OC rows.
                clauses.append(
                    or_(
                        and_(
                            ConversationHistory.version_id
                            == root.journey_version_id,
                            ConversationHistory.is_draft == False,  # noqa: E712
                            ConversationHistory.msg_seq <= anchor(root),
                        ),
                        and_(
                            ConversationHistory.version_id == None,  # noqa: E711
                            ConversationHistory.msg_seq <= anchor(root),
                        ),
                    )
                )
                # Middle segments (for chains longer than 2)
                for i in range(1, len(chain) - 1):
                    prev = chain[i - 1]
                    curr = chain[i]
                    clauses.append(
                        and_(
                            ConversationHistory.version_id == curr.journey_version_id,
                            ConversationHistory.is_draft == False,  # noqa: E712
                            ConversationHistory.msg_seq > anchor(prev),
                            ConversationHistory.msg_seq <= anchor(curr),
                        )
                    )
                # Committed messages of the target (between prev anchor and target anchor)
                target = chain[-1]
                prev_to_target = chain[-2]
                clauses.append(
                    and_(
                        ConversationHistory.version_id == target.journey_version_id,
                        ConversationHistory.is_draft == False,  # noqa: E712
                        ConversationHistory.msg_seq > anchor(prev_to_target),
                        ConversationHistory.msg_seq <= anchor(target),
                    )
                )
                if include_drafts:
                    # Draft messages after target's anchor
                    clauses.append(
                        and_(
                            ConversationHistory.version_id == target.journey_version_id,
                            ConversationHistory.is_draft == True,  # noqa: E712
                            ConversationHistory.msg_seq > anchor(target),
                        )
                    )

            stmt = (
                select(ConversationHistory)
                .where(ConversationHistory.chat_id == chat_uuid)
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
                .where(or_(*clauses))
                .order_by(ConversationHistory.msg_seq.asc().nulls_last(), ConversationHistory.created_at.asc())
            )

            rows = session.exec(stmt).all()
            messages = [r.model_dump(mode="json") for r in rows]

            return {"messages": messages, "mode": "version"}

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error fetching version history for chat %s version %s: %s",
            chat_id, version_id, e, exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch version history", details=str(e)
        ) from e


# ---------------------------------------------------------------------------
# Get Version Draft
# ---------------------------------------------------------------------------

def get_version_draft_for_user(
    journey_id: str,
    version_id: str,
    tenant_id: str,
    user_id: str,
) -> dict:
    """Return the draft snapshot pinned to a version.

    Reads journey_version.draft_id → fetches the journey_draft row and returns
    it in the same shape as get_journey_draft_for_user (including journey_title).
    """
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            version_uuid = UUID(version_id)

            # Authorization + title: find the owner's standard-chat session in one query.
            owner_link = session.exec(
                select(JourneyChatSession)
                .join(ChatSession, JourneyChatSession.chat_id == ChatSession.chat_id)
                .where(
                    JourneyChatSession.journey_id == journey_uuid,
                    JourneyChatSession.tenant_id == tenant_id,
                    JourneyChatSession.user_id == user_id,
                    ChatSession.type == "standard-chat",
                    ChatSession.is_deleted == False,  # noqa: E712
                )
            ).first()
            if not owner_link:
                raise NotFoundError(
                    message=f"Journey version {version_id} not found",
                    resource="journey_version",
                )

            version = session.exec(
                select(JourneyVersion)
                .where(JourneyVersion.journey_version_id == version_uuid)
                .where(JourneyVersion.journey_id == journey_uuid)
            ).first()

            if not version:
                raise NotFoundError(
                    message=f"Journey version {version_id} not found",
                    resource="journey_version",
                )

            if not version.draft_id:
                raise NotFoundError(
                    message=f"Version {version_id} has no associated draft",
                    resource="journey_draft",
                )

            draft = session.get(JourneyDraft, version.draft_id)
            if not draft:
                raise NotFoundError(
                    message=f"Draft {version.draft_id} not found",
                    resource="journey_draft",
                )

            # Resolve journey_title from the owner's chat session (already fetched above).
            journey_title = ""
            chat = session.get(ChatSession, owner_link.chat_id)
            journey_title = (chat.title if chat and chat.title else "") or ""

            result = draft.model_dump(mode="json")
            result["journey_title"] = journey_title
            return result

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error fetching version draft for journey %s version %s: %s",
            journey_id, version_id, e, exc_info=True,
        )
        raise DatabaseError(
            message="Failed to fetch version draft", details=str(e)
        ) from e


# ---------------------------------------------------------------------------
# Bootstrap summary written at version creation
# ---------------------------------------------------------------------------

def _bootstrap_version_summary(
    chat_id: UUID,
    tenant_id: str,
    user_id: str,
    new_version_id: UUID,
    new_version_tag: str,
    parent_version_id: UUID | None,
    parent_version_tag: str | None,
    anchor_msg_seq: int | None,
) -> None:
    """Write the initial ``conversation_summary`` row for a newly created version.

    Content = parent's latest summary text + parent's recent messages up to
    ``anchor_msg_seq``, concatenated. Tagged with ``version_id=new_version_id``
    so IH lookup by ``version_id`` finds it unambiguously regardless of any new
    OC summaries that accumulate after this version was created.

    Called at the end of both ``create_journey_version_for_user`` (E1) and
    ``commit_version_draft`` (E5).
    """
    # Deferred imports to avoid circular dependency
    from app.helpers.conversation_helpers import (
        get_latest_summary_message,
        get_conversation_history_with_raw_content,
        _get_committed_messages_since,
        _parse_summary_dt,
        should_include_in_ih_replay,
        log_conversation_message,
    )

    try:
        chat_id_str = str(chat_id)

        # 1. Parent's latest summary (OC or version)
        parent_summary = get_latest_summary_message(
            chat_id_str, tenant_id, user_id, version_id=parent_version_id
        )

        # 2. Parent's recent messages since that summary
        since_dt = _parse_summary_dt(parent_summary)
        if parent_version_id is None:
            # OC parent: committed (is_draft=False, version_id IS NULL) messages
            parent_recent_raw = get_conversation_history_with_raw_content(
                chat_id_str, tenant_id, user_id=user_id, since=since_dt
            )
        else:
            # Version parent: committed (is_draft=False, version_id=parent) messages
            parent_recent_raw = _get_committed_messages_since(
                chat_id_str, tenant_id, version_id=parent_version_id, since_dt=since_dt
            )

        # 3. Cap at anchor_msg_seq (keep all when anchor is None — first message edge case)
        if anchor_msg_seq is not None:
            parent_recent_raw = [
                m for m in parent_recent_raw
                if (m.get("msg_seq") or 0) <= anchor_msg_seq
            ]
        parent_recent = [m for m in parent_recent_raw if should_include_in_ih_replay(m)]

        # 4. Build bootstrap text
        parts: list[str] = []
        if parent_summary and parent_summary.get("content"):
            parts.append(parent_summary["content"])
        for m in parent_recent:
            role = (m.get("role") or "").capitalize()
            content = (m.get("raw_content") or m.get("content") or "").strip()
            if content:
                parts.append(f"{role}: {content}")

        if not parts:
            logger.info(
                "_bootstrap_version_summary: nothing to seed for version %s (chat %s)",
                new_version_id, chat_id_str,
            )
            return  # Version summary grows organically from first draft turn

        bootstrap_text = "\n\n".join(parts)

        # 5. Store — version_id = new_version_uuid (scopes lookup to this version)
        #            version_tag = parent_tag (lineage audit trail)
        log_conversation_message(
            chat_id=chat_id,
            project_id=None,
            tenant_id=tenant_id,
            user_id=user_id,
            message=bootstrap_text,
            raw_message=bootstrap_text,
            role="system",
            message_type="conversation_summary",
            version_id=new_version_id,
            is_draft=False,
            version_tag=parent_version_tag,
        )
        logger.info(
            "_bootstrap_version_summary: wrote bootstrap for version %s (chat %s, parent=%s)",
            new_version_id, chat_id_str, parent_version_id,
        )

    except Exception as exc:
        # Non-fatal: version can still work without bootstrap; IH falls back to OC context.
        logger.error(
            "_bootstrap_version_summary failed for version %s chat %s: %s",
            new_version_id, chat_id, exc, exc_info=True,
        )


# ---------------------------------------------------------------------------
# E5 — Commit Draft as New Version
# ---------------------------------------------------------------------------

def _promote_version_draft_rows(
    session: Session,
    *,
    journey_id: UUID,
    source_version_id: UUID,
    destination_version_id: UUID,
    destination_version_tag: str,
) -> None:
    """Promote pending conversation and journey drafts to a committed version."""
    session.exec(
        update(ConversationHistory)
        .where(ConversationHistory.version_id == source_version_id)
        .where(ConversationHistory.is_draft == True)  # noqa: E712
        .values(
            version_id=destination_version_id,
            is_draft=False,
            version_tag=destination_version_tag,
        )
    )
    session.exec(
        update(JourneyDraft)
        .where(JourneyDraft.journey_id == journey_id)
        .where(JourneyDraft.version_id == source_version_id)
        .where(JourneyDraft.is_draft == True)  # noqa: E712
        .values(
            version_id=destination_version_id,
            is_draft=False,
            version_tag=destination_version_tag,
        )
    )


def commit_version_draft(
    journey_id: str,
    version_id: str,
    tenant_id: str,
    user_id: str,
    label: str | None = None,
) -> dict:
    """Promote all draft messages under a version into a new committed version.

    1. Fetch draft rows  (version_id = :vid AND is_draft = true).
    2. Compute new version_seq.
    3. Create new JourneyVersion with promoted anchor.
    4. Bulk-UPDATE conversation_history: set version_id/is_draft/version_tag.
    5. Promote matching journey_draft rows to the new version.
    6. INSERT journey_version_branch.
    7. Return new version dict.
    """
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            version_uuid = UUID(version_id)

            source_version = session.exec(
                select(JourneyVersion)
                .where(JourneyVersion.journey_version_id == version_uuid)
                .where(JourneyVersion.journey_id == journey_uuid)
            ).first()

            if not source_version:
                raise NotFoundError(
                    message=f"Journey version {version_id} not found",
                    resource="journey_version",
                )

            chat_id = _get_chat_id_for_journey(journey_uuid, session)

            # 1. Fetch draft messages
            draft_rows = session.exec(
                select(ConversationHistory)
                .where(ConversationHistory.version_id == version_uuid)
                .where(ConversationHistory.is_draft == True)  # noqa: E712
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
            ).all()

            if not draft_rows:
                raise ValueError("No uncommitted draft messages found for this version")

            # 2. Compute new version_seq
            latest_seq = session.exec(
                select(func.max(JourneyVersion.version_seq))
                .where(JourneyVersion.journey_id == journey_uuid)
            ).first()
            new_version_seq = (latest_seq or 0) + 1
            new_version_tag = f"v{new_version_seq}"
            new_version_id = uuid4()

            # Anchor = draft row with max msg_seq
            anchor_row = max(draft_rows, key=lambda r: (r.msg_seq or 0))
            anchor_msg_seq = anchor_row.msg_seq
            anchor_message_id = anchor_row.message_id

            # 3. Create new JourneyVersion from the newest journey draft written
            #    under the source version, falling back to its pinned snapshot.
            draft = session.exec(
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_uuid)
                .where(JourneyDraft.version_id == version_uuid)
                .where(JourneyDraft.is_draft == True)  # noqa: E712
                .order_by(
                    JourneyDraft.created_at.desc(),
                    JourneyDraft.draft_id.desc(),
                )
            ).first()
            if draft is None and source_version.draft_id:
                draft = session.get(JourneyDraft, source_version.draft_id)
            new_snapshot = (draft.flow_json if draft else None) or source_version.snapshot_json
            new_exec_payload = (draft.execution_payload if draft else None) or source_version.execution_payload or {}

            new_version = JourneyVersion(
                journey_version_id=new_version_id,
                journey_id=journey_uuid,
                draft_id=draft.draft_id if draft else source_version.draft_id,
                version_seq=new_version_seq,
                snapshot_json=new_snapshot,
                execution_payload=new_exec_payload,
                anchor_msg_seq=anchor_msg_seq,
                anchor_message_id=anchor_message_id,
                parent_version_id=version_uuid,
                created_by=user_id,
                tenant_id=tenant_id,
                label=label,
            )
            session.add(new_version)
            session.flush()

            # 4–5. Promote all pending message and journey-draft rows.
            _promote_version_draft_rows(
                session,
                journey_id=journey_uuid,
                source_version_id=version_uuid,
                destination_version_id=new_version_id,
                destination_version_tag=new_version_tag,
            )

            # 6. INSERT journey_version_branch
            branch = JourneyVersionBranch(
                journey_id=journey_uuid,
                chat_id=chat_id,
                source_version_id=version_uuid,
                source_version_seq=source_version.version_seq,
                source_version_label=source_version.label,
                destination_version_id=new_version_id,
                destination_version_seq=new_version_seq,
                destination_version_label=label,
            )
            session.add(branch)

            # Set the newly committed version as the journey's active version
            journey_row = session.exec(
                select(Journey).where(Journey.journey_id == journey_uuid)
            ).first()
            if journey_row:
                journey_row.active_version_id = new_version_id
                journey_row.active_version_label = label
                session.add(journey_row)

            session.commit()
            session.refresh(new_version)

            return new_version.model_dump(mode="json")

    except (NotFoundError, ValueError):
        raise

    except Exception as e:
        logger.error(
            "Error committing version draft for journey %s version %s: %s",
            journey_id, version_id, e, exc_info=True,
        )
        raise DatabaseError(
            message="Failed to commit version draft", details=str(e)
        ) from e


# ---------------------------------------------------------------------------
# E6 — Discard Draft
# ---------------------------------------------------------------------------

def discard_version_changes(
    journey_id: str,
    version_id: str,
    tenant_id: str,
    user_id: str,
) -> None:
    """Soft-delete draft messages and orphan matching journey drafts.

    1. Soft-delete conversation_history rows (is_draft = true, version_id = :vid).
    2. Clear version metadata on journey_draft rows for the discarded version.
    """
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)
            version_uuid = UUID(version_id)

            version = session.exec(
                select(JourneyVersion)
                .where(JourneyVersion.journey_version_id == version_uuid)
                .where(JourneyVersion.journey_id == journey_uuid)
            ).first()

            if not version:
                raise NotFoundError(
                    message=f"Journey version {version_id} not found",
                    resource="journey_version",
                )

            now = datetime.now(timezone.utc)
            # 1. Soft-delete draft conversation history rows
            session.exec(
                update(ConversationHistory)
                .where(ConversationHistory.version_id == version_uuid)
                .where(ConversationHistory.is_draft == True)  # noqa: E712
                .where(ConversationHistory.is_deleted == False)  # noqa: E712
                .values(is_deleted=True, deleted_at=now)
            )

            # 2. Orphan associated journey drafts so active-version lookup will
            #    no longer treat discarded rows as pending version drafts.
            session.exec(
                update(JourneyDraft)
                .where(JourneyDraft.journey_id == journey_uuid)
                .where(JourneyDraft.version_id == version_uuid)
                .where(JourneyDraft.is_draft == True)  # noqa: E712
                .values(version_id=None, is_draft=False, version_tag=None)
            )

            session.commit()

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error discarding version draft for journey %s version %s: %s",
            journey_id, version_id, e, exc_info=True,
        )
        raise DatabaseError(
            message="Failed to discard version draft", details=str(e)
        ) from e


# ---------------------------------------------------------------------------
# Restore active version
# ---------------------------------------------------------------------------

def restore_active_version(
    journey_id: str,
    version_id: str | None,
    tenant_id: str,
    user_id: str,
) -> dict:
    """Set ``journey.active_version_id`` to the given version (or ``None`` to clear).

    Only the user who owns the journey (has a ``JourneyChatSession`` row for it)
    may call this.  Raises ``NotFoundError`` with a 404 for non-owners.
    """
    try:
        with Session(engine) as session:
            journey_uuid = UUID(journey_id)

            # Ownership check — only the standard-chat owner may restore a version
            if not is_user_journey_owner(
                session,
                user_id=user_id,
                tenant_id=tenant_id,
                journey_id=journey_uuid,
            ):
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

            # When a version_id is supplied, verify it belongs to this journey
            version_uuid: UUID | None = None
            target_version: JourneyVersion | None = None
            if version_id is not None:
                version_uuid = UUID(version_id)
                target_version = session.exec(
                    select(JourneyVersion)
                    .where(JourneyVersion.journey_version_id == version_uuid)
                    .where(JourneyVersion.journey_id == journey_uuid)
                ).first()
                if not target_version:
                    raise NotFoundError(
                        message=f"Journey version {version_id} not found",
                        resource="journey_version",
                    )

            journey = session.get(Journey, journey_uuid)
            if not journey:
                raise NotFoundError(
                    message=f"Journey {journey_id} not found",
                    resource="journey",
                )

            journey.active_version_id = version_uuid
            journey.active_version_label = target_version.label if target_version else None
            session.add(journey)
            session.commit()
            session.refresh(journey)

            return {
                "journey_id": str(journey_uuid),
                "active_version_id": str(version_uuid) if version_uuid else None,
                "active_version_label": journey.active_version_label,
            }

    except NotFoundError:
        raise

    except Exception as e:
        logger.error(
            "Error switching active version for journey %s: %s",
            journey_id, e, exc_info=True,
        )
        raise DatabaseError(
            message="Failed to switch active version", details=str(e)
        ) from e
