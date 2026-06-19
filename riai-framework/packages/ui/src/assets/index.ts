/**
 * Asset URL helpers for public-folder assets.
 * Ported from web/src/utils/assets.ts (the real RIAI shell).
 *
 * In production with a base path (e.g. /riai/canvas-web), assets in the host
 * app's public folder need the base path prepended. These helpers handle that
 * automatically using Vite's BASE_URL.
 *
 * Usage:
 *   import { img } from '@riai/canvas-ui';
 *   <img src={img('re-ai-full-logo.svg')} />
 */

/**
 * Get the full URL for an asset in the public folder.
 * @param path - Path relative to the public folder (without leading slash)
 */
export function getAssetUrl(path: string): string {
  const cleanPath = path.replace(/^\/+/, '');
  const baseUrl = import.meta.env.BASE_URL || '/';
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${base}${cleanPath}`;
}

/**
 * Shorthand for images in the public/images folder.
 * @param filename - Image filename (e.g. 'logo.svg' or 'icons/star.svg')
 */
export function img(filename: string): string {
  const cleanFilename = filename.replace(/^\/?(images\/)?/, '');
  return getAssetUrl(`images/${cleanFilename}`);
}

/**
 * Get the full URL for a route path, including the base path.
 * Use this for window.location navigation (not React Router navigation).
 * @param routePath - Route path (e.g. '/home')
 */
export function getRouteUrl(routePath: string): string {
  const cleanPath = routePath.replace(/^\/+/, '');
  const baseUrl = import.meta.env.BASE_URL || '/';
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${base}${cleanPath}`;
}
