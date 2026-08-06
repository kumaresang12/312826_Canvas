import { describe, it, expect, vi } from 'vitest';
import {
  transformLocaleResponse,
  buildLanguageOptions,
  installLanguageResources,
  type LocalisationManifest,
} from './localisation';

describe('transformLocaleResponse', () => {
  it('converts flat dot-notation keys into a nested namespace map', () => {
    const raw = {
      'construct.common.footer.copyright': '© 2026 Accenture',
      'construct.common.actions.cancel': 'Cancel',
      'construct.dashboard.header.title': 'All dashboards',
    };

    expect(transformLocaleResponse(raw)).toEqual({
      common: {
        footer: { copyright: '© 2026 Accenture' },
        actions: { cancel: 'Cancel' },
      },
      dashboard: {
        header: { title: 'All dashboards' },
      },
    });
  });

  it('groups keys by their first segment as namespace', () => {
    const raw = {
      'canvas-ui.sidebar.expandSidebar': 'Expand',
      'canvas-shell.recentChats.title': 'Recent chats',
    };

    const result = transformLocaleResponse(raw);
    expect(Object.keys(result)).toEqual(['canvas-ui', 'canvas-shell']);
    expect(result['canvas-ui']).toEqual({ sidebar: { expandSidebar: 'Expand' } });
    expect(result['canvas-shell']).toEqual({ recentChats: { title: 'Recent chats' } });
  });

  it('converts numeric path segments into arrays', () => {
    const raw = {
      'construct.pages.home.features.0.text': 'Design an ',
      'construct.pages.home.features.0.highlight': 'enterprise programme',
      'construct.pages.home.features.1.text': 'Surface ',
      'construct.pages.home.features.1.highlight': 'growth opportunities',
    };

    expect(transformLocaleResponse(raw)).toEqual({
      pages: {
        home: {
          features: [
            { text: 'Design an ', highlight: 'enterprise programme' },
            { text: 'Surface ', highlight: 'growth opportunities' },
          ],
        },
      },
    });
  });

  it('skips keys with no dot separator', () => {
    const raw = { topLevelKey: 'value', 'ns.nested': 'ok' };
    const result = transformLocaleResponse(raw);
    expect(result).toEqual({ ns: { nested: 'ok' } });
  });

  it('handles single-level nesting under namespace', () => {
    const raw = { 'construct.title': 'Hello' };
    expect(transformLocaleResponse(raw)).toEqual({ construct: { title: 'Hello' } });
  });

  it('decodes escaped dots that are part of a translation key', () => {
    const raw = {
      'construct-ui.chat.agent_activity%2Econtext_gathering': 'Gathering context',
    };

    expect(transformLocaleResponse(raw)).toEqual({
      chat: {
        'agent_activity.context_gathering': 'Gathering context',
      },
    });
  });

  it('maps product sidebar translations into framework sidebar namespaces', () => {
    const raw = {
      'construct-ui.sidebar.sections.recentChats': 'Discussions récentes',
      'construct-ui.sidebar.sections.projects': 'Projets',
      'construct-ui.sidebar.sections.archive': 'Archives',
      'construct-ui.sidebar.actions.startNewChat': 'Démarrer une discussion',
      'construct-ui.sidebar.actions.expand': 'Développer',
    };

    expect(transformLocaleResponse(raw)).toEqual({
      sidebar: {
        sections: {
          recentChats: 'Discussions récentes',
          projects: 'Projets',
          archive: 'Archives',
        },
        actions: {
          startNewChat: 'Démarrer une discussion',
          expand: 'Développer',
        },
      },
      'canvas-shell': {
        recentChats: {
          title: 'Discussions récentes',
          startNewChat: 'Démarrer une discussion',
        },
        projects: { title: 'Projets' },
        archived: { title: 'Archives' },
      },
      'canvas-ui': {
        sidebar: { expandSidebar: 'Développer' },
      },
    });
  });

  it('returns an empty object for empty input', () => {
    expect(transformLocaleResponse({})).toEqual({});
  });
});

