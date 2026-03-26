# STORY-006: Add Text/Markdown Block

> **Story ID**: STORY-006  
> **Epic**: [EPIC-001 - Canvas Authoring](../epics/EPIC-001-canvas-authoring.md)  
> **Status**: Draft  
> **Priority**: P0 - Critical  
> **Story Points**: 3  
> **Assignee**: TBD  
> **Sprint**: Sprint 2

---

## 1. User Story

**As a** Canvas user,  
**I want to** add a text/markdown block to my canvas,  
**So that** I can write formatted content including headings, paragraphs, lists, and links.

---

## 2. Description

This story implements the ability to add text/markdown blocks to a canvas. Markdown blocks are the primary content type in Canvas and support:

- Headings (H1-H6)
- Paragraphs
- Bold, italic, strikethrough
- Ordered and unordered lists
- Links
- Inline code
- Block quotes

When a user adds a text block:
1. A new block is created with a stable UUID
2. The block is inserted at the specified position
3. A new version is created (append-only history)
4. The canvas ETag is updated for OCC
5. An audit event is emitted

---

## 3. Acceptance Criteria

### AC-1: User can add an empty text block

```gherkin
Given I am viewing a canvas I have edit permission on
When I click the "Add Block" button
And I select "Text" from the block type menu
Then a new empty text block should be inserted
And the block should have a unique stable ID
And the cursor should be focused in the new block
And a new version should be created
```

### AC-2: User can add text block at specific position

```gherkin
Given I have a canvas with 3 existing blocks
When I add a new text block between block 1 and block 2
Then the new block should be inserted at position 1
And existing block 2 should move to position 2
And existing block 3 should move to position 3
And all block IDs should remain unchanged
```

### AC-3: User can write markdown content

```gherkin
Given I have an empty text block
When I type "# Hello World"
And I press Enter
And I type "This is a paragraph with **bold** text"
Then the markdown should be saved as-is
And the preview should render:
  | Input              | Rendered                     |
  | # Hello World      | <h1>Hello World</h1>         |
  | **bold**           | <strong>bold</strong>        |
```

### AC-4: Block has stable ID across edits

```gherkin
Given I have a text block with ID "block-123"
When I edit the content multiple times
Then the block ID should remain "block-123"
And the ID should be the same in all versions
```

### AC-5: Optimistic concurrency is enforced

```gherkin
Given I have a canvas with ETag "etag-v1"
When I submit a PATCH request to add a block
And the If-Match header is "etag-v1"
And the current ETag is "etag-v2" (someone else edited)
Then the system should return 409 Conflict
And the response should include the current version info
```

### AC-6: Version is created on block addition

```gherkin
Given I have a canvas at version 5
When I add a new text block
Then a new version 6 should be created
And version 6 should have parent_id pointing to version 5
And the canvas head_version_id should point to version 6
```

### AC-7: Audit event is emitted

```gherkin
Given I successfully add a text block
Then an audit event "canvas.updated" should be emitted
And the event should contain:
  | field           | value                    |
  | canvas_id       | <canvas ID>              |
  | version_id      | <new version ID>         |
  | blocks_added    | 1                        |
  | block_types     | ["text"]                 |
```

---

## 4. Technical Tasks

### 4.1 Backend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T1 | Implement block model and validation | 2 |
| T2 | Update PATCH /v1/canvases/{id} to handle block operations | 4 |
| T3 | Implement block position reordering logic | 3 |
| T4 | Implement version creation with blocks | 3 |
| T5 | Generate stable block IDs (UUIDv7) | 1 |
| T6 | Write unit tests for block operations | 3 |
| T7 | Write integration tests | 2 |

### 4.2 Frontend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T8 | Create TextBlock component | 4 |
| T9 | Implement markdown editor (textarea with preview) | 6 |
| T10 | Implement "Add Block" menu UI | 2 |
| T11 | Handle block insertion at position | 2 |
| T12 | Implement optimistic updates | 3 |
| T13 | Handle conflict errors | 2 |

---

## 5. API Specification

### 5.1 Add Block Request

```http
PATCH /v1/canvases/{canvas_id}
Content-Type: application/json
Authorization: Bearer {jwt_token}
If-Match: "{current_etag}"
X-Tenant-ID: {tenant_id}
X-Idempotency-Key: {uuid}
```

### 5.2 Request Body Schema

