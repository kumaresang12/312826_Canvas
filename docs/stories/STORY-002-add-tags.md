# STORY-002: Add Tags When Creating a Canvas

> **Story ID**: STORY-002  
> **Epic**: [EPIC-001 - Canvas Authoring](../epics/EPIC-001-canvas-authoring.md)  
> **Status**: Draft  
> **Priority**: P1 - Important  
> **Story Points**: 2  
> **Assignee**: TBD  
> **Sprint**: Sprint 2

---

## 1. User Story

**As a** Canvas user,  
**I want to** add tags when creating a canvas,  
**So that** I can organize and categorize my documents for easier discovery and filtering.

---

## 2. Description

Tags are optional metadata that help users organize their canvases. This story extends the canvas creation flow to support:

- Adding multiple tags during creation
- Tag validation (length, character restrictions)
- Maximum tag limit enforcement
- Tag suggestions based on tenant's existing tags

Tags are stored as a string array in the canvas record and are indexed for efficient filtering.

---

## 3. Acceptance Criteria

### AC-1: User can add tags during canvas creation

```gherkin
Given I am creating a new canvas
When I enter tags "planning", "2026", "quarterly"
And I submit the create request
Then the canvas should be created with those tags
And the tags should appear in the canvas metadata
```

### AC-2: Tags are optional

```gherkin
Given I am creating a new canvas
When I do not provide any tags
Then the canvas should be created successfully
And the tags array should be empty
```

### AC-3: Tag validation is enforced

```gherkin
Given I am creating a canvas
When I try to add a tag with more than 50 characters
Then validation should fail
And I should see error "Tag must be 50 characters or less"

Given I am creating a canvas
When I try to add more than 20 tags
Then validation should fail
And I should see error "Maximum 20 tags allowed"

Given I am creating a canvas
When I try to add a tag with special characters "tag@#$"
Then the tag should be sanitized or rejected
```

### AC-4: Duplicate tags are prevented

```gherkin
Given I am creating a canvas
When I try to add the same tag twice "planning", "planning"
Then only one instance of "planning" should be saved
```

### AC-5: Tags are case-normalized

```gherkin
Given I add tags "Planning", "PLANNING", "planning"
Then only one tag "planning" should be saved (lowercase normalized)
```

### AC-6: Tag suggestions are provided (optional enhancement)

```gherkin
Given I am in the tag input field
When I start typing "plan"
Then I should see suggestions like "planning", "plan-2026"
And suggestions should come from tags used in other canvases in my tenant
```

---

## 4. Technical Tasks

### 4.1 Backend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T1 | Add tag validation in CreateCanvasRequest | 1 |
| T2 | Implement tag normalization (lowercase, dedupe) | 1 |
| T3 | Add GIN index on tags column for efficient filtering | 0.5 |
| T4 | Implement tag suggestions endpoint (optional) | 2 |
| T5 | Write unit tests for tag validation | 1 |

### 4.2 Frontend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T6 | Create TagInput component with chip display | 2 |
| T7 | Add tag input to CreateCanvasDialog | 1 |
| T8 | Implement tag autocomplete (optional) | 2 |
| T9 | Add client-side validation | 0.5 |

---

## 5. API Specification

### 5.1 Create Canvas with Tags

```http
POST /v1/canvases
Content-Type: application/json
Authorization: Bearer {token}
```

### 5.2 Request Body

```json
{
  "title": "Q4 Planning Document",
  "classification": "INTERNAL",
  "tags": ["planning", "2026", "quarterly", "budget"]
}
```

### 5.3 Tag Field Schema

```json
{
  "tags": {
    "type": "array",
    "items": {
      "type": "string",
      "minLength": 1,
      "maxLength": 50,
      "pattern": "^[a-z0-9][a-z0-9-_]*$"
    },
    "maxItems": 20,
    "uniqueItems": true,
    "default": []
  }
}
```

### 5.4 Response

```json
{
  "id": "canvas-uuid",
  "title": "Q4 Planning Document",
  "classification": "INTERNAL",
  "tags": ["planning", "2026", "quarterly", "budget"],
  "region": "us-east-1",
  "version": { "id": "version-uuid", "number": 1 },
  "etag": "W/\"abc123\""
}
```

### 5.5 Tag Suggestions Endpoint (Optional)

```http
GET /v1/canvases/tags/suggestions?prefix=plan&limit=10
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
```

