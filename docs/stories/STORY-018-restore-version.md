# STORY-018: Restore Canvas to Previous Version

> **Story ID**: STORY-018  
> **Epic**: [EPIC-001 - Canvas Authoring](../epics/EPIC-001-canvas-authoring.md)  
> **Status**: Draft  
> **Priority**: P0 - Critical  
> **Story Points**: 5  
> **Assignee**: TBD  
> **Sprint**: Sprint 3

---

## 1. User Story

**As a** Canvas user,  
**I want to** restore a canvas to a previous version,  
**So that** I can recover from unwanted changes or accidental deletions.

---

## 2. Description

This story implements the version restore functionality. Canvas uses an **immutable version graph**, which means:

- **Restore creates a NEW version** (it does NOT delete history)
- The new version's content is a copy of the restored version
- The original version remains in history
- A `reason: "restore"` is recorded with `source_version` pointing to what was restored

This approach ensures:
- **Complete audit trail** ??? every state is preserved
- **No data loss** ??? you can restore the "restore" if needed
- **Compliance** ??? regulators can see the full history

---

## 3. Acceptance Criteria

### AC-1: User can restore to a previous version

```gherkin
Given I am viewing a canvas at version 10
And I have edit permission
When I select version 3 from the history
And I click "Restore"
Then a new version 11 should be created
And version 11's content should match version 3
And the canvas should display version 11's content
And an audit event "canvas.restored" should be emitted
```

### AC-2: Restore creates new head version (append-only)

```gherkin
Given a canvas has versions 1, 2, 3, 4, 5
When I restore version 2
Then version 6 should be created (NOT replacing version 5)
And version 6.parent_id should be version 5
And version 6.source_version should be version 2
And version 6.reason should be "restore"
And all versions 1-5 should still exist
```

### AC-3: User cannot restore if they don't have edit permission

```gherkin
Given I have "viewer" permission on a canvas
When I view the version history
Then the "Restore" button should not be visible
And attempting to call the restore API should return 403 Forbidden
```

### AC-4: Restore requires confirmation

```gherkin
Given I select a version to restore
When I click "Restore"
Then a confirmation dialog should appear
And it should show:
  | text                                                    |
  | "Restore to version X?"                                |
  | "This will create a new version with the content from  |
  |  version X. Your current changes will be preserved in  |
  |  history."                                             |
  | [Cancel] [Restore]                                     |
When I click "Restore" in the dialog
Then the restore should proceed
```

### AC-5: Restore is idempotent

```gherkin
Given I initiate a restore with idempotency key "key-123"
And the restore succeeds creating version 6
When I retry the same request with "key-123"
Then no new version should be created
And the response should return version 6
```

### AC-6: Restore preserves block IDs

```gherkin
Given version 3 has blocks with IDs [A, B, C]
And the current version has blocks with IDs [A, D, E]
When I restore version 3
Then the new version should have blocks with IDs [A, B, C]
And block A should have the same ID across all versions
```

### AC-7: Concurrent restores are handled

```gherkin
Given User A and User B both try to restore at the same time
And User A's request completes first (creating v6)
Then User B's request should succeed (creating v7 from v6)
Or User B's request should return 409 Conflict with rebase guidance
```

---

## 4. Technical Tasks

### 4.1 Backend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T1 | Implement POST /v1/canvases/{id}:restore endpoint | 3 |
| T2 | Implement version copy logic (blocks to new version) | 3 |
| T3 | Handle OCC for concurrent restores | 2 |
| T4 | Emit audit event canvas.restored | 1 |
| T5 | Implement idempotency | 2 |
| T6 | Write unit tests | 3 |
| T7 | Write integration tests | 2 |

### 4.2 Frontend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T8 | Add Restore button to version history panel | 1 |
| T9 | Create RestoreConfirmationDialog | 2 |
| T10 | Handle restore API call | 2 |
| T11 | Update canvas after restore | 1 |
| T12 | Handle conflict errors | 2 |

---

## 5. API Specification

### 5.1 Request

```http
POST /v1/canvases/{canvas_id}:restore
Content-Type: application/json
Authorization: Bearer {jwt_token}
X-Tenant-ID: {tenant_id}
X-Idempotency-Key: {uuid}
```

