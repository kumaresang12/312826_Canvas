# STORY-013: View Version History

> **Story ID**: STORY-013  
> **Epic**: [EPIC-001 - Canvas Authoring](../epics/EPIC-001-canvas-authoring.md)  
> **Status**: Draft  
> **Priority**: P0 - Critical  
> **Story Points**: 3  
> **Assignee**: TBD  
> **Sprint**: Sprint 3

---

## 1. User Story

**As a** Canvas user,  
**I want to** view the complete version history of a canvas,  
**So that** I can see all changes made over time and who made them.

---

## 2. Description

This story implements the version history viewing functionality. Canvas maintains an **immutable, append-only version graph** where every change creates a new version. Users need to:

1. View a chronological list of all versions
2. See who authored each version
3. See when each version was created
4. Understand the reason for each version (edit, restore, auto-save)
5. Navigate through versions for review or restoration

The version history is critical for:
- **Compliance**: Audit trail of all changes
- **Recovery**: Ability to restore previous states
- **Collaboration**: Understanding team contributions
- **Debugging**: Tracking down when issues were introduced

---

## 3. Acceptance Criteria

### AC-1: User can view version history list

```gherkin
Given I am viewing a canvas I have access to
When I click the "History" button or press Ctrl+Shift+H
Then a version history panel should open
And I should see a list of all versions in reverse chronological order
And each version should display:
  | field         | example                        |
  | version_number| Version 5                      |
  | author_name   | John Doe                       |
  | author_avatar | <user avatar image>            |
  | created_at    | Jan 7, 2026 at 2:30 PM         |
  | reason        | Edit / Restore / Auto-save     |
```

### AC-2: Version history supports pagination

```gherkin
Given a canvas has 100+ versions
When I load the version history
Then the first 20 versions should be displayed
And I should see a "Load more" button
When I click "Load more"
Then the next 20 versions should be appended to the list
```

### AC-3: User can see relative timestamps

```gherkin
Given I am viewing version history
Then timestamps should be displayed as:
  | actual_time        | displayed_as          |
  | < 1 minute ago     | Just now              |
  | < 1 hour ago       | X minutes ago         |
  | < 24 hours ago     | X hours ago           |
  | < 7 days ago       | X days ago            |
  | > 7 days ago       | Jan 7, 2026           |
And hovering over the timestamp should show the exact date/time
```

### AC-4: Version reasons are clearly labeled

```gherkin
Given I am viewing version history
Then each version should have a reason badge:
  | reason    | badge_color | badge_text  |
  | edit      | blue        | Edit        |
  | restore   | purple      | Restored    |
  | auto-save | gray        | Auto-saved  |
  | initial   | green       | Created     |
```

### AC-5: User can select a version to preview

```gherkin
Given I am viewing version history
When I click on a version in the list
Then that version should be highlighted
And I should see a "Preview" button
And I should see a "Restore" button
```

### AC-6: History is read-only for viewers

```gherkin
Given I have "viewer" permission on a canvas
When I view the version history
Then I should see all versions
But I should NOT see the "Restore" button
And I should only be able to preview versions
```

---

## 4. Technical Tasks

### 4.1 Backend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T1 | Implement GET /v1/canvases/{id}/versions endpoint | 3 |
| T2 | Add pagination support (cursor-based) | 2 |
| T3 | Join with users table for author info | 1 |
| T4 | Add caching for version list | 2 |
| T5 | Write unit tests | 2 |
| T6 | Write integration tests | 2 |

### 4.2 Frontend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T7 | Create VersionHistoryPanel component | 4 |
| T8 | Create VersionListItem component | 2 |
| T9 | Implement infinite scroll / load more | 2 |
| T10 | Add keyboard shortcut (Ctrl+Shift+H) | 1 |
| T11 | Implement relative timestamp formatting | 1 |
| T12 | Style version reason badges | 1 |

---

## 5. API Specification

### 5.1 Request

```http
GET /v1/canvases/{canvas_id}/versions
Authorization: Bearer {jwt_token}
X-Tenant-ID: {tenant_id}
```

