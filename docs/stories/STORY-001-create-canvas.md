# STORY-001: Create New Canvas with Title

> **Story ID**: STORY-001  
> **Epic**: [EPIC-001 - Canvas Authoring](../epics/EPIC-001-canvas-authoring.md)  
> **Status**: Draft  
> **Priority**: P0 - Critical  
> **Story Points**: 3  
> **Assignee**: TBD  
> **Sprint**: Sprint 2

---

## 1. User Story

**As a** Canvas user,  
**I want to** create a new canvas document with a title,  
**So that** I can start authoring content in a dedicated workspace.

---

## 2. Description

This story implements the core canvas creation functionality. When a user creates a new canvas, the system must:

1. Validate all required inputs (title, classification, region)
2. Create the canvas record in the database
3. Create an initial empty version (v1)
4. Return the created canvas with its metadata
5. Emit an audit event for compliance tracking

This is the foundational operation that all other canvas features depend on.

---

## 3. Acceptance Criteria

### AC-1: User can create a canvas with a valid title

```gherkin
Given I am an authenticated user
And I have permission to create canvases
When I submit a POST request to /v1/canvases with:
  | field          | value                    |
  | title          | "My First Canvas"        |
  | classification | "INTERNAL"               |
Then the system should return HTTP 201 Created
And the response should contain:
  | field      | value                |
  | id         | <generated UUID>     |
  | title      | "My First Canvas"    |
  | version    | { "number": 1 }      |
  | etag       | <generated hash>     |
And the canvas should be persisted in the database
And an initial version (v1) should be created
```

### AC-2: Title validation is enforced

```gherkin
Given I am an authenticated user
When I submit a POST request to /v1/canvases with:
  | field | value |
  | title | ""    |
Then the system should return HTTP 400 Bad Request
And the response should contain error code "VALIDATION_ERROR"
And the error message should indicate "title is required"

Given I am an authenticated user
When I submit a POST request to /v1/canvases with:
  | field | value                           |
  | title | <string with 501+ characters>   |
Then the system should return HTTP 400 Bad Request
And the response should contain error code "VALIDATION_ERROR"
And the error message should indicate "title must be 500 characters or less"
```

### AC-3: Classification is required and validated

```gherkin
Given I am an authenticated user
When I submit a POST request to /v1/canvases without classification
Then the system should return HTTP 400 Bad Request
And the error message should indicate "classification is required"

Given I am an authenticated user
When I submit a POST request with classification "INVALID_VALUE"
Then the system should return HTTP 400 Bad Request
And the error message should indicate "classification must be one of: PUBLIC, INTERNAL, CONFIDENTIAL, RESTRICTED"
```

### AC-4: Region is derived from tenant and immutable

```gherkin
Given I am an authenticated user in tenant with region "us-east-1"
When I create a canvas
Then the canvas region should be set to "us-east-1"
And the region should be immutable after creation
```

### AC-5: Idempotency is supported

```gherkin
Given I am an authenticated user
And I provide X-Idempotency-Key header with value "unique-key-123"
When I submit the same create request twice
Then only one canvas should be created
And both requests should return the same canvas ID
```

### AC-6: Audit event is emitted

```gherkin
Given I successfully create a canvas
Then an audit event "canvas.created" should be emitted
And the audit event should contain:
  | field          | value                    |
  | canvas_id      | <created canvas ID>      |
  | tenant_id      | <user's tenant ID>       |
  | created_by     | <user ID>                |
  | classification | <canvas classification>  |
  | region         | <canvas region>          |
```

---

## 4. Technical Tasks

### 4.1 Backend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T1 | Create `POST /v1/canvases` endpoint in BFF | 2 |
| T2 | Implement request validation (title, classification) | 2 |
| T3 | Implement Canvas repository create method | 3 |
| T4 | Implement Version repository create method | 2 |
| T5 | Implement idempotency key handling | 2 |
| T6 | Emit audit event on successful creation | 1 |
| T7 | Write unit tests for canvas creation | 3 |
| T8 | Write integration tests | 2 |

