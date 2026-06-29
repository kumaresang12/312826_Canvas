// @vitest-environment jsdom
/**
 * Verifies that AuthProvider wires up the canvas:auth:required event to adapter.logout().
 * Kept separate from AuthProvider.test.ts because rendering needs jsdom.
 */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { AuthConfigContext, DEFAULT_AUTH_CONFIG } from '../contexts/AuthConfigContext';
import { AuthProvider } from './AuthProvider';
import type { AuthAdapter } from '@riai/canvas-contracts';

function makeAdapter(overrides?: Partial<AuthAdapter>): AuthAdapter {
  return {
    initialize: vi.fn().mockResolvedValue(undefined),
    isLoggedIn: vi.fn().mockResolvedValue(true),
    logout: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AuthProvider event bus wiring', () => {
  it('calls adapter.logout() when canvas:auth:required is dispatched', async () => {
    const adapter = makeAdapter();

    await act(async () => {
      render(
        <AuthConfigContext.Provider value={{ ...DEFAULT_AUTH_CONFIG, autoLogin: false }}>
          <AuthProvider adapter={adapter}>
            <div />
          </AuthProvider>
        </AuthConfigContext.Provider>,
      );
    });

    await act(async () => {
      window.dispatchEvent(new CustomEvent('canvas:auth:required'));
    });

    expect(adapter.logout).toHaveBeenCalledTimes(1);
  });
});
