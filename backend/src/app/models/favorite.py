from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, model_validator


class FavoriteRequest(BaseModel):
    """Request body for favorites toggle endpoints.

    - entity_type = 'project'      ??? supply project_id
    - entity_type = 'chat_session' ??? supply chat_session_id
    - entity_type = 'agent'        ??? supply agent_id
    - entity_type = 'tool'         ??? supply tool_id
    - flag = True  ??? add to favourites
    - flag = False ??? remove from favourites
    """

    model_config = ConfigDict(populate_by_name=True)

    entity_type: Annotated[
        Literal["project", "chat_session", "agent", "tool"],
        Field(
            validation_alias=AliasChoices("entity_type", "entityType"),
            serialization_alias="entityType",
        ),
    ] = "project"
    project_id: Annotated[
        UUID | None,
        Field(
            validation_alias=AliasChoices("project_id", "projectId"),
            serialization_alias="projectId",
        ),
    ] = None
    chat_session_id: Annotated[
        UUID | None,
        Field(
            validation_alias=AliasChoices("chat_session_id", "chatSessionId"),
            serialization_alias="chatSessionId",
        ),
    ] = None
    agent_id: Annotated[
        UUID | None,
        Field(
            validation_alias=AliasChoices("agent_id", "agentId"),
            serialization_alias="agentId",
        ),
    ] = None
    tool_id: Annotated[
        UUID | None,
        Field(
            validation_alias=AliasChoices("tool_id", "toolId"),
            serialization_alias="toolId",
        ),
    ] = None
    flag: bool

    @model_validator(mode="after")
    def _validate_entity_id(self) -> "FavoriteRequest":
        if self.entity_type == "project" and self.project_id is None:
            raise ValueError("project_id is required when entity_type is 'project'")
        # Backwards-compat: some legacy clients stored the chat session UUID
        # in `project_id`. If `entity_type` is 'chat_session' and
        # `chat_session_id` is missing, accept a non-null `project_id` as a
        # fallback and normalize the request by moving it into
        # `chat_session_id` so downstream logic sees a single canonical field.
        if self.entity_type == "chat_session" and self.chat_session_id is None:
            if self.project_id is not None:
                self.chat_session_id = self.project_id
                self.project_id = None
            else:
                raise ValueError(
                    "chat_session_id is required when entity_type is 'chat_session'"
                )
        if self.entity_type == "agent" and self.agent_id is None:
            raise ValueError("agent_id is required when entity_type is 'agent'")
        if self.entity_type == "tool" and self.tool_id is None:
            raise ValueError("tool_id is required when entity_type is 'tool'")
        return self


class FavoriteResponse(BaseModel):
    """Response for a favourite record.

    is_favorite=False means the record was removed (unfavourited).
    """

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: UUID | None = None
    entity_type: str
    project_id: UUID | None = None
    chat_session_id: UUID | None = None
    agent_id: UUID | None = None
    tool_id: UUID | None = None
    user_id: str
    is_favorite: bool
    entity_created_at: datetime | None = None
    entity_updated_at: datetime | None = None
    favorite_created_at: datetime | None = None
    title: str | None = None
    description: str | None = None
    client_name: Annotated[
        str | None,
        Field(serialization_alias="client_name"),
    ] = None
    project_name: Annotated[
        str | None,
        Field(serialization_alias="project_name"),
    ] = None
    agent_name: Annotated[
        str,
        Field(serialization_alias="agent_name"),
    ] = ""
    tool_name: Annotated[
        str,
        Field(serialization_alias="tool_name"),
    ] = ""
    rating: str = ""
    price: str = ""


# Backward-compat aliases
ProjectFavoriteRequest = FavoriteRequest
ProjectFavoriteResponse = FavoriteResponse
