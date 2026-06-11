import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { PluginModule } from '@riai/canvas-contracts';

// Isolate from .env.local — VITE_CANVAS_PLUGINS may be set in a developer's local
// environment, which would make registerRemotePlugins() a non-op.
vi.mock('../config/runtime', () => ({
  getConfig: vi.fn(() => undefined),
}));

vi.mock('@riai/canvas-example-plugin', () => ({
  default: {
    id: 'hello-world-plugin',
    routeManifest: { guestId: 'hello-world', basePath: '/hello', routes: [] },
  } as PluginModule,
}));

vi.mock('@riai/canvas-kitchen-sink', () => ({
  default: {
    id: 'kitchen-sink-plugin',
    routeManifest: { guestId: 'kitchen-sink', basePath: '/showcase', routes: [] },
  } as PluginModule,
}));

vi.mock('./PluginRegistry', () => ({
  pluginRegistry: {
    registerStatic: vi.fn(),
    registerRemote: vi.fn().mockResolvedValue(undefined),
    getAllPlugins: vi.fn(() => []),
    onChange: vi.fn(() => () => {}),
  },
}));

import { pluginInitializer } from './PluginInitializer';
import { pluginRegistry } from './PluginRegistry';

describe('pluginInitializer', () => {
  beforeEach(() => vi.clearAllMocks());

  it('registerRemotePlugins is a no-op when VITE_CANVAS_PLUGINS is not set', async () => {
    await pluginInitializer.registerRemotePlugins();
    expect(pluginRegistry.registerRemote).not.toHaveBeenCalled();
  });

  it('registerStaticPlugins registers both workspace plugins', async () => {
    await pluginInitializer.registerStaticPlugins();
    expect(pluginRegistry.registerStatic).toHaveBeenCalledTimes(2);
  });

  it('registerStaticPlugins registers hello-world-plugin', async () => {
    await pluginInitializer.registerStaticPlugins();
    expect(pluginRegistry.registerStatic).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'hello-world-plugin' }),
      expect.objectContaining({ id: 'hello-world-plugin' }),
    );
  });

  it('registerStaticPlugins registers kitchen-sink-plugin', async () => {
    await pluginInitializer.registerStaticPlugins();
    expect(pluginRegistry.registerStatic).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'kitchen-sink-plugin' }),
      expect.objectContaining({ id: 'kitchen-sink-plugin' }),
    );
  });

  it('initialize runs both static and remote registration', async () => {
    const staticSpy = vi.spyOn(pluginInitializer, 'registerStaticPlugins').mockResolvedValue();
    const remoteSpy = vi.spyOn(pluginInitializer, 'registerRemotePlugins').mockResolvedValue();
    await pluginInitializer.initialize();
    expect(staticSpy).toHaveBeenCalled();
    expect(remoteSpy).toHaveBeenCalled();
  });
});
