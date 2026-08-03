import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildAgent,
  rebuildAgent,
  updateAgent,
  getAgentStatus,
  pingAgentWarmup,
  getEmConfig,
} from './agentBuild';

describe('agentBuild API', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('buildAgent POSTs /v1/agents/build JSON body', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ agent_id: 'a1', status: 'CREATING' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await buildAgent({
      name: 'Copilot',
      model: 'bedrock-claude-sonnet-4-5',
      protocol: 'http',
      tools: [],
      test_query: 'Hello',
    });

    expect(result.agent_id).toBe('a1');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/v1\/agents\/build$/),
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: expect.stringContaining('"name":"Copilot"'),
      }),
    );
  });

  it('rebuildAgent POSTs /rebuild', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ agent_id: 'a1' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await rebuildAgent('a1');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/v1\/agents\/a1\/rebuild$/),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('updateAgent PATCHes agent', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ agent_id: 'a1', name: 'X' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await updateAgent('a1', { name: 'X' });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/v1\/agents\/a1$/),
      expect.objectContaining({ method: 'PATCH' }),
    );
  });

  it('getAgentStatus / pingAgentWarmup / getEmConfig / publishAgent', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ agent_id: 'a1', status: 'PREPARED' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ready: true }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          base_url: 'https://em',
          tenant_id: 't',
          classification_context: 'sop',
          language: 'en',
          similarity_percentage: 60,
          chunk_limit: 10,
          em_token_audience: 'em',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ agent_id: 'a1', status: 'PUBLISHED' }),
      });
    vi.stubGlobal('fetch', fetchMock);

    await expect(getAgentStatus('a1')).resolves.toMatchObject({ status: 'PREPARED' });
    await expect(pingAgentWarmup('a1')).resolves.toEqual({ ready: true });
    await expect(getEmConfig()).resolves.toMatchObject({ tenant_id: 't' });
    const { publishAgent } = await import('./agentBuild');
    await expect(publishAgent('a1')).resolves.toMatchObject({ status: 'PUBLISHED' });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/v1\/agents\/a1\/publish$/),
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
