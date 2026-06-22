import { mergeConfig, defineConfig, loadEnv } from 'vite';
import { createPluginConfig } from '@riai/canvas-federation';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(__dirname, '../..');
const webRoot = resolve(repoRoot, 'web');
const webSrc = resolve(webRoot, 'src');

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:8000';

  return mergeConfig(createPluginConfig('ams-dashboard', './src/plugin.ts'), {
    resolve: {
      alias: {
        '@': webSrc,
        '@reinvention-ai/canvas-core/styles': resolve(repoRoot, 'web/library/styles/index.css'),
        '@reinvention-ai/canvas-core': resolve(repoRoot, 'web/library/index.ts'),
      },
      // Bridge phase: AMS sources alias to web/src; resolve their deps from web's node_modules.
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
      headers: { 'Access-Control-Allow-Origin': '*' },
    },
    build: {
      target: 'esnext',
      minify: false,
    },
  });
});
