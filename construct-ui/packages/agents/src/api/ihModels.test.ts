import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchIhModels } from './ihModels';
import {
  convertIhModelsToAllOptions,
  pickFallbackModel,
  pickSecondaryModel,
  HTTP_DEFAULT_MODEL,
} from './ihModelOptions';

describe('fetchIhModels', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('GETs /v1/ih-models with credentials and returns data array', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        object: 'list',
        data: [
          { id: 'bedrock-claude-haiku-4-5', label: 'Claude Haiku 4.5' },
          { id: 'bedrock-claude-sonnet-4-6', label: 'Claude Sonnet 4.6' },
        ],
      }),
    } as Response);

    const result = await fetchIhModels();

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/v1\/ih-models$/),
      expect.objectContaining({
        method: 'GET',
        credentials: 'include',
      }),
    );
    expect(result).toEqual([
      { id: 'bedrock-claude-haiku-4-5', label: 'Claude Haiku 4.5' },
      { id: 'bedrock-claude-sonnet-4-6', label: 'Claude Sonnet 4.6' },
    ]);
  });

  it('accepts a bare array response', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: async () => ['model-a', 'auto', 'model-b'],
    } as Response);

    await expect(fetchIhModels()).resolves.toEqual(['model-a', 'auto', 'model-b']);
  });

  it('throws when response is not ok', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
      json: async () => ({ detail: 'IH unavailable' }),
    } as Response);

    await expect(fetchIhModels()).rejects.toThrow('IH unavailable');
  });
});

describe('ihModelOptions', () => {
  it('convertIhModelsToAllOptions maps ids/labels and drops auto', () => {
    expect(
      convertIhModelsToAllOptions([
        'plain-id',
        'auto',
        { id: 'bedrock-claude-haiku-4-5', label: 'Claude Haiku 4.5' },
        { value: 'from-value' },
      ]),
    ).toEqual([
      { value: 'plain-id', label: 'plain-id', description: '', recommended: false },
      {
        value: 'bedrock-claude-haiku-4-5',
        label: 'Claude Haiku 4.5',
        description: '',
        recommended: false,
      },
      { value: 'from-value', label: 'from-value', description: '', recommended: false },
    ]);
  });

  it('pickFallbackModel prefers current, then default, then first', () => {
    const options = convertIhModelsToAllOptions([
      { id: 'other', label: 'Other' },
      { id: HTTP_DEFAULT_MODEL, label: 'Default' },
    ]);
    expect(pickFallbackModel(options, 'other')?.value).toBe('other');
    expect(pickFallbackModel(options, 'missing')?.value).toBe(HTTP_DEFAULT_MODEL);
    expect(pickFallbackModel(options.slice(0, 1), 'missing')?.value).toBe('other');
  });

  it('pickSecondaryModel avoids primary when current is invalid', () => {
    const options = convertIhModelsToAllOptions([
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ]);
    expect(pickSecondaryModel(options, 'b', 'a')?.value).toBe('b');
    expect(pickSecondaryModel(options, 'missing', 'a')?.value).toBe('b');
  });
});
