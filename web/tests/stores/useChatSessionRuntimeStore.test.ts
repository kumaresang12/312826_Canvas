import { beforeEach, describe, expect, it } from 'vitest';

import { useChatSessionRuntimeStore } from '../../src/stores/useChatSessionRuntimeStore';

describe('useChatSessionRuntimeStore', () => {
  beforeEach(() => {
    useChatSessionRuntimeStore.setState({ runtimeByChatId: {} });
  });

  it('initializes chat runtime defaults via ensureRuntime', () => {
    const store = useChatSessionRuntimeStore.getState();
    store.ensureRuntime('chat-1');

    const runtime = useChatSessionRuntimeStore.getState().runtimeByChatId['chat-1'];
    expect(runtime).toBeDefined();
    expect(runtime.chatSessionId).toBe('chat-1');
    expect(runtime.activeStreams).toBe(0);
    expect(runtime.isUploadStreaming).toBe(false);
    expect(runtime.streamControllerOwnerId).toBeNull();
    expect(runtime.stopRequestVersion).toBe(0);
  });

  it('tracks stream owner and stop requests per chat', () => {
    const store = useChatSessionRuntimeStore.getState();
    store.ensureRuntime('chat-1');
    store.setStreamControllerOwner('chat-1', 'worker-a');
    store.requestStopStream('chat-1');
    store.requestStopStream('chat-1');

    const runtime = useChatSessionRuntimeStore.getState().runtimeByChatId['chat-1'];
    expect(runtime.streamControllerOwnerId).toBe('worker-a');
    expect(runtime.stopRequestVersion).toBe(2);
  });

  it('isolates runtime state between chats', () => {
    const store = useChatSessionRuntimeStore.getState();
    store.ensureRuntime('chat-a');
    store.ensureRuntime('chat-b');

    store.setActiveStreams('chat-a', 3);
    store.setUploadStreaming('chat-b', true);
    store.requestStopStream('chat-b');

    const state = useChatSessionRuntimeStore.getState().runtimeByChatId;
    expect(state['chat-a'].activeStreams).toBe(3);
    expect(state['chat-a'].isUploadStreaming).toBe(false);
    expect(state['chat-a'].stopRequestVersion).toBe(0);

    expect(state['chat-b'].activeStreams).toBe(0);
    expect(state['chat-b'].isUploadStreaming).toBe(true);
    expect(state['chat-b'].stopRequestVersion).toBe(1);
  });

  it('removes runtime entry on clearRuntime', () => {
    const store = useChatSessionRuntimeStore.getState();
    store.ensureRuntime('chat-x');
    expect(useChatSessionRuntimeStore.getState().runtimeByChatId['chat-x']).toBeDefined();

    store.clearRuntime('chat-x');

    expect(useChatSessionRuntimeStore.getState().runtimeByChatId['chat-x']).toBeUndefined();
  });

  it('clears runtime only when owner matches', () => {
    const store = useChatSessionRuntimeStore.getState();
    store.ensureRuntime('chat-owned');
    store.setStreamControllerOwner('chat-owned', 'worker-1');

    store.clearRuntimeIfOwner('chat-owned', 'worker-2');
    expect(useChatSessionRuntimeStore.getState().runtimeByChatId['chat-owned']).toBeDefined();

    store.clearRuntimeIfOwner('chat-owned', 'worker-1');
    expect(useChatSessionRuntimeStore.getState().runtimeByChatId['chat-owned']).toBeUndefined();
  });
});
