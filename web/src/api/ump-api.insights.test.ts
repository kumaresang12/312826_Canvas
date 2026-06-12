import { beforeEach, describe, expect, it, vi } from 'vitest';

// Cut the same import chains the reauth test cuts (see ump-api.reauth.test.ts):
// the reauth bridge and the auth-util alias chain aren't needed here.
vi.mock('./umpReauth', () => ({
  beginUmpReauth: vi.fn(),
}));
vi.mock('../auth/authUtils', () => ({
  getAccessToken: () => null,
}));

import { clarifyInsight } from './ump-api';

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('clarifyInsight', () => {
  it('POSTs the conversation to /v1/insights:clarify and returns the parsed turn', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ message: 'Which segment?', refinedIntent: null, done: false }, 200),
    );
    global.fetch = fetchMock;

    const messages = [{ role: 'user' as const, content: 'audience skews older' }];
    const result = await clarifyInsight(messages);

    expect(result).toEqual({ message: 'Which segment?', refinedIntent: null, done: false });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    // AIP-136 colon-verb endpoint, not a slash form.
    expect(url).toMatch(/\/v1\/insights:clarify$/);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ messages });
    // X-Tenant-ID is required on every UMP REST call.
    expect((init.headers as Record<string, string>)['X-Tenant-ID']).toBeTruthy();
  });

  it('throws on a non-OK response (surfaces the backend failure)', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse({ detail: 'interviewer down' }, 502));

    await expect(
      clarifyInsight([{ role: 'user', content: 'hi' }]),
    ).rejects.toThrow(/failed 502/);
  });
});