### 5.2 Query Parameters

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `limit` | integer | No | 20 | Number of versions to return (max 100) |
| `cursor` | string | No | null | Cursor for pagination (version_id) |
| `order` | string | No | desc | Sort order: `asc` or `desc` |

### 5.3 Response (200 OK)

```json
{
  "canvas_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "versions": [
    {
      "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "number": 5,
      "author": {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "name": "John Doe",
        "email": "john.doe@company.com",
        "avatar_url": "https://avatars.example.com/johndoe.png"
      },
      "created_at": "2026-01-07T14:30:00.000Z",
      "reason": "edit",
      "parent_id": "prev-version-uuid",
      "source_version": null,
      "block_count": 12,
      "content_hash": "abc123def456..."
    },
    {
      "id": "prev-version-uuid",
      "number": 4,
      "author": {
        "id": "user-uuid-2",
        "name": "Jane Smith",
        "email": "jane.smith@company.com",
        "avatar_url": null
      },
      "created_at": "2026-01-07T14:00:00.000Z",
      "reason": "restore",
      "parent_id": "older-version-uuid",
      "source_version": "restored-from-version-uuid",
      "block_count": 10,
      "content_hash": "def456ghi789..."
    }
  ],
  "pagination": {
    "total": 47,
    "has_more": true,
    "next_cursor": "cursor-for-next-page"
  }
}
```

### 5.4 Error Responses

**404 Not Found**
```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Canvas not found"
  }
}
```

**403 Forbidden**
```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "You do not have permission to view this canvas"
  }
}
```

---

## 6. Database Operations

### 6.1 Query Versions

```sql
-- Get versions with author info (paginated)
SELECT 
    cv.id,
    cv.version_number AS number,
    cv.created_at,
    cv.reason,
    cv.parent_id,
    cv.source_version,
    cv.content_hash,
    -- Author info
    u.id AS author_id,
    u.display_name AS author_name,
    u.email AS author_email,
    u.avatar_url AS author_avatar_url,
    -- Block count
    (SELECT COUNT(*) FROM blocks b WHERE b.version_id = cv.id) AS block_count
FROM canvas_versions cv
JOIN users u ON u.id = cv.author_id
WHERE cv.canvas_id = $1
  AND ($2 IS NULL OR cv.id < $2)  -- Cursor-based pagination
ORDER BY cv.version_number DESC
LIMIT $3;
```

### 6.2 Count Total Versions

```sql
-- Get total version count for pagination
SELECT COUNT(*) AS total
FROM canvas_versions
WHERE canvas_id = $1;
```

### 6.3 Indexes

```sql
-- Ensure efficient version queries
CREATE INDEX idx_versions_canvas_number_desc 
    ON canvas_versions(canvas_id, version_number DESC);

-- Index for cursor-based pagination
CREATE INDEX idx_versions_canvas_id_desc 
    ON canvas_versions(canvas_id, id DESC);
```

---

## 7. Service Implementation

### 7.1 Version History Service

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/services/version_service.py

from uuid import UUID
from typing import Optional, List
from pydantic import BaseModel
from datetime import datetime

from ..repositories.version_repository import VersionRepository
from ..repositories.canvas_repository import CanvasRepository
from ..exceptions import NotFoundError, ForbiddenError


class VersionAuthor(BaseModel):
    """Author information for a version."""
    id: UUID
    name: str
    email: str
    avatar_url: Optional[str] = None


class VersionSummary(BaseModel):
    """Summary of a canvas version."""
    id: UUID
    number: int
    author: VersionAuthor
    created_at: datetime
    reason: str
    parent_id: Optional[UUID] = None
    source_version: Optional[UUID] = None
    block_count: int
    content_hash: str


class VersionListResponse(BaseModel):
    """Response for version list endpoint."""
    canvas_id: UUID
    versions: List[VersionSummary]
    pagination: dict


