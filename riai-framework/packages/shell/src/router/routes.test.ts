/**
 * RouteGuard access decision.
 *
 * The guard must honour the host's auth config: with autoLogin=false an unauthenticated
 * user can still render PUBLIC routes (so a login landing shows) while GUARDED routes go
 * to the login path. This locks down `resolveRouteAccess`, the decision behind that.
 */
import { describe, it, expect } from 'vitest';
import { resolveRouteAccess, computeBuiltinVisibility } from './routes';

describe('computeBuiltinVisibility', () => {
  it('renders all built-ins when no plugin claims a reserved path', () => {
    expect(computeBuiltinVisibility(new Set(['/agents', '/projects']))).toEqual({
      showHome: true,
      showProfile: true,
      showNotFound: true,
    });
  });

  it('suppresses the built-in home when a plugin claims `/`', () => {
    const r = computeBuiltinVisibility(new Set(['/']));
    expect(r.showHome).toBe(false);
    expect(r.showProfile).toBe(true);
    expect(r.showNotFound).toBe(true);
  });

  it('suppresses the built-in profile when a plugin claims `/profile`', () => {
    const r = computeBuiltinVisibility(new Set(['/profile']));
    expect(r.showProfile).toBe(false);
    expect(r.showHome).toBe(true);
  });

  it('a `*` catch-all suppresses 404 AND home + profile (it owns the whole space)', () => {
    expect(computeBuiltinVisibility(new Set(['*']))).toEqual({
      showHome: false,
      showProfile: false,
      showNotFound: false,
    });
  });
});

const guard = {
  state: 'loaded' as const,
  isAuthenticated: false,
  userGroups: [] as string[],
  requiredGroups: [] as string[],
  autoLogin: true,
  hasLoginPath: false,
};

describe('resolveRouteAccess', () => {
  it('blanks while auth is still loading', () => {
    expect(resolveRouteAccess({ ...guard, state: 'loading' })).toBe('blank');
  });

  it('autoLogin=true + unauthenticated → blank (AuthProvider is bouncing to SSO)', () => {
    expect(resolveRouteAccess({ ...guard, autoLogin: true })).toBe('blank');
  });

  it('autoLogin=false + unauthenticated + PUBLIC route → allow (the login-landing fix)', () => {
    // The case that was white-screening: the legacy catch-all (no requiredGroups) must
    // render so its own LoginPage shows.
    expect(resolveRouteAccess({ ...guard, autoLogin: false, requiredGroups: [] })).toBe('allow');
  });

  it('autoLogin=false + unauthenticated + GUARDED route + loginPath → redirect-login', () => {
    expect(
      resolveRouteAccess({ ...guard, autoLogin: false, requiredGroups: ['admins'], hasLoginPath: true }),
    ).toBe('redirect-login');
  });

  it('autoLogin=false + unauthenticated + GUARDED route + no loginPath → blank', () => {
    expect(
      resolveRouteAccess({ ...guard, autoLogin: false, requiredGroups: ['admins'], hasLoginPath: false }),
    ).toBe('blank');
  });

  it('authenticated + no requiredGroups → allow', () => {
    expect(resolveRouteAccess({ ...guard, isAuthenticated: true })).toBe('allow');
  });

  it('authenticated + has a required group → allow', () => {
    expect(
      resolveRouteAccess({ ...guard, isAuthenticated: true, requiredGroups: ['admins'], userGroups: ['admins'] }),
    ).toBe('allow');
  });

  it('authenticated + missing required group → forbidden', () => {
    expect(
      resolveRouteAccess({ ...guard, isAuthenticated: true, requiredGroups: ['admins'], userGroups: ['users'] }),
    ).toBe('forbidden');
  });
});
