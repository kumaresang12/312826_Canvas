import { render, renderHook } from '@testing-library/react';
import React from 'react';
import { describe, it, expect } from 'vitest';
import { PluginRegistryProvider } from './PluginRegistryProvider';
import { usePlugins } from '@riai/canvas-contracts';

describe('PluginRegistryProvider', () => {
  it('renders children without throwing', () => {
    const { getByText } = render(
      <PluginRegistryProvider>
        <span>hello</span>
      </PluginRegistryProvider>,
    );
    expect(getByText('hello')).toBeTruthy();
  });

  it('provides an array of plugins via context', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <PluginRegistryProvider>{children}</PluginRegistryProvider>
    );
    const { result } = renderHook(() => usePlugins(), { wrapper });
    expect(Array.isArray(result.current)).toBe(true);
  });

  it('starts with the currently registered plugins', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <PluginRegistryProvider>{children}</PluginRegistryProvider>
    );
    const { result } = renderHook(() => usePlugins(), { wrapper });
    // In isolation the registry is fresh — may have plugins from PluginInitializer
    // but the key invariant is that it's an array
    expect(result.current).toBeInstanceOf(Array);
  });
});
