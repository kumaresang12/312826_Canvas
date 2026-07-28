import { describe, expect, it } from 'vitest';

import ar from './locales/ar/ar.json';
import cs from './locales/cs/cs.json';
import de from './locales/de/de.json';
import en from './locales/en/en.json';
import es from './locales/es/es.json';
import fr from './locales/fr/fr.json';
import hu from './locales/hu/hu.json';
import itLocale from './locales/it/it.json';
import ja from './locales/ja/ja.json';
import ko from './locales/ko/ko.json';
import pt from './locales/pt/pt.json';
import zh from './locales/zh/zh.json';
import { I18N_NAMESPACES } from './namespaces';

const resources = {
  en,
  fr,
  es,
  de,
  it: itLocale,
  ar,
  ja,
  ko,
  pt,
  cs,
  hu,
  zh,
} as const;

describe('i18n locale resources', () => {
  it('exports every expected namespace for each language file', () => {
    for (const [locale, resource] of Object.entries(resources)) {
      for (const ns of I18N_NAMESPACES) {
        expect(resource, `${locale} missing namespace ${ns}`).toHaveProperty(ns);
        expect(typeof (resource as Record<string, unknown>)[ns]).toBe('object');
        expect((resource as Record<string, unknown>)[ns]).not.toBeNull();
      }
    }
  });

  it('keeps English common and chat namespaces non-empty', () => {
    expect(Object.keys(en.common).length).toBeGreaterThan(0);
    expect(Object.keys(en.chat).length).toBeGreaterThan(0);
  });
});
