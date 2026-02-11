/**
 * Predefined journey events for chat-panel → canvas interaction.
 * When the chat sends these events (e.g. in message structuredData),
 * the UI triggers an API to fetch journey details and loads the result into the canvas.
 */

export const JOURNEY_CREATED = 'journey_created';
export const JOURNEY_UPDATED = 'journey_updated';

export type JourneyEventType = typeof JOURNEY_CREATED | typeof JOURNEY_UPDATED;

export interface JourneyEventPayload {
  type: JourneyEventType;
  journeyId: string;
  phaseId?: string;
}

export const JOURNEY_EVENT_TYPES: JourneyEventType[] = [JOURNEY_CREATED, JOURNEY_UPDATED];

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
