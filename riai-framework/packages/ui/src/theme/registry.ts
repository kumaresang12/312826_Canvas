/**
 * Theme Registry
 *
 * Simple map of theme ID → theme metadata.
 * Replaces the old themes.ts with its ColorPalette objects.
 *
 * Brand colors live in CSS now (src/styles/themes/{id}/light.css).
 * Adding a new client theme:
 *  1. Create src/styles/themes/{id}/light.css + dark.css
 *  2. Add @import to src/styles/globals.css
 *  3. Add entry here
 *  4. Done — no TypeScript color objects needed
 */

import type { ThemeConfig, ThemeId } from './types';

export const themes: Record<string, ThemeConfig> = {
  reinvention: {
    id: 'reinvention',
    name: 'Reinvention AI',
    defaultMode: 'light',
  },
  accenture: {
    id: 'accenture',
    name: 'Accenture',
    defaultMode: 'light',
  },
  // Add new clients here. See src/styles/themes/_template/README.md
};

/**
 * Get theme config by ID. Falls back to 'reinvention' if not found.
 */
export function getTheme(id: ThemeId): ThemeConfig {
  return themes[id] ?? themes['reinvention'];
}

/** @deprecated Use `getTheme()` instead */
export function getThemeByTenant(id: ThemeId): ThemeConfig {
  return getTheme(id);
}
