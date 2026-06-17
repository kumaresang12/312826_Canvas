// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../services/PluginInitializer', () => ({
  pluginInitializer: {
    initialize: vi.fn().mockResolvedValue(undefined),
  },
}));

import { usePluginReady } from './usePluginReady';
import { pluginInitializer } from '../services/PluginInitializer';

describe('usePluginReady', () => {
  beforeEach(() => vi.clearAllMocks());

  it('starts with isPluginReady = false', () => {
    const { result } = renderHook(() => usePluginReady());
    expect(result.current.isPluginReady).toBe(false);
  });

  it('starts with pluginError = null', () => {
    const { result } = renderHook(() => usePluginReady());
    expect(result.current.pluginError).toBeNull();
  });

  it('becomes ready after initialize resolves', async () => {
    const { result } = renderHook(() => usePluginReady());
    await waitFor(() => expect(result.current.isPluginReady).toBe(true));
    expect(result.current.pluginError).toBeNull();
  });

  it('becomes ready (non-blocking) even when initialize rejects', async () => {
    vi.mocked(pluginInitializer.initialize).mockRejectedValueOnce(new Error('Init failed'));
    const { result } = renderHook(() => usePluginReady());
    await waitFor(() => expect(result.current.isPluginReady).toBe(true));
    expect(result.current.pluginError).toBe('Init failed');
  });

  it('uses a fallback message for non-Error rejections', async () => {
    vi.mocked(pluginInitializer.initialize).mockRejectedValueOnce('string error');
    const { result } = renderHook(() => usePluginReady());
    await waitFor(() => expect(result.current.isPluginReady).toBe(true));
    expect(result.current.pluginError).toBe('Plugin init failed');
  });
});
