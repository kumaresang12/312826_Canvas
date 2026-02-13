/**
 * Predefined journey events for chat-panel → canvas interaction.
 * When the chat sends these events (e.g. in message structuredData),
 * the UI triggers an API to fetch journey details and loads the result into the canvas.
 *
 * Two payload shapes are supported:
 * - Internal: { type: 'journey_created' | 'journey_updated', journeyId, phaseId? }
 * - Chat panel emit: { event: 'journey_creation', id: string, message?: string }
 */

export const JOURNEY_CREATED = 'journey_created';
export const JOURNEY_UPDATED = 'journey_updated';

/** Event name used when chat panel emits journey creation (e.g. from backend response). */
export const JOURNEY_CREATION_EVENT = 'journey_creation';

export type JourneyEventType = typeof JOURNEY_CREATED | typeof JOURNEY_UPDATED;

export interface JourneyEventPayload {
  type: JourneyEventType;
  journeyId: string;
  phaseId?: string;
}

/** Payload shape emitted from chat panel / backend when a journey is created. */
export interface ChatJourneyCreationPayload {
  event: typeof JOURNEY_CREATION_EVENT;
  id: string;
  message?: string;
}

export const JOURNEY_EVENT_TYPES: JourneyEventType[] = [JOURNEY_CREATED, JOURNEY_UPDATED];

export function isChatJourneyCreationPayload(
  value: unknown
): value is ChatJourneyCreationPayload {
  if (!value || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  return (
    o.event === JOURNEY_CREATION_EVENT &&
    typeof o.id === 'string' &&
    o.id.length > 0
  );
}

export function isJourneyEventPayload(
  value: unknown
): value is JourneyEventPayload {
  if (!value || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o.type === 'string' &&
    JOURNEY_EVENT_TYPES.includes(o.type as JourneyEventType) &&
    typeof o.journeyId === 'string' &&
    o.journeyId.length > 0
  );
}

/**
 * Normalizes either internal or chat-panel payload to JourneyEventPayload.
 * Use when receiving an emit from chat (event + id) or for dev trigger.
 */
export function normalizeToJourneyEventPayload(value: unknown): JourneyEventPayload | null {
  if (isJourneyEventPayload(value)) return value;
  if (isChatJourneyCreationPayload(value)) {
    return { type: JOURNEY_CREATED, journeyId: value.id };
  }
  return null;
}
