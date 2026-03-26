# STORY-004: Enforce Region Selection on Canvas Creation

> **Story ID**: STORY-004  
> **Epic**: [EPIC-001 - Canvas Authoring](../epics/EPIC-001-canvas-authoring.md)  
> **Status**: Draft  
> **Priority**: P0 - Critical  
> **Story Points**: 3  
> **Assignee**: TBD  
> **Sprint**: Sprint 2

---

## 1. User Story

**As a** compliance/data protection officer,  
**I want** canvases to be automatically assigned to the tenant's configured region,  
**So that** data residency requirements are enforced and all data stays within regulatory boundaries.

---

## 2. Description

Data residency is a **critical compliance requirement**. Canvas documents must be stored and processed in the correct geographic region to comply with:

- **GDPR** (EU data must stay in EU)
- **CCPA** (California data protection)
- **Industry regulations** (HIPAA, SOX, etc.)
- **Corporate policies** (data sovereignty)

### Key Principles

1. **Region is derived from tenant configuration** ??? users don't choose it per-canvas
2. **Region is immutable after creation** ??? canvas cannot be moved between regions
3. **Region determines database/storage routing** ??? actual data placement
4. **API validates region header** ??? prevents cross-region requests
5. **All processing stays in region** ??? export, AI, search

---

## 3. Acceptance Criteria

### AC-1: Region is automatically set from tenant configuration

```gherkin
Given I am a user in tenant "acme-corp"
And my tenant's configured region is "eu-west-1"
When I create a new canvas
Then the canvas should automatically be assigned region "eu-west-1"
And I should NOT be prompted to select a region
```

### AC-2: Region is immutable after creation

```gherkin
Given a canvas was created in region "us-east-1"
When I try to update the region to "eu-west-1"
Then the request should be rejected with HTTP 400
And the error should state "region cannot be changed after creation"
```

### AC-3: Region is validated in API requests

```gherkin
Given my tenant's region is "us-east-1"
When I send a request with X-Region header "eu-west-1"
Then the request should be rejected with HTTP 403
And the error should state "Request region does not match tenant region"
```

### AC-4: Region is displayed to user (read-only)

```gherkin
Given I view a canvas
Then I should see the region displayed (e.g., "US East")
And it should be marked as non-editable
And hovering should explain "Data is stored in this region for compliance"
```

### AC-5: Region is included in audit events

```gherkin
Given I create a canvas
Then the audit event "canvas.created" should include:
  | field  | value     |
  | region | us-east-1 |
```

### AC-6: Canvas list shows region filter

```gherkin
Given I am an admin viewing canvases across multiple tenants
When I filter by region "eu-west-1"
Then I should only see canvases in that region
```

### AC-7: Cross-region access is blocked

```gherkin
Given canvas "doc-123" is in region "eu-west-1"
And my request is routed to "us-east-1" endpoint
When I try to access "doc-123"
Then the request should return 404 (canvas not found in this region)
```

---

## 4. Technical Tasks

### 4.1 Backend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T1 | Add region validation middleware | 2 |
| T2 | Derive region from tenant context | 1 |
| T3 | Make region immutable (block updates) | 1 |
| T4 | Add region to all canvas responses | 0.5 |
| T5 | Add region to audit events | 0.5 |
| T6 | Add region-based database routing | 3 |
| T7 | Write unit tests | 2 |
| T8 | Write integration tests | 2 |

### 4.2 Frontend Tasks

| Task | Description | Est. Hours |
|------|-------------|------------|
| T9 | Display region in canvas header/details | 1 |
| T10 | Add region badge component | 1 |
| T11 | Add region to canvas list columns | 0.5 |
| T12 | Add region tooltip explanation | 0.5 |

---

## 5. API Specification

### 5.1 Request Headers

```http
POST /v1/canvases
Authorization: Bearer {token}
X-Tenant-ID: {tenant_id}
X-Region: {region}              # Required - validated against tenant config
Content-Type: application/json
```

### 5.2 Region Validation

The `X-Region` header is required on all requests and must match the tenant's configured region:

```python
# Middleware validation
if request_region != tenant.region:
    raise ForbiddenError(
        code="REGION_MISMATCH",
        message="Request region does not match tenant region",
        details={
            "request_region": request_region,
            "tenant_region": tenant.region,
        }
    )
```

### 5.3 Response with Region

```json
{
  "id": "canvas-uuid",
  "title": "My Canvas",
  "classification": "INTERNAL",
  "region": "us-east-1",
  "region_display": "US East (N. Virginia)",
  "tags": [],
  "created_at": "2026-01-07T10:00:00Z",
  "version": { "id": "version-uuid", "number": 1 },
  "etag": "W/\"abc123\""
}
```

### 5.4 Region Mismatch Error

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

### 5.5 Region Immutable Error

```json
{
  "error": {
    "code": "IMMUTABLE_FIELD",
    "message": "region cannot be changed after creation",
    "details": {
      "field": "region",
      "current_value": "us-east-1"
    }
  }
}
```

---

## 6. Database Operations

### 6.1 Region Column

```sql
-- Region column (NOT NULL, immutable after insert)
ALTER TABLE canvases
ALTER COLUMN region SET NOT NULL;

-- Index for region-based queries
CREATE INDEX idx_canvases_region 
ON canvases(tenant_id, region);

-- Trigger to prevent region updates
CREATE OR REPLACE FUNCTION prevent_region_update()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.region IS DISTINCT FROM NEW.region THEN
        RAISE EXCEPTION 'region cannot be changed after creation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER canvases_region_immutable
BEFORE UPDATE ON canvases
FOR EACH ROW
EXECUTE FUNCTION prevent_region_update();
```

### 6.2 Supported Regions

```sql
-- Regions reference table
CREATE TABLE regions (
    code VARCHAR(20) PRIMARY KEY,
    display_name VARCHAR(100) NOT NULL,
    country_code VARCHAR(2) NOT NULL,
    is_active BOOLEAN DEFAULT true,
    
    -- Compliance flags
    gdpr_compliant BOOLEAN DEFAULT false,
    hipaa_eligible BOOLEAN DEFAULT false,
    
    CONSTRAINT valid_region_code CHECK (code ~ '^[a-z]{2}-[a-z]+-[0-9]$')
);

INSERT INTO regions (code, display_name, country_code, gdpr_compliant, hipaa_eligible) VALUES
('us-east-1', 'US East (N. Virginia)', 'US', false, true),
('us-west-2', 'US West (Oregon)', 'US', false, true),
('eu-west-1', 'EU West (Ireland)', 'IE', true, false),
('eu-central-1', 'EU Central (Frankfurt)', 'DE', true, false),
('ap-southeast-1', 'Asia Pacific (Singapore)', 'SG', false, false),
('ap-northeast-1', 'Asia Pacific (Tokyo)', 'JP', false, false);
```

---

## 7. Service Implementation

### 7.1 Region Model

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/models/region.py

from enum import Enum
from dataclasses import dataclass


class Region(str, Enum):
    """Supported regions for data residency."""
    
    US_EAST_1 = "us-east-1"
    US_WEST_2 = "us-west-2"
    EU_WEST_1 = "eu-west-1"
    EU_CENTRAL_1 = "eu-central-1"
    AP_SOUTHEAST_1 = "ap-southeast-1"
    AP_NORTHEAST_1 = "ap-northeast-1"
    
    @property
    def display_name(self) -> str:
        names = {
            self.US_EAST_1: "US East (N. Virginia)",
            self.US_WEST_2: "US West (Oregon)",
            self.EU_WEST_1: "EU West (Ireland)",
            self.EU_CENTRAL_1: "EU Central (Frankfurt)",
            self.AP_SOUTHEAST_1: "Asia Pacific (Singapore)",
            self.AP_NORTHEAST_1: "Asia Pacific (Tokyo)",
        }
        return names[self]
    
    @property
    def is_gdpr_compliant(self) -> bool:
        return self in (self.EU_WEST_1, self.EU_CENTRAL_1)
    
    @property
    def is_hipaa_eligible(self) -> bool:
        return self in (self.US_EAST_1, self.US_WEST_2)