### 4.2 Frontend Tasks (Canvas Web)

| Task | Description | Est. Hours |
|------|-------------|------------|
| T9 | Create "New Canvas" button/menu item | 1 |
| T10 | Implement Create Canvas dialog/modal | 3 |
| T11 | Implement form validation (client-side) | 2 |
| T12 | Handle API response and navigation | 2 |
| T13 | Handle error states | 1 |

---

## 5. API Specification

### 5.1 Request

```http
POST /v1/canvases
Content-Type: application/json
Authorization: Bearer {jwt_token}
X-Tenant-ID: {tenant_id}
X-Region: {region}
X-Idempotency-Key: {uuid}
X-Trace-ID: {trace_id}
```

### 5.2 Request Body Schema

```json
{
  "title": {
    "type": "string",
    "required": true,
    "minLength": 1,
    "maxLength": 500,
    "description": "The title of the canvas"
  },
  "classification": {
    "type": "string",
    "required": true,
    "enum": ["PUBLIC", "INTERNAL", "CONFIDENTIAL", "RESTRICTED"],
    "description": "Data classification level"
  },
  "tags": {
    "type": "array",
    "items": { "type": "string", "maxLength": 50 },
    "maxItems": 20,
    "default": [],
    "description": "Optional tags for categorization"
  },
  "owners": {
    "type": "array",
    "items": { "type": "string", "format": "uuid" },
    "minItems": 1,
    "description": "User IDs with owner permissions (defaults to creator)"
  }
}
```

### 5.3 Request Example

```json
{
  "title": "Q4 2026 Planning Document",
  "classification": "INTERNAL",
  "tags": ["planning", "2026", "quarterly"],
  "owners": ["550e8400-e29b-41d4-a716-446655440000"]
}
```

### 5.4 Response (201 Created)

```json
{
  "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "title": "Q4 2026 Planning Document",
  "classification": "INTERNAL",
  "region": "us-east-1",
  "tags": ["planning", "2026", "quarterly"],
  "owners": ["550e8400-e29b-41d4-a716-446655440000"],
  "created_by": "550e8400-e29b-41d4-a716-446655440000",
  "created_at": "2026-01-07T10:00:00.000Z",
  "updated_at": "2026-01-07T10:00:00.000Z",
  "version": {
    "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "number": 1
  },
  "etag": "W/\"a1b2c3d4e5f6789012345678\""
}
```

### 5.5 Error Responses

**400 Bad Request - Validation Error**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "field": "title",
        "message": "title is required",
        "code": "REQUIRED"
      }
    ]
  },
  "request_id": "req-uuid",
  "trace_id": "trace-uuid"
}
```

**401 Unauthorized**
```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Invalid or expired authentication token"
  }
}
```

**403 Forbidden - Region Mismatch**
```json
{
  "error": {
    "code": "REGION_MISMATCH",
    "message": "Request region does not match tenant region",
    "details": {
      "request_region": "eu-west-1",
      "tenant_region": "us-east-1"
    }
  }
}
```

**429 Too Many Requests**
```json
{
  "error": {
    "code": "RATE_LIMITED",
    "message": "Rate limit exceeded",
    "retry_after_ms": 5000
  }
}
```

---

## 6. Database Operations

### 6.1 Insert Canvas

```sql
-- Step 1: Insert canvas record
INSERT INTO canvases (
    id,
    tenant_id,
    title,
    classification,
    region,
    created_by,
    created_at,
    updated_at,
    tags,
    owners,
    etag
) VALUES (
    $1,                          -- id (generated UUID)
    $2,                          -- tenant_id (from JWT)
    $3,                          -- title
    $4,                          -- classification
    $5,                          -- region (from tenant)
    $6,                          -- created_by (from JWT)
    NOW(),                       -- created_at
    NOW(),                       -- updated_at
    $7,                          -- tags (array)
    $8,                          -- owners (array, defaults to [created_by])
    encode(sha256($9::bytea), 'hex')  -- etag (hash of version content)
)
RETURNING *;
```

### 6.2 Insert Initial Version

```sql
-- Step 2: Insert initial version (v1)
INSERT INTO canvas_versions (
    id,
    canvas_id,
    parent_id,
    version_number,
    author_id,
    created_at,
    reason,
    content_hash
) VALUES (
    $1,                          -- id (generated UUID)
    $2,                          -- canvas_id
    NULL,                        -- parent_id (NULL for first version)
    1,                           -- version_number
    $3,                          -- author_id (from JWT)
    NOW(),                       -- created_at
    'initial',                   -- reason
    encode(sha256('')::bytea, 'hex')  -- content_hash (empty content)
)
RETURNING *;
```

### 6.3 Update Canvas Head Version

```sql
-- Step 3: Update canvas to point to new head version
UPDATE canvases
SET head_version_id = $1
WHERE id = $2;
```

### 6.4 Idempotency Check

```sql
-- Check if idempotency key exists
SELECT canvas_id, response_body
FROM idempotency_keys
WHERE key = $1
  AND tenant_id = $2
  AND created_at > NOW() - INTERVAL '24 hours';

