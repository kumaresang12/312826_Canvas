import type { ComponentType } from 'react';

interface OverrideEntry {
  component: ComponentType<Record<string, unknown>>;
  pluginId: string;
  priority: number;
}

/**
 * Registry that allows plugins to replace default @riai/canvas-ui components globally.
 *
 * This is the mechanism for guest design-language independence — see docs/design-language.md.
 * A plugin registers its own Button, Card etc. overrides here — they apply everywhere
 * in the app that renders those components, without touching shell code.
 *
 * Priority: higher number wins. Useful when two plugins both want to override
 * the same component — the one with higher priority takes precedence.
 */
class ComponentOverrideRegistry {
  private overrides = new Map<string, OverrideEntry[]>();

  register(
    componentName: string,
    component: ComponentType<Record<string, unknown>>,
    pluginId: string,
    priority = 0,
  ): void {
    const existing = this.overrides.get(componentName) ?? [];
    this.overrides.set(componentName, [...existing, { component, pluginId, priority }]);
    console.debug(`[ComponentOverrideRegistry] '${componentName}' overridden by plugin '${pluginId}'`);
  }

  /** Returns the highest-priority override for a component, or null if none registered */
  resolve<T extends Record<string, unknown>>(
    componentName: string,
  ): ComponentType<T> | null {
    const entries = this.overrides.get(componentName);
    if (!entries || entries.length === 0) return null;
    const top = [...entries].sort((a, b) => b.priority - a.priority)[0];
    return (top?.component as ComponentType<T>) ?? null;
  }

  /** Remove all overrides registered by a specific plugin (called on plugin unload) */
  unregisterPlugin(pluginId: string): void {
    for (const [name, entries] of this.overrides) {
      const filtered = entries.filter((e) => e.pluginId !== pluginId);
      if (filtered.length === 0) {
        this.overrides.delete(name);
      } else {
        this.overrides.set(name, filtered);
      }
    }
  }

  clear(): void {
    this.overrides.clear();
  }
}

export const componentOverrideRegistry = new ComponentOverrideRegistry();
