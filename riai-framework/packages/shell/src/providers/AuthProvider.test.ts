/**
 * AuthProvider SSO-redirect gate.
 *
 * The shell bounces unauthenticated users straight to SSO login by default — but a
 * consumer can opt out (auth={{ autoLogin: false }}) to show its own login landing.
 * This locks down `shouldRedirectToLogin`, the decision behind that.
 */
import { describe, it, expect } from 'vitest';
import { shouldRedirectToLogin } from './AuthProvider';

const base = { isAuthenticated: false, canLogin: true, autoLogin: true, loggingOut: false };

describe('shouldRedirectToLogin', () => {
  it('redirects an unauthenticated user when the adapter can log in (default gate)', () => {
    expect(shouldRedirectToLogin(base)).toBe(true);
  });

  it('does NOT redirect when already authenticated', () => {
    expect(shouldRedirectToLogin({ ...base, isAuthenticated: true })).toBe(false);
  });

  it('does NOT redirect when the adapter cannot log in (e.g. offline dev adapter)', () => {
    expect(shouldRedirectToLogin({ ...base, canLogin: false })).toBe(false);
  });

  it('does NOT redirect when the host opted out via autoLogin=false (own login landing)', () => {
    expect(shouldRedirectToLogin({ ...base, autoLogin: false })).toBe(false);
  });

  it('does NOT redirect mid-logout (avoids a logout → re-login loop)', () => {
    expect(shouldRedirectToLogin({ ...base, loggingOut: true })).toBe(false);
  });
});
