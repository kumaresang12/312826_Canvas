# OPA Authorization Test Cases

## Test Data Overview

### Tenant A (tenant_a)
- **Region**: us-west-2, us-east-1
- **Products**: marketplace, canvas, hub, control_tower (all enabled)
- **Clients**: 
  - marketplace: marketplace-web-core, marketplace-backend-core
  - canvas: canvas-web-core, canvas-backend-core
  - hub: hub-web-core, hub-backend-core
  - control_tower: control_tower-web-core, control_tower-backend-core

### Tenant B (tenant_b)
- **Region**: eu-west-1, eu-central-1
- **Products**: marketplace, canvas (only these enabled)
- **Clients**:
  - marketplace: marketplace-web-app1, marketplace-backend-app1
  - canvas: canvas-web-app1, canvas-backend-app1

---

## Test Cases

### Category 1: Tenant Validation

#### TC-001: Valid Tenant - Tenant A
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-002: Valid Tenant - Tenant B
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_b",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-456",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/canvas/designs/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "canvas-web-app1",
      "aud": "canvas-backend-app1"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_b"
  }
}
```

#### TC-003: Invalid Tenant
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_invalid",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "marketplace-web-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "TENANT_NOT_FOUND",
        "message": "Tenant 'tenant_invalid' does not exist in the system",
        "source": "tenant_isolation"
      }
    ],
    "tenant_id": "tenant_invalid"
  }
}
```

---

### Category 2: Product Validation

#### TC-004: Valid Product for Tenant A
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/hub/documents/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "hub-web-core",
      "aud": "hub-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-005: Disabled Product for Tenant B (hub not enabled)
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_b",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-456",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/hub/documents/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "hub-web-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "PRODUCT_NOT_FOUND",
        "message": "Product 'hub' does not exist for tenant 'tenant_b'",
        "source": "product_access"
      }
    ],
    "tenant_id": "tenant_b"
  }
}
```

#### TC-006: Invalid Product Name
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/test/endpoint",
      "action": "GET"
    },
    "jwt": {
      "azp": "test-client"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "PRODUCT_DERIVATION_FAILED",
        "message": "Could not derive product from JWT claims (azp/aud not found in product mapping)",
        "source": "product_access"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

---

### Category 3: JWT Validation

#### TC-007: Valid JWT with Audience
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/list",
      "action": "GET"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-008: Valid JWT without Audience (null allowed)
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/list",
      "action": "GET"
    },
    "jwt": {
      "azp": "marketplace-web-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-009: Invalid AZP (not in associated_clients)
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/list",
      "action": "GET"
    },
    "jwt": {
      "azp": "invalid-client",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "INVALID_AZP_AUD_COMBINATION",
        "message": "Client 'invalid-client' is not authorized for product 'marketplace' in tenant 'tenant_a' with the provided audience",
        "source": "jwt_validation",
        "jwt_claim": "azp+aud"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-010: Invalid Audience
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/list",
      "action": "GET"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "invalid-audience"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "INVALID_AZP_AUD_COMBINATION",
        "message": "Client 'marketplace-web-core' is not authorized for product 'marketplace' in tenant 'tenant_a' with the provided audience",
        "source": "jwt_validation",
        "jwt_claim": "azp+aud"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-011: Missing JWT for API Request
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/list",
      "action": "GET"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "JWT_REQUIRED",
        "message": "JWT claims required for API access",
        "source": "jwt_validation"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-012: Missing AZP Claim
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/list",
      "action": "GET"
    },
    "jwt": {
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "AZP_REQUIRED",
        "message": "JWT must contain 'azp' claim",
        "source": "jwt_validation"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-013: Backend Client Missing Audience (should fail - null not allowed)
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_b",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-456",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "marketplace-backend-app1"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "INVALID_AZP_AUD_COMBINATION",
        "message": "Client 'marketplace-backend-app1' is not authorized for product 'marketplace' in tenant 'tenant_b' with the provided audience",
        "source": "jwt_validation",
        "jwt_claim": "azp+aud"
      }
    ],
    "tenant_id": "tenant_b"
  }
}
```

