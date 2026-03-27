# User Management API Implementation

## Overview

This documentation covers the new User Management API implementation for the Canvas Backend. The API allows creating and retrieving user information extracted from JWT tokens.

## Database Migration

### Migration File
- **Location**: `backend/migrations/versions/f5e9a2c1d3b7_create_user_table.py`
- **Revision ID**: `f5e9a2c1d3b7`
- **Depends on**: `2625916557e4`

### User Table Schema

The `app_user` table stores user information with the following columns:

```sql
CREATE TABLE app_user (
    user_id VARCHAR(255) NOT NULL,
    tenant_id VARCHAR(255) NOT NULL,
    name VARCHAR(255),
    email VARCHAR(255),
    preferred_username VARCHAR(255),
    given_name VARCHAR(255),
    family_name VARCHAR(255),
  roles JSONB NOT NULL DEFAULT '[]'::JSONB,
    email_verified BOOLEAN NOT NULL DEFAULT false,
    region VARCHAR(50),
  display_name VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id),
    FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id) ON DELETE CASCADE,
    UNIQUE (tenant_id, email),
    UNIQUE (tenant_id, preferred_username)
)
```

### Indexes

The following indexes are available for optimized queries:
- `ix_app_user_tenant_id`: Explicit index on tenant_id for fast tenant lookups
- `UNIQUE (tenant_id, email)`: Backed by a PostgreSQL unique index for tenant-scoped email lookups
- `UNIQUE (tenant_id, preferred_username)`: Backed by a PostgreSQL unique index for tenant-scoped username lookups

### Running the Migration

```bash
# Navigate to backend directory
cd backend

# Run migrations
alembic upgrade head
```

## Database Models

### SQLModel (app/db/models.py)

```python
class User(SQLModel, table=True):
    user_id: str                    # Primary key: user ID from JWT token
  tenant_id: str                  # Tenant ID from JWT token
    name: Optional[str]             # Full name of the user
    email: Optional[str]            # Email address
    preferred_username: Optional[str]  # Preferred username (usually email)
    given_name: Optional[str]       # First name
    family_name: Optional[str]      # Last name
    roles: List[str]                # List of roles from resource_access
    email_verified: bool            # Email verification status
    region: Optional[str]           # AWS region or user region
    display_name: Optional[str]     # Display name (backward compatibility)
    created_at: datetime            # User creation timestamp
    updated_at: datetime            # Last update timestamp
```

## API Models

### Pydantic Models (app/models/user.py)

#### UserBase
Base model containing common user fields for request/response:
```python
user_id: str
tenant_id: str
name: Optional[str]
email: Optional[str]
preferred_username: Optional[str]
given_name: Optional[str]
family_name: Optional[str]
roles: list[str]
email_verified: bool
region: Optional[str]
```

#### UserCreate
Inherits from UserBase, used for user creation requests.

#### UserResponse
Includes all UserBase fields plus:
```python
created_at: datetime
updated_at: datetime
```

## API Endpoints

### POST /v1/users
Create or update a user from JWT token payload.

**Request:**
- Header: `Authorization: Bearer <JWT_TOKEN>`

**JWT Token Payload Requirements:**
The JWT token should contain the following claims (extracted from the token):

```json
{
  "sub": "user-id-uuid",                    // Required: User ID
  "iss": "https://keycloak.../realms/...",  // Required: Issuer (extracts tenant from realm)
  "name": "Full Name",                       // Optional: User's full name
  "given_name": "First",                     // Optional: User's first name
  "family_name": "Last",                     // Optional: User's last name
  "email": "user@example.com",               // Optional: User's email
  "preferred_username": "user@example.com",  // Optional: Preferred username
  "email_verified": false,                   // Optional: Email verification status
  "region": "us-east-1",                     // Optional: User's region
  "resource_access": {                       // Required: Role information
    "canvas-web-core": {
      "roles": ["manager", "user"]           // Extracted from here
    }
  }
}
```

**Response (201 Created):**
```json
{
  "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
  "tenant_id": "riai-sec",
  "name": "Ajith Rajendran",
  "email": "ajith.b.rajendran@accenture.com",
  "preferred_username": "ajith.b.rajendran@accenture.com",
  "given_name": "Ajith",
  "family_name": "Rajendran",
  "roles": ["manager"],
  "email_verified": false,
  "region": "us-east-1",
  "created_at": "2026-03-27T10:00:00Z",
  "updated_at": "2026-03-27T10:00:00Z"
}
```

### GET /v1/users
Retrieve all users for the requesting tenant.

**Request:**
- Header: `Authorization: Bearer <JWT_TOKEN>`

**Response (200 OK):**
```json
[
  {
    "user_id": "3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
    "tenant_id": "riai-sec",
    "name": "Ajith Rajendran",
    "email": "ajith.b.rajendran@accenture.com",
    "preferred_username": "ajith.b.rajendran@accenture.com",
    "given_name": "Ajith",
    "family_name": "Rajendran",
    "roles": ["manager"],
    "email_verified": false,
    "region": "us-east-1",
    "created_at": "2026-03-27T10:00:00Z",
    "updated_at": "2026-03-27T10:00:00Z"
  }
]
```

## Service Layer

### UserService (app/services/user_service.py)

**Constructor:**
```python
def __init__(self, session: Session):
    """Initialize with SQLModel session"""
```

**Methods:**

#### `get_user_by_id(user_id: str, tenant_id: str) -> Optional[User]`
Retrieves a user by their user_id and tenant_id (composite key).