-- If not exists, insert after successful creation
INSERT INTO idempotency_keys (key, tenant_id, canvas_id, response_body, created_at)
VALUES ($1, $2, $3, $4, NOW());
```

---

## 7. Service Implementation

### 7.1 Canvas Service (Python)

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/services/canvas_service.py

from uuid import UUID, uuid4
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field

from ..models.canvas import Canvas, CanvasVersion
from ..repositories.canvas_repository import CanvasRepository
from ..repositories.version_repository import VersionRepository
from ..events.audit_emitter import AuditEmitter


class CreateCanvasRequest(BaseModel):
    """Request model for creating a canvas."""
    title: str = Field(..., min_length=1, max_length=500)
    classification: str = Field(..., pattern="^(PUBLIC|INTERNAL|CONFIDENTIAL|RESTRICTED)$")
    tags: List[str] = Field(default_factory=list, max_items=20)
    owners: Optional[List[UUID]] = None


class CreateCanvasResponse(BaseModel):
    """Response model for canvas creation."""
    id: UUID
    title: str
    classification: str
    region: str
    tags: List[str]
    owners: List[UUID]
    created_by: UUID
    created_at: datetime
    updated_at: datetime
    version: dict
    etag: str


class CanvasService:
    """Service for canvas operations."""
    
    def __init__(
        self,
        canvas_repo: CanvasRepository,
        version_repo: VersionRepository,
        audit_emitter: AuditEmitter,
    ):
        self.canvas_repo = canvas_repo
        self.version_repo = version_repo
        self.audit_emitter = audit_emitter
    
    async def create_canvas(
        self,
        request: CreateCanvasRequest,
        tenant_id: UUID,
        user_id: UUID,
        region: str,
        idempotency_key: Optional[str] = None,
    ) -> CreateCanvasResponse:
        """
        Create a new canvas with an initial empty version.
        
        Args:
            request: The creation request with title, classification, etc.
            tenant_id: The tenant ID from the authenticated user
            user_id: The user ID from the authenticated user
            region: The tenant's region
            idempotency_key: Optional key for idempotent creation
            
        Returns:
            CreateCanvasResponse with the created canvas details
            
        Raises:
            ValidationError: If request validation fails
            ConflictError: If idempotency key already exists with different params
        """
        # Check idempotency key
        if idempotency_key:
            existing = await self.canvas_repo.get_by_idempotency_key(
                idempotency_key, tenant_id
            )
            if existing:
                return existing
        
        # Generate IDs
        canvas_id = uuid4()
        version_id = uuid4()
        
        # Set owners (default to creator)
        owners = request.owners or [user_id]
        if user_id not in owners:
            owners.insert(0, user_id)
        
        # Calculate initial etag
        etag = self._generate_etag(canvas_id, 1)
        
        # Create canvas
        canvas = Canvas(
            id=canvas_id,
            tenant_id=tenant_id,
            title=request.title,
            classification=request.classification,
            region=region,
            created_by=user_id,
            tags=request.tags,
            owners=owners,
            etag=etag,
        )
        
        # Create initial version
        version = CanvasVersion(
            id=version_id,
            canvas_id=canvas_id,
            parent_id=None,
            version_number=1,
            author_id=user_id,
            reason="initial",
            content_hash=self._hash_content(""),
        )
        
        # Persist (transactional)
        async with self.canvas_repo.transaction():
            await self.canvas_repo.create(canvas)
            await self.version_repo.create(version)
            await self.canvas_repo.set_head_version(canvas_id, version_id)
            
            if idempotency_key:
                await self.canvas_repo.store_idempotency_key(
                    idempotency_key, tenant_id, canvas_id
                )
        
        # Emit audit event
        await self.audit_emitter.emit(
            event_type="canvas.created",
            tenant_id=tenant_id,
            user_id=user_id,
            resource_type="canvas",
            resource_id=canvas_id,
            event_data={
                "title": request.title,
                "classification": request.classification,
                "region": region,
                "tags": request.tags,
                "owners": [str(o) for o in owners],
            }
        )
        
        return CreateCanvasResponse(
            id=canvas_id,
            title=canvas.title,
            classification=canvas.classification,
            region=canvas.region,
            tags=canvas.tags,
            owners=canvas.owners,
            created_by=canvas.created_by,
            created_at=canvas.created_at,
            updated_at=canvas.updated_at,
            version={"id": version_id, "number": 1},
            etag=f'W/"{etag}"',
        )
    
    def _generate_etag(self, canvas_id: UUID, version_number: int) -> str:
        """Generate ETag from canvas ID and version."""
        import hashlib
        content = f"{canvas_id}:{version_number}:{datetime.utcnow().isoformat()}"
        return hashlib.sha256(content.encode()).hexdigest()[:24]
    
    def _hash_content(self, content: str) -> str:
        """Generate SHA-256 hash of content."""
        import hashlib
        return hashlib.sha256(content.encode()).hexdigest()
```

