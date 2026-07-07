import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ComponentType } from 'react';

vi.mock('@module-federation/runtime', () => ({
  init: vi.fn(),
  loadRemote: vi.fn(),
}));

vi.mock('react', () => ({ default: { version: '18.3.0' }, version: '18.3.0' }));
vi.mock('react-dom', () => ({}));
vi.mock('react/jsx-runtime', () => ({}));

import { loadPlugin } from './runtime';
import { init, loadRemote } from '@module-federation/runtime';

const mockComponent: ComponentType = () => null;
const makeRemoteModule = (component: ComponentType | undefined = mockComponent) => ({
  default: { routeManifest: { routes: [{ component }] } },
});

describe('loadPlugin', () => {
  beforeEach(() => vi.clearAllMocks());

  it('calls init() only once for the same remoteId', async () => {
    vi.mocked(loadRemote).mockResolvedValue(makeRemoteModule());

    await loadPlugin('dedup-plugin', 'http://localhost:5174/remoteEntry.js');
    await loadPlugin('dedup-plugin', 'http://localhost:5174/remoteEntry.js');

    expect(init).toHaveBeenCalledOnce();
  });

  it('calls loadRemote with ${remoteId}/plugin', async () => {
    vi.mocked(loadRemote).mockResolvedValue(makeRemoteModule());

    await loadPlugin('path-plugin', 'http://localhost:5174/remoteEntry.js');

    expect(loadRemote).toHaveBeenCalledWith('path-plugin/plugin');
  });

  it('returns the component from the plugin manifest', async () => {
    vi.mocked(loadRemote).mockResolvedValue(makeRemoteModule(mockComponent));

    const result = await loadPlugin('result-plugin', 'http://localhost:5174/remoteEntry.js');

    expect(result).toBe(mockComponent);
  });

  it('throws a descriptive error when the manifest has no component', async () => {
    vi.mocked(loadRemote).mockResolvedValue({ default: { routeManifest: { routes: [{}] } } });

    await expect(
      loadPlugin('empty-plugin', 'http://localhost:5174/remoteEntry.js'),
    ).rejects.toThrow('empty-plugin: no component found in plugin manifest');
  });

  it('throws a descriptive error when loadRemote returns null', async () => {
    vi.mocked(loadRemote).mockResolvedValue(null);

    await expect(
      loadPlugin('null-plugin', 'http://localhost:5174/remoteEntry.js'),
    ).rejects.toThrow('null-plugin: no component found in plugin manifest');
  });
});
