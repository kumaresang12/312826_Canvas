/** @vitest-environment jsdom */
/**
 * TODO(remove): with useHomeShellFill + app-layout-home.css when /home is rebuilt
 * from Framework cards or migrated into construct-ui.
 */
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { isHomeRoute, useHomeShellFill } from './useHomeShellFill';

describe('isHomeRoute', () => {
  it('matches exact /home', () => {
    expect(isHomeRoute('/home')).toBe(true);
    expect(isHomeRoute('/home/')).toBe(true);
  });

  it('does not match dashboard or playground', () => {
    expect(isHomeRoute('/home/dashboard')).toBe(false);
    expect(isHomeRoute('/playground')).toBe(false);
  });
});

describe('useHomeShellFill', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-riai-home-fill');
  });

  it('sets attribute on /home', () => {
    renderHook(() => useHomeShellFill('/home'));
    expect(document.documentElement.hasAttribute('data-riai-home-fill')).toBe(true);
  });

  it('does not set on /home/dashboard', () => {
    renderHook(() => useHomeShellFill('/home/dashboard'));
    expect(document.documentElement.hasAttribute('data-riai-home-fill')).toBe(false);
  });

  it('clears on unmount', () => {
    const { unmount } = renderHook(() => useHomeShellFill('/home'));
    unmount();
    expect(document.documentElement.hasAttribute('data-riai-home-fill')).toBe(false);
  });
});
