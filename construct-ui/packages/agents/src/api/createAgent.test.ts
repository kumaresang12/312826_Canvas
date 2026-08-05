import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAgent } from './createAgent';



describe('createAgent', () => {

  afterEach(() => {

    vi.unstubAllGlobals();

    vi.restoreAllMocks();

  });



  it('POSTs multipart form-data with required backend field names', async () => {

    const fetchMock = vi.fn().mockResolvedValue({

      ok: true,

      json: async () => ({

        agent_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',

        tenant_id: 'accenture',

        user_id: 'u123',

        name: 'Support Agent',

        icon: 'bot',

        description: 'Helps users',

        instructions: 'Be helpful',

        instruction_template: 'structured',

        protocol: 'bedrock',

        model: 'nova-pro',

        knowledge_files: [],

        tools: [],

        collection_id: null,

        collection_status: null,

        status: 'NOT_PREPARED',

        created_at: '2026-07-29T10:00:00Z',

        updated_at: null,

      }),

    });

    vi.stubGlobal('fetch', fetchMock);



    const tool = { tool_id: 'web-search', tool_name: 'Web Search' };

    const file = new File(['doc'], 'notes.txt', { type: 'text/plain' });



    const result = await createAgent({

      name: 'Support Agent',

      desc: 'Helps users',

      icon: 'bot',

      instruction: 'Be helpful',

      instruction_template: 'structured',

      protocol: 'bedrock',

      model: 'nova-pro',

      kf_count: 1,

      tools: [tool],

      knowledge_files: [file],

    });



    expect(result.agent_id).toBe('3fa85f64-5717-4562-b3fc-2c963f66afa6');

    expect(result.status).toBe('NOT_PREPARED');

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(url).toContain('/v1/agents');

    expect(init.method).toBe('POST');

    expect(init.credentials).toBe('include');

    expect(init.body).toBeInstanceOf(FormData);

    const body = init.body as FormData;

    expect(body.get('name')).toBe('Support Agent');

    expect(body.get('desc')).toBe('Helps users');

    expect(body.get('icon')).toBe('bot');

    expect(body.get('instruction')).toBe('Be helpful');

    expect(body.get('instruction_template')).toBe('structured');

    expect(body.get('protocol')).toBe('bedrock');

    expect(body.get('model')).toBe('nova-pro');

    expect(body.get('kf_count')).toBe('1');

    expect(body.get('tools')).toBe(JSON.stringify([tool]));

    expect(body.get('knowledge_files')).toBeInstanceOf(File);

    expect(body.get('description')).toBeNull();

    expect(body.get('instructions')).toBeNull();

  });



  it('appends build-parity extended metadata as form fields', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ agent_id: 'agent-1', status: 'NOT_PREPARED', tone: 'neutral' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await createAgent({
      name: 'A',
      desc: 'D',
      icon: 'bot',
      instruction: 'I',
      instruction_template: 'structured',
      protocol: 'a2a',
      model: 'nova-pro',
      domain: 'ams',
      environment: 'dev',
      business_goal: 'Reduce tickets',
      target_audience: 'Support',
      agent_pattern: 'assistant',
      tone: 'neutral',
      style: 'structured',
      agent_users: [{ name: 'Alex', user_id: 'u1', permission: 'admin' }],
      success_metrics: ['CSAT'],
    });

    const body = (fetchMock.mock.calls[0] as [string, RequestInit])[1].body as FormData;
    expect(body.get('protocol')).toBe('a2a');
    expect(body.get('domain')).toBe('ams');
    expect(body.get('environment')).toBe('dev');
    expect(body.get('business_goal')).toBe('Reduce tickets');
    expect(body.get('target_audience')).toBe('Support');
    expect(body.get('agent_pattern')).toBe('assistant');
    expect(body.get('tone')).toBe('neutral');
    expect(body.get('style')).toBe('structured');
    expect(body.get('agent_users')).toBe(
      JSON.stringify([{ name: 'Alex', user_id: 'u1', permission: 'admin' }]),
    );
    expect(body.get('success_metrics')).toBe(JSON.stringify(['CSAT']));
    expect(body.get('catalog_config')).toBeNull();
  });



  it('defaults kf_count to knowledge_files length when omitted', async () => {

    const fetchMock = vi.fn().mockResolvedValue({

      ok: true,

      json: async () => ({ agent_id: 'agent-1', status: 'NOT_PREPARED' }),

    });

    vi.stubGlobal('fetch', fetchMock);



    await createAgent({

      name: 'A',

      desc: 'D',

      icon: 'bot',

      instruction: 'I',

      instruction_template: 'default',

      protocol: 'bedrock',

      model: 'nova-pro',

    });



    const body = (fetchMock.mock.calls[0] as [string, RequestInit])[1].body as FormData;

    expect(body.get('kf_count')).toBe('0');

  });



  it('throws when response is not ok', async () => {

    vi.stubGlobal(

      'fetch',

      vi.fn().mockResolvedValue({

        ok: false,

        status: 400,

        json: async () => ({ detail: 'bad request' }),

        text: async () => 'bad request',

      }),

    );



    await expect(

      createAgent({

        name: 'A',

        desc: 'D',

        icon: 'bot',

        instruction: 'I',

        instruction_template: 'default',

        protocol: 'bedrock',

        model: 'nova-pro',

      }),

    ).rejects.toThrow('bad request');

  });

});


