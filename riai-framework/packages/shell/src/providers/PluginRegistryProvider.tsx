import React, { useState, useEffect } from 'react';
import { PluginRegistryContext } from '@riai/canvas-contracts';
import { pluginRegistry } from '../services/PluginRegistry';

/**
 * Provides the live plugin registry to the React tree via PluginRegistryContext.
 *
 * Subscribes to PluginRegistry change events so any component using usePlugins()
 * re-renders automatically when plugins are added or removed.
 *
 * Placed in the provider stack after AuthProvider (plugins may depend on auth
 * being initialised before they register) and wrapping <App>.
 */
export const PluginRegistryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [plugins, setPlugins] = useState(() => pluginRegistry.getAllPlugins());

  useEffect(() => {
    // Sync on mount in case plugins registered before this component mounted
    setPlugins(pluginRegistry.getAllPlugins());
    // Subscribe to future changes
    return pluginRegistry.onChange(() => {
      setPlugins(pluginRegistry.getAllPlugins());
    });
  }, []);

  return (
    <PluginRegistryContext.Provider value={plugins}>
      {children}
    </PluginRegistryContext.Provider>
  );
};
