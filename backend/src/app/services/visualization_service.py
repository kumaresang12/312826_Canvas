
import logging
from datetime import datetime, timezone
from typing import Optional, Any
from uuid import UUID
from sqlmodel import Session, select, or_
from sqlalchemy import desc, text
from app.db.models import (
    Visualization,
    ConversationHistory,
    Journey,
    JourneyCollaborator,
    ChatSession,
    JourneyChatSession,
)
from app.helpers.authorization_helpers import (
    get_journey_id_linked_to_step,
    get_project_id_linked_to_step,
    is_user_journey_owner,
    is_user_in_project_team,
    resolve_step_context,
    get_step_name_from_draft,
)
from app.helpers.journey_helpers import (
    ensure_owner_registered_as_step_collaborator,
    invite_step_collaborators as invite_journey_step_collaborators,
)
from app.helpers.notification_helper import (
    fire_collaboration_invited,
    fire_collaboration_revoked,
    fire_collaboration_left,
)


logger = logging.getLogger(__name__)


class VisualizationService:
    def __init__(self, db_session: Session):
        self.db = db_session

    def get_can_manage_for_step(
        self,
        *,
        step_id: UUID,
        tenant_id: str,
        user_id: str,
        journey_id: UUID | None = None,
    ) -> bool:
        """Return whether requester can manage collaborators for a step.

        Only journey owners can manage.
        """
        if journey_id is None:
            journey_id = get_journey_id_linked_to_step(
                self.db,
                step_id=step_id,
                tenant_id=tenant_id,
            )
        if journey_id is None:
            return False

        owner_link = self.db.exec(
            select(ChatSession.chat_id)
            .join(JourneyChatSession, JourneyChatSession.chat_id == ChatSession.chat_id)
            .where(
                JourneyChatSession.journey_id == journey_id,
                JourneyChatSession.tenant_id == tenant_id,
                JourneyChatSession.user_id == user_id,
                ChatSession.tenant_id == tenant_id,
                ChatSession.user_id == user_id,
                ChatSession.is_deleted == False,
                ChatSession.type == "standard-chat",
            )
        ).first()
        return owner_link is not None

    def get_edit_mode_for_step(
        self,
        *,
        step_id: UUID,
        tenant_id: str,
        journey_id: UUID | None = None,
    ) -> str:
        """Return edit mode for a step: 'collab' or 'non-collab'."""
        if journey_id is None:
            journey_id = get_journey_id_linked_to_step(
                self.db,
                step_id=step_id,
                tenant_id=tenant_id,
            )
        if journey_id is None:
            return "non-collab"

        collab_rows = self.db.exec(
            select(JourneyCollaborator.collab_role, JourneyCollaborator.collab_status).where(
                JourneyCollaborator.step_id == step_id,
                JourneyCollaborator.journey_id == journey_id,
            )
        ).all()

        if not collab_rows:
            return "non-collab"

        normalized_rows = [
            (str(role or "").strip().lower(), str(status or "").strip().lower())
            for role, status in collab_rows
        ]

        # Explicit rule: single owner collaborator is still non-collab.
        if len(normalized_rows) == 1 and normalized_rows[0][0] == "owner":
            return "non-collab"

        # Rule: any owner presence means collab (except the single-owner case above).
        if any(role == "owner" for role, _ in normalized_rows):
            return "collab"

        # Rule: non-owner must be accepted to count as collaborative.
        if any(role != "owner" and status == "accepted" for role, status in normalized_rows):
            return "collab"

        return "non-collab"

    def _get_inviter_chat_title(
        self,
        *,
        tenant_id: str,
        inviter_user_id: str,
        journey_id: UUID,
    ) -> str:
        """Get the title from the inviter's chat session for the journey.
        
        Returns the latest chat session title created by inviter_user_id for the given journey.
        Falls back to empty string if no chat session found.
        """
        statement = (
            select(ChatSession.title)
            .join(JourneyChatSession, JourneyChatSession.chat_id == ChatSession.chat_id)
            .where(
                ChatSession.tenant_id == tenant_id,
                ChatSession.user_id == inviter_user_id,
                ChatSession.is_deleted == False,
                JourneyChatSession.journey_id == journey_id,
                JourneyChatSession.user_id == inviter_user_id,
            )
            .order_by(desc(ChatSession.created_at))
        )
        title = self.db.exec(statement).first()
        return title if title else ""

    def _ensure_collab_chat_session(
        self,
        *,
        tenant_id: str,
        project_id: UUID | None,
        journey_id: UUID,
        invited_user_id: str,
        inviter_user_id: str | None = None,
    ) -> UUID | None:
        """Ensure an active collab-chat exists for journey/user and return chat_id.

        Priority order:
        1. Return existing non-deleted session (fast path).
        2. Restore the most-recently soft-deleted session so re-invited users
           get their previous conversation history back.
        3. Create a brand-new session only when none has ever existed.
        """
        from sqlalchemy import update

        # 1. Active session already exists — nothing to do.
        active_statement = (
            select(ChatSession.chat_id)
            .join(JourneyChatSession, JourneyChatSession.chat_id == ChatSession.chat_id)
            .where(
                ChatSession.tenant_id == tenant_id,
                ChatSession.user_id == invited_user_id,
                ChatSession.type == "collab-chat",
                ChatSession.is_deleted == False,  # noqa: E712
                JourneyChatSession.journey_id == journey_id,
                JourneyChatSession.user_id == invited_user_id,
            )
            .order_by(desc(ChatSession.created_at))
        )
        existing_chat_id = self.db.exec(active_statement).first()
        if existing_chat_id is not None:
            return existing_chat_id

        # 2. No active session — check for a soft-deleted one to restore.
        deleted_statement = (
            select(ChatSession)
            .join(JourneyChatSession, JourneyChatSession.chat_id == ChatSession.chat_id)
            .where(
                ChatSession.tenant_id == tenant_id,
                ChatSession.user_id == invited_user_id,
                ChatSession.type == "collab-chat",
                ChatSession.is_deleted == True,  # noqa: E712
                JourneyChatSession.journey_id == journey_id,
                JourneyChatSession.user_id == invited_user_id,
            )
            .order_by(desc(ChatSession.created_at))
        )
        deleted_session = self.db.exec(deleted_statement).first()
        if deleted_session is not None:
            now = datetime.now(timezone.utc)
            # Restore the session itself — history stays soft-deleted so the
            # re-invited collaborator starts with a clean slate.
            deleted_session.is_deleted = False
            deleted_session.deleted_at = None
            deleted_session.last_activity_at = now
            self.db.add(deleted_session)
            logger.info(
                "_ensure_collab_chat_session: restored soft-deleted session %s for user %s journey %s (history kept soft-deleted)",
                deleted_session.chat_id,
                invited_user_id,
                journey_id,
            )
            return deleted_session.chat_id

        # 3. No session has ever existed — create a fresh one.
        chat_title = ""
        if inviter_user_id:
            chat_title = self._get_inviter_chat_title(
                tenant_id=tenant_id,
                inviter_user_id=inviter_user_id,
                journey_id=journey_id,
            )

        now = datetime.now(timezone.utc)
        chat_session = ChatSession(
            tenant_id=tenant_id,
            user_id=invited_user_id,
            title=chat_title,
            status="Active",
            type="collab-chat",
            project_id=project_id,
            created_at=now,
            last_activity_at=now,
        )
        self.db.add(chat_session)
        self.db.flush()

        self.db.add(
            JourneyChatSession(
                journey_id=journey_id,
                project_id=project_id,
                tenant_id=tenant_id,
                user_id=invited_user_id,
                chat_id=chat_session.chat_id,
                status="LINKED",
                created_at=now,
                last_activity_at=now,
            )
        )
        return chat_session.chat_id

    def _soft_delete_collab_chat_sessions(
        self,
        *,
        journey_id: UUID,
        user_id: str,
        tenant_id: str,
    ) -> int:
        """Soft-delete all collab-chat sessions for a user+journey and their messages.

        Returns the count of chat sessions soft-deleted.
        """
        from sqlalchemy import update

        now = datetime.now(timezone.utc)

        # Find all non-deleted collab-chat sessions for this user+journey
        chat_ids = self.db.exec(
            select(ChatSession.chat_id)
            .join(JourneyChatSession, JourneyChatSession.chat_id == ChatSession.chat_id)
            .where(
                ChatSession.tenant_id == tenant_id,
                ChatSession.user_id == user_id,
                ChatSession.type == "collab-chat",
                ChatSession.is_deleted == False,  # noqa: E712
                JourneyChatSession.journey_id == journey_id,
                JourneyChatSession.user_id == user_id,
            )
        ).all()

        if not chat_ids:
            return 0

        chat_id_list = list(chat_ids)

        # Bulk soft-delete all messages in those sessions
        self.db.exec(
            update(ConversationHistory)
            .where(
                ConversationHistory.chat_id.in_(chat_id_list),  # type: ignore[attr-defined]
                ConversationHistory.tenant_id == tenant_id,
                ConversationHistory.is_deleted == False,  # noqa: E712
            )
            .values(is_deleted=True, deleted_at=now)
        )

        # Bulk soft-delete the chat sessions themselves
        self.db.exec(
            update(ChatSession)
            .where(
                ChatSession.chat_id.in_(chat_id_list),  # type: ignore[attr-defined]
                ChatSession.tenant_id == tenant_id,
                ChatSession.is_deleted == False,  # noqa: E712
            )
            .values(is_deleted=True, deleted_at=now)
        )

        return len(chat_id_list)

    def revoke_collab_access(
        self,
        *,
        step_id: UUID,
        collab_id: UUID,
        tenant_id: str,
        revoker_user_id: str,
        access_token: str | None = None,
    ) -> dict[str, Any]:
        """Owner removes a collaborator from a step.

        Sets collab_status='revoked', soft-deletes the collaborator's collab-chat
        session for the journey, and fires a notification to the removed user.

        Raises:
            LookupError: collab_id not found within the tenant.
            PermissionError: caller is not the journey owner.
            ValueError: attempting to revoke an owner-role record.
        """
        statement = (
            select(JourneyCollaborator)
            .join(Journey, JourneyCollaborator.journey_id == Journey.journey_id)
            .where(
                JourneyCollaborator.id == collab_id,
                JourneyCollaborator.step_id == step_id,
                Journey.tenant_id == tenant_id,
            )
        )
        collaborator = self.db.exec(statement).first()
        if collaborator is None:
            raise LookupError("Collaborator record not found for the provided step and collab_id.")

        if str(getattr(collaborator, "collab_role", "") or "").strip().lower() == "owner":
            raise ValueError("Cannot revoke an owner-role record. Use ownership transfer instead.")

        # Verify caller is the journey owner
        is_owner = is_user_journey_owner(
            self.db,
            user_id=revoker_user_id,
            tenant_id=tenant_id,
            journey_id=collaborator.journey_id,
        )
        if not is_owner:
            raise PermissionError("Only the journey owner can revoke collaborator access.")

        # Idempotent: already revoked
        current_status = str(getattr(collaborator, "collab_status", "") or "").strip().lower()
        if current_status == "revoked":
            return {
                "collab_id": collaborator.id,
                "step_id": collaborator.step_id,
                "journey_id": collaborator.journey_id,
                "project_id": collaborator.project_id,
                "user_id": collaborator.user_id,
                "collab_status": "revoked",
                "chat_sessions_removed": 0,
                "message": "Access was already revoked.",
            }

        collaborator.collab_status = "revoked"
        self.db.add(collaborator)

        removed_count = 0
        if collaborator.journey_id is not None:
            removed_count = self._soft_delete_collab_chat_sessions(
                journey_id=collaborator.journey_id,
                user_id=str(collaborator.user_id),
                tenant_id=tenant_id,
            )

        self.db.commit()
        self.db.refresh(collaborator)

        # Resolve names for the notification
        revoker_name = ""
        project_name = ""
        step_name = ""
        try:
            from app.db.models import User, Project, JourneyDraft
            revoker_user = self.db.exec(
                select(User).where(
                    (User.user_id == revoker_user_id) & (User.tenant_id == tenant_id)
                )
            ).first()
            if revoker_user:
                revoker_name = (
                    revoker_user.display_name
                    or revoker_user.name
                    or revoker_user.preferred_username
                    or revoker_user.email
                    or ""
                )
            if collaborator.project_id is not None:
                project = self.db.exec(
                    select(Project).where(
                        (Project.project_id == collaborator.project_id)
                        & (Project.tenant_id == tenant_id)
                    )
                ).first()
                if project:
                    project_name = project.project_name or ""
            step_name = get_step_name_from_draft(
                self.db,
                step_id=step_id,
                tenant_id=tenant_id,
            ) or "" if collaborator.journey_id is not None else ""
        except Exception:
            logger.warning("revoke_collab_access: name resolution failed", exc_info=True)

        if collaborator.journey_id is not None and collaborator.project_id is not None:
            fire_collaboration_revoked(
                tenant_id=tenant_id,
                project_id=str(collaborator.project_id),
                project_name=project_name,
                journey_id=str(collaborator.journey_id),
                step_id=str(step_id),
                step_name=step_name,
                revoked_user_id=str(collaborator.user_id),
                revoker_user_id=revoker_user_id,
                revoker_name=revoker_name,
                access_token=access_token,
            )

        return {
            "collab_id": collaborator.id,
            "step_id": collaborator.step_id,
            "journey_id": collaborator.journey_id,
            "project_id": collaborator.project_id,
            "user_id": collaborator.user_id,
            "collab_status": collaborator.collab_status,
            "chat_sessions_removed": removed_count,
            "message": "Collaborator access revoked.",
        }

    def leave_collab(
        self,
        *,
        step_id: UUID,
        collab_id: UUID,
        tenant_id: str,
        leaver_user_id: str,
        access_token: str | None = None,
    ) -> dict[str, Any]:
        """Collaborator voluntarily leaves a step.

        Sets collab_status='left', soft-deletes the leaver's collab-chat session
        for the journey, and fires a notification to the journey owner.

        Raises:
            LookupError: collab_id not found within the tenant.
            PermissionError: caller is not the collaborator, or is the owner.
        """
        statement = (
            select(JourneyCollaborator)
            .join(Journey, JourneyCollaborator.journey_id == Journey.journey_id)
            .where(
                JourneyCollaborator.id == collab_id,
                JourneyCollaborator.step_id == step_id,
                Journey.tenant_id == tenant_id,
            )
        )
        collaborator = self.db.exec(statement).first()
        if collaborator is None:
            raise LookupError("Collaborator record not found for the provided step and collab_id.")

        if str(collaborator.user_id) != str(leaver_user_id):
            raise PermissionError("You can only leave your own collaboration record.")

        if str(getattr(collaborator, "collab_role", "") or "").strip().lower() == "owner":
            raise ValueError("The owner cannot leave using this endpoint. Use ownership transfer instead.")

        # Idempotent: already left
        current_status = str(getattr(collaborator, "collab_status", "") or "").strip().lower()
        if current_status == "left":
            return {
                "collab_id": collaborator.id,
                "step_id": collaborator.step_id,
                "journey_id": collaborator.journey_id,
                "project_id": collaborator.project_id,
                "user_id": collaborator.user_id,
                "collab_status": "left",
                "chat_sessions_removed": 0,
                "message": "Already left this collaboration.",
            }

        collaborator.collab_status = "left"
        self.db.add(collaborator)

        removed_count = 0
        if collaborator.journey_id is not None:
            removed_count = self._soft_delete_collab_chat_sessions(
                journey_id=collaborator.journey_id,
                user_id=str(leaver_user_id),
                tenant_id=tenant_id,
            )

        self.db.commit()
        self.db.refresh(collaborator)

        # Find the journey owner to notify
        owner_user_id = ""
        leaver_name = ""
        project_name = ""
        step_name = ""
        try:
            from app.db.models import User, Project, JourneyDraft
            leaver_user = self.db.exec(
                select(User).where(
                    (User.user_id == leaver_user_id) & (User.tenant_id == tenant_id)
                )
            ).first()
            if leaver_user:
                leaver_name = (
                    leaver_user.display_name
                    or leaver_user.name
                    or leaver_user.preferred_username
                    or leaver_user.email
                    or ""
                )
            if collaborator.project_id is not None:
                project = self.db.exec(
                    select(Project).where(
                        (Project.project_id == collaborator.project_id)
                        & (Project.tenant_id == tenant_id)
                    )
                ).first()
                if project:
                    project_name = project.project_name or ""
            if collaborator.journey_id is not None:
                owner_row = self.db.exec(
                    select(JourneyChatSession.user_id)
                    .join(ChatSession, JourneyChatSession.chat_id == ChatSession.chat_id)
                    .where(
                        JourneyChatSession.journey_id == collaborator.journey_id,
                        JourneyChatSession.tenant_id == tenant_id,
                        ChatSession.type == "standard-chat",
                        ChatSession.is_deleted == False,  # noqa: E712
                    )
                ).first()
                if owner_row:
                    owner_user_id = str(owner_row)
                step_name = get_step_name_from_draft(
                    self.db,
                    step_id=step_id,
                    tenant_id=tenant_id,
                ) or ""
        except Exception:
            logger.warning("leave_collab: name/owner resolution failed", exc_info=True)

        if owner_user_id and collaborator.journey_id is not None and collaborator.project_id is not None:
            fire_collaboration_left(
                tenant_id=tenant_id,
                project_id=str(collaborator.project_id),
                project_name=project_name,
                journey_id=str(collaborator.journey_id),
                step_id=str(step_id),
                step_name=step_name,
                leaver_user_id=leaver_user_id,
                leaver_name=leaver_name,
                owner_user_id=owner_user_id,
                access_token=access_token,
            )

        return {
            "collab_id": collaborator.id,
            "step_id": collaborator.step_id,
            "journey_id": collaborator.journey_id,
            "project_id": collaborator.project_id,
            "user_id": collaborator.user_id,
            "collab_status": collaborator.collab_status,
            "chat_sessions_removed": removed_count,
            "message": "Successfully left the collaboration.",
        }

    def respond_to_collab_invite(
        self,
        *,
        step_id: UUID,
        collab_id: UUID,
        tenant_id: str,
        user_id: str,
        response: str,
    ) -> dict[str, Any]:
        normalized = str(response or "").strip().lower()
        if normalized not in {"accept", "decline"}:
            raise ValueError("Invalid response. Use 'accept' or 'decline'.")

        statement = (
            select(JourneyCollaborator)
            .join(Journey, JourneyCollaborator.journey_id == Journey.journey_id)
            .where(
                JourneyCollaborator.id == collab_id,
                JourneyCollaborator.step_id == step_id,
                Journey.tenant_id == tenant_id,
            )
        )
        collaborator = self.db.exec(statement).first()
        if collaborator is None:
            raise LookupError("Collaborator invite not found for the provided step and collab_id.")

        if str(collaborator.user_id) != str(user_id):
            raise PermissionError("You can only respond to your own collaboration invite.")

        blocked_statuses = {"revoked", "left"}
        if str(getattr(collaborator, "collab_status", "") or "").strip().lower() in blocked_statuses:
            raise PermissionError("This invitation is no longer active and cannot be accepted or declined.")

        target_status = "accepted" if normalized == "accept" else "declined"
        collaborator.collab_status = target_status
        if target_status == "accepted":
            if collaborator.journey_id is not None:
                self._ensure_collab_chat_session(
                    tenant_id=tenant_id,
                    project_id=collaborator.project_id,
                    journey_id=collaborator.journey_id,
                    invited_user_id=collaborator.user_id,
                    inviter_user_id=collaborator.invited_by,
                )
            else:
                logger.warning(
                    "Accepted collab invite has no journey_id; chat session creation skipped for collab_id=%s",
                    collab_id,
                )
        self.db.add(collaborator)
        self.db.commit()
        self.db.refresh(collaborator)

        return {
            "collab_id": collaborator.id,
            "step_id": collaborator.step_id,
            "journey_id": collaborator.journey_id,
            "project_id": collaborator.project_id,
            "user_id": collaborator.user_id,
            "collab_status": collaborator.collab_status,
            "message": "Invite accepted." if target_status == "accepted" else "Invite declined.",
        }

    def invite_step_collaborators(
        self,
        *,
        step_id: UUID,
        tenant_id: str,
        invited_by: str,
        invitees: list[dict],
        access_token: str | None = None,
        journey_id: UUID | None = None,
        project_id: UUID | None = None,
    ) -> dict[str, Any]:
        raw_results = invite_journey_step_collaborators(
            self.db,
            step_id=step_id,
            tenant_id=tenant_id,
            invited_by=invited_by,
            invitees=invitees,
            journey_id=journey_id,
            project_id=project_id,
        )

        if journey_id is None or project_id is None:
            context = resolve_step_context(
                self.db,
                step_id=step_id,
                tenant_id=tenant_id,
            )
            if journey_id is None and context is not None:
                journey_id = context.journey_id
            if project_id is None and context is not None:
                project_id = context.project_id

        if journey_id is not None and project_id is not None:
            # Resolve names for notification (caller responsibility)
            inviter_name = ""
            project_name = ""
            step_name = ""
            
            try:
                from app.db.models import User, Project, Journey, JourneyDraft
                from sqlmodel import desc
                
                # Get inviter name
                inviter_user = self.db.exec(
                    select(User).where((User.user_id == invited_by) & (User.tenant_id == tenant_id))
                ).first()
                if inviter_user:
                    inviter_name = inviter_user.name or inviter_user.display_name or inviter_user.email or ""
                
                # Get project name
                project = self.db.exec(
                    select(Project).where((Project.project_id == project_id) & (Project.tenant_id == tenant_id))
                ).first()
                if project:
                    project_name = project.project_name or ""
                
                # Get journey and step names
                draft = self.db.exec(
                    select(JourneyDraft)
                    .join(Journey, JourneyDraft.journey_id == Journey.journey_id)
                    .where(
                        Journey.journey_id == journey_id,
                        Journey.tenant_id == tenant_id,
                    )
                    .order_by(desc(JourneyDraft.updated_at))
                ).first()
                
                if draft:
                    flow_json = draft.flow_json
                    if isinstance(flow_json, dict):
                        for step in (flow_json.get("steps") or []):
                            if isinstance(step, dict) and step.get("id") == str(step_id):
                                step_name = step.get("name") or step.get("title") or ""
                                break

                chat_title = self._get_inviter_chat_title(
                    tenant_id=tenant_id,
                    inviter_user_id=invited_by,
                    journey_id=UUID(str(journey_id)),
                )
            except Exception as e:
                logger.warning(f"Failed to resolve names for collaboration invite: {e}")
                chat_title = ""
            
            for result in raw_results:
                if result.get("action") not in {"invited_new", "reinvited"}:
                    continue

                invited_user_id = str(result.get("user_id") or "").strip()
                if not invited_user_id:
                    continue

                fire_collaboration_invited(
                    tenant_id=tenant_id,
                    project_id=str(project_id),
                    project_name=project_name,
                    journey_id=str(journey_id),
                    step_id=str(step_id),
                    step_name=step_name,
                    chat_title=chat_title,
                    collab_id=str(result.get("collab_id")) if result.get("collab_id") else None,
                    invited_user_id=invited_user_id,
                    inviter_user_id=invited_by,
                    inviter_name=inviter_name,
                    access_token=access_token,
                )
        else:
            logger.warning(
                "Collab invite notification skipped because journey/project could not be resolved for step_id=%s",
                step_id,
            )

        return {
            "step_id": step_id,
            "journey_id": journey_id,
            "project_id": project_id,
            "invitees": raw_results,
        }

    @staticmethod
    def build_doc_id(step_id: UUID | str | None) -> Optional[str]:
        step_text = str(step_id or "").strip()
        if not step_text:
            return None
        return f"visualization:{step_text}"

    def _acquire_snapshot_lock(self, *, step_id: UUID, visualization_type: str) -> None:
        """Serialize version assignment per step/type on PostgreSQL.

        Advisory locks are transaction-scoped and released automatically after commit/rollback.
        Non-PostgreSQL dialects skip locking and keep existing behavior.
        """
        bind = self.db.get_bind()
        dialect_name = str(getattr(getattr(bind, "dialect", None), "name", "")).lower()
        if dialect_name != "postgresql":
            return

        lock_key = f"visualization:{step_id}:{visualization_type}"
        self.db.connection().execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:lock_key))"),
            {"lock_key": lock_key},
        )

    def store_visual_output(
        self,
        step_id: UUID,
        visualization_output: str | dict,
        journey_id: Optional[UUID] = None,
        raw_output: Optional[dict] = None,
        visualization_type: str = "markdown",
        message_id: Optional[UUID] = None
    ) -> Visualization:
        """
        Store a visualization output for a given step.

        Args:
            chat_id (Optional[str]): The chat session ID. If provided, validates the message belongs to this chat.
            step_id (UUID): The step ID (required, must be provided by caller).
            visualization_output (str): The visualization output to store.
            raw_output (Optional[dict]): The raw output data (default: empty dict).
            visualization_type (str): The type of visualization (default: 'html').
            message_id (Optional[UUID]): The message ID to associate the visualization with.
            journey_id (Optional[UUID]): The journey ID (optional).

        Returns:
            Visualization: The created Visualization object.

        Raises:
            ValueError: If step_id is missing.
        """
        if step_id is None:
            raise ValueError("step_id must be provided and cannot be None.")

        data_payload: dict[str, Any]
        if isinstance(visualization_output, dict):
            data_payload = visualization_output
        else:
            data_payload = {
                "visualization_output": visualization_output,
                "content": visualization_output,
            }

        visualization = Visualization(
            message_id=message_id,
            visualization_type=visualization_type,
            data=data_payload,
            raw_output=raw_output or {},
            step_id=step_id,
            doc_id=self.build_doc_id(step_id),
            journey_id=journey_id,
        )
        self.db.add(visualization)
        self.db.commit()
        self.db.refresh(visualization)

        return visualization

    def save_edited_visualization(
        self,
        *,
        step_id: UUID,
        content: str,
        client_version: int,
        tenant_id: str,
        user_id: str,
        journey_id: Optional[UUID] = None,
        message_id: Optional[UUID] = None,
        doc_state: Optional[str] = None,
        visualization_type: str = "markdown",
    ) -> Visualization:
        """Persist an append-only visualization snapshot for edited markdown.

        Day-1 scaffold behavior:
        - Computes the next version from the latest snapshot for the step/type.
        - Inserts a new row (never updates existing rows).
        - Stores optional serialized collaborative state in raw_output metadata.
        """
        self._acquire_snapshot_lock(step_id=step_id, visualization_type=visualization_type)

        latest_statement = (
            select(Visualization)
            .where(
                Visualization.step_id == step_id,
                Visualization.visualization_type == visualization_type,
            )
            .order_by(
                desc(getattr(Visualization, "created_at")),
                desc(getattr(Visualization, "version")),
                desc(getattr(Visualization, "visualization_id")),
            )
        )
        latest_row = self.db.exec(latest_statement).first()

        latest_version = int(getattr(latest_row, "version", 0) or 0)
        next_version = latest_version + 1

        try:
            edited_by_uuid = UUID(str(user_id))
        except (TypeError, ValueError):
            edited_by_uuid = None

        snapshot_raw_output: dict[str, Any] = {
            "tenant_id": tenant_id,
            "client_version": client_version,
            "server_base_version": latest_version,
            "version": next_version,
        }
        if doc_state:
            snapshot_raw_output["doc_state"] = doc_state
            snapshot_raw_output["yjs_snapshot"] = doc_state

        visualization = Visualization(
            message_id=message_id,
            journey_id=journey_id,
            step_id=step_id,
            doc_id=self.build_doc_id(step_id),
            visualization_type=visualization_type,
            version=next_version,
            edited_by=edited_by_uuid,
            data={"visualization_output": content, "content": content},
            raw_output=snapshot_raw_output,
        )
        self.db.add(visualization)

        # On successful save path, ensure owner is represented in journey_collaborator
        # for this step (idempotent; adds only when missing).
        ensure_owner_registered_as_step_collaborator(
            self.db,
            step_id=step_id,
            tenant_id=tenant_id,
            user_id=user_id,
        )

        self.db.commit()
        self.db.refresh(visualization)

        return visualization

    def get_latest_visualization_by_step_id(self, step_id: UUID):
        statement = select(Visualization).where(Visualization.step_id == step_id).order_by(desc(getattr(Visualization, "created_at")))
        result = self.db.exec(statement)
        visualization = result.first()
        if not visualization:
            return None
        return {
            "visualization": visualization,
            "step_id": getattr(visualization, "step_id", None),
            "journey_id": getattr(visualization, "journey_id", None)
        }

    def get_all_visualizations_by_step_id(
        self, 
        step_id: UUID, 
        tenant_id: Optional[str] = None,
        user_id: Optional[str] = None,
        journey_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
    ):
        """
        Retrieve the latest visualization for each visualization_type for a given step_id.
        Returns at most one visualization per type (e.g., latest HTML, latest Markdown).
        Ordered by created_at descending.

        If tenant_id and user_id are provided, scopes the query to ensure the step belongs
        to the authenticated user by joining through ConversationHistory.

        Args:
            step_id (UUID): The step ID to fetch visualizations for.
            tenant_id (Optional[str]): The tenant_id of the authenticated user (for authorization).
            user_id (Optional[str]): The user_id of the authenticated user (for authorization).

        Returns:
            List of the latest visualization per type with step_id and journey_id, or empty list if not found.
        """
        # Select all visualizations for the step, newest rows first so dedup keeps the latest per type.
        statement = select(Visualization).where(Visualization.step_id == step_id)

        # If tenant_id and user_id are provided, enforce authorization:
        # - journey owners can read directly
        # - non-owners must be project team members for the step's project
        if tenant_id is not None and user_id is not None:
            if journey_id is None or project_id is None:
                context = resolve_step_context(
                    self.db,
                    step_id=step_id,
                    tenant_id=tenant_id,
                )
                if journey_id is None and context is not None:
                    journey_id = context.journey_id
                if project_id is None and context is not None:
                    project_id = context.project_id

            is_owner = is_user_journey_owner(
                self.db,
                user_id=user_id,
                tenant_id=tenant_id,
                journey_id=journey_id,
            )

            if not is_owner:
                if not is_user_in_project_team(
                    self.db,
                    user_id=user_id,
                    tenant_id=tenant_id,
                    project_id=project_id,
                ):
                    return []

            # Tenant boundary enforcement for returned rows.
            statement = (
                statement
                .outerjoin(ConversationHistory, Visualization.message_id == ConversationHistory.message_id)
                .outerjoin(Journey, Visualization.journey_id == Journey.journey_id)
                .where(
                    or_(
                        ConversationHistory.tenant_id == tenant_id,
                        Journey.tenant_id == tenant_id,
                    )
                )
            )

        statement = statement.order_by(
            desc(Visualization.created_at),
            desc(Visualization.version),
            desc(Visualization.visualization_id),
        )

        result = self.db.exec(statement)
        all_visualizations = result.all()

        if not all_visualizations:
            return []

        # Deduplicate after ordering so each type keeps only its newest persisted snapshot.
        seen_types = set()
        latest_per_type = []
        for viz in all_visualizations:
            viz_type = getattr(viz, "visualization_type", None)
            if viz_type not in seen_types:
                seen_types.add(viz_type)
                latest_per_type.append(
                    {
                        "visualization": viz,
                        "step_id": getattr(viz, "step_id", None),
                        "journey_id": getattr(viz, "journey_id", None)
                    }
                )

        return latest_per_type

    def get_visualizations_for_step_and_journey(
        self,
        *,
        step_id: UUID,
        journey_id: UUID,
    ) -> list[dict]:
        """Return the latest visualization per type for a given step + journey.

        Uses PostgreSQL ``DISTINCT ON`` to resolve the best row per
        ``visualization_type`` entirely in the database — no Python-side
        deduplication loop needed.

        Selection priority within each type group (highest wins):
          1. Highest ``version``  (user-edited snapshots beat the original AI row)
          2. Latest ``created_at`` (tiebreaker between rows at the same version)
          3. Largest ``visualization_id`` (UUID tiebreaker for identical timestamps)

        Rows where ``journey_id IS NULL`` are included to cover IH-backfilled rows
        that were written before ``journey_id`` was reliably populated.

        ``mcp-ui`` type is excluded — those rows are journey-scoped, may have
        ``step_id = NULL``, and are served by a separate endpoint.

        Authorization must be enforced by the caller before invoking this method.

        Args:
            step_id: UUID of the step.
            journey_id: UUID of the journey (from the request path).

        Returns:
            List of dicts: [{"visualization": Visualization, "step_id": ..., "journey_id": ...}]
            Empty list when no matching rows exist.
        """
        statement = (
            select(Visualization)
            .where(
                Visualization.step_id == step_id,
                or_(
                    Visualization.journey_id == journey_id,
                    Visualization.journey_id == None,  # noqa: E711
                ),
                Visualization.visualization_type != "mcp-ui",
            )
            .distinct(Visualization.visualization_type)
            .order_by(
                Visualization.visualization_type,
                desc(Visualization.version),
                desc(Visualization.created_at),
                desc(Visualization.visualization_id),
            )
        )

        rows = self.db.exec(statement).all()
        return [
            {
                "visualization": viz,
                "step_id": viz.step_id,
                "journey_id": viz.journey_id,
            }
            for viz in rows
        ]

    def get_visualizations_for_step(self, *, step_id: UUID) -> list[dict]:
        """Return the latest visualization per type for a step, regardless of journey_id.

        Used as a fallback when ``get_visualizations_for_step_and_journey`` returns
        empty — covers rows written under a different ``journey_id`` (e.g. the user
        opened a new chat session for the same workflow, receiving a new journey UUID,
        while the visualization was originally persisted under the previous journey).

        Authorization must be enforced by the caller before invoking this method.
        ``mcp-ui`` rows are excluded (journey-scoped, served by a separate endpoint).
        """
        statement = (
            select(Visualization)
            .where(
                Visualization.step_id == step_id,
                Visualization.visualization_type != "mcp-ui",
            )
            .distinct(Visualization.visualization_type)
            .order_by(
                Visualization.visualization_type,
                desc(Visualization.version),
                desc(Visualization.created_at),
                desc(Visualization.visualization_id),
            )
        )
        rows = self.db.exec(statement).all()
        return [
            {
                "visualization": viz,
                "step_id": viz.step_id,
                "journey_id": viz.journey_id,
            }
            for viz in rows
        ]

    def save_reverse_engineering_visualization(
        self,
        *,
        step_id: UUID,
        markdown_content: str,
        source_type: str,
        repo_id: Optional[str],
        branch: str,
        repo_url: str,
        run_id: str,
        tenant_id: str,
        journey_id: Optional[UUID] = None,
    ) -> "Visualization":
        """Save reverse engineering markdown with metadata.

        Args:
            step_id: The step UUID to attach visualization to
            markdown_content: LLM-converted markdown content
            source_type: "gitlab" or "github"
            repo_id: Repository ID or namespace/project
            branch: Branch/ref name
            repo_url: Full repository URL
            run_id: Reverse engineering run ID for traceability
            tenant_id: Tenant ID for audit metadata
            journey_id: Optional journey ID

        Returns:
            Visualization: Saved visualization object
        """
        metadata = {
            "source_type": source_type,
            "repo_id": repo_id,
            "branch": branch,
            "repoUrl": repo_url,
            "runId": run_id,
        }

        visualization = Visualization(
            step_id=step_id,
            journey_id=journey_id,
            doc_id=self.build_doc_id(step_id),
            visualization_type="reverse-engineering",
            version=1,
            data={"visualization_output": markdown_content},
            raw_output={
                "reverse_metadata": metadata,
                "tenant_id": tenant_id,
                "client_version": 0,
            },
        )
        self.db.add(visualization)
        self.db.commit()
        self.db.refresh(visualization)
        return visualization

    # ------------------------------------------------------------------
    # MCP UI visualizations (canvas_view events)
    # ------------------------------------------------------------------
    MCP_UI_VISUALIZATION_TYPE = "mcp-ui"

    def save_mcp_ui_visualization(
        self,
        *,
        ui_payload: dict,
        raw_event: Optional[dict] = None,
        journey_id: Optional[UUID] = None,
        step_id: Optional[UUID] = None,
        message_id: Optional[UUID] = None,
    ) -> Visualization:
        """Persist a single canvas MCP UI payload to the ``visualization`` table.

        ``ui_payload`` is the rendered MCP UI dict (responseType/uiKind/data) the
        FE will pass into :class:`McpPrimitiveDispatch`. ``raw_event`` is the
        original agent ``canvas_view`` event preserved for debugging.

        ``step_id`` is optional: not every canvas_view event corresponds to a
        specific step (e.g. quickActions emitted between steps). The DB column
        permits NULL.
        """
        visualization = Visualization(
            message_id=message_id,
            journey_id=journey_id,
            step_id=step_id,
            doc_id=self.build_doc_id(step_id) if step_id else None,
            visualization_type=self.MCP_UI_VISUALIZATION_TYPE,
            version=1,
            data=ui_payload,
            raw_output=raw_event or {},
        )
        self.db.add(visualization)
        self.db.commit()
        self.db.refresh(visualization)
        return visualization

    def list_mcp_ui_for_journey(
        self,
        *,
        journey_id: UUID,
    ) -> list[Visualization]:
        """Return all mcp-ui visualizations for a journey, oldest first.

        Used by the FE to hydrate ``useCanvasStore`` on session resume so the
        canvas history (back/forward navigation) survives reloads.
        """
        statement = (
            select(Visualization)
            .where(
                Visualization.journey_id == journey_id,
                Visualization.visualization_type == self.MCP_UI_VISUALIZATION_TYPE,
            )
            .order_by(getattr(Visualization, "created_at"))
        )
        return list(self.db.exec(statement).all())