```json
{
  "operations": [
    {
      "op": "add",
      "block": {
        "id": {
          "type": "string",
          "format": "uuid",
          "description": "Client-generated stable block ID (UUIDv7 recommended)"
        },
        "type": {
          "type": "string",
          "enum": ["text", "code", "table", "reference"],
          "description": "Block type"
        },
        "position": {
          "type": "integer",
          "minimum": 0,
          "description": "Zero-based position in block list"
        },
        "content": {
          "type": "object",
          "description": "Block-type specific content"
        }
      }
    }
  ]
}
```

### 5.3 Text Block Content Schema

```json
{
  "markdown": {
    "type": "string",
    "maxLength": 100000,
    "description": "Raw markdown content"
  },
  "plain_text": {
    "type": "string",
    "description": "Extracted plain text for search indexing"
  }
}
```

### 5.4 Request Example

```json
{
  "operations": [
    {
      "op": "add",
      "block": {
        "id": "01912345-6789-7def-8abc-123456789abc",
        "type": "text",
        "position": 0,
        "content": {
          "markdown": "# Introduction\n\nThis is the first paragraph of my canvas.\n\n## Key Points\n\n- Point one\n- Point two\n- Point three",
          "plain_text": "Introduction This is the first paragraph of my canvas. Key Points Point one Point two Point three"
        }
      }
    }
  ]
}
```

### 5.5 Response (200 OK)

```json
{
  "id": "canvas-uuid",
  "version": {
    "id": "new-version-uuid",
    "number": 6,
    "parent_id": "previous-version-uuid"
  },
  "etag": "W/\"new-etag-abc123\"",
  "blocks_affected": [
    {
      "id": "01912345-6789-7def-8abc-123456789abc",
      "operation": "added",
      "position": 0
    }
  ]
}
```

### 5.6 Response (409 Conflict)

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "Canvas was modified by another user",
    "current_version": {
      "id": "other-version-uuid",
      "number": 7,
      "author": {
        "id": "other-user-uuid",
        "name": "Jane Doe"
      },
      "created_at": "2026-01-07T12:00:00Z"
    },
    "your_base_version": 5,
    "resolution": "Fetch latest version and reapply your changes"
  }
}
```

---

## 6. Database Operations

### 6.1 Create New Version with Block

```sql
-- Transaction: Add block and create new version
BEGIN;

-- 1. Get current head version
SELECT head_version_id, etag
FROM canvases
WHERE id = $1 AND tenant_id = $2
FOR UPDATE;

-- 2. Verify ETag matches (OCC check)
-- If not matching, ROLLBACK and return 409

-- 3. Create new version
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
    $3,                          -- new version ID
    $1,                          -- canvas_id
    $4,                          -- parent_id (current head)
    $5,                          -- version_number (current + 1)
    $6,                          -- author_id
    NOW(),
    'edit',
    $7                           -- content_hash
)
RETURNING *;

-- 4. Copy existing blocks to new version (with position shift if needed)
INSERT INTO blocks (id, version_id, block_type, position, content, metadata)
SELECT 
    id,                          -- Keep same block ID (stable)
    $3,                          -- New version ID
    block_type,
    CASE 
        WHEN position >= $8 THEN position + 1  -- Shift blocks after insert position
        ELSE position
    END,
    content,
    metadata
FROM blocks
WHERE version_id = $4;           -- From parent version

-- 5. Insert new block
INSERT INTO blocks (id, version_id, block_type, position, content, metadata)
VALUES (
    $9,                          -- block_id (client-generated)
    $3,                          -- new version_id
    $10,                         -- block_type ('text')
    $8,                          -- position
    $11,                         -- content (JSONB)
    '{}'                         -- metadata
);

-- 6. Update canvas head version and ETag
UPDATE canvases
SET 
    head_version_id = $3,
    etag = $12,
    updated_at = NOW()
WHERE id = $1;

COMMIT;
```

### 6.2 Block Table Indexes

```sql
-- Ensure efficient block retrieval
CREATE INDEX idx_blocks_version_position ON blocks(version_id, position);

-- Ensure block IDs are unique within a version
CREATE UNIQUE INDEX idx_blocks_version_block ON blocks(version_id, id);
```

---

## 7. Service Implementation

### 7.1 Block Model

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/models/block.py

from uuid import UUID
from typing import Optional, Literal
from pydantic import BaseModel, Field
from datetime import datetime


class TextBlockContent(BaseModel):
    """Content schema for text/markdown blocks."""
    markdown: str = Field(..., max_length=100000)
    plain_text: Optional[str] = None  # Auto-generated if not provided
    
    def model_post_init(self, __context):
        """Generate plain_text from markdown if not provided."""
        if self.plain_text is None:
            self.plain_text = self._extract_plain_text(self.markdown)
    
    @staticmethod
    def _extract_plain_text(markdown: str) -> str:
        """Extract plain text from markdown for search indexing."""
        import re
        # Remove markdown syntax
        text = re.sub(r'[#*_`\[\]()]', '', markdown)
        text = re.sub(r'\n+', ' ', text)
        return text.strip()


