import { afterEach, describe, expect, it, vi } from 'vitest';
import { streamAgentChat } from './agentChat';

function sseBody(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (i >= chunks.length) {
        controller.close();
        return;
      }
      controller.enqueue(encoder.encode(chunks[i]));
      i += 1;
    },
  });
}

describe('streamAgentChat', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('POSTs /v1/agents/{id}/chat and streams content chunks', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      body: sseBody([
        'data: {"type":"content","content":"Hello"}\n\n',
        'data: {"type":"a2a_context","context_id":"ctx-1"}\n\n',
        'data: [DONE]\n\n',
      ]),
    });
    vi.stubGlobal('fetch', fetchMock);

    const onChunk = vi.fn();
    const onDone = vi.fn();
    const onError = vi.fn();
    const onA2AContext = vi.fn();

    streamAgentChat('agent-1', 'Hi', 'session-1', onChunk, onDone, onError, {
      onA2AContext,
    });

    await vi.waitFor(() => {
      expect(onDone).toHaveBeenCalled();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/v1\/agents\/agent-1\/chat$/),
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: expect.stringContaining('"message":"Hi"'),
      }),
    );
    expect(onChunk).toHaveBeenCalledWith('Hello');
    expect(onA2AContext).toHaveBeenCalledWith('ctx-1');
    expect(onError).not.toHaveBeenCalled();
  });

  it('calls onError on non-OK response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 503, body: null }),
    );

    const onChunk = vi.fn();
    const onDone = vi.fn();
    const onError = vi.fn();

    streamAgentChat('agent-1', 'Hi', undefined, onChunk, onDone, onError);

    await vi.waitFor(() => {
      expect(onError).toHaveBeenCalledWith('HTTP 503');
    });
    expect(onDone).not.toHaveBeenCalled();
  });
});
