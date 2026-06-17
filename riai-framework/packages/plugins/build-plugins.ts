/**
 * Universal multi-plugin builder for RIAI Canvas.
 *
 * Scans for plugin.config.json files, builds each plugin as an IIFE bundle
 * using the shared vite.config.ts, then writes a manifest for the shell to
 * consume at runtime (Phase 2 / Module Federation).
 *
 * Usage:
 *   Build all:              tsx build-plugins.ts
 *   Build one:              tsx build-plugins.ts --plugin hello-world-plugin
 *   Watch mode:             tsx build-plugins.ts --watch
 */

import { build as viteBuild } from 'vite';
import { glob } from 'glob';
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  cpSync,
} from 'fs';
import { resolve, dirname } from 'path';
import chokidar from 'chokidar';
import { createPluginConfig } from './vite.config';

interface PluginConfig {
  id: string;
  name: string;
  version: string;
  description?: string;
  icon?: string;
}

class PluginBuilder {
  private watchMode = false;
  private specificPlugin?: string;

  constructor() {
    const args = process.argv.slice(2);
    this.watchMode = args.includes('--watch');
    const idx = args.indexOf('--plugin');
    if (idx !== -1 && args[idx + 1]) {
      this.specificPlugin = args[idx + 1];
    }
  }

  async findPlugins(): Promise<string[]> {
    const configs = await glob('*/plugin.config.json', {
      cwd: process.cwd(),
      ignore: ['node_modules/**', 'dist/**'],
    });
    const dirs = configs.map((f) => dirname(f));
    return this.specificPlugin ? dirs.filter((d) => d === this.specificPlugin) : dirs;
  }

  async buildPlugin(pluginDir: string): Promise<void> {
    const configPath = resolve(pluginDir, 'plugin.config.json');
    const entryPath = resolve(pluginDir, 'src', 'index.tsx');
    const outDir = resolve('dist', pluginDir);

    if (!existsSync(configPath)) {
      console.error(`✗ No plugin.config.json in ${pluginDir}`);
      return;
    }

    const config = JSON.parse(readFileSync(configPath, 'utf8')) as PluginConfig;
    console.log(`🔨 Building plugin: ${config.id}`);

    const viteConfig = createPluginConfig(config.id, entryPath);
    // Apply the output directory for this specific plugin build
    viteConfig.build = { ...viteConfig.build, outDir };

    await viteBuild({ ...viteConfig, configFile: false });

    // Copy static assets from public/ if present
    const publicDir = resolve(pluginDir, 'public');
    if (existsSync(publicDir)) {
      cpSync(publicDir, outDir, { recursive: true });
    }

    // Write config.json alongside remoteEntry.js for shell discovery.
    // entryPoint is the MF remote entry — shell calls loadRemote(`${id}/plugin`) against it.
    writeFileSync(
      resolve(outDir, 'config.json'),
      JSON.stringify({ ...config, entryPoint: `remoteEntry.js` }, null, 2),
    );

    console.log(`✓ Plugin built: ${outDir}/plugin.js`);
  }

  async buildAll(): Promise<void> {
    const plugins = await this.findPlugins();
    if (plugins.length === 0) {
      console.warn('No plugins found. Create a folder with plugin.config.json.');
      return;
    }

    mkdirSync('dist', { recursive: true });
    for (const dir of plugins) {
      await this.buildPlugin(dir);
    }
  }

  watch(): void {
    console.log('👀 Watching for plugin changes...');
    const watcher = chokidar.watch('*/src/**', { ignoreInitial: true });
    watcher.on('change', async (filePath) => {
      const pluginDir = filePath.split('/')[0];
      if (pluginDir) {
        console.log(`\nChange detected in ${pluginDir} — rebuilding...`);
        await this.buildPlugin(pluginDir);
      }
    });
  }

  async run(): Promise<void> {
    await this.buildAll();
    if (this.watchMode) this.watch();
  }
}

await new PluginBuilder().run();