#### `get_user_by_email(email: str, tenant_id: str) -> Optional[User]`
Retrieves a user by their email and tenant_id.

#### `create_or_update_user(user_data: UserCreate) -> User`
Creates a new user or updates an existing one (upsert pattern).

**Behavior:**
- If user exists (same user_id and tenant_id), all provided fields are updated
- If user doesn't exist, a new user record is created
- `updated_at` timestamp is automatically set on updates
- Timestamps use UTC timezone

#### `get_all_users_by_tenant(tenant_id: str) -> list[User]`
Retrieves all users for a specific tenant.

## Role Extraction Logic

Roles are extracted from the JWT token based on the following priority:

1. **Primary**: `resource_access.canvas-web-core.roles`
2. **Fallback 1**: Other client roles in `resource_access`
3. **Fallback 2**: Realm-level roles in `realm_access.roles`
4. **Fallback 3**: Top-level `roles` array

Example:
```python
def _extract_roles_from_token(token: str) -> list[str]:
    payload = validate_access_token(token)
    resource_access = payload.get("resource_access", {})
    canvas_roles = resource_access.get("canvas-web-core", {}).get("roles", [])
    return canvas_roles
```

## Tenant ID Extraction Logic

Tenant ID is extracted using the following priority:

1. Explicit `tenant_id` claim in token
2. `tenant` claim in token
3. `tid` claim in token
4. `realm` claim in token
5. Last segment of `iss` (issuer) URL after `/realms/`

Example from issuer: `https://devops11.riai-le.accenture.com/keycloak/realms/riai-sec` → `riai-sec`

## Usage Examples

### Python Code Example

```python
from app.db.engine import engine
from app.services.user_service import UserService
from app.models.user import UserCreate
from sqlmodel import Session
from datetime import datetime, timezone

# Create a user
user_data = UserCreate(
    user_id="3f3e5863-c62b-4596-84d0-87f3ccdf1b84",
    tenant_id="riai-sec",
    name="Ajith Rajendran",
    email="ajith.b.rajendran@accenture.com",
    preferred_username="ajith.b.rajendran@accenture.com",
    given_name="Ajith",
    family_name="Rajendran",
    roles=["manager"],
    email_verified=False,
    region="us-east-1"
)

with Session(engine) as session:
    service = UserService(session)
    user = service.create_or_update_user(user_data)
    print(f"User created: {user.user_id}")

# Retrieve a user
with Session(engine) as session:
    service = UserService(session)
    user = service.get_user_by_id("3f3e5863-c62b-4596-84d0-87f3ccdf1b84", "riai-sec")
    if user:
        print(f"User found: {user.name}")
```

### cURL Example

```bash
# Create or update user
curl -X POST http://localhost:8000/v1/users \
  -H "Authorization: Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6InoMTlSakIzZ0dvbFpIX2Jmb1J..."

# Get all tenant users
curl -X GET http://localhost:8000/v1/users \
  -H "Authorization: Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6InoMTlSakIzZ0dvbFpIX2Jmb1J..."
```

## Error Handling

### Error Responses

**400 Bad Request** - Missing or invalid token:
```json
{
  "detail": "Failed to create user: ..."
}
```

**401 Unauthorized** - Invalid token:
```json
{
  "detail": "Invalid token: Token validation failed"
}
```

**404 Not Found** - User doesn't exist:
```json
{
  "detail": "User not found"
}
```

**500 Internal Server Error** - Database error:
```json
{
  "detail": "Failed to create user"
}
```

## Implementation Files

### New Files Created
1. **backend/migrations/versions/f5e9a2c1d3b7_create_user_table.py** - Alembic migration
2. **backend/src/app/models/user.py** - Pydantic models for API
3. **backend/src/app/services/user_service.py** - Business logic
4. **backend/src/app/api/v1/users.py** - API endpoints

### Modified Files
1. **backend/src/app/db/models.py** - Updated User SQLModel
2. **backend/src/app/api/router.py** - Registered user endpoints

## Security Considerations

1. **Token Validation**: All tokens are validated using the keycloak utility before processing
2. **Tenant Isolation**: Users are scoped to tenants; only authenticated users can access their tenant's data
3. **Authorization**: Bearer token in Authorization header required for GET endpoints
4. **Composite Key**: (tenant_id, user_id) ensures isolation between tenants
5. **Timestamps**: UTC timezone used for all timestamps

## Database Constraints

1. **Primary Key**: (tenant_id, user_id) - Composite primary key ensures unique users per tenant
2. **Foreign Key**: tenant_id references tenant table with CASCADE delete
3. **Unique Constraints**:
   - (tenant_id, email) - One email per tenant
   - (tenant_id, preferred_username) - One username per tenant

## Performance Considerations

- Composite primary key queries are optimized with database indexes
- Roles are stored as PostgreSQL JSONB for flexible role payload handling
- Unique constraints on (tenant_id, email) and (tenant_id, preferred_username) provide tenant-scoped lookup indexes
- A dedicated tenant_id index supports tenant-scoped list queries

## Testing

### Unit Tests
Added test files in `backend/tests/`:
- `test_user_service.py` - Service layer tests
- `test_users_api.py` - API endpoint tests

### Integration Tests
- Database schema validation
- User creation and update workflows
- Role extraction from various JWT formats
- Tenant isolation

## Future Enhancements

1. Add batch user creation endpoint
2. Add user search/filter functionality
3. Add user deletion endpoint
4. Add role management endpoints
5. Add user audit logging
6. Add caching for user lookups
