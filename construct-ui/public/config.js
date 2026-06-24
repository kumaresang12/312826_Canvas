/**
 * Runtime Configuration
 *
 * In production, this file is replaced by a ConfigMap-mounted version
 * containing environment-specific values.
 *
 * For local development, configuration is loaded from:
 * 1. .env.local (gitignored, for your personal settings)
 * 2. .env.development (checked in, for shared dev defaults)
 *
 * The app's runtime.ts config loader will fall back to import.meta.env
 * when window.__RIAI_CONFIG__ is empty or missing values.
 */
window.__RIAI_CONFIG__ = {
  // Same-origin EM API via construct-ui proxy (avoids CORS to dev01 when EM remote loads on :3000).
  VITE_EM_API_BASE_URL: '/riai/canvas-em-backend',
};
