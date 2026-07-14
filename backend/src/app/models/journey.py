from __future__ import annotations
from datetime import datetime
from enum import Enum
from typing import Any, Optional
from uuid import UUID
from pydantic import BaseModel, Field, model_validator

class JourneyStatus(str, Enum):
    DRAFT = "DRAFT"
    PUBLISHED = "PUBLISHED"
    ARCHIVED = "ARCHIVED"
    APPROVED = "APPROVED"
    EXECUTION_STARTED = "execution_started"
    EXECUTION_PAUSED = "execution_paused"
    EXECUTION_COMPLETED = "execution_completed"
    EXECUTION_FAILED = "execution_failed"


class JourneyReconnectSource(str, Enum):
    CANVAS = "canvas"
    CHAT_PANEL = "chat_panel"

class JourneyResponse(BaseModel):
    journey_id: UUID
    project_id: UUID
    status: JourneyStatus
    created_at: datetime
    updated_at: datetime | None = None

class JourneyCreateResponse(JourneyResponse):
    initial_draft: str


class JourneyCreateRequest(BaseModel):
    """Request body for creating a journey."""
    chat_id: str
    flow_json: dict | None = None


class JourneyDraftResponse(BaseModel):
    draft_id: UUID
    journey_id: UUID
    project_id: UUID
    user_id: str | None = None
    flow_json: dict[str, Any] = Field(default_factory=dict)
    flow_metadata: dict[str, Any] = Field(default_factory=dict)
    version: int
    status: str
    is_auto_save: bool
    locked_by: str | None = None
    lock_expires_at: datetime | None = None
    updated_at: datetime
    draft_number: int | None = None
    is_latest: bool = False

class JourneyUpdateDraftRequest(BaseModel):
    flow_json: dict[str, Any] | None = None
    flow_metadata: dict[str, Any] | None = None
    # User might want to update other fields, but these are the main ones for autosave
    class Config:
        json_schema_extra = {
            "example": {
                "flow_json": {
                    "workflow_title": "",
                    "phases": [
                        {
                            "phase_index": "",
                            "phase_title": "",
                            "phase_desc": "",
                            "subphases": [
                                {
                                    "subphase_index": "",
                                    "subphase_title": "",
                                    "subphase_desc": "",
                                    "agentName": ""
                                }
                            ]
                        }
                    ]
                },
                "flow_metadata": {}
            }
        }


class JourneyUpdateDraftRequiredRequest(BaseModel):
    flow_json: dict[str, Any]
    flow_metadata: dict[str, Any] | None = None
    model: str | None = None

class JourneyVersionCreateRequest(BaseModel):
    draft_id: UUID | None = None
    label: str | None = None

class JourneyVersionResponse(BaseModel):
    journey_version_id: UUID
    journey_id: UUID
    draft_id: UUID | None = None
    version_number: int
    execution_payload: dict[str, Any]
    snapshot_json: dict[str, Any]
    parent_version_id: UUID | None = None
    created_by: str | None = None
    created_at: datetime
    label: str | None = None
    anchor_sequence: int | None = None

class JourneyRestoreVersionResponse(BaseModel):
    version_id: UUID
    journey_version_id: UUID
    version_number: int
    flow_json: dict[str, Any]
    execution_payload: dict[str, Any]
    anchor_sequence: int
    label: str | None = None

class JourneyHistoryGap(BaseModel):
    anchor_sequence: int
    hidden_count: int

class JourneyHistoryResponse(BaseModel):
    messages: list[dict[str, Any]]
    mode: str  # "oc" | "version"
    gap: JourneyHistoryGap | None = None

class JourneyTemplateBuyerPersonaItem(BaseModel):
    group: str
    cxo_level: list[str] = Field(default_factory=list)
    vp_level: list[str] = Field(default_factory=list)    

class TemplateType(str, Enum):
    JOURNEY = "journey"
    PROMPT = "prompt"


class TemplateMode(str, Enum):
    ASK = "ask"
    AGENT = "agent"


class JourneyTemplateRequest(BaseModel):
    draft_id: Optional[UUID] = None
    template_title: str
    template_prompt: str
    mode: TemplateMode = TemplateMode.ASK
    role: list[str]
    buyer_persona: list[JourneyTemplateBuyerPersonaItem]
    industry: list[str]
    template_type: TemplateType

    @model_validator(mode="after")
    def check_draft_id_required(self):
        if self.template_type == TemplateType.JOURNEY and not self.draft_id:
            raise ValueError("draft_id is required to create a journey template")
        if self.template_type == TemplateType.PROMPT and self.draft_id:
            raise ValueError("draft_id is not allowed when template_type is prompt")
        return self
class JourneyTemplateDraftRequest(BaseModel):
    template_id: UUID
    chat_id: UUID
    model: str | None = None


class PromptTemplateSeedResponse(BaseModel):
    source_path: str
    total: int
    inserted: int
    skipped: int
    skipped_objects: list[dict[str, Any]] = Field(default_factory=list)
    dry_run: bool
    message: str

class JourneyStepExecutionRequest(BaseModel):
    chat_id: UUID
    journey_id: UUID
    steps: list[str]
    model: str | None = None


class JourneyReconnectStreamRequest(BaseModel):
    source: JourneyReconnectSource = Field(
        description="Execution trigger origin used to choose the correct IH reconnect stream endpoint.",
    )


class IHJourneyStatusResponse(BaseModel):
    journey_id: str
    status: str
    current_step: Optional[str] = None
    steps_completed: int = 0
    steps_failed: int = 0
    steps_skipped: int = 0
    total_steps: int = 0
    awaiting_selection: bool = False
    awaiting_approval_for: Optional[str] = None


class BackfillCompletedStepsResponse(BaseModel):
    backfilled_steps: list[str] = Field(default_factory=list)
    remaining_steps: list[str] = Field(default_factory=list)
    ih_status: str