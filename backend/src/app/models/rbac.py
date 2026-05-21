"""RBAC API contracts for dynamic role and permission management."""

from __future__ import annotations

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field


class PermissionCreateRequest(BaseModel):
    """Payload to create a tenant-scoped permission."""

    permission_key: str = Field(min_length=3, max_length=255)
    display_name: str = Field(min_length=1, max_length=255)
    description: Optional[str] = None
    scope: str = Field(default="platform", min_length=1, max_length=50)


class PermissionUpdateRequest(BaseModel):
    """Payload to update a permission definition."""

    display_name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    description: Optional[str] = None
    scope: Optional[str] = Field(default=None, min_length=1, max_length=50)
    is_active: Optional[bool] = None


class PermissionResponse(BaseModel):
    """Permission definition returned by RBAC endpoints."""

    permission_id: UUID
    tenant_id: str
    permission_key: str
    display_name: str
    description: Optional[str]
    scope: str
    is_active: bool
    created_at: datetime
    updated_at: datetime


class RoleCreateRequest(BaseModel):
    """Payload to create a tenant-scoped role."""

    role_key: str = Field(min_length=3, max_length=255)
    display_name: str = Field(min_length=1, max_length=255)
    description: Optional[str] = None
    assignment_scopes: list[str] = Field(default_factory=list)
    permission_keys: list[str] = Field(default_factory=list)


class RoleUpdateRequest(BaseModel):
    """Payload to update role metadata."""

    display_name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    description: Optional[str] = None
    assignment_scopes: Optional[list[str]] = None
    is_active: Optional[bool] = None


class RolePermissionUpdateRequest(BaseModel):
    """Payload to replace role permissions by permission keys."""

    permission_keys: list[str] = Field(default_factory=list)


class RoleResponse(BaseModel):
    """Role payload including resolved permission keys."""

    role_id: UUID
    tenant_id: str
    role_key: str
    display_name: str
    description: Optional[str]
    assignment_scopes: list[str]
    is_active: bool
    permission_keys: list[str]
    created_at: datetime
    updated_at: datetime


class RoleOptionResponse(BaseModel):
    """Lightweight role option payload for UI dropdowns."""

    role_id: UUID
    role_key: str
    display_name: str
    description: Optional[str]
    assignment_scopes: list[str]
    is_active: bool


class RoleAssignmentCreateRequest(BaseModel):
    """Payload to assign a role to a user in a scope."""

    role_id: UUID
    user_id: str = Field(min_length=1, max_length=255)
    scope_type: str = Field(default="tenant", min_length=1, max_length=50)
    scope_id: Optional[str] = Field(default=None, max_length=255)


class RoleAssignmentResponse(BaseModel):
    """Role assignment details returned by RBAC endpoints."""

    assignment_id: UUID
    tenant_id: str
    role_id: UUID
    role_key: str
    user_id: str
    scope_type: str
    scope_id: Optional[str]
    is_active: bool
    created_at: datetime
    updated_at: datetime


class PermissionEvaluationRequest(BaseModel):
    """Payload used by backend/web to evaluate a permission at runtime."""

    permission_key: str = Field(min_length=3, max_length=255)
    scope_type: str = Field(default="tenant", min_length=1, max_length=50)
    scope_id: Optional[str] = Field(default=None, max_length=255)


class PermissionEvaluationResponse(BaseModel):
    """Decision result for permission evaluation."""

    allowed: bool
    tenant_id: str
    user_id: str
    permission_key: str
    scope_type: str
    scope_id: Optional[str]
    matched_role_keys: list[str]
    reason: str