describe('buildLanguageOptions', () => {
  const manifest: LocalisationManifest = {
    current_version: 'v1',
    published_at: '2026-01-01T00:00:00Z',
    default_locale: 'en',
    locales: [
      { code: 'en', label: 'English', is_active: true, is_default: true, url: 'https://minio/en.json' },
      { code: 'fr', label: 'French', is_active: true, is_default: false, url: 'https://minio/fr.json' },
      { code: 'de', label: 'German', is_active: true, is_default: false, url: 'https://minio/de.json' },
      { code: 'pt', label: 'Portuguese', is_active: true, is_default: false, url: null },
      { code: 'ja', label: 'Japanese', is_active: false, is_default: false, url: 'https://minio/ja.json' },
    ],
  };

  it('gives the default locale a loader source when it has a url (API overrides bundled translations)', () => {
    const options = buildLanguageOptions(manifest);
    const en = options.find((o) => o.code === 'en');
    expect(en?.source?.type).toBe('loader');
  });

  it('gives the default locale a bundled source when url is null (no API translation published)', () => {
    const noUrlManifest: LocalisationManifest = {
      ...manifest,
      locales: [{ code: 'en', label: 'English', is_active: true, is_default: true, url: null }],
    };
    const options = buildLanguageOptions(noUrlManifest);
    const en = options.find((o) => o.code === 'en');
    expect(en?.source).toEqual({ type: 'bundled' });
  });

  it('gives active non-default locales with a url a loader source', () => {
    const options = buildLanguageOptions(manifest);
    const fr = options.find((o) => o.code === 'fr');
    expect(fr?.source?.type).toBe('loader');
  });

  it('excludes locales with url: null (not yet published)', () => {
    const options = buildLanguageOptions(manifest);
    expect(options.find((o) => o.code === 'pt')).toBeUndefined();
  });

  it('excludes inactive locales', () => {
    const options = buildLanguageOptions(manifest);
    expect(options.find((o) => o.code === 'ja')).toBeUndefined();
  });

  it('preserves label from the manifest', () => {
    const options = buildLanguageOptions(manifest);
    const de = options.find((o) => o.code === 'de');
    expect(de?.label).toBe('German');
  });

  it('loader source provides a load function for both default and non-default locales', () => {
    const options = buildLanguageOptions(manifest);
    const en = options.find((o) => o.code === 'en');
    const fr = options.find((o) => o.code === 'fr');
    expect(typeof (en?.source as { load?: unknown })?.load).toBe('function');
    expect(typeof (fr?.source as { load?: unknown })?.load).toBe('function');
  });
});

describe('installLanguageResources', () => {
  it('installs and activates bundles in shell and legacy i18n instances', async () => {
    const shellTarget = {
      options: { keySeparator: '.' },
      addResourceBundle: vi.fn(),
      changeLanguage: vi.fn().mockResolvedValue(undefined),
    };
    const legacyTarget = {
      options: { keySeparator: '?.' },
      addResourceBundle: vi.fn(),
      changeLanguage: vi.fn().mockResolvedValue(undefined),
    };
    const targets = [shellTarget, legacyTarget];
    const bundles = {
      pages: { home: { heroTitle: 'Reinvent' } },
      common: { actions: { cancel: 'Cancel' } },
    };

    await installLanguageResources(targets, 'en', bundles);

    expect(shellTarget.addResourceBundle).toHaveBeenCalledWith(
      'en',
      'pages',
      {
        home: { heroTitle: 'Reinvent' },
        'home?': { heroTitle: 'Reinvent' },
      },
      true,
      true,
    );
    expect(legacyTarget.addResourceBundle).toHaveBeenCalledWith(
      'en',
      'pages',
      bundles.pages,
      true,
      true,
    );
    for (const target of targets) {
      expect(target.changeLanguage).toHaveBeenCalledWith('en');
    }
  });

  it('adds shell aliases for playground keys that use the legacy question separator', async () => {
    const shellTarget = {
      options: { keySeparator: '.' },
      addResourceBundle: vi.fn(),
      changeLanguage: vi.fn().mockResolvedValue(undefined),
    };

    await installLanguageResources([shellTarget], 'en', {
      tooltips: {
        journey: {
          journeyTab: 'Journey',
        },
      },
    });

    expect(shellTarget.addResourceBundle).toHaveBeenCalledWith(
      'en',
      'tooltips',
      {
        journey: { journeyTab: 'Journey' },
        'journey?': { journeyTab: 'Journey' },
      },
      true,
      true,
    );
  });

  it('adds a nested shell alias for translation keys containing an escaped dot', async () => {
    const shellTarget = {
      options: { keySeparator: '.' },
      addResourceBundle: vi.fn(),
      changeLanguage: vi.fn().mockResolvedValue(undefined),
    };

    await installLanguageResources([shellTarget], 'en', {
      chat: {
        'agent_activity.context_gathering': 'Gathering context',
      },
    });

    expect(shellTarget.addResourceBundle).toHaveBeenCalledWith(
      'en',
      'chat',
      {
        'agent_activity.context_gathering': 'Gathering context',
        agent_activity: {
          context_gathering: 'Gathering context',
        },
      },
      true,
      true,
    );
  });
});
