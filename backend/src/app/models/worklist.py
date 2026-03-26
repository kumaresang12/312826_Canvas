from __future__ import annotations

from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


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


class WorklistTaskListQuery(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    q: str | None = Field(default=None, max_length=255)
    project_id: UUID | None = None
    client: str | None = Field(default=None, max_length=255)
    task_type: WorklistTaskType | None = None
    status: WorklistTaskStatus | None = None
    sort_by: WorklistSortField = WorklistSortField.ASSIGNED_AT
    sort_order: SortOrder = SortOrder.DESC
    limit: int = Field(default=20, ge=1, le=100)
    offset: int = Field(default=0, ge=0)


class WorklistTaskResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    task_id: UUID
    project_id: UUID | None = None
    journey_id: UUID | None = None
    step_id: str | None = None
    project_name: str
    client_name: str | None = None
    step_name: str
    task_type: WorklistTaskType
    status: WorklistTaskStatus
    assigned_at: datetime
    completed_at: datetime | None = None


class WorklistTaskListResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    tasks: list[WorklistTaskResponse]
    total: int
    limit: int
    offset: int
    has_more: bool


class WorklistFiltersResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    project_names: list[str]
    client_names: list[str]
    task_types: list[WorklistTaskType]
    total: int


class WorklistTaskCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    assignee_user_id: str = Field(min_length=1, max_length=255)
    project_id: UUID
    journey_id: UUID
    step_id: str = Field(min_length=1, max_length=255)
    step_name: str = Field(min_length=1, max_length=255)
    task_type: WorklistTaskType
    due_date: datetime | None = None

    @field_validator("assignee_user_id", "step_id", "step_name")
    @classmethod
    def strip_and_require_value(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Field cannot be empty")
        return value


class WorklistTaskStatusResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    task_id: UUID
    status: WorklistTaskStatus
    completed_at: datetime | None = None
