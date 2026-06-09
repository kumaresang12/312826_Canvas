// riai-ui hosts the Canvas shell. The old `web` product is registered as a single
// catch-all plugin (packages/legacy) that owns the whole path space for now; pages are
// extracted into standalone @canvas plugins over time (strangler — see
// spec/canvas-riai-separation-plan.md). registerPlugins auto-discovers packages/*.
import { BrowserRouter } from 'react-router-dom';
import { AppRoutes, CanvasProvider, DevPanel, pluginRegistry } from '@canvas/shell';
import { ThemeProvider } from '@canvas/ui';
import { registerPlugins } from './plugins';

registerPlugins(pluginRegistry);

const showDevPanel = import.meta.env.DEV && import.meta.env.VITE_CANVAS_DEVPANEL !== 'false';

export function App() {
  return (
    <ThemeProvider initialTenant="default" initialMode="light">
      <CanvasProvider branding={{ appName: 'Reinvention AI' }}>
        <BrowserRouter>
          {/* The legacy plugin's catch-all `*` route currently owns the whole space
              (bypassLayout — it brings its own chrome). As pages become real plugins,
              their specific paths win over `*` and start rendering inside this shell. */}
          <AppRoutes />
          {showDevPanel && <DevPanel />}
        </BrowserRouter>
      </CanvasProvider>
    </ThemeProvider>
  );
}
