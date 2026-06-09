/**
 * AppRoutes built-in route override tests.
 *
 * The shell ships default home (`/`), profile (`/profile`), and 404 (`*`) routes, but
 * a consumer must be able to override them — e.g. provide its own home/404, or mount a
 * whole legacy app as a single catch-all plugin that owns the entire path space. This
 * locks down `computeBuiltinVisibility`, the precedence logic behind that capability.
 */
import { describe, it, expect } from 'vitest';
import { computeBuiltinVisibility } from '../../packages/shell/src/router/routes';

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

  it('the legacy-as-one-plugin case (catch-all) suppresses every built-in', () => {
    // A single plugin owning everything, e.g. riai-ui hosting the old `web` app.
    const r = computeBuiltinVisibility(new Set(['*']));
    expect(r).toEqual({ showHome: false, showProfile: false, showNotFound: false });
  });
});
