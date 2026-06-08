import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import '../styles.css';

export type ThemeMode = 'light' | 'dark';

interface ThemeContextValue {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = 'riai-theme-mode';

/**
 * Theme provider using CSS custom properties on data-theme attribute.
 * CSS vars (--riai-*) are defined in @riai/shell's index.css.
 */
export const ThemeProvider: React.FC<{
  defaultMode?: ThemeMode;
  children: ReactNode;
}> = ({ defaultMode = 'light', children }) => {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored === 'light' || stored === 'dark' ? stored : defaultMode;
    } catch {
      return defaultMode;
    }
  });

  const setThemeMode = (mode: ThemeMode) => {
    setThemeModeState(mode);
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // storage unavailable — silently continue
    }
  };

  const toggleTheme = () =>
    setThemeMode(themeMode === 'light' ? 'dark' : 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
  }, [themeMode]);

  return (
    <ThemeContext.Provider value={{ themeMode, setThemeMode, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be called inside <ThemeProvider>');
  return ctx;
};