**Response:**
```json
{
  "suggestions": [
    { "tag": "planning", "count": 45 },
    { "tag": "plan-2026", "count": 12 },
    { "tag": "plan-quarterly", "count": 8 }
  ]
}
```

---

## 6. Database Operations

### 6.1 Tag Storage

Tags are stored as a PostgreSQL array in the `canvases` table:

```sql
-- Column definition (already exists)
tags TEXT[] DEFAULT '{}'

-- GIN index for efficient tag filtering
CREATE INDEX idx_canvases_tags ON canvases USING GIN (tags);
```

### 6.2 Tag Query Examples

```sql
-- Find canvases with specific tag
SELECT * FROM canvases 
WHERE tenant_id = $1 
  AND 'planning' = ANY(tags);

-- Find canvases with all specified tags
SELECT * FROM canvases 
WHERE tenant_id = $1 
  AND tags @> ARRAY['planning', '2026'];

-- Find canvases with any of specified tags
SELECT * FROM canvases 
WHERE tenant_id = $1 
  AND tags && ARRAY['planning', 'budget'];
```

### 6.3 Tag Suggestions Query

```sql
-- Get popular tags with prefix match
SELECT 
    unnest(tags) AS tag,
    COUNT(*) AS usage_count
FROM canvases
WHERE tenant_id = $1
  AND deleted_at IS NULL
GROUP BY tag
HAVING unnest(tags) LIKE $2 || '%'  -- prefix match
ORDER BY usage_count DESC
LIMIT $3;
```

---

## 7. Service Implementation

### 7.1 Tag Validation

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/validators/tag_validator.py

import re
from typing import List
from pydantic import validator


class TagValidator:
    """Validator for canvas tags."""
    
    MAX_TAGS = 20
    MAX_TAG_LENGTH = 50
    TAG_PATTERN = re.compile(r'^[a-z0-9][a-z0-9\-_]*$')
    
    @classmethod
    def validate_tags(cls, tags: List[str]) -> List[str]:
        """
        Validate and normalize tags.
        
        - Converts to lowercase
        - Removes duplicates
        - Validates length and character restrictions
        - Enforces maximum count
        """
        if tags is None:
            return []
        
        # Normalize: lowercase and strip whitespace
        normalized = [tag.lower().strip() for tag in tags]
        
        # Remove empty strings
        normalized = [tag for tag in normalized if tag]
        
        # Validate each tag
        validated = []
        for tag in normalized:
            if len(tag) > cls.MAX_TAG_LENGTH:
                raise ValueError(f"Tag '{tag[:20]}...' exceeds {cls.MAX_TAG_LENGTH} characters")
            
            if not cls.TAG_PATTERN.match(tag):
                raise ValueError(
                    f"Tag '{tag}' contains invalid characters. "
                    "Use only lowercase letters, numbers, hyphens, and underscores."
                )
            
            validated.append(tag)
        
        # Remove duplicates while preserving order
        seen = set()
        unique = []
        for tag in validated:
            if tag not in seen:
                seen.add(tag)
                unique.append(tag)
        
        # Enforce max count
        if len(unique) > cls.MAX_TAGS:
            raise ValueError(f"Maximum {cls.MAX_TAGS} tags allowed")
        
        return unique
```

### 7.2 Tag Suggestions Service

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/services/tag_service.py

from uuid import UUID
from typing import List
from pydantic import BaseModel

from ..repositories.canvas_repository import CanvasRepository


class TagSuggestion(BaseModel):
    tag: str
    count: int


class TagService:
    """Service for tag operations."""
    
    def __init__(self, canvas_repo: CanvasRepository):
        self.canvas_repo = canvas_repo
    
    async def get_suggestions(
        self,
        tenant_id: UUID,
        prefix: str,
        limit: int = 10,
    ) -> List[TagSuggestion]:
        """
        Get tag suggestions based on prefix.
        
        Returns popular tags in the tenant that match the prefix.
        """
        # Sanitize prefix
        prefix = prefix.lower().strip()
        if len(prefix) < 2:
            return []
        
        # Query popular tags
        results = await self.canvas_repo.get_popular_tags(
            tenant_id=tenant_id,
            prefix=prefix,
            limit=min(limit, 20),
        )
        
        return [
            TagSuggestion(tag=row.tag, count=row.usage_count)
            for row in results
        ]
```

---

## 8. Frontend Implementation

