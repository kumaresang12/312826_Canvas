import React from 'react';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const updatePreferredLanguage = vi.hoisted(() => vi.fn());

vi.mock('../api/users', () => ({
  updateCurrentUserPreferredLanguage: updatePreferredLanguage,
}));

import { LocalePreferenceBridge } from './LocalePreferenceBridge';

describe('LocalePreferenceBridge', () => {
  beforeEach(() => {
    updatePreferredLanguage.mockReset().mockResolvedValue(undefined);
  });

  it('persists a locale selected from the language dropdown', () => {
    render(<LocalePreferenceBridge />);

    act(() => {
      window.dispatchEvent(
        new CustomEvent('canvas-locale-selected', {
          detail: { locale: 'de' },
        }),
      );
    });

    expect(updatePreferredLanguage).toHaveBeenCalledWith('de');
  });
});
