/**
 * Theme System Type Definitions
 *
 * Simplified for the Untitled UI foundation. The CSS cascade handles
 * all token resolution — TypeScript just manages theme IDs and modes.
 *
 * Color palettes, typography, spacing, etc. live in CSS files now.
 * No more ColorPalette objects or CSS variable injection from JS.
 */

export type ThemeId = 'reinvention' | 'accenture' | string;
export type ThemeMode = 'light' | 'dark';

/**
 * Theme configuration — just metadata.
 * The actual brand colors live in src/styles/themes/{id}/light.css
 */
export interface ThemeConfig {
  id: ThemeId;
  name: string;
  defaultMode: ThemeMode;
}

/**
 * React context value — what useTheme() returns
 */
export interface ThemeContextValue {
  theme: ThemeConfig;
  mode: ThemeMode;
  setTheme: (id: ThemeId) => void;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
}

/** @deprecated Legacy alias for ThemeId — use ThemeId instead */
export type TenantId = ThemeId;