class Block(BaseModel):
    """Block model representing a content block in a canvas."""
    id: UUID
    version_id: UUID
    block_type: Literal["text", "code", "table", "reference"]
    position: int = Field(..., ge=0)
    content: dict  # Type-specific content
    metadata: dict = Field(default_factory=dict)
    
    @classmethod
    def create_text_block(
        cls,
        block_id: UUID,
        version_id: UUID,
        position: int,
        markdown: str,
    ) -> "Block":
        """Factory method to create a text block."""
        content = TextBlockContent(markdown=markdown)
        return cls(
            id=block_id,
            version_id=version_id,
            block_type="text",
            position=position,
            content=content.model_dump(),
        )


class BlockOperation(BaseModel):
    """Represents a block operation in a PATCH request."""
    op: Literal["add", "update", "delete", "move"]
    block: Optional[dict] = None  # For add/update
    block_id: Optional[UUID] = None  # For delete/move
    position: Optional[int] = None  # For move
```

### 7.2 Block Service

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/services/block_service.py

from uuid import UUID, uuid4
from typing import List, Optional
from datetime import datetime
import hashlib

from ..models.block import Block, BlockOperation, TextBlockContent
from ..models.canvas import CanvasVersion
from ..repositories.block_repository import BlockRepository
from ..repositories.version_repository import VersionRepository
from ..repositories.canvas_repository import CanvasRepository
from ..events.audit_emitter import AuditEmitter
from ..exceptions import ConflictError, ValidationError


class BlockService:
    """Service for block operations."""
    
    def __init__(
        self,
        block_repo: BlockRepository,
        version_repo: VersionRepository,
        canvas_repo: CanvasRepository,
        audit_emitter: AuditEmitter,
    ):
        self.block_repo = block_repo
        self.version_repo = version_repo
        self.canvas_repo = canvas_repo
        self.audit_emitter = audit_emitter
    
    async def apply_operations(
        self,
        canvas_id: UUID,
        tenant_id: UUID,
        user_id: UUID,
        operations: List[BlockOperation],
        expected_etag: str,
        idempotency_key: Optional[str] = None,
    ) -> dict:
        """
        Apply block operations to a canvas.
        
        This creates a new version with the modified blocks.
        """
        # Check idempotency
        if idempotency_key:
            existing = await self.canvas_repo.get_operation_result(
                idempotency_key, tenant_id
            )
            if existing:
                return existing
        
        async with self.canvas_repo.transaction() as tx:
            # Get current canvas state (with lock)
            canvas = await self.canvas_repo.get_for_update(
                canvas_id, tenant_id, tx
            )
            
            if canvas is None:
                raise ValidationError("Canvas not found")
            
            # Verify ETag (OCC)
            if canvas.etag != expected_etag.strip('"').lstrip('W/').strip('"'):
                current_version = await self.version_repo.get(canvas.head_version_id)
                raise ConflictError(
                    message="Canvas was modified by another user",
                    current_version=current_version,
                    your_base_etag=expected_etag,
                )
            
            # Get current blocks
            current_blocks = await self.block_repo.get_by_version(
                canvas.head_version_id
            )
            
            # Apply operations to create new block list
            new_blocks, affected = self._apply_operations(
                current_blocks, operations
            )
            
            # Create new version
            new_version_id = uuid4()
            current_version_number = await self.version_repo.get_version_number(
                canvas.head_version_id
            )
            
            content_hash = self._hash_blocks(new_blocks)
            new_etag = self._generate_etag(canvas_id, current_version_number + 1)
            
            new_version = CanvasVersion(
                id=new_version_id,
                canvas_id=canvas_id,
                parent_id=canvas.head_version_id,
                version_number=current_version_number + 1,
                author_id=user_id,
                reason="edit",
                content_hash=content_hash,
            )
            
            # Persist
            await self.version_repo.create(new_version, tx)
            
            for block in new_blocks:
                block.version_id = new_version_id
                await self.block_repo.create(block, tx)
            
            await self.canvas_repo.update_head_version(
                canvas_id, new_version_id, new_etag, tx
            )
            
            if idempotency_key:
                await self.canvas_repo.store_operation_result(
                    idempotency_key, tenant_id, {
                        "version_id": str(new_version_id),
                        "etag": new_etag,
                    }, tx
                )
        
        # Emit audit event
        await self.audit_emitter.emit(
            event_type="canvas.updated",
            tenant_id=tenant_id,
            user_id=user_id,
            resource_type="canvas",
            resource_id=canvas_id,
            event_data={
                "version_id": str(new_version_id),
                "version_number": current_version_number + 1,
                "blocks_added": len([a for a in affected if a["operation"] == "added"]),
                "blocks_updated": len([a for a in affected if a["operation"] == "updated"]),
                "blocks_deleted": len([a for a in affected if a["operation"] == "deleted"]),
                "block_types": list(set(b.block_type for b in new_blocks)),
            }
        )
        
        return {
            "id": str(canvas_id),
            "version": {
                "id": str(new_version_id),
                "number": current_version_number + 1,
                "parent_id": str(canvas.head_version_id),
            },
            "etag": f'W/"{new_etag}"',
            "blocks_affected": affected,
        }
    
    def _apply_operations(
        self,
        current_blocks: List[Block],
        operations: List[BlockOperation],
    ) -> tuple[List[Block], List[dict]]:
        """Apply operations to block list and return new list + affected."""
        blocks = list(current_blocks)  # Copy
        affected = []
        
        for op in operations:
            if op.op == "add":
                block_data = op.block
                position = block_data.get("position", len(blocks))
                
                # Validate position
                if position < 0 or position > len(blocks):
                    raise ValidationError(f"Invalid position: {position}")
                
                # Shift existing blocks
                for b in blocks:
                    if b.position >= position:
                        b.position += 1
                
                # Create new block
                new_block = Block(
                    id=UUID(block_data["id"]),
                    version_id=UUID("00000000-0000-0000-0000-000000000000"),  # Will be set later
                    block_type=block_data["type"],
                    position=position,
                    content=block_data["content"],
                    metadata=block_data.get("metadata", {}),
                )
                
                blocks.insert(position, new_block)
                affected.append({
                    "id": str(new_block.id),
                    "operation": "added",
                    "position": position,
                })
            
            elif op.op == "update":
                block_data = op.block
                block_id = UUID(block_data["id"])
                
                block = next((b for b in blocks if b.id == block_id), None)
                if block is None:
                    raise ValidationError(f"Block not found: {block_id}")
                
                block.content = block_data["content"]
                if "metadata" in block_data:
                    block.metadata = block_data["metadata"]
                
                affected.append({
                    "id": str(block_id),
                    "operation": "updated",
                    "position": block.position,
                })
            
            elif op.op == "delete":
                block_id = op.block_id
                
                block = next((b for b in blocks if b.id == block_id), None)
                if block is None:
                    raise ValidationError(f"Block not found: {block_id}")
                
                position = block.position
                blocks.remove(block)
                
                # Shift remaining blocks
                for b in blocks:
                    if b.position > position:
                        b.position -= 1
                
                affected.append({
                    "id": str(block_id),
                    "operation": "deleted",
                    "position": position,
                })
            
            elif op.op == "move":
                block_id = op.block_id
                new_position = op.position
                
                block = next((b for b in blocks if b.id == block_id), None)
                if block is None:
                    raise ValidationError(f"Block not found: {block_id}")
                
                old_position = block.position
                
                # Remove from old position
                blocks.remove(block)
                
                # Adjust positions
                for b in blocks:
                    if b.position > old_position:
                        b.position -= 1
                
                # Insert at new position
                for b in blocks:
                    if b.position >= new_position:
                        b.position += 1
                
                block.position = new_position
                blocks.insert(new_position, block)
                
                affected.append({
                    "id": str(block_id),
                    "operation": "moved",
                    "from_position": old_position,
                    "to_position": new_position,
                })
        
        # Re-normalize positions
        blocks.sort(key=lambda b: b.position)
        for i, block in enumerate(blocks):
            block.position = i
        
        return blocks, affected
    
    def _hash_blocks(self, blocks: List[Block]) -> str:
        """Generate content hash from blocks."""
        content = "".join(
            f"{b.id}:{b.block_type}:{b.position}:{str(b.content)}"
            for b in sorted(blocks, key=lambda b: b.position)
        )
        return hashlib.sha256(content.encode()).hexdigest()
    
    def _generate_etag(self, canvas_id: UUID, version_number: int) -> str:
        """Generate ETag from canvas ID and version."""
        content = f"{canvas_id}:{version_number}:{datetime.utcnow().isoformat()}"
        return hashlib.sha256(content.encode()).hexdigest()[:24]
```