### 5.2 Request Body

```json
{
  "version_id": {
    "type": "string",
    "format": "uuid",
    "required": true,
    "description": "The ID of the version to restore"
  }
}
```

### 5.3 Request Example

```json
{
  "version_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

### 5.4 Response (200 OK)

```json
{
  "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "version": {
    "id": "new-version-uuid-11",
    "number": 11,
    "reason": "restore",
    "source_version": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "source_version_number": 3,
    "parent_id": "previous-head-version-uuid"
  },
  "etag": "W/\"new-etag-xyz789\"",
  "message": "Canvas restored to version 3. A new version (11) was created.",
  "blocks_restored": 12
}
```

### 5.5 Error Responses

**400 Bad Request - Version not found**
```json
{
  "error": {
    "code": "INVALID_VERSION",
    "message": "Version not found",
    "details": {
      "version_id": "requested-version-uuid",
      "canvas_id": "canvas-uuid"
    }
  }
}
```

**403 Forbidden - No edit permission**
```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "You do not have permission to restore this canvas"
  }
}
```

**409 Conflict - Concurrent modification**
```json
{
  "error": {
    "code": "CONFLICT",
    "message": "Canvas was modified while processing restore",
    "current_version": {
      "id": "concurrent-version-uuid",
      "number": 12,
      "author": "other-user-uuid"
    },
    "resolution": "Retry the restore operation"
  }
}
```

**404 Not Found**
```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Canvas not found"
  }
}
```

---

## 6. Database Operations

### 6.1 Restore Version Transaction

```sql
-- Transaction: Restore canvas to a previous version
BEGIN;

-- 1. Lock canvas row and get current state
SELECT 
    id, 
    tenant_id, 
    head_version_id, 
    etag
FROM canvases
WHERE id = $1 AND tenant_id = $2
FOR UPDATE;

-- 2. Verify source version exists and belongs to this canvas
SELECT 
    id,
    canvas_id,
    version_number,
    content_hash
FROM canvas_versions
WHERE id = $3 AND canvas_id = $1;
-- If no row, raise INVALID_VERSION error

-- 3. Get current head version number
SELECT version_number 
FROM canvas_versions 
WHERE id = $4;  -- current head_version_id

-- 4. Create new version record
INSERT INTO canvas_versions (
    id,
    canvas_id,
    parent_id,
    version_number,
    author_id,
    created_at,
    reason,
    source_version,
    content_hash
) VALUES (
    $5,                          -- new version ID
    $1,                          -- canvas_id
    $4,                          -- parent_id (current head)
    $6,                          -- version_number (current + 1)
    $7,                          -- author_id (user performing restore)
    NOW(),
    'restore',
    $3,                          -- source_version (version being restored)
    $8                           -- content_hash (from source version)
)
RETURNING *;

-- 5. Copy blocks from source version to new version
INSERT INTO blocks (id, version_id, block_type, position, content, metadata)
SELECT 
    id,                          -- KEEP SAME block ID (stable IDs)
    $5,                          -- new version_id
    block_type,
    position,
    content,
    metadata
FROM blocks
WHERE version_id = $3;           -- From source version

-- 6. Update canvas head version and ETag
UPDATE canvases
SET 
    head_version_id = $5,
    etag = $9,
    updated_at = NOW()
WHERE id = $1;

-- 7. Store idempotency result
INSERT INTO idempotency_keys (key, tenant_id, canvas_id, response_body, created_at)
VALUES ($10, $2, $1, $11, NOW())
ON CONFLICT (key, tenant_id) DO NOTHING;

