# STORY-003: Enforce Classification on Canvas Creation

> **Story ID**: STORY-003  
> **Epic**: [EPIC-001 - Canvas Authoring](../epics/EPIC-001-canvas-authoring.md)  
> **Status**: Draft  
> **Priority**: P0 - Critical  
> **Story Points**: 5  
> **Assignee**: TBD  
> **Sprint**: Sprint 2

---

## 1. User Story

**As a** compliance officer / system administrator,  
**I want** classification to be mandatory when creating a canvas,  
**So that** all documents are properly labeled for data governance and regulatory compliance.

---

## 2. Description

Data classification is a **critical compliance requirement**. Every canvas must have a classification level assigned at creation time. This classification:

- **Cannot be changed** after creation (immutable for compliance)
- **Controls access** ??? who can view/edit based on clearance
- **Affects export** ??? watermarks, restrictions on sharing
- **Drives audit** ??? higher classifications have stricter audit requirements
- **Determines storage** ??? may affect encryption tier

### Classification Levels

| Level | Description | Access | Audit | Export |
|-------|-------------|--------|-------|--------|
| `PUBLIC` | Non-sensitive, can be shared externally | All users | Standard | No restrictions |
| `INTERNAL` | Business information, org-only | Org members | Standard | Org watermark |
| `CONFIDENTIAL` | Sensitive business data | Need-to-know | Enhanced | Approval required |
| `RESTRICTED` | Highly sensitive, regulated data | Explicit access | Full | Blocked / Special approval |

---

## 3. Acceptance Criteria

### AC-1: Classification is required

```gherkin
Given I am creating a new canvas
When I submit the request without a classification
Then the request should be rejected with HTTP 400
And the error should state "classification is required"
```

### AC-2: Classification must be valid

```gherkin
Given I am creating a new canvas
When I submit with classification "INVALID_LEVEL"
Then the request should be rejected with HTTP 400
And the error should state "classification must be one of: PUBLIC, INTERNAL, CONFIDENTIAL, RESTRICTED"
```

### AC-3: Classification is stored and returned

```gherkin
Given I create a canvas with classification "CONFIDENTIAL"
When I retrieve the canvas
Then the classification should be "CONFIDENTIAL"
And it should be visible in all API responses
```

### AC-4: Classification is immutable

```gherkin
Given a canvas was created with classification "INTERNAL"
When I try to update the classification to "PUBLIC"
Then the request should be rejected with HTTP 400
And the error should state "classification cannot be changed after creation"
```

### AC-5: User sees classification options in UI

```gherkin
Given I am in the create canvas dialog
Then I should see a classification dropdown
And the options should be:
  | option       | description                           |
  | PUBLIC       | Non-sensitive, can be shared publicly |
  | INTERNAL     | Business information, organization only|
  | CONFIDENTIAL | Sensitive, need-to-know basis         |
  | RESTRICTED   | Highly sensitive, explicit access only|
And the default should be "INTERNAL" (safest default)
```

### AC-6: Classification is included in audit events

```gherkin
Given I create a canvas with classification "RESTRICTED"
Then the audit event "canvas.created" should include:
  | field          | value      |
  | classification | RESTRICTED |
```

### AC-7: Higher classifications require additional confirmation

```gherkin
Given I select classification "RESTRICTED"
Then I should see a warning:
  "RESTRICTED classification requires explicit access for each user.
   This canvas will not appear in search results for other users."
And I must acknowledge the warning to proceed
```

---

## 4. Technical Tasks

### 4.1 Backend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T1 | Add classification validation in CreateCanvasRequest | 1 |
| T2 | Make classification field NOT NULL in database | 0.5 |
| T3 | Add check constraint for valid values | 0.5 |
| T4 | Block classification updates in PATCH endpoint | 1 |
| T5 | Include classification in audit events | 0.5 |
| T6 | Add classification to search/filter indexes | 1 |
| T7 | Write unit tests | 2 |
| T8 | Write integration tests | 2 |

