import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('vite', () => ({ defineConfig: vi.fn((config: unknown) => config) }));
vi.mock('@vitejs/plugin-react', () => ({ default: vi.fn(() => ({ name: 'vite:react' })) }));
vi.mock('@module-federation/vite', () => ({
  federation: vi.fn(() => ({ name: 'vite:federation' })),
}));

import { createPluginConfig } from './index';
import { defineConfig } from 'vite';
import { federation } from '@module-federation/vite';

describe('createPluginConfig', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns a non-null vite config object', () => {
    const config = createPluginConfig('my-plugin', './src/index.tsx');
    expect(config).toBeDefined();
    expect(config).not.toBeNull();
  });

  it('calls defineConfig once', () => {
    createPluginConfig('my-plugin', './src/index.tsx');
    expect(defineConfig).toHaveBeenCalledOnce();
  });

  it('passes the plugin id as the federation name', () => {
    createPluginConfig('my-plugin', './src/index.tsx');
    expect(federation).toHaveBeenCalledWith(expect.objectContaining({ name: 'my-plugin' }));
  });

  it('exposes ./plugin at the provided entry path', () => {
    createPluginConfig('test-plugin', './src/entry.tsx');
    expect(federation).toHaveBeenCalledWith(
      expect.objectContaining({ exposes: { './plugin': './src/entry.tsx' } }),
    );
  });

  it('uses remoteEntry.js as the federation filename', () => {
    createPluginConfig('my-plugin', './src/index.tsx');
    expect(federation).toHaveBeenCalledWith(
      expect.objectContaining({ filename: 'remoteEntry.js' }),
    );
  });

  it('declares react as a singleton shared dep', () => {
    createPluginConfig('my-plugin', './src/index.tsx');
    const call = vi.mocked(federation).mock.calls[0][0] as {
      shared: Record<string, { singleton: boolean }>;
    };
    expect(call.shared.react?.singleton).toBe(true);
    expect(call.shared['react-dom']?.singleton).toBe(true);
  });

  it('enables sourcemap in build config', () => {
    const config = createPluginConfig('my-plugin', './src/index.tsx') as {
      build: { sourcemap: boolean; emptyOutDir: boolean };
    };
    expect(config.build?.sourcemap).toBe(true);
  });

  it('sets emptyOutDir in build config', () => {
    const config = createPluginConfig('my-plugin', './src/index.tsx') as {
      build: { sourcemap: boolean; emptyOutDir: boolean };
    };
    expect(config.build?.emptyOutDir).toBe(true);
  });

  it('creates different configs for different plugin ids', () => {
    createPluginConfig('plugin-a', './src/a.tsx');
    createPluginConfig('plugin-b', './src/b.tsx');
    const calls = vi.mocked(federation).mock.calls;
    expect(calls[0][0]).toMatchObject({ name: 'plugin-a' });
    expect(calls[1][0]).toMatchObject({ name: 'plugin-b' });
  });
});
