import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchTenantUsers, tenantUserAvatarTone, tenantUserDisplayName, tenantUserInitial } from './users';

describe('users API', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('tenantUserDisplayName prefers given+family, then name, username, email, user_id', () => {
    expect(
      tenantUserDisplayName({
        user_id: 'u1',
        tenant_id: 't1',
        given_name: 'Maya',
        family_name: 'Chen',
        name: 'Other',
      }),
    ).toBe('Maya Chen');
    expect(
      tenantUserDisplayName({
        user_id: 'u1',
        tenant_id: 't1',
        name: 'Maya Chen',
      }),
    ).toBe('Maya Chen');
    expect(
      tenantUserDisplayName({
        user_id: 'u1',
        tenant_id: 't1',
        preferred_username: 'mchen',
      }),
    ).toBe('mchen');
    expect(
      tenantUserDisplayName({
        user_id: 'u1',
        tenant_id: 't1',
        email: 'maya@example.com',
      }),
    ).toBe('maya@example.com');
    expect(tenantUserDisplayName({ user_id: 'u1', tenant_id: 't1' })).toBe('u1');
  });

  it('tenantUserInitial and avatar tone support list UI', () => {
    expect(
      tenantUserInitial({
        user_id: 'u1',
        tenant_id: 't1',
        given_name: 'Jeremy',
        family_name: 'Zucker',
      }),
    ).toBe('J');
    expect(tenantUserAvatarTone('u1').bg).toBeTruthy();
  });

  it('fetchTenantUsers GETs /v1/users with credentials', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: async () => [
        {
          user_id: 'uid-1',
          tenant_id: 'ten-1',
          given_name: 'Maya',
          family_name: 'Chen',
          email: 'maya@example.com',
        },
      ],
    } as Response);

    const result = await fetchTenantUsers();

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/v1\/users$/),
      expect.objectContaining({
        method: 'GET',
        credentials: 'include',
      }),
    );
    expect(result).toHaveLength(1);
    expect(result[0].user_id).toBe('uid-1');
  });

  it('fetchTenantUsers surfaces error detail', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: async () => ({ detail: 'Authorization token is required' }),
    } as Response);

    await expect(fetchTenantUsers()).rejects.toThrow('Authorization token is required');
  });
});