COMMIT;
```

### 6.2 Key Points

- **Stable Block IDs**: The `id` column from source blocks is preserved, not regenerated
- **Append-Only**: New version is created, nothing is deleted
- **Atomic**: Entire operation is in a transaction
- **Concurrent-Safe**: Canvas row is locked for update

---

## 7. Service Implementation

### 7.1 Restore Service

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/services/restore_service.py

from uuid import UUID, uuid4
from typing import Optional
from datetime import datetime
import hashlib

from ..models.canvas import CanvasVersion
from ..repositories.canvas_repository import CanvasRepository
from ..repositories.version_repository import VersionRepository
from ..repositories.block_repository import BlockRepository
from ..events.audit_emitter import AuditEmitter
from ..exceptions import NotFoundError, ForbiddenError, InvalidVersionError, ConflictError


class RestoreRequest:
    """Request model for restore operation."""
    version_id: UUID


class RestoreResponse:
    """Response model for restore operation."""
    id: UUID
    version: dict
    etag: str
    message: str
    blocks_restored: int


class RestoreService:
    """Service for restore operations."""
    
    def __init__(
        self,
        canvas_repo: CanvasRepository,
        version_repo: VersionRepository,
        block_repo: BlockRepository,
        audit_emitter: AuditEmitter,
    ):
        self.canvas_repo = canvas_repo
        self.version_repo = version_repo
        self.block_repo = block_repo
        self.audit_emitter = audit_emitter
    
    async def restore_version(
        self,
        canvas_id: UUID,
        version_id: UUID,
        tenant_id: UUID,
        user_id: UUID,
        idempotency_key: Optional[str] = None,
    ) -> RestoreResponse:
        """
        Restore a canvas to a previous version.
        
        This creates a NEW version with content from the source version.
        The version graph remains append-only.
        
        Args:
            canvas_id: The canvas to restore
            version_id: The version to restore to (source)
            tenant_id: Tenant ID for isolation
            user_id: User performing the restore
            idempotency_key: Optional key for idempotent operation
            
        Returns:
            RestoreResponse with new version details
            
        Raises:
            NotFoundError: Canvas not found
            ForbiddenError: User doesn't have edit permission
            InvalidVersionError: Source version not found
            ConflictError: Concurrent modification
        """
        # Check idempotency
        if idempotency_key:
            existing = await self.canvas_repo.get_idempotency_result(
                idempotency_key, tenant_id
            )
            if existing:
                return existing
        
        async with self.canvas_repo.transaction() as tx:
            # Get canvas with lock
            canvas = await self.canvas_repo.get_for_update(
                canvas_id, tenant_id, tx
            )
            
            if canvas is None:
                raise NotFoundError("Canvas not found")
            
            # Check edit permission
            has_permission = await self.canvas_repo.check_access(
                canvas_id, tenant_id, user_id, "edit"
            )
            if not has_permission:
                raise ForbiddenError(
                    "You do not have permission to restore this canvas"
                )
            
            # Get source version
            source_version = await self.version_repo.get(version_id)
            
            if source_version is None or source_version.canvas_id != canvas_id:
                raise InvalidVersionError(
                    "Version not found",
                    version_id=version_id,
                    canvas_id=canvas_id,
                )
            
            # Get current head version
            current_head = await self.version_repo.get(canvas.head_version_id)
            
            # Get source blocks
            source_blocks = await self.block_repo.get_by_version(version_id)
            
            # Create new version
            new_version_id = uuid4()
            new_version_number = current_head.version_number + 1
            new_etag = self._generate_etag(canvas_id, new_version_number)
            
            new_version = CanvasVersion(
                id=new_version_id,
                canvas_id=canvas_id,
                parent_id=current_head.id,
                version_number=new_version_number,
                author_id=user_id,
                reason="restore",
                source_version=version_id,
                content_hash=source_version.content_hash,
            )
            
            # Persist new version
            await self.version_repo.create(new_version, tx)
            
            # Copy blocks to new version (preserving IDs)
            for block in source_blocks:
                await self.block_repo.copy_to_version(
                    block.id, 
                    new_version_id, 
                    tx
                )
            
            # Update canvas head
            await self.canvas_repo.update_head_version(
                canvas_id, new_version_id, new_etag, tx
            )
            
            # Store idempotency result
            if idempotency_key:
                response_data = {
                    "version_id": str(new_version_id),
                    "version_number": new_version_number,
                    "etag": new_etag,
                }
                await self.canvas_repo.store_idempotency_result(
                    idempotency_key, tenant_id, response_data, tx
                )
        
        # Emit audit event (outside transaction)
        await self.audit_emitter.emit(
            event_type="canvas.restored",
            tenant_id=tenant_id,
            user_id=user_id,
            resource_type="canvas",
            resource_id=canvas_id,
            event_data={
                "source_version_id": str(version_id),
                "source_version_number": source_version.version_number,
                "new_version_id": str(new_version_id),
                "new_version_number": new_version_number,
                "blocks_restored": len(source_blocks),
            }
        )
        
        return RestoreResponse(
            id=canvas_id,
            version={
                "id": new_version_id,
                "number": new_version_number,
                "reason": "restore",
                "source_version": version_id,
                "source_version_number": source_version.version_number,
                "parent_id": current_head.id,
            },
            etag=f'W/"{new_etag}"',
            message=f"Canvas restored to version {source_version.version_number}. A new version ({new_version_number}) was created.",
            blocks_restored=len(source_blocks),
        )
    
    def _generate_etag(self, canvas_id: UUID, version_number: int) -> str:
        """Generate ETag from canvas ID and version."""
        content = f"{canvas_id}:{version_number}:{datetime.utcnow().isoformat()}"
        return hashlib.sha256(content.encode()).hexdigest()[:24]
```