### 7.2 API Endpoint (FastAPI)

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/api/v1/canvases.py

from fastapi import APIRouter, Depends, Header, HTTPException, status
from uuid import UUID

from ...services.canvas_service import CanvasService, CreateCanvasRequest
from ...auth.dependencies import get_current_user, get_tenant_context
from ...middleware.rate_limit import rate_limit


router = APIRouter(prefix="/v1/canvases", tags=["canvases"])


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    summary="Create a new canvas",
    description="Creates a new canvas with the specified title and classification.",
)
@rate_limit(requests_per_minute=60)
async def create_canvas(
    request: CreateCanvasRequest,
    x_tenant_id: UUID = Header(..., alias="X-Tenant-ID"),
    x_region: str = Header(..., alias="X-Region"),
    x_idempotency_key: str | None = Header(None, alias="X-Idempotency-Key"),
    current_user: dict = Depends(get_current_user),
    tenant_context: dict = Depends(get_tenant_context),
    canvas_service: CanvasService = Depends(),
):
    """
    Create a new canvas document.
    
    - **title**: Required. The canvas title (1-500 characters)
    - **classification**: Required. One of PUBLIC, INTERNAL, CONFIDENTIAL, RESTRICTED
    - **tags**: Optional. Array of string tags for categorization
    - **owners**: Optional. Array of user UUIDs with owner permissions
    """
    # Validate region matches tenant
    if x_region != tenant_context["region"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "REGION_MISMATCH",
                "message": "Request region does not match tenant region",
                "details": {
                    "request_region": x_region,
                    "tenant_region": tenant_context["region"],
                }
            }
        )
    
    # Create canvas
    result = await canvas_service.create_canvas(
        request=request,
        tenant_id=x_tenant_id,
        user_id=current_user["user_id"],
        region=x_region,
        idempotency_key=x_idempotency_key,
    )
    
    return result
