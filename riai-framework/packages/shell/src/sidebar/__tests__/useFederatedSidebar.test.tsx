import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { PluginRegistryContext } from '@riai/canvas-contracts';
import type { LoadedPlugin } from '@riai/canvas-contracts';
import { useFederatedSidebar } from '../useFederatedSidebar';

// ── Helpers ────────────────────────────────────────────────────────────────────

function makePlugin(overrides: Partial<LoadedPlugin> = {}): LoadedPlugin {
  return {
    config: {
      id: 'test-plugin',
      name: 'Test Plugin',
      version: '1.0.0',
    },
    isLoaded: true,
    module: undefined,
    error: undefined,
    ...overrides,
  };
}

function makeWrapper(plugins: LoadedPlugin[]) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <PluginRegistryContext.Provider value={plugins}>
        {children}
      </PluginRegistryContext.Provider>
    );
  };
}

// ── Empty / no plugins ────────────────────────────────────────────────────────

describe('useFederatedSidebar — no plugins', () => {
  it('returns empty array when registry is empty', () => {
    const { result } = renderHook(() => useFederatedSidebar(), {
      wrapper: makeWrapper([]),
    });
    expect(result.current).toHaveLength(0);
  });

  it('returns empty array when no plugins have appearInSidebar', () => {
    const plugin = makePlugin({ config: { id: 'p1', name: 'P1', version: '1.0.0', appearInSidebar: false } });
    const { result } = renderHook(() => useFederatedSidebar(), {
      wrapper: makeWrapper([plugin]),
    });
    expect(result.current).toHaveLength(0);
  });

  it('excludes plugins that are not loaded', () => {
    const plugin = makePlugin({
      config: { id: 'p1', name: 'P1', version: '1.0.0', appearInSidebar: true },
      isLoaded: false,
    });
    const { result } = renderHook(() => useFederatedSidebar(), {
      wrapper: makeWrapper([plugin]),
    });
    expect(result.current).toHaveLength(0);
  });
});

// ── sidebarHref path resolution ───────────────────────────────────────────────

describe('useFederatedSidebar — path resolution', () => {
  it('uses sidebarHref when provided', () => {
    const plugin = makePlugin({
      config: { id: 'p1', name: 'P1', version: '1.0.0', appearInSidebar: true, sidebarHref: '/custom-path' },
    });
    const { result } = renderHook(() => useFederatedSidebar(), {
      wrapper: makeWrapper([plugin]),
    });
    expect(result.current[0].path).toBe('/custom-path');
  });

  it('falls back to first non-bypassLayout route from routeManifest', () => {
    const plugin = makePlugin({
      config: { id: 'p1', name: 'P1', version: '1.0.0', appearInSidebar: true },
      module: {
        routeManifest: {
          routes: [
            { path: '/login', bypassLayout: true },
            { path: '/dashboard', bypassLayout: false },
          ],
        },
      },
    });
    const { result } = renderHook(() => useFederatedSidebar(), {
      wrapper: makeWrapper([plugin]),
    });
    expect(result.current[0].path).toBe('/dashboard');
  });

  it('falls back to "/" when no sidebarHref and no routeManifest routes', () => {
    const plugin = makePlugin({
      config: { id: 'p1', name: 'P1', version: '1.0.0', appearInSidebar: true },
      module: undefined,
    });
    const { result } = renderHook(() => useFederatedSidebar(), {
      wrapper: makeWrapper([plugin]),
    });
    expect(result.current[0].path).toBe('/');
  });
});

// ── Label and icon ────────────────────────────────────────────────────────────

describe('useFederatedSidebar — label and icon', () => {
  it('uses sidebarLabel when provided', () => {
    const plugin = makePlugin({
      config: { id: 'p1', name: 'Plugin Name', version: '1.0.0', appearInSidebar: true, sidebarLabel: 'Custom Label' },
    });
    const { result } = renderHook(() => useFederatedSidebar(), {
      wrapper: makeWrapper([plugin]),
    });
    expect(result.current[0].label).toBe('Custom Label');
  });

  it('falls back to config.name when sidebarLabel is absent', () => {
    const plugin = makePlugin({
      config: { id: 'p1', name: 'Plugin Name', version: '1.0.0', appearInSidebar: true },
    });
    const { result } = renderHook(() => useFederatedSidebar(), {
      wrapper: makeWrapper([plugin]),
    });
    expect(result.current[0].label).toBe('Plugin Name');
  });

  it('passes sidebarIcon through', () => {
    const plugin = makePlugin({
      config: { id: 'p1', name: 'P1', version: '1.0.0', appearInSidebar: true, sidebarIcon: '📊' },
    });
    const { result } = renderHook(() => useFederatedSidebar(), {
      wrapper: makeWrapper([plugin]),
    });
    expect(result.current[0].icon).toBe('📊');
  });

  it('icon is undefined when not configured', () => {
    const plugin = makePlugin({
      config: { id: 'p1', name: 'P1', version: '1.0.0', appearInSidebar: true },
    });
    const { result } = renderHook(() => useFederatedSidebar(), {
      wrapper: makeWrapper([plugin]),
    });
    expect(result.current[0].icon).toBeUndefined();
  });
});

// ── Multiple plugins ──────────────────────────────────────────────────────────

describe('useFederatedSidebar — multiple plugins', () => {
  it('returns only plugins with appearInSidebar: true', () => {
    const plugins: LoadedPlugin[] = [
      makePlugin({ config: { id: 'p1', name: 'P1', version: '1.0.0', appearInSidebar: true } }),
      makePlugin({ config: { id: 'p2', name: 'P2', version: '1.0.0', appearInSidebar: false } }),
      makePlugin({ config: { id: 'p3', name: 'P3', version: '1.0.0', appearInSidebar: true } }),
    ];
    const { result } = renderHook(() => useFederatedSidebar(), {
      wrapper: makeWrapper(plugins),
    });
    expect(result.current).toHaveLength(2);
    const ids = result.current.map((i) => i.id);
    expect(ids).toContain('p1');
    expect(ids).toContain('p3');
  });

  it('includes id on each item', () => {
    const plugin = makePlugin({
      config: { id: 'my-plugin', name: 'My Plugin', version: '1.0.0', appearInSidebar: true },
    });
    const { result } = renderHook(() => useFederatedSidebar(), {
      wrapper: makeWrapper([plugin]),
    });
    expect(result.current[0].id).toBe('my-plugin');
  });
});
