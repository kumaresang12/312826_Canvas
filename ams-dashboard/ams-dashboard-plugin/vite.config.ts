import { mergeConfig, defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import { resolve, dirname, join, isAbsolute } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(__dirname, '../..');
const webRoot = resolve(repoRoot, 'web');
const webSrc = resolve(webRoot, 'src');
const useAuthShim = resolve(__dirname, 'src/shims/useAuth.ts');
const routePathsShim = resolve(webSrc, 'router/paths.ts');
const virtualProtectedRoute = '\0virtual:legacy-protected-route';

/** Bridges removed web auth + routes imports while AMS aliases web/src (temporary). */
function legacyWebBridgeShim() {
  const webSrcNorm = webSrc.replace(/\\/g, '/');
  const useAuthNeedle = `${webSrcNorm}/auth/hooks/useAuth`;
  return {
    name: 'legacy-web-bridge-shim',
    enforce: 'pre' as const,
    resolveId(source: string, importer: string | undefined) {
      if (!importer) return null;
      let abs: string;
      if (source.startsWith('@/')) abs = join(webSrc, source.slice(2));
      else if (source.startsWith('.')) abs = resolve(dirname(importer), source);
      else if (isAbsolute(source)) abs = source;
      else return null;
      const norm = abs.replace(/\\/g, '/').replace(/\.(t|j)sx?$/, '');

      if (norm === useAuthNeedle) return useAuthShim;
      if (norm.endsWith('/router/routes')) return routePathsShim;
      if (norm.endsWith('/auth/components/ProtectedRoute')) return virtualProtectedRoute;
      return null;
    },
    load(id: string) {
      if (id !== virtualProtectedRoute) return null;
      return 'export function ProtectedRoute({ children }) { return children; }\n';
    },
  };
}

/** Same as createPluginConfig + react-router-dom singleton (AMS aliases web/src → useSession uses router hooks). */
function amsFederationConfig() {
  return defineConfig({
    plugins: [
      react(),
      federation({
        name: 'ams-dashboard',
        filename: 'remoteEntry.js',
        exposes: { './plugin': './src/plugin.ts' },
        shared: {
          react: { singleton: true, requiredVersion: '^18.3.1' },
          'react-dom': { singleton: true, requiredVersion: '^18.3.1' },
          'react/jsx-runtime': { singleton: true, requiredVersion: '^18.3.1' },
          // Temporary bridge only: AMS bundles web hooks (useSession → useNavigate/useLocation).
          'react-router-dom': { singleton: true, requiredVersion: '^6.28.0' },
        },
      }),
    ],
    build: { sourcemap: true, emptyOutDir: true },
  });
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:8000';

  return mergeConfig(
    amsFederationConfig(),
    {
      base: '/riai/ams-dashboard/',
      plugins: [legacyWebBridgeShim()],
      publicDir: resolve(webRoot, 'public'),
      resolve: {
        alias: {
          '@/router/routes': routePathsShim,
          '@': webSrc,
          '@reinvention-ai/canvas-core/styles': resolve(repoRoot, 'web/library/styles/index.css'),
          '@reinvention-ai/canvas-core': resolve(repoRoot, 'web/library/index.ts'),
        },
        modules: [
          resolve(__dirname, 'node_modules'),
          resolve(webRoot, 'node_modules'),
          resolve(repoRoot, 'node_modules'),
        ],
      },
      server: {
        port: 5175,
        strictPort: true,
        cors: true,
        origin: 'http://localhost:5175',
        fs: { allow: [repoRoot] },
        proxy: {
          '/v1': { target: apiProxyTarget, changeOrigin: true },
          '/api': { target: apiProxyTarget, changeOrigin: true },
          '/login': { target: apiProxyTarget, changeOrigin: true },
          '/logout': { target: apiProxyTarget, changeOrigin: true },
        },
      },
      preview: {
        port: 5175,
        strictPort: true,
        cors: true,
        origin: 'http://localhost:5175',
        headers: { 'Access-Control-Allow-Origin': '*' },
      },
      build: {
        target: 'esnext',
        minify: false,
        rollupOptions: {
          external: ['canvasEmWeb/EnterpriseMemoryAdminApp', 'amsDashboard/plugin'],
        },
      },
    },
  );
});
