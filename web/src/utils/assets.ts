/**
 * Asset URL helper for public folder assets.
 *
 * In production with a base path (e.g., /riai/canvas-web), assets in the
 * public folder need the base path prepended. This helper handles that
 * automatically using Vite's BASE_URL.
 *
 * Usage:
 *   import { getAssetUrl } from '@/utils/assets';
 *   <img src={getAssetUrl('images/logo.svg')} />
 *
 * Or use the shorthand:
 *   import { img } from '@/utils/assets';
 *   <img src={img('logo.svg')} />
 */

/**
 * Get the full URL for an asset in the public folder.
 * @param path - Path relative to the public folder (without leading slash)
 * @returns Full URL with base path prepended
 */
export function getAssetUrl(path: string): string {
  // Remove leading slash if present
  const cleanPath = path.replace(/^\/+/, '');
  // Ensure BASE_URL ends with a slash
  const base = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  return `${base}${cleanPath}`;
}

/**
 * Shorthand for images in the public/images folder.
 * @param filename - Image filename (e.g., 'logo.svg' or 'icons/star.svg')
 * @returns Full URL to the image
 */
export function img(filename: string): string {
  // Remove leading path if 'images/' is already included
  const cleanFilename = filename.replace(/^\/?(images\/)?/, '');
  return getAssetUrl(`images/${cleanFilename}`);
}

/**
 * Get the full URL for a route path, including the base path.
 * Use this when doing window.location navigation (e.g., window.location.replace())
 * instead of React Router navigation.
 * @param routePath - Route path (e.g., '/home')
 * @returns Full URL with base path prepended (e.g., '/riai/canvas-web/home')
 */
export function getRouteUrl(routePath: string): string {
  // Remove leading slash from route path
  const cleanPath = routePath.replace(/^\/+/, '');
  // Ensure BASE_URL ends with a slash
  const base = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  return `${base}${cleanPath}`;
}