### 8.1 TagInput Component

```typescript
// packages/canvas/web/src/components/ui/TagInput.tsx

import React, { useState, useRef, KeyboardEvent } from 'react';
import { XMarkIcon } from '@heroicons/react/20/solid';

interface TagInputProps {
  id?: string;
  value: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  maxTags?: number;
  maxTagLength?: number;
  suggestions?: string[];
  error?: string;
  disabled?: boolean;
}

export function TagInput({
  id,
  value,
  onChange,
  placeholder = 'Add tag...',
  maxTags = 20,
  maxTagLength = 50,
  suggestions = [],
  error,
  disabled = false,
}: TagInputProps) {
  const [inputValue, setInputValue] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  
  const normalizeTag = (tag: string): string => {
    return tag.toLowerCase().trim().replace(/[^a-z0-9\-_]/g, '');
  };
  
  const addTag = (tag: string) => {
    const normalized = normalizeTag(tag);
    
    if (!normalized) return;
    if (normalized.length > maxTagLength) return;
    if (value.includes(normalized)) return;
    if (value.length >= maxTags) return;
    
    onChange([...value, normalized]);
    setInputValue('');
    setShowSuggestions(false);
  };
  
  const removeTag = (tagToRemove: string) => {
    onChange(value.filter(tag => tag !== tagToRemove));
  };
  
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(inputValue);
    } else if (e.key === 'Backspace' && !inputValue && value.length > 0) {
      removeTag(value[value.length - 1]);
    }
  };
  
  const filteredSuggestions = suggestions.filter(
    s => s.startsWith(inputValue.toLowerCase()) && !value.includes(s)
  );
  
  return (
    <div className="relative">
      {/* Tags Container */}
      <div
        className={`
          flex flex-wrap gap-2 p-2 border rounded-md bg-white min-h-[42px]
          ${error ? 'border-red-500' : 'border-gray-300'}
          ${disabled ? 'bg-gray-100 cursor-not-allowed' : 'focus-within:ring-2 focus-within:ring-blue-500'}
        `}
        onClick={() => inputRef.current?.focus()}
      >
        {/* Tag Chips */}
        {value.map(tag => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 px-2 py-1 text-sm bg-blue-100 text-blue-800 rounded-md"
          >
            {tag}
            {!disabled && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeTag(tag);
                }}
                className="text-blue-600 hover:text-blue-800"
              >
                <XMarkIcon className="w-4 h-4" />
              </button>
            )}
          </span>
        ))}
        
        {/* Input */}
        {value.length < maxTags && !disabled && (
          <input
            ref={inputRef}
            id={id}
            type="text"
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              setShowSuggestions(true);
            }}
            onKeyDown={handleKeyDown}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
            placeholder={value.length === 0 ? placeholder : ''}
            className="flex-1 min-w-[100px] outline-none text-sm"
          />
        )}
      </div>
      
      {/* Error Message */}
      {error && (
        <p className="mt-1 text-sm text-red-500">{error}</p>
      )}
      
      {/* Character/Count Info */}
      <div className="mt-1 flex justify-between text-xs text-gray-500">
        <span>{value.length}/{maxTags} tags</span>
        {inputValue && (
          <span>{inputValue.length}/{maxTagLength} characters</span>
        )}
      </div>
      
      {/* Suggestions Dropdown */}
      {showSuggestions && filteredSuggestions.length > 0 && (
        <ul className="absolute z-10 w-full mt-1 bg-white border rounded-md shadow-lg max-h-48 overflow-auto">
          {filteredSuggestions.map(suggestion => (
            <li
              key={suggestion}
              onClick={() => addTag(suggestion)}
              className="px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
            >
              {suggestion}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

### 8.2 Integration in CreateCanvasDialog

```typescript
// In CreateCanvasDialog.tsx - add to form

import { TagInput } from '@/components/ui/TagInput';
import { useTagSuggestions } from '@/hooks/useTagSuggestions';

// Inside component:
const [tags, setTags] = useState<string[]>([]);
const { data: suggestions } = useTagSuggestions(/* prefix from input */);

// In JSX:
<div>
  <label htmlFor="tags" className="block text-sm font-medium">
    Tags
  </label>
  <TagInput
    id="tags"
    value={tags}
    onChange={setTags}
    placeholder="Add tags (press Enter or comma)"
    suggestions={suggestions}
    maxTags={20}
  />
  <p className="mt-1 text-xs text-gray-500">
    Tags help organize and find canvases. Use lowercase letters, numbers, hyphens, or underscores.
  </p>
