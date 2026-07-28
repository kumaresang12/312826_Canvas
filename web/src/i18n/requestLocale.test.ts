import { afterEach, describe, expect, it, vi } from 'vitest';

import { LOCALE_STORAGE_KEY } from './types';
import { applyLocaleHeaders, getRequestLocale } from './requestLocale';

describe('requestLocale', () => {
  afterEach(() => {
    localStorage.removeItem(LOCALE_STORAGE_KEY);
    vi.restoreAllMocks();
  });

  it('reads the header language picker value from localStorage', () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'zh');
    expect(getRequestLocale()).toBe('zh');
  });

  it('falls back to en for unsupported stored values', () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'xx-YY');
    expect(getRequestLocale()).toBe('en');
  });

  it('sets Accept-Language and x-locale from the selected app locale', () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'ja');
    const headers = new Headers({ Accept: 'application/json' });
    applyLocaleHeaders(headers);

    expect(headers.get('Accept-Language')).toBe('ja');
    expect(headers.get('x-locale')).toBe('ja');
    expect(headers.get('Accept')).toBe('application/json');
  });

  it('overrides a browser-style Accept-Language already present', () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'de');
    const headers = new Headers({
      'Accept-Language': 'en-US,en;q=0.9',
    });
    applyLocaleHeaders(headers);

    expect(headers.get('Accept-Language')).toBe('de');
  });
});
