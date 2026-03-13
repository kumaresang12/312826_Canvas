import { beforeEach, describe, expect, it } from 'vitest';

import { useTabUiStore } from '../../src/stores/useTabUiStore';

describe('useTabUiStore chat input drafts', () => {
  beforeEach(() => {
    useTabUiStore.setState({ uiByChatId: {} });
  });

  it('stores and retrieves chat draft text per chat session', () => {
    const store = useTabUiStore.getState();

    store.setChatInputDraft('chat-1', 'draft for chat 1');
    store.setChatInputDraft('chat-2', 'draft for chat 2');

    expect(store.getChatInputDraft('chat-1')).toBe('draft for chat 1');
    expect(store.getChatInputDraft('chat-2')).toBe('draft for chat 2');
  });

  it('returns empty draft when chat has no stored draft', () => {
    const store = useTabUiStore.getState();

    expect(store.getChatInputDraft('missing-chat')).toBe('');
  });

  it('clears chat draft when tab UI is removed', () => {
    const store = useTabUiStore.getState();

    store.setChatInputDraft('chat-1', 'will be removed');
    expect(store.getChatInputDraft('chat-1')).toBe('will be removed');

    store.removeTabUi('chat-1');

    expect(store.getChatInputDraft('chat-1')).toBe('');
  });

  it('stores preview panel open state per chat session', () => {
    const store = useTabUiStore.getState();

    store.setPreviewPanelOpen('chat-1', true);
    store.setPreviewPanelOpen('chat-2', false);

    expect(store.getPreviewPanelOpen('chat-1')).toBe(true);
    expect(store.getPreviewPanelOpen('chat-2')).toBe(false);
  });

  it('returns closed preview panel by default for unknown chat', () => {
    const store = useTabUiStore.getState();

    expect(store.getPreviewPanelOpen('missing-chat')).toBe(false);
  });

  it('clears preview panel state when tab UI is removed', () => {
    const store = useTabUiStore.getState();

    store.setPreviewPanelOpen('chat-1', true);
    expect(store.getPreviewPanelOpen('chat-1')).toBe(true);

    store.removeTabUi('chat-1');

    expect(store.getPreviewPanelOpen('chat-1')).toBe(false);
  });
});
