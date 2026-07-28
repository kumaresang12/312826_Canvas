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

const agentActivityKeys = [
  'agent_activity.context_gathering',
  'agent_activity.context_gathered',
  'agent_activity.plan_ready',
  'agent_activity.approved',
  'agent_activity.executing',
  'agent_activity.executed',
  'agent_activity.complete',
] as const;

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

  it('provides translated agent activity messages for every locale', () => {
    for (const [locale, resource] of Object.entries(resources)) {
      for (const key of agentActivityKeys) {
        const value = (resource.chat as Record<string, unknown>)[key];
        expect(value, `${locale} missing chat message ${key}`).toBeTypeOf('string');
        expect(String(value).trim()).not.toBe('');
      }
    }
  });
});