class VersionService:
    """Service for version history operations."""
    
    def __init__(
        self,
        version_repo: VersionRepository,
        canvas_repo: CanvasRepository,
    ):
        self.version_repo = version_repo
        self.canvas_repo = canvas_repo
    
    async def list_versions(
        self,
        canvas_id: UUID,
        tenant_id: UUID,
        user_id: UUID,
        limit: int = 20,
        cursor: Optional[str] = None,
        order: str = "desc",
    ) -> VersionListResponse:
        """
        List versions for a canvas.
        
        Args:
            canvas_id: The canvas to get versions for
            tenant_id: The tenant ID for isolation
            user_id: The requesting user (for permission check)
            limit: Max versions to return (1-100)
            cursor: Pagination cursor (version ID)
            order: Sort order ('asc' or 'desc')
            
        Returns:
            VersionListResponse with versions and pagination info
            
        Raises:
            NotFoundError: If canvas doesn't exist
            ForbiddenError: If user doesn't have access
        """
        # Validate limit
        limit = max(1, min(100, limit))
        
        # Check canvas exists and user has access
        canvas = await self.canvas_repo.get(canvas_id, tenant_id)
        if canvas is None:
            raise NotFoundError("Canvas not found")
        
        # Permission check (handled by repository with RLS, but explicit is better)
        has_access = await self.canvas_repo.check_access(
            canvas_id, tenant_id, user_id, "read"
        )
        if not has_access:
            raise ForbiddenError("You do not have permission to view this canvas")
        
        # Parse cursor
        cursor_id = UUID(cursor) if cursor else None
        
        # Get versions
        versions = await self.version_repo.list_with_authors(
            canvas_id=canvas_id,
            limit=limit + 1,  # Fetch one extra to check has_more
            cursor=cursor_id,
            order=order,
        )
        
        # Check if there are more
        has_more = len(versions) > limit
        if has_more:
            versions = versions[:limit]
        
        # Get total count
        total = await self.version_repo.count(canvas_id)
        
        # Build response
        version_summaries = [
            VersionSummary(
                id=v.id,
                number=v.version_number,
                author=VersionAuthor(
                    id=v.author_id,
                    name=v.author_name,
                    email=v.author_email,
                    avatar_url=v.author_avatar_url,
                ),
                created_at=v.created_at,
                reason=v.reason or "edit",
                parent_id=v.parent_id,
                source_version=v.source_version,
                block_count=v.block_count,
                content_hash=v.content_hash,
            )
            for v in versions
        ]
        
        # Build pagination
        next_cursor = str(versions[-1].id) if has_more and versions else None
        
        return VersionListResponse(
            canvas_id=canvas_id,
            versions=version_summaries,
            pagination={
                "total": total,
                "has_more": has_more,
                "next_cursor": next_cursor,
            }
        )
```

### 7.2 API Endpoint

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/api/v1/versions.py

from fastapi import APIRouter, Depends, Query, HTTPException, status
from uuid import UUID

from ...services.version_service import VersionService
from ...auth.dependencies import get_current_user, get_tenant_id
from ...exceptions import NotFoundError, ForbiddenError


router = APIRouter(tags=["versions"])


@router.get(
    "/v1/canvases/{canvas_id}/versions",
    summary="List canvas versions",
    description="Get the version history of a canvas with pagination.",
)
async def list_versions(
    canvas_id: UUID,
    limit: int = Query(20, ge=1, le=100, description="Number of versions to return"),
    cursor: str | None = Query(None, description="Pagination cursor"),
    order: str = Query("desc", pattern="^(asc|desc)$", description="Sort order"),
    tenant_id: UUID = Depends(get_tenant_id),
    current_user: dict = Depends(get_current_user),
    version_service: VersionService = Depends(),
):
    """
    List all versions of a canvas.
    
    Returns versions in reverse chronological order by default.
    Use cursor-based pagination for large histories.
    """
    try:
        return await version_service.list_versions(
            canvas_id=canvas_id,
            tenant_id=tenant_id,
            user_id=current_user["user_id"],
            limit=limit,
            cursor=cursor,
            order=order,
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
```

---

## 8. Frontend Implementation

### 8.1 Version History Panel