@dataclass
class RegionConfig:
    """Region configuration for a tenant."""
    primary_region: Region
    allowed_regions: list[Region]
    requires_gdpr: bool = False
    requires_hipaa: bool = False
```

### 7.2 Region Validation Middleware

```python
# packages/canvas/backend/src/reinvention_ai_canvas_backend/middleware/region_validator.py

from fastapi import Request, HTTPException, status
from starlette.middleware.base import BaseHTTPMiddleware

from ..services.tenant_service import TenantService


class RegionValidationMiddleware(BaseHTTPMiddleware):
    """Middleware to validate X-Region header matches tenant configuration."""
    
    def __init__(self, app, tenant_service: TenantService):
        super().__init__(app)
        self.tenant_service = tenant_service
    
    async def dispatch(self, request: Request, call_next):
        # Skip for non-API routes
        if not request.url.path.startswith("/v1/"):
            return await call_next(request)
        
        # Get headers
        x_region = request.headers.get("X-Region")
        x_tenant_id = request.headers.get("X-Tenant-ID")
        
        if not x_region:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "MISSING_HEADER",
                    "message": "X-Region header is required"
                }
            )
        
        if not x_tenant_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "code": "MISSING_HEADER",
                    "message": "X-Tenant-ID header is required"
                }
            )
        
        # Get tenant's configured region
        tenant = await self.tenant_service.get_tenant(x_tenant_id)
        
        if tenant is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "TENANT_NOT_FOUND", "message": "Tenant not found"}
            )
        
        # Validate region matches
        if x_region != tenant.region:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "REGION_MISMATCH",
                    "message": "Request region does not match tenant region",
                    "details": {
                        "request_region": x_region,
                        "tenant_region": tenant.region,
                    }
                }
            )
        
        # Store in request state for downstream use
        request.state.region = x_region
        request.state.tenant = tenant
        
        return await call_next(request)
```

### 7.3 Canvas Service Integration

```python
# In canvas_service.py

async def create_canvas(
    self,
    request: CreateCanvasRequest,
    tenant_id: UUID,
    user_id: UUID,
    region: str,  # Comes from validated request/tenant
) -> CreateCanvasResponse:
    """Create a new canvas."""
    
    # Region is derived from tenant, not user input
    # It's passed from the middleware after validation
    
    canvas = Canvas(
        id=uuid4(),
        tenant_id=tenant_id,
        title=request.title,
        classification=request.classification,
        region=region,  # Set from tenant config, immutable
        created_by=user_id,
        tags=request.tags,
        # ...
    )
    
    await self.canvas_repo.create(canvas)
    
    # Emit audit with region
    await self.audit_emitter.emit(
        event_type="canvas.created",
        tenant_id=tenant_id,
        user_id=user_id,
        resource_id=canvas.id,
        event_data={
            "title": canvas.title,
            "classification": canvas.classification,
            "region": canvas.region,  # Important for compliance audit
        }
    )
    
    return CreateCanvasResponse(
        id=canvas.id,
        title=canvas.title,
        region=canvas.region,
        region_display=Region(canvas.region).display_name,
        # ...
    )
```

---

## 8. Frontend Implementation

### 8.1 RegionBadge Component

```typescript
// packages/canvas/web/src/components/ui/RegionBadge.tsx

import React from 'react';
import { GlobeAltIcon } from '@heroicons/react/24/outline';
import { Tooltip } from './Tooltip';

interface RegionBadgeProps {
  region: string;
  showTooltip?: boolean;
}

const REGION_DISPLAY: Record<string, { name: string; flag: string }> = {
  'us-east-1': { name: 'US East', flag: '????????' },
  'us-west-2': { name: 'US West', flag: '????????' },
  'eu-west-1': { name: 'EU West', flag: '????????' },
  'eu-central-1': { name: 'EU Central', flag: '????????' },
  'ap-southeast-1': { name: 'Singapore', flag: '????????' },
  'ap-northeast-1': { name: 'Tokyo', flag: '????????' },
};

