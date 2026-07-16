from __future__ import annotations

from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


def parse_worklist_task_type(value: object) -> WorklistTaskType:
    if isinstance(value, WorklistTaskType):
        return value

    normalized = str(value).strip().lower().replace("_", " ")
    task_type_aliases = {
        "review": WorklistTaskType.REVIEW,
        "approve": WorklistTaskType.APPROVE,
        "provide input": WorklistTaskType.PROVIDE_INPUT,
    }

    try:
        return task_type_aliases[normalized]
    except KeyError as exc:
        raise ValueError(
            "Invalid task type. Allowed values: review, approve, provide input"
        ) from exc


class WorklistTaskType(str, Enum):
    REVIEW = "Review"
    APPROVE = "Approve"
    PROVIDE_INPUT = "Provide Input"


class WorklistTaskStatus(str, Enum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"


class WorklistSortField(str, Enum):
    ASSIGNED_AT = "assigned_at"
    PROJECT_NAME = "project_name"
    CLIENT_NAME = "client_name"
    STEP_NAME = "step_name"
    TASK_TYPE = "task_type"


class SortOrder(str, Enum):
    ASC = "asc"
    DESC = "desc"


class TemplateApproverSortField(str, Enum):
    TEMPLATE_NAME = "template_name"
    SOURCE_TYPE = "source_type"
    TYPE = "type"
    CREATED_BY = "created_by"
    CREATED_ON = "created_on"
    STATUS = "status"


class WorklistTaskListQuery(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    q: str | None = Field(default=None, max_length=255)
    project_ids: list[str] = Field(default_factory=list)
    clients: list[str] = Field(default_factory=list)
    task_types: list[WorklistTaskType] = Field(default_factory=list)
    status: WorklistTaskStatus | None = None
    sort_by: WorklistSortField = WorklistSortField.ASSIGNED_AT
    sort_order: SortOrder = SortOrder.DESC
    limit: int = Field(default=20, ge=1, le=100)
    offset: int = Field(default=0, ge=0)

    @field_validator("project_ids", "clients", mode="before")
    @classmethod
    def _normalize_string_list(cls, value: object) -> list[str]:
        if value is None:
            return []

        raw_values = value if isinstance(value, list) else [value]
        normalized: list[str] = []

        for raw in raw_values:
            if raw is None:
                continue
            parts = str(raw).split(",")
            for part in parts:
                trimmed = part.strip()
                if trimmed:
                    normalized.append(trimmed)

        return normalized


class TemplateApproverWorklistQuery(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    q: str | None = Field(default=None, max_length=255)
    source_types: list[str] = Field(default_factory=list)
    types: list[str] = Field(default_factory=list)
    statuses: list[str] = Field(default_factory=list)
    sort_by: TemplateApproverSortField = TemplateApproverSortField.CREATED_ON
    sort_order: SortOrder = SortOrder.DESC
    limit: int = Field(default=20, ge=1, le=100)
    offset: int = Field(default=0, ge=0)

    @field_validator("source_types", "types", "statuses", mode="before")
    @classmethod
    def _normalize_filter_list(cls, value: object) -> list[str]:
        if value is None:
            return []

        raw_values = value if isinstance(value, list) else [value]
        normalized: list[str] = []

        for raw in raw_values:
            if raw is None:
                continue
            parts = str(raw).split(",")
            for part in parts:
                trimmed = part.strip()
                if trimmed:
                    normalized.append(trimmed)

        return normalized


class WorklistTaskResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    task_id: UUID
    user_id: str | None = None
    project_id: UUID | None = None
    journey_id: UUID | None = None
    step_id: str | None = None
    chat_id: UUID | None = None
    project_name: str
    client_name: str | None = None
    phase: WorklistPhaseResponse | None = None
    step_name: str
    task_type: WorklistTaskType
    task_status: WorklistTaskStatus
    task_category: str | None = None
    template_id: UUID | None = None
    due_date: datetime | None = None
    message: str | None = None
    completed: bool | None = None
    assigned_at: datetime
    completed_at: datetime | None = None


class WorklistAssigneeResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    task_id: UUID
    user_id: str
    task_type: str
    status: str
    due_date: datetime | None = None
    message: str | None = None
    completed: bool
    completed_at: datetime | None = None


class WorklistTaskListResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    tasks: list[WorklistTaskResponse]
    total: int
    total_tasks: int
    total_completed_task: int = 0
    total_pending_task: int = 0
    limit: int
    offset: int
    has_more: bool


class WorklistFiltersResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    project_names: list[str]
    client_names: list[str]
    task_types: list[WorklistTaskType]
    total: int


class WorklistTaskStatusResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    task_id: UUID
    status: WorklistTaskStatus
    completed_at: datetime | None = None


class WorklistTaskChatResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    task_id: UUID
    chat_id: UUID | None = None


class TemplateApproverWorklistItemResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    task_id: UUID
    template_id: UUID | None = None
    template_name: str
    source_type: str | None = None
    type: str | None = None
    creator_id: str | None = None
    created_by: str | None = None
    created_on: datetime | None = None
    status: str | None = None
    approver_comments: str | None = None
    creator_comments: str | None = None
    task_type: WorklistTaskType


class TemplateApproverWorklistResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    tasks: list[TemplateApproverWorklistItemResponse]
    total: int
    limit: int
    offset: int
    has_more: bool


class WorklistPhaseResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    phase_id: str
    phase_name: str

    @field_validator("phase_id", "phase_name")
    @classmethod
    def strip_phase_values(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Field cannot be empty")
        return value


class WorklistAssigneeCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    task_id: UUID | None = None
    user_id: str = Field(min_length=1, max_length=255)
    task_type: WorklistTaskType
    status: str | None = Field(default="active", max_length=32)
    due_date: datetime | None = None
    message: str | None = Field(default=None, max_length=2000)
    completed: bool | None = None
    completed_at: datetime | None = None

    @field_validator("user_id")
    @classmethod
    def strip_user_id(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Field cannot be empty")
        return value

    @field_validator("task_type", mode="before")
    @classmethod
    def parse_batch_task_type(cls, value: object) -> WorklistTaskType:
        return parse_worklist_task_type(value)

    @field_validator("status", mode="before")
    @classmethod
    def normalize_assignee_status(cls, value: object) -> str | None:
        if value is None:
            return "active"

        normalized = str(value).strip().lower()
        if not normalized:
            return "active"
        if normalized not in {"active", "inactive"}:
            raise ValueError("status must be either 'active' or 'inactive'")
        return normalized

    @field_validator("message", mode="before")
    @classmethod
    def normalize_message(cls, value: object) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip()
        return normalized or None


class WorklistBatchCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    project_id: UUID
    project_name: str | None = Field(default=None, max_length=255)
    journey_id: UUID
    phase: WorklistPhaseResponse
    step_id: str = Field(min_length=1, max_length=255)
    chat_id: UUID | None = None
    step_name: str = Field(min_length=1, max_length=255)
    assignees: list[WorklistAssigneeCreateRequest] = Field(default_factory=list)

    @field_validator("project_name", "step_id", "step_name", mode="before")
    @classmethod
    def strip_optional_text(cls, value: object) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip()
        if not normalized:
            return None
        return normalized

    @field_validator("chat_id", mode="before")
    @classmethod
    def normalize_chat_id(cls, value: object) -> object:
        if value is None:
            return None
        if isinstance(value, str) and not value.strip():
            return None
        return value