```typescript
// packages/canvas/web/src/components/VersionHistoryPanel.tsx

import React, { useState, useCallback } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { formatDistanceToNow, format } from 'date-fns';

import { canvasApi } from '@/api/canvas';
import { Version } from '@/types/canvas';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';

interface VersionHistoryPanelProps {
  canvasId: string;
  currentVersionId: string;
  onPreview: (version: Version) => void;
  onRestore: (version: Version) => void;
  canRestore: boolean;
  onClose: () => void;
}

const REASON_BADGES: Record<string, { color: string; label: string }> = {
  initial: { color: 'green', label: 'Created' },
  edit: { color: 'blue', label: 'Edit' },
  restore: { color: 'purple', label: 'Restored' },
  'auto-save': { color: 'gray', label: 'Auto-saved' },
};

export function VersionHistoryPanel({
  canvasId,
  currentVersionId,
  onPreview,
  onRestore,
  canRestore,
  onClose,
}: VersionHistoryPanelProps) {
  const [selectedVersion, setSelectedVersion] = useState<Version | null>(null);
  
  // Fetch versions with infinite scroll
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    error,
  } = useInfiniteQuery({
    queryKey: ['versions', canvasId],
    queryFn: ({ pageParam }) => 
      canvasApi.getVersions(canvasId, { cursor: pageParam, limit: 20 }),
    getNextPageParam: (lastPage) => 
      lastPage.pagination.has_more ? lastPage.pagination.next_cursor : undefined,
    initialPageParam: undefined as string | undefined,
  });
  
  const versions = data?.pages.flatMap(page => page.versions) ?? [];
  
  const formatTimestamp = useCallback((date: string) => {
    const d = new Date(date);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffDays = diffMs / (1000 * 60 * 60 * 24);
    
    if (diffDays < 7) {
      return formatDistanceToNow(d, { addSuffix: true });
    }
    return format(d, 'MMM d, yyyy');
  }, []);
  
  const handleSelect = useCallback((version: Version) => {
    setSelectedVersion(version);
  }, []);
  
  const handlePreview = useCallback(() => {
    if (selectedVersion) {
      onPreview(selectedVersion);
    }
  }, [selectedVersion, onPreview]);
  
  const handleRestore = useCallback(() => {
    if (selectedVersion) {
      onRestore(selectedVersion);
    }
  }, [selectedVersion, onRestore]);
  
  return (
    <div className="version-history-panel w-80 border-l bg-white flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b flex items-center justify-between">
        <h2 className="font-semibold text-lg">Version History</h2>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600"
          aria-label="Close"
        >
          ???
        </button>
      </div>
      
      {/* Version List */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Spinner />
          </div>
        ) : error ? (
          <div className="p-4 text-red-500">
            Failed to load version history
          </div>
        ) : (
          <>
            {versions.map((version) => (
              <VersionListItem
                key={version.id}
                version={version}
                isSelected={selectedVersion?.id === version.id}
                isCurrent={version.id === currentVersionId}
                onSelect={() => handleSelect(version)}
                formatTimestamp={formatTimestamp}
              />
            ))}
            
            {/* Load More */}
            {hasNextPage && (
              <div className="p-4">
                <Button
                  variant="secondary"
                  onClick={() => fetchNextPage()}
                  loading={isFetchingNextPage}
                  className="w-full"
                >
                  Load more
                </Button>
              </div>
            )}
          </>
        )}
      </div>
      
      {/* Actions */}
      {selectedVersion && (
        <div className="p-4 border-t bg-gray-50 space-y-2">
          <div className="text-sm text-gray-600 mb-2">
            Version {selectedVersion.number}
            {selectedVersion.id === currentVersionId && (
              <Badge color="green" className="ml-2">Current</Badge>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={handlePreview}
              className="flex-1"
            >
              Preview
            </Button>
            {canRestore && selectedVersion.id !== currentVersionId && (
              <Button
                variant="primary"
                onClick={handleRestore}
                className="flex-1"
              >
                Restore
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}


interface VersionListItemProps {
  version: Version;
  isSelected: boolean;
  isCurrent: boolean;
  onSelect: () => void;
  formatTimestamp: (date: string) => string;
}

function VersionListItem({
  version,
  isSelected,
  isCurrent,
  onSelect,
  formatTimestamp,
}: VersionListItemProps) {
  const badge = REASON_BADGES[version.reason] || REASON_BADGES.edit;
  
  return (
    <button
      onClick={onSelect}
      className={`
        w-full p-4 text-left border-b hover:bg-gray-50 transition-colors
        ${isSelected ? 'bg-blue-50 border-l-2 border-l-blue-500' : ''}
      `}
    >
      <div className="flex items-start gap-3">
        {/* Avatar */}
        <Avatar
          src={version.author.avatar_url}
          name={version.author.name}
          size="sm"
        />
        
        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-medium text-sm truncate">
              {version.author.name}
            </span>
            {isCurrent && (
              <Badge color="green" size="sm">Current</Badge>
            )}
          </div>
          
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <Badge color={badge.color as any} size="sm">
              {badge.label}
            </Badge>
            <span 
              title={format(new Date(version.created_at), 'PPpp')}
              className="cursor-help"
            >
              {formatTimestamp(version.created_at)}
            </span>
          </div>
          
          {/* Restore source */}
          {version.reason === 'restore' && version.source_version && (
            <div className="text-xs text-purple-600 mt-1">
              Restored from earlier version
            </div>
          )}
        </div>
        
        {/* Version number */}
        <div className="text-xs text-gray-400">
          v{version.number}
        </div>
      </div>
    </button>
  );
}
```

