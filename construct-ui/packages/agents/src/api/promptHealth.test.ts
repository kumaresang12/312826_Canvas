import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchPromptHealth } from './promptHealth';

describe('fetchPromptHealth', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('POSTs instructions/tone/style to /v1/agents/prompt-health', async () => {
    const payload = {
      score: 8,
      score_label: '8/10',
      rating: 'Strong',
      flags: {
        clarity: true,
        boundaries: true,
        escalation: true,
        tone: true,
        audience: false,
      },
      effective_instructions: 'You are helpful.\n\n## Communication Guidelines\nTone: neutral',
    };

    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: async () => payload,
    } as Response);

    const result = await fetchPromptHealth({
      instructions: 'You are helpful.',
      tone: 'neutral',
      style: 'structured',
    });

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/v1\/agents\/prompt-health$/),
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({
          instructions: 'You are helpful.',
          tone: 'neutral',
          style: 'structured',
        }),
      }),
    );
    expect(result).toEqual(payload);
  });

  it('omits tone and style when unset', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        score: 5,
        score_label: '5/10',
        rating: 'Ok',
        flags: {
          clarity: true,
          boundaries: false,
          escalation: false,
          tone: false,
          audience: false,
        },
        effective_instructions: 'You are helpful.',
      }),
    } as Response);

    await fetchPromptHealth({ instructions: 'You are helpful.' });

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/v1\/agents\/prompt-health$/),
      expect.objectContaining({
        body: JSON.stringify({ instructions: 'You are helpful.' }),
      }),
    );
  });

  it('throws when response is not ok', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: false,
      status: 500,
    } as Response);

    await expect(
      fetchPromptHealth({ instructions: 'x' }),
    ).rejects.toThrow(/prompt-health failed: 500/);
  });
});
