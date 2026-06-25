import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import "../styles/globals.css";
import { getTheme } from "./registry";
import type { ThemeContextValue, ThemeId, ThemeMode } from "./types";

export type {
  ThemeConfig,
  ThemeContextValue,
  ThemeId,
  ThemeMode,
  TenantId,
} from "./types";
export { getTheme, themes } from "./registry";

/**
 * ThemeProvider — Simplified for Untitled UI Foundation
 *
 * Sets HTML attributes that drive the CSS cascade:
 *  - data-theme="{id}" → activates brand palette (reinvention, accenture, etc.)
 *  - data-mode="light|dark" → semantic token remapping
 *  - .dark-mode class → Untitled UI convention
 *  - .dark class → legacy compatibility
 *
 * NO CSS variable injection. The cascade in globals.css handles everything.
 * globals.css is auto-imported here. Consumers must run a Tailwind v4 pipeline —
 * construct-ui does this via @tailwindcss/vite. Built-dist consumers use
 * '@riai/canvas-ui/dist/styles.css' (pre-compiled, no pipeline needed).
 */

const THEME_STORAGE_KEY = "app-theme";
const MODE_STORAGE_KEY = "app-mode";

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

interface ThemeProviderProps {
  children: ReactNode;
  initialTheme?: ThemeId;
  initialMode?: ThemeMode;
  /** @deprecated Use `initialMode` instead */
  defaultMode?: ThemeMode;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  initialTheme = "reinvention",
  initialMode,
  defaultMode,
}) => {
  const startMode: ThemeMode = initialMode ?? defaultMode ?? "light";

  const [themeId, setThemeId] = useState<ThemeId>(() => {
    if (typeof window !== "undefined") {
      return (
        (localStorage.getItem(THEME_STORAGE_KEY) as ThemeId) || initialTheme
      );
    }
    return initialTheme;
  });

  const [mode, setMode] = useState<ThemeMode>(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem(MODE_STORAGE_KEY);
      return stored === "light" || stored === "dark" ? stored : startMode;
    }
    return startMode;
  });

  // Apply theme and mode to <html> element
  useEffect(() => {
    if (typeof document === "undefined") return;

    const root = document.documentElement;

    // Set data attributes that CSS selectors match against
    root.setAttribute("data-theme", themeId);
    root.setAttribute("data-mode", mode);

    // Toggle dark mode classes
    // .dark-mode = Untitled UI convention (used in semantic-dark.css)
    // .dark = legacy compatibility (for existing components)
    root.classList.toggle("dark-mode", mode === "dark");
    root.classList.toggle("dark", mode === "dark");
    root.classList.toggle("light", mode === "light");

    // Persist to localStorage
    localStorage.setItem(THEME_STORAGE_KEY, themeId);
    localStorage.setItem(MODE_STORAGE_KEY, mode);
  }, [themeId, mode]);

  const handleSetTheme = useCallback((newThemeId: ThemeId) => {
    setThemeId(newThemeId);
  }, []);

  const handleSetMode = useCallback((newMode: ThemeMode) => {
    setMode(newMode);
  }, []);

  const toggleMode = useCallback(() => {
    setMode((prev) => (prev === "light" ? "dark" : "light"));
  }, []);

  const contextValue: ThemeContextValue = {
    theme: getTheme(themeId),
    mode,
    setTheme: handleSetTheme,
    setMode: handleSetMode,
    toggleMode,
  };

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
};

/**
 * Hook to access theme context.
 *
 * ```tsx
 * const { theme, mode, setTheme, setMode, toggleMode } = useTheme();
 * ```
 */
export const useTheme = (): ThemeContextValue => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};
