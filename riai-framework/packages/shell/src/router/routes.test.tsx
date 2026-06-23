import { describe, it, expect } from 'vitest';
import { resolveRouteAccess, computeBuiltinVisibility } from './routes';

// ── resolveRouteAccess ───────────────────────────────────────────────────────

describe('resolveRouteAccess', () => {
  const base = {
    state: 'loaded' as const,
    isAuthenticated: true,
    userGroups: [],
    requiredGroups: [],
    autoLogin: false,
    hasLoginPath: true,
  };

  it('returns blank while auth is loading', () => {
    expect(resolveRouteAccess({ ...base, state: 'loading' })).toBe('blank');
  });

  it('returns blank for unauthenticated + autoLogin=true (SSO bounce in progress)', () => {
    expect(resolveRouteAccess({ ...base, isAuthenticated: false, autoLogin: true })).toBe('blank');
  });

  it('allows unauthenticated access to public routes when autoLogin=false', () => {
    expect(
      resolveRouteAccess({ ...base, isAuthenticated: false, autoLogin: false, requiredGroups: [] }),
    ).toBe('allow');
  });

  it('redirects unauthenticated to login for guarded routes when loginPath is set', () => {
    expect(
      resolveRouteAccess({
        ...base,
        isAuthenticated: false,
        autoLogin: false,
        requiredGroups: ['canvas:admin'],
        hasLoginPath: true,
      }),
    ).toBe('redirect-login');
  });

  it('returns blank for guarded routes when unauthenticated and no loginPath', () => {
    expect(
      resolveRouteAccess({
        ...base,
        isAuthenticated: false,
        autoLogin: false,
        requiredGroups: ['canvas:admin'],
        hasLoginPath: false,
      }),
    ).toBe('blank');
  });

  it('allows authenticated user with no requiredGroups', () => {
    expect(resolveRouteAccess({ ...base, requiredGroups: [] })).toBe('allow');
  });

  it('allows authenticated user who is in the required group', () => {
    expect(
      resolveRouteAccess({ ...base, userGroups: ['canvas:admin'], requiredGroups: ['canvas:admin'] }),
    ).toBe('allow');
  });

  it('allows when user has at least one of multiple required groups', () => {
    expect(
      resolveRouteAccess({
        ...base,
        userGroups: ['canvas:editor'],
        requiredGroups: ['canvas:admin', 'canvas:editor'],
      }),
    ).toBe('allow');
  });

  it('returns forbidden when authenticated but missing required groups', () => {
    expect(
      resolveRouteAccess({
        ...base,
        userGroups: ['canvas:viewer'],
        requiredGroups: ['canvas:admin'],
      }),
    ).toBe('forbidden');
  });

  it('returns forbidden for authenticated user with no groups on a guarded route', () => {
    expect(
      resolveRouteAccess({ ...base, userGroups: [], requiredGroups: ['canvas:admin'] }),
    ).toBe('forbidden');
  });
});

// ── computeBuiltinVisibility ─────────────────────────────────────────────────

describe('computeBuiltinVisibility', () => {
  it('shows all builtins when no paths are claimed', () => {
    const result = computeBuiltinVisibility(new Set());
    expect(result).toEqual({ showHome: true, showProfile: true, showNotFound: true });
  });

  it('suppresses home when a plugin claims "/"', () => {
    const result = computeBuiltinVisibility(new Set(['/']));
    expect(result.showHome).toBe(false);
    expect(result.showProfile).toBe(true);
    expect(result.showNotFound).toBe(true);
  });

  it('suppresses profile when a plugin claims "/profile"', () => {
    const result = computeBuiltinVisibility(new Set(['/profile']));
    expect(result.showProfile).toBe(false);
    expect(result.showHome).toBe(true);
    expect(result.showNotFound).toBe(true);
  });

  it('suppresses ALL builtins when a plugin claims "*" (catch-all)', () => {
    const result = computeBuiltinVisibility(new Set(['*']));
    expect(result).toEqual({ showHome: false, showProfile: false, showNotFound: false });
  });

  it('catch-all suppresses everything even when other paths are also claimed', () => {
    const result = computeBuiltinVisibility(new Set(['/hello', '*']));
    expect(result).toEqual({ showHome: false, showProfile: false, showNotFound: false });
  });

  it('plugin claiming an unrelated path leaves builtins intact', () => {
    const result = computeBuiltinVisibility(new Set(['/hello', '/admin']));
    expect(result).toEqual({ showHome: true, showProfile: true, showNotFound: true });
  });
});