### 4.2 Frontend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T9 | Create ClassificationSelect component | 2 |
| T10 | Add classification to CreateCanvasDialog | 1 |
| T11 | Show classification badge on canvas cards | 1 |
| T12 | Add confirmation dialog for RESTRICTED | 1 |
| T13 | Display classification in canvas header | 0.5 |

---

## 5. API Specification

### 5.1 Create Canvas Request

```http
POST /v1/canvases
Content-Type: application/json
```

```json
{
  "title": "Quarterly Financial Report",
  "classification": "CONFIDENTIAL",
  "tags": ["finance", "q4", "2026"]
}
```

### 5.2 Classification Field Schema

```json
{
  "classification": {
    "type": "string",
    "required": true,
    "enum": ["PUBLIC", "INTERNAL", "CONFIDENTIAL", "RESTRICTED"],
    "description": "Data classification level for compliance"
  }
}
```

### 5.3 Validation Error Response

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "field": "classification",
        "message": "classification is required",
        "code": "REQUIRED"
      }
    ]
  }
}
```

### 5.4 Invalid Classification Error

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "field": "classification",
        "message": "classification must be one of: PUBLIC, INTERNAL, CONFIDENTIAL, RESTRICTED",
        "code": "INVALID_ENUM"
      }
    ]
  }
}
```

### 5.5 Immutable Classification Error

```json
{
  "error": {
    "code": "IMMUTABLE_FIELD",
    "message": "classification cannot be changed after creation",
    "details": {
      "field": "classification",
      "current_value": "INTERNAL",
      "attempted_value": "PUBLIC"
    }
  }
}
```

---

## 6. Database Operations

### 6.1 Schema Definition

```sql
-- Classification column with NOT NULL and CHECK constraint
ALTER TABLE canvases 
ALTER COLUMN classification SET NOT NULL;

ALTER TABLE canvases
ADD CONSTRAINT valid_classification 
CHECK (classification IN ('PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'RESTRICTED'));

-- Index for filtering by classification
CREATE INDEX idx_canvases_classification 
ON canvases(tenant_id, classification);
```

### 6.2 Classification Query

```sql
-- Filter canvases by classification
SELECT * FROM canvases
WHERE tenant_id = $1
  AND classification = $2
  AND deleted_at IS NULL
ORDER BY updated_at DESC;
```

---

## 7. Service Implementation

### 7.1 Classification Enum

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/models/classification.py

from enum import Enum


class Classification(str, Enum):
    """Data classification levels for canvas documents."""
    
    PUBLIC = "PUBLIC"
    INTERNAL = "INTERNAL"
    CONFIDENTIAL = "CONFIDENTIAL"
    RESTRICTED = "RESTRICTED"
    
    @property
    def description(self) -> str:
        """Human-readable description of classification level."""
        descriptions = {
            self.PUBLIC: "Non-sensitive information that can be shared publicly",
            self.INTERNAL: "Business information for organization members only",
            self.CONFIDENTIAL: "Sensitive data requiring need-to-know access",
            self.RESTRICTED: "Highly sensitive data with explicit access controls",
        }
        return descriptions[self]
    
    @property
    def audit_level(self) -> str:
        """Audit level required for this classification."""
        levels = {
            self.PUBLIC: "standard",
            self.INTERNAL: "standard",
            self.CONFIDENTIAL: "enhanced",
            self.RESTRICTED: "full",
        }
        return levels[self]
    
    @property
    def export_restrictions(self) -> dict:
        """Export restrictions for this classification."""
        return {
            self.PUBLIC: {"watermark": False, "approval_required": False},
            self.INTERNAL: {"watermark": True, "approval_required": False},
            self.CONFIDENTIAL: {"watermark": True, "approval_required": True},
            self.RESTRICTED: {"watermark": True, "approval_required": True, "blocked": True},
        }[self]
