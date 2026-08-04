import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAssetUrl, img } from './publicAssets';

describe('publicAssets', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('prefixes images with Vite BASE_URL (deploy subpath)', () => {
    vi.stubEnv('BASE_URL', '/riai/canvas-web/');
    expect(img('re-ai-full-logo.svg')).toBe('/riai/canvas-web/images/re-ai-full-logo.svg');
    expect(getAssetUrl('/images/moon.svg')).toBe('/riai/canvas-web/images/moon.svg');
  });

  it('works at root BASE_URL', () => {
    vi.stubEnv('BASE_URL', '/');
    expect(img('re-ai-full-logo.svg')).toBe('/images/re-ai-full-logo.svg');
  });
});
