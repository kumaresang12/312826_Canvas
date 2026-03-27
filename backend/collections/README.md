# Canvas Users API - Postman Collection

## Overview

This directory contains Postman collections for testing the Canvas Backend Users API endpoints.

## Files

- **Canvas_Users_API.postman_collection.json** - Main Users API collection with all endpoints

## Getting Started

### 1. Import the Collection

1. Open Postman
2. Click **Import** button in the top-left
3. Select the `Canvas_Users_API.postman_collection.json` file
4. The collection will be imported with all endpoints organized

### 2. Set Up Environment Variables

The collection uses the following variables that you can configure:

| Variable | Default | Description |
|----------|---------|-------------|
| `base_url` | `http://localhost:8000` | Canvas Backend API base URL |
| `jwt_token` | *(empty)* | JWT token from Keycloak |
| `user_id` | *(auto-set)* | User ID (set after POST request) |
| `tenant_id` | *(auto-set)* | Tenant ID (set after POST request) |

#### Setting Variables

**Option 1: Global Variables**
1. Click the gear icon (⚙️) in the top-right
2. Select **Settings** → **Manage Environments**
3. Create a new environment or use existing one
4. Add the variables above

**Option 2: Collection Variables**
1. Right-click the collection
2. Select **Edit**
3. Go to **Variables** tab
4. Update the values for your environment

### 3. Get a JWT Token

You need a valid JWT token from your Keycloak server:

```bash
# Get token from Keycloak
curl -X POST https://your-keycloak-server/auth/realms/riai-sec/protocol/openid-connect/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "client_id=canvas-web-core" \
  -d "username=your-username" \
  -d "password=your-password" \
  -d "grant_type=password"
```

Response will include `access_token` - copy this value to the `jwt_token` variable.

### 4. Run the Endpoints

## API Endpoints

### 1. Create or Update User
- **Method:** POST
- **Endpoint:** `/v1/users`
- **Description:** Creates a new user or updates an existing one from JWT token
- **Auth:** Bearer token in Authorization header
- **Header:** `Authorization: Bearer {{jwt_token}}`
- **Expected Response:** 201 Created
- **Auto-Sets:** `user_id` and `tenant_id` variables

### 2. Get All Tenant Users
- **Method:** GET
- **Endpoint:** `/v1/users`
- **Description:** Retrieves all users in the requesting tenant
- **Auth:** Bearer token in Authorization header
- **Expected Response:** 200 OK
- **Returns:** Array of user objects

## Test Scripts

The collection includes test scripts that:

1. **Create or Update User**
   - Validates response status (201)
   - Extracts and saves `user_id` and `tenant_id` for subsequent requests
   - Verifies required fields are present

2. **Get All Tenant Users**
  - Validates response status (200)
  - Checks that response is an array
  - Validates user objects have required fields

## Example Workflow

### Step 1: Create a User
```
1. Set jwt_token variable with your Keycloak token
2. Click "Create or Update User"
3. Send the request
4. Verify response is 201 Created
5. user_id and tenant_id are automatically saved
```

### Step 2: Get All Users in Tenant
```
1. Click "Get All Tenant Users"
2. Verify Authorization header has Bearer token
3. Send the request
4. View the list of all users in your tenant
```

## JWT Token Structure

The JWT token should contain the following claims:

```json
{
  "sub": "user-id-uuid",
  "iss": "https://keycloak-server/keycloak/realms/your-realm",
  "name": "Full Name",
  "given_name": "First Name",
  "family_name": "Last Name",
  "email": "user@example.com",
  "preferred_username": "user@example.com",
  "email_verified": false,
  "region": "us-east-1",
  "resource_access": {
    "canvas-web-core": {
      "roles": ["manager", "user"]
    }
  }
}
```

## Error Responses

### 400 Bad Request
```json
{
  "detail": "Failed to create user: ..."
}
```

### 401 Unauthorized
```json
{
  "detail": "Authorization token is required"
}
```

### 500 Internal Server Error
```json
{
  "detail": "Failed to create user"
}
```

## Features

✅ **Pre-request Scripts** - Automatically manage JWT tokens
✅ **Test Scripts** - Validate responses and auto-set variables
✅ **Environment Variables** - Easy configuration for different environments
✅ **Example Responses** - Included for all endpoints
✅ **Documentation** - Descriptions for each endpoint
✅ **Error Examples** - Common error responses included

## Tips

1. **Organize Requests** - Use folders to keep related requests together
2. **Use Variables** - Leverage Postman variables for easy switching between environments
3. **Save Responses** - Save successful responses as examples
4. **Use Collections Runner** - Run all requests in sequence with Postman's Collection Runner
5. **Monitor Performance** - Check response times in the console

## Troubleshooting

### Token Errors
- Ensure JWT token is valid and not expired
- Check token format (should start with `eyJ`)
- Verify token contains required claims

### Tenant Isolation Errors
- Ensure tenant_id is correctly extracted from token

### Database Errors
- Verify backend is running
- Check database connection
- Ensure migrations have been run

## Support

For issues or questions about the Users API, refer to:
- `docs/specs/USER_API_IMPLEMENTATION.md` - Detailed implementation documentation
- `backend/src/app/api/v1/users.py` - API endpoint source code
- `backend/src/app/services/user_service.py` - Business logic
