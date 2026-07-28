/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  clearDraftChatIntent,
  getDraftMountEpoch,
  isDraftChatIntentActive,
  markDraftChatIntent,
  subscribeDraftMountEpoch,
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

  it('bumps mount epoch on each mark so JourneyPage can remount', () => {
    const before = getDraftMountEpoch();
    markDraftChatIntent();
    expect(getDraftMountEpoch()).toBe(before + 1);
    markDraftChatIntent();
    expect(getDraftMountEpoch()).toBe(before + 2);
  });

  it('notifies subscribers when epoch bumps', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeDraftMountEpoch(listener);
    markDraftChatIntent();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    markDraftChatIntent();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
