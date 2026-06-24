import { readFileSync } from 'fs';
import { resolve } from 'path';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');

describe('ams-dashboard plugin contract', () => {
  let pluginConfig: { id: string; name: string; version: string };
  let pluginModule: unknown;

  beforeAll(async () => {
    pluginConfig = JSON.parse(readFileSync(resolve(ROOT, 'plugin.config.json'), 'utf8'));
    const mod = await import('../src/plugin.ts');
    pluginModule = (mod as { default: unknown }).default;
  });

  it('plugin.config.json has required fields', () => {
    expect(typeof pluginConfig.id).toBe('string');
    expect(pluginConfig.id.length).toBeGreaterThan(0);
    expect(pluginConfig.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('has a non-null object default export', () => {
    expect(pluginModule).toBeDefined();
    expect(typeof pluginModule).toBe('object');
    expect(pluginModule).not.toBeNull();
  });

  it('id matches plugin.config.json', () => {
    const m = pluginModule as Record<string, unknown>;
    expect(m.id).toBe(pluginConfig.id);
  });

  it('routeManifest is structurally valid', () => {
    const m = pluginModule as Record<string, unknown>;
    const manifest = m.routeManifest as Record<string, unknown>;
    expect(typeof manifest.guestId).toBe('string');
    expect((manifest.basePath as string)).toMatch(/^\//);
    const routes = manifest.routes as Array<Record<string, unknown>>;
    expect(routes.length).toBeGreaterThan(0);
    for (const route of routes) {
      expect(typeof route.path).toBe('string');
      expect(typeof route.component).toBe('object');
    }
  });
});