---

## 8. Frontend Implementation

### 8.1 TextBlock Component

```typescript
// packages/canvas/web/src/components/blocks/TextBlock.tsx

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { Block } from '@/types/canvas';
import { useDebounce } from '@/hooks/useDebounce';

interface TextBlockProps {
  block: Block;
  isEditing: boolean;
  onUpdate: (blockId: string, content: { markdown: string }) => void;
  onFocus: () => void;
  onBlur: () => void;
}

export function TextBlock({
  block,
  isEditing,
  onUpdate,
  onFocus,
  onBlur,
}: TextBlockProps) {
  const [markdown, setMarkdown] = useState(block.content.markdown || '');
  const [showPreview, setShowPreview] = useState(!isEditing);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  
  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [markdown]);
  
  // Debounce updates to server
  const debouncedUpdate = useDebounce((value: string) => {
    onUpdate(block.id, { markdown: value });
  }, 500);
  
  const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setMarkdown(value);
    debouncedUpdate(value);
  }, [debouncedUpdate]);
  
  const handleFocus = useCallback(() => {
    setShowPreview(false);
    onFocus();
  }, [onFocus]);
  
  const handleBlur = useCallback(() => {
    if (markdown.trim()) {
      setShowPreview(true);
    }
    onBlur();
  }, [markdown, onBlur]);
  
  // Render markdown preview
  const renderPreview = useCallback(() => {
    const html = marked(markdown, { breaks: true });
    const sanitized = DOMPurify.sanitize(html);
    return { __html: sanitized };
  }, [markdown]);
  
  return (
    <div 
      className="text-block group relative"
      data-block-id={block.id}
      data-block-type="text"
    >
      {/* Block toolbar */}
      <div className="absolute -left-10 top-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          className="p-1 text-gray-400 hover:text-gray-600"
          title="Drag to reorder"
        >
          ??????
        </button>
      </div>
      
      {/* Editor / Preview */}
      {showPreview && markdown.trim() ? (
        <div
          className="prose prose-sm max-w-none cursor-text"
          onClick={handleFocus}
          dangerouslySetInnerHTML={renderPreview()}
        />
      ) : (
        <textarea
          ref={textareaRef}
          value={markdown}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder="Type markdown here... (# for heading, **bold**, *italic*, - for lists)"
          className="w-full resize-none border-0 outline-none bg-transparent font-mono text-sm"
          rows={1}
          autoFocus={isEditing}
        />
      )}
    </div>
  );
}
```