### 7.2 API Endpoint

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/api/v1/restore.py

from fastapi import APIRouter, Depends, Header, HTTPException, status
from uuid import UUID
from pydantic import BaseModel

from ...services.restore_service import RestoreService
from ...auth.dependencies import get_current_user, get_tenant_id
from ...exceptions import NotFoundError, ForbiddenError, InvalidVersionError


router = APIRouter(tags=["canvases"])


class RestoreRequestBody(BaseModel):
    version_id: UUID


@router.post(
    "/v1/canvases/{canvas_id}:restore",
    summary="Restore canvas to previous version",
    description="Creates a new version with content from the specified version.",
)
async def restore_canvas(
    canvas_id: UUID,
    body: RestoreRequestBody,
    x_idempotency_key: str | None = Header(None, alias="X-Idempotency-Key"),
    tenant_id: UUID = Depends(get_tenant_id),
    current_user: dict = Depends(get_current_user),
    restore_service: RestoreService = Depends(),
):
    """
    Restore a canvas to a previous version.
    
    This creates a NEW version with the content from the specified source version.
    The version history remains intact (append-only).
    
    - **version_id**: The ID of the version to restore to
    """
    try:
        return await restore_service.restore_version(
            canvas_id=canvas_id,
            version_id=body.version_id,
            tenant_id=tenant_id,
            user_id=current_user["user_id"],
            idempotency_key=x_idempotency_key,
        )
    except NotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "NOT_FOUND", "message": str(e)}
        )
    except ForbiddenError as e:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "FORBIDDEN", "message": str(e)}
        )
    except InvalidVersionError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "INVALID_VERSION",
                "message": str(e),
                "details": {
                    "version_id": str(e.version_id),
                    "canvas_id": str(e.canvas_id),
                }
            }
        )
```

---

## 8. Frontend Implementation

### 8.1 Restore Confirmation Dialog

```typescript
// packages/canvas/web/src/components/RestoreConfirmationDialog.tsx

import React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { v4 as uuidv4 } from 'uuid';
import { format } from 'date-fns';

import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Version } from '@/types/canvas';
import { canvasApi } from '@/api/canvas';
import { useToast } from '@/hooks/useToast';

interface RestoreConfirmationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  canvasId: string;
  version: Version;
  onSuccess: () => void;
}