### 8.2 Keyboard Shortcut Hook

```typescript
// packages/canvas/web/src/hooks/useKeyboardShortcut.ts

import { useEffect, useCallback } from 'react';

interface ShortcutConfig {
  key: string;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  callback: () => void;
}

export function useKeyboardShortcut(shortcuts: ShortcutConfig[]) {
  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    for (const shortcut of shortcuts) {
      const ctrlMatch = shortcut.ctrlKey ? (event.ctrlKey || event.metaKey) : true;
      const shiftMatch = shortcut.shiftKey ? event.shiftKey : !event.shiftKey;
      const altMatch = shortcut.altKey ? event.altKey : !event.altKey;
      const keyMatch = event.key.toLowerCase() === shortcut.key.toLowerCase();
      
      if (ctrlMatch && shiftMatch && altMatch && keyMatch) {
        event.preventDefault();
        shortcut.callback();
        return;
      }
    }
  }, [shortcuts]);
  
  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);
}

// Usage in canvas editor:
// useKeyboardShortcut([
//   { key: 'h', ctrlKey: true, shiftKey: true, callback: () => setShowHistory(true) },
// ]);
```

---

## 9. Test Cases

### 9.1 Backend Tests

```python
# packages/canvas/backend/tests/integration/test_version_history_api.py

import pytest
from httpx import AsyncClient


class TestVersionHistoryAPI:
    """Integration tests for GET /v1/canvases/{id}/versions"""
    
    @pytest.mark.asyncio
    async def test_list_versions_success(
        self, 
        client: AsyncClient, 
        auth_headers: dict,
        canvas_with_versions: dict,
    ):
        """Test listing versions returns correct data."""
        canvas_id = canvas_with_versions["id"]
        
        response = await client.get(
            f"/v1/canvases/{canvas_id}/versions",
            headers=auth_headers,
        )
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["canvas_id"] == canvas_id
        assert len(data["versions"]) > 0
        assert "pagination" in data
        
        # Check version structure
        version = data["versions"][0]
        assert "id" in version
        assert "number" in version
        assert "author" in version
        assert "created_at" in version
        assert "reason" in version
    
    @pytest.mark.asyncio
    async def test_versions_ordered_desc_by_default(
        self, 
        client: AsyncClient, 
        auth_headers: dict,
        canvas_with_versions: dict,
    ):
        """Test versions are in descending order by default."""
        canvas_id = canvas_with_versions["id"]
        
        response = await client.get(
            f"/v1/canvases/{canvas_id}/versions",
            headers=auth_headers,
        )
        
        data = response.json()
        versions = data["versions"]
        
        # Check descending order
        for i in range(len(versions) - 1):
            assert versions[i]["number"] > versions[i + 1]["number"]
    
    @pytest.mark.asyncio
    async def test_pagination_limit(
        self, 
        client: AsyncClient, 
        auth_headers: dict,
        canvas_with_many_versions: dict,
    ):
        """Test pagination limit is respected."""
        canvas_id = canvas_with_many_versions["id"]
        
        response = await client.get(
            f"/v1/canvases/{canvas_id}/versions?limit=5",
            headers=auth_headers,
        )
        
        data = response.json()
        assert len(data["versions"]) == 5
        assert data["pagination"]["has_more"] == True
        assert data["pagination"]["next_cursor"] is not None
    
    @pytest.mark.asyncio
    async def test_pagination_cursor(
        self, 
        client: AsyncClient, 
        auth_headers: dict,
        canvas_with_many_versions: dict,
    ):
        """Test cursor-based pagination works correctly."""
        canvas_id = canvas_with_many_versions["id"]
        
        # First page
        response1 = await client.get(
            f"/v1/canvases/{canvas_id}/versions?limit=5",
            headers=auth_headers,
        )
        page1 = response1.json()
        cursor = page1["pagination"]["next_cursor"]
        
        # Second page
        response2 = await client.get(
            f"/v1/canvases/{canvas_id}/versions?limit=5&cursor={cursor}",
            headers=auth_headers,
        )
        page2 = response2.json()
        
        # No overlap between pages
        page1_ids = {v["id"] for v in page1["versions"]}
        page2_ids = {v["id"] for v in page2["versions"]}
        assert page1_ids.isdisjoint(page2_ids)
    
    @pytest.mark.asyncio
    async def test_canvas_not_found(
        self, 
        client: AsyncClient, 
        auth_headers: dict,
    ):
        """Test 404 for non-existent canvas."""
        response = await client.get(
            "/v1/canvases/00000000-0000-0000-0000-000000000000/versions",
            headers=auth_headers,
        )
        
        assert response.status_code == 404
    
    @pytest.mark.asyncio
    async def test_forbidden_without_access(
        self, 
        client: AsyncClient, 
        other_user_headers: dict,
        private_canvas: dict,
    ):
        """Test 403 when user doesn't have access."""
        canvas_id = private_canvas["id"]
        
        response = await client.get(
            f"/v1/canvases/{canvas_id}/versions",
            headers=other_user_headers,
        )
        
        assert response.status_code == 403
```