</div>
```

---

## 9. Test Cases

### 9.1 Unit Tests (Backend)

```python
# packages/canvas/backend/tests/unit/test_tag_validator.py

import pytest
from src.validators.tag_validator import TagValidator


class TestTagValidator:
    """Unit tests for TagValidator."""
    
    def test_empty_tags(self):
        """Test empty tags list."""
        assert TagValidator.validate_tags([]) == []
        assert TagValidator.validate_tags(None) == []
    
    def test_lowercase_normalization(self):
        """Test tags are normalized to lowercase."""
        tags = ["Planning", "BUDGET", "Q4"]
        result = TagValidator.validate_tags(tags)
        assert result == ["planning", "budget", "q4"]
    
    def test_duplicate_removal(self):
        """Test duplicate tags are removed."""
        tags = ["planning", "Planning", "PLANNING"]
        result = TagValidator.validate_tags(tags)
        assert result == ["planning"]
    
    def test_whitespace_trimming(self):
        """Test whitespace is trimmed."""
        tags = ["  planning  ", " budget "]
        result = TagValidator.validate_tags(tags)
        assert result == ["planning", "budget"]
    
    def test_max_length_validation(self):
        """Test tag length limit."""
        long_tag = "a" * 51
        with pytest.raises(ValueError, match="exceeds 50 characters"):
            TagValidator.validate_tags([long_tag])
    
    def test_max_count_validation(self):
        """Test tag count limit."""
        tags = [f"tag{i}" for i in range(21)]
        with pytest.raises(ValueError, match="Maximum 20 tags"):
            TagValidator.validate_tags(tags)
    
    def test_invalid_characters(self):
        """Test invalid character rejection."""
        with pytest.raises(ValueError, match="invalid characters"):
            TagValidator.validate_tags(["tag@invalid"])
        
        with pytest.raises(ValueError, match="invalid characters"):
            TagValidator.validate_tags(["tag with spaces"])
    
    def test_valid_characters(self):
        """Test valid characters are accepted."""
        tags = ["valid-tag", "tag_with_underscore", "tag123", "123tag"]
        result = TagValidator.validate_tags(tags)
        assert len(result) == 4
    
    def test_preserve_order(self):
        """Test tag order is preserved."""
        tags = ["zebra", "apple", "banana"]
        result = TagValidator.validate_tags(tags)
        assert result == ["zebra", "apple", "banana"]
```

### 9.2 Integration Tests

```python
# packages/canvas/backend/tests/integration/test_canvas_tags_api.py

import pytest
from httpx import AsyncClient


class TestCanvasTagsAPI:
    """Integration tests for canvas tag functionality."""
    
    @pytest.mark.asyncio
    async def test_create_canvas_with_tags(
        self, client: AsyncClient, auth_headers: dict
    ):
        """Test creating canvas with tags."""
        response = await client.post(
            "/v1/canvases",
            json={
                "title": "Tagged Canvas",
                "classification": "INTERNAL",
                "tags": ["planning", "2026", "quarterly"],
            },
            headers=auth_headers,
        )
        
        assert response.status_code == 201
        data = response.json()
        assert data["tags"] == ["planning", "2026", "quarterly"]
    
    @pytest.mark.asyncio
    async def test_create_canvas_without_tags(
        self, client: AsyncClient, auth_headers: dict
    ):
        """Test creating canvas without tags."""
        response = await client.post(
            "/v1/canvases",
            json={
                "title": "Untagged Canvas",
                "classification": "INTERNAL",
            },
            headers=auth_headers,
        )
        
        assert response.status_code == 201
        data = response.json()
        assert data["tags"] == []
    
    @pytest.mark.asyncio
    async def test_tag_normalization(
        self, client: AsyncClient, auth_headers: dict
    ):
        """Test tags are normalized."""
        response = await client.post(
            "/v1/canvases",
            json={
                "title": "Test Canvas",
                "classification": "INTERNAL",
                "tags": ["UPPERCASE", "  spaces  ", "MixedCase"],
            },
            headers=auth_headers,
        )
        
        assert response.status_code == 201
        data = response.json()
        assert data["tags"] == ["uppercase", "spaces", "mixedcase"]
    
    @pytest.mark.asyncio
    async def test_duplicate_tags_removed(
        self, client: AsyncClient, auth_headers: dict
    ):
        """Test duplicate tags are deduplicated."""
        response = await client.post(
            "/v1/canvases",
            json={
                "title": "Test Canvas",
                "classification": "INTERNAL",
                "tags": ["planning", "Planning", "PLANNING"],
            },
            headers=auth_headers,
        )
        
        assert response.status_code == 201
        data = response.json()
        assert data["tags"] == ["planning"]
    
    @pytest.mark.asyncio
    async def test_too_many_tags_rejected(
        self, client: AsyncClient, auth_headers: dict
    ):
        """Test excessive tags are rejected."""
        response = await client.post(
            "/v1/canvases",
            json={
                "title": "Test Canvas",
                "classification": "INTERNAL",
                "tags": [f"tag{i}" for i in range(21)],
            },
            headers=auth_headers,
        )
        
        assert response.status_code == 400
        assert "Maximum 20 tags" in response.json()["error"]["message"]