---

### Category 4: RBAC - Role-Based Access Control

#### TC-014: Admin Role - Full Access
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/delete/123",
      "action": "DELETE"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-015: User Role - Limited Access (Allowed)
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_b",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-789",
      "roles": ["user"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/list",
      "action": "GET"
    },
    "jwt": {
      "azp": "marketplace-web-app1",
      "aud": "marketplace-backend-app1"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_b"
  }
}
```

#### TC-016: User Role - Denied Access (DELETE not allowed)
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_b",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-789",
      "roles": ["user"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/delete/123",
      "action": "DELETE"
    },
    "jwt": {
      "azp": "marketplace-web-app1",
      "aud": "marketplace-backend-app1"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "action": "DELETE",
        "api": "/api/v1/marketplace/products/delete/123",
        "code": "API_ACCESS_DENIED",
        "message": "No role grants access to 'DELETE /api/v1/marketplace/products/delete/123'",
        "source": "api_access"
      }
    ],
    "tenant_id": "tenant_b",
    "timestamp": 1770892272790480526
  }
}
```

#### TC-017: Invalid Role
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["invalid_role"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/list",
      "action": "GET"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "action": "GET",
        "api": "/api/v1/marketplace/products/list",
        "code": "API_ACCESS_DENIED",
        "message": "No role grants access to 'GET /api/v1/marketplace/products/list'",
        "source": "api_access"
      }
    ],
    "tenant_id": "tenant_a",
    "timestamp": 1770892375241207901
  }
}
```
#### TC-018: Missing Role
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123"
    },
    "api": {
      "uri": "/api/v1/marketplace/products/list",
      "action": "GET"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "action": "GET",
        "api": "/api/v1/marketplace/products/list",
        "code": "API_ACCESS_DENIED",
        "message": "No role grants access to 'GET /api/v1/marketplace/products/list'",
        "source": "api_access"
      }
    ],
    "tenant_id": "tenant_a",
    "timestamp": 1770892483084052946
  }
}
```
---

### Category 5: GraphQL Operations

#### TC-019: GraphQL Query - Admin Role
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "graphql": {
      "type": "query",
      "operation": "listProducts"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-020: GraphQL Mutation - Admin Role
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_b",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-456",
      "roles": ["admin"]
    },
    "graphql": {
      "type": "mutation",
      "operation": "createDesign"
    },
    "jwt": {
      "azp": "canvas-web-app1",
      "aud": "canvas-backend-app1"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_b"
  }
}
```

#### TC-021: GraphQL Mutation - Viewer Role (Denied)
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_b",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-789",
      "roles": ["viewer"]
    },
    "graphql": {
      "type": "mutation",
      "operation": "createDesign"
    },
    "jwt": {
      "azp": "canvas-web-app1",
      "aud": "canvas-backend-app1"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "GRAPHQL_ACCESS_DENIED",
        "graphql_operation": "createDesign",
        "graphql_type": "mutation",
        "message": "No role grants access to GraphQL mutation 'createDesign'",
        "source": "graphql_access"
      }
    ],
    "tenant_id": "tenant_b",
    "timestamp": 1770892775504548810
  }
}
```

