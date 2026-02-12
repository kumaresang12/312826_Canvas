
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
        chat_id: Optional[str],
        message_id: UUID,
        visualization_output: str,
        raw_output: Optional[dict] = None,
        visualization_type: str = "html",
        step_id: Optional[UUID] = None,
        journey_id: Optional[UUID] = None
    ) -> Visualization:
        """
        Store a visualization output for a given message.

        Args:
            chat_id (Optional[str]): The chat session ID. If provided, validates the message belongs to this chat.
            message_id (UUID): The message ID to associate the visualization with.
            visualization_output (str): The visualization output to store.
            raw_output (Optional[dict]): The raw output data (default: empty dict).
            visualization_type (str): The type of visualization (default: 'html').
            step_id (Optional[UUID]): The step ID (required, must be provided by caller).
            journey_id (Optional[UUID]): The journey ID (optional, fetched from ConversationHistory if not provided).

        Returns:
            Visualization: The created Visualization object.

        Raises:
            ValueError: If message_id is invalid, chat_id does not match, step_id is missing, or journey_id is missing.
        """
        message = self.db.get(ConversationHistory, message_id)
        if not message:
            raise ValueError(f"No ConversationHistory found for message_id: {message_id}")

        # Validate chat_id if provided
        message_chat_id = getattr(message, "chat_id", None)
        if chat_id is not None and message_chat_id != chat_id:
            raise ValueError(f"chat_id '{chat_id}' does not match message's chat_id '{message_chat_id}'")

        # Require step_id from user
        if step_id is None:
            raise ValueError("step_id must be provided and cannot be None.")

        # Fetch journey_id from ConversationHistory if not provided
        if journey_id is None:
            journey_id = getattr(message, "journey_id", None)
        if not journey_id:
            raise ValueError("journey_id must be present for the message (either provided or in ConversationHistory).")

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

    def get_latest_visualization_by_message_id(self, message_id: UUID):
        statement = select(Visualization).where(Visualization.message_id == message_id).order_by(desc(getattr(Visualization, "created_at")))
        result = self.db.exec(statement)
        visualization = result.first()
        if not visualization:
            return None
        return {
            "visualization": visualization,
            "step_id": getattr(visualization, "step_id", None),
            "journey_id": getattr(visualization, "journey_id", None)
        }

    def get_visualization_output_by_message_id(self, message_id: UUID) -> Optional[str]:
        result = self.get_latest_visualization_by_message_id(message_id)
        if result and result["visualization"] and hasattr(result["visualization"], "data"):
            return result["visualization"].data.get("visualization_output", None)
        return None
