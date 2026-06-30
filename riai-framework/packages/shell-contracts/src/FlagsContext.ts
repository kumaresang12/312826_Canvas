import { createContext } from 'react';

/**
 * Feature flags available to the whole app, provided by CanvasProvider.
 *
 * Merged from the VITE_CANVAS_FLAGS env var (a JSON object) and the optional
 * `flags` prop on CanvasProvider. Read with useFeatureFlag(name) / useFlags().
 */
export const FlagsContext = createContext<Record<string, boolean>>({});
