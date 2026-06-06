import { beforeEach, describe, expect, it } from 'vitest';

import type { VisualizationApiResponse } from '../../src/api/session-api';
import { useTabContentStore } from '../../src/stores/useTabContentStore';

describe('useTabContentStore markdown preview persistence', () => {
  beforeEach(() => {
    useTabContentStore.setState({ contentByChatId: {} });
  });

  it('stores markdown preview per chat session and step uuid', () => {
    const store = useTabContentStore.getState();

    const chat1Step1 = {
      visualization_id: 'v-1',
      visualization_type: 'markdown',
      data: { markdown: '# Chat1 Step1' },
      raw_output: {},
      created_at: new Date().toISOString(),
    } as VisualizationApiResponse;

    const chat2Step1 = {
      visualization_id: 'v-2',
      visualization_type: 'markdown',
      data: { markdown: '# Chat2 Step1' },
      raw_output: {},
      created_at: new Date().toISOString(),
    } as VisualizationApiResponse;

    store.setMarkdownPreviewForStep('chat-1', 'step-uuid-1', chat1Step1);
    store.setMarkdownPreviewForStep('chat-2', 'step-uuid-1', chat2Step1);

    expect(store.getMarkdownPreviewForStep('chat-1', 'step-uuid-1')).toEqual(chat1Step1);
    expect(store.getMarkdownPreviewForStep('chat-2', 'step-uuid-1')).toEqual(chat2Step1);
  });

  it('tracks no-preview flags per chat session and step uuid', () => {
    const store = useTabContentStore.getState();

    store.setNoMarkdownPreviewForStep('chat-1', 'step-uuid-1', true);
    store.setNoMarkdownPreviewForStep('chat-2', 'step-uuid-1', false);

    expect(store.getNoMarkdownPreviewForStep('chat-1', 'step-uuid-1')).toBe(true);
    expect(store.getNoMarkdownPreviewForStep('chat-2', 'step-uuid-1')).toBe(false);
  });

  it('clears markdown preview state when tab content is removed', () => {
    const store = useTabContentStore.getState();

    const preview = {
      visualization_id: 'v-3',
      visualization_type: 'markdown',
      data: { markdown: '# Cached' },
      raw_output: {},
      created_at: new Date().toISOString(),
    } as VisualizationApiResponse;

    store.setMarkdownPreviewForStep('chat-1', 'step-uuid-1', preview);
    store.setNoMarkdownPreviewForStep('chat-1', 'step-uuid-2', true);

    expect(store.getMarkdownPreviewForStep('chat-1', 'step-uuid-1')).toEqual(preview);
    expect(store.getNoMarkdownPreviewForStep('chat-1', 'step-uuid-2')).toBe(true);

    store.removeTabContent('chat-1');

    expect(store.getMarkdownPreviewForStep('chat-1', 'step-uuid-1')).toBeNull();
    expect(store.getNoMarkdownPreviewForStep('chat-1', 'step-uuid-2')).toBe(false);
  });
});
