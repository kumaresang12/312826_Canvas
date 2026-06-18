import type { StorybookConfig } from '@storybook/react-vite';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const here = fileURLToPath(new URL('.', import.meta.url));

/**
 * Storybook for the shell — a DEV-ONLY workbench to visualise the chat feature
 * renderers (the dumb skins). It is NOT part of the published package: stories
 * live in src but are never imported by the build entries, and storybook-static
 * is gitignored.
 *
 * Scoped to chat/** so we showcase the feature UI, not the host (router/auth).
 *
 * The shell's vite.config.ts carries Module Federation, a dev proxy and custom
 * build chunking. Federation is gated out of vite.config under Storybook (it
 * sets STORYBOOK=true); here we just pin the workspace source aliases the
 * stories need.
 */
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/chat/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-essentials'],
  async viteFinal(viteConfig) {
    const { mergeConfig } = await import('vite');
    return mergeConfig(viteConfig, {
      resolve: {
        alias: {
          '@riai/canvas-ui': resolve(here, '../../ui/src/index.ts'),
          '@riai/canvas-contracts': resolve(here, '../../shell-contracts/src/index.ts'),
        },
      },
    });
  },
};

export default config;
