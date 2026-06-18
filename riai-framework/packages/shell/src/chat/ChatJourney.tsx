/**
 * <ChatJourney /> — the standalone facade (the `@riai/canvas-shell/chat` entry).
 *
 * What an external integrator imports. Needs NO host, NO router, NO auth UI:
 *
 *   import { ChatJourney } from '@riai/canvas-shell/chat';
 *   <ChatJourney backend={{ baseUrl, token }} chatId={id} />
 *
 * Internally it builds the channel, wires the chat + journey brains to the
 * RIAI backend client, and renders a renderer (the default skin, or one the
 * consumer passes to reskin completely).
 */
import { useMemo } from 'react';
import { createEventChannel } from './contracts';
import type { JourneyEvent } from './contracts';
import { createChatStore } from './core';
import { createJourneyStore } from './journey';
import { createRiaiBackend, type RiaiBackendConfig } from './backend';
import { DefaultChatJourney } from './renderers/DefaultChatJourney';
import type { ChatJourneyRenderer } from './renderers/types';

export interface ChatJourneyProps {
  /** Connection details for the universal RIAI backend. */
  backend: RiaiBackendConfig;
  /** The chat/session id handed out by the orchestrator. */
  chatId: string;
  /** Optional: bring your own UI. Omit to get the default skin. */
  renderer?: ChatJourneyRenderer;
}

export function ChatJourney({ backend, chatId, renderer }: ChatJourneyProps) {
  // build the brains once per (backend, chatId)
  const { chat, journey } = useMemo(() => {
    const channel = createEventChannel<JourneyEvent>();
    const client = createRiaiBackend(backend);
    return {
      chat: createChatStore({ sessionId: chatId, channel, transport: client.transport }),
      journey: createJourneyStore({ channel, api: client.journeyApi }),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, backend.baseUrl]);

  const Renderer = renderer ?? DefaultChatJourney;
  return <Renderer chat={chat} journey={journey} />;
}
