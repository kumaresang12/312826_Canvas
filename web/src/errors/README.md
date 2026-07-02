# Error Handling — Backend to Frontend Flow

Here's the complete flow using a concrete example — user tries to open a project they don't have access to:

---

## Step 1 — Backend throws

```python
# project_authorization_service.py
raise ForbiddenError("Access to project denied")
# ForbiddenError is an AppException subclass with .code = "FORBIDDEN"
```

The project API layer re-raises it with an explicit domain code so the frontend can distinguish project-specific errors from generic ones:

```python
# project.py
except ForbiddenError as e:
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail={"error_code": "ACCESS_TO_PROJECT_DENIED"},  # ← explicit dict, no string normalization
    )
```

---

## Step 2 — Global handler in `main.py` intercepts it

```python
@app.exception_handler(HTTPException)
async def http_exception_handler(_, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,   # 403
        content=build_error_payload(
            error_code=resolve_error_code(status_code, exc.detail),  # reads "error_code" from dict
            ...
        )
    )
```

For `AppException` subclasses that propagate directly (e.g. `ExternalServiceError`), the `AppException` handler uses `exc.code` directly — no guessing:

```python
@app.exception_handler(AppException)
async def app_exception_handler(_, exc: AppException):
    return JSONResponse(
        status_code=exc.status_code,   # 503
        content=build_error_payload(
            error_code=exc.code,        # "EXTERNAL_EM_ERROR"
            ...
        )
    )
```

---

## Step 3 — JSON hits the wire

```json
{
  "error": "ApplicationError",
  "error_code": "ACCESS_TO_PROJECT_DENIED",
  "status_code": 403
}
```

---

## Step 4 — `buildApiError` reads it

```ts
// apiError.ts
const data = await response.json();
const errorCode = data.error_code;   // "ACCESS_TO_PROJECT_DENIED"
return new ApiError(errorCode, response.status);  // ("ACCESS_TO_PROJECT_DENIED", 403)
```

---

## Step 5 — `ApiError` constructor resolves the message

```ts
// resolveMessage("ACCESS_TO_PROJECT_DENIED", 403)
ERROR_CODE_MESSAGES["ACCESS_TO_PROJECT_DENIED"]
// → "You do not have access to this project."

// ApiError.message is now that string — no further formatting needed
```

---

## Step 6 — UI call site

```ts
// Migrated pattern (project creation, chat session):
if (!response.ok) {
  await parseAndThrowApiError(response);  // throws ApiError with resolved message
}
```

```ts
// Component catch block:
try {
  await createProject(payload);
} catch (err) {
  setSaveError(getApiErrorMessage(err));
  // → "You do not have access to this project."
}
```

---

## The fallback path (backend sends no `error_code`)

```
response.json() → no "error_code" field
  → errorCode = null
  → resolveMessage(null, 403)
    → STATUS_TO_ERROR_CODE[403] = "FORBIDDEN"
    → ERROR_CODE_MESSAGES["FORBIDDEN"]
    → "You do not have permission to perform this action."
```

Same message, slightly less specific. The map and status table are kept in sync for exactly this reason.

---

## External service errors

When an external service (EM, IH) fails, `ExternalServiceError` derives the code from the service name:

```python
raise ExternalServiceError("EM", "Project initialization failed")
# → error_code: "EXTERNAL_EM_ERROR", status: 503
```

Frontend resolves to: `"The knowledge base service is temporarily unavailable. Please try again later."`

The `except AppException: raise` guard in API handlers ensures these propagate to the global handler instead of being swallowed as 500.

---

## Migration status

| Surface | Status |
|---|---|
| `useCreateProject` | ✅ migrated — `parseAndThrowApiError` |
| `useCreateProjectCreate` | ✅ migrated — `parseAndThrowApiError` |
| `useGetChatSession` | ✅ migrated — `parseAndThrowApiError` |
| `ProjectConfigurationTabs` error display | ✅ migrated — `getApiErrorMessage` |
| Duplicate `ApiError` in `session-api.ts` | ✅ removed — re-exports from `@/errors` |
| Remaining `session-api.ts` call sites (~60) | ⬜ not yet migrated |
| `HierarchicalJourneyFlowView` `parseApiErrorDetail` | ⬜ not yet migrated |

