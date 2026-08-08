import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_LANGUAGES,
  ACCOUNT_PERSONAS,
  DEFAULT_ACCOUNT_LANGUAGE,
  DEFAULT_ACCOUNT_PERSONA,
} from './accountMenuOptions';

describe('accountMenuOptions', () => {
  it('defaults persona to Service Engineer', () => {
    expect(DEFAULT_ACCOUNT_PERSONA).toBe('service-engineer');
    expect(ACCOUNT_PERSONAS.map((p) => p.label)).toEqual([
      'Service Engineer',
      'Manager',
      'Admin',
    ]);
  });

  it('defaults language to English (United States) and lists Figma locales', () => {
    expect(DEFAULT_ACCOUNT_LANGUAGE).toBe('en-US');
    expect(ACCOUNT_LANGUAGES[0]?.label).toBe('English (United States)');
    expect(ACCOUNT_LANGUAGES.length).toBeGreaterThanOrEqual(9);
  });
});
