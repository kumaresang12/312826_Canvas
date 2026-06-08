/**
 * Shell Services Unit Tests
 *
 * Tests for the core shell services that underpin the plugin architecture:
 *  - PluginRegistry: registration, deregistration, lifecycle, override wiring
 *  - ComponentOverrideRegistry: register, resolve priority, unregister by plugin
 *
 * These run in Node (no DOM needed) and are fast.
 * They give developers a tight feedback loop when modifying the registry logic.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─────────────────────────────────────────────────────────────────────────────
// ComponentOverrideRegistry
// ─────────────────────────────────────────────────────────────────────────────

describe('ComponentOverrideRegistry', () => {
  // Import fresh instance per test
  beforeEach(() => {
    vi.resetModules();
  });

  async function getRegistry() {
    const mod = await import('../../packages/ui/src/overrides/services/ComponentOverrideRegistry');
    // Return a fresh instance to avoid cross-test state
    const { ComponentOverrideRegistry } = mod as unknown as {
      ComponentOverrideRegistry: new () => typeof mod.componentOverrideRegistry;
    };
    if (ComponentOverrideRegistry) return new ComponentOverrideRegistry();
    // If class not exported, use singleton but clear it
    mod.componentOverrideRegistry.clear();
    return mod.componentOverrideRegistry;
  }

  it('returns null when no override is registered', async () => {
    const registry = await getRegistry();
    expect(registry.resolve('HelloWorld')).toBeNull();
  });

  it('returns the registered component', async () => {
    const registry = await getRegistry();
    const MockComponent = () => null;
    registry.register('HelloWorld', MockComponent as never, 'test-plugin');
    expect(registry.resolve('HelloWorld')).toBe(MockComponent);
  });

  it('resolves the highest-priority override when multiple registered', async () => {
    const registry = await getRegistry();
    const LowPriority = () => null;
    const HighPriority = () => null;
    registry.register('HelloWorld', LowPriority as never, 'plugin-a', 0);
    registry.register('HelloWorld', HighPriority as never, 'plugin-b', 10);
    expect(registry.resolve('HelloWorld')).toBe(HighPriority);
  });

  it('removes all overrides for a plugin on unregister', async () => {
    const registry = await getRegistry();
    const ComponentA = () => null;
    const ComponentB = () => null;
    registry.register('HelloWorld', ComponentA as never, 'plugin-x');
    registry.register('AnotherComponent', ComponentB as never, 'plugin-x');
    registry.unregisterPlugin('plugin-x');
    expect(registry.resolve('HelloWorld')).toBeNull();
    expect(registry.resolve('AnotherComponent')).toBeNull();
  });

  it('keeps other plugins overrides when one plugin is unregistered', async () => {
    const registry = await getRegistry();
    const ComponentA = () => null;
    const ComponentB = () => null;
    registry.register('HelloWorld', ComponentA as never, 'plugin-keep');
    registry.register('HelloWorld', ComponentB as never, 'plugin-remove', 5);
    registry.unregisterPlugin('plugin-remove');
    // plugin-keep's component should still be there
    expect(registry.resolve('HelloWorld')).toBe(ComponentA);
  });

  it('clears all overrides', async () => {
    const registry = await getRegistry();
    const MockComponent = () => null;
    registry.register('HelloWorld', MockComponent as never, 'plugin-a');
    registry.clear();
    expect(registry.resolve('HelloWorld')).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PluginRegistry
// ─────────────────────────────────────────────────────────────────────────────

describe('PluginRegistry', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  async function getFreshRegistry() {
    // Import the class directly — we create a fresh instance per test
    const mod = await import('../../packages/shell/src/services/PluginRegistry');
    // Re-export the class if available, otherwise use module-level singleton
    return mod as unknown as {
      pluginRegistry: {
        registerStatic: (config: unknown, module: unknown) => unknown;
        unregister: (id: string) => void;
        getAllPlugins: () => unknown[];
        getPlugin: (id: string) => unknown;
        onChange: (cb: () => void) => () => void;
      };
    };
  }

  it('registerStatic adds a plugin to the registry', async () => {
    const { pluginRegistry } = await getFreshRegistry();
    const config = { id: 'test-plugin', name: 'Test', version: '1.0.0', metadata: { author: 'test', description: 'test' } };
    const module = { id: 'test-plugin', onLoad: vi.fn(), onUnload: vi.fn() };

    pluginRegistry.registerStatic(config, module);

    const all = pluginRegistry.getAllPlugins();
    const found = all.find((p: unknown) => (p as { config: { id: string } }).config.id === 'test-plugin');
    expect(found).toBeDefined();
    expect((found as { isLoaded: boolean }).isLoaded).toBe(true);
  });

  it('calls onLoad when plugin is registered', async () => {
    const { pluginRegistry } = await getFreshRegistry();
    const onLoad = vi.fn();
    const config = { id: 'load-test', name: 'Load Test', version: '1.0.0', metadata: { author: 'test', description: '' } };
    pluginRegistry.registerStatic(config, { id: 'load-test', onLoad });
    expect(onLoad).toHaveBeenCalledOnce();
  });

  it('calls onUnload when plugin is unregistered', async () => {
    const { pluginRegistry } = await getFreshRegistry();
    const onUnload = vi.fn();
    const config = { id: 'unload-test', name: 'Unload Test', version: '1.0.0', metadata: { author: 'test', description: '' } };
    pluginRegistry.registerStatic(config, { id: 'unload-test', onUnload });
    pluginRegistry.unregister('unload-test');
    expect(onUnload).toHaveBeenCalledOnce();
  });

  it('notifies onChange listeners when a plugin is registered', async () => {
    const { pluginRegistry } = await getFreshRegistry();
    const listener = vi.fn();
    const unsub = pluginRegistry.onChange(listener);

    const config = { id: 'notify-test', name: 'Notify', version: '1.0.0', metadata: { author: 'test', description: '' } };
    pluginRegistry.registerStatic(config, { id: 'notify-test' });

    expect(listener).toHaveBeenCalledOnce();
    unsub(); // cleanup
  });

  it('unsubscribes onChange listeners correctly', async () => {
    const { pluginRegistry } = await getFreshRegistry();
    const listener = vi.fn();
    const unsub = pluginRegistry.onChange(listener);
    unsub();

    const config = { id: 'unsub-test', name: 'Unsub', version: '1.0.0', metadata: { author: 'test', description: '' } };
    pluginRegistry.registerStatic(config, { id: 'unsub-test' });

    expect(listener).not.toHaveBeenCalled();
  });

  it('getPlugin returns the loaded plugin by id', async () => {
    const { pluginRegistry } = await getFreshRegistry();
    const config = { id: 'get-test', name: 'Get', version: '1.0.0', metadata: { author: 'test', description: '' } };
    pluginRegistry.registerStatic(config, { id: 'get-test' });
    const plugin = pluginRegistry.getPlugin('get-test');
    expect(plugin).toBeDefined();
    expect((plugin as { config: { id: string } }).config.id).toBe('get-test');
  });

  it('getPlugin returns undefined for unknown id', async () => {
    const { pluginRegistry } = await getFreshRegistry();
    expect(pluginRegistry.getPlugin('does-not-exist')).toBeUndefined();
  });

  it('registers component overrides via ComponentOverrideRegistry', async () => {
    const { pluginRegistry } = await getFreshRegistry();
    const MockComponent = vi.fn();
    const config = { id: 'override-test', name: 'Override', version: '1.0.0', metadata: { author: 'test', description: '' } };
    const module = {
      id: 'override-test',
      componentOverrides: { HelloWorld: MockComponent },
    };
    pluginRegistry.registerStatic(config, module);

    // Import the override registry and check the override was applied
    const { componentOverrideRegistry } = await import('@canvas/ui');
    const resolved = componentOverrideRegistry.resolve('HelloWorld');
    expect(resolved).toBe(MockComponent);

    // Cleanup
    componentOverrideRegistry.unregisterPlugin('override-test');
  });
});
