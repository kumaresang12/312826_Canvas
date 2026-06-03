import { beforeEach, describe, expect, it, vi } from 'vitest';

// Mock the auth layer so these tests exercise the UMP bridge in isolation
// (no real SSO redirect, no /auth/me fetch).
vi.mock('../auth/services/BffAuthAPI', () => ({
  triggerSsoReauth: vi.fn(() => true),
  hasValidBffSession: vi.fn(),
}));

import { hasValidBffSession, triggerSsoReauth } from '../auth/services/BffAuthAPI';
import {
  beginUmpReauth,
  captureUmpReauthSnapshots,
  popUmpReauthSnapshot,
  reauthIfSessionMissing,
  registerUmpReauthSnapshot,
} from './umpReauth';

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
});

describe('snapshot registry', () => {
  it('captures registered providers to sessionStorage and pops them once', () => {
    registerUmpReauthSnapshot('brief-edit:abc', () => ({ messaging: 'hi', region: ['EU'] }));
    captureUmpReauthSnapshots();

    expect(sessionStorage.getItem('ump:reauth:brief-edit:abc')).toBe(
      JSON.stringify({ messaging: 'hi', region: ['EU'] }),
    );

    expect(popUmpReauthSnapshot('brief-edit:abc')).toEqual({ messaging: 'hi', region: ['EU'] });
    // Consumed — a second pop yields null and the key is gone.
    expect(popUmpReauthSnapshot('brief-edit:abc')).toBeNull();
    expect(sessionStorage.getItem('ump:reauth:brief-edit:abc')).toBeNull();
  });

  it('captures the latest values (provider closes over live state)', () => {
    let value = 'first';
    registerUmpReauthSnapshot('k', () => ({ messaging: value }));
    value = 'second';
    captureUmpReauthSnapshots();
    expect(popUmpReauthSnapshot('k')).toEqual({ messaging: 'second' });
  });

  it('unregister stops the provider from being captured', () => {
    const unregister = registerUmpReauthSnapshot('k', () => ({ messaging: 'x' }));
    unregister();
    captureUmpReauthSnapshots();
    expect(popUmpReauthSnapshot('k')).toBeNull();
  });

  it('a throwing provider does not block the others', () => {
    registerUmpReauthSnapshot('bad', () => {
      throw new Error('boom');
    });
    registerUmpReauthSnapshot('good', () => ({ messaging: 'ok' }));
    expect(() => captureUmpReauthSnapshots()).not.toThrow();
    expect(popUmpReauthSnapshot('good')).toEqual({ messaging: 'ok' });
  });

  it('popping an unknown / corrupt key returns null', () => {
    expect(popUmpReauthSnapshot('nope')).toBeNull();
    sessionStorage.setItem('ump:reauth:corrupt', '{not json');
    expect(popUmpReauthSnapshot('corrupt')).toBeNull();
    expect(sessionStorage.getItem('ump:reauth:corrupt')).toBeNull();
  });
});

describe('beginUmpReauth', () => {
  it('captures snapshots then triggers the SSO round-trip', () => {
    registerUmpReauthSnapshot('k', () => ({ messaging: 'draft' }));
    const result = beginUmpReauth();
    expect(triggerSsoReauth).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('ump:reauth:k')).toBe(JSON.stringify({ messaging: 'draft' }));
    expect(result).toBe(true);
  });
});

describe('reauthIfSessionMissing', () => {
  it('does NOT redirect when the session is still valid (avoids loops)', async () => {
    vi.mocked(hasValidBffSession).mockResolvedValue(true);
    const result = await reauthIfSessionMissing();
    expect(result).toBe(false);
    expect(triggerSsoReauth).not.toHaveBeenCalled();
  });

  it('redirects when there is genuinely no session', async () => {
    vi.mocked(hasValidBffSession).mockResolvedValue(false);
    const result = await reauthIfSessionMissing();
    expect(result).toBe(true);
    expect(triggerSsoReauth).toHaveBeenCalledTimes(1);
  });
});
