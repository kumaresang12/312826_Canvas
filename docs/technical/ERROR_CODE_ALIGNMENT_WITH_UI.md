# Error Code Alignment Between Backend and UI

## Purpose

This document summarizes the backend changes made to support error-code driven handling in the UI.

Goal:
- Stop exposing raw backend error messages to frontend users.
- Return stable `error_code` values for UI-driven localization and user-friendly messaging.
- Improve multilingual support by moving display text ownership to the frontend i18n layer.

## What Changed

Backend now returns a standardized error payload from centralized exception handlers.

### Standard Error Response Contract

```json
{
  "error": "ValidationError",
  "error_code": "VALIDATION_ERROR",
  "status_code": 422
}
```

Notes:
- `error_code` is the primary key the UI should use for display text lookup.
- `error` is a technical category.
- `status_code` remains available for generic handling logic.
- Raw details are not exposed in normal mode.

### Debug Mode Behavior

When backend debug mode is enabled, payload may include `debug_detail` for troubleshooting:

```json
{
  "error": "ValidationError",
  "error_code": "VALIDATION_ERROR",
  "status_code": 422,
  "debug_detail": {
    "field": "language"
  }
}
```

## Backend Implementation Summary

The following was introduced:
- Central error-code normalization and payload builder.
- Global handlers for:
  - AppException
  - HTTPException
  - RequestValidationError
  - ValueError
  - Generic Exception

Current behavior:
- Explicit code from exceptions is preferred when present.
- If no explicit code is available, backend falls back to status-based defaults.

## Default Status to Error Code Mapping

| HTTP Status | Default Error Code |
|---|---|
| 400 | BAD_REQUEST |
| 401 | UNAUTHORIZED |
| 403 | FORBIDDEN |
| 404 | NOT_FOUND |
| 409 | CONFLICT |
| 422 | VALIDATION_ERROR |
| 429 | RATE_LIMIT_EXCEEDED |
| 500 | INTERNAL_SERVER_ERROR |
| 502 | BAD_GATEWAY |
| 503 | SERVICE_UNAVAILABLE |
| 504 | GATEWAY_TIMEOUT |

## Code Normalization Rules

Backend normalizes any supplied code to a stable uppercase snake format:
- lower case to upper case
- spaces, dashes, and dots converted to underscore

Example:
- `multilingual.language_not_supported`
- becomes `MULTILINGUAL_LANGUAGE_NOT_SUPPORTED`

## Expected UI Alignment

UI team should:
- Treat `error_code` as the source of truth for display text.
- Map `error_code` to localized user messages (for all supported languages).
- Use `status_code` only for fallback behavior and technical handling.
- Avoid rendering backend technical fields directly to end users.

## Recommended UI Fallback Logic

1. Try i18n lookup by `error_code`.
2. If missing, show a generic localized fallback by `status_code`.
3. If still missing, show generic localized message such as:
   - "Something went wrong. Please try again."

## Suggested Next Phase

To improve quality further, backend and UI should jointly maintain a versioned catalog of domain-specific error codes.

Initial focus area:
- Multilingual-specific validation and unsupported language scenarios.

Suggested naming pattern:
- `MULTILINGUAL_*`
- `AUTH_*`
- `PROJECT_*`
- `CHAT_*`

## Files Updated in Backend

- `backend/src/app/core/error_codes.py`
- `backend/src/app/main.py`
- `backend/tests/test_error_codes.py`

## Testing Status

- Unit tests for helper behavior were added.
- Full run was not completed in this session due to test execution path/environment mismatch.

## Manager Summary

Backend is now prepared for UI localization-friendly error handling by returning `error_code` values instead of raw user-facing message strings. UI can safely proceed with multilingual message translation using `error_code` as the key.