export function RegionBadge({ region, showTooltip = true }: RegionBadgeProps) {
  const display = REGION_DISPLAY[region] || { name: region, flag: '????' };
  
  const badge = (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-gray-100 text-gray-700 rounded-full text-xs font-medium">
      <span>{display.flag}</span>
      <span>{display.name}</span>
    </span>
  );
  
  if (!showTooltip) return badge;
  
  return (
    <Tooltip content={`Data stored in ${display.name} region for compliance. This cannot be changed.`}>
      {badge}
    </Tooltip>
  );
}
```

### 8.2 Canvas Header with Region

```typescript
// packages/canvas/web/src/components/CanvasHeader.tsx

import React from 'react';
import { Canvas } from '@/types/canvas';
import { RegionBadge } from '@/components/ui/RegionBadge';
import { ClassificationBadge } from '@/components/ui/ClassificationBadge';

interface CanvasHeaderProps {
  canvas: Canvas;
}

export function CanvasHeader({ canvas }: CanvasHeaderProps) {
  return (
    <header className="flex items-center justify-between p-4 border-b">
      <div>
        <h1 className="text-xl font-semibold">{canvas.title}</h1>
        <div className="flex items-center gap-2 mt-2">
          <ClassificationBadge classification={canvas.classification} />
          <RegionBadge region={canvas.region} />
        </div>
      </div>
      
      {/* Actions */}
      <div className="flex items-center gap-2">
        {/* Share, Export, etc. */}
      </div>
    </header>
  );
}
```

### 8.3 API Client with Region Header

```typescript
// packages/canvas/web/src/api/client.ts

import axios from 'axios';
import { useAuthStore } from '@/stores/authStore';

export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
});

// Add region header to all requests
apiClient.interceptors.request.use((config) => {
  const { token, tenantId, region } = useAuthStore.getState();
  
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  
  if (tenantId) {
    config.headers['X-Tenant-ID'] = tenantId;
  }
  
  if (region) {
    config.headers['X-Region'] = region;
  }
  
  return config;
});

// Handle region mismatch errors
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.data?.error?.code === 'REGION_MISMATCH') {
      // Force re-authentication or redirect to correct region
      window.location.href = '/auth/region-error';
    }
    return Promise.reject(error);
  }
);
```

---

## 9. Test Cases

### 9.1 Backend Tests

```python
# packages/canvas/backend/tests/unit/test_region_validation.py

import pytest
from src.middleware.region_validator import RegionValidationMiddleware


class TestRegionValidation:
    """Unit tests for region validation."""
    
    @pytest.mark.asyncio
    async def test_region_matches_tenant(self, mock_request, mock_tenant_service):
        """Test request passes when region matches."""
        mock_tenant_service.get_tenant.return_value = MagicMock(region="us-east-1")
        mock_request.headers = {
            "X-Region": "us-east-1",
            "X-Tenant-ID": "tenant-123",
        }
        
        middleware = RegionValidationMiddleware(None, mock_tenant_service)
        # Should not raise
        await middleware.dispatch(mock_request, lambda r: None)
    
    @pytest.mark.asyncio
    async def test_region_mismatch_rejected(self, mock_request, mock_tenant_service):
        """Test request rejected when region doesn't match."""
        mock_tenant_service.get_tenant.return_value = MagicMock(region="us-east-1")
        mock_request.headers = {
            "X-Region": "eu-west-1",  # Different from tenant
            "X-Tenant-ID": "tenant-123",
        }
        
        middleware = RegionValidationMiddleware(None, mock_tenant_service)
        
        with pytest.raises(HTTPException) as exc:
            await middleware.dispatch(mock_request, lambda r: None)
        
        assert exc.value.status_code == 403
        assert exc.value.detail["code"] == "REGION_MISMATCH"


# packages/canvas/backend/tests/integration/test_region_api.py

