import { BrowserRouter } from 'react-router-dom';
import { AppRoutes, CanvasProvider, DevPanel, pluginRegistry } from '@canvas/shell';
import { ThemeProvider } from '@canvas/ui';
import { registerPlugins } from './plugins';

registerPlugins(pluginRegistry);

// DevPanel — floating ⚡ overlay: plugin registry, dependency layers, bundle rules,
// and (after a production build) chunk sizes. Dev-only — Vite strips it from prod.
// ON by default in dev. To turn it OFF, set VITE_CANVAS_DEVPANEL=false in .env.local.
const showDevPanel = import.meta.env.DEV && import.meta.env.VITE_CANVAS_DEVPANEL !== 'false';

export function App() {
  return (
    <ThemeProvider initialTenant="default" initialMode="light">
      {/* Brand the built-in shell for your app. Everything is optional — omitted
          fields fall back to the Canvas (RIAI) defaults.
            branding={{
              appName: 'Riai Ui',
              logo: { lightSrc: '/logo.svg', darkSrc: '/logo-dark.svg' },
              support: { href: '/support' },   // or null to hide the Support link
            }}
          CanvasProvider also runs optional init() after auth and shows a splash:
            <CanvasProvider init={async ({ user }) => { await loadPreferences(user?.id); }}> */}
      <CanvasProvider branding={{ appName: 'Reinvention AI' }}>
        <BrowserRouter>
          {/* Built-in Canvas shell: header + collapsible sidebar (plugin-driven) +
              page layouts. To use your OWN chrome instead, write a component that
              renders <Outlet /> and pass it: <AppRoutes layout={MyLayout} />. */}
          <AppRoutes />
          {showDevPanel && <DevPanel />}
        </BrowserRouter>
      </CanvasProvider>
    </ThemeProvider>
  );
}
