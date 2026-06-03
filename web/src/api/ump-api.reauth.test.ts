import { beforeEach, describe, expect, it, vi } from 'vitest';

// Isolate umpFetch's 401 handling: mock the reauth bridge so we assert it's
// invoked, without touching the real auth layer.
vi.mock('./umpReauth', () => ({
  beginUmpReauth: vi.fn(),
}));

// Cut the auth-util import chain (authUtils → keycloak.config → "@/..." alias
// which vitest.config.ts doesn't define). We don't need real token logic here.
vi.mock('../auth/authUtils', () => ({
  getAccessToken: () => null,
}));

import { submitBrief, UmpSessionExpiredError } from './ump-api';
import { beginUmpReauth } from './umpReauth';

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('umpFetch re-auth on 401', () => {
  it('triggers re-auth and throws UmpSessionExpiredError when code=session_required', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      jsonResponse({ detail: 'Authentication required', code: 'session_required' }, 401),
    );

    await expect(submitBrief('brief-abc')).rejects.toBeInstanceOf(UmpSessionExpiredError);
    expect(beginUmpReauth).toHaveBeenCalledTimes(1);
  });

  it('does NOT re-auth on a 401 without the session_required code (real authz/config error)', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse({ detail: 'Audience mismatch' }, 401));

    await expect(submitBrief('brief-abc')).rejects.toThrow(/failed 401/);
    await expect(submitBrief('brief-abc')).rejects.not.toBeInstanceOf(UmpSessionExpiredError);
    expect(beginUmpReauth).not.toHaveBeenCalled();
  });

  it('sends cookies (credentials: include) and succeeds on 200', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ id: 'brief-abc', state: 'InReview' }, 200));
    global.fetch = fetchMock;

    await expect(submitBrief('brief-abc')).resolves.toEqual({ id: 'brief-abc', state: 'InReview' });
    expect(beginUmpReauth).not.toHaveBeenCalled();
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.credentials).toBe('include');
  });
});
