/// <reference types="vite/client" />

// @riai/canvas-ui/styles is a compiled CSS entry (no type declarations). Vite resolves it
// at build/dev; this declaration lets `tsc` accept the side-effect import.
declare module '@riai/canvas-ui/styles';