---

## 10. Dependencies

| Dependency | Type | Story |
|------------|------|-------|
| STORY-001 | Required | Canvas must exist |
| STORY-016 | Related | Auto-save creates versions |
| EPIC-007 | Required | Auth, database infrastructure |

---

## 11. UI/UX Mockup

```
?????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????
???  Canvas Editor                                     [History] ???  ???
?????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????
???                                           ???  Version History    ???
???                                           ?????????????????????????????????????????????????????????????????????
???                                           ??? ????????????????????????????????????????????????????????? ???
???                                           ??? ??? ???? John Doe     ??? ???
???        [Canvas Content Area]              ??? ??? Edit ??? 2 min ago??? ???
???                                           ??? ???             v47 ??? ???
???                                           ??? ????????????????????????????????????????????????????????? ???
???                                           ??? ????????????????????????????????????????????????????????? ???
???                                           ??? ??? ???? Jane Smith   ??? ???
???                                           ??? ??? Restored ??? Today??? ???
???                                           ??? ???             v46 ??? ???
???                                           ??? ????????????????????????????????????????????????????????? ???
???                                           ??? ????????????????????????????????????????????????????????? ???
???                                           ??? ??? ???? John Doe     ??? ???
???                                           ??? ??? Edit ??? Yesterday??? ???
???                                           ??? ???             v45 ??? ???
???                                           ??? ????????????????????????????????????????????????????????? ???
???                                           ???                     ???
???                                           ??? [ Load more... ]    ???
???                                           ???                     ???
???                                           ?????????????????????????????????????????????????????????????????????
???                                           ??? Version 47          ???
???                                           ??? [Preview] [Restore] ???
?????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????
```

---

## 12. Related Stories

- [STORY-014](./STORY-014-version-author.md) - See who made each version
- [STORY-015](./STORY-015-version-diff.md) - See what changed between versions
- [STORY-018](./STORY-018-restore-version.md) - Restore a previous version
- [STORY-021](./STORY-021-preview-version.md) - Preview a version before restoring

---

*End of Story*