### 8.2 Add Block Menu

```typescript
// packages/canvas/web/src/components/AddBlockMenu.tsx

import React from 'react';
import { v7 as uuidv7 } from 'uuid';
import { Popover } from '@/components/ui/Popover';
import { 
  DocumentTextIcon, 
  CodeBracketIcon, 
  TableCellsIcon,
  LinkIcon 
} from '@heroicons/react/24/outline';

interface AddBlockMenuProps {
  position: number;
  onAddBlock: (block: {
    id: string;
    type: string;
    position: number;
    content: any;
  }) => void;
  onClose: () => void;
}

const BLOCK_TYPES = [
  {
    type: 'text',
    label: 'Text',
    description: 'Write with markdown formatting',
    icon: DocumentTextIcon,
    defaultContent: { markdown: '', plain_text: '' },
  },
  {
    type: 'code',
    label: 'Code',
    description: 'Add code with syntax highlighting',
    icon: CodeBracketIcon,
    defaultContent: { code: '', language: 'javascript' },
  },
  {
    type: 'table',
    label: 'Table',
    description: 'Insert a data table',
    icon: TableCellsIcon,
    defaultContent: { columns: [], rows: [] },
  },
  {
    type: 'reference',
    label: 'Reference',
    description: 'Link to a file or resource',
    icon: LinkIcon,
    defaultContent: { reference_id: null, reference_type: 'link' },
  },
];

export function AddBlockMenu({ position, onAddBlock, onClose }: AddBlockMenuProps) {
  const handleSelect = (blockType: typeof BLOCK_TYPES[0]) => {
    onAddBlock({
      id: uuidv7(),  // Generate stable UUID
      type: blockType.type,
      position,
      content: blockType.defaultContent,
    });
    onClose();
  };
  
  return (
    <Popover onClose={onClose}>
      <div className="w-64 p-2">
        <div className="text-xs font-medium text-gray-500 mb-2 px-2">
          Add Block
        </div>
        {BLOCK_TYPES.map((blockType) => (
          <button
            key={blockType.type}
            onClick={() => handleSelect(blockType)}
            className="w-full flex items-start gap-3 p-2 rounded hover:bg-gray-100 text-left"
          >
            <blockType.icon className="w-5 h-5 text-gray-400 mt-0.5" />
            <div>
              <div className="font-medium text-sm">{blockType.label}</div>
              <div className="text-xs text-gray-500">{blockType.description}</div>
            </div>
          </button>
        ))}
      </div>
    </Popover>
  );
}
```

