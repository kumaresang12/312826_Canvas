import { beforeEach, describe, expect, it } from 'vitest';
import { useChatSyncStore } from './chatSyncStore';

beforeEach(() => {
  useChatSyncStore.setState({
    titleByChatId: {},
    deletedChatIds: new Set(),
    version: 0,
  });
});

describe('setTitle', () => {
  it('stores the title for the given chatId', () => {
    useChatSyncStore.getState().setTitle('chat-1', 'My renamed chat');
    expect(useChatSyncStore.getState().titleByChatId['chat-1']).toBe('My renamed chat');
  });

  it('bumps the version on each call', () => {
    useChatSyncStore.getState().setTitle('chat-1', 'First');
    expect(useChatSyncStore.getState().version).toBe(1);
    useChatSyncStore.getState().setTitle('chat-1', 'Second');
    expect(useChatSyncStore.getState().version).toBe(2);
  });

  it('preserves other existing titles', () => {
    useChatSyncStore.getState().setTitle('chat-1', 'Alpha');
    useChatSyncStore.getState().setTitle('chat-2', 'Beta');
    expect(useChatSyncStore.getState().titleByChatId['chat-1']).toBe('Alpha');
    expect(useChatSyncStore.getState().titleByChatId['chat-2']).toBe('Beta');
  });
});

describe('markDeleted', () => {
  it('adds the chatId to deletedChatIds', () => {
    useChatSyncStore.getState().markDeleted('chat-1');
    expect(useChatSyncStore.getState().deletedChatIds.has('chat-1')).toBe(true);
  });

  it('bumps the version', () => {
    useChatSyncStore.getState().markDeleted('chat-1');
    expect(useChatSyncStore.getState().version).toBe(1);
  });

  it('does not duplicate entries for the same chatId', () => {
    useChatSyncStore.getState().markDeleted('chat-1');
    useChatSyncStore.getState().markDeleted('chat-1');
    expect(useChatSyncStore.getState().deletedChatIds.size).toBe(1);
  });

  it('accumulates multiple distinct deletions', () => {
    useChatSyncStore.getState().markDeleted('chat-1');
    useChatSyncStore.getState().markDeleted('chat-2');
    expect(useChatSyncStore.getState().deletedChatIds.size).toBe(2);
  });
});

describe('clearChat', () => {
  it('removes the title entry for the chatId', () => {
    useChatSyncStore.getState().setTitle('chat-1', 'Some title');
    useChatSyncStore.getState().clearChat('chat-1');
    expect(useChatSyncStore.getState().titleByChatId['chat-1']).toBeUndefined();
  });

  it('removes the chatId from deletedChatIds', () => {
    useChatSyncStore.getState().markDeleted('chat-1');
    useChatSyncStore.getState().clearChat('chat-1');
    expect(useChatSyncStore.getState().deletedChatIds.has('chat-1')).toBe(false);
  });

  it('bumps the version', () => {
    useChatSyncStore.getState().clearChat('chat-1');
    expect(useChatSyncStore.getState().version).toBe(1);
  });

  it('leaves unrelated titles and deletions intact', () => {
    useChatSyncStore.getState().setTitle('chat-1', 'Keep');
    useChatSyncStore.getState().markDeleted('chat-2');
    useChatSyncStore.getState().clearChat('chat-2');
    expect(useChatSyncStore.getState().titleByChatId['chat-1']).toBe('Keep');
    expect(useChatSyncStore.getState().deletedChatIds.has('chat-2')).toBe(false);
  });

  it('is a no-op for a chatId that was never added', () => {
    const before = useChatSyncStore.getState().version;
    useChatSyncStore.getState().clearChat('nonexistent');
    // Version still bumps (idempotent write), but no throws and state is stable
    expect(useChatSyncStore.getState().titleByChatId).toEqual({});
    expect(useChatSyncStore.getState().deletedChatIds.size).toBe(0);
    expect(useChatSyncStore.getState().version).toBe(before + 1);
  });
});
