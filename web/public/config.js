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
	VITE_PROJECT_RBAC_DEMO_MODE: 'true',
};