```

---

## 8. Frontend Implementation

### 8.1 Create Canvas Dialog (React)

```typescript
// packages/canvas/web/src/components/CreateCanvasDialog.tsx

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { v4 as uuidv4 } from 'uuid';

import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { TagInput } from '@/components/ui/TagInput';
import { canvasApi } from '@/api/canvas';
import { useToast } from '@/hooks/useToast';

interface CreateCanvasDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

const CLASSIFICATION_OPTIONS = [
  { value: 'PUBLIC', label: 'Public', description: 'Anyone can access' },
  { value: 'INTERNAL', label: 'Internal', description: 'Organization only' },
  { value: 'CONFIDENTIAL', label: 'Confidential', description: 'Need to know' },
  { value: 'RESTRICTED', label: 'Restricted', description: 'Highest protection' },
];

export function CreateCanvasDialog({ isOpen, onClose }: CreateCanvasDialogProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [title, setTitle] = useState('');
  const [classification, setClassification] = useState('INTERNAL');
  const [tags, setTags] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  
  const createMutation = useMutation({
    mutationFn: canvasApi.createCanvas,
    onSuccess: (data) => {
      toast({
        title: 'Canvas created',
        description: `"${data.title}" has been created successfully.`,
        variant: 'success',
      });
      onClose();
      navigate(`/canvas/${data.id}`);
    },
    onError: (error: any) => {
      if (error.response?.data?.error?.details) {
        const fieldErrors: Record<string, string> = {};
        error.response.data.error.details.forEach((detail: any) => {
          fieldErrors[detail.field] = detail.message;
        });
        setErrors(fieldErrors);
      } else {
        toast({
          title: 'Failed to create canvas',
          description: error.message || 'An unexpected error occurred',
          variant: 'error',
        });
      }
    },
  });
  
  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    
    if (!title.trim()) {
      newErrors.title = 'Title is required';
    } else if (title.length > 500) {
      newErrors.title = 'Title must be 500 characters or less';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) return;
    
    createMutation.mutate({
      title: title.trim(),
      classification,
      tags,
      idempotencyKey: uuidv4(), // Generate unique key for each submission
    });
  };
  
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Create New Canvas"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Title Input */}
        <div>
          <label htmlFor="title" className="block text-sm font-medium">
            Title <span className="text-red-500">*</span>
          </label>
          <Input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter canvas title..."
            maxLength={500}
            error={errors.title}
            autoFocus
          />
          <div className="mt-1 text-xs text-gray-500">
            {title.length}/500 characters
          </div>
        </div>
        
        {/* Classification Select */}
        <div>
          <label htmlFor="classification" className="block text-sm font-medium">
            Classification <span className="text-red-500">*</span>
          </label>
          <Select
            id="classification"
            value={classification}
            onChange={(value) => setClassification(value)}
            options={CLASSIFICATION_OPTIONS}
          />
          <div className="mt-1 text-xs text-gray-500">
            {CLASSIFICATION_OPTIONS.find(o => o.value === classification)?.description}
          </div>
        </div>
        
        {/* Tags Input */}
        <div>
          <label htmlFor="tags" className="block text-sm font-medium">
            Tags
          </label>
          <TagInput
            id="tags"
            value={tags}
            onChange={setTags}
            placeholder="Add tags..."
            maxTags={20}
          />
        </div>
        
        {/* Actions */}
        <div className="flex justify-end gap-3 pt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={createMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={createMutation.isPending}
          >
            Create Canvas
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
```

### 8.2 API Client

```typescript
// packages/canvas/web/src/api/canvas.ts

import { apiClient } from './client';
import { Canvas, CreateCanvasRequest } from '@/types/canvas';

