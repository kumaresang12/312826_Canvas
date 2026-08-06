import { describe, expect, it } from 'vitest';

import { getHeaderWorkspaceTranslations } from './headerTranslations';

describe('getHeaderWorkspaceTranslations', () => {
  it('normalizes regional language codes', () => {
    expect(getHeaderWorkspaceTranslations('fr-FR').selectWorkspace).toBe(
      'Sélectionner un espace de travail',
    );
  });

  it('falls back to English for unsupported languages', () => {
    expect(getHeaderWorkspaceTranslations('xx').selectWorkspace).toBe(
      'Select workspace',
    );
  });
});
