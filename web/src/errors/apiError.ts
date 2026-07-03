/**
 * API Error utilities
 *
 * Provides a stable error-code-driven approach to user-facing error messages.
 * The backend returns `error_code` as a stable uppercase snake_case key.
 * UI uses that key to look up a localized (or default-language) message.
 *
 * Fallback chain:
 *  1. error_code → ERROR_CODE_MESSAGES lookup
 *  2. status_code → STATUS_TO_ERROR_CODE → ERROR_CODE_MESSAGES lookup
 *  3. Generic fallback: "Something went wrong. Please try again."
 */

/** Maps backend error_code values to user-friendly display strings. */
export const ERROR_CODE_MESSAGES: Record<string, string> = {
  // HTTP-derived codes
  BAD_REQUEST: 'Your request could not be processed. Please check your input.',
  UNAUTHORIZED: 'You are not authorized. Please sign in and try again.',
  FORBIDDEN: 'You do not have permission to perform this action.',
  NOT_FOUND: 'The requested resource could not be found.',
  CONFLICT: 'A conflict occurred. The resource may already exist.',
  VALIDATION_ERROR: 'The submitted data is invalid. Please review your input.',
  RATE_LIMIT_EXCEEDED: 'Too many requests. Please wait a moment and try again.',
  INTERNAL_SERVER_ERROR: 'An unexpected error occurred. Please try again later.',
  BAD_GATEWAY: 'The service is temporarily unavailable. Please try again later.',
  SERVICE_UNAVAILABLE: 'The service is temporarily unavailable. Please try again later.',
  GATEWAY_TIMEOUT: 'The request timed out. Please try again.',

  // Multilingual
  MULTILINGUAL_LANGUAGE_NOT_SUPPORTED: 'The selected language is not supported.',
  MULTILINGUAL_TRANSLATION_FAILED: 'Translation failed. Please try again.',

  // Auth
  SESSION_EXPIRED: 'Your session has expired. Please sign in again.',

  // Project
  PROJECT_NOT_FOUND: 'The project could not be found.',
  ACCESS_TO_PROJECT_DENIED: 'You do not have access to this project.',

  // Chat
  CHAT_SESSION_NOT_FOUND: 'The chat session could not be found.',

  // Infrastructure
  DATABASE_ERROR: 'A database error occurred. Please try again later.',
  EM_PROJECT_ALREADY_EXISTS: 'A project with this name already exists in the knowledge base.',
  EXTERNAL_EM_ERROR: 'The knowledge base service is temporarily unavailable. Please try again later.',
  EXTERNAL_IH_ERROR: 'The integration service is temporarily unavailable. Please try again later.',
  EXTERNAL_SERVICE_ERROR: 'An external service is unavailable. Please try again later.',
};

/** Maps HTTP status codes to their default error_code. */
const STATUS_TO_ERROR_CODE: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'VALIDATION_ERROR',
  429: 'RATE_LIMIT_EXCEEDED',
  500: 'INTERNAL_SERVER_ERROR',
  502: 'BAD_GATEWAY',
  503: 'SERVICE_UNAVAILABLE',
  504: 'GATEWAY_TIMEOUT',
};

const GENERIC_FALLBACK = 'Something went wrong. Please try again.';

function resolveMessage(errorCode: string | null, statusCode: number): string {
  if (errorCode && ERROR_CODE_MESSAGES[errorCode]) {
    return ERROR_CODE_MESSAGES[errorCode];
  }
  const codeByStatus = STATUS_TO_ERROR_CODE[statusCode];
  if (codeByStatus && ERROR_CODE_MESSAGES[codeByStatus]) {
    return ERROR_CODE_MESSAGES[codeByStatus];
  }
  return GENERIC_FALLBACK;
}

/**
 * Structured API error that carries a stable `errorCode` and `statusCode`.
 * The `.message` property is already a user-friendly string resolved from
 * the error code map — callers do not need to transform it further.
 */
export class ApiError extends Error {
  readonly errorCode: string | null;
  readonly statusCode: number;

  constructor(errorCode: string | null, statusCode: number) {
    super(resolveMessage(errorCode, statusCode));
    this.name = 'ApiError';
    this.errorCode = errorCode;
    this.statusCode = statusCode;
  }
}

/**
 * Extract a user-friendly message from any caught value.
 * Prefer this over reading `.message` directly when you are not sure
 * whether the error is an ApiError, a generic Error, or something else.
 */
export function getApiErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return GENERIC_FALLBACK;
}

/**
 * Build an ApiError from a non-ok Response without consuming the body
 * in any other way. Reads the JSON body once to extract `error_code`.
 */
export async function buildApiError(response: Response): Promise<ApiError> {
  let errorCode: string | null = null;
  try {
    const data = (await response.json()) as Record<string, unknown>;
    if (typeof data.error_code === 'string') {
      errorCode = data.error_code;
    }
  } catch {
    // JSON parse failed — fall back to status-based resolution
  }
  return new ApiError(errorCode, response.status);
}

/**
 * Parse a non-ok Response and throw an ApiError.
 * Use this as a drop-in for the verbose inline error-parsing blocks.
 *
 * @example
 * if (!response.ok) {
 *   await parseAndThrowApiError(response);
 * }
 */
export async function parseAndThrowApiError(response: Response): Promise<never> {
  throw await buildApiError(response);
}
