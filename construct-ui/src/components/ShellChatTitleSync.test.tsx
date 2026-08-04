/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { ShellChatTitleSync } from './ShellChatTitleSync';
import { useChatSyncStore } from '../shared/stores/chatSyncStore';
import { useEntitySyncStore } from '@/stores/useEntitySyncStore';
import { useConversationTitleByChatStore } from '@/stores/conversationTitleByChatStore';

const CHAT = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

beforeEach(() => {
  useChatSyncStore.setState({ titleByChatId: {}, deletedChatIds: new Set(), version: 0 });
  useEntitySyncStore.setState({
    projectSyncVersion: 0,
    chatSyncVersion: 0,
    lastProjectUpdate: null,
    lastChatUpdate: null,
  });
  useConversationTitleByChatStore.setState({ titleByChatId: {} });
});

describe('ShellChatTitleSync', () => {
  it('copies conversation-title-detected into chatSyncStore', () => {
    render(<ShellChatTitleSync />);

    act(() => {
      window.dispatchEvent(
        new CustomEvent('conversation-title-detected', {
          detail: { chatSessionId: CHAT, title: 'Angular React Migration' },
        }),
      );
    });

    expect(useChatSyncStore.getState().titleByChatId[CHAT]).toBe('Angular React Migration');
  });

  it('copies entity sync renamed updates into chatSyncStore', () => {
    render(<ShellChatTitleSync />);

    act(() => {
      useEntitySyncStore.getState().markChatUpdated({
        chatId: CHAT,
        title: 'Renamed from stream',
        kind: 'renamed',
      });
    });

    expect(useChatSyncStore.getState().titleByChatId[CHAT]).toBe('Renamed from stream');
  });

  it('hydrates from conversationTitleByChatStore on mount', () => {
    useConversationTitleByChatStore.setState({
      titleByChatId: { [CHAT]: 'Persisted title' },
    });

    render(<ShellChatTitleSync />);

    expect(useChatSyncStore.getState().titleByChatId[CHAT]).toBe('Persisted title');
  });
});