@pytest.mark.asyncio
async def test_canvas_region_from_tenant(
    client: AsyncClient, auth_headers: dict, tenant_region: str
):
    """Test canvas gets region from tenant configuration."""
    response = await client.post(
        "/v1/canvases",
        json={
            "title": "Test Canvas",
            "classification": "INTERNAL",
        },
        headers=auth_headers,
    )
    
    assert response.status_code == 201
    assert response.json()["region"] == tenant_region


@pytest.mark.asyncio
async def test_region_mismatch_forbidden(
    client: AsyncClient, auth_headers: dict
):
    """Test region mismatch returns 403."""
    # Override X-Region to different value
    headers = {**auth_headers, "X-Region": "eu-west-1"}
    
    response = await client.post(
        "/v1/canvases",
        json={"title": "Test", "classification": "INTERNAL"},
        headers=headers,
    )
    
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "REGION_MISMATCH"


@pytest.mark.asyncio
async def test_region_immutable(
    client: AsyncClient, auth_headers: dict, created_canvas: dict
):
    """Test region cannot be changed after creation."""
    canvas_id = created_canvas["id"]
    
    response = await client.patch(
        f"/v1/canvases/{canvas_id}",
        json={"region": "eu-west-1"},
        headers={**auth_headers, "If-Match": created_canvas["etag"]},
    )
    
    # Should fail - region is immutable
    assert response.status_code == 400
```

---

## 10. Dependencies

| Dependency | Type | Story |
|------------|------|-------|
| STORY-001 | Required | Canvas creation flow |
| EPIC-007 | Required | Tenant configuration and routing |

---

## 11. Notes & Considerations

### 11.1 Multi-Region Architecture

```
?????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????
???                        Global Load Balancer                      ???
?????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????
                               ???
         ???????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????????
         ???                     ???                     ???
?????????????????????????????????????????????????????????   ?????????????????????????????????????????????????????????   ?????????????????????????????????????????????????????????
???   US-EAST-1     ???   ???   EU-WEST-1     ???   ???   AP-NORTHEAST-1???
???   ?????????????????????????????????   ???   ???   ?????????????????????????????????   ???   ???   ?????????????????????????????????   ???
???   ??? Canvas  ???   ???   ???   ??? Canvas  ???   ???   ???   ??? Canvas  ???   ???
???   ??? Backend ???   ???   ???   ??? Backend ???   ???   ???   ??? Backend ???   ???
???   ?????????????????????????????????   ???   ???   ?????????????????????????????????   ???   ???   ?????????????????????????????????   ???
???   ?????????????????????????????????   ???   ???   ?????????????????????????????????   ???   ???   ?????????????????????????????????   ???
???   ???PostgreSQL???  ???   ???   ???PostgreSQL???  ???   ???   ???PostgreSQL???  ???
???   ?????????????????????????????????   ???   ???   ?????????????????????????????????   ???   ???   ?????????????????????????????????   ???
???   ?????????????????????????????????   ???   ???   ?????????????????????????????????   ???   ???   ?????????????????????????????????   ???
???   ???  Redis  ???   ???   ???   ???  Redis  ???   ???   ???   ???  Redis  ???   ???
???   ?????????????????????????????????   ???   ???   ?????????????????????????????????   ???   ???   ?????????????????????????????????   ???
?????????????????????????????????????????????????????????   ?????????????????????????????????????????????????????????   ?????????????????????????????????????????????????????????
```

### 11.2 Why Region is Not User-Selectable

- **Compliance**: Tenant admins configure region based on legal requirements
- **Simplicity**: Users shouldn't worry about infrastructure
- **Consistency**: All data for a tenant in one region
- **Security**: Prevents accidental data leakage to wrong region

### 11.3 Future Enhancements

- Multi-region tenants (data in multiple regions based on user location)
- Region migration workflow (for tenant moves)
- Region-aware latency optimization

---

## 12. Related Stories

- [STORY-001](./STORY-001-create-canvas.md) - Create new canvas with title
- [STORY-003](./STORY-003-enforce-classification.md) - Enforce classification
- [STORY-005](./STORY-005-audit-canvas-created.md) - Audit event for creation

---

*End of Story*