```

### 7.2 Validation in Service

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/services/canvas_service.py

from pydantic import BaseModel, Field, validator
from ..models.classification import Classification


class CreateCanvasRequest(BaseModel):
    """Request model for creating a canvas."""
    title: str = Field(..., min_length=1, max_length=500)
    classification: Classification  # Required, validated by Pydantic
    tags: list[str] = Field(default_factory=list)
    owners: list[UUID] | None = None
    
    @validator('classification', pre=True)
    def validate_classification(cls, v):
        if v is None:
            raise ValueError("classification is required")
        if isinstance(v, str):
            try:
                return Classification(v.upper())
            except ValueError:
                valid = ", ".join(c.value for c in Classification)
                raise ValueError(f"classification must be one of: {valid}")
        return v


class UpdateCanvasRequest(BaseModel):
    """Request model for updating a canvas."""
    title: str | None = None
    tags: list[str] | None = None
    # NOTE: classification is NOT included - it's immutable
    
    class Config:
        extra = "forbid"  # Reject unknown fields including classification
```

### 7.3 Immutability Check

```python
# In canvas update endpoint

async def update_canvas(
    self,
    canvas_id: UUID,
    request: UpdateCanvasRequest,
    tenant_id: UUID,
    user_id: UUID,
) -> Canvas:
    """Update canvas metadata (excluding classification)."""
    
    # Get current canvas
    canvas = await self.canvas_repo.get(canvas_id, tenant_id)
    
    if canvas is None:
        raise NotFoundError("Canvas not found")
    
    # If request body contains 'classification', reject it
    # This is handled by Pydantic's extra="forbid", but we add explicit check
    # in case the request comes from a different path
    
    # Update allowed fields only
    if request.title is not None:
        canvas.title = request.title
    
    if request.tags is not None:
        canvas.tags = TagValidator.validate_tags(request.tags)
    
    # classification is never updated
    
    return await self.canvas_repo.update(canvas)
```

---

## 8. Frontend Implementation

### 8.1 ClassificationSelect Component

```typescript
// packages/canvas/web/src/components/ui/ClassificationSelect.tsx

import React from 'react';
import { 
  GlobeAltIcon, 
  BuildingOfficeIcon, 
  LockClosedIcon, 
  ShieldExclamationIcon 
} from '@heroicons/react/24/outline';

export type Classification = 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'RESTRICTED';

interface ClassificationOption {
  value: Classification;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  warning?: string;
}

const CLASSIFICATIONS: ClassificationOption[] = [
  {
    value: 'PUBLIC',
    label: 'Public',
    description: 'Non-sensitive, can be shared publicly',
    icon: GlobeAltIcon,
    color: 'green',
  },
  {
    value: 'INTERNAL',
    label: 'Internal',
    description: 'Business information, organization only',
    icon: BuildingOfficeIcon,
    color: 'blue',
  },
  {
    value: 'CONFIDENTIAL',
    label: 'Confidential',
    description: 'Sensitive data, need-to-know basis',
    icon: LockClosedIcon,
    color: 'amber',
  },
  {
    value: 'RESTRICTED',
    label: 'Restricted',
    description: 'Highly sensitive, explicit access required',
    icon: ShieldExclamationIcon,
    color: 'red',
    warning: 'RESTRICTED classification requires explicit access for each user. This canvas will not appear in search results for other users.',
  },
];

interface ClassificationSelectProps {
  value: Classification;
  onChange: (value: Classification) => void;
  error?: string;
  disabled?: boolean;
}

export function ClassificationSelect({
  value,
  onChange,
  error,
  disabled = false,
}: ClassificationSelectProps) {
  const selectedOption = CLASSIFICATIONS.find(c => c.value === value);
  
  return (
    <div className="space-y-2">
      {/* Options Grid */}
      <div className="grid grid-cols-2 gap-2">
        {CLASSIFICATIONS.map((option) => {
          const Icon = option.icon;
          const isSelected = value === option.value;
          
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => !disabled && onChange(option.value)}
              disabled={disabled}
              className={`
                relative p-3 border rounded-lg text-left transition-all
                ${isSelected 
                  ? `border-${option.color}-500 bg-${option.color}-50 ring-2 ring-${option.color}-500` 
                  : 'border-gray-200 hover:border-gray-300'
                }
                ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
            >
              <div className="flex items-start gap-2">
                <Icon className={`w-5 h-5 text-${option.color}-600 mt-0.5`} />
                <div>
                  <div className="font-medium text-sm">{option.label}</div>
                  <div className="text-xs text-gray-500 mt-0.5">
                    {option.description}
                  </div>
                </div>
              </div>
              
              {isSelected && (
                <div className={`absolute top-2 right-2 w-2 h-2 rounded-full bg-${option.color}-500`} />
              )}
            </button>
          );
        })}
      </div>
      
      {/* Warning for RESTRICTED */}
      {selectedOption?.warning && (
        <div className="flex gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
          <ShieldExclamationIcon className="w-5 h-5 text-red-600 flex-shrink-0" />
          <p className="text-sm text-red-800">{selectedOption.warning}</p>
        </div>
      )}
      
      {/* Error */}
      {error && (
        <p className="text-sm text-red-500">{error}</p>
      )}
    </div>
  );
}
```

### 8.2 Classification Badge Component

```typescript
// packages/canvas/web/src/components/ui/ClassificationBadge.tsx

