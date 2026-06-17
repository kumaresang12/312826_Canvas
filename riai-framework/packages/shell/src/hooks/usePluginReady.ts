import { useState, useEffect } from 'react';
import { pluginInitializer } from '../services/PluginInitializer';

/**
 * Gate that prevents the app from rendering until all plugins have been
 * registered (routes assembled, component overrides applied).
 *
 * Plugin errors are non-blocking — the app renders even if a plugin fails to load.
 */
export const usePluginReady = () => {
  const [isPluginReady, setIsPluginReady] = useState(false);
  const [pluginError, setPluginError] = useState<string | null>(null);

  useEffect(() => {
    pluginInitializer
      .initialize()
      .then(() => setIsPluginReady(true))
      .catch((err) => {
        const message = err instanceof Error ? err.message : 'Plugin init failed';
        console.error('[usePluginReady] Plugin initialisation error:', err);
        setPluginError(message);
        setIsPluginReady(true); // non-blocking — app continues without plugins
      });
  }, []);

  return { isPluginReady, pluginError };
};