### 8.3 Canvas Editor State Management

```typescript
// packages/canvas/web/src/hooks/useCanvasEditor.ts

import { useState, useCallback, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { v7 as uuidv7 } from 'uuid';

import { canvasApi } from '@/api/canvas';
import { Block, Canvas } from '@/types/canvas';
import { useToast } from '@/hooks/useToast';

interface UseCanvasEditorOptions {
  canvas: Canvas;
  onConflict?: (error: any) => void;
}

export function useCanvasEditor({ canvas, onConflict }: UseCanvasEditorOptions) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [pendingOperations, setPendingOperations] = useState<any[]>([]);
  const etagRef = useRef(canvas.etag);
  
  // Update canvas mutation
  const updateMutation = useMutation({
    mutationFn: async (operations: any[]) => {
      return canvasApi.updateCanvas(canvas.id, {
        operations,
        etag: etagRef.current,
        idempotencyKey: uuidv7(),
      });
    },
    onSuccess: (data) => {
      // Update local ETag
      etagRef.current = data.etag;
      
      // Invalidate queries to refresh data
      queryClient.invalidateQueries({ queryKey: ['canvas', canvas.id] });
    },
    onError: (error: any) => {
      if (error.response?.status === 409) {
        // Conflict - someone else edited
        toast({
          title: 'Conflict detected',
          description: 'Someone else modified this canvas. Please refresh.',
          variant: 'warning',
        });
        onConflict?.(error.response.data);
      } else {
        toast({
          title: 'Failed to save',
          description: error.message,
          variant: 'error',
        });
      }
    },
  });
  
  // Add block
  const addBlock = useCallback((block: {
    id: string;
    type: string;
    position: number;
    content: any;
  }) => {
    const operation = {
      op: 'add',
      block: {
        id: block.id,
        type: block.type,
        position: block.position,
        content: block.content,
      },
    };
    
    // Optimistic update
    queryClient.setQueryData(['canvas', canvas.id], (old: Canvas) => ({
      ...old,
      blocks: [
        ...old.blocks.slice(0, block.position),
        { ...block, version_id: 'pending' },
        ...old.blocks.slice(block.position).map((b: Block) => ({
          ...b,
          position: b.position + 1,
        })),
      ],
    }));
    
    // Send to server
    updateMutation.mutate([operation]);
  }, [canvas.id, queryClient, updateMutation]);
  
  // Update block content
  const updateBlock = useCallback((blockId: string, content: any) => {
    const operation = {
      op: 'update',
      block: {
        id: blockId,
        content,
      },
    };
    
    // Optimistic update
    queryClient.setQueryData(['canvas', canvas.id], (old: Canvas) => ({
      ...old,
      blocks: old.blocks.map((b: Block) =>
        b.id === blockId ? { ...b, content } : b
      ),
    }));
    
    // Send to server (debounced in component)
    updateMutation.mutate([operation]);
  }, [canvas.id, queryClient, updateMutation]);
  
  // Delete block
  const deleteBlock = useCallback((blockId: string) => {
    const operation = {
      op: 'delete',
      block_id: blockId,
    };
    
    // Optimistic update
    queryClient.setQueryData(['canvas', canvas.id], (old: Canvas) => {
      const deletedBlock = old.blocks.find((b: Block) => b.id === blockId);
      return {
        ...old,
        blocks: old.blocks
          .filter((b: Block) => b.id !== blockId)
          .map((b: Block) => ({
            ...b,
            position: b.position > deletedBlock!.position 
              ? b.position - 1 
              : b.position,
          })),
      };
    });
    
    // Send to server
    updateMutation.mutate([operation]);
  }, [canvas.id, queryClient, updateMutation]);
  
  return {
    addBlock,
    updateBlock,
    deleteBlock,
    isSaving: updateMutation.isPending,
    error: updateMutation.error,
  };
}
```

---

## 9. Test Cases

### 9.1 Unit Tests

