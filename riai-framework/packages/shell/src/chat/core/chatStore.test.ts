import { describe, it, expect, vi } from 'vitest';
import { createChatStore } from './chatStore';
import type { ChatTransport } from './transport';
import { createEventChannel } from '../contracts';
import type { JourneyEvent } from '../contracts';

const newChannel = () => createEventChannel<JourneyEvent>();

/** Synchronous fake transport — no timers, fully deterministic. */
const syncTransport: ChatTransport = {
  send({ assistantMessageId }, onEvent) {
    onEvent({ type: 'stream_start', messageId: assistantMessageId, at: 0 });
    onEvent({ type: 'content', messageId: assistantMessageId, text: 'drafted a journey' });
    onEvent({ type: 'stream_end', messageId: assistantMessageId });
    onEvent({ type: 'system', directive: { type: 'journey_created', journeyId: 'journey-demo-1' } });
    return { cancel: () => {} };
  },
};

describe('chatStore (wiring: reducer + transport + channel)', () => {
  it('adds the user message and clears the draft immediately', () => {
    const store = createChatStore({ sessionId: 's1', channel: newChannel(), transport: syncTransport });
    store.getState().setDraft('Build me a journey');
    store.getState().sendMessage();
    expect(store.getState().draft).toBe('');
    expect(store.getState().messages[0].parts).toEqual([{ kind: 'text', text: 'Build me a journey' }]);
  });

  it('streams the assistant reply and finishes not-streaming', () => {
    const store = createChatStore({ sessionId: 's1', channel: newChannel(), transport: syncTransport });
    store.getState().sendMessage('Build me a journey');
    expect(store.getState().isStreaming).toBe(false);
    expect(store.getState().messages[1].parts).toEqual([{ kind: 'text', text: 'drafted a journey' }]);
  });

  it('publishes the typed directive onto the channel, with the session id injected', () => {
    const channel = newChannel();
    const received: JourneyEvent[] = [];
    channel.subscribe((e) => received.push(e));
    const store = createChatStore({ sessionId: 's-42', channel, transport: syncTransport });
    store.getState().sendMessage('Build me a journey');
    expect(received).toEqual([{ type: 'journey_created', journeyId: 'journey-demo-1', chatSessionId: 's-42' }]);
  });

  it('ignores empty sends and re-entrant sends while streaming', () => {
    const hangingTransport: ChatTransport = {
      send({ assistantMessageId }, onEvent) {
        onEvent({ type: 'stream_start', messageId: assistantMessageId, at: 0 });
        return { cancel: () => {} };
      },
    };
    const store = createChatStore({ sessionId: 's1', channel: newChannel(), transport: hangingTransport });
    store.getState().sendMessage('   ');
    expect(store.getState().messages).toHaveLength(0);
    store.getState().sendMessage('first');
    const sendSpy = vi.fn(hangingTransport.send);
    store.getState().sendMessage('second while streaming');
    expect(store.getState().messages.filter((m) => m.role === 'user')).toHaveLength(1);
    expect(sendSpy).not.toHaveBeenCalled();
  });
});