export const canvasApi = {
  createCanvas: async (request: CreateCanvasRequest): Promise<Canvas> => {
    const response = await apiClient.post('/v1/canvases', {
      title: request.title,
      classification: request.classification,
      tags: request.tags,
      owners: request.owners,
    }, {
      headers: {
        'X-Idempotency-Key': request.idempotencyKey,
      },
    });
    return response.data;
  },
};
```

---

## 9. Test Cases

### 9.1 Unit Tests (Backend)

```python
# packages/canvas/backend/tests/unit/test_canvas_service.py

import pytest
from uuid import uuid4
from unittest.mock import AsyncMock, MagicMock

from src.services.canvas_service import CanvasService, CreateCanvasRequest


class TestCanvasService:
    """Unit tests for CanvasService.create_canvas"""
    
    @pytest.fixture
    def canvas_service(self):
        """Create service with mocked dependencies."""
        canvas_repo = AsyncMock()
        version_repo = AsyncMock()
        audit_emitter = AsyncMock()
        
        return CanvasService(
            canvas_repo=canvas_repo,
            version_repo=version_repo,
            audit_emitter=audit_emitter,
        )
    
    @pytest.mark.asyncio
    async def test_create_canvas_success(self, canvas_service):
        """Test successful canvas creation."""
        # Arrange
        request = CreateCanvasRequest(
            title="Test Canvas",
            classification="INTERNAL",
            tags=["test"],
        )
        tenant_id = uuid4()
        user_id = uuid4()
        region = "us-east-1"
        
        canvas_service.canvas_repo.get_by_idempotency_key.return_value = None
        
        # Act
        result = await canvas_service.create_canvas(
            request=request,
            tenant_id=tenant_id,
            user_id=user_id,
            region=region,
        )
        
        # Assert
        assert result.title == "Test Canvas"
        assert result.classification == "INTERNAL"
        assert result.region == "us-east-1"
        assert user_id in result.owners
        assert result.version["number"] == 1
        
        canvas_service.canvas_repo.create.assert_called_once()
        canvas_service.version_repo.create.assert_called_once()
        canvas_service.audit_emitter.emit.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_create_canvas_idempotency(self, canvas_service):
        """Test idempotent canvas creation."""
        # Arrange
        existing_response = MagicMock()
        existing_response.id = uuid4()
        canvas_service.canvas_repo.get_by_idempotency_key.return_value = existing_response
        
        request = CreateCanvasRequest(
            title="Test Canvas",
            classification="INTERNAL",
        )
        
        # Act
        result = await canvas_service.create_canvas(
            request=request,
            tenant_id=uuid4(),
            user_id=uuid4(),
            region="us-east-1",
            idempotency_key="existing-key",
        )
        
        # Assert
        assert result.id == existing_response.id
        canvas_service.canvas_repo.create.assert_not_called()
    
    @pytest.mark.asyncio
    async def test_create_canvas_adds_creator_to_owners(self, canvas_service):
        """Test creator is added to owners if not present."""
        # Arrange
        request = CreateCanvasRequest(
            title="Test Canvas",
            classification="INTERNAL",
            owners=[uuid4()],  # Different user
        )
        user_id = uuid4()
        canvas_service.canvas_repo.get_by_idempotency_key.return_value = None
        
        # Act
        result = await canvas_service.create_canvas(
            request=request,
            tenant_id=uuid4(),
            user_id=user_id,
            region="us-east-1",
        )
        
        # Assert
        assert user_id in result.owners
        assert result.owners[0] == user_id  # Creator should be first
```

### 9.2 Integration Tests

```python
# packages/canvas/backend/tests/integration/test_create_canvas_api.py

import pytest
from httpx import AsyncClient
from uuid import uuid4


