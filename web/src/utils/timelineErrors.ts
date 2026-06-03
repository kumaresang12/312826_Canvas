import type { UmpApiError } from '../api/ump-api';

/**
 * Map a UMP 422 validation error to business-friendly Timeline copy.
 *
 * Keyed purely off the offending field (`loc`) — deliberately NOT on the
 * message prose. The backend's `validation_exception_handler` forwards only
 * `{loc, msg, type}`; `type` is `"value_error"` for every timeline rule and
 * `ctx` is dropped, so `loc` is the one stable discriminator and the English
 * wording is not a contract (RIAI-5671; Canvas PR review).
 *
 * `launch` is intentionally direction-agnostic — splitting "before start" vs
 * "after end" would require a stable machine code from the backend (follow-up).
 */
export function timelineErrorMessage(err: UmpApiError): string {
  const fieldErr = err.errors.find((e) => e.loc?.includes('timeline'));
  const loc = fieldErr?.loc ?? [];
  const field = String(loc[loc.length - 1] ?? '');
  switch (field) {
    case 'launch':
      return 'Launch date must fall on or between the start and end dates.';
    case 'end':
      return "End date can't be before the start date.";
    case 'start':
      return "Start date can't be after the end date.";
    default:
      return 'Please check the timeline dates.';
  }
}