#### TC-022: GraphQL - Missing JWT
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "graphql": {
      "type": "query",
      "operation": "listProducts"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "JWT_REQUIRED",
        "message": "JWT claims required for GraphQL access",
        "source": "jwt_validation"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

---

### Category 6: Data Residency / Region Rules

#### TC-023: Confidential Data - Cross-Region Allowed (us-west-2 to us-east-1)
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "classification_context": {
      "data_class": "confidential"
    },
    "resource": {
      "target_region": "us-east-1"
    },
    "api": {
      "uri": "/api/v1/marketplace/products/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-024: Restricted Data - Cross-Region Denied
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "classification_context": {
      "data_class": "restricted"
    },
    "resource": {
      "target_region": "us-east-1"
    },
    "api": {
      "uri": "/api/v1/marketplace/products/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "classification": "restricted",
        "code": "CROSS_REGION_RESTRICTED",
        "message": "Cross-region data movement of restricted classification is not allowed",
        "source": "residency"
      }
    ],
    "tenant_id": "tenant_a",
    "timestamp": 1770893203581820798
  }
}
```

#### TC-025: Public Data - Cross-Region Allowed
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_b",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-456",
      "roles": ["admin"]
    },
    "classification_context": {
      "data_class": "public"
    },
    "resource": {
      "target_region": "us-west-2"
    },
    "api": {
      "uri": "/api/v1/marketplace/products/list",
      "action": "GET"
    },
    "jwt": {
      "azp": "marketplace-web-app1",
      "aud": "marketplace-backend-app1"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_b"
  }
}
```

#### TC-026: Confidential Data - Invalid Target Region for Tenant B (eu to us not allowed)
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_b",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-456",
      "roles": ["admin"]
    },
    "classification_context": {
      "data_class": "confidential"
    },
    "resource": {
      "target_region": "us-west-2"
    },
    "api": {
      "uri": "/api/v1/canvas/designs/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "canvas-web-app1",
      "aud": "canvas-backend-app1"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "classification": "confidential",
        "code": "CROSS_REGION_NOT_ALLOWED",
        "message": "Cross-region data movement to 'us-west-2' not allowed for confidential data",
        "source": "residency"
      }
    ],
    "tenant_id": "tenant_b"
  }
}
```

---

### Category 7: API Endpoint Validation

#### TC-027: Wildcard Match - Admin Access
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/update/999",
      "action": "PUT"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-028: Exact Path Match - User Access
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_b",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-789",
      "roles": ["user"]
    },
    "api": {
      "uri": "/api/v1/marketplace/orders/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "marketplace-web-app1",
      "aud": "marketplace-backend-app1"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_b"
  }
}
```

#### TC-029: Wrong HTTP Method
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_b",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-789",
      "roles": ["viewer"]
    },
    "api": {
      "uri": "/api/v1/canvas/designs/list",
      "action": "POST"
    },
    "jwt": {
      "azp": "canvas-web-app1",
      "aud": "canvas-backend-app1"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "action": "POST",
        "api": "/api/v1/canvas/designs/list",
        "code": "API_ACCESS_DENIED",
        "message": "No role grants access to 'POST /api/v1/canvas/designs/list'",
        "source": "api_access"
      }
    ],
    "tenant_id": "tenant_b",
    "timestamp": 1770894287439036814
  }
}
```

#### TC-030: Non-existent API Endpoint
**Test Type**: Negative  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/nonexistent/endpoint",
      "action": "GET"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "action": "GET",
        "api": "/api/v1/marketplace/nonexistent/endpoint",
        "code": "API_ACCESS_DENIED",
        "message": "No role grants access to 'GET /api/v1/marketplace/nonexistent/endpoint'",
        "source": "api_access"
      }
    ],
    "tenant_id": "tenant_a",
    "timestamp": 1770894368932161156
  }
}
```

---

### Category 8: Edge Cases and Combined Scenarios

