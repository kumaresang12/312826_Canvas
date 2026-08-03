/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { clearCachedWorkspaces } from '../api/workspacesService';
import { useTenantWorkspaces } from './useTenantWorkspaces';

const SCOPE_EVENT = 'canvas:riai:tenant:scope-changed';

describe('useTenantWorkspaces', () => {
  beforeEach(() => {
    clearCachedWorkspaces();
    (globalThis as { __RIAI_CONFIG__?: Record<string, string> }).__RIAI_CONFIG__ = {
      VITE_CP_API_BASE_URL: 'https://cp.example.com/riai/cp-superadmin-backend',
    };
  });

  afterEach(() => {
    clearCachedWorkspaces();
    delete (globalThis as { __RIAI_CONFIG__?: unknown }).__RIAI_CONFIG__;
    vi.unstubAllGlobals();
  });

  it('loads tenants/workspaces and defaults selection to the first tenant', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          workspaces: [
            { id: 't1', name: 'Master Tenant', workspace_type: 'tenant' },
            { id: 'w1', name: 'Supply Chain', workspace_type: 'workspace' },
          ],
        }),
      })),
    );

    const { result } = renderHook(() => useTenantWorkspaces());

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });

    expect(result.current.selectedId).toBe('t1');
    expect(result.current.selectedLabel).toBe('Master Tenant');
    expect(result.current.tenants).toHaveLength(1);
    expect(result.current.workspaces).toHaveLength(1);
  });

  it('emits riai:tenant:scope-changed when the default selection is applied', async () => {
    const listener = vi.fn();
    window.addEventListener(SCOPE_EVENT, listener as EventListener);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          workspaces: [
            { id: 't1', name: 'Master Tenant', workspace_type: 'tenant' },
            { id: 'w1', name: 'Supply Chain', workspace_type: 'workspace' },
          ],
        }),
      })),
    );

    renderHook(() => useTenantWorkspaces());

    await waitFor(() => {
      expect(listener).toHaveBeenCalled();
    });

    const event = listener.mock.calls[0][0] as CustomEvent;
    expect(event.detail).toEqual({
      tenantId: 't1',
      scope: 'tenant',
      label: 'Master Tenant',
    });

    window.removeEventListener(SCOPE_EVENT, listener as EventListener);
  });

  it('emits again when the user changes selection', async () => {
    const listener = vi.fn();
    window.addEventListener(SCOPE_EVENT, listener as EventListener);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          workspaces: [
            { id: 't1', name: 'Master Tenant', workspace_type: 'tenant' },
            { id: 'w1', name: 'Supply Chain', workspace_type: 'workspace' },
          ],
        }),
      })),
    );

    const { result } = renderHook(() => useTenantWorkspaces());

    await waitFor(() => {
      expect(result.current.selectedId).toBe('t1');
    });
    expect(listener).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.setSelectedId('w1');
    });

    await waitFor(() => {
      expect(listener).toHaveBeenCalledTimes(2);
    });

    const event = listener.mock.calls[1][0] as CustomEvent;
    expect(event.detail).toEqual({
      tenantId: 'w1',
      scope: 'workspace',
      label: 'Supply Chain',
    });

    window.removeEventListener(SCOPE_EVENT, listener as EventListener);
  });

  it('surfaces a config error when CP API base is missing', async () => {
    delete (globalThis as { __RIAI_CONFIG__?: unknown }).__RIAI_CONFIG__;
    vi.stubEnv('VITE_CP_API_BASE_URL', '');

    const { result } = renderHook(() => useTenantWorkspaces());

    await waitFor(() => {
      expect(result.current.status).toBe('error');
    });
    expect(result.current.errorMessage).toMatch(/not configured/i);
    vi.unstubAllEnvs();
  });
});
