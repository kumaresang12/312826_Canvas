
from typing import Optional
from uuid import UUID
from sqlmodel import Session, select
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
        visualization_type: str = "html",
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

    def get_visualization_output_by_step_id(self, step_id: UUID) -> Optional[str]:
        """
        Retrieve only the visualization output string for a given step_id.

        Args:
            step_id (UUID): The step ID to fetch the visualization output for.

        Returns:
            Optional[str]: The visualization output string, or None if not found.
        """
        result = self.get_latest_visualization_by_step_id(step_id)
        if result and result["visualization"] and hasattr(result["visualization"], "data"):
            return result["visualization"].data.get("visualization_output", None)
        return None