class TestCreateCanvasAPI:
    """Integration tests for POST /v1/canvases"""
    
    @pytest.mark.asyncio
    async def test_create_canvas_success(self, client: AsyncClient, auth_headers: dict):
        """Test successful canvas creation via API."""
        # Arrange
        payload = {
            "title": "Integration Test Canvas",
            "classification": "INTERNAL",
            "tags": ["integration", "test"],
        }
        
        # Act
        response = await client.post(
            "/v1/canvases",
            json=payload,
            headers={
                **auth_headers,
                "X-Idempotency-Key": str(uuid4()),
            },
        )
        
        # Assert
        assert response.status_code == 201
        data = response.json()
        assert data["title"] == "Integration Test Canvas"
        assert data["classification"] == "INTERNAL"
        assert data["version"]["number"] == 1
        assert "etag" in data
    
    @pytest.mark.asyncio
    async def test_create_canvas_missing_title(self, client: AsyncClient, auth_headers: dict):
        """Test validation error for missing title."""
        # Arrange
        payload = {
            "classification": "INTERNAL",
        }
        
        # Act
        response = await client.post(
            "/v1/canvases",
            json=payload,
            headers=auth_headers,
        )
        
        # Assert
        assert response.status_code == 400
        data = response.json()
        assert data["error"]["code"] == "VALIDATION_ERROR"
    
    @pytest.mark.asyncio
    async def test_create_canvas_invalid_classification(self, client: AsyncClient, auth_headers: dict):
        """Test validation error for invalid classification."""
        # Arrange
        payload = {
            "title": "Test Canvas",
            "classification": "INVALID",
        }
        
        # Act
        response = await client.post(
            "/v1/canvases",
            json=payload,
            headers=auth_headers,
        )
        
        # Assert
        assert response.status_code == 400
    
    @pytest.mark.asyncio
    async def test_create_canvas_region_mismatch(self, client: AsyncClient, auth_headers: dict):
        """Test region mismatch is rejected."""
        # Arrange
        payload = {
            "title": "Test Canvas",
            "classification": "INTERNAL",
        }
        
        # Act
        response = await client.post(
            "/v1/canvases",
            json=payload,
            headers={
                **auth_headers,
                "X-Region": "eu-west-1",  # Tenant is in us-east-1
            },
        )
        
        # Assert
        assert response.status_code == 403
        assert response.json()["error"]["code"] == "REGION_MISMATCH"
    
    @pytest.mark.asyncio
    async def test_create_canvas_idempotency(self, client: AsyncClient, auth_headers: dict):
        """Test idempotent creation returns same result."""
        # Arrange
        idempotency_key = str(uuid4())
        payload = {
            "title": "Idempotent Canvas",
            "classification": "INTERNAL",
        }
        headers = {
            **auth_headers,
            "X-Idempotency-Key": idempotency_key,
        }
        
        # Act - Create twice
        response1 = await client.post("/v1/canvases", json=payload, headers=headers)
        response2 = await client.post("/v1/canvases", json=payload, headers=headers)
        
        # Assert - Same canvas returned
        assert response1.status_code == 201
        assert response2.status_code == 201
        assert response1.json()["id"] == response2.json()["id"]
```

### 9.3 Frontend Tests

```typescript
// packages/canvas/web/src/components/__tests__/CreateCanvasDialog.test.tsx

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';

import { CreateCanvasDialog } from '../CreateCanvasDialog';
import { canvasApi } from '@/api/canvas';

jest.mock('@/api/canvas');

const mockCanvasApi = canvasApi as jest.Mocked<typeof canvasApi>;

const renderDialog = (props = {}) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  
  return render(
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <CreateCanvasDialog isOpen={true} onClose={jest.fn()} {...props} />
      </BrowserRouter>
    </QueryClientProvider>
  );
};

