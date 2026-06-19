import { renderHook } from '@testing-library/react';
import React from 'react';
import { describe, it, expect } from 'vitest';
import { BrandingProvider, useBranding, DEFAULT_BRANDING } from './BrandingContext';

describe('DEFAULT_BRANDING', () => {
  it('has an appName', () => {
    expect(DEFAULT_BRANDING.appName).toBe('REINVENTION.AI');
  });

  it('has support configured with a default href', () => {
    expect(DEFAULT_BRANDING.support).toBeDefined();
    expect(DEFAULT_BRANDING.support?.href).toBeTruthy();
  });

  it('shows the theme toggle by default', () => {
    expect(DEFAULT_BRANDING.showThemeToggle).toBe(true);
  });

  it('shows notifications by default', () => {
    expect(DEFAULT_BRANDING.showNotifications).toBe(true);
  });
});

describe('useBranding', () => {
  it('returns the RIAI defaults when no provider is present', () => {
    const { result } = renderHook(() => useBranding());
    expect(result.current.appName).toBe('REINVENTION.AI');
  });

  it('returns merged branding when a BrandingProvider wraps the tree', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <BrandingProvider branding={{ appName: 'My Custom App' }}>{children}</BrandingProvider>
    );
    const { result } = renderHook(() => useBranding(), { wrapper });
    expect(result.current.appName).toBe('My Custom App');
  });

  it('preserves defaults for fields not overridden', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <BrandingProvider branding={{ appName: 'My App' }}>{children}</BrandingProvider>
    );
    const { result } = renderHook(() => useBranding(), { wrapper });
    expect(result.current.showThemeToggle).toBe(true);
    expect(result.current.showNotifications).toBe(true);
  });

  it('allows showThemeToggle to be overridden to false', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <BrandingProvider branding={{ showThemeToggle: false }}>{children}</BrandingProvider>
    );
    const { result } = renderHook(() => useBranding(), { wrapper });
    expect(result.current.showThemeToggle).toBe(false);
  });

  it('allows support to be nulled out', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <BrandingProvider branding={{ support: null }}>{children}</BrandingProvider>
    );
    const { result } = renderHook(() => useBranding(), { wrapper });
    expect(result.current.support).toBeNull();
  });

  it('provides a stable reference when branding prop does not change', () => {
    const branding = { appName: 'Stable App' };
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <BrandingProvider branding={branding}>{children}</BrandingProvider>
    );
    const { result, rerender } = renderHook(() => useBranding(), { wrapper });
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});
