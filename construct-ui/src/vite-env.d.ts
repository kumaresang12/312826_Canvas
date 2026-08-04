/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_OTEL_COLLECTOR_URL?: string;
}

// @riai/canvas-ui/styles is a compiled CSS entry (no type declarations). Vite resolves it
// at build/dev; this declaration lets `tsc` accept the side-effect import.
declare module '@riai/canvas-ui/styles';