```python
# packages/canvas/backend/tests/unit/test_block_service.py

import pytest
from uuid import uuid4

from src.services.block_service import BlockService
from src.models.block import Block, BlockOperation


class TestBlockServiceApplyOperations:
    """Unit tests for BlockService._apply_operations"""
    
    def test_add_block_at_start(self):
        """Test adding a block at position 0."""
        service = BlockService(None, None, None, None)
        
        existing_blocks = [
            Block(id=uuid4(), version_id=uuid4(), block_type="text", position=0, content={}),
            Block(id=uuid4(), version_id=uuid4(), block_type="text", position=1, content={}),
        ]
        
        new_block_id = uuid4()
        operations = [
            BlockOperation(
                op="add",
                block={
                    "id": str(new_block_id),
                    "type": "text",
                    "position": 0,
                    "content": {"markdown": "New block"},
                }
            )
        ]
        
        new_blocks, affected = service._apply_operations(existing_blocks, operations)
        
        assert len(new_blocks) == 3
        assert new_blocks[0].id == new_block_id
        assert new_blocks[0].position == 0
        assert new_blocks[1].position == 1
        assert new_blocks[2].position == 2
        assert len(affected) == 1
        assert affected[0]["operation"] == "added"
    
    def test_add_block_at_end(self):
        """Test adding a block at the end."""
        service = BlockService(None, None, None, None)
        
        existing_blocks = [
            Block(id=uuid4(), version_id=uuid4(), block_type="text", position=0, content={}),
        ]
        
        new_block_id = uuid4()
        operations = [
            BlockOperation(
                op="add",
                block={
                    "id": str(new_block_id),
                    "type": "text",
                    "position": 1,
                    "content": {"markdown": "New block"},
                }
            )
        ]
        
        new_blocks, affected = service._apply_operations(existing_blocks, operations)
        
        assert len(new_blocks) == 2
        assert new_blocks[1].id == new_block_id
        assert new_blocks[1].position == 1
    
    def test_update_block_content(self):
        """Test updating block content."""
        service = BlockService(None, None, None, None)
        
        block_id = uuid4()
        existing_blocks = [
            Block(
                id=block_id, 
                version_id=uuid4(), 
                block_type="text", 
                position=0, 
                content={"markdown": "Old content"}
            ),
        ]
        
        operations = [
            BlockOperation(
                op="update",
                block={
                    "id": str(block_id),
                    "content": {"markdown": "Updated content"},
                }
            )
        ]
        
        new_blocks, affected = service._apply_operations(existing_blocks, operations)
        
        assert new_blocks[0].content["markdown"] == "Updated content"
        assert affected[0]["operation"] == "updated"
    
    def test_delete_block(self):
        """Test deleting a block."""
        service = BlockService(None, None, None, None)
        
        block_to_delete = uuid4()
        existing_blocks = [
            Block(id=uuid4(), version_id=uuid4(), block_type="text", position=0, content={}),
            Block(id=block_to_delete, version_id=uuid4(), block_type="text", position=1, content={}),
            Block(id=uuid4(), version_id=uuid4(), block_type="text", position=2, content={}),
        ]
        
        operations = [
            BlockOperation(op="delete", block_id=block_to_delete)
        ]
        
        new_blocks, affected = service._apply_operations(existing_blocks, operations)
        
        assert len(new_blocks) == 2
        assert all(b.id != block_to_delete for b in new_blocks)
        assert new_blocks[0].position == 0
        assert new_blocks[1].position == 1
        assert affected[0]["operation"] == "deleted"
    
    def test_stable_block_ids_across_operations(self):
        """Test that block IDs remain stable across operations."""
        service = BlockService(None, None, None, None)
        
        block1_id = uuid4()
        block2_id = uuid4()
        existing_blocks = [
            Block(id=block1_id, version_id=uuid4(), block_type="text", position=0, content={}),
            Block(id=block2_id, version_id=uuid4(), block_type="text", position=1, content={}),
        ]
        
        new_block_id = uuid4()
        operations = [
            BlockOperation(
                op="add",
                block={
                    "id": str(new_block_id),
                    "type": "text",
                    "position": 1,
                    "content": {},
                }
            )
        ]
        
        new_blocks, _ = service._apply_operations(existing_blocks, operations)
        
        # Original block IDs should be unchanged
        assert new_blocks[0].id == block1_id
        assert new_blocks[2].id == block2_id
        # New block has its own ID
        assert new_blocks[1].id == new_block_id
```

### 9.2 Integration Tests

