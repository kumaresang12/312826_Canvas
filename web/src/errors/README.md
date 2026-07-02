# Error Handling — Backend to Frontend Flow

Here's the complete flow using a concrete example — user tries to open a project they don't have access to:

---

## Step 1 — Backend throws

```python
# project_authorization_service.py
raise ForbiddenError("Access to project denied")
# ForbiddenError is an AppException subclass with .code = "FORBIDDEN"
```

---

## Step 2 — Global handler in `main.py` intercepts it

```python
@app.exception_handler(AppException)
async def app_exception_handler(_, exc: AppException):
    return JSONResponse(
        status_code=exc.status_code,   # 403
        content=build_error_payload(
            error_code=exc.code,        # "FORBIDDEN"  ← explicit, no guessing
            ...
        )
    )
```

---

## Step 3 — JSON hits the wire

```json
{
  "error": "ApplicationError",
  "error_code": "FORBIDDEN",
  "status_code": 403
}
```

---

## Step 4 — `buildApiError` reads it

```ts
// apiError.ts
const data = await response.json();
const errorCode = data.error_code;   // "FORBIDDEN"
return new ApiError(errorCode, response.status);  // ("FORBIDDEN", 403)
```

---

## Step 5 — `ApiError` constructor resolves the message

```ts
// resolveMessage("FORBIDDEN", 403)
ERROR_CODE_MESSAGES["FORBIDDEN"]
// → "You do not have permission to perform this action."

// ApiError.message is now that string — no further formatting needed
```

---

## Step 6 — UI call site (today — not yet migrated)

```ts
// Current pattern in session-api.ts (what needs to change):
if (!response.ok) {
  const raw = await response.json();
  const fromApi = raw != null ? stringifyApiErrorDetail(raw) : "";
  // ↑ this renders raw backend strings directly to users

  // What it should be after migration:
  await parseAndThrowApiError(response);
}
```

```ts
// Component catch block:
try {
  await loadProject(id);
} catch (err) {
  showToast(getApiErrorMessage(err));
  // → "You do not have permission to perform this action."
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

Same message, just slightly less precise. The map and status table are kept in sync for exactly this reason.

---

## What's not wired yet

`session-api.ts` still uses the old inline parsing pattern (`stringifyApiErrorDetail`). The next step is replacing those ~8 call sites with `parseAndThrowApiError`, and updating component catch blocks to use `getApiErrorMessage(err)`.
