import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const updatePreferredLanguage = vi.hoisted(() => vi.fn());
const activateLocale = vi.hoisted(() => vi.fn());

vi.mock('../api/users', () => ({
  updateCurrentUserPreferredLanguage: updatePreferredLanguage,
}));
vi.mock('../api/localisation', () => ({
  activateLocalisationLocale: activateLocale,
}));

import { LocalePreferenceBridge } from './LocalePreferenceBridge';

describe('LocalePreferenceBridge', () => {
  beforeEach(() => {
    updatePreferredLanguage.mockReset().mockResolvedValue(undefined);
    activateLocale.mockReset().mockResolvedValue('de');
  });

  it('loads and persists a locale selected from the language dropdown', async () => {
    render(<LocalePreferenceBridge />);

    act(() => {
      window.dispatchEvent(
        new CustomEvent('canvas-locale-selected', {
          detail: { locale: 'de' },
        }),
      );
    });

    expect(activateLocale).toHaveBeenCalledWith('de');
    await waitFor(() => {
      expect(updatePreferredLanguage).toHaveBeenCalledWith('de');
    });
  });
});
