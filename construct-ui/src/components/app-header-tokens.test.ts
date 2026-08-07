import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'app-header-tokens.css'),
  'utf8',
);

describe('app-header-tokens.css', () => {
  it('overrides HeaderBar chrome metrics and action/badge styles', () => {
    expect(css).toContain('--size-header-height: 64px');
    expect(css).toContain('padding: 0 var(--spacing-3xl, 24px)');
    expect(css).toContain('.canvas-header-bar__right');
    expect(css).toContain('.canvas-header-action-btn');
    expect(css).toContain('.canvas-header-badge-dot');
    expect(css).toContain('var(--color-success');
    // Match Support link visibility — avoid desynced --color-icon-default.
    expect(css).toContain('var(--color-text-secondary, #74777a)');
    expect(css).toContain('stroke: currentColor');
  });
});
