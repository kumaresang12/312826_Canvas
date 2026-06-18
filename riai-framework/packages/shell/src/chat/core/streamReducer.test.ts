import { describe, it, expect } from 'vitest';
import { chatReducer, initialSession } from './streamReducer';
import type { ChatMessage } from '../contracts';

const userMsg: ChatMessage = { id: 'u1', role: 'user', parts: [{ kind: 'text', text: 'hi' }], createdAt: 1 };

describe('chatReducer (the extracted useSession streaming brain)', () => {
  it('appends a user message', () => {
    const s = chatReducer(initialSession('s1'), { type: 'user_message', message: userMsg });
    expect(s.messages).toHaveLength(1);
    expect(s.messages[0].role).toBe('user');
  });

  it('stream_start adds a streaming assistant message and flips isStreaming', () => {
    const s = chatReducer(initialSession('s1'), { type: 'stream_start', messageId: 'a1', at: 2 });
    expect(s.isStreaming).toBe(true);
    expect(s.messages[0]).toMatchObject({ id: 'a1', role: 'assistant', streaming: true });
  });

  it('accumulates content chunks into a single text part', () => {
    let s = chatReducer(initialSession('s1'), { type: 'stream_start', messageId: 'a1', at: 2 });
    s = chatReducer(s, { type: 'content', messageId: 'a1', text: 'Hello' });
    s = chatReducer(s, { type: 'content', messageId: 'a1', text: ' world' });
    expect(s.messages[0].parts).toEqual([{ kind: 'text', text: 'Hello world' }]);
  });

  it('link adds a discrete link part after text', () => {
    let s = chatReducer(initialSession('s1'), { type: 'stream_start', messageId: 'a1', at: 2 });
    s = chatReducer(s, { type: 'content', messageId: 'a1', text: 'done' });
    s = chatReducer(s, { type: 'link', messageId: 'a1', url: 'http://x', label: 'Open' });
    expect(s.messages[0].parts).toEqual([
      { kind: 'text', text: 'done' },
      { kind: 'link', url: 'http://x', label: 'Open' },
    ]);
  });

  it('stream_end clears streaming flags', () => {
    let s = chatReducer(initialSession('s1'), { type: 'stream_start', messageId: 'a1', at: 2 });
    s = chatReducer(s, { type: 'stream_end', messageId: 'a1' });
    expect(s.isStreaming).toBe(false);
    expect(s.messages[0].streaming).toBe(false);
  });

  it('is pure — does not mutate the input state', () => {
    const before = Object.freeze(initialSession('s1'));
    expect(() => chatReducer(before, { type: 'user_message', message: userMsg })).not.toThrow();
    expect(before.messages).toHaveLength(0);
  });
});
