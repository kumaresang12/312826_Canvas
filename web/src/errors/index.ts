/**
 * @module errors
 *
 * Centralized error-handling primitives for the frontend.
 *
 * Usage:
 * ```ts
 * import { ApiError, ERROR_CODES, extractErrorCode } from "@/errors";
 * ```
 */

export {
  ERROR_CODE_MESSAGES,
  ApiError,
  getApiErrorMessage,
  buildApiError,
  parseAndThrowApiError,
} from "./apiError";
