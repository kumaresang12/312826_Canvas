/**
 * API Error utilities
 *
 * Provides a stable error-code-driven approach to user-facing error messages.
 * The backend returns `error_code` as a stable uppercase snake_case key.
 * UI uses that key to look up a localized (or default-language) message.
 *
 * Fallback chain:
 *  1. error_code → i18n lookup (common.errorMessages.codes)
 *  2. status_code → STATUS_TO_ERROR_CODE → i18n lookup
 *  3. error_code → ERROR_CODE_MESSAGES lookup
 *  4. status_code → STATUS_TO_ERROR_CODE → ERROR_CODE_MESSAGES lookup
 *  5. Generic fallback: "Something went wrong. Please try again."
 */

import i18n from '../i18n/config';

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

  // Project (PR_)
  PR_NOT_FOUND: 'The project could not be found.',
  PR_ACCESS_DENIED: 'You do not have access to this project.',
  PR_ALREADY_EXISTS: 'A project with this name already exists.',
  PR_METADATA_EDIT_DISABLED: 'Metadata editing is disabled for this project.',
  PR_VALIDATION_ERROR: 'The project data is invalid. Please review your input.',
  PR_UNAUTHORIZED: 'You are not authorized to perform this project action.',
  PR_EXTERNAL_SERVICE_ERROR: 'An external service is temporarily unavailable. Please try again.',
  PR_CREATE_FAILED: 'Failed to create the project. Please try again.',
  PR_UPDATE_FAILED: 'Failed to update the project. Please try again.',
  PR_DELETE_FAILED: 'Failed to delete the project. Please try again.',
  PR_RESTORE_FAILED: 'Failed to restore the project. Please try again.',
  PR_FETCH_FAILED: 'Failed to load the project. Please try again.',
  PR_LIST_FAILED: 'Failed to load projects. Please try again.',
  PROJECT_NOT_FOUND: 'The project could not be found.',
  ACCESS_TO_PROJECT_DENIED: 'You do not have access to this project.',

  // Chat (CH_)
  CH_SESSION_NOT_FOUND: 'The chat session could not be found.',
  CH_PROJECT_NOT_FOUND: 'The project linked to this chat could not be found.',
  CH_STREAM_FAILED: 'The chat stream encountered an error. Please try again.',
  CH_ACCESS_DENIED: 'You do not have access to this chat session.',
  CH_UNAUTHORIZED: 'You are not authorized to access this chat.',
  CH_DATABASE_ERROR: 'A database error occurred in the chat service. Please try again.',

  // Artifacts (AR_)
  AR_UPLOAD_FAILED: 'File upload failed. Please try again.',
  AR_SESSION_NOT_FOUND: 'The upload session could not be found.',
  AR_PRESIGNED_URL_FAILED: 'Failed to generate upload URL. Please try again.',
  AR_MISSING_PARAMS: 'Required upload parameters are missing.',
  AR_UNAUTHORIZED: 'You are not authorized to upload files.',

  // Agent (AG_)
  AG_NOT_FOUND: 'The agent could not be found.',
  AG_NOT_READY: 'The agent is not ready yet. Please wait and try again.',
  AG_BUILD_FAILED: 'Agent build failed. Please try again.',
  AG_REBUILD_FAILED: 'Agent rebuild failed. Please try again.',
  AG_DELETE_FAILED: 'Failed to delete the agent. Please try again.',
  AG_ALREADY_EXISTS: 'An agent with this configuration already exists.',
  AG_UNAUTHORIZED: 'You are not authorized to manage agents.',

  // Journey (JR_)
  JR_NOT_FOUND: 'The journey could not be found.',
  JR_ACCESS_DENIED: 'You do not have access to this journey.',
  JR_UNAUTHORIZED: 'You are not authorized to access this journey.',
  JR_DATABASE_ERROR: 'A database error occurred in the journey service. Please try again.',

  // Worklist (WL_)
  WL_NOT_FOUND: 'The worklist task could not be found.',
  WL_INVALID_TASK_TYPE: 'Invalid task type. Allowed values: Review, Approve, Provide Input.',
  WL_VALIDATION_ERROR: 'The worklist data is invalid. Please review your input.',
  WL_UNAUTHORIZED: 'You are not authorized to manage worklist tasks.',
  WL_DATABASE_ERROR: 'A database error occurred in the worklist service. Please try again.',
  WL_FETCH_FAILED: 'Failed to load worklist data. Please try again.',

  // Users (US_)
  US_TOKEN_INVALID: 'Your session token is invalid. Please sign in again.',
  US_NOT_FOUND: 'The user could not be found.',
  US_UNAUTHORIZED: 'You are not authorized.',
  US_FETCH_FAILED: 'Failed to load user data. Please try again.',
  US_VALIDATION_ERROR: 'Invalid user data. Please check your input.',

  // Tools (TL_)
  TL_EXECUTION_FAILED: 'Tool execution failed. Please try again.',
  TL_UNAUTHORIZED: 'You are not authorized to use this tool.',
  TL_VALIDATION_ERROR: 'Invalid tool request. Please check your input.',
  TL_FETCH_FAILED: 'Failed to load tool data. Please try again.',

  // Integration Hub (IH_)
  IH_UNAVAILABLE: 'The integration service is temporarily unavailable. Please try again.',
  IH_REQUEST_FAILED: 'The integration request failed. Please try again.',
  IH_UNAUTHORIZED: 'You are not authorized to use the integration service.',
  IH_FETCH_FAILED: 'Failed to load integration data. Please try again.',

  // Enterprise Memory (EM_)
  EM_PROJECT_ALREADY_EXISTS: 'A project with this name already exists in the knowledge base.',
  EM_TOKEN_EXCHANGE_FAILED: 'Failed to authenticate with the knowledge base. Please try again.',
  EM_SERVICE_NOT_CONFIGURED: 'The knowledge base service is not configured.',
  EM_INIT_FAILED: 'Failed to initialize the knowledge base project. Please try again.',
  EM_INVALID_RESPONSE: 'The knowledge base service returned an invalid response. Please try again.',

  // Infrastructure
  DATABASE_ERROR: 'A database error occurred. Please try again later.',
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

