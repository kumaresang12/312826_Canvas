from __future__ import annotations
from datetime import datetime
from enum import Enum
from typing import Any, Optional
from uuid import UUID
from pydantic import BaseModel, Field, field_validator, model_validator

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
    preferred_language: str | None = None

class JourneyVersionCreateRequest(BaseModel):
    draft_id: UUID | None = None
    label: str | None = None
    source_version_id: UUID | None = None

class JourneyVersionResponse(BaseModel):
    journey_version_id: UUID
    journey_id: UUID
    draft_id: UUID | None = None
    version_seq: int
    execution_payload: dict[str, Any]
    snapshot_json: dict[str, Any]
    parent_version_id: UUID | None = None
    created_by: str | None = None
    tenant_id: str | None = None
    created_at: datetime
    label: str | None = None
    anchor_msg_seq: int | None = None
    anchor_message_id: UUID | None = None
    active_version_id: UUID | None = None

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


class TemplateVisibility(str, Enum):
    PRIVATE = "private"
    PUBLIC = "public"


class TemplateStatus(str, Enum):
    PUBLISHED = "published"
    PENDING_APPROVAL = "pending_approval"
    PENDING_REMOVAL = "pending_removal"
    DISABLED = "disabled"
    REJECTED = "rejected"


class JourneyTemplateRequest(BaseModel):
    draft_id: Optional[UUID] = None
    # The source journey version selected by the creator.  ``draft_id`` remains
    # for backwards compatibility and to identify the source journey, but a
    # journey template must be copied from this immutable version snapshot when
    # one is available.
    source_journey_version_id: Optional[UUID] = None
    template_name: str = Field(..., min_length=1)
    template_description: str = Field(..., min_length=1)
    mode: TemplateMode = TemplateMode.ASK
    role: list[str] = Field(default_factory=list)  # seller persona
    buyer_persona: list[JourneyTemplateBuyerPersonaItem] = Field(default_factory=list)
    industry: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    ticket_type: list[str] | None = None
    tower: list[str] | None = None
    sub_type: list[str] | None = None
    tech_cluster: list[str] | None = None
    compliance: list[str] | None = None
    environment: list[str] | None = None
    support_tier: list[str] | None = None
    criticality: list[str] | None = None
    geography: list[str] | None = None
    autonomy_gate: list[str] | None = None
    template_type: TemplateType
    visibility: TemplateVisibility
    approver_id: Optional[str] = None
    approver_name: Optional[str] = None
    status: TemplateStatus = TemplateStatus.PUBLISHED

    @model_validator(mode="after")
    def check_draft_id_required(self):
        if self.template_type == TemplateType.JOURNEY and not self.draft_id:
            raise ValueError("draft_id is required to create a journey template")
        if self.template_type == TemplateType.PROMPT and self.draft_id:
            raise ValueError("draft_id is not allowed when template_type is prompt")
        return self
    
    # Status is always set server-side based on visibility — never trust client value
    @model_validator(mode="after")
    def set_status_based_on_visibility(self):
        if self.visibility == TemplateVisibility.PUBLIC:
            self.status = TemplateStatus.PENDING_APPROVAL
        else:
            self.status = TemplateStatus.PUBLISHED
        return self
    
    @model_validator(mode="after")
    def check_approver_required_for_public(self):
        if self.visibility == TemplateVisibility.PUBLIC:
            if not self.approver_id:
                raise ValueError("approver_id is required when visibility is public")
            if not self.approver_name:
                raise ValueError("approver_name is required when visibility is public")
        return self
    

class JourneyTemplateDraftRequest(BaseModel):
    template_id: UUID
    chat_id: UUID
    model: str | None = None


# class PromptTemplateSeedResponse(BaseModel):
#     source_path: str
#     total: int
#     inserted: int
#     skipped: int
#     skipped_objects: list[dict[str, Any]] = Field(default_factory=list)
#     dry_run: bool
#     message: str


SUPPORTED_PROMPT_LANGUAGES = {"en", "es", "fr", "de", "it", "pt", "ja", "zh"}


class StaticPromptSeedItem(BaseModel):
    prompt_key: str = Field(..., min_length=1)
    template_title: str = Field(..., min_length=1)
    template_description: Optional[str] = None
    template_prompt: str = Field(..., min_length=1)
    mode: TemplateMode = TemplateMode.ASK
    role: list[str] = Field(default_factory=list)
    buyer_persona: list[JourneyTemplateBuyerPersonaItem] = Field(default_factory=list)
    industry: list[str] = Field(default_factory=list)
    language: str = Field(..., min_length=1)

    @field_validator("language")
    @classmethod
    def normalize_language(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in SUPPORTED_PROMPT_LANGUAGES:
            raise ValueError(f"Unsupported language: {value}")
        return normalized

    @field_validator("prompt_key")
    @classmethod
    def normalize_prompt_key(cls, value: str) -> str:
        return value.strip()


class StaticPromptSeedResponse(BaseModel):
    total: int
    inserted: int
    updated: int
    skipped: int
    skipped_objects: list[dict[str, Any]] = Field(default_factory=list)
    dry_run: bool
    message: str


class JourneyStepExecutionRequest(BaseModel):
    chat_id: UUID
    journey_id: UUID
    steps: list[str]
    model: str | None = None
    preferred_language: str | None = None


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


# ---------------------------------------------------------------------------
# Admin flow — request / response models
# ---------------------------------------------------------------------------

class TemplateApproveRequest(BaseModel):
    comment: Optional[str] = Field(
        default=None,
        description="Optional comments from the approver (stored as approver_comments)",
    )


class TemplateRequestRemovalRequest(BaseModel):
    comment: Optional[str] = Field(
        default=None,
        description="Optional comment from the creator explaining why they want the template removed",
    )


class TemplateDenyRequest(BaseModel):
    comment: str = Field(..., min_length=1, description="Reason for rejection (required)")


class TemplateDisableRequest(BaseModel):
    reason: str = Field(..., min_length=1, description="Reason for disabling the template (required)")


class TemplatePublishForReviewRequest(BaseModel):
    """Optional body for re-publishing a template for review.
    
    approver_id / approver_name can be changed on re-submission.
    If omitted, the existing approver on the template is used.
    """
    approver_id: Optional[str] = None
    approver_name: Optional[str] = None


class TemplateDuplicateCheckTags(BaseModel):
    ticket_type: list[str] = Field(default_factory=list)
    tower: list[str] = Field(default_factory=list)
    sub_type: list[str] = Field(default_factory=list)
    tech_cluster: list[str] = Field(default_factory=list)
    compliance: list[str] = Field(default_factory=list)
    environment: list[str] = Field(default_factory=list)
    support_tier: list[str] = Field(default_factory=list)
    criticality: list[str] = Field(default_factory=list)
    geography: list[str] = Field(default_factory=list)
    autonomy_gate: list[str] = Field(default_factory=list)


class TemplateDuplicateCheckTemplate(BaseModel):
    template_name: str
    template_description: str
    tags: TemplateDuplicateCheckTags = Field(default_factory=TemplateDuplicateCheckTags)


class TemplateDuplicateCheckRequest(BaseModel):
    """Payload for checking whether a similar template already exists in EM."""
    template: TemplateDuplicateCheckTemplate


class TemplateAdminActionResponse(BaseModel):
    template_id: UUID
    status: str
    approved_journey_version_id: Optional[UUID] = None
    pending_journey_version_id: Optional[UUID] = None


class TemplateBusinessContextTagResponse(BaseModel):
    tag: str
    values: list[str]