```

### 9.3 Frontend Tests

```typescript
// packages/canvas/web/src/components/ui/__tests__/TagInput.test.tsx

import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TagInput } from '../TagInput';

describe('TagInput', () => {
  it('renders empty state correctly', () => {
    const onChange = jest.fn();
    render(<TagInput value={[]} onChange={onChange} />);
    
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(screen.getByText('0/20 tags')).toBeInTheDocument();
  });
  
  it('adds tag on Enter', async () => {
    const onChange = jest.fn();
    render(<TagInput value={[]} onChange={onChange} />);
    
    const input = screen.getByRole('textbox');
    await userEvent.type(input, 'planning{enter}');
    
    expect(onChange).toHaveBeenCalledWith(['planning']);
  });
  
  it('adds tag on comma', async () => {
    const onChange = jest.fn();
    render(<TagInput value={[]} onChange={onChange} />);
    
    const input = screen.getByRole('textbox');
    await userEvent.type(input, 'budget,');
    
    expect(onChange).toHaveBeenCalledWith(['budget']);
  });
  
  it('removes tag on X click', async () => {
    const onChange = jest.fn();
    render(<TagInput value={['planning', 'budget']} onChange={onChange} />);
    
    const removeButtons = screen.getAllByRole('button');
    await userEvent.click(removeButtons[0]);
    
    expect(onChange).toHaveBeenCalledWith(['budget']);
  });
  
  it('normalizes tags to lowercase', async () => {
    const onChange = jest.fn();
    render(<TagInput value={[]} onChange={onChange} />);
    
    const input = screen.getByRole('textbox');
    await userEvent.type(input, 'PLANNING{enter}');
    
    expect(onChange).toHaveBeenCalledWith(['planning']);
  });
  
  it('prevents duplicate tags', async () => {
    const onChange = jest.fn();
    render(<TagInput value={['planning']} onChange={onChange} />);
    
    const input = screen.getByRole('textbox');
    await userEvent.type(input, 'planning{enter}');
    
    expect(onChange).not.toHaveBeenCalled();
  });
  
  it('enforces max tags limit', () => {
    const tags = Array.from({ length: 20 }, (_, i) => `tag${i}`);
    const onChange = jest.fn();
    render(<TagInput value={tags} onChange={onChange} maxTags={20} />);
    
    // Input should not be visible when max reached
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
```

---

## 10. Dependencies

| Dependency | Type | Story |
|------------|------|-------|
| STORY-001 | Required | Canvas creation must exist |

---

## 11. Notes & Considerations

### 11.1 Tag Naming Conventions

- Tags should be lowercase
- Use hyphens or underscores for multi-word tags
- Avoid special characters
- Keep tags concise and descriptive

### 11.2 Performance

- GIN index enables efficient tag-based filtering
- Tag suggestions query is cached for 5 minutes
- Limit suggestions to 10-20 items

### 11.3 Future Enhancements

- Tag management UI (rename, merge, delete unused)
- Tag-based canvas filtering in list view
- Tag analytics (most used tags)
- Tag permissions (admin-only tags)

---

## 12. Related Stories

- [STORY-001](./STORY-001-create-canvas.md) - Create new canvas with title
- [STORY-003](./STORY-003-enforce-classification.md) - Enforce classification on creation
- [STORY-004](./STORY-004-enforce-region.md) - Enforce region selection

---

*End of Story*

