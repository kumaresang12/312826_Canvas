
import logging
from typing import Optional, Any
from uuid import UUID
from sqlmodel import Session, select, or_
from sqlalchemy import desc, text
from app.db.models import Visualization, ConversationHistory, Journey
from app.helpers.authorization_helpers import (
    get_journey_id_linked_to_step,
    get_project_id_linked_to_step,
    is_user_journey_owner,
    is_user_in_project_team,
)
from app.helpers.journey_helpers import (
    ensure_owner_registered_as_step_collaborator,
    invite_step_collaborators as invite_journey_step_collaborators,
)
from app.helpers.notification_helper import fire_collaboration_invited


logger = logging.getLogger(__name__)


class VisualizationService:
    def __init__(self, db_session: Session):
        self.db = db_session

    def invite_step_collaborators(
        self,
        *,
        step_id: UUID,
        tenant_id: str,
        invited_by: str,
        invitees: list[dict],
    ) -> dict[str, Any]:
        raw_results = invite_journey_step_collaborators(
            self.db,
            step_id=step_id,
            tenant_id=tenant_id,
            invited_by=invited_by,
            invitees=invitees,
        )

        journey_id = get_journey_id_linked_to_step(
            self.db,
            step_id=step_id,
            tenant_id=tenant_id,
        )
        project_id = get_project_id_linked_to_step(
            self.db,
            step_id=step_id,
            tenant_id=tenant_id,
        )

        if journey_id is not None and project_id is not None:
            for result in raw_results:
                if result.get("action") not in {"invited_new", "reinvited"}:
                    continue

                invited_user_id = str(result.get("user_id") or "").strip()
                if not invited_user_id:
                    continue

                fire_collaboration_invited(
                    tenant_id=tenant_id,
                    project_id=str(project_id),
                    journey_id=str(journey_id),
                    step_id=str(step_id),
                    collab_id=str(result.get("collab_id")) if result.get("collab_id") else None,
                    invited_user_id=invited_user_id,
                    inviter_user_id=invited_by,
                    inviter_name=invited_by,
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
        user_id: Optional[str] = None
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
            journey_id = get_journey_id_linked_to_step(
                self.db,
                step_id=step_id,
                tenant_id=tenant_id,
            )
            is_owner = is_user_journey_owner(
                self.db,
                user_id=user_id,
                tenant_id=tenant_id,
                journey_id=journey_id,
            )

            if not is_owner:
                project_id = get_project_id_linked_to_step(
                    self.db,
                    step_id=step_id,
                    tenant_id=tenant_id,
                )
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
