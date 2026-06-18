/**
 * chat/core — the transport PORT.
 *
 * The chat brain depends on this interface, never on a concrete client. The
 * RIAI backend client (chat/backend.ts) implements it; a test implements a
 * synchronous fake. Same brain, swappable wire.
 */
import type { TransportEvent } from './types';

export interface SendInput {
  text: string;
  assistantMessageId: string;
}

export interface ChatTransport {
  send(input: SendInput, onEvent: (e: TransportEvent) => void): { cancel: () => void };
}
