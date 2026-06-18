import type { EventChannel } from '@riai/canvas-contracts';
import type { RawStep } from './types';

/**
 * The chat → journey event vocabulary — the typed seam between the chat brain
 * (publisher) and the journey brain (subscriber).
 *
 * This is the honest replacement for the legacy app's untyped `window` events
 * (`llm-system-event` and friends). During the migration playbook every real
 * cross-feature window event gets a reviewed 1:1 mapping to a variant here.
 *
 * The core rule it encodes: chat decides THAT a journey changed; the backend
 * API is the source of truth for WHAT it is.
 */
export type JourneyEvent =
  // lightweight: inline steps → preview flow, no fetch
  | { type: 'steps_detected'; chatSessionId: string; steps: RawStep[] }
  // authoritative: id only → the canvas must FETCH the real content
  | { type: 'journey_created'; chatSessionId: string; journeyId: string }
  // ask-mode: a markdown doc on the canvas instead of a graph
  | { type: 'ask_mode_context'; chatSessionId: string; title: string; markdown: string };

export type JourneyEventType = JourneyEvent['type'];

/** The chat channel is the generic channel specialised to JourneyEvent. */
export type JourneyChannel = EventChannel<JourneyEvent>;