#### TC-031: Multiple Roles - User with Admin and Manager
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin", "manager"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-032: Same Region (No Cross-Region)
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "classification_context": {
      "data_class": "restricted"
    },
    "resource": {
      "target_region": "us-west-2"
    },
    "api": {
      "uri": "/api/v1/marketplace/products/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-033: No Classification Context (Should Allow)
**Test Type**: Positive  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/list",
      "action": "GET"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

---

### Category 9: OAuth On-Behalf-Of (OBO) Flow

#### TC-034: OBO Flow - Cross-Product Access Denied
**Test Type**: Negative  
**Description**: Token exchange where azp is from marketplace but aud is hub-backend-core. Product should be derived from aud (hub), but marketplace-backend-core is not authorized for hub product.  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/hub/workspaces/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "marketplace-backend-core",
      "aud": "hub-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "API_ACCESS_DENIED",
        "message": "No role grants access to 'POST /api/v1/hub/workspaces/create'",
        "source": "api_access",
        "api": "/api/v1/hub/workspaces/create",
        "action": "POST"
      },
      {
        "code": "INVALID_AZP_AUD_COMBINATION",
        "message": "Client 'marketplace-backend-core' is not authorized for product 'hub' in tenant 'tenant_a' with the provided audience",
        "source": "jwt_validation",
        "jwt_claim": "azp+aud"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-035: OBO Flow - Same Product Success
**Test Type**: Positive  
**Description**: OBO token exchange within same product (marketplace). Both azp and aud are marketplace clients.  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/marketplace/products/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "marketplace-web-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-036: OBO Flow - Product Derived from Audience
**Test Type**: Negative  
**Description**: Verify product is correctly derived from aud (canvas) not azp (hub). Request should fail because hub admin doesn't have canvas permissions.  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "api": {
      "uri": "/api/v1/canvas/designs/create",
      "action": "POST"
    },
    "jwt": {
      "azp": "hub-backend-core",
      "aud": "canvas-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "INVALID_AZP_AUD_COMBINATION",
        "message": "Client 'hub-backend-core' is not authorized for product 'canvas' in tenant 'tenant_a' with the provided audience",
        "source": "jwt_validation",
        "jwt_claim": "azp+aud"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-037: OBO Flow - GraphQL Cross-Product
**Test Type**: Negative  
**Description**: OBO flow with GraphQL operation. azp from control_tower but aud from marketplace. Should derive product from aud.  
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-123",
      "roles": ["admin"]
    },
    "graphql": {
      "type": "mutation",
      "operation": "createProduct"
    },
    "jwt": {
      "azp": "control_tower-backend-core",
      "aud": "marketplace-backend-core"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "INVALID_AZP_AUD_COMBINATION",
        "message": "Client 'control_tower-backend-core' is not authorized for product 'marketplace' in tenant 'tenant_a' with the provided audience",
        "source": "jwt_validation",
        "jwt_claim": "azp+aud"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

---

### Category 10: LLM Model Access

#### TC-076: Model Access Allowed — GPT-4o Chat
**Test Type**: Positive  
**Description**: Admin user in us-east-1 with internal classification requests chat on gpt-4o — all checks pass.
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-east-1",
    "identity": {
      "user_id": "user-admin-001",
      "roles": ["admin"]
    },
    "jwt": {
      "azp": "canvas-web-core",
      "aud": "canvas-backend-core"
    },
    "model": {
      "model_id": "gpt-4o",
      "usage_type": "chat"
    },
    "classification_context": {
      "data_class": "internal"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-077: Model Not Found
**Test Type**: Negative  
**Description**: Model ID does not exist in tenant_a's model_rules.
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-east-1",
    "identity": {
      "user_id": "user-admin-001",
      "roles": ["admin"]
    },
    "jwt": {
      "azp": "canvas-web-core",
      "aud": "canvas-backend-core"
    },
    "model": {
      "model_id": "model-nonexistent",
      "usage_type": "chat"
    },
    "classification_context": {
      "data_class": "public"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "MODEL_NOT_FOUND",
        "message": "Model 'model-nonexistent' is not registered for tenant 'tenant_a'",
        "source": "model_access"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-078: Model Disabled
**Test Type**: Negative  
**Description**: Model exists but is disabled (enabled: false).
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-east-1",
    "identity": {
      "user_id": "user-admin-001",
      "roles": ["admin"]
    },
    "jwt": {
      "azp": "canvas-web-core",
      "aud": "canvas-backend-core"
    },
    "model": {
      "model_id": "model-disabled-test",
      "usage_type": "chat"
    },
    "classification_context": {
      "data_class": "public"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "MODEL_DISABLED",
        "message": "Model 'model-disabled-test' is disabled for tenant 'tenant_a'",
        "source": "model_access"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-079: Model Region Denied
**Test Type**: Negative  
**Description**: gpt-5-1 only allowed in us-east-1; request comes from eu-west-1.
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-admin-001",
      "roles": ["admin"]
    },
    "jwt": {
      "azp": "canvas-web-core",
      "aud": "canvas-backend-core"
    },
    "model": {
      "model_id": "gpt-5-1",
      "usage_type": "chat"
    },
    "classification_context": {
      "data_class": "public"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "MODEL_REGION_DENIED",
        "message": "Model 'gpt-5-1' is not allowed in region 'eu-west-1'",
        "source": "model_access",
        "model_id": "gpt-5-1",
        "region": "eu-west-1"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-080: Model Classification — Waiver Override
**Test Type**: Positive  
**Description**: gpt-5-1 denies restricted classification, but waiver-model-001 overrides the denial for summarization + restricted + us-west-2.
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-west-2",
    "identity": {
      "user_id": "user-admin-001",
      "roles": ["admin"]
    },
    "jwt": {
      "azp": "canvas-web-core",
      "aud": "canvas-backend-core"
    },
    "model": {
      "model_id": "gpt-5-1",
      "usage_type": "summarization"
    },
    "classification_context": {
      "data_class": "restricted"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a",
    "waivers_applied": [
      {
        "policy": "model_access",
        "waiver_id": "waiver-model-001",
        "approved_by": "sec-admin-uuid-001",
        "expires_at": "2099-12-31T23:59:59Z",
        "overridden_reasons": [
          { "code": "MODEL_REGION_DENIED" }
        ]
      }
    ]
  }
}
```

#### TC-081: Model Role Denied
**Test Type**: Negative  
**Description**: gpt-5-1 only allows admin/manager roles; viewer role is denied.
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-east-1",
    "identity": {
      "user_id": "user-viewer-001",
      "roles": ["viewer"]
    },
    "jwt": {
      "azp": "canvas-web-core",
      "aud": "canvas-backend-core"
    },
    "model": {
      "model_id": "gpt-5-1",
      "usage_type": "chat"
    },
    "classification_context": {
      "data_class": "public"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "MODEL_ROLE_DENIED",
        "message": "None of the caller's roles are authorized for model 'gpt-5-1'",
        "source": "model_access",
        "model_id": "gpt-5-1"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-082: Model Usage Type Denied
**Test Type**: Negative  
**Description**: dall-e-3 only allows image_generation; chat usage type is denied.
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-east-1",
    "identity": {
      "user_id": "user-001",
      "roles": ["user"]
    },
    "jwt": {
      "azp": "canvas-web-core",
      "aud": "canvas-backend-core"
    },
    "model": {
      "model_id": "dall-e-3",
      "usage_type": "chat"
    },
    "classification_context": {
      "data_class": "public"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "MODEL_USAGE_TYPE_DENIED",
        "message": "Usage type 'chat' is not allowed for model 'dall-e-3'",
        "source": "model_access",
        "model_id": "dall-e-3",
        "usage_type": "chat"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-083: Model Combined Denials
**Test Type**: Negative  
**Description**: Multiple policy failures on gpt-5-1: eu-west-1 (region denied), restricted (classification denied), viewer (role denied), embeddings (usage type denied).
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "eu-west-1",
    "identity": {
      "user_id": "user-viewer-001",
      "roles": ["viewer"]
    },
    "jwt": {
      "azp": "canvas-web-core",
      "aud": "canvas-backend-core"
    },
    "model": {
      "model_id": "gpt-5-1",
      "usage_type": "embeddings"
    },
    "classification_context": {
      "data_class": "restricted"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      { "code": "MODEL_REGION_DENIED", "source": "model_access" },
      { "code": "MODEL_CLASSIFICATION_DENIED", "source": "model_access" },
      { "code": "MODEL_ROLE_DENIED", "source": "model_access" },
      { "code": "MODEL_USAGE_TYPE_DENIED", "source": "model_access" }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-084: Model ID Required
**Test Type**: Negative  
**Description**: Model context is present but model_id is missing.
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-east-1",
    "identity": {
      "user_id": "user-admin-001",
      "roles": ["admin"]
    },
    "jwt": {
      "azp": "canvas-web-core",
      "aud": "canvas-backend-core"
    },
    "model": {
      "usage_type": "chat"
    },
    "classification_context": {
      "data_class": "public"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "MODEL_ID_REQUIRED",
        "message": "model_id is required when model context is present",
        "source": "model_access"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-085: Model Pass-Through — No Context
**Test Type**: Positive  
**Description**: Request does not include model context. model_access passes through with allow: true.
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-east-1",
    "identity": {
      "user_id": "user-001",
      "roles": ["user"]
    },
    "jwt": {
      "azp": "canvas-web-core",
      "aud": "canvas-backend-core"
    },
    "api": {
      "uri": "/api/v1/projects",
      "action": "GET"
    },
    "classification_context": {
      "data_class": "internal"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-086: Model Image Generation Allowed — DALL-E 3
**Test Type**: Positive  
**Description**: DALL-E 3 with image_generation usage type, user role, us-east-1, public — all checks pass.
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-east-1",
    "identity": {
      "user_id": "user-001",
      "roles": ["user"]
    },
    "jwt": {
      "azp": "canvas-web-core",
      "aud": "canvas-backend-core"
    },
    "model": {
      "model_id": "dall-e-3",
      "usage_type": "image_generation"
    },
    "classification_context": {
      "data_class": "public"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "allow",
    "policy_version": "v1.0.0",
    "reasons": [],
    "tenant_id": "tenant_a"
  }
}
```

#### TC-087: Model Classification Denied — No Waiver Match
**Test Type**: Negative  
**Description**: gpt-5-1 restricted classification denied. Waiver exists for summarization but request uses chat — waiver does not match.
**Input**:
```json
{
  "input": {
    "tenant_id": "tenant_a",
    "region": "us-east-1",
    "identity": {
      "user_id": "user-admin-001",
      "roles": ["admin"]
    },
    "jwt": {
      "azp": "canvas-web-core",
      "aud": "canvas-backend-core"
    },
    "model": {
      "model_id": "gpt-5-1",
      "usage_type": "chat"
    },
    "classification_context": {
      "data_class": "restricted"
    }
  }
}
```
**Expected Output**:
```json
{
  "result": {
    "decision": "deny",
    "policy_version": "v1.0.0",
    "reasons": [
      {
        "code": "MODEL_CLASSIFICATION_DENIED",
        "message": "Data classification 'restricted' is not allowed for model 'gpt-5-1'",
        "source": "model_access",
        "model_id": "gpt-5-1",
        "classification": "restricted"
      }
    ],
    "tenant_id": "tenant_a"
  }
}
```

---

## Summary

**Total Test Cases**: 49

### Breakdown by Category:
- **Tenant Validation**: 3 test cases
- **Product Validation**: 3 test cases
- **JWT Validation**: 7 test cases
- **RBAC**: 5 test cases
- **GraphQL**: 4 test cases
- **Data Residency**: 4 test cases
- **API Endpoint**: 4 test cases
- **Edge Cases**: 3 test cases
- **OAuth On-Behalf-Of (OBO) Flow**: 4 test cases
- **LLM Model Access**: 12 test cases

### Coverage:
- ✅ Positive tests: 20
- ✅ Negative tests: 29
- ✅ Both tenants (tenant_a, tenant_b)
- ✅ All products (marketplace, canvas, hub, control_tower)
- ✅ All regions (us-west-2, us-east-1, eu-west-1, eu-central-1)
- ✅ All roles (admin, manager, user, viewer)
- ✅ API and GraphQL operations
- ✅ JWT with/without audience
- ✅ Data classification (restricted, confidential, public, internal)
- ✅ Cross-region and same-region scenarios
- ✅ OAuth OBO flow (cross-product and same-product scenarios)
- ✅ LLM model access (gate checks, policy checks, waivers, pass-through)
- ✅ Model usage types (chat, summarization, embeddings, image_generation)
