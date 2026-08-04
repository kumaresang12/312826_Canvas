/**
 * Host-aware public asset URLs for construct-ui.
 *
 * `@riai/canvas-ui`'s published `img()` / `getAssetUrl()` bake `import.meta.env.BASE_URL`
 * to `"/"` at *package* build time. On deploy under `/riai/canvas-web/` that makes
 * header logos / theme icons request `https://host/images/...` (404) instead of
 * `https://host/riai/canvas-web/images/...`.
 *
 * This module is Vite-aliased over `@riai/canvas-ui`'s assets entry so the *app*
 * build's BASE_URL (`VITE_BASE_PATH`) is used instead.
 */

export function getAssetUrl(path: string): string {
  const cleanPath = path.replace(/^\/+/, '');
  const baseUrl = import.meta.env.BASE_URL || '/';
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${base}${cleanPath}`;
}

export function img(filename: string): string {
  const cleanFilename = filename.replace(/^\/?(images\/)?/, '');
  return getAssetUrl(`images/${cleanFilename}`);
}

export function getRouteUrl(routePath: string): string {
  const cleanPath = routePath.replace(/^\/+/, '');
  const baseUrl = import.meta.env.BASE_URL || '/';
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${base}${cleanPath}`;
}
