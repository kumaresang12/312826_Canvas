
from typing import Optional
from uuid import UUID
from sqlmodel import Session, select, or_
from sqlalchemy import desc
from app.db.models import Visualization, ConversationHistory


class VisualizationService:
    def __init__(self, db_session: Session):
        self.db = db_session

    def store_visual_output(
        self,
        step_id: UUID,
        visualization_output: str,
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

        try:
                from app.helpers.visualization_helpers import infer_visualization_type as _infer

                # For now, force all visualizations to be stored as markdown.
                visualization_type = "markdown"
        except Exception:
            pass

        visualization = Visualization(
            message_id=message_id,
            visualization_type=visualization_type,
            data={"visualization_output": visualization_output},
            raw_output=raw_output or {},
            step_id=step_id,
            journey_id=journey_id,
        )
        self.db.add(visualization)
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
        # Base query: select visualizations for the given step_id
        statement = select(Visualization).where(Visualization.step_id == step_id)
        
        # If tenant_id and user_id are provided, enforce authorization by joining
        # Visualization → ConversationHistory and checking tenant/user match
        if tenant_id is not None and user_id is not None:
            statement = (
                statement
                .outerjoin(ConversationHistory)
                .where(
                    or_(
                        Visualization.message_id == None,
                        (
                            (ConversationHistory.tenant_id == tenant_id) &
                            (ConversationHistory.user_id == user_id)
                        )
                    )
                )
            )
        
        statement = statement.order_by(desc("created_at"))
        
        result = self.db.exec(statement)
        all_visualizations = result.all()
        
        if not all_visualizations:
            return []
        
        # Deduplicate: keep only the latest visualization per type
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

