// @ts-check
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import boundaries from 'eslint-plugin-boundaries';

/**
 * Flat ESLint config for the RIAI Canvas framework.
 *
 * Philosophy: high-signal ERRORS (real bugs + architectural boundaries) block
 * CI; stylistic/legacy concerns are WARNINGS so introducing eslint to a mature
 * codebase doesn't turn CI red on day one. The chat↛host dependency law is ALSO
 * enforced as a CI gate by tests/architecture/dependency-rules.test.ts; the
 * boundaries plugin adds the same guarantee as as-you-type editor feedback.
 */
export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/*.d.ts',
      'packages/create-app/templates/**',
      'packages/cli/templates/**',
      'packages/create-app/**/template/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Node globals for plain-JS tooling/scripts/config (TS files don't need this).
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: { globals: { ...globals.node } },
  },

  // react-hooks correctness rules (real bugs) for React TS files.
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },

  // Global rule tuning — applies to every file, overrides the presets above.
  {
    rules: {
      'no-unused-vars': 'off', // handled by the typescript-eslint version
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },

  // ── Architectural boundary: the chat feature must stay HOST-FREE ──────────────
  // chat/** ships standalone as "@riai/canvas-shell/chat"; importing the host
  // (router/auth/providers) would break the standalone embed.
  {
    files: ['packages/shell/src/**/*.{ts,tsx}'],
    plugins: { boundaries },
    settings: {
      'boundaries/include': ['packages/shell/src/**/*'],
      'boundaries/elements': [
        { type: 'shell-chat', mode: 'full', pattern: '**/packages/shell/src/chat/**' },
        { type: 'shell-host', mode: 'full', pattern: '**/packages/shell/src/**' },
      ],
      'import/resolver': {
        typescript: { project: 'packages/shell/tsconfig.json' },
        node: true,
      },
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'allow',
          rules: [
            {
              from: { type: 'shell-chat' },
              disallow: { to: { type: 'shell-host' } },
              message:
                'chat/** must not import host code — keeps @riai/canvas-shell/chat host-free',
            },
          ],
        },
      ],
    },
  },

  // test files: relax rules that are noisy in tests
  {
    files: ['**/*.test.{ts,tsx}', 'tests/**/*.{ts,tsx}'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },

  // ── Legacy baseline ──────────────────────────────────────────────────────────
  // Pre-existing violations from BEFORE eslint existed → 'warn' (visible,
  // non-blocking) so CI is green day one; NEW code stays at the strict error bar.
  // FIX these and remove the entries. The react-hooks ones are genuine
  // conditional-hook bugs eslint caught the moment it was switched on.
  {
    files: [
      'packages/ui/src/components/Sidebar/Sidebar.tsx',
      'packages/ui/src/components/shell-frame/HeroBackground.tsx',
    ],
    rules: { 'react-hooks/rules-of-hooks': 'warn' },
  },
  {
    files: ['packages/shell/vite.config.ts'],
    rules: { '@typescript-eslint/no-require-imports': 'warn' },
  },
);
