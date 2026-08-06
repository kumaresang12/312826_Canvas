import { describe, expect, it, vi } from 'vitest';

import { requestLocaleChange, subscribeToLocaleChanges } from './localeEvents';

describe('locale events', () => {
  it('notifies subscribers when a detected locale is confirmed', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToLocaleChanges(listener);

    requestLocaleChange('fr');

    expect(listener).toHaveBeenCalledWith('fr');
    unsubscribe();
  });
});