type TranslateFn = (key: string, options?: Record<string, unknown>) => string;

function getLocalizedMessage(
  key: string,
  fallback: string,
  t?: TranslateFn,
): string {
  const options = { ns: 'common', defaultValue: fallback };

  if (t) {
    const translated = t(key, options);
    if (translated && translated !== key) {
      return translated;
    }
  }

  const translated = i18n.t(key, options);
  if (translated && translated !== key) {
    return translated;
  }

  return fallback;
}

function resolveMessage(errorCode: string | null, statusCode: number, t?: TranslateFn): string {
  if (errorCode && ERROR_CODE_MESSAGES[errorCode]) {
    return getLocalizedMessage(
      `errorMessages?.codes?.${errorCode}`,
      ERROR_CODE_MESSAGES[errorCode],
      t,
    );
  }

  const codeByStatus = STATUS_TO_ERROR_CODE[statusCode];
  if (codeByStatus && ERROR_CODE_MESSAGES[codeByStatus]) {
    return getLocalizedMessage(
      `errorMessages?.codes?.${codeByStatus}`,
      ERROR_CODE_MESSAGES[codeByStatus],
      t,
    );
  }

  return getLocalizedMessage('errorMessages?.genericFallback', GENERIC_FALLBACK, t);
}

/**
 * Structured API error that carries a stable `errorCode` and `statusCode`.
 * The `.message` property is already a user-friendly string resolved from
 * the error code map — callers do not need to transform it further.
 */
export class ApiError extends Error {
  readonly errorCode: string | null;
  readonly statusCode: number;

  constructor(errorCode: string | null, statusCode: number, t?: TranslateFn) {
    super(resolveMessage(errorCode, statusCode, t));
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
export function getApiErrorMessage(err: unknown, t?: TranslateFn): string {
  if (err instanceof ApiError) {
    return resolveMessage(err.errorCode, err.statusCode, t);
  }
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return getLocalizedMessage('errorMessages?.genericFallback', GENERIC_FALLBACK, t);
}

/**
 * Build an ApiError from a non-ok Response without consuming the body
 * in any other way. Reads the JSON body once to extract `error_code`.
 */
export async function buildApiError(response: Response, t?: TranslateFn): Promise<ApiError> {
  let errorCode: string | null = null;
  try {
    const data = (await response.json()) as Record<string, unknown>;
    if (typeof data.error_code === 'string') {
      errorCode = data.error_code;
    }
  } catch {
    // JSON parse failed — fall back to status-based resolution
  }
  return new ApiError(errorCode, response.status, t);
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
export async function parseAndThrowApiError(response: Response, t?: TranslateFn): Promise<never> {
  throw await buildApiError(response, t);
}