describe('CreateCanvasDialog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });
  
  it('renders the form correctly', () => {
    renderDialog();
    
    expect(screen.getByLabelText(/title/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/classification/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create canvas/i })).toBeInTheDocument();
  });
  
  it('validates required title', async () => {
    renderDialog();
    
    const submitButton = screen.getByRole('button', { name: /create canvas/i });
    await userEvent.click(submitButton);
    
    expect(screen.getByText(/title is required/i)).toBeInTheDocument();
    expect(mockCanvasApi.createCanvas).not.toHaveBeenCalled();
  });
  
  it('validates title length', async () => {
    renderDialog();
    
    const titleInput = screen.getByLabelText(/title/i);
    await userEvent.type(titleInput, 'a'.repeat(501));
    
    const submitButton = screen.getByRole('button', { name: /create canvas/i });
    await userEvent.click(submitButton);
    
    expect(screen.getByText(/500 characters or less/i)).toBeInTheDocument();
  });
  
  it('submits form successfully', async () => {
    const mockResponse = {
      id: 'test-uuid',
      title: 'Test Canvas',
      classification: 'INTERNAL',
      region: 'us-east-1',
    };
    mockCanvasApi.createCanvas.mockResolvedValue(mockResponse);
    
    const onClose = jest.fn();
    renderDialog({ onClose });
    
    await userEvent.type(screen.getByLabelText(/title/i), 'Test Canvas');
    await userEvent.click(screen.getByRole('button', { name: /create canvas/i }));
    
    await waitFor(() => {
      expect(mockCanvasApi.createCanvas).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Test Canvas',
          classification: 'INTERNAL',
        })
      );
    });
  });
});
```

---

## 10. Dependencies

| Dependency | Type | Story |
|------------|------|-------|
| Authentication system | Required | Must be logged in |
| Tenant configuration | Required | Region must be set |
| EPIC-007 Platform Foundation | Blocking | Auth, audit, database |

---

## 11. UI/UX Mockup Reference

```
?????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????
???  ???????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????  ???
???  ???                   Create New Canvas                       ???  ???
???  ???????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????  ???
???  ???                                                           ???  ???
???  ???  Title *                                                  ???  ???
???  ???  ????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????? ???  ???
???  ???  ??? Enter canvas title...                               ??? ???  ???
???  ???  ????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????? ???  ???
???  ???  0/500 characters                                        ???  ???
???  ???                                                           ???  ???
???  ???  Classification *                                         ???  ???
???  ???  ????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????? ???  ???
???  ???  ??? Internal                                        ???   ??? ???  ???
???  ???  ????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????? ???  ???
???  ???  Organization members only                               ???  ???
???  ???                                                           ???  ???
???  ???  Tags                                                     ???  ???
???  ???  ????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????? ???  ???
???  ???  ??? [planning ??] [2026 ??]  Add tag...                   ??? ???  ???
???  ???  ????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????? ???  ???
???  ???                                                           ???  ???
???  ???                              ?????????????????????????????? ??????????????????????????????????????????????????????  ???
???  ???                              ??? Cancel ??? ??? Create Canvas ??????  ???
???  ???                              ?????????????????????????????? ??????????????????????????????????????????????????????  ???
???  ???????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????  ???
?????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????
```

---

## 12. Notes & Considerations

### 12.1 Security Notes

- Title and tags are sanitized to prevent XSS
- Classification cannot be downgraded after creation
- Region is derived from tenant, not user input
- All inputs are validated server-side

### 12.2 Performance Notes

- Canvas creation should complete in < 300ms (P95)
- Idempotency keys expire after 24 hours
- No caching on creation (write operation)

### 12.3 Edge Cases

- Empty string title after trimming ??? validation error
- Unicode characters in title ??? allowed
- Maximum tags (20) exceeded ??? validation error
- Concurrent creates with same idempotency key ??? only one created

---

## 13. Related Stories

- [STORY-002](./STORY-002-add-tags.md) - Add tags when creating a canvas
- [STORY-003](./STORY-003-enforce-classification.md) - Enforce classification on creation
- [STORY-004](./STORY-004-enforce-region.md) - Enforce region selection
- [STORY-005](./STORY-005-audit-canvas-created.md) - Audit event for canvas.created

---

*End of Story*

