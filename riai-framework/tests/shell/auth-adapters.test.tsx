import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act, waitFor } from '@testing-library/react';
import type { AuthAdapter } from '@riai/canvas-contracts';
import { AuthProvider } from '../../packages/shell/src/providers/AuthProvider';
import { AuthConfigContext, DEFAULT_AUTH_CONFIG } from '../../packages/shell/src/contexts/AuthConfigContext';

function createMockAdapter(overrides: Partial<AuthAdapter> = {}): AuthAdapter {
  return {
    initialize: vi.fn().mockResolvedValue(undefined),
    isLoggedIn: vi.fn().mockResolvedValue(true),
    logout: vi.fn().mockResolvedValue(undefined),
    getUser: vi.fn().mockReturnValue({ email: 'dev@riai.local', groups: [] }),
    ...overrides,
  };
}

describe('AuthProvider auth:required wiring', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('calls adapter.logout() when canvas:auth:required is dispatched', async () => {
    const adapter = createMockAdapter();
    render(
      <AuthConfigContext.Provider value={DEFAULT_AUTH_CONFIG}>
        <AuthProvider adapter={adapter}>child</AuthProvider>
      </AuthConfigContext.Provider>,
    );

    await waitFor(() => {
      expect(adapter.initialize).toHaveBeenCalled();
    });

    act(() => {
      window.dispatchEvent(new CustomEvent('canvas:auth:required'));
    });

    await waitFor(() => {
      expect(adapter.logout).toHaveBeenCalled();
    });
  });
});