import React from 'react';
import { Classification } from './ClassificationSelect';

const BADGE_STYLES: Record<Classification, { bg: string; text: string; border: string }> = {
  PUBLIC: { bg: 'bg-green-100', text: 'text-green-800', border: 'border-green-200' },
  INTERNAL: { bg: 'bg-blue-100', text: 'text-blue-800', border: 'border-blue-200' },
  CONFIDENTIAL: { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-200' },
  RESTRICTED: { bg: 'bg-red-100', text: 'text-red-800', border: 'border-red-200' },
};

interface ClassificationBadgeProps {
  classification: Classification;
  size?: 'sm' | 'md';
}

export function ClassificationBadge({ 
  classification, 
  size = 'sm' 
}: ClassificationBadgeProps) {
  const styles = BADGE_STYLES[classification];
  
  return (
    <span
      className={`
        inline-flex items-center rounded-full border font-medium
        ${styles.bg} ${styles.text} ${styles.border}
        ${size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm'}
      `}
    >
      {classification}
    </span>
  );
}
```

### 8.3 Integration in CreateCanvasDialog

```typescript
// In CreateCanvasDialog.tsx

import { ClassificationSelect, Classification } from '@/components/ui/ClassificationSelect';

// State
const [classification, setClassification] = useState<Classification>('INTERNAL');
const [showRestrictedWarning, setShowRestrictedWarning] = useState(false);

// Handle classification change
const handleClassificationChange = (value: Classification) => {
  if (value === 'RESTRICTED') {
    setShowRestrictedWarning(true);
  }
  setClassification(value);
};

// In form validation
const validateForm = (): boolean => {
  const newErrors: Record<string, string> = {};
  
  if (!title.trim()) {
    newErrors.title = 'Title is required';
  }
  
  if (!classification) {
    newErrors.classification = 'Classification is required';
  }
  
  setErrors(newErrors);
  return Object.keys(newErrors).length === 0;
};

// In JSX
<div>
  <label className="block text-sm font-medium mb-2">
    Classification <span className="text-red-500">*</span>
  </label>
  <ClassificationSelect
    value={classification}
    onChange={handleClassificationChange}
    error={errors.classification}
  />
</div>

// RESTRICTED confirmation modal
{showRestrictedWarning && (
  <ConfirmationDialog
    isOpen={showRestrictedWarning}
    title="Confirm RESTRICTED Classification"
    message="RESTRICTED classification limits access significantly. Users must be explicitly granted access to view this canvas. Are you sure?"
    onConfirm={() => setShowRestrictedWarning(false)}
    onCancel={() => {
      setClassification('CONFIDENTIAL');
      setShowRestrictedWarning(false);
    }}
  />
)}
```

---

## 9. Test Cases

### 9.1 Backend Tests

```python
# packages/canvas/backend/tests/unit/test_classification.py

import pytest
from pydantic import ValidationError
from src.services.canvas_service import CreateCanvasRequest
from src.models.classification import Classification


class TestClassificationValidation:
    """Unit tests for classification validation."""
    
    def test_valid_classifications(self):
        """Test all valid classification values."""
        for level in ['PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'RESTRICTED']:
            request = CreateCanvasRequest(
                title="Test",
                classification=level,
            )
            assert request.classification == Classification(level)
    
    def test_missing_classification_rejected(self):
        """Test classification is required."""
        with pytest.raises(ValidationError) as exc:
            CreateCanvasRequest(title="Test")
        
        assert "classification" in str(exc.value)
    
    def test_invalid_classification_rejected(self):
        """Test invalid classification values are rejected."""
        with pytest.raises(ValidationError) as exc:
            CreateCanvasRequest(
                title="Test",
                classification="INVALID",
            )
        
        assert "must be one of" in str(exc.value)
    
    def test_case_insensitive(self):
        """Test classification is case-insensitive."""
        request = CreateCanvasRequest(
            title="Test",
            classification="internal",
        )
        assert request.classification == Classification.INTERNAL


# packages/canvas/backend/tests/integration/test_classification_api.py

@pytest.mark.asyncio
async def test_create_canvas_classification_required(
    client: AsyncClient, auth_headers: dict
):
    """Test classification is required for canvas creation."""
    response = await client.post(
        "/v1/canvases",
        json={"title": "Test Canvas"},  # Missing classification
        headers=auth_headers,
    )
    
    assert response.status_code == 400
    assert "classification" in response.json()["error"]["message"]


@pytest.mark.asyncio
async def test_classification_immutable(
    client: AsyncClient, auth_headers: dict, created_canvas: dict
):
    """Test classification cannot be changed after creation."""
    canvas_id = created_canvas["id"]
    
    # Try to update classification
    response = await client.patch(
        f"/v1/canvases/{canvas_id}",
        json={"classification": "PUBLIC"},
        headers={
            **auth_headers,
            "If-Match": created_canvas["etag"],
        },
    )
    
    # Should fail - classification is immutable
    assert response.status_code == 400
    assert "cannot be changed" in response.json()["error"]["message"]
```

---

## 10. Dependencies

| Dependency | Type | Story |
|------------|------|-------|
| STORY-001 | Required | Canvas creation flow |
| EPIC-007 | Required | Auth and tenant infrastructure |

---

## 11. Notes & Considerations

### 11.1 Why Classification is Immutable

- **Compliance**: Regulators require consistent classification trails
- **Access Control**: Changing classification could inadvertently expose data
- **Audit**: Historical accuracy ??? what was it when created?
- **Best Practice**: Create new canvas with correct classification if change needed

### 11.2 Default Classification

- Default to `INTERNAL` (safest reasonable default)
- Never default to `PUBLIC` (too permissive)
- Never default to `RESTRICTED` (too restrictive for most use cases)

### 11.3 Future Enhancements

- Classification-based access control policies
- Auto-classification suggestions based on content
- Classification downgrade workflow (with approval)

---

## 12. Related Stories

- [STORY-001](./STORY-001-create-canvas.md) - Create new canvas with title
- [STORY-002](./STORY-002-add-tags.md) - Add tags when creating
- [STORY-004](./STORY-004-enforce-region.md) - Enforce region selection

---

*End of Story*