```python
# packages/canvas/backend/tests/integration/test_add_block_api.py

import pytest
from httpx import AsyncClient
from uuid import uuid4


class TestAddBlockAPI:
    """Integration tests for adding blocks via PATCH /v1/canvases/{id}"""
    
    @pytest.mark.asyncio
    async def test_add_text_block_success(
        self, 
        client: AsyncClient, 
        auth_headers: dict,
        created_canvas: dict,
    ):
        """Test successfully adding a text block."""
        canvas_id = created_canvas["id"]
        etag = created_canvas["etag"]
        
        new_block_id = str(uuid4())
        payload = {
            "operations": [
                {
                    "op": "add",
                    "block": {
                        "id": new_block_id,
                        "type": "text",
                        "position": 0,
                        "content": {
                            "markdown": "# Hello World\n\nThis is my first block.",
                        }
                    }
                }
            ]
        }
        
        response = await client.patch(
            f"/v1/canvases/{canvas_id}",
            json=payload,
            headers={
                **auth_headers,
                "If-Match": etag,
                "X-Idempotency-Key": str(uuid4()),
            },
        )
        
        assert response.status_code == 200
        data = response.json()
        assert data["version"]["number"] == 2
        assert len(data["blocks_affected"]) == 1
        assert data["blocks_affected"][0]["id"] == new_block_id
        assert data["blocks_affected"][0]["operation"] == "added"
    
    @pytest.mark.asyncio
    async def test_add_block_conflict(
        self, 
        client: AsyncClient, 
        auth_headers: dict,
        created_canvas: dict,
    ):
        """Test conflict when ETag doesn't match."""
        canvas_id = created_canvas["id"]
        
        payload = {
            "operations": [
                {
                    "op": "add",
                    "block": {
                        "id": str(uuid4()),
                        "type": "text",
                        "position": 0,
                        "content": {"markdown": "Test"},
                    }
                }
            ]
        }
        
        response = await client.patch(
            f"/v1/canvases/{canvas_id}",
            json=payload,
            headers={
                **auth_headers,
                "If-Match": '"wrong-etag"',
            },
        )
        
        assert response.status_code == 409
        data = response.json()
        assert data["error"]["code"] == "CONFLICT"
    
    @pytest.mark.asyncio
    async def test_block_id_stability(
        self, 
        client: AsyncClient, 
        auth_headers: dict,
        created_canvas: dict,
    ):
        """Test that block IDs remain stable across versions."""
        canvas_id = created_canvas["id"]
        
        # Add first block
        block1_id = str(uuid4())
        response1 = await client.patch(
            f"/v1/canvases/{canvas_id}",
            json={
                "operations": [{
                    "op": "add",
                    "block": {
                        "id": block1_id,
                        "type": "text",
                        "position": 0,
                        "content": {"markdown": "Block 1"},
                    }
                }]
            },
            headers={
                **auth_headers,
                "If-Match": created_canvas["etag"],
            },
        )
        etag1 = response1.json()["etag"]
        
        # Add second block
        block2_id = str(uuid4())
        response2 = await client.patch(
            f"/v1/canvases/{canvas_id}",
            json={
                "operations": [{
                    "op": "add",
                    "block": {
                        "id": block2_id,
                        "type": "text",
                        "position": 1,
                        "content": {"markdown": "Block 2"},
                    }
                }]
            },
            headers={
                **auth_headers,
                "If-Match": etag1,
            },
        )
        
        # Get canvas and verify block IDs
        get_response = await client.get(
            f"/v1/canvases/{canvas_id}",
            headers=auth_headers,
        )
        
        canvas = get_response.json()
        block_ids = [b["id"] for b in canvas["blocks"]]
        
        assert block1_id in block_ids
        assert block2_id in block_ids
```

---

## 10. Dependencies

| Dependency | Type | Story |
|------------|------|-------|
| STORY-001 | Required | Canvas must exist to add blocks |
| STORY-022 | Required | OCC for concurrent edit safety |
| EPIC-007 | Required | Auth, database, audit infrastructure |

---

## 11. Notes & Considerations

### 11.1 Block ID Generation

- Use UUIDv7 (time-ordered) for client-generated block IDs
- This ensures IDs are unique and sortable
- The same ID must persist across all versions (stable IDs for CRDT-readiness)

### 11.2 Markdown Security

- All markdown is sanitized before rendering (DOMPurify)
- No script execution in rendered markdown
- Links open in new tabs with `noopener noreferrer`

### 11.3 Performance

- Block operations create new versions (append-only)
- Large canvases may accumulate many blocks ??? consider lazy loading
- Debounce content updates to reduce API calls

---

## 12. Related Stories

- [STORY-007](./STORY-007-add-code-block.md) - Add code block with syntax highlighting
- [STORY-008](./STORY-008-add-table-block.md) - Add table block
- [STORY-011](./STORY-011-delete-block.md) - Delete a block
- [STORY-012](./STORY-012-stable-block-ids.md) - Maintain stable block IDs

---

*End of Story*

