import { describe, it, expect, beforeEach } from 'vitest';
import { useLanguageStore } from './languageStore';
import type { LanguageOption } from '../../api/localisation';

const EN: LanguageOption = { code: 'en', label: 'English', source: { type: 'bundled' } };
const FR: LanguageOption = {
  code: 'fr',
  label: 'Français',
  source: { type: 'loader', load: async () => ({}) },
};

describe('languageStore', () => {
  beforeEach(() => {
    useLanguageStore.setState({ options: [] });
  });

  it('starts with an empty options array', () => {
    expect(useLanguageStore.getState().options).toEqual([]);
  });

  it('setOptions replaces the full list', () => {
    useLanguageStore.getState().setOptions([EN, FR]);
    expect(useLanguageStore.getState().options).toHaveLength(2);
    expect(useLanguageStore.getState().options[0].code).toBe('en');
    expect(useLanguageStore.getState().options[1].code).toBe('fr');
  });

  it('setOptions with empty array clears the list', () => {
    useLanguageStore.getState().setOptions([EN, FR]);
    useLanguageStore.getState().setOptions([]);
    expect(useLanguageStore.getState().options).toEqual([]);
  });

  it('preserves the source shape on each option', () => {
    useLanguageStore.getState().setOptions([EN, FR]);
    const [en, fr] = useLanguageStore.getState().options;
    expect(en.source?.type).toBe('bundled');
    expect(fr.source?.type).toBe('loader');
  });
});
