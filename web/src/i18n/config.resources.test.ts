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
import {
  catalogToResources,
  CONSTRUCT_UI_MODULE,
  LOCALE_TRANSLATION_FIELDS,
  type LocaleCatalog,
} from './catalog';
import { I18N_NAMESPACES } from './namespaces';

const catalogs = {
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

const resources = Object.fromEntries(
  Object.entries(catalogs).map(([locale, catalog]) => [
    locale,
    catalogToResources(
      catalog as LocaleCatalog,
      LOCALE_TRANSLATION_FIELDS[
        locale as keyof typeof LOCALE_TRANSLATION_FIELDS
      ],
    ),
  ]),
) as Record<keyof typeof catalogs, Record<string, unknown>>;

function getResourceValue(
  resource: Record<string, unknown>,
  path: readonly string[],
): unknown {
  let cursor: unknown = resource;
  for (const segment of path) {
    if (!cursor || typeof cursor !== 'object') return undefined;
    cursor = (cursor as Record<string, unknown>)[segment];
  }
  return cursor;
}

const agentActivityKeys = [
  'agent_activity.context_gathering',
  'agent_activity.context_gathered',
  'agent_activity.plan_ready',
  'agent_activity.approved',
  'agent_activity.executing',
  'agent_activity.executed',
  'agent_activity.complete',
] as const;

const journeyHierarchyKeys = [
  'subPhase',
  'subPhases',
  'activity',
  'activities',
  'subActivity',
  'subActivities',
  'agent',
  'agents',
  'inProgress',
  'completed',
  'yetToStart',
  'expandAll',
  'collapseAll',
] as const;

const journeyTabKeys = ['journeyTab', 'deliverablesTab'] as const;

const dependencyViewKeys = [
  'viewOptions',
  'dependencyView',
  'sectionMode',
  'flowMode',
] as const;

const journeyRunTooltipKeys = [
  'pauseExecution',
  'pausePending',
  'resumeExecution',
  'resumePending',
  'runNotAvailableReadOnlyShared',
  'openJourneyToEnableRun',
  'approvePlanToEnableRun',
  'runAvailableAfterPlanning',
  'runUnavailableCurrentState',
  'deliverablesAvailableAfterExecution',
  'journeyDisabledInCollab',
  'pauseButton',
  'resumeButton',
  'runs',
  'reruns',
] as const;

describe('i18n locale resources', () => {
  it('uses the Construct UI catalog schema for every language file', () => {
    for (const [locale, catalog] of Object.entries(catalogs)) {
      const translationField =
        LOCALE_TRANSLATION_FIELDS[
          locale as keyof typeof LOCALE_TRANSLATION_FIELDS
        ];
      expect(catalog.module).toBe(CONSTRUCT_UI_MODULE);
      expect(catalog.module_name).toBe('Construct UI');
      expect(catalog.description.trim()).not.toBe('');
      expect(catalog.keys.length).toBeGreaterThan(0);

      for (const entry of catalog.keys) {
        expect(entry.key).toMatch(/^construct-ui\./);
        expect(entry.key.length, `${locale} key exceeds 60 characters`).toBeLessThanOrEqual(
          60,
        );
        if ('original_key' in entry) {
          expect(entry.original_key).toMatch(/^construct-ui\./);
        }
        expect(entry.feature.trim()).not.toBe('');
        expect(entry.feature_name.trim()).not.toBe('');
        expect(entry.description.trim()).not.toBe('');
        expect(
          (entry as Record<string, unknown>)[translationField],
          `${locale} missing ${translationField} for ${entry.key}`,
        ).toBeTypeOf('string');
      }
    }
  });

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
    expect(Object.keys(getResourceValue(resources.en, ['common']) as object).length).toBeGreaterThan(0);
    expect(Object.keys(getResourceValue(resources.en, ['chat']) as object).length).toBeGreaterThan(0);
  });

  it('provides translated agent activity messages for every locale', () => {
    for (const [locale, resource] of Object.entries(resources)) {
      for (const key of agentActivityKeys) {
        const value = getResourceValue(resource, ['chat', key]);
        expect(value, `${locale} missing chat message ${key}`).toBeTypeOf('string');
        expect(String(value).trim()).not.toBe('');
      }
    }
  });

  it('provides playground hierarchy labels for every locale', () => {
    for (const [locale, resource] of Object.entries(resources)) {
      for (const key of journeyHierarchyKeys) {
        const value = getResourceValue(resource, ['journey', 'hierarchy', key]);
        expect(value, `${locale} missing journey hierarchy label ${key}`).toBeTypeOf(
          'string',
        );
        expect(String(value).trim()).not.toBe('');
      }
    }
  });

  it('provides journey tab labels for every locale', () => {
    for (const [locale, resource] of Object.entries(resources)) {
      for (const key of journeyTabKeys) {
        const value = getResourceValue(resource, ['tooltips', 'journey', key]);
        expect(value, `${locale} missing journey tab label ${key}`).toBeTypeOf(
          'string',
        );
        expect(String(value).trim()).not.toBe('');
      }
    }
  });

  it('provides dependency-view labels for every locale', () => {
    for (const [locale, resource] of Object.entries(resources)) {
      for (const key of dependencyViewKeys) {
        const value = getResourceValue(resource, ['tooltips', 'journey', key]);
        expect(value, `${locale} missing dependency-view label ${key}`).toBeTypeOf(
          'string',
        );
        expect(String(value).trim()).not.toBe('');
      }
    }
  });

  it('provides Run and Deliverables tooltips for every locale', () => {
    for (const [locale, resource] of Object.entries(resources)) {
      for (const key of journeyRunTooltipKeys) {
        const value = getResourceValue(resource, ['tooltips', 'journey', key]);
        expect(value, `${locale} missing Run/Deliverables tooltip ${key}`).toBeTypeOf(
          'string',
        );
        expect(String(value).trim()).not.toBe('');
      }
    }
  });

  it('provides dynamic phase and sub-phase labels for every locale', () => {
    for (const [locale, resource] of Object.entries(resources)) {
      expect(
        getResourceValue(resource, ['journey', 'phase', 'label']),
        `${locale} missing dynamic phase label`,
      ).toContain('{{num}}');
      expect(
        getResourceValue(resource, ['journey', 'subPhase', 'label']),
        `${locale} missing dynamic sub-phase label`,
      ).toContain('{{num}}');
    }
  });

  it('provides Show more and Show less labels for every locale', () => {
    for (const [locale, resource] of Object.entries(resources)) {
      expect(
        getResourceValue(resource, ['journey', 'actions', 'showMore']),
        `${locale} missing Show more label`,
      ).toBeTypeOf('string');
      expect(
        getResourceValue(resource, ['journey', 'actions', 'showLess']),
        `${locale} missing Show less label`,
      ).toBeTypeOf('string');
    }
  });
});
