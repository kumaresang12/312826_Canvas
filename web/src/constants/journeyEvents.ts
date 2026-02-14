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
export const STEP_COMPLETED = 'step_completed';

/** Event name used when chat panel emits journey creation (e.g. from backend response). */
export const JOURNEY_CREATION_EVENT = 'journey_creation';

/** Custom event name: chat panel emits this when stream sends type "system_generated" with journey_created/step. Canvas listens and triggers API. */
export const JOURNEY_CREATED_FROM_STREAM_EVENT = 'journey-created-from-stream';

export interface JourneyCreatedFromStreamDetail {
  journeyId?: string;
  projectId?: string;
  message?: string;
  /** When present, canvas should call the step/visualization API and trigger agent preview. */
  step_UUID?: string;
  /** Event type from metadata (e.g., 'step1_completed', 'step2_completed', 'journey_created') */
  event?: string;
}

/** Event name: canvas dispatches when stream emit has step_UUID so Preview can fetch agent preview. */
export const PREVIEW_REQUESTED_FROM_STREAM_EVENT = 'preview-requested-from-stream';

export interface PreviewRequestedFromStreamDetail {
  step_UUID: string;
  projectId?: string;
}

export type JourneyEventType = typeof JOURNEY_CREATED | typeof JOURNEY_UPDATED;
export type StepEventType = typeof STEP_COMPLETED;

export interface JourneyEventPayload {
  type: JourneyEventType;
  journeyId: string;
  phaseId?: string;
}

export interface StepEventPayload {
  type: StepEventType;
  stepName: string;
  journeyId?: string;
  stepId?: string; // UUID from the step event
  messageId?: string; // UUID from the message/visualization
  visualizationId?: string; // UUID for the visualization output
}

export type EventPayload = JourneyEventPayload | StepEventPayload;

/** Payload shape emitted from chat panel / backend when a journey is created. */
export interface ChatJourneyCreationPayload {
  event: typeof JOURNEY_CREATION_EVENT;
  id: string;
  message?: string;
}

export const JOURNEY_EVENT_TYPES: JourneyEventType[] = [JOURNEY_CREATED, JOURNEY_UPDATED];
export const STEP_EVENT_TYPES: StepEventType[] = [STEP_COMPLETED];

export function isChatJourneyCreationPayload(value: unknown): value is ChatJourneyCreationPayload {
  if (!value || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  return o.event === JOURNEY_CREATION_EVENT && typeof o.id === 'string' && o.id.length > 0;
}

export function isJourneyEventPayload(value: unknown): value is JourneyEventPayload {
  if (!value || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o.type === 'string' &&
    JOURNEY_EVENT_TYPES.includes(o.type as JourneyEventType) &&
    typeof o.journeyId === 'string' &&
    o.journeyId.length > 0
  );
}

export function isStepEventPayload(value: unknown): value is StepEventPayload {
  if (!value || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o.type === 'string' &&
    STEP_EVENT_TYPES.includes(o.type as StepEventType) &&
    typeof o.stepName === 'string' &&
    o.stepName.length > 0
  );
}

export function isEventPayload(value: unknown): value is EventPayload {
  return isJourneyEventPayload(value) || isStepEventPayload(value);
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
