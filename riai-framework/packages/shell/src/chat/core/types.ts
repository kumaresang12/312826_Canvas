/**
 * chat/core — internal types. The headless chat brain. Depends only on the
 * chat contracts (RIAI domain + the generic channel). No UI, no renderer.
 */
import type { ChatMessage, JourneyEvent } from '../contracts';

export interface SessionData {
  sessionId: string;
  messages: ChatMessage[];
  isStreaming: boolean;
}

/** Message-mutating stream events — the only thing the pure reducer accepts. */
export type StreamEvent =
  | { type: 'user_message'; message: ChatMessage }
  | { type: 'stream_start'; messageId: string; at: number }
  | { type: 'content'; messageId: string; text: string }
  | { type: 'link'; messageId: string; url: string; label: string }
  | { type: 'stream_end'; messageId: string };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A journey signal from the backend, minus the chatSessionId (store injects it). */
export type SystemDirective = DistributiveOmit<JourneyEvent, 'chatSessionId'>;

export type TransportEvent = StreamEvent | { type: 'system'; directive: SystemDirective };
