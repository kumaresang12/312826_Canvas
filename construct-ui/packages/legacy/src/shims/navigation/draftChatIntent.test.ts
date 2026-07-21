import { describe, expect, it, beforeEach } from 'vitest';
import {
  clearDraftChatIntent,
  isDraftChatIntentActive,
  markDraftChatIntent,
} from './draftChatIntent';

describe('draftChatIntent', () => {
  beforeEach(() => {
    clearDraftChatIntent();
  });

  it('marks and clears draft intent', () => {
    expect(isDraftChatIntentActive()).toBe(false);
    markDraftChatIntent();
    expect(isDraftChatIntentActive()).toBe(true);
    clearDraftChatIntent();
    expect(isDraftChatIntentActive()).toBe(false);
  });
});
