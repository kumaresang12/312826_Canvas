from __future__ import annotations
from datetime import datetime
from uuid import UUID
from pydantic import BaseModel
from typing import Literal
from typing import Optional, Dict, List

class VisualizationResponse(BaseModel):
    visualization_id: UUID
    message_id: Optional[UUID]
    journey_id: Optional[UUID] = None
    step_id: Optional[UUID] = None
    doc_id: Optional[str] = None
    visualization_type: str
    version: int = 0
    edited_by: Optional[UUID] = None
    data: Dict
    raw_output: Dict
    created_at: datetime
    ih_response: Optional[Dict] = None

class VisualizationListResponse(BaseModel):
    """Response model for list of visualizations (e.g., HTML and Markdown for same step)."""
    visualizations: List[VisualizationResponse]


class CollaboratorInfo(BaseModel):
    collab_id: Optional[UUID] = None
    user_id: str
    user_name: str
    collab_status: str


class VisualizationEditPermissionResponse(BaseModel):
    step_id: UUID
    can_edit: bool
    edit_mode: str
    can_manage: bool
    collab_id: Optional[UUID] = None
    reason: Optional[str] = None
    collaborators: Optional[List[CollaboratorInfo]] = None

class VisualizationCreateRequest(BaseModel):
    message_id: UUID
    journey_id: UUID
    step_id: UUID
    html_output: str
    raw_output: Optional[Dict] = None
    visualization_type: str = "markdown"


class VisualizationEditRequest(BaseModel):
    content: str
    version: int = 0
    doc_state: Optional[str] = None
    doc_id: Optional[str] = None
    journey_id: Optional[UUID] = None
    message_id: Optional[UUID] = None
    final_submit: bool = False


class CollabInvitee(BaseModel):
    user_id: str
    collab_role: str = "viewer"


class CollabInviteRequest(BaseModel):
    invitees: List[CollabInvitee]


class CollabInviteResult(BaseModel):
    collab_id: Optional[UUID] = None
    user_id: str
    collab_role: str
    collab_status: str
    detail: Optional[str] = None


class CollabInviteResponse(BaseModel):
    step_id: UUID
    journey_id: Optional[UUID] = None
    project_id: Optional[UUID] = None
    invitees: List[CollabInviteResult]


class CollabInviteDecisionRequest(BaseModel):
    response: Literal["accept", "decline"]


class CollabInviteDecisionResponse(BaseModel):
    collab_id: UUID
    step_id: Optional[UUID] = None
    journey_id: Optional[UUID] = None
    project_id: Optional[UUID] = None
    user_id: str
    collab_status: str
    message: str


class CollabRevokeResponse(BaseModel):
    collab_id: UUID
    step_id: Optional[UUID] = None
    journey_id: Optional[UUID] = None
    project_id: Optional[UUID] = None
    user_id: str
    collab_status: str
    chat_sessions_removed: int
    message: str