export function RestoreConfirmationDialog({
  isOpen,
  onClose,
  canvasId,
  version,
  onSuccess,
}: RestoreConfirmationDialogProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const restoreMutation = useMutation({
    mutationFn: () => 
      canvasApi.restoreVersion(canvasId, {
        version_id: version.id,
        idempotencyKey: uuidv4(),
      }),
    onSuccess: (data) => {
      toast({
        title: 'Canvas restored',
        description: data.message,
        variant: 'success',
      });
      
      // Invalidate queries to refresh data
      queryClient.invalidateQueries({ queryKey: ['canvas', canvasId] });
      queryClient.invalidateQueries({ queryKey: ['versions', canvasId] });
      
      onSuccess();
      onClose();
    },
    onError: (error: any) => {
      if (error.response?.status === 409) {
        toast({
          title: 'Conflict detected',
          description: 'Canvas was modified. Please try again.',
          variant: 'warning',
        });
      } else {
        toast({
          title: 'Restore failed',
          description: error.message || 'An unexpected error occurred',
          variant: 'error',
        });
      }
    },
  });
  
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Restore to Previous Version?"
    >
      <div className="space-y-4">
        {/* Version Info */}
        <div className="bg-gray-50 rounded-lg p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center">
              <span className="text-purple-600 font-semibold">
                v{version.number}
              </span>
            </div>
            <div>
              <div className="font-medium">{version.author.name}</div>
              <div className="text-sm text-gray-500">
                {format(new Date(version.created_at), 'MMM d, yyyy at h:mm a')}
              </div>
            </div>
          </div>
        </div>
        
        {/* Explanation */}
        <div className="text-sm text-gray-600">
          <p className="mb-2">
            This will create a <strong>new version</strong> with the content from 
            version {version.number}.
          </p>
          <p>
            Your current changes will be <strong>preserved in history</strong> and 
            can be accessed anytime.
          </p>
        </div>
        
        {/* Warning */}
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
          <div className="flex gap-2">
            <span className="text-amber-600">??????</span>
            <p className="text-sm text-amber-800">
              The canvas will immediately display the restored content.
            </p>
          </div>
        </div>
        
        {/* Actions */}
        <div className="flex justify-end gap-3 pt-2">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={restoreMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => restoreMutation.mutate()}
            loading={restoreMutation.isPending}
          >
            Restore
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
```

### 8.2 API Client

```typescript
// packages/canvas/web/src/api/canvas.ts

export const canvasApi = {
  // ... other methods
  
  restoreVersion: async (
    canvasId: string, 
    params: { version_id: string; idempotencyKey: string }
  ): Promise<RestoreResponse> => {
    const response = await apiClient.post(
      `/v1/canvases/${canvasId}:restore`,
      { version_id: params.version_id },
      {
        headers: {
          'X-Idempotency-Key': params.idempotencyKey,
        },
      }
    );
    return response.data;
  },
};
```

---

## 9. Test Cases

### 9.1 Unit Tests

```python
# packages/canvas/backend/tests/unit/test_restore_service.py

import pytest
from uuid import uuid4
from unittest.mock import AsyncMock, MagicMock

from src.services.restore_service import RestoreService
from src.exceptions import NotFoundError, ForbiddenError, InvalidVersionError


class TestRestoreService:
    """Unit tests for RestoreService"""
    
    @pytest.fixture
    def service(self):
        return RestoreService(
            canvas_repo=AsyncMock(),
            version_repo=AsyncMock(),
            block_repo=AsyncMock(),
            audit_emitter=AsyncMock(),
        )
    
    @pytest.mark.asyncio
    async def test_restore_creates_new_version(self, service):
        """Test that restore creates a new version."""
        canvas_id = uuid4()
        source_version_id = uuid4()
        tenant_id = uuid4()
        user_id = uuid4()
        
        # Setup mocks
        service.canvas_repo.get_for_update.return_value = MagicMock(
            id=canvas_id,
            head_version_id=uuid4(),
        )
        service.canvas_repo.check_access.return_value = True
        service.version_repo.get.side_effect = [
            MagicMock(  # source version
                id=source_version_id,
                canvas_id=canvas_id,
                version_number=3,
                content_hash="hash123",
            ),
            MagicMock(  # current head
                id=uuid4(),
                version_number=5,
            ),
        ]
        service.block_repo.get_by_version.return_value = [
            MagicMock(id=uuid4()),
            MagicMock(id=uuid4()),
        ]
        
        # Execute
        result = await service.restore_version(
            canvas_id=canvas_id,
            version_id=source_version_id,
            tenant_id=tenant_id,
            user_id=user_id,
        )
        
        # Assert
        assert result.version["number"] == 6
        assert result.version["reason"] == "restore"
        assert result.version["source_version"] == source_version_id
        assert result.blocks_restored == 2
        
        service.version_repo.create.assert_called_once()
        service.canvas_repo.update_head_version.assert_called_once()
        service.audit_emitter.emit.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_restore_preserves_block_ids(self, service):
        """Test that block IDs are preserved during restore."""
        block1_id = uuid4()
        block2_id = uuid4()
        
        service.canvas_repo.get_for_update.return_value = MagicMock(
            id=uuid4(), head_version_id=uuid4()
        )
        service.canvas_repo.check_access.return_value = True
        service.version_repo.get.return_value = MagicMock(
            canvas_id=uuid4(), version_number=1, content_hash="hash"
        )
        service.block_repo.get_by_version.return_value = [
            MagicMock(id=block1_id),
            MagicMock(id=block2_id),
        ]
        
        await service.restore_version(
            canvas_id=uuid4(),
            version_id=uuid4(),
            tenant_id=uuid4(),
            user_id=uuid4(),
        )
        
        # Verify copy_to_version was called with original block IDs
        calls = service.block_repo.copy_to_version.call_args_list
        copied_ids = [call[0][0] for call in calls]
        assert block1_id in copied_ids
        assert block2_id in copied_ids
    
    @pytest.mark.asyncio
    async def test_restore_forbidden_without_permission(self, service):
        """Test that restore fails without edit permission."""
        service.canvas_repo.get_for_update.return_value = MagicMock()
        service.canvas_repo.check_access.return_value = False
        
        with pytest.raises(ForbiddenError):
            await service.restore_version(
                canvas_id=uuid4(),
                version_id=uuid4(),
                tenant_id=uuid4(),
                user_id=uuid4(),
            )
    
    @pytest.mark.asyncio
    async def test_restore_invalid_version(self, service):
        """Test that restore fails with invalid version ID."""
        service.canvas_repo.get_for_update.return_value = MagicMock()
        service.canvas_repo.check_access.return_value = True
        service.version_repo.get.return_value = None
        
        with pytest.raises(InvalidVersionError):
            await service.restore_version(
                canvas_id=uuid4(),
                version_id=uuid4(),
                tenant_id=uuid4(),
                user_id=uuid4(),
            )
```

### 9.2 Integration Tests

```python
# packages/canvas/backend/tests/integration/test_restore_api.py

import pytest
from httpx import AsyncClient
from uuid import uuid4


class TestRestoreAPI:
    """Integration tests for POST /v1/canvases/{id}:restore"""
    
    @pytest.mark.asyncio
    async def test_restore_success(
        self,
        client: AsyncClient,
        auth_headers: dict,
        canvas_with_versions: dict,
    ):
        """Test successful restore operation."""
        canvas_id = canvas_with_versions["id"]
        version_to_restore = canvas_with_versions["versions"][1]["id"]  # v1
        
        response = await client.post(
            f"/v1/canvases/{canvas_id}:restore",
            json={"version_id": version_to_restore},
            headers={
                **auth_headers,
                "X-Idempotency-Key": str(uuid4()),
            },
        )
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["version"]["reason"] == "restore"
        assert data["version"]["source_version"] == version_to_restore
        assert data["version"]["number"] > canvas_with_versions["current_version"]
    
    @pytest.mark.asyncio
    async def test_restore_creates_new_version(
        self,
        client: AsyncClient,
        auth_headers: dict,
        canvas_with_versions: dict,
    ):
        """Test that restore creates new version, doesn't delete."""
        canvas_id = canvas_with_versions["id"]
        original_version_count = len(canvas_with_versions["versions"])
        version_to_restore = canvas_with_versions["versions"][1]["id"]
        
        await client.post(
            f"/v1/canvases/{canvas_id}:restore",
            json={"version_id": version_to_restore},
            headers=auth_headers,
        )
        
        # Get versions again
        versions_response = await client.get(
            f"/v1/canvases/{canvas_id}/versions",
            headers=auth_headers,
        )
        
        new_version_count = versions_response.json()["pagination"]["total"]
        assert new_version_count == original_version_count + 1
    
    @pytest.mark.asyncio
    async def test_restore_idempotency(
        self,
        client: AsyncClient,
        auth_headers: dict,
        canvas_with_versions: dict,
    ):
        """Test idempotent restore returns same result."""
        canvas_id = canvas_with_versions["id"]
        version_to_restore = canvas_with_versions["versions"][0]["id"]
        idempotency_key = str(uuid4())
        
        headers = {
            **auth_headers,
            "X-Idempotency-Key": idempotency_key,
        }
        
        # First request
        response1 = await client.post(
            f"/v1/canvases/{canvas_id}:restore",
            json={"version_id": version_to_restore},
            headers=headers,
        )
        
        # Second request (same idempotency key)
        response2 = await client.post(
            f"/v1/canvases/{canvas_id}:restore",
            json={"version_id": version_to_restore},
            headers=headers,
        )
        
        assert response1.status_code == 200
        assert response2.status_code == 200
        assert response1.json()["version"]["id"] == response2.json()["version"]["id"]
    
    @pytest.mark.asyncio
    async def test_restore_invalid_version(
        self,
        client: AsyncClient,
        auth_headers: dict,
        canvas_with_versions: dict,
    ):
        """Test restore with invalid version ID."""
        canvas_id = canvas_with_versions["id"]
        
        response = await client.post(
            f"/v1/canvases/{canvas_id}:restore",
            json={"version_id": str(uuid4())},  # Non-existent
            headers=auth_headers,
        )
        
        assert response.status_code == 400
        assert response.json()["error"]["code"] == "INVALID_VERSION"
    
    @pytest.mark.asyncio
    async def test_restore_forbidden(
        self,
        client: AsyncClient,
        viewer_headers: dict,  # User with only view permission
        canvas_with_versions: dict,
    ):
        """Test restore fails for users without edit permission."""
        canvas_id = canvas_with_versions["id"]
        version_to_restore = canvas_with_versions["versions"][0]["id"]
        
        response = await client.post(
            f"/v1/canvases/{canvas_id}:restore",
            json={"version_id": version_to_restore},
            headers=viewer_headers,
        )
        
        assert response.status_code == 403
```

---

## 10. Audit Event

```json
{
  "event_type": "canvas.restored",
  "occurred_at": "2026-01-07T15:30:00.000Z",
  "tenant_id": "tenant-uuid",
  "user_id": "user-uuid",
  "resource_type": "canvas",
  "resource_id": "canvas-uuid",
  "event_data": {
    "source_version_id": "source-version-uuid",
    "source_version_number": 3,
    "new_version_id": "new-version-uuid",
    "new_version_number": 11,
    "blocks_restored": 12
  }
}
```

---

## 11. Dependencies

| Dependency | Type | Story |
|------------|------|-------|
| STORY-013 | Required | View version history to select version |
| STORY-001 | Required | Canvas must exist |
| STORY-019 | Related | Restore creates new head version |
| EPIC-007 | Required | Auth, audit infrastructure |

---

## 12. Notes & Considerations

### 12.1 Version Graph After Restore

```
Before restore (version 3 selected):
    v1 ????????? v2 ????????? v3 ????????? v4 ????????? v5 (head)

After restore:
    v1 ????????? v2 ????????? v3 ????????? v4 ????????? v5 ????????? v6 (head)
                    ???                    ???
                    ????????????????????? copied to ????????????
                    
    v6.parent_id = v5
    v6.source_version = v3
    v6.reason = "restore"
```

### 12.2 Block ID Stability

When restoring, block IDs from the source version are preserved. This is critical for:
- CRDT compatibility (future)
- Reference integrity
- Analytics and tracking

### 12.3 Performance

- Restore involves copying all blocks, which may be slow for large canvases
- Consider background job for canvases with 100+ blocks
- Timeout: 30 seconds max for restore operation

---

## 13. Related Stories

- [STORY-019](./STORY-019-restore-creates-new-version.md) - Restore creates new head version
- [STORY-020](./STORY-020-audit-restore-event.md) - Audit canvas.restored events
- [STORY-021](./STORY-021-preview-version.md) - Preview version before restoring

---

*End of Story*

