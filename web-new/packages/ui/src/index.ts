// Components
export { HelloWorld } from './components/HelloWorld/HelloWorld';
export type { HelloWorldProps } from './components/HelloWorld/HelloWorld';

// Theme
export { ThemeProvider, useTheme } from './theme';
export type { ThemeMode } from './theme';

// Toasts — shell-wide notification stack (wired by CanvasProvider)
export { ToastProvider, useToast } from './toast/ToastProvider';
export type { ToastApi, ToastType, Toast } from './toast/ToastProvider';

// Component override registry — the single source of truth.
// Shell's PluginRegistry writes to it; UI components read from it.
// Both import from @canvas/ui to share the same singleton.
export { componentOverrideRegistry } from './overrides/services/ComponentOverrideRegistry';
